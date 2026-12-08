import base64
import csv
import hashlib
import hmac
import io
import json
import mimetypes
import os
import re
import time
import urllib.parse
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from db import (
    BASE_DIR,
    CONGREGATION_ORDER,
    CONGREGATIONS,
    ensure_user_curriculum,
    get_auth_secret,
    get_conn,
    hash_password,
    init_all_dbs,
    normalize_congregation,
    verify_password,
)
from pptx_export import build_announcements_pptx
from qr_gen import qr_to_png, qr_to_svg

STATIC_DIR = os.path.join(BASE_DIR, "static")
UPLOADS_DIR = os.path.join(BASE_DIR, "uploads")
AUTH_SECRET = get_auth_secret()


def now_iso():
    return datetime.now().isoformat(timespec="seconds")


def rows_to_dicts(rows):
    return [dict(r) for r in rows]


def row_to_dict(row):
    return dict(row) if row is not None else None


def fetch_qa_questions(conn, user):
    questions = rows_to_dicts(
        conn.execute(
            "SELECT * FROM qa_questions ORDER BY CASE status WHEN 'open' THEN 0 ELSE 1 END, updated_at DESC, id DESC"
        ).fetchall()
    )
    answers = rows_to_dicts(
        conn.execute(
            "SELECT * FROM qa_answers ORDER BY is_official DESC, helpful_count DESC, created_at ASC, id ASC"
        ).fetchall()
    )
    uid = user["id"] if user and user.get("role") != "public" else None
    ans_by_q = {}
    for a in answers:
        a["is_mine"] = bool(uid and a.get("user_id") == uid)
        a["is_pastoral_role"] = a.get("author_role") in ("pastor", "elder")
        ans_by_q.setdefault(a["question_id"], []).append(a)
    for q in questions:
        q_ans = ans_by_q.get(q["id"], [])
        q["answers"] = q_ans
        q["answer_count"] = len(q_ans)
        q["has_pastoral_answer"] = any(a.get("is_official") or a.get("is_pastoral_role") for a in q_ans)
        q["is_mine"] = bool(uid and q.get("user_id") == uid)
        if q.get("is_anonymous"):
            q["display_author"] = "Anonymous"
        else:
            q["display_author"] = q.get("author_name") or "Guest Visitor"
    return questions


def create_auth_token(congregation, user):
    payload = {
        "cong": congregation,
        "uid": user["id"],
        "role": user["role"],
        "email": user.get("email") or "",
        "iat": int(time.time()),
    }
    raw = base64.urlsafe_b64encode(json.dumps(payload, separators=(",", ":")).encode("utf-8")).decode("ascii")
    sig = hmac.new(AUTH_SECRET.encode("utf-8"), raw.encode("ascii"), hashlib.sha256).hexdigest()
    return f"{raw}.{sig}"


def verify_auth_token(token):
    if not token or "." not in token:
        return None
    raw, sig = token.rsplit(".", 1)
    expected = hmac.new(AUTH_SECRET.encode("utf-8"), raw.encode("ascii"), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(sig, expected):
        return None
    try:
        padded = raw + "=" * (-len(raw) % 4)
        return json.loads(base64.urlsafe_b64decode(padded.encode("ascii")).decode("utf-8"))
    except Exception:
        return None


def compute_absentees(conn):
    """Detect active Members & Seekers who missed the last 2+ consecutive Divine Worship services."""
    sessions = conn.execute(
        "SELECT id, service_date FROM attendance_sessions WHERE service_type = 'Divine Worship' ORDER BY service_date DESC, id DESC LIMIT 3"
    ).fetchall()
    if len(sessions) < 2:
        return []
    session_ids = [s["id"] for s in sessions]
    people = conn.execute(
        "SELECT id, full_name, status, phone, email, household FROM directory_people WHERE status IN ('Member', 'Seeker') ORDER BY full_name ASC"
    ).fetchall()
    absentees = []
    for p in people:
        pid = p["id"]
        missed_streak = 0
        for sid in session_ids:
            rec = conn.execute(
                "SELECT present FROM attendance_records WHERE session_id = ? AND person_id = ?",
                (sid, pid),
            ).fetchone()
            if rec is None or rec["present"] == 0:
                missed_streak += 1
            else:
                break
        if missed_streak >= 2:
            last_pres = conn.execute(
                """
                SELECT MAX(s.service_date) AS last_date
                FROM attendance_records r
                JOIN attendance_sessions s ON s.id = r.session_id
                WHERE r.person_id = ? AND r.present = 1
                """,
                (pid,),
            ).fetchone()
            absentees.append(
                {
                    "person_id": pid,
                    "full_name": p["full_name"],
                    "status": p["status"],
                    "phone": p["phone"],
                    "household": p["household"],
                    "missed_services": missed_streak,
                    "last_attended_date": last_pres["last_date"] if last_pres and last_pres["last_date"] else "",
                }
            )
    absentees.sort(key=lambda x: (-x["missed_services"], x["full_name"]))
    return absentees


class ChurchAppHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, format, *args):
        print(f"[{datetime.now().strftime('%H:%M:%S')}] {self.command} {self.path} -> {args[1] if len(args) > 1 else ''}")

    def send_json(self, data, status=200):
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def send_csv(self, filename, headers, rows):
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(headers)
        for r in rows:
            writer.writerow(r)
        body = ("\ufeff" + buf.getvalue()).encode("utf-8")  # UTF-8 BOM for Excel Chinese/English support
        self.send_response(200)
        self.send_header("Content-Type", "text/csv; charset=utf-8")
        self.send_header("Content-Disposition", f'attachment; filename="{filename}"')
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def send_error_json(self, status, message):
        self.send_json({"error": message}, status=status)

    def read_json_body(self):
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0:
            return {}
        if length > 20 * 1024 * 1024:
            raise ValueError("Request payload too large (max 20 MB)")
        raw = self.rfile.read(length)
        return json.loads(raw.decode("utf-8"))

    def get_congregation(self):
        return normalize_congregation(self.headers.get("X-Congregation", "west"))

    def _format_user(self, row):
        d = dict(row)
        raw_roles = d.get("roles") or d.get("role") or "public"
        d["roles"] = [r.strip() for r in raw_roles.split(",") if r.strip()]
        d.pop("pin", None)
        return d

    def get_current_user(self, conn, cong):
        token = self.headers.get("X-Auth-Token", "").strip()
        if not token:
            auth_h = self.headers.get("Authorization", "").strip()
            if auth_h.lower().startswith("bearer "):
                token = auth_h[7:].strip()

        claims = verify_auth_token(token)
        if claims:
            # Pastor token seamlessly authorizes the pastor across all 4 Gateway congregations
            if claims.get("role") == "pastor":
                row = conn.execute(
                    "SELECT id, name, role, roles, position, title, email, avatar_initials FROM users WHERE role = 'pastor' ORDER BY id LIMIT 1"
                ).fetchone()
                if row:
                    u = self._format_user(row)
                    u["home_congregation"] = "all"
                    u["is_home_congregation"] = True
                    return u
            elif claims.get("cong") == cong:
                row = conn.execute(
                    "SELECT id, name, role, roles, position, title, email, avatar_initials FROM users WHERE id = ?",
                    (claims.get("uid"),),
                ).fetchone()
                if row:
                    u = self._format_user(row)
                    u["home_congregation"] = cong
                    u["is_home_congregation"] = True
                    return u
            else:
                # User from another congregation browsing this congregation:
                home_cong = normalize_congregation(claims.get("cong"))
                hconn = get_conn(home_cong)
                try:
                    row = hconn.execute(
                        "SELECT id, name, role, roles, position, title, email, avatar_initials FROM users WHERE id = ?",
                        (claims.get("uid"),),
                    ).fetchone()
                    if row:
                        u = self._format_user(row)
                        u["home_congregation"] = home_cong
                        u["home_congregation_name"] = CONGREGATIONS[home_cong]["full_name"]
                        # Elders share highest authority alongside Pastor across all 4 congregations
                        if u.get("role") == "elder" or "elder" in u.get("roles", []):
                            u["is_home_congregation"] = True
                            return u
                        u["is_home_congregation"] = False
                        u["home_roles"] = u["roles"]
                        # Other visiting leaders/members keep Personal Place tied to home_congregation, Public viewing here
                        u["roles"] = ["member"]
                        return u
                finally:
                    hconn.close()

        # Default unauthenticated user is Guest Visitor (public)
        guest = conn.execute(
            "SELECT id, name, role, roles, position, title, email, avatar_initials FROM users WHERE role = 'public' ORDER BY id LIMIT 1"
        ).fetchone()
        if guest:
            u = self._format_user(guest)
            u["home_congregation"] = cong
            u["is_home_congregation"] = True
            return u
        return {
            "id": 1,
            "name": "Guest Visitor",
            "role": "public",
            "roles": ["public"],
            "title": "Visitor",
            "email": "",
            "avatar_initials": "GV",
            "home_congregation": cong,
            "is_home_congregation": True,
        }

    def get_personal_conn(self, conn, cong, user):
        """Return the DB connection for a user's Personal Place (always their home congregation if browsing elsewhere)."""
        hc = user.get("home_congregation")
        if hc and hc != "all" and hc != cong:
            return get_conn(hc), True
        return conn, False

    def require_roles(self, user, allowed_roles, label=None):
        user_roles = user.get("roles") or [user.get("role")]
        if not any(r in allowed_roles for r in user_roles):
            needed = label or ", ".join(allowed_roles)
            self.send_error_json(403, f"Access restricted: only available to {needed}.")
            return False
        return True

    def is_directory_clerk(self, user):
        user_roles = user.get("roles") or [user.get("role")]
        if any(r in ("pastor", "elder") for r in user_roles):
            return True
        if "leader" in user_roles:
            pos = (user.get("position") or "").strip().lower()
            title = (user.get("title") or "").strip().lower()
            if "secretar" in pos or "clerk" in pos or (not pos and "secretar" in title):
                return True
        return False

    def require_directory_clerk(self, user):
        if not self.is_directory_clerk(user):
            self.send_error_json(403, "Access restricted: Directory & Clerk is only available to Secretary, Elders, and Pastors.")
            return False
        return True

    def save_base64_image(self, image_data, prefix):
        match = re.match(r"^data:image/(png|jpeg|jpg|webp|gif);base64,(.+)$", image_data or "", re.DOTALL)
        if not match:
            raise ValueError("Invalid image format. Please upload PNG, JPG, WEBP, or GIF.")
        ext = "jpg" if match.group(1) in ("jpeg", "jpg") else match.group(1)
        raw_bytes = base64.b64decode(match.group(2))
        filename = f"{prefix}_{int(time.time() * 1000)}.{ext}"
        os.makedirs(UPLOADS_DIR, exist_ok=True)
        with open(os.path.join(UPLOADS_DIR, filename), "wb") as f:
            f.write(raw_bytes)
        return f"/uploads/{filename}"

    def serve_static_file(self, base_dir, rel_path):
        rel_path = urllib.parse.unquote(rel_path).lstrip("/")
        full_path = os.path.realpath(os.path.join(base_dir, rel_path))
        base_real = os.path.realpath(base_dir)
        if not full_path.startswith(base_real + os.sep) and full_path != base_real:
            self.send_error_json(403, "Forbidden path")
            return
        if not os.path.isfile(full_path):
            self.send_error_json(404, "File not found")
            return
        ctype, _ = mimetypes.guess_type(full_path)
        if not ctype:
            ctype = "application/octet-stream"
        if ctype.startswith("text/") or ctype in ("application/javascript", "application/json", "application/manifest+json"):
            ctype += "; charset=utf-8"
        with open(full_path, "rb") as f:
            content = f.read()
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(content)

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        query = urllib.parse.parse_qs(parsed.query)

        if path == "/" or path == "/index.html":
            return self.serve_static_file(STATIC_DIR, "index.html")
        if path == "/manifest.json":
            return self.serve_static_file(STATIC_DIR, "manifest.json")
        if path == "/sw.js":
            return self.serve_static_file(STATIC_DIR, "sw.js")
        if path.startswith("/static/"):
            return self.serve_static_file(STATIC_DIR, path[len("/static/"):])
        if path.startswith("/uploads/"):
            return self.serve_static_file(UPLOADS_DIR, path[len("/uploads/"):])

        if not path.startswith("/api/"):
            return self.serve_static_file(STATIC_DIR, "index.html")

        cong = normalize_congregation(query.get("congregation", [None])[0] or self.get_congregation())
        conn = get_conn(cong)
        try:
            user = self.get_current_user(conn, cong)

            # Bootstrap
            if path == "/api/bootstrap":
                # Publicly list account names/roles (no emails/pins) only for login hints
                login_accounts = [
                    {
                        "id": r["id"],
                        "name": r["name"],
                        "role": r["role"],
                        "roles": [x.strip() for x in (r["roles"] or r["role"]).split(",") if x.strip()],
                        "title": r["title"],
                        "email": r["email"],
                        "avatar_initials": r["avatar_initials"],
                    }
                    for r in conn.execute("SELECT id, name, role, roles, position, title, email, avatar_initials FROM users WHERE role != 'public' ORDER BY id").fetchall()
                ]
                stats = {
                    "announcements": conn.execute("SELECT COUNT(*) FROM announcements").fetchone()[0],
                    "events": conn.execute("SELECT COUNT(*) FROM events").fetchone()[0],
                    "public_prayers": conn.execute("SELECT COUNT(*) FROM public_prayers WHERE status='active'").fetchone()[0],
                    "photos": conn.execute("SELECT COUNT(*) FROM photos").fetchone()[0],
                    "members": conn.execute("SELECT COUNT(*) FROM directory_people WHERE status='Member'").fetchone()[0],
                    "seekers": conn.execute("SELECT COUNT(*) FROM directory_people WHERE status='Seeker'").fetchone()[0],
                    "follow_ups": conn.execute("SELECT COUNT(*) FROM pastoral_visits WHERE follow_up_status='Needs Follow-up'").fetchone()[0],
                }
                banners = {
                    r["place"]: r["banner_image"]
                    for r in conn.execute("SELECT place, banner_image FROM space_settings").fetchall()
                    if r["banner_image"]
                }
                return self.send_json(
                    {
                        "congregation": CONGREGATIONS[cong],
                        "congregations": [CONGREGATIONS[c] for c in CONGREGATION_ORDER],
                        "user": user,
                        "login_accounts": login_accounts,
                        "stats": stats,
                        "space_banners": banners,
                    }
                )

            # MULTI-CONGREGATION PASTOR OVERVIEW (Pastor only)
            if path == "/api/pastor/overview-all":
                if not self.require_roles(user, ("pastor", "elder"), "pastors or elders"):
                    return
                cong_summaries = []
                all_followups = []
                all_absentees = []
                totals = {"members": 0, "seekers": 0, "visitors": 0, "follow_ups": 0, "absentees": 0, "latest_attendance": 0}

                for slug in CONGREGATION_ORDER:
                    c2 = get_conn(slug)
                    try:
                        m_cnt = c2.execute("SELECT COUNT(*) FROM directory_people WHERE status='Member'").fetchone()[0]
                        s_cnt = c2.execute("SELECT COUNT(*) FROM directory_people WHERE status='Seeker'").fetchone()[0]
                        v_cnt = c2.execute("SELECT COUNT(*) FROM directory_people WHERE status='Visitor'").fetchone()[0]
                        p_cnt = c2.execute("SELECT COUNT(*) FROM public_prayers WHERE status='active'").fetchone()[0]
                        latest_sess = c2.execute(
                            """
                            SELECT s.service_date, s.service_type, s.visitor_count,
                                   COALESCE(SUM(CASE WHEN r.present = 1 THEN 1 ELSE 0 END), 0) AS present_count
                            FROM attendance_sessions s
                            LEFT JOIN attendance_records r ON r.session_id = s.id
                            GROUP BY s.id
                            ORDER BY s.service_date DESC, s.id DESC
                            LIMIT 1
                            """
                        ).fetchone()
                        latest_total = (latest_sess["present_count"] + latest_sess["visitor_count"]) if latest_sess else 0

                        fups = rows_to_dicts(
                            c2.execute(
                                """
                                SELECT v.id, v.person_id, v.visit_date, v.visit_type, v.follow_up_date, v.summary,
                                       p.full_name AS person_name, p.status AS person_status
                                FROM pastoral_visits v
                                JOIN directory_people p ON p.id = v.person_id
                                WHERE v.follow_up_status = 'Needs Follow-up'
                                ORDER BY v.follow_up_date ASC, v.visit_date DESC
                                """
                            ).fetchall()
                        )
                        for f in fups:
                            f["congregation"] = slug
                            f["congregation_name"] = CONGREGATIONS[slug]["full_name"]
                            all_followups.append(f)

                        abs_list = compute_absentees(c2)
                        for a in abs_list:
                            a["congregation"] = slug
                            a["congregation_name"] = CONGREGATIONS[slug]["full_name"]
                            all_absentees.append(a)

                        cong_summaries.append(
                            {
                                "id": slug,
                                "name": CONGREGATIONS[slug]["name"],
                                "full_name": CONGREGATIONS[slug]["full_name"],
                                "accent": CONGREGATIONS[slug]["accent"],
                                "members": m_cnt,
                                "seekers": s_cnt,
                                "visitors": v_cnt,
                                "active_prayers": p_cnt,
                                "pending_followups": len(fups),
                                "absentees": len(abs_list),
                                "latest_attendance": latest_total,
                                "latest_attendance_date": latest_sess["service_date"] if latest_sess else "",
                            }
                        )
                        totals["members"] += m_cnt
                        totals["seekers"] += s_cnt
                        totals["visitors"] += v_cnt
                        totals["follow_ups"] += len(fups)
                        totals["absentees"] += len(abs_list)
                        totals["latest_attendance"] += latest_total
                    finally:
                        c2.close()

                return self.send_json(
                    {
                        "totals": totals,
                        "congregations": cong_summaries,
                        "follow_ups": all_followups,
                        "absentees": all_absentees,
                    }
                )

            # PUBLIC PLACE
            if path == "/api/announcements":
                rows = conn.execute("SELECT * FROM announcements ORDER BY pinned DESC, created_at DESC").fetchall()
                return self.send_json(rows_to_dicts(rows))

            if path == "/api/events":
                rows = rows_to_dicts(
                    conn.execute(
                        """
                        SELECT e.*,
                               COALESCE((SELECT SUM(guests_count) FROM event_rsvps r WHERE r.event_id = e.id), 0) AS rsvp_total,
                               COALESCE((SELECT COUNT(*) FROM event_rsvps r WHERE r.event_id = e.id), 0) AS rsvp_count
                        FROM events e
                        ORDER BY e.event_date ASC, e.start_time ASC
                        """
                    ).fetchall()
                )
                return self.send_json(rows)

            m = re.match(r"^/api/events/(\d+)/rsvps$", path)
            if m:
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                eid = int(m.group(1))
                rows = conn.execute("SELECT * FROM event_rsvps WHERE event_id = ? ORDER BY created_at DESC", (eid,)).fetchall()
                return self.send_json(rows_to_dicts(rows))

            if path == "/api/public-prayers":
                prayers = rows_to_dicts(
                    conn.execute(
                        "SELECT * FROM public_prayers ORDER BY CASE WHEN status='active' THEN 0 ELSE 1 END, created_at DESC"
                    ).fetchall()
                )
                encs = rows_to_dicts(
                    conn.execute("SELECT * FROM prayer_encouragements ORDER BY created_at ASC").fetchall()
                )
                enc_map = {}
                for e in encs:
                    enc_map.setdefault(e["prayer_id"], []).append(e)
                for p in prayers:
                    p["encouragements"] = enc_map.get(p["id"], [])
                return self.send_json(prayers)

            if path == "/api/congregation-info":
                info = row_to_dict(conn.execute("SELECT * FROM congregation_info WHERE id = 1").fetchone())
                return self.send_json(info or {})

            if path == "/api/ministries":
                rows = conn.execute("SELECT * FROM ministries ORDER BY category ASC, name ASC").fetchall()
                return self.send_json(rows_to_dicts(rows))

            if path == "/api/team":
                rows = conn.execute("SELECT * FROM team_members ORDER BY sort_order ASC, id ASC").fetchall()
                return self.send_json(rows_to_dicts(rows))

            if path == "/api/qr":
                target_url = (query.get("url", [""])[0] or "").strip()
                if not target_url:
                    return self.send_error_json(400, "Missing url parameter")
                fmt = (query.get("format", ["svg"])[0] or "svg").lower()
                if fmt == "png":
                    png = qr_to_png(target_url, scale=8)
                    self.send_response(200)
                    self.send_header("Content-Type", "image/png")
                    self.send_header("Content-Length", str(len(png)))
                    self.send_header("Cache-Control", "public, max-age=3600")
                    self.end_headers()
                    self.wfile.write(png)
                    return
                svg = qr_to_svg(target_url).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "image/svg+xml; charset=utf-8")
                self.send_header("Content-Length", str(len(svg)))
                self.send_header("Cache-Control", "public, max-age=3600")
                self.end_headers()
                self.wfile.write(svg)
                return

            if path == "/api/photos":
                rows = conn.execute("SELECT * FROM photos ORDER BY event_date DESC, created_at DESC").fetchall()
                return self.send_json(rows_to_dicts(rows))

            if path == "/api/sabbath":
                bulletin = row_to_dict(
                    conn.execute("SELECT * FROM sabbath_bulletins ORDER BY sabbath_date DESC, id DESC LIMIT 1").fetchone()
                )
                sermons = rows_to_dicts(
                    conn.execute("SELECT * FROM sermons ORDER BY sermon_date DESC, id DESC").fetchall()
                )
                return self.send_json({"bulletin": bulletin, "sermons": sermons})

            # LEADERSHIP PLACE (Directory & Clerk restricted to Secretary, Elders & Pastors)
            if path == "/api/directory":
                if not self.require_directory_clerk(user):
                    return
                rows = conn.execute(
                    "SELECT * FROM directory_people ORDER BY CASE status WHEN 'Member' THEN 0 WHEN 'Seeker' THEN 1 WHEN 'Visitor' THEN 2 ELSE 3 END, full_name ASC"
                ).fetchall()
                return self.send_json(rows_to_dicts(rows))

            # Privacy-safe name list for Attendance roll-call & Roster/Care Group autocomplete (all Leaders)
            if path == "/api/leadership/roster-names":
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                rows = conn.execute(
                    "SELECT id, full_name, status, household FROM directory_people ORDER BY CASE status WHEN 'Member' THEN 0 WHEN 'Seeker' THEN 1 WHEN 'Visitor' THEN 2 ELSE 3 END, full_name ASC"
                ).fetchall()
                return self.send_json(rows_to_dicts(rows))

            if path == "/api/attendance":
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                sessions = rows_to_dicts(
                    conn.execute(
                        """
                        SELECT s.*,
                               COALESCE(SUM(CASE WHEN r.present = 1 THEN 1 ELSE 0 END), 0) AS present_count,
                               COUNT(r.id) AS total_roster
                        FROM attendance_sessions s
                        LEFT JOIN attendance_records r ON r.session_id = s.id
                        GROUP BY s.id
                        ORDER BY s.service_date DESC, s.id DESC
                        """
                    ).fetchall()
                )
                session_id = query.get("session_id", [None])[0]
                active_records = {}
                if session_id:
                    recs = conn.execute(
                        "SELECT person_id, present FROM attendance_records WHERE session_id = ?",
                        (session_id,),
                    ).fetchall()
                    active_records = {r["person_id"]: bool(r["present"]) for r in recs}

                # Enhanced Attendance Analytics (Service-Type & Quarterly Averages + Consistency)
                by_type_map = {}
                quarter_map = {}
                for s in sessions:
                    tot = int(s["present_count"] or 0) + int(s["visitor_count"] or 0)
                    st = s["service_type"] or "Divine Worship"
                    bt = by_type_map.setdefault(st, {"service_type": st, "count": 0, "sum_present": 0, "sum_visitors": 0, "sum_total": 0, "peak": 0})
                    bt["count"] += 1
                    bt["sum_present"] += int(s["present_count"] or 0)
                    bt["sum_visitors"] += int(s["visitor_count"] or 0)
                    bt["sum_total"] += tot
                    bt["peak"] = max(bt["peak"], tot)

                    sdate = s["service_date"] or ""
                    if len(sdate) >= 7:
                        yr = sdate[:4]
                        try:
                            mo = int(sdate[5:7])
                            qlabel = f"{yr} Q{(mo - 1) // 3 + 1}"
                        except ValueError:
                            qlabel = yr
                        qm = quarter_map.setdefault(qlabel, {"quarter": qlabel, "sessions": 0, "sum_present": 0, "sum_visitors": 0, "sum_total": 0, "peak": 0})
                        qm["sessions"] += 1
                        qm["sum_present"] += int(s["present_count"] or 0)
                        qm["sum_visitors"] += int(s["visitor_count"] or 0)
                        qm["sum_total"] += tot
                        qm["peak"] = max(qm["peak"], tot)

                by_type = []
                for v in by_type_map.values():
                    c = max(1, v["count"])
                    by_type.append({
                        "service_type": v["service_type"],
                        "sessions": v["count"],
                        "avg_present": round(v["sum_present"] / c, 1),
                        "avg_visitors": round(v["sum_visitors"] / c, 1),
                        "avg_total": round(v["sum_total"] / c, 1),
                        "peak": v["peak"],
                    })
                quarterly = []
                for k in sorted(quarter_map.keys(), reverse=True):
                    v = quarter_map[k]
                    c = max(1, v["sessions"])
                    quarterly.append({
                        "quarter": v["quarter"],
                        "sessions": v["sessions"],
                        "avg_present": round(v["sum_present"] / c, 1),
                        "avg_visitors": round(v["sum_visitors"] / c, 1),
                        "avg_total": round(v["sum_total"] / c, 1),
                        "total_visitors": v["sum_visitors"],
                        "peak": v["peak"],
                    })

                return self.send_json({
                    "sessions": sessions,
                    "records": active_records,
                    "analytics": {"by_type": by_type, "quarterly": quarterly},
                })

            if path == "/api/minutes":
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                mins = rows_to_dicts(
                    conn.execute("SELECT * FROM leadership_minutes ORDER BY meeting_date DESC, id DESC").fetchall()
                )
                decs = rows_to_dicts(
                    conn.execute("SELECT * FROM leadership_decisions ORDER BY decision_date DESC, motion_number DESC").fetchall()
                )
                return self.send_json({"minutes": mins, "decisions": decs})

            if path == "/api/decisions":
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                decs = rows_to_dicts(
                    conn.execute("SELECT * FROM leadership_decisions ORDER BY decision_date DESC, motion_number DESC").fetchall()
                )
                return self.send_json(decs)

            if path == "/api/roster":
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                rows = rows_to_dicts(conn.execute("SELECT * FROM duty_rosters ORDER BY sabbath_date ASC, id ASC").fetchall())
                confs = rows_to_dicts(conn.execute("SELECT * FROM duty_confirmations ORDER BY updated_at DESC").fetchall())
                conf_by_r = {}
                for c in confs:
                    conf_by_r.setdefault(c["roster_id"], []).append(c)
                for r in rows:
                    r["confirmations"] = conf_by_r.get(r["id"], [])
                return self.send_json(rows)

            # Connect Cards & Event RSVP Hub (Leaders only)
            if path == "/api/leadership/connect-hub":
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                cards = rows_to_dicts(
                    conn.execute("SELECT * FROM connect_cards ORDER BY CASE status WHEN 'New' THEN 0 WHEN 'Welcomed' THEN 1 ELSE 2 END, created_at DESC, id DESC").fetchall()
                )
                rsvp_rows = rows_to_dicts(
                    conn.execute(
                        """
                        SELECT r.*, e.title AS event_title, e.event_date, e.start_time, e.location, e.category AS event_category
                        FROM event_rsvps r
                        JOIN events e ON e.id = r.event_id
                        ORDER BY e.event_date ASC, r.created_at DESC
                        """
                    ).fetchall()
                )
                events_with_rsvps = rows_to_dicts(
                    conn.execute(
                        """
                        SELECT e.id, e.title, e.event_date, e.start_time, e.location, e.category,
                               COUNT(r.id) AS rsvp_count,
                               COALESCE(SUM(r.guests_count), 0) AS total_guests
                        FROM events e
                        LEFT JOIN event_rsvps r ON r.event_id = e.id
                        GROUP BY e.id
                        ORDER BY e.event_date ASC, e.start_time ASC
                        """
                    ).fetchall()
                )
                return self.send_json({"connect_cards": cards, "rsvps": rsvp_rows, "events_summary": events_with_rsvps})

            # Church Clerk: Membership Transfers & Readings (Secretary, Elders & Pastors only)
            if path == "/api/transfers":
                if not self.require_directory_clerk(user):
                    return
                rows = conn.execute(
                    """
                    SELECT * FROM membership_transfers
                    ORDER BY CASE status
                        WHEN 'First Reading' THEN 0
                        WHEN 'Second Reading' THEN 1
                        WHEN 'Requested' THEN 2
                        WHEN 'Voted & Completed' THEN 3
                        ELSE 4 END, updated_at DESC, id DESC
                    """
                ).fetchall()
                return self.send_json(rows_to_dicts(rows))

            # Church Finances & Department Budgets (Leaders only)
            if path == "/api/finances":
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                budgets = rows_to_dicts(conn.execute("SELECT * FROM finance_budgets ORDER BY fiscal_year DESC, department ASC").fetchall())
                txs = rows_to_dicts(conn.execute("SELECT * FROM finance_transactions ORDER BY tx_date DESC, id DESC").fetchall())
                total_offerings = round(sum(float(t["amount"] or 0) for t in txs if t["tx_type"] == "Offering"), 2)
                total_expenses = round(sum(float(t["amount"] or 0) for t in txs if t["tx_type"] == "Expense"), 2)
                spent_by_dept = {}
                income_by_dept = {}
                for t in txs:
                    dept = t["department"]
                    if t["tx_type"] == "Expense":
                        spent_by_dept[dept] = round(spent_by_dept.get(dept, 0.0) + float(t["amount"] or 0), 2)
                    else:
                        income_by_dept[dept] = round(income_by_dept.get(dept, 0.0) + float(t["amount"] or 0), 2)
                for b in budgets:
                    dept = b["department"]
                    b["spent"] = spent_by_dept.get(dept, 0.0)
                    b["income"] = income_by_dept.get(dept, 0.0)
                    b["remaining"] = round(float(b["annual_budget"] or 0) - b["spent"], 2)
                    b["pct_used"] = round((b["spent"] / float(b["annual_budget"])) * 100, 1) if float(b["annual_budget"] or 0) > 0 else 0.0
                return self.send_json({
                    "budgets": budgets,
                    "transactions": txs,
                    "summary": {
                        "total_offerings": total_offerings,
                        "total_expenses": total_expenses,
                        "net_balance": round(total_offerings - total_expenses, 2),
                        "total_annual_budget": round(sum(float(b["annual_budget"] or 0) for b in budgets), 2),
                    },
                })

            # Safe Church: AdSafe / WWCC & Volunteer Clearances (Secretary, Elders & Pastors only)
            if path == "/api/clearances":
                if not self.require_directory_clerk(user):
                    return
                rows = conn.execute("SELECT * FROM volunteer_clearances ORDER BY person_name ASC, id ASC").fetchall()
                return self.send_json(rows_to_dicts(rows))

            # Church Officers Board (8 Gateway Leadership Positions — Secretary, Elders & Pastors only)
            if path == "/api/officers":
                if not self.require_directory_clerk(user):
                    return
                rows = conn.execute("SELECT * FROM church_officers ORDER BY sort_order ASC, id ASC").fetchall()
                return self.send_json(rows_to_dicts(rows))

            # Care Groups, Live Member Rosters & Weekly Check-In Logs (Leaders only)
            if path == "/api/care-groups":
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                groups = rows_to_dicts(conn.execute("SELECT * FROM care_groups ORDER BY status ASC, name ASC").fetchall())
                all_logs = rows_to_dicts(conn.execute("SELECT * FROM care_group_logs ORDER BY meeting_date DESC, id DESC").fetchall())
                all_mems = rows_to_dicts(conn.execute("SELECT * FROM care_group_members ORDER BY member_name ASC, id ASC").fetchall())
                logs_by_group = {}
                for lg in all_logs:
                    logs_by_group.setdefault(lg["group_id"], []).append(lg)
                mems_by_group = {}
                for mb in all_mems:
                    mems_by_group.setdefault(mb["group_id"], []).append(mb)
                for g in groups:
                    g["logs"] = logs_by_group.get(g["id"], [])[:8]
                    gm = mems_by_group.get(g["id"], [])
                    g["enrolled_members"] = gm
                    g["enrolled_count"] = len(gm)
                return self.send_json(groups)

            # Personal Ministry List — live view of all congregation Bible Study Friends synced with Personal Place (Leaders only)
            if path == "/api/leadership/personal-ministry":
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                studies = rows_to_dicts(
                    conn.execute(
                        """
                        SELECT ds.*,
                               u.name AS discipler_name,
                               u.email AS discipler_email,
                               u.role AS discipler_role,
                               u.position AS discipler_position,
                               u.avatar_initials AS discipler_initials
                        FROM discipleship_studies ds
                        LEFT JOIN users u ON u.id = ds.user_id
                        ORDER BY CASE ds.status
                            WHEN 'Baptism Prep' THEN 0
                            WHEN 'Active' THEN 1
                            WHEN 'Paused' THEN 2
                            ELSE 3 END,
                            ds.updated_at DESC, ds.id DESC
                        """
                    ).fetchall()
                )
                disciplers = rows_to_dicts(
                    conn.execute(
                        "SELECT id, name, role, position, email, avatar_initials FROM users WHERE role != 'public' ORDER BY name ASC"
                    ).fetchall()
                )
                return self.send_json({"studies": studies, "disciplers": disciplers})

            # Sabbath School Classes & Teacher Rotation with Quarterly Member Enrollments (Leaders only)
            if path == "/api/sabbath-school":
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                quarter = (query.get("quarter", ["2026 Q4"])[0] or "2026 Q4").strip()
                classes = rows_to_dicts(conn.execute("SELECT * FROM sabbath_school_classes ORDER BY id ASC").fetchall())
                enroll_rows = rows_to_dicts(
                    conn.execute(
                        "SELECT * FROM sabbath_school_enrollments WHERE quarter = ? ORDER BY member_name ASC, id ASC",
                        (quarter,),
                    ).fetchall()
                )
                by_class = {}
                for er in enroll_rows:
                    by_class.setdefault(er["class_id"], []).append(er)
                for c in classes:
                    c_enr = by_class.get(c["id"], [])
                    c["quarter"] = quarter
                    c["enrolled_count"] = len(c_enr)
                    c["enrollments"] = c_enr
                return self.send_json(classes)

            # Annual Ministry & Evangelism Roadmap Q1-Q4 (Leaders only)
            if path == "/api/roadmap":
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                rows = conn.execute("SELECT * FROM ministry_roadmap ORDER BY plan_year DESC, quarter ASC, target_date ASC, id ASC").fetchall()
                return self.send_json(rows_to_dicts(rows))

            # Room Bookings & Church Assets / Key Register (Leaders only)
            if path == "/api/facilities":
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                bookings = rows_to_dicts(conn.execute("SELECT * FROM room_bookings ORDER BY booking_date ASC, start_time ASC").fetchall())
                assets = rows_to_dicts(conn.execute("SELECT * FROM church_assets ORDER BY category ASC, item_name ASC").fetchall())
                return self.send_json({"bookings": bookings, "assets": assets})

            # CSV EXPORTS
            if path == "/api/export/directory":
                if not self.require_directory_clerk(user):
                    return
                rows = conn.execute("SELECT full_name, status, household, phone, email, address, birthday, baptism_date, ministries, seeker_stage, notes FROM directory_people ORDER BY status, full_name").fetchall()
                return self.send_csv(
                    f"gateway_{cong}_directory.csv",
                    ["Full Name", "Status", "Household", "Phone", "Email", "Address", "Birthday", "Baptism Date", "Ministries", "Seeker Stage", "Notes"],
                    [list(r) for r in rows],
                )

            if path == "/api/export/attendance":
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                rows = conn.execute(
                    """
                    SELECT s.service_date, s.service_type,
                           COALESCE(SUM(CASE WHEN r.present = 1 THEN 1 ELSE 0 END), 0) AS roster_present,
                           s.visitor_count,
                           COALESCE(SUM(CASE WHEN r.present = 1 THEN 1 ELSE 0 END), 0) + s.visitor_count AS total,
                           s.recorded_by, s.notes
                    FROM attendance_sessions s
                    LEFT JOIN attendance_records r ON r.session_id = s.id
                    GROUP BY s.id
                    ORDER BY s.service_date DESC
                    """
                ).fetchall()
                return self.send_csv(
                    f"gateway_{cong}_attendance.csv",
                    ["Service Date", "Service Type", "Members & Seekers Present", "Guests", "Total Attendance", "Recorded By", "Notes"],
                    [list(r) for r in rows],
                )

            if path == "/api/export/decisions":
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                rows = conn.execute("SELECT motion_number, decision_date, due_date, priority, title, category, outcome, status, owner, details FROM leadership_decisions ORDER BY decision_date DESC, motion_number DESC").fetchall()
                return self.send_csv(
                    f"gateway_{cong}_decisions.csv",
                    ["Motion #", "Date", "Due Date", "Priority", "Decision Title", "Category", "Vote Outcome", "Status", "Action Owner", "Details"],
                    [list(r) for r in rows],
                )

            if path == "/api/export/rsvps":
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                rows = conn.execute(
                    """
                    SELECT e.event_date, e.title, r.name, r.email, r.guests_count, r.note, r.created_at
                    FROM event_rsvps r
                    JOIN events e ON e.id = r.event_id
                    ORDER BY e.event_date ASC, r.created_at DESC
                    """
                ).fetchall()
                return self.send_csv(
                    f"gateway_{cong}_event_rsvps.csv",
                    ["Event Date", "Event Title", "Guest Name", "Email", "Party Size", "Note", "Submitted At"],
                    [list(r) for r in rows],
                )

            if path == "/api/export/personal-ministry":
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                rows = conn.execute(
                    """
                    SELECT ds.friend_name, COALESCE(u.name, 'Unassigned') AS discipler_name,
                           COALESCE(u.position, u.role, '') AS position,
                           ds.status, ds.current_lesson, ds.meeting_schedule,
                           ds.prayer_focus, ds.questions_notes, ds.updated_at
                    FROM discipleship_studies ds
                    LEFT JOIN users u ON u.id = ds.user_id
                    ORDER BY CASE ds.status WHEN 'Baptism Prep' THEN 0 WHEN 'Active' THEN 1 ELSE 2 END, ds.updated_at DESC
                    """
                ).fetchall()
                return self.send_csv(
                    f"gateway_{cong}_personal_ministry_list.csv",
                    ["Seeker / Bible Study Friend", "Studying With (Member)", "Position", "Status", "Current Lesson", "Meeting Schedule", "Prayer Focus", "Study Notes", "Last Updated"],
                    [list(r) for r in rows],
                )

            if path == "/api/export/finances":
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                rows = conn.execute(
                    "SELECT tx_date, tx_type, department, description, amount, reference, recorded_by FROM finance_transactions ORDER BY tx_date DESC, id DESC"
                ).fetchall()
                return self.send_csv(
                    f"gateway_{cong}_finances.csv",
                    ["Date", "Type", "Department", "Description", "Amount (AUD)", "Reference", "Recorded By"],
                    [list(r) for r in rows],
                )

            if path == "/api/export/clearances":
                if not self.require_directory_clerk(user):
                    return
                rows = conn.execute(
                    "SELECT person_name, ministry_role, wwcc_number, wwcc_expiry, adsafe_status, adsafe_date, first_aid_expiry, food_safety_expiry, verified_by, notes FROM volunteer_clearances ORDER BY person_name ASC"
                ).fetchall()
                return self.send_csv(
                    f"gateway_{cong}_safe_church_clearances.csv",
                    ["Volunteer Name", "Ministry Role", "WWCC Number", "WWCC Expiry", "AdSafe Status", "AdSafe Completed", "First Aid Expiry", "Food Safety Expiry", "Verified By", "Notes"],
                    [list(r) for r in rows],
                )

            if path == "/api/export/officers":
                if not self.require_directory_clerk(user):
                    return
                rows = conn.execute(
                    "SELECT position_label, person_name, term_year, phone, email, notes FROM church_officers ORDER BY sort_order ASC, id ASC"
                ).fetchall()
                return self.send_csv(
                    f"gateway_{cong}_church_officers.csv",
                    ["Leadership Position", "Officer Name", "Term", "Phone", "Email", "Ministry Scope / Notes"],
                    [list(r) for r in rows],
                )

            if path == "/api/export/sabbath-school":
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                quarter = (query.get("quarter", ["2026 Q4"])[0] or "2026 Q4").strip()
                cls_rows = conn.execute(
                    "SELECT id, class_name, division, room, lead_teacher, backup_teacher, next_sabbath_teacher, quarterly_guide, avg_attendance, notes FROM sabbath_school_classes ORDER BY id ASC"
                ).fetchall()
                enr_rows = conn.execute(
                    "SELECT class_id, member_name FROM sabbath_school_enrollments WHERE quarter = ? ORDER BY member_name ASC",
                    (quarter,),
                ).fetchall()
                enr_map = {}
                for er in enr_rows:
                    enr_map.setdefault(er["class_id"], []).append(er["member_name"])
                out_rows = []
                for r in cls_rows:
                    names = enr_map.get(r["id"], [])
                    out_rows.append([
                        quarter, r["class_name"], r["division"], r["room"], r["lead_teacher"],
                        r["backup_teacher"], r["next_sabbath_teacher"], r["quarterly_guide"],
                        r["avg_attendance"], len(names), ", ".join(names), r["notes"]
                    ])
                return self.send_csv(
                    f"gateway_{cong}_sabbath_school_{quarter.replace(' ', '_')}.csv",
                    ["Quarter", "Class Name", "Division", "Room", "Lead Teacher", "Backup Teacher", "Next Sabbath Teacher", "Quarterly Guide", "Avg Attendance", "Enrolled Count", "Enrolled Members", "Notes"],
                    out_rows,
                )

            # PASTORAL PLACE (Pastors & Congregation Elders)
            if path == "/api/pastoral/overview":
                if not self.require_roles(user, ("pastor", "elder"), "pastors or elders"):
                    return
                people = rows_to_dicts(
                    conn.execute(
                        """
                        SELECT p.*,
                               (SELECT COUNT(*) FROM pastoral_visits v WHERE v.person_id = p.id) AS visit_count,
                               (SELECT MAX(v.visit_date) FROM pastoral_visits v WHERE v.person_id = p.id) AS last_visit_date,
                               (SELECT COUNT(*) FROM pastoral_notes n WHERE n.person_id = p.id) AS note_count,
                               (SELECT COUNT(*) FROM pastoral_notes n WHERE n.person_id = p.id AND n.is_flagged = 1) AS flagged_notes,
                               (SELECT COUNT(*) FROM pastoral_visits v WHERE v.person_id = p.id AND v.follow_up_status = 'Needs Follow-up') AS pending_followups
                        FROM directory_people p
                        ORDER BY pending_followups DESC, flagged_notes DESC, p.full_name ASC
                        """
                    ).fetchall()
                )
                visits = rows_to_dicts(
                    conn.execute(
                        """
                        SELECT v.*, p.full_name AS person_name, p.status AS person_status
                        FROM pastoral_visits v
                        JOIN directory_people p ON p.id = v.person_id
                        ORDER BY v.visit_date DESC, v.id DESC
                        """
                    ).fetchall()
                )
                absentees = compute_absentees(conn)
                return self.send_json({"people": people, "visits": visits, "absentees": absentees})

            if path == "/api/pastoral/users":
                if not self.require_roles(user, ("pastor", "elder"), "pastors or elders"):
                    return
                rows = conn.execute("SELECT id, name, role, roles, position, title, email, avatar_initials FROM users WHERE role != 'public' ORDER BY id ASC").fetchall()
                return self.send_json([self._format_user(r) for r in rows])

            m = re.match(r"^/api/pastoral/member/(\d+)$", path)
            if m:
                if not self.require_roles(user, ("pastor", "elder"), "pastors or elders"):
                    return
                pid = int(m.group(1))
                person = row_to_dict(conn.execute("SELECT * FROM directory_people WHERE id = ?", (pid,)).fetchone())
                if not person:
                    return self.send_error_json(404, "Member not found")
                visits = rows_to_dicts(
                    conn.execute("SELECT * FROM pastoral_visits WHERE person_id = ? ORDER BY visit_date DESC, id DESC", (pid,)).fetchall()
                )
                notes = rows_to_dicts(
                    conn.execute("SELECT * FROM pastoral_notes WHERE person_id = ? ORDER BY is_flagged DESC, created_at DESC", (pid,)).fetchall()
                )
                return self.send_json({"person": person, "visits": visits, "notes": notes})

            # PERSONAL PLACE (Registered members, leaders, elders, and pastors — scoped to home congregation)
            # Public Q&A (Ask Pastors & Elders — Open to everyone including Guests)
            if path == "/api/qa":
                return self.send_json(fetch_qa_questions(conn, user))

            if path in (
                "/api/personal/prayers",
                "/api/personal/devotions",
                "/api/personal/inventory",
                "/api/personal/discipleship",
                "/api/personal/sabbath-school",
                "/api/personal/care-groups",
                "/api/personal/qa",
                "/api/personal/serving",
                "/api/personal/sermon-notes",
                "/api/personal/memory",
                "/api/personal/profile",
                "/api/personal/gifts",
            ):
                if not self.require_roles(user, ("member", "leader", "elder", "pastor"), "registered members"):
                    return
                pconn, close_p = self.get_personal_conn(conn, cong, user)
                try:
                    if path == "/api/personal/serving":
                        uname_full = (user.get("name") or "").strip().lower()
                        uname_core = re.sub(r"^(pastor|elder|dr\.?)\s+", "", uname_full).strip()
                        uemail = (user.get("email") or "").strip().lower()
                        rosters = rows_to_dicts(pconn.execute("SELECT * FROM duty_rosters ORDER BY sabbath_date ASC, id ASC").fetchall())
                        confs = rows_to_dicts(pconn.execute("SELECT * FROM duty_confirmations ORDER BY updated_at DESC").fetchall())
                        conf_map = {}
                        for cf in confs:
                            conf_map[(cf["roster_id"], cf["role_slot"].lower())] = cf
                        slot_defs = [
                            ("speaker", "Speaker"),
                            ("elder_host", "Elder on Duty / Host"),
                            ("song_leader", "Song Leader"),
                            ("pianist", "Pianist / Music"),
                            ("av_tech", "AV & Livestream"),
                            ("deacons", "Deacons / Greeters"),
                            ("childrens_story", "Children's Story"),
                            ("hospitality", "Hospitality / Potluck"),
                        ]
                        my_duties = []
                        for r in rosters:
                            for col, label in slot_defs:
                                val = (r.get(col) or "").strip()
                                vlow = val.lower()
                                if not vlow:
                                    continue
                                if (uname_full and uname_full in vlow) or (len(uname_core) >= 4 and uname_core in vlow):
                                    cf = conf_map.get((r["id"], label.lower()))
                                    my_duties.append({
                                        "roster_id": r["id"],
                                        "sabbath_date": r["sabbath_date"],
                                        "role_slot": label,
                                        "assigned_text": val,
                                        "roster_notes": r.get("notes") or "",
                                        "status": cf["status"] if cf else "Pending",
                                        "note": cf["note"] if cf else "",
                                        "updated_at": cf["updated_at"] if cf else "",
                                    })
                        ss_classes = rows_to_dicts(pconn.execute("SELECT * FROM sabbath_school_classes ORDER BY id ASC").fetchall())
                        ss_teaching = []
                        for sc in ss_classes:
                            for col, label in (("lead_teacher", "Lead Teacher"), ("backup_teacher", "Backup Teacher"), ("next_sabbath_teacher", "Next Sabbath Teacher")):
                                val = (sc.get(col) or "").strip()
                                vlow = val.lower()
                                if vlow and ((uname_full and uname_full in vlow) or (len(uname_core) >= 4 and uname_core in vlow)):
                                    ss_teaching.append({
                                        "class_id": sc["id"],
                                        "class_name": sc["class_name"],
                                        "room": sc.get("room") or "",
                                        "role": label,
                                        "quarterly_guide": sc.get("quarterly_guide") or "",
                                    })
                        rsvps = rows_to_dicts(
                            pconn.execute(
                                """
                                SELECT r.*, e.title AS event_title, e.event_date, e.start_time, e.location, e.category
                                FROM event_rsvps r
                                JOIN events e ON e.id = r.event_id
                                WHERE LOWER(r.name) = ? OR (r.email != '' AND LOWER(r.email) = ?)
                                ORDER BY e.event_date ASC
                                """,
                                (uname_full, uemail),
                            ).fetchall()
                        )
                        return self.send_json({
                            "duties": my_duties,
                            "ss_teaching": ss_teaching,
                            "rsvps": rsvps,
                        })

                    if path == "/api/personal/sermon-notes":
                        notes = rows_to_dicts(
                            pconn.execute(
                                "SELECT * FROM sermon_notes WHERE user_id = ? ORDER BY sermon_date DESC, updated_at DESC",
                                (user["id"],),
                            ).fetchall()
                        )
                        bul = row_to_dict(pconn.execute("SELECT * FROM sabbath_bulletins ORDER BY sabbath_date DESC, id DESC LIMIT 1").fetchone())
                        sermons = rows_to_dicts(pconn.execute("SELECT * FROM sermons ORDER BY sermon_date DESC, id DESC LIMIT 12").fetchall())
                        return self.send_json({"notes": notes, "current_bulletin": bul, "recent_sermons": sermons})

                    if path == "/api/personal/memory":
                        verses = rows_to_dicts(
                            pconn.execute(
                                "SELECT * FROM memory_progress WHERE user_id = ? ORDER BY CASE mastery WHEN 'learning' THEN 0 WHEN 'practicing' THEN 1 ELSE 2 END, id ASC",
                                (user["id"],),
                            ).fetchall()
                        )
                        if not verses:
                            defaults = [
                                ("1 John 5:11-12", "And this is the testimony: that God has given us eternal life, and this life is in His Son. He who has the Son has life.", "FAST Foundations", "learning", 0, ""),
                                ("Isaiah 41:10", "Fear not, for I am with you; be not dismayed, for I am your God. I will strengthen you, yes, I will help you, I will uphold you with My righteous right hand.", "Assurance & Peace", "learning", 0, ""),
                                ("Isaiah 58:13-14", "If you turn away your foot from the Sabbath, from doing your pleasure on My holy day, and call the Sabbath a delight, then you shall delight yourself in the Lord.", "Adventist Identity", "learning", 0, ""),
                                ("Hebrews 6:19", "This hope we have as an anchor of the soul, both sure and steadfast, and which enters the Presence behind the veil.", "Sanctuary & Hope", "learning", 0, ""),
                            ]
                            for v in defaults:
                                pconn.execute(
                                    "INSERT INTO memory_progress (user_id, verse_ref, verse_text, theme, mastery, review_count, last_reviewed) VALUES (?, ?, ?, ?, ?, ?, ?)",
                                    (user["id"],) + v,
                                )
                            pconn.commit()
                            verses = rows_to_dicts(pconn.execute("SELECT * FROM memory_progress WHERE user_id = ? ORDER BY id ASC", (user["id"],)).fetchall())
                        gratitude = rows_to_dicts(
                            pconn.execute("SELECT * FROM gratitude_entries WHERE user_id = ? ORDER BY entry_date DESC, id DESC LIMIT 30", (user["id"],)).fetchall()
                        )
                        return self.send_json({"verses": verses, "gratitude": gratitude})

                    if path == "/api/personal/profile":
                        uname_full = (user.get("name") or "").strip()
                        uname_core = re.sub(r"^(Pastor|Elder|Dr\.?)\s+", "", uname_full, flags=re.IGNORECASE).strip()
                        uemail = (user.get("email") or "").strip()
                        person = None
                        if uemail:
                            person = row_to_dict(pconn.execute("SELECT * FROM directory_people WHERE LOWER(email) = LOWER(?) LIMIT 1", (uemail,)).fetchone())
                        if not person:
                            person = row_to_dict(
                                pconn.execute(
                                    "SELECT * FROM directory_people WHERE LOWER(full_name) = LOWER(?) OR LOWER(full_name) = LOWER(?) LIMIT 1",
                                    (uname_full, uname_core),
                                ).fetchone()
                            )
                        household_members = []
                        if person and (person.get("household") or "").strip():
                            household_members = rows_to_dicts(
                                pconn.execute(
                                    "SELECT id, full_name, status, birthday, ministries FROM directory_people WHERE LOWER(household) = LOWER(?) ORDER BY full_name ASC",
                                    (person["household"],),
                                ).fetchall()
                            )
                        return self.send_json({
                            "user": {
                                "id": user["id"],
                                "name": user["name"],
                                "email": user.get("email") or "",
                                "role": user["role"],
                                "position": user.get("position") or "",
                                "title": user.get("title") or "",
                            },
                            "directory_record": person,
                            "household_members": household_members,
                        })

                    if path == "/api/personal/gifts":
                        saved = row_to_dict(pconn.execute("SELECT * FROM spiritual_gifts WHERE user_id = ?", (user["id"],)).fetchone())
                        mins = rows_to_dicts(pconn.execute("SELECT * FROM ministries ORDER BY id ASC").fetchall())
                        return self.send_json({"profile": saved, "ministries": mins})

                    if path == "/api/personal/qa":
                        all_qs = fetch_qa_questions(pconn, user)
                        my_qs = [q for q in all_qs if q["is_mine"]]
                        my_ans = rows_to_dicts(
                            pconn.execute(
                                """
                                SELECT a.*, q.title AS question_title, q.category AS question_category, q.status AS question_status
                                FROM qa_answers a
                                JOIN qa_questions q ON q.id = a.question_id
                                WHERE a.user_id = ?
                                ORDER BY a.created_at DESC, a.id DESC
                                """,
                                (user["id"],),
                            ).fetchall()
                        )
                        open_qs = [q for q in all_qs if q["status"] == "open"]
                        return self.send_json({
                            "my_questions": my_qs,
                            "my_answers": my_ans,
                            "open_questions": open_qs,
                            "all_questions_count": len(all_qs),
                        })
                    if path == "/api/personal/care-groups":
                        groups = rows_to_dicts(pconn.execute("SELECT * FROM care_groups ORDER BY CASE status WHEN 'On Break' THEN 1 ELSE 0 END, name ASC").fetchall())
                        all_mems = rows_to_dicts(pconn.execute("SELECT * FROM care_group_members ORDER BY member_name ASC").fetchall())
                        counts = {}
                        my_mem = None
                        for mb in all_mems:
                            counts[mb["group_id"]] = counts.get(mb["group_id"], 0) + 1
                            if (mb["user_id"] and mb["user_id"] == user["id"]) or (mb["member_name"].strip().lower() == (user.get("name") or "").strip().lower()):
                                my_mem = mb
                        for g in groups:
                            g["enrolled_count"] = counts.get(g["id"], 0)
                            g["is_member"] = bool(my_mem and my_mem["group_id"] == g["id"])
                        return self.send_json({"groups": groups, "my_membership": my_mem})
                    if path == "/api/personal/sabbath-school":
                        quarter = (query.get("quarter", ["2026 Q4"])[0] or "2026 Q4").strip()
                        quarters = ["2026 Q4", "2027 Q1", "2027 Q2", "2027 Q3", "2027 Q4"]
                        classes = rows_to_dicts(pconn.execute("SELECT * FROM sabbath_school_classes ORDER BY id ASC").fetchall())
                        enr_q = rows_to_dicts(
                            pconn.execute(
                                "SELECT * FROM sabbath_school_enrollments WHERE quarter = ? ORDER BY member_name ASC",
                                (quarter,),
                            ).fetchall()
                        )
                        counts = {}
                        my_enr = None
                        for er in enr_q:
                            counts[er["class_id"]] = counts.get(er["class_id"], 0) + 1
                            if (er["user_id"] and er["user_id"] == user["id"]) or (er["member_name"].strip().lower() == (user.get("name") or "").strip().lower()):
                                my_enr = er
                        for c in classes:
                            c["enrolled_count"] = counts.get(c["id"], 0)
                            c["is_enrolled"] = bool(my_enr and my_enr["class_id"] == c["id"])
                        all_mine = rows_to_dicts(
                            pconn.execute(
                                """
                                SELECT e.*, c.class_name, c.division, c.room, c.lead_teacher
                                FROM sabbath_school_enrollments e
                                JOIN sabbath_school_classes c ON c.id = e.class_id
                                WHERE e.user_id = ? OR LOWER(e.member_name) = LOWER(?)
                                ORDER BY e.quarter ASC
                                """,
                                (user["id"], user.get("name") or ""),
                            ).fetchall()
                        )
                        return self.send_json({
                            "quarter": quarter,
                            "quarters": quarters,
                            "classes": classes,
                            "my_enrollment": my_enr,
                            "all_my_enrollments": all_mine,
                        })
                    if path == "/api/personal/prayers":
                        rows = pconn.execute(
                            "SELECT * FROM personal_prayers WHERE user_id = ? ORDER BY CASE status WHEN 'praying' THEN 0 ELSE 1 END, created_at DESC",
                            (user["id"],),
                        ).fetchall()
                        return self.send_json(rows_to_dicts(rows))

                    if path == "/api/personal/devotions":
                        rows = pconn.execute(
                            """
                            SELECT d.*,
                                   COALESCE(e.completed, 0) AS completed,
                                   COALESCE(e.reflection_note, '') AS reflection_note,
                                   e.updated_at AS entry_updated_at
                            FROM devotions d
                            LEFT JOIN devotion_entries e ON e.devotion_id = d.id AND e.user_id = ?
                            ORDER BY d.day_number ASC
                            """,
                            (user["id"],),
                        ).fetchall()
                        return self.send_json(rows_to_dicts(rows))

                    if path == "/api/personal/inventory":
                        ensure_user_curriculum(pconn, user["id"])
                        rows = pconn.execute(
                            "SELECT * FROM bible_inventory WHERE user_id = ? ORDER BY track ASC, sort_order ASC, id ASC",
                            (user["id"],),
                        ).fetchall()
                        return self.send_json(rows_to_dicts(rows))

                    if path == "/api/personal/discipleship":
                        rows = pconn.execute(
                            "SELECT * FROM discipleship_studies WHERE user_id = ? ORDER BY CASE status WHEN 'Baptism Prep' THEN 0 WHEN 'Active' THEN 1 ELSE 2 END, updated_at DESC",
                            (user["id"],),
                        ).fetchall()
                        return self.send_json(rows_to_dicts(rows))
                finally:
                    if close_p:
                        pconn.close()

            return self.send_error_json(404, "API route not found")
        except Exception as e:
            return self.send_error_json(500, str(e))
        finally:
            conn.close()

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        cong = self.get_congregation()
        conn = get_conn(cong)
        try:
            user = self.get_current_user(conn, cong)
            data = self.read_json_body()

            # AUTH LOGIN
            if path == "/api/auth/login":
                identifier = (data.get("identifier") or "").strip()
                user_id = data.get("user_id")
                password = (data.get("password") or "").strip()

                row = None
                if user_id:
                    row = conn.execute("SELECT * FROM users WHERE id = ? AND role != 'public'", (int(user_id),)).fetchone()
                elif identifier:
                    row = conn.execute(
                        "SELECT * FROM users WHERE (LOWER(email) = LOWER(?) OR LOWER(name) = LOWER(?)) AND role != 'public' LIMIT 1",
                        (identifier, identifier),
                    ).fetchone()
                if not row:
                    return self.send_error_json(401, "Account not found in this congregation.")
                if not verify_password(password, row["pin"]):
                    return self.send_error_json(401, "Incorrect password or PIN.")
                fmt = self._format_user(row)
                token = create_auth_token(cong, fmt)
                return self.send_json({"token": token, "user": fmt})

            if path == "/api/auth/logout":
                return self.send_json({"ok": True})

            # Member Self-Registration
            if path == "/api/auth/register":
                name = (data.get("name") or "").strip()
                email = (data.get("email") or "").strip()
                password = (data.get("password") or "").strip()
                if not name:
                    return self.send_error_json(400, "Full name is required.")
                if len(password) < 4:
                    return self.send_error_json(400, "Please choose a password or PIN of at least 4 characters.")
                parts = [p for p in name.split() if p]
                initials = (parts[0][0] + (parts[-1][0] if len(parts) > 1 else "")).upper()[:2]
                hashed = hash_password(password)
                cur = conn.execute(
                    "INSERT INTO users (name, role, roles, title, email, avatar_initials, pin) VALUES (?, 'member', 'member', ?, ?, ?, ?)",
                    (name, f"{CONGREGATIONS[cong]['full_name']} Member", email, initials, hashed),
                )
                new_uid = cur.lastrowid
                ensure_user_curriculum(conn, new_uid)
                conn.commit()
                row = self._format_user(
                    conn.execute("SELECT id, name, role, roles, title, email, avatar_initials FROM users WHERE id = ?", (new_uid,)).fetchone()
                )
                token = create_auth_token(cong, row)
                return self.send_json({"token": token, "user": row}, 201)

            # Pastor Create Account (Pastor only)
            if path == "/api/pastoral/users":
                if not self.require_roles(user, ("pastor", "elder"), "pastors or elders"):
                    return
                name = (data.get("name") or "").strip()
                email = (data.get("email") or "").strip()
                role = data.get("role") or "leader"
                if role not in ("member", "leader", "elder"):
                    role = "member"
                password = (data.get("password") or ("4444" if role == "elder" else "2222")).strip()
                if not name:
                    return self.send_error_json(400, "Full name is required.")
                parts = [p for p in name.split() if p]
                initials = (parts[0][0] + (parts[-1][0] if len(parts) > 1 else "")).upper()[:2]
                position = (data.get("position") or ("Elder" if role == "elder" else "")).strip()
                default_title = (
                    f"{CONGREGATIONS[cong]['full_name']} • {position}"
                    if position
                    else f"{CONGREGATIONS[cong]['full_name']} Elder"
                    if role == "elder"
                    else f"{CONGREGATIONS[cong]['full_name']} Leader"
                    if role == "leader"
                    else f"{CONGREGATIONS[cong]['full_name']} Member"
                )
                title = (data.get("title") or default_title).strip()
                role_list = ["elder", "leader"] if role == "elder" else [role]
                if data.get("can_upload_photos"):
                    role_list.append("media_uploader")
                cur = conn.execute(
                    "INSERT INTO users (name, role, roles, position, title, email, avatar_initials, pin) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                    (name, role, ",".join(role_list), position, title, email, initials, hash_password(password)),
                )
                new_uid = cur.lastrowid
                ensure_user_curriculum(conn, new_uid)
                conn.commit()
                row = self._format_user(
                    conn.execute("SELECT id, name, role, roles, position, title, email, avatar_initials FROM users WHERE id = ?", (new_uid,)).fetchone()
                )
                return self.send_json(row, 201)

            # DIGITAL VISITOR CONNECT CARD (Open to everyone, esp. Guests!)
            if path == "/api/connect-card":
                full_name = (data.get("full_name") or "").strip()
                if not full_name:
                    return self.send_error_json(400, "Your name is required.")
                phone = (data.get("phone") or "").strip()
                email = (data.get("email") or "").strip()
                interests = data.get("interests") or []
                if isinstance(interests, list):
                    interests_str = ", ".join(interests)
                else:
                    interests_str = str(interests)
                want_study = bool(data.get("want_bible_study")) or ("Bible Study" in interests_str)
                message = (data.get("message") or "").strip()
                status = "Seeker" if want_study else "Visitor"
                stage = "New Connect Card — Interested in Bible Study" if want_study else "New Connect Card Guest"
                ts = now_iso()
                today = ts[:10]

                cur = conn.execute(
                    """
                    INSERT INTO directory_people
                    (full_name, status, email, phone, address, household, birthday, baptism_date, ministries, seeker_stage, notes, created_at, updated_at)
                    VALUES (?, ?, ?, ?, '', '', '', '', ?, ?, ?, ?, ?)
                    """,
                    (full_name, status, email, phone, interests_str, stage, message or "Submitted digital Connect Card in Public Place.", ts, ts),
                )
                pid = cur.lastrowid

                summary = f"Submitted Digital Connect Card in {CONGREGATIONS[cong]['full_name']}."
                if interests_str:
                    summary += f" Interests: {interests_str}."
                if message:
                    summary += f"\nMessage: {message}"
                conn.execute(
                    """
                    INSERT INTO pastoral_visits
                    (person_id, visit_date, visit_type, visitors, summary, prayer_points, follow_up_date, follow_up_status, created_by, created_at)
                    VALUES (?, ?, 'Connect Card', 'Self-submitted', ?, ?, ?, 'Needs Follow-up', 'Digital Connect Card', ?)
                    """,
                    (pid, today, summary, message, today, ts),
                )
                conn.execute(
                    """
                    INSERT INTO connect_cards
                    (person_id, full_name, email, phone, interests, want_bible_study, message, status, assigned_to, follow_up_notes, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, 'New', '', '', ?, ?)
                    """,
                    (pid, full_name, email, phone, interests_str, 1 if want_study else 0, message, ts, ts),
                )
                conn.commit()
                return self.send_json({"ok": True, "person_id": pid, "status": status}, 201)

            # Space Cover Photo Upload / Reset (Pastors & Elders — highest authority)
            m = re.match(r"^/api/spaces/(public|personal|leadership|pastoral)/banner$", path)
            if m:
                place = m.group(1)
                if not self.require_roles(user, ("pastor", "elder"), "pastors or elders"):
                    return
                image_data = (data.get("image_data") or "").strip()
                file_url = ""
                if image_data:
                    match = re.match(r"^data:image/(png|jpeg|jpg|webp|gif);base64,(.+)$", image_data, re.DOTALL)
                    if not match:
                        return self.send_error_json(400, "Invalid image format. Please upload PNG, JPG, WEBP, or GIF.")
                    ext = "jpg" if match.group(1) in ("jpeg", "jpg") else match.group(1)
                    raw_bytes = base64.b64decode(match.group(2))
                    filename = f"{cong}_space_{place}_{int(time.time() * 1000)}.{ext}"
                    os.makedirs(UPLOADS_DIR, exist_ok=True)
                    with open(os.path.join(UPLOADS_DIR, filename), "wb") as f:
                        f.write(raw_bytes)
                    file_url = f"/uploads/{filename}"
                conn.execute(
                    """
                    INSERT INTO space_settings (place, banner_image, updated_by, updated_at)
                    VALUES (?, ?, ?, ?)
                    ON CONFLICT(place) DO UPDATE SET
                        banner_image = excluded.banner_image,
                        updated_by = excluded.updated_by,
                        updated_at = excluded.updated_at
                    """,
                    (place, file_url, user["name"], now_iso()),
                )
                conn.commit()
                return self.send_json({"place": place, "banner_image": file_url})

            # Announcements PowerPoint (.pptx) Export (Leaders & Pastor)
            if path == "/api/export/announcements-pptx":
                if not self.require_roles(user, ("leader", "elder", "pastor"), "leaders"):
                    return
                selected_ids = data.get("announcement_ids")
                all_anns = rows_to_dicts(
                    conn.execute("SELECT * FROM announcements ORDER BY pinned DESC, created_at DESC").fetchall()
                )
                if isinstance(selected_ids, list) and len(selected_ids) > 0:
                    id_set = set(int(x) for x in selected_ids)
                    anns = [a for a in all_anns if a["id"] in id_set]
                else:
                    anns = all_anns
                bulletin = row_to_dict(
                    conn.execute("SELECT * FROM sabbath_bulletins ORDER BY sabbath_date DESC, id DESC LIMIT 1").fetchone()
                )
                events = rows_to_dicts(
                    conn.execute("SELECT * FROM events ORDER BY event_date ASC, start_time ASC LIMIT 5").fetchall()
                )
                visit_info = row_to_dict(conn.execute("SELECT * FROM congregation_info WHERE id = 1").fetchone())
                include_qr = bool(data.get("include_qr", True))
                base_origin = (data.get("base_origin") or f"http://{self.headers.get('Host') or '127.0.0.1:8080'}").rstrip("/")
                qr_url = f"{base_origin}/?cong={cong}"
                qr_png = qr_to_png(qr_url, scale=8) if include_qr else None

                pptx_bytes = build_announcements_pptx(
                    cong_slug=cong,
                    cong_full_name=CONGREGATIONS[cong]["full_name"],
                    announcements=anns,
                    bulletin=bulletin,
                    events=events,
                    visit_info=visit_info,
                    include_cover=bool(data.get("include_cover", True)),
                    include_events=bool(data.get("include_events", True)),
                    include_closing=bool(data.get("include_closing", True)),
                    auto_advance_sec=int(data.get("auto_advance_sec") or 0),
                    uploads_dir=UPLOADS_DIR,
                    qr_png_bytes=qr_png,
                    qr_url_label=qr_url,
                )
                filename = f"gateway_{cong}_announcements_{datetime.now().strftime('%Y-%m-%d')}.pptx"
                self.send_response(200)
                self.send_header("Content-Type", "application/vnd.openxmlformats-officedocument.presentationml.presentation")
                self.send_header("Content-Disposition", f'attachment; filename="{filename}"')
                self.send_header("Content-Length", str(len(pptx_bytes)))
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                self.wfile.write(pptx_bytes)
                return

            # Announcements (Leaders only; supports optional poster image_data; Pastor can broadcast_all!)
            if path == "/api/announcements":
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                title = (data.get("title") or "").strip()
                body = (data.get("body") or "").strip()
                if not title or not body:
                    return self.send_error_json(400, "Title and message are required.")
                ts = now_iso()
                cat = data.get("category") or "General"
                pinned = 1 if data.get("pinned") else 0
                image_path = ""
                if data.get("image_data"):
                    image_path = self.save_base64_image(data.get("image_data"), f"{cong}_ann")
                broadcast = bool(data.get("broadcast_all")) and any(r in ("pastor", "elder") for r in user.get("roles", []))

                targets = CONGREGATION_ORDER if broadcast else [cong]
                created_row = None
                for target in targets:
                    c_t = conn if target == cong else get_conn(target)
                    try:
                        cur = c_t.execute(
                            "INSERT INTO announcements (title, body, category, pinned, image_path, author_name, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                            (title, body, cat, pinned, image_path, user["name"], ts, ts),
                        )
                        c_t.commit()
                        if target == cong:
                            created_row = row_to_dict(c_t.execute("SELECT * FROM announcements WHERE id = ?", (cur.lastrowid,)).fetchone())
                    finally:
                        if target != cong:
                            c_t.close()
                return self.send_json({**(created_row or {}), "broadcast_count": len(targets)}, 201)

            # Team Members Create (Leaders & Pastor)
            if path == "/api/team":
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                name = (data.get("name") or "").strip()
                role_title = (data.get("role_title") or "").strip()
                if not name or not role_title:
                    return self.send_error_json(400, "Name and role title are required.")
                photo_path = ""
                if data.get("photo_data"):
                    photo_path = self.save_base64_image(data.get("photo_data"), f"{cong}_team")
                cur = conn.execute(
                    "INSERT INTO team_members (name, role_title, bio, photo_path, email, sort_order, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                    (
                        name,
                        role_title,
                        data.get("bio") or "",
                        photo_path,
                        data.get("email") or "",
                        int(data.get("sort_order") or 10),
                        now_iso(),
                    ),
                )
                conn.commit()
                return self.send_json(row_to_dict(conn.execute("SELECT * FROM team_members WHERE id = ?", (cur.lastrowid,)).fetchone()), 201)

            # Calendar Events (Leaders only; Pastor can broadcast_all to all 4 congregations!)
            if path == "/api/events":
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                title = (data.get("title") or "").strip()
                event_date = (data.get("event_date") or "").strip()
                if not title or not event_date:
                    return self.send_error_json(400, "Event title and date are required.")
                broadcast = bool(data.get("broadcast_all")) and any(r in ("pastor", "elder") for r in user.get("roles", []))
                targets = CONGREGATION_ORDER if broadcast else [cong]
                ts = now_iso()
                created_row = None
                for target in targets:
                    c_t = conn if target == cong else get_conn(target)
                    try:
                        cur = c_t.execute(
                            "INSERT INTO events (title, event_date, start_time, end_time, location, category, description, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                            (
                                title,
                                event_date,
                                data.get("start_time") or "10:00",
                                data.get("end_time") or "",
                                data.get("location") or "Main Sanctuary",
                                data.get("category") or "Sabbath",
                                data.get("description") or "",
                                user["name"],
                                ts,
                            ),
                        )
                        c_t.commit()
                        if target == cong:
                            created_row = row_to_dict(c_t.execute("SELECT * FROM events WHERE id = ?", (cur.lastrowid,)).fetchone())
                    finally:
                        if target != cong:
                            c_t.close()
                return self.send_json({**(created_row or {}), "broadcast_count": len(targets)}, 201)

            # Sermons Archive (Leaders only)
            if path == "/api/sermons":
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                title = (data.get("title") or "").strip()
                if not title:
                    return self.send_error_json(400, "Sermon title is required.")
                cur = conn.execute(
                    "INSERT INTO sermons (sermon_date, title, speaker, scripture, series, media_url, summary, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                    (
                        data.get("sermon_date") or datetime.now().strftime("%Y-%m-%d"),
                        title,
                        data.get("speaker") or user["name"],
                        data.get("scripture") or "",
                        data.get("series") or "",
                        data.get("media_url") or "",
                        data.get("summary") or "",
                        user["name"],
                        now_iso(),
                    ),
                )
                conn.commit()
                return self.send_json(row_to_dict(conn.execute("SELECT * FROM sermons WHERE id = ?", (cur.lastrowid,)).fetchone()), 201)

            # Public Prayers (Anyone can post)
            if path == "/api/public-prayers":
                title = (data.get("title") or "").strip()
                body = (data.get("body") or "").strip()
                if not title or not body:
                    return self.send_error_json(400, "Prayer title and request are required.")
                is_anon = 1 if data.get("is_anonymous") else 0
                author = "Anonymous" if is_anon else (data.get("author_name") or user["name"] or "Church Friend").strip()
                cur = conn.execute(
                    "INSERT INTO public_prayers (title, body, author_name, is_anonymous, status, answer_note, pray_count, created_at) VALUES (?, ?, ?, ?, 'active', '', 1, ?)",
                    (title, body, author, is_anon, now_iso()),
                )
                conn.commit()
                row = row_to_dict(conn.execute("SELECT * FROM public_prayers WHERE id = ?", (cur.lastrowid,)).fetchone())
                return self.send_json(row, 201)

            # Pray-along counter
            m = re.match(r"^/api/public-prayers/(\d+)/pray$", path)
            if m:
                pid = int(m.group(1))
                conn.execute("UPDATE public_prayers SET pray_count = pray_count + 1 WHERE id = ?", (pid,))
                conn.commit()
                row = row_to_dict(conn.execute("SELECT * FROM public_prayers WHERE id = ?", (pid,)).fetchone())
                if not row:
                    return self.send_error_json(404, "Prayer not found")
                return self.send_json(row)

            # Event RSVP (Open to everyone)
            m = re.match(r"^/api/events/(\d+)/rsvp$", path)
            if m:
                eid = int(m.group(1))
                ev = conn.execute("SELECT id FROM events WHERE id = ?", (eid,)).fetchone()
                if not ev:
                    return self.send_error_json(404, "Event not found")
                name = (data.get("name") or ("" if user["role"] == "public" else user["name"])).strip()
                if not name:
                    return self.send_error_json(400, "Please enter your name to RSVP.")
                guests_count = max(1, min(20, int(data.get("guests_count") or 1)))
                cur = conn.execute(
                    "INSERT INTO event_rsvps (event_id, name, email, guests_count, note, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                    (eid, name, (data.get("email") or "").strip(), guests_count, (data.get("note") or "").strip(), now_iso()),
                )
                conn.commit()
                return self.send_json(row_to_dict(conn.execute("SELECT * FROM event_rsvps WHERE id = ?", (cur.lastrowid,)).fetchone()), 201)

            # Prayer Wall Encouragement Note (Open to everyone)
            m = re.match(r"^/api/public-prayers/(\d+)/encourage$", path)
            if m:
                pid = int(m.group(1))
                pr = conn.execute("SELECT id FROM public_prayers WHERE id = ?", (pid,)).fetchone()
                if not pr:
                    return self.send_error_json(404, "Prayer not found")
                msg = (data.get("message") or "").strip()
                verse = (data.get("verse_ref") or "").strip()
                if not msg and not verse:
                    return self.send_error_json(400, "Please write a note or pick a Scripture promise.")
                author = (data.get("author_name") or ("Church Friend" if user["role"] == "public" else user["name"])).strip()
                cur = conn.execute(
                    "INSERT INTO prayer_encouragements (prayer_id, author_name, verse_ref, message, created_at) VALUES (?, ?, ?, ?, ?)",
                    (pid, author, verse, msg or "Praying with you today!", now_iso()),
                )
                conn.commit()
                return self.send_json(row_to_dict(conn.execute("SELECT * FROM prayer_encouragements WHERE id = ?", (cur.lastrowid,)).fetchone()), 201)

            # Ministries Create (Leaders only)
            if path == "/api/ministries":
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                name = (data.get("name") or "").strip()
                if not name:
                    return self.send_error_json(400, "Ministry name is required.")
                cur = conn.execute(
                    "INSERT INTO ministries (name, category, schedule, location, leader_name, description, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                    (
                        name,
                        data.get("category") or "Fellowship",
                        data.get("schedule") or "",
                        data.get("location") or "",
                        data.get("leader_name") or "",
                        data.get("description") or "",
                        now_iso(),
                    ),
                )
                conn.commit()
                return self.send_json(row_to_dict(conn.execute("SELECT * FROM ministries WHERE id = ?", (cur.lastrowid,)).fetchone()), 201)

            # Event Photos Upload (Pastor or Pastor-designated Photo Uploader ONLY)
            if path == "/api/photos":
                if not self.require_roles(user, ("pastor", "elder", "media_uploader"), "pastors, elders, or a designated photo uploader"):
                    return
                title = (data.get("title") or "").strip()
                image_data = data.get("image_data") or ""
                if not title or not image_data:
                    return self.send_error_json(400, "Photo title and image file are required.")
                match = re.match(r"^data:image/(png|jpeg|jpg|webp|gif);base64,(.+)$", image_data, re.DOTALL)
                if not match:
                    return self.send_error_json(400, "Invalid image format. Please upload PNG, JPG, WEBP, or GIF.")
                ext = "jpg" if match.group(1) in ("jpeg", "jpg") else match.group(1)
                raw_bytes = base64.b64decode(match.group(2))
                filename = f"{cong}_event_{int(time.time() * 1000)}.{ext}"
                os.makedirs(UPLOADS_DIR, exist_ok=True)
                with open(os.path.join(UPLOADS_DIR, filename), "wb") as f:
                    f.write(raw_bytes)
                cur = conn.execute(
                    "INSERT INTO photos (title, event_name, event_date, caption, file_path, uploaded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                    (
                        title,
                        (data.get("event_name") or "Church Event").strip(),
                        (data.get("event_date") or datetime.now().strftime("%Y-%m-%d")).strip(),
                        (data.get("caption") or "").strip(),
                        f"/uploads/{filename}",
                        user["name"],
                        now_iso(),
                    ),
                )
                conn.commit()
                row = row_to_dict(conn.execute("SELECT * FROM photos WHERE id = ?", (cur.lastrowid,)).fetchone())
                return self.send_json(row, 201)

            # Directory Person (Secretary, Elders & Pastors only)
            if path == "/api/directory":
                if not self.require_directory_clerk(user):
                    return
                full_name = (data.get("full_name") or "").strip()
                if not full_name:
                    return self.send_error_json(400, "Full name is required.")
                ts = now_iso()
                cur = conn.execute(
                    """
                    INSERT INTO directory_people
                    (full_name, status, email, phone, address, household, birthday, baptism_date, ministries, seeker_stage, notes, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        full_name,
                        data.get("status") or "Member",
                        data.get("email") or "",
                        data.get("phone") or "",
                        data.get("address") or "",
                        data.get("household") or "",
                        data.get("birthday") or "",
                        data.get("baptism_date") or "",
                        data.get("ministries") or "",
                        data.get("seeker_stage") or "",
                        data.get("notes") or "",
                        ts,
                        ts,
                    ),
                )
                conn.commit()
                row = row_to_dict(conn.execute("SELECT * FROM directory_people WHERE id = ?", (cur.lastrowid,)).fetchone())
                return self.send_json(row, 201)

            # Weekly Attendance Save (Leaders only)
            if path == "/api/attendance":
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                service_date = (data.get("service_date") or "").strip()
                service_type = (data.get("service_type") or "Divine Worship").strip()
                if not service_date:
                    return self.send_error_json(400, "Service date is required.")
                visitor_count = int(data.get("visitor_count") or 0)
                notes = (data.get("notes") or "").strip()
                present_ids = set(int(x) for x in (data.get("present_ids") or []))

                existing = conn.execute(
                    "SELECT id FROM attendance_sessions WHERE service_date = ? AND service_type = ?",
                    (service_date, service_type),
                ).fetchone()
                if existing:
                    sid = existing["id"]
                    conn.execute(
                        "UPDATE attendance_sessions SET visitor_count = ?, notes = ?, recorded_by = ? WHERE id = ?",
                        (visitor_count, notes, user["name"], sid),
                    )
                else:
                    cur = conn.execute(
                        "INSERT INTO attendance_sessions (service_date, service_type, visitor_count, notes, recorded_by, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                        (service_date, service_type, visitor_count, notes, user["name"], now_iso()),
                    )
                    sid = cur.lastrowid

                all_people = conn.execute("SELECT id FROM directory_people").fetchall()
                for p in all_people:
                    pid = p["id"]
                    is_present = 1 if pid in present_ids else 0
                    conn.execute(
                        """
                        INSERT INTO attendance_records (session_id, person_id, present)
                        VALUES (?, ?, ?)
                        ON CONFLICT(session_id, person_id) DO UPDATE SET present = excluded.present
                        """,
                        (sid, pid, is_present),
                    )
                conn.commit()
                return self.send_json({"session_id": sid, "saved": True}, 201)

            # Leadership Minutes (Leaders only)
            if path == "/api/minutes":
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                title = (data.get("title") or "").strip()
                meeting_date = (data.get("meeting_date") or "").strip()
                body = (data.get("body") or "").strip()
                if not title or not meeting_date or not body:
                    return self.send_error_json(400, "Meeting title, date, and minutes body are required.")
                cur = conn.execute(
                    "INSERT INTO leadership_minutes (title, meeting_date, meeting_type, attendees, secretary, summary, body, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                    (
                        title,
                        meeting_date,
                        data.get("meeting_type") or "Church Board",
                        data.get("attendees") or "",
                        data.get("secretary") or user["name"],
                        data.get("summary") or "",
                        body,
                        now_iso(),
                    ),
                )
                conn.commit()
                row = row_to_dict(conn.execute("SELECT * FROM leadership_minutes WHERE id = ?", (cur.lastrowid,)).fetchone())
                return self.send_json(row, 201)

            # Leadership Decisions (Leaders only)
            if path == "/api/decisions":
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                title = (data.get("title") or "").strip()
                decision_date = (data.get("decision_date") or datetime.now().strftime("%Y-%m-%d")).strip()
                if not title:
                    return self.send_error_json(400, "Decision title is required.")
                motion_num = (data.get("motion_number") or "").strip()
                if not motion_num:
                    count_month = conn.execute(
                        "SELECT COUNT(*) FROM leadership_decisions WHERE decision_date LIKE ?",
                        (decision_date[:7] + "%",),
                    ).fetchone()[0]
                    motion_num = f"{decision_date[:7]}-{count_month + 1:02d}"
                cur = conn.execute(
                    "INSERT INTO leadership_decisions (minute_id, motion_number, title, category, outcome, status, owner, decision_date, due_date, priority, details) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                    (
                        data.get("minute_id") or None,
                        motion_num,
                        title,
                        data.get("category") or "Ministry",
                        data.get("outcome") or "Carried",
                        data.get("status") or "Active",
                        data.get("owner") or "",
                        decision_date,
                        (data.get("due_date") or "").strip(),
                        data.get("priority") or "Normal",
                        data.get("details") or "",
                    ),
                )
                conn.commit()
                row = row_to_dict(conn.execute("SELECT * FROM leadership_decisions WHERE id = ?", (cur.lastrowid,)).fetchone())
                return self.send_json(row, 201)

            # Membership Transfers & Readings Create (Secretary, Elders & Pastors only)
            if path == "/api/transfers":
                if not self.require_directory_clerk(user):
                    return
                member_name = (data.get("member_name") or "").strip()
                if not member_name:
                    return self.send_error_json(400, "Member name is required.")
                t_type = data.get("transfer_type") or "Transfer In"
                status = data.get("status") or "First Reading"
                cur = conn.execute(
                    """
                    INSERT INTO membership_transfers
                    (member_name, transfer_type, other_church, first_reading_date, second_reading_date, status, clerk_notes, updated_by, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        member_name,
                        t_type,
                        (data.get("other_church") or "").strip(),
                        (data.get("first_reading_date") or "").strip(),
                        (data.get("second_reading_date") or "").strip(),
                        status,
                        (data.get("clerk_notes") or "").strip(),
                        user["name"],
                        now_iso(),
                    ),
                )
                conn.commit()
                return self.send_json(row_to_dict(conn.execute("SELECT * FROM membership_transfers WHERE id = ?", (cur.lastrowid,)).fetchone()), 201)

            # Church Finances: Add Transaction (Leaders only)
            if path == "/api/finances/transactions":
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                desc = (data.get("description") or "").strip()
                dept = (data.get("department") or "").strip()
                tx_type = data.get("tx_type") or "Expense"
                if tx_type not in ("Offering", "Expense"):
                    return self.send_error_json(400, "Invalid transaction type.")
                try:
                    amount = round(float(data.get("amount")), 2)
                except (TypeError, ValueError):
                    return self.send_error_json(400, "Valid amount is required.")
                if not desc or not dept or amount <= 0:
                    return self.send_error_json(400, "Department, description, and positive amount are required.")
                cur = conn.execute(
                    """
                    INSERT INTO finance_transactions
                    (tx_date, tx_type, department, description, amount, reference, recorded_by, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        (data.get("tx_date") or datetime.now().strftime("%Y-%m-%d")).strip(),
                        tx_type,
                        dept,
                        desc,
                        amount,
                        (data.get("reference") or "").strip(),
                        user["name"],
                        now_iso(),
                    ),
                )
                conn.commit()
                return self.send_json(row_to_dict(conn.execute("SELECT * FROM finance_transactions WHERE id = ?", (cur.lastrowid,)).fetchone()), 201)

            # Church Finances: Upsert Department Budget (Leaders only)
            if path == "/api/finances/budgets":
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                dept = (data.get("department") or "").strip()
                fy = (data.get("fiscal_year") or "2026").strip()
                try:
                    amt = round(float(data.get("annual_budget")), 2)
                except (TypeError, ValueError):
                    return self.send_error_json(400, "Valid annual budget is required.")
                if not dept or amt < 0:
                    return self.send_error_json(400, "Department and non-negative budget are required.")
                conn.execute(
                    """
                    INSERT INTO finance_budgets (fiscal_year, department, annual_budget, notes, updated_at)
                    VALUES (?, ?, ?, ?, ?)
                    ON CONFLICT(fiscal_year, department) DO UPDATE SET
                        annual_budget = excluded.annual_budget,
                        notes = excluded.notes,
                        updated_at = excluded.updated_at
                    """,
                    (fy, dept, amt, (data.get("notes") or "").strip(), now_iso()),
                )
                conn.commit()
                row = row_to_dict(conn.execute("SELECT * FROM finance_budgets WHERE fiscal_year = ? AND department = ?", (fy, dept)).fetchone())
                return self.send_json(row, 201)

            # Personal Ministry List: Assign / Create Bible Study Pair (Leaders only — syncs directly to member's Personal Place!)
            if path == "/api/leadership/personal-ministry":
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                friend = (data.get("friend_name") or "").strip()
                if not friend:
                    return self.send_error_json(400, "Seeker / Bible study friend name is required.")
                target_uid = int(data.get("user_id") or user["id"])
                ucheck = conn.execute("SELECT id FROM users WHERE id = ?", (target_uid,)).fetchone()
                if not ucheck:
                    target_uid = user["id"]
                status = data.get("status") or "Active"
                if status not in ("Active", "Baptism Prep", "Completed", "Paused"):
                    status = "Active"
                cur = conn.execute(
                    """
                    INSERT INTO discipleship_studies
                    (user_id, friend_name, current_lesson, meeting_schedule, questions_notes, prayer_focus, status, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        target_uid,
                        friend,
                        (data.get("current_lesson") or "Lesson 1").strip(),
                        (data.get("meeting_schedule") or "").strip(),
                        (data.get("questions_notes") or "").strip(),
                        (data.get("prayer_focus") or "").strip(),
                        status,
                        now_iso(),
                    ),
                )
                conn.commit()
                row = row_to_dict(
                    conn.execute(
                        """
                        SELECT ds.*, u.name AS discipler_name, u.email AS discipler_email, u.role AS discipler_role, u.position AS discipler_position, u.avatar_initials AS discipler_initials
                        FROM discipleship_studies ds LEFT JOIN users u ON u.id = ds.user_id
                        WHERE ds.id = ?
                        """,
                        (cur.lastrowid,),
                    ).fetchone()
                )
                return self.send_json(row, 201)

            # Sabbath School Classes: Create (Leaders only)
            if path == "/api/sabbath-school":
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                cname = (data.get("class_name") or "").strip()
                if not cname:
                    return self.send_error_json(400, "Class name is required.")
                cur = conn.execute(
                    """
                    INSERT INTO sabbath_school_classes
                    (class_name, division, room, lead_teacher, backup_teacher, next_sabbath_teacher, quarterly_guide, avg_attendance, notes, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        cname,
                        (data.get("division") or "Adult").strip(),
                        (data.get("room") or "").strip(),
                        (data.get("lead_teacher") or "").strip(),
                        (data.get("backup_teacher") or "").strip(),
                        (data.get("next_sabbath_teacher") or data.get("lead_teacher") or "").strip(),
                        (data.get("quarterly_guide") or "").strip(),
                        max(0, int(data.get("avg_attendance") or 0)),
                        (data.get("notes") or "").strip(),
                        now_iso(),
                    ),
                )
                conn.commit()
                return self.send_json(row_to_dict(conn.execute("SELECT * FROM sabbath_school_classes WHERE id = ?", (cur.lastrowid,)).fetchone()), 201)

            # Personal Place: Member Self-Enrollment in Quarterly Sabbath School Class
            if path == "/api/personal/sabbath-school/enroll":
                if not self.require_roles(user, ("member", "leader", "elder", "pastor"), "registered members"):
                    return
                class_id = data.get("class_id")
                quarter = (data.get("quarter") or "2026 Q4").strip()
                note = (data.get("note") or "").strip()
                if not class_id:
                    return self.send_error_json(400, "Please choose a Sabbath School class.")
                pconn, close_p = self.get_personal_conn(conn, cong, user)
                try:
                    cls = pconn.execute("SELECT * FROM sabbath_school_classes WHERE id = ?", (int(class_id),)).fetchone()
                    if not cls:
                        return self.send_error_json(404, "Sabbath School class not found.")
                    ts = now_iso()
                    # Ensure one class per member per quarter
                    pconn.execute(
                        "DELETE FROM sabbath_school_enrollments WHERE quarter = ? AND (user_id = ? OR LOWER(member_name) = LOWER(?))",
                        (quarter, user["id"], user.get("name") or ""),
                    )
                    cur = pconn.execute(
                        """
                        INSERT INTO sabbath_school_enrollments (class_id, quarter, user_id, member_name, email, note, updated_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?)
                        """,
                        (int(class_id), quarter, user["id"], user["name"], user.get("email") or "", note, ts),
                    )
                    pconn.commit()
                    row = row_to_dict(pconn.execute("SELECT * FROM sabbath_school_enrollments WHERE id = ?", (cur.lastrowid,)).fetchone())
                    row["class_name"] = cls["class_name"]
                    return self.send_json(row, 201)
                finally:
                    if close_p:
                        pconn.close()

            # Leadership Place: Manually Assign / Move Any Member into a Quarterly Sabbath School Class (Leaders only)
            if path == "/api/sabbath-school/enrollments":
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                class_id = data.get("class_id")
                quarter = (data.get("quarter") or "2026 Q4").strip()
                member_name = (data.get("member_name") or "").strip()
                note = (data.get("note") or "").strip()
                if not class_id or not member_name:
                    return self.send_error_json(400, "Class and member name are required.")
                cls = conn.execute("SELECT * FROM sabbath_school_classes WHERE id = ?", (int(class_id),)).fetchone()
                if not cls:
                    return self.send_error_json(404, "Sabbath School class not found.")
                matched_u = conn.execute("SELECT id, email FROM users WHERE LOWER(name) = LOWER(?) LIMIT 1", (member_name,)).fetchone()
                matched_d = conn.execute("SELECT email FROM directory_people WHERE LOWER(full_name) = LOWER(?) LIMIT 1", (member_name,)).fetchone()
                uid = matched_u["id"] if matched_u else None
                email = (matched_u["email"] if matched_u else "") or (matched_d["email"] if matched_d else "") or (data.get("email") or "").strip()
                ts = now_iso()
                conn.execute(
                    "DELETE FROM sabbath_school_enrollments WHERE quarter = ? AND LOWER(member_name) = LOWER(?)",
                    (quarter, member_name),
                )
                cur = conn.execute(
                    """
                    INSERT INTO sabbath_school_enrollments (class_id, quarter, user_id, member_name, email, note, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    (int(class_id), quarter, uid, member_name, email, note, ts),
                )
                conn.commit()
                return self.send_json(row_to_dict(conn.execute("SELECT * FROM sabbath_school_enrollments WHERE id = ?", (cur.lastrowid,)).fetchone()), 201)

            # Personal Place: Member Self-Selection of Care Group
            if path == "/api/personal/care-groups/join":
                if not self.require_roles(user, ("member", "leader", "elder", "pastor"), "registered members"):
                    return
                group_id = data.get("group_id")
                note = (data.get("note") or "").strip()
                if not group_id:
                    return self.send_error_json(400, "Please choose a Care Group.")
                pconn, close_p = self.get_personal_conn(conn, cong, user)
                try:
                    grp = pconn.execute("SELECT * FROM care_groups WHERE id = ?", (int(group_id),)).fetchone()
                    if not grp:
                        return self.send_error_json(404, "Care Group not found.")
                    ts = now_iso()
                    # One active Care Group per member (switching cleanly moves them)
                    pconn.execute(
                        "DELETE FROM care_group_members WHERE user_id = ? OR LOWER(member_name) = LOWER(?)",
                        (user["id"], user.get("name") or ""),
                    )
                    cur = pconn.execute(
                        "INSERT INTO care_group_members (group_id, user_id, member_name, email, phone, note, joined_at) VALUES (?, ?, ?, ?, '', ?, ?)",
                        (int(group_id), user["id"], user["name"], user.get("email") or "", note, ts),
                    )
                    pconn.commit()
                    row = row_to_dict(pconn.execute("SELECT * FROM care_group_members WHERE id = ?", (cur.lastrowid,)).fetchone())
                    row["group_name"] = grp["name"]
                    return self.send_json(row, 201)
                finally:
                    if close_p:
                        pconn.close()

            # Leadership Place: Manually Assign / Move Member into a Care Group (Leaders only)
            m = re.match(r"^/api/care-groups/(\d+)/members$", path)
            if m:
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                gid = int(m.group(1))
                member_name = (data.get("member_name") or "").strip()
                note = (data.get("note") or "").strip()
                if not member_name:
                    return self.send_error_json(400, "Member name is required.")
                grp = conn.execute("SELECT * FROM care_groups WHERE id = ?", (gid,)).fetchone()
                if not grp:
                    return self.send_error_json(404, "Care Group not found.")
                matched_u = conn.execute("SELECT id, email FROM users WHERE LOWER(name) = LOWER(?) LIMIT 1", (member_name,)).fetchone()
                matched_d = conn.execute("SELECT email, phone FROM directory_people WHERE LOWER(full_name) = LOWER(?) LIMIT 1", (member_name,)).fetchone()
                uid = matched_u["id"] if matched_u else None
                email = (matched_u["email"] if matched_u else "") or (matched_d["email"] if matched_d else "") or ""
                phone = (matched_d["phone"] if matched_d else "") or ""
                conn.execute("DELETE FROM care_group_members WHERE LOWER(member_name) = LOWER(?)", (member_name,))
                cur = conn.execute(
                    "INSERT INTO care_group_members (group_id, user_id, member_name, email, phone, note, joined_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                    (gid, uid, member_name, email, phone, note, now_iso()),
                )
                conn.commit()
                return self.send_json(row_to_dict(conn.execute("SELECT * FROM care_group_members WHERE id = ?", (cur.lastrowid,)).fetchone()), 201)

            # Annual Ministry & Evangelism Roadmap: Create (Leaders only)
            if path == "/api/roadmap":
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                title = (data.get("title") or "").strip()
                if not title:
                    return self.send_error_json(400, "Initiative title is required.")
                quarter = data.get("quarter") or "Q1"
                if quarter not in ("Q1", "Q2", "Q3", "Q4"):
                    quarter = "Q1"
                status = data.get("status") or "Planned"
                if status not in ("Planned", "Approved", "In Progress", "Completed"):
                    status = "Planned"
                try:
                    budget = round(float(data.get("estimated_budget") or 0), 2)
                except (TypeError, ValueError):
                    budget = 0.0
                cur = conn.execute(
                    """
                    INSERT INTO ministry_roadmap
                    (plan_year, quarter, title, category, target_date, lead_coordinator, estimated_budget, status, published_event_id, notes, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)
                    """,
                    (
                        (data.get("plan_year") or "2027").strip(),
                        quarter,
                        title,
                        (data.get("category") or "Evangelism").strip(),
                        (data.get("target_date") or "").strip(),
                        (data.get("lead_coordinator") or "").strip(),
                        budget,
                        status,
                        (data.get("notes") or "").strip(),
                        now_iso(),
                    ),
                )
                conn.commit()
                return self.send_json(row_to_dict(conn.execute("SELECT * FROM ministry_roadmap WHERE id = ?", (cur.lastrowid,)).fetchone()), 201)

            # Annual Roadmap -> One-Click Publish to Public Church Calendar (Leaders only)
            m = re.match(r"^/api/roadmap/(\d+)/publish-event$", path)
            if m:
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                rmid = int(m.group(1))
                item = conn.execute("SELECT * FROM ministry_roadmap WHERE id = ?", (rmid,)).fetchone()
                if not item:
                    return self.send_error_json(404, "Roadmap item not found.")
                ev_date = (item["target_date"] or "").strip() or datetime.now().strftime("%Y-%m-%d")
                cat_map = {"Evangelism": "Outreach", "Outreach": "Outreach", "Sabbath": "Sabbath", "Prayer": "Prayer", "Youth": "Youth", "Fellowship": "Fellowship", "Leadership": "Leadership"}
                ev_cat = cat_map.get(item["category"], "Outreach")
                desc = (item["notes"] or "").strip()
                if item["lead_coordinator"]:
                    desc = f"{desc}\nLead Coordinator: {item['lead_coordinator']}".strip()
                cur = conn.execute(
                    """
                    INSERT INTO events (title, event_date, start_time, end_time, location, category, description, created_by, created_at)
                    VALUES (?, ?, '10:00', '12:00', ?, ?, ?, ?, ?)
                    """,
                    (item["title"], ev_date, CONGREGATIONS[cong]["full_name"], ev_cat, desc, user["name"], now_iso()),
                )
                eid = cur.lastrowid
                conn.execute("UPDATE ministry_roadmap SET published_event_id=?, updated_at=? WHERE id=?", (eid, now_iso(), rmid))
                conn.commit()
                return self.send_json({"published": True, "event_id": eid, "roadmap": row_to_dict(conn.execute("SELECT * FROM ministry_roadmap WHERE id = ?", (rmid,)).fetchone())}, 201)

            # Room Bookings: Create with Automatic Time-Overlap Conflict Check (Leaders only)
            if path == "/api/room-bookings":
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                room_name = (data.get("room_name") or "").strip()
                bdate = (data.get("booking_date") or "").strip()
                stime = (data.get("start_time") or "").strip()
                etime = (data.get("end_time") or "").strip()
                purpose = (data.get("purpose") or "").strip()
                if not room_name or not bdate or not stime or not etime or not purpose:
                    return self.send_error_json(400, "Room, date, start/end times, and purpose are required.")
                if etime <= stime:
                    return self.send_error_json(400, "End time must be after start time.")
                conflict = conn.execute(
                    """
                    SELECT * FROM room_bookings
                    WHERE LOWER(room_name) = LOWER(?) AND booking_date = ?
                      AND start_time < ? AND end_time > ?
                    LIMIT 1
                    """,
                    (room_name, bdate, etime, stime),
                ).fetchone()
                if conflict:
                    return self.send_error_json(
                        409,
                        f"Room conflict! {conflict['room_name']} is already booked {conflict['start_time']}–{conflict['end_time']} on {bdate} for '{conflict['purpose']}'.",
                    )
                cur = conn.execute(
                    """
                    INSERT INTO room_bookings (room_name, booking_date, start_time, end_time, purpose, ministry, booked_by, notes, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (room_name, bdate, stime, etime, purpose, (data.get("ministry") or "").strip(), (data.get("booked_by") or user["name"]).strip(), (data.get("notes") or "").strip(), now_iso()),
                )
                conn.commit()
                return self.send_json(row_to_dict(conn.execute("SELECT * FROM room_bookings WHERE id = ?", (cur.lastrowid,)).fetchone()), 201)

            # Church Assets & Key Register: Create (Leaders only)
            if path == "/api/assets":
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                iname = (data.get("item_name") or "").strip()
                if not iname:
                    return self.send_error_json(400, "Item or key name is required.")
                cond = data.get("condition") or "Good"
                if cond not in ("Good", "Checked Out", "Needs Attention"):
                    cond = "Good"
                cur = conn.execute(
                    """
                    INSERT INTO church_assets (item_name, category, holder_name, location, condition, notes, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    (iname, (data.get("category") or "Keys").strip(), (data.get("holder_name") or "").strip(), (data.get("location") or "").strip(), cond, (data.get("notes") or "").strip(), now_iso()),
                )
                conn.commit()
                return self.send_json(row_to_dict(conn.execute("SELECT * FROM church_assets WHERE id = ?", (cur.lastrowid,)).fetchone()), 201)

            # Church Officers Board: Create Officer Entry (Secretary, Elders & Pastors only)
            if path == "/api/officers":
                if not self.require_directory_clerk(user):
                    return
                pos_label = (data.get("position_label") or "").strip()
                if not pos_label:
                    return self.send_error_json(400, "Leadership position is required.")
                order_map = {
                    "pastor": 1, "elder": 2, "secretary": 3, "treasurer": 4,
                    "sabbath_school": 5, "evangelism": 6, "worship": 7, "caregroup": 8,
                }
                pos_key = (data.get("position_key") or pos_label.lower().replace(" ", "_")).strip()
                sort_order = int(data.get("sort_order") or order_map.get(pos_key, 9))
                cur = conn.execute(
                    """
                    INSERT INTO church_officers
                    (position_key, position_label, person_name, email, phone, term_year, notes, sort_order, updated_by, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        pos_key,
                        pos_label,
                        (data.get("person_name") or "").strip(),
                        (data.get("email") or "").strip(),
                        (data.get("phone") or "").strip(),
                        (data.get("term_year") or "2026-2027").strip(),
                        (data.get("notes") or "").strip(),
                        sort_order,
                        user["name"],
                        now_iso(),
                    ),
                )
                conn.commit()
                return self.send_json(row_to_dict(conn.execute("SELECT * FROM church_officers WHERE id = ?", (cur.lastrowid,)).fetchone()), 201)

            # Care Groups: Create Group (Leaders only)
            if path == "/api/care-groups":
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                name = (data.get("name") or "").strip()
                if not name:
                    return self.send_error_json(400, "Care group name is required.")
                status = data.get("status") or "Active"
                if status not in ("Active", "Multiplying", "On Break"):
                    status = "Active"
                cur = conn.execute(
                    """
                    INSERT INTO care_groups
                    (name, leader_name, co_leader, schedule, location, study_topic, members_list, last_meeting_date, last_attendance, prayer_notes, status, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        name,
                        (data.get("leader_name") or "").strip(),
                        (data.get("co_leader") or "").strip(),
                        (data.get("schedule") or "").strip(),
                        (data.get("location") or "").strip(),
                        (data.get("study_topic") or "").strip(),
                        (data.get("members_list") or "").strip(),
                        (data.get("last_meeting_date") or "").strip(),
                        int(data.get("last_attendance") or 0),
                        (data.get("prayer_notes") or "").strip(),
                        status,
                        now_iso(),
                    ),
                )
                conn.commit()
                row = row_to_dict(conn.execute("SELECT * FROM care_groups WHERE id = ?", (cur.lastrowid,)).fetchone())
                row["logs"] = []
                return self.send_json(row, 201)

            # Care Groups: Log Weekly Check-In (Leaders only)
            m = re.match(r"^/api/care-groups/(\d+)/logs$", path)
            if m:
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                gid = int(m.group(1))
                grp = conn.execute("SELECT * FROM care_groups WHERE id = ?", (gid,)).fetchone()
                if not grp:
                    return self.send_error_json(404, "Care group not found.")
                mdate = (data.get("meeting_date") or datetime.now().strftime("%Y-%m-%d")).strip()
                att = max(0, int(data.get("attendance_count") or 0))
                topic = (data.get("topic") or grp["study_topic"] or "").strip()
                notes = (data.get("notes") or "").strip()
                ts = now_iso()
                cur = conn.execute(
                    "INSERT INTO care_group_logs (group_id, meeting_date, attendance_count, topic, notes, logged_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                    (gid, mdate, att, topic, notes, user["name"], ts),
                )
                conn.execute(
                    "UPDATE care_groups SET last_meeting_date=?, last_attendance=?, study_topic=?, prayer_notes=?, updated_at=? WHERE id=?",
                    (mdate, att, topic, notes or grp["prayer_notes"], ts, gid),
                )
                conn.commit()
                return self.send_json(row_to_dict(conn.execute("SELECT * FROM care_group_logs WHERE id = ?", (cur.lastrowid,)).fetchone()), 201)

            # Safe Church: Create Volunteer Clearance (Secretary, Elders & Pastors only)
            if path == "/api/clearances":
                if not self.require_directory_clerk(user):
                    return
                person_name = (data.get("person_name") or "").strip()
                if not person_name:
                    return self.send_error_json(400, "Volunteer name is required.")
                adsafe_status = data.get("adsafe_status") or "Completed"
                if adsafe_status not in ("Completed", "Expiring Soon", "Pending", "Expired"):
                    adsafe_status = "Pending"
                cur = conn.execute(
                    """
                    INSERT INTO volunteer_clearances
                    (person_name, ministry_role, wwcc_number, wwcc_expiry, adsafe_status, adsafe_date, first_aid_expiry, food_safety_expiry, verified_by, notes, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        person_name,
                        (data.get("ministry_role") or "").strip(),
                        (data.get("wwcc_number") or "").strip(),
                        (data.get("wwcc_expiry") or "").strip(),
                        adsafe_status,
                        (data.get("adsafe_date") or "").strip(),
                        (data.get("first_aid_expiry") or "").strip(),
                        (data.get("food_safety_expiry") or "").strip(),
                        (data.get("verified_by") or user["name"]).strip(),
                        (data.get("notes") or "").strip(),
                        now_iso(),
                    ),
                )
                conn.commit()
                return self.send_json(row_to_dict(conn.execute("SELECT * FROM volunteer_clearances WHERE id = ?", (cur.lastrowid,)).fetchone()), 201)

            # One-Click Sync Duty Roster -> Public Place Sabbath Bulletin (Leaders only)
            m = re.match(r"^/api/roster/(\d+)/sync-bulletin$", path)
            if m:
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                rid = int(m.group(1))
                roster = conn.execute("SELECT * FROM duty_rosters WHERE id = ?", (rid,)).fetchone()
                if not roster:
                    return self.send_error_json(404, "Duty roster entry not found.")
                s_date = roster["sabbath_date"]
                existing_same = conn.execute(
                    "SELECT * FROM sabbath_bulletins WHERE sabbath_date = ? ORDER BY id DESC LIMIT 1",
                    (s_date,),
                ).fetchone()
                base = existing_same or conn.execute("SELECT * FROM sabbath_bulletins ORDER BY sabbath_date DESC, id DESC LIMIT 1").fetchone()
                cong_full = CONGREGATIONS[cong]["full_name"]
                ss_t = base["sabbath_school_time"] if base else "09:30"
                dw_t = base["worship_time"] if base else "11:00"
                speaker = (roster["speaker"] or "").strip() or (base["speaker"] if base else "Pastor Chris Guo")
                sermon_title = base["sermon_title"] if base else f"Sabbath Worship — {cong_full}"
                scripture = base["scripture_reading"] if base else ""

                order_lines = [
                    f"• {ss_t} — Sabbath School & Bible Study Classes",
                    f"• {dw_t} — Prelude & Welcome ({cong_full})" + (f" — {roster['elder_host']}" if roster["elder_host"] else ""),
                ]
                if roster["song_leader"] or roster["pianist"]:
                    music = " & ".join([x for x in [roster["song_leader"], roster["pianist"]] if x])
                    order_lines.append(f"• Praise & Opening Hymn — {music}")
                else:
                    order_lines.append("• Opening Hymn & Invocation")
                if roster["childrens_story"]:
                    order_lines.append(f"• Children's Story & Lamb's Offering — {roster['childrens_story']}")
                else:
                    order_lines.append("• Children's Story & Lamb's Offering")
                order_lines.append("• Congregational Prayer & Special Music")
                if scripture:
                    order_lines.append(f"• Scripture Reading ({scripture})")
                order_lines.append(f"• Sermon: \"{sermon_title}\" — {speaker}")
                order_lines.append("• Closing Hymn & Benediction")
                if roster["hospitality"]:
                    order_lines.append(f"• Fellowship Lunch — Hosted by {roster['hospitality']}")
                if roster["notes"]:
                    order_lines.append(f"• Note: {roster['notes']}")
                order_text = "\n".join(order_lines)

                ts = now_iso()
                if existing_same:
                    conn.execute(
                        "UPDATE sabbath_bulletins SET speaker=?, order_of_worship=?, updated_by=?, updated_at=? WHERE id=?",
                        (speaker, order_text, user["name"], ts, existing_same["id"]),
                    )
                    bid = existing_same["id"]
                else:
                    cur = conn.execute(
                        """
                        INSERT INTO sabbath_bulletins
                        (sabbath_date, friday_sunset, sabbath_sunset, sabbath_school_time, worship_time, speaker, sermon_title, scripture_reading, opening_hymn, closing_hymn, order_of_worship, sermon_link, updated_by, updated_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            s_date,
                            base["friday_sunset"] if base else "19:54",
                            base["sabbath_sunset"] if base else "19:55",
                            ss_t,
                            dw_t,
                            speaker,
                            sermon_title,
                            scripture,
                            base["opening_hymn"] if base else "#100 Great Is Thy Faithfulness",
                            base["closing_hymn"] if base else "#181 Does Jesus Care?",
                            order_text,
                            base["sermon_link"] if base else "https://www.youtube.com/@GatewayAdventistCenter",
                            user["name"],
                            ts,
                        ),
                    )
                    bid = cur.lastrowid
                conn.commit()
                return self.send_json(row_to_dict(conn.execute("SELECT * FROM sabbath_bulletins WHERE id = ?", (bid,)).fetchone()), 200)

            # Sabbath Duty Roster Create (Leaders only)
            if path == "/api/roster":
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                s_date = (data.get("sabbath_date") or "").strip()
                if not s_date:
                    return self.send_error_json(400, "Sabbath date is required.")
                cur = conn.execute(
                    """
                    INSERT INTO duty_rosters
                    (sabbath_date, speaker, elder_host, song_leader, pianist, av_tech, deacons, childrens_story, hospitality, notes, updated_by, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        s_date,
                        data.get("speaker") or "",
                        data.get("elder_host") or "",
                        data.get("song_leader") or "",
                        data.get("pianist") or "",
                        data.get("av_tech") or "",
                        data.get("deacons") or "",
                        data.get("childrens_story") or "",
                        data.get("hospitality") or "",
                        data.get("notes") or "",
                        user["name"],
                        now_iso(),
                    ),
                )
                conn.commit()
                return self.send_json(row_to_dict(conn.execute("SELECT * FROM duty_rosters WHERE id = ?", (cur.lastrowid,)).fetchone()), 201)

            # Pastoral Visits (Pastors & Congregation Elders)
            if path == "/api/pastoral/visits":
                if not self.require_roles(user, ("pastor", "elder"), "pastors or elders"):
                    return
                person_id = data.get("person_id")
                summary = (data.get("summary") or "").strip()
                if not person_id or not summary:
                    return self.send_error_json(400, "Member and visit summary are required.")
                cur = conn.execute(
                    """
                    INSERT INTO pastoral_visits
                    (person_id, visit_date, visit_type, visitors, summary, prayer_points, follow_up_date, follow_up_status, created_by, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        int(person_id),
                        data.get("visit_date") or datetime.now().strftime("%Y-%m-%d"),
                        data.get("visit_type") or "Home Visit",
                        data.get("visitors") or user["name"],
                        summary,
                        data.get("prayer_points") or "",
                        data.get("follow_up_date") or "",
                        data.get("follow_up_status") or "Completed",
                        user["name"],
                        now_iso(),
                    ),
                )
                conn.commit()
                row = row_to_dict(conn.execute("SELECT * FROM pastoral_visits WHERE id = ?", (cur.lastrowid,)).fetchone())
                return self.send_json(row, 201)

            # Pastoral Notes (Pastors & Congregation Elders)
            if path == "/api/pastoral/notes":
                if not self.require_roles(user, ("pastor", "elder"), "pastors or elders"):
                    return
                person_id = data.get("person_id")
                note = (data.get("note") or "").strip()
                if not person_id or not note:
                    return self.send_error_json(400, "Member and pastoral note are required.")
                cur = conn.execute(
                    "INSERT INTO pastoral_notes (person_id, category, note, is_flagged, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                    (
                        int(person_id),
                        data.get("category") or "Care Note",
                        note,
                        1 if data.get("is_flagged") else 0,
                        user["name"],
                        now_iso(),
                    ),
                )
                conn.commit()
                row = row_to_dict(conn.execute("SELECT * FROM pastoral_notes WHERE id = ?", (cur.lastrowid,)).fetchone())
                return self.send_json(row, 201)

            # Personal Prayer Create (Registered members+ — saved in home congregation)
            if path == "/api/personal/prayers":
                if not self.require_roles(user, ("member", "leader", "elder", "pastor"), "registered members"):
                    return
                title = (data.get("title") or "").strip()
                body = (data.get("body") or "").strip()
                if not title or not body:
                    return self.send_error_json(400, "Prayer title and details are required.")
                ts = now_iso()
                publish = bool(data.get("is_published"))
                anon = bool(data.get("publish_anonymous"))
                pconn, close_p = self.get_personal_conn(conn, cong, user)
                try:
                    cur = pconn.execute(
                        """
                        INSERT INTO personal_prayers
                        (user_id, title, body, category, status, answer_note, is_published, publish_anonymous, public_prayer_id, created_at)
                        VALUES (?, ?, ?, ?, 'praying', '', ?, ?, NULL, ?)
                        """,
                        (user["id"], title, body, data.get("category") or "Personal", 1 if publish else 0, 1 if anon else 0, ts),
                    )
                    pid = cur.lastrowid
                    if publish:
                        author = "Anonymous" if anon else user["name"]
                        pcur = pconn.execute(
                            """
                            INSERT INTO public_prayers
                            (title, body, author_name, is_anonymous, status, answer_note, pray_count, source_personal_id, created_at)
                            VALUES (?, ?, ?, ?, 'active', '', 1, ?, ?)
                            """,
                            (title, body, author, 1 if anon else 0, pid, ts),
                        )
                        pconn.execute("UPDATE personal_prayers SET public_prayer_id = ? WHERE id = ?", (pcur.lastrowid, pid))
                    pconn.commit()
                    row = row_to_dict(pconn.execute("SELECT * FROM personal_prayers WHERE id = ?", (pid,)).fetchone())
                    return self.send_json(row, 201)
                finally:
                    if close_p:
                        pconn.close()

            # Personal Prayer Publish / Unpublish toggle to Public Place
            m = re.match(r"^/api/personal/prayers/(\d+)/publish$", path)
            if m:
                if not self.require_roles(user, ("member", "leader", "elder", "pastor"), "registered members"):
                    return
                pid = int(m.group(1))
                pconn, close_p = self.get_personal_conn(conn, cong, user)
                try:
                    prayer = pconn.execute(
                        "SELECT * FROM personal_prayers WHERE id = ? AND user_id = ?", (pid, user["id"])
                    ).fetchone()
                    if not prayer:
                        return self.send_error_json(404, "Personal prayer not found")
                    publish = bool(data.get("publish"))
                    anon = bool(data.get("anonymous"))
                    if publish:
                        author = "Anonymous" if anon else user["name"]
                        pub_status = "answered" if prayer["status"] == "answered" else "active"
                        if prayer["public_prayer_id"]:
                            pconn.execute(
                                "UPDATE public_prayers SET title=?, body=?, author_name=?, is_anonymous=?, status=?, answer_note=?, answered_at=? WHERE id=?",
                                (prayer["title"], prayer["body"], author, 1 if anon else 0, pub_status, prayer["answer_note"], prayer["answered_at"], prayer["public_prayer_id"]),
                            )
                            pub_id = prayer["public_prayer_id"]
                        else:
                            pcur = pconn.execute(
                                """
                                INSERT INTO public_prayers
                                (title, body, author_name, is_anonymous, status, answer_note, pray_count, source_personal_id, created_at, answered_at)
                                VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
                                """,
                                (prayer["title"], prayer["body"], author, 1 if anon else 0, pub_status, prayer["answer_note"], pid, now_iso(), prayer["answered_at"]),
                            )
                            pub_id = pcur.lastrowid
                        pconn.execute(
                            "UPDATE personal_prayers SET is_published=1, publish_anonymous=?, public_prayer_id=? WHERE id=?",
                            (1 if anon else 0, pub_id, pid),
                        )
                    else:
                        if prayer["public_prayer_id"]:
                            pconn.execute("DELETE FROM public_prayers WHERE id = ?", (prayer["public_prayer_id"],))
                        pconn.execute(
                            "UPDATE personal_prayers SET is_published=0, publish_anonymous=0, public_prayer_id=NULL WHERE id=?",
                            (pid,),
                        )
                    pconn.commit()
                    row = row_to_dict(pconn.execute("SELECT * FROM personal_prayers WHERE id = ?", (pid,)).fetchone())
                    return self.send_json(row)
                finally:
                    if close_p:
                        pconn.close()

            # Personal Biblical Knowledge Inventory: Add study topic (Pastors & Elders)
            if path == "/api/personal/inventory":
                if not self.require_roles(user, ("pastor", "elder"), "pastors or elders"):
                    return
                track = data.get("track") or "fast"
                title = (data.get("title") or "").strip()
                if track not in ("fast", "identity", "bible_study") or not title:
                    return self.send_error_json(400, "Valid study track and title are required.")
                mkey = f"custom:{int(time.time() * 1000)}"
                ts = now_iso()
                pconn, close_p = self.get_personal_conn(conn, cong, user)
                try:
                    all_users = pconn.execute("SELECT id FROM users").fetchall()
                    pastor_row_id = None
                    for urow in all_users:
                        uid = urow["id"]
                        is_self = uid == user["id"]
                        cur = pconn.execute(
                            """
                            INSERT INTO bible_inventory
                            (user_id, module_key, track, title, subtitle, key_verses, content, study_guide, status, personal_notes, is_custom, sort_order, updated_at)
                            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 200, ?)
                            """,
                            (
                                uid,
                                mkey,
                                track,
                                title,
                                data.get("subtitle") or "Church Study Topic",
                                data.get("key_verses") or "",
                                data.get("content") or "",
                                data.get("study_guide") or "",
                                (data.get("status") or "studying") if is_self else "not_started",
                                (data.get("personal_notes") or "") if is_self else "",
                                ts,
                            ),
                        )
                        if is_self:
                            pastor_row_id = cur.lastrowid
                    pconn.commit()
                    row = row_to_dict(pconn.execute("SELECT * FROM bible_inventory WHERE id = ?", (pastor_row_id,)).fetchone())
                    return self.send_json(row, 201)
                finally:
                    if close_p:
                        pconn.close()

            # Personal Discipleship Study Log Create (Registered members+)
            if path == "/api/personal/discipleship":
                if not self.require_roles(user, ("member", "leader", "elder", "pastor"), "registered members"):
                    return
                friend = (data.get("friend_name") or "").strip()
                if not friend:
                    return self.send_error_json(400, "Friend's name is required.")
                pconn, close_p = self.get_personal_conn(conn, cong, user)
                try:
                    cur = pconn.execute(
                        """
                        INSERT INTO discipleship_studies
                        (user_id, friend_name, current_lesson, meeting_schedule, questions_notes, prayer_focus, status, updated_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            user["id"],
                            friend,
                            data.get("current_lesson") or "Lesson 1",
                            data.get("meeting_schedule") or "",
                            data.get("questions_notes") or "",
                            data.get("prayer_focus") or "",
                            data.get("status") or "Active",
                            now_iso(),
                        ),
                    )
                    pconn.commit()
                    return self.send_json(row_to_dict(pconn.execute("SELECT * FROM discipleship_studies WHERE id = ?", (cur.lastrowid,)).fetchone()), 201)
                finally:
                    if close_p:
                        pconn.close()

            # Personal Place 2.0 POST endpoints (Serving Confirm, Sermon Notes, Memory Verses, Gratitude, Gifts Volunteer)
            if path in (
                "/api/personal/serving/confirm",
                "/api/personal/sermon-notes",
                "/api/personal/memory",
                "/api/personal/gratitude",
                "/api/personal/gifts/volunteer",
            ):
                if not self.require_roles(user, ("member", "leader", "elder", "pastor"), "registered members"):
                    return
                pconn, close_p = self.get_personal_conn(conn, cong, user)
                try:
                    ts = now_iso()
                    if path == "/api/personal/serving/confirm":
                        rid = int(data.get("roster_id") or 0)
                        role_slot = (data.get("role_slot") or "").strip()
                        status = data.get("status") or "Confirmed"
                        if status not in ("Confirmed", "Swap Requested"):
                            status = "Confirmed"
                        note = (data.get("note") or "").strip()
                        if not rid or not role_slot:
                            return self.send_error_json(400, "Roster ID and role slot are required.")
                        existing_cf = pconn.execute(
                            "SELECT id FROM duty_confirmations WHERE roster_id = ? AND LOWER(role_slot) = LOWER(?)",
                            (rid, role_slot),
                        ).fetchone()
                        if existing_cf:
                            pconn.execute(
                                "UPDATE duty_confirmations SET user_id=?, member_name=?, status=?, note=?, updated_at=? WHERE id=?",
                                (user["id"], user["name"], status, note, ts, existing_cf["id"]),
                            )
                            cf_id = existing_cf["id"]
                        else:
                            cur = pconn.execute(
                                "INSERT INTO duty_confirmations (roster_id, user_id, member_name, role_slot, status, note, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                                (rid, user["id"], user["name"], role_slot, status, note, ts),
                            )
                            cf_id = cur.lastrowid
                        pconn.commit()
                        return self.send_json(row_to_dict(pconn.execute("SELECT * FROM duty_confirmations WHERE id = ?", (cf_id,)).fetchone()), 201)

                    if path == "/api/personal/sermon-notes":
                        stitle = (data.get("sermon_title") or "").strip()
                        if not stitle:
                            return self.send_error_json(400, "Sermon title is required.")
                        cur = pconn.execute(
                            """
                            INSERT INTO sermon_notes (user_id, sermon_date, sermon_title, speaker, scripture, notes, takeaway, action_step, created_at, updated_at)
                            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                            """,
                            (
                                user["id"],
                                (data.get("sermon_date") or datetime.now().strftime("%Y-%m-%d")).strip(),
                                stitle,
                                (data.get("speaker") or "").strip(),
                                (data.get("scripture") or "").strip(),
                                (data.get("notes") or "").strip(),
                                (data.get("takeaway") or "").strip(),
                                (data.get("action_step") or "").strip(),
                                ts,
                                ts,
                            ),
                        )
                        pconn.commit()
                        return self.send_json(row_to_dict(pconn.execute("SELECT * FROM sermon_notes WHERE id = ?", (cur.lastrowid,)).fetchone()), 201)

                    if path == "/api/personal/memory":
                        vref = (data.get("verse_ref") or "").strip()
                        vtext = (data.get("verse_text") or "").strip()
                        if not vref or not vtext:
                            return self.send_error_json(400, "Verse reference and text are required.")
                        cur = pconn.execute(
                            "INSERT INTO memory_progress (user_id, verse_ref, verse_text, theme, mastery, review_count, last_reviewed) VALUES (?, ?, ?, ?, 'learning', 0, '')",
                            (user["id"], vref, vtext, (data.get("theme") or "Personal Favorite").strip()),
                        )
                        pconn.commit()
                        return self.send_json(row_to_dict(pconn.execute("SELECT * FROM memory_progress WHERE id = ?", (cur.lastrowid,)).fetchone()), 201)

                    if path == "/api/personal/gratitude":
                        note = (data.get("note") or "").strip()
                        if not note:
                            return self.send_error_json(400, "Please write a gratitude note.")
                        edate = (data.get("entry_date") or datetime.now().strftime("%Y-%m-%d")).strip()
                        cur = pconn.execute(
                            "INSERT INTO gratitude_entries (user_id, entry_date, note, created_at) VALUES (?, ?, ?, ?)",
                            (user["id"], edate, note, ts),
                        )
                        pconn.commit()
                        return self.send_json(row_to_dict(pconn.execute("SELECT * FROM gratitude_entries WHERE id = ?", (cur.lastrowid,)).fetchone()), 201)

                    if path == "/api/personal/gifts/volunteer":
                        ministry_name = (data.get("ministry_name") or "").strip()
                        if not ministry_name:
                            return self.send_error_json(400, "Ministry name is required.")
                        msg = (data.get("message") or f"Interested in serving with {ministry_name} (submitted from Personal Place Spiritual Gifts).").strip()
                        uemail = (user.get("email") or "").strip()
                        p_rec = pconn.execute(
                            "SELECT phone FROM directory_people WHERE LOWER(email) = LOWER(?) OR LOWER(full_name) = LOWER(?) LIMIT 1",
                            (uemail, user["name"]),
                        ).fetchone()
                        uphone = p_rec["phone"] if p_rec else ""
                        cur = pconn.execute(
                            """
                            INSERT INTO connect_cards (full_name, email, phone, interests, want_bible_study, message, status, created_at)
                            VALUES (?, ?, ?, ?, 0, ?, 'New', ?)
                            """,
                            (user["name"], uemail, uphone, f"Ministry Serving: {ministry_name}", msg, ts),
                        )
                        pconn.commit()
                        return self.send_json(row_to_dict(pconn.execute("SELECT * FROM connect_cards WHERE id = ?", (cur.lastrowid,)).fetchone()), 201)
                finally:
                    if close_p:
                        pconn.close()

            # ASK PASTORS & ELDERS — INTERACTIVE Q&A (Open to Everyone, linked with Personal Place)
            if path in ("/api/qa", "/api/personal/qa"):
                if path == "/api/personal/qa":
                    if not self.require_roles(user, ("member", "leader", "elder", "pastor"), "registered members"):
                        return
                title = (data.get("title") or "").strip()
                if not title:
                    return self.send_error_json(400, "Please enter your question.")
                body = (data.get("body") or "").strip()
                category = (data.get("category") or "Bible & Doctrine").strip()
                is_anon = 1 if data.get("is_anonymous") else 0
                is_signed_in = user.get("role") != "public"
                uid = user["id"] if is_signed_in else None
                raw_name = (data.get("author_name") or "").strip()
                if is_anon:
                    author_name = "Anonymous"
                elif is_signed_in:
                    author_name = user.get("name") or raw_name or "Church Member"
                else:
                    author_name = raw_name or "Guest Visitor"
                ts = now_iso()
                tconn, close_t = self.get_personal_conn(conn, cong, user) if path == "/api/personal/qa" else (conn, False)
                try:
                    cur = tconn.execute(
                        """
                        INSERT INTO qa_questions (user_id, title, body, category, author_name, is_anonymous, status, upvotes, created_at, updated_at)
                        VALUES (?, ?, ?, ?, ?, ?, 'open', 1, ?, ?)
                        """,
                        (uid, title, body, category, author_name, is_anon, ts, ts),
                    )
                    tconn.commit()
                    qrow = row_to_dict(tconn.execute("SELECT * FROM qa_questions WHERE id = ?", (cur.lastrowid,)).fetchone())
                    qrow["answers"] = []
                    qrow["answer_count"] = 0
                    qrow["has_pastoral_answer"] = False
                    qrow["is_mine"] = bool(uid)
                    qrow["display_author"] = "Anonymous" if is_anon else author_name
                    return self.send_json(qrow, 201)
                finally:
                    if close_t:
                        tconn.close()

            m = re.match(r"^/api/(?:personal/)?qa/(\d+)/answers$", path)
            if m:
                is_personal_qa = path.startswith("/api/personal/")
                if is_personal_qa:
                    if not self.require_roles(user, ("member", "leader", "elder", "pastor"), "registered members"):
                        return
                qid = int(m.group(1))
                body = (data.get("body") or "").strip()
                if not body:
                    return self.send_error_json(400, "Please write your answer or thought.")
                scripture_ref = (data.get("scripture_ref") or "").strip()
                is_signed_in = user.get("role") != "public"
                uid = user["id"] if is_signed_in else None
                raw_name = (data.get("author_name") or "").strip()
                author_name = user.get("name") if is_signed_in else (raw_name or "Guest Visitor")
                author_role = user.get("role") or "public"
                author_position = user.get("position") or ("Pastor" if author_role == "pastor" else "Elder" if author_role == "elder" else "")
                is_official = 1 if author_role in ("pastor", "elder") else 0
                ts = now_iso()
                tconn, close_t = self.get_personal_conn(conn, cong, user) if is_personal_qa else (conn, False)
                try:
                    q_exists = tconn.execute("SELECT id FROM qa_questions WHERE id = ?", (qid,)).fetchone()
                    if not q_exists:
                        return self.send_error_json(404, "Question not found.")
                    cur = tconn.execute(
                        """
                        INSERT INTO qa_answers (question_id, user_id, author_name, author_role, author_position, body, scripture_ref, is_official, helpful_count, created_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
                        """,
                        (qid, uid, author_name, author_role, author_position, body, scripture_ref, is_official, ts),
                    )
                    if is_official:
                        tconn.execute("UPDATE qa_questions SET status = 'answered', updated_at = ? WHERE id = ?", (ts, qid))
                    else:
                        tconn.execute("UPDATE qa_questions SET updated_at = ? WHERE id = ?", (ts, qid))
                    tconn.commit()
                    arow = row_to_dict(tconn.execute("SELECT * FROM qa_answers WHERE id = ?", (cur.lastrowid,)).fetchone())
                    arow["is_mine"] = bool(uid)
                    arow["is_pastoral_role"] = author_role in ("pastor", "elder")
                    return self.send_json(arow, 201)
                finally:
                    if close_t:
                        tconn.close()

            m = re.match(r"^/api/qa/(\d+)/upvote$", path)
            if m:
                qid = int(m.group(1))
                conn.execute("UPDATE qa_questions SET upvotes = upvotes + 1 WHERE id = ?", (qid,))
                conn.commit()
                row = conn.execute("SELECT id, upvotes FROM qa_questions WHERE id = ?", (qid,)).fetchone()
                if not row:
                    return self.send_error_json(404, "Question not found.")
                return self.send_json(row_to_dict(row))

            m = re.match(r"^/api/qa/answers/(\d+)/helpful$", path)
            if m:
                aid = int(m.group(1))
                conn.execute("UPDATE qa_answers SET helpful_count = helpful_count + 1 WHERE id = ?", (aid,))
                conn.commit()
                row = conn.execute("SELECT id, helpful_count FROM qa_answers WHERE id = ?", (aid,)).fetchone()
                if not row:
                    return self.send_error_json(404, "Answer not found.")
                return self.send_json(row_to_dict(row))

            return self.send_error_json(404, "API route not found")
        except Exception as e:
            return self.send_error_json(500, str(e))
        finally:
            conn.close()

    def do_PUT(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        cong = self.get_congregation()
        conn = get_conn(cong)
        try:
            user = self.get_current_user(conn, cong)
            data = self.read_json_body()

            # Sabbath Bulletin update (Leaders only)
            # Q&A: Pastor or Elder endorse/pin a community answer
            m = re.match(r"^/api/qa/answers/(\d+)/endorse$", path)
            if m:
                if not self.require_roles(user, ("pastor", "elder"), "pastors or elders"):
                    return
                aid = int(m.group(1))
                ans = conn.execute("SELECT * FROM qa_answers WHERE id = ?", (aid,)).fetchone()
                if not ans:
                    return self.send_error_json(404, "Answer not found.")
                new_val = 0 if ans["is_official"] else 1
                ts = now_iso()
                conn.execute("UPDATE qa_answers SET is_official = ? WHERE id = ?", (new_val, aid))
                has_off = conn.execute(
                    "SELECT COUNT(*) FROM qa_answers WHERE question_id = ? AND (is_official = 1 OR author_role IN ('pastor', 'elder'))",
                    (ans["question_id"],),
                ).fetchone()[0]
                conn.execute(
                    "UPDATE qa_questions SET status = ?, updated_at = ? WHERE id = ?",
                    ("answered" if has_off > 0 else "open", ts, ans["question_id"]),
                )
                conn.commit()
                return self.send_json({"id": aid, "is_official": new_val, "status": "answered" if has_off > 0 else "open"})

            if path == "/api/sabbath/bulletin":
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                ts = now_iso()
                existing = conn.execute("SELECT id FROM sabbath_bulletins ORDER BY id DESC LIMIT 1").fetchone()
                fields = (
                    data.get("sabbath_date") or datetime.now().strftime("%Y-%m-%d"),
                    data.get("friday_sunset") or "19:54",
                    data.get("sabbath_sunset") or "19:55",
                    data.get("sabbath_school_time") or "09:30",
                    data.get("worship_time") or "11:00",
                    data.get("speaker") or "",
                    data.get("sermon_title") or "",
                    data.get("scripture_reading") or "",
                    data.get("opening_hymn") or "",
                    data.get("closing_hymn") or "",
                    data.get("order_of_worship") or "",
                    data.get("sermon_link") or "",
                    user["name"],
                    ts,
                )
                if existing:
                    conn.execute(
                        """
                        UPDATE sabbath_bulletins
                        SET sabbath_date=?, friday_sunset=?, sabbath_sunset=?, sabbath_school_time=?, worship_time=?,
                            speaker=?, sermon_title=?, scripture_reading=?, opening_hymn=?, closing_hymn=?,
                            order_of_worship=?, sermon_link=?, updated_by=?, updated_at=?
                        WHERE id=?
                        """,
                        fields + (existing["id"],),
                    )
                    bid = existing["id"]
                else:
                    cur = conn.execute(
                        """
                        INSERT INTO sabbath_bulletins
                        (sabbath_date, friday_sunset, sabbath_sunset, sabbath_school_time, worship_time, speaker, sermon_title, scripture_reading, opening_hymn, closing_hymn, order_of_worship, sermon_link, updated_by, updated_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        fields,
                    )
                    bid = cur.lastrowid
                conn.commit()
                return self.send_json(row_to_dict(conn.execute("SELECT * FROM sabbath_bulletins WHERE id=?", (bid,)).fetchone()))

            # Congregation Visit Info & eGiving update (Leaders only)
            if path == "/api/congregation-info":
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                ts = now_iso()
                conn.execute(
                    """
                    INSERT INTO congregation_info (id, address, map_url, service_times, kids_info, parking_info, welcome_note, egiving_url, updated_by, updated_at)
                    VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(id) DO UPDATE SET
                        address=excluded.address, map_url=excluded.map_url, service_times=excluded.service_times,
                        kids_info=excluded.kids_info, parking_info=excluded.parking_info, welcome_note=excluded.welcome_note,
                        egiving_url=excluded.egiving_url, updated_by=excluded.updated_by, updated_at=excluded.updated_at
                    """,
                    (
                        data.get("address") or "",
                        data.get("map_url") or "",
                        data.get("service_times") or "",
                        data.get("kids_info") or "",
                        data.get("parking_info") or "",
                        data.get("welcome_note") or "",
                        data.get("egiving_url") or "https://egiving.org.au",
                        user["name"],
                        ts,
                    ),
                )
                conn.commit()
                return self.send_json(row_to_dict(conn.execute("SELECT * FROM congregation_info WHERE id = 1").fetchone()))

            # Ministry update (Leaders only)
            m = re.match(r"^/api/ministries/(\d+)$", path)
            if m:
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                mid = int(m.group(1))
                conn.execute(
                    "UPDATE ministries SET name=?, category=?, schedule=?, location=?, leader_name=?, description=? WHERE id=?",
                    (
                        data.get("name"),
                        data.get("category") or "Fellowship",
                        data.get("schedule") or "",
                        data.get("location") or "",
                        data.get("leader_name") or "",
                        data.get("description") or "",
                        mid,
                    ),
                )
                conn.commit()
                return self.send_json(row_to_dict(conn.execute("SELECT * FROM ministries WHERE id=?", (mid,)).fetchone()))

            # Pastor & Elder Role Authorization update (highest authority — manages Roles, Positions & Photo Uploader)
            m = re.match(r"^/api/pastoral/users/(\d+)$", path)
            if m:
                if not self.require_roles(user, ("pastor", "elder"), "pastors or elders"):
                    return
                uid = int(m.group(1))
                target = conn.execute("SELECT * FROM users WHERE id = ?", (uid,)).fetchone()
                if not target or target["role"] == "public":
                    return self.send_error_json(404, "User not found")
                existing_roles = [r.strip() for r in (target["roles"] or target["role"]).split(",") if r.strip()]
                has_media = "media_uploader" in existing_roles
                if "can_upload_photos" in data:
                    has_media = bool(data.get("can_upload_photos"))

                new_role = data.get("role", target["role"])
                if target["role"] == "pastor":
                    new_role = "pastor"
                    role_list = ["pastor", "leader"]
                elif new_role == "elder":
                    role_list = ["elder", "leader"]
                    if has_media:
                        role_list.append("media_uploader")
                elif new_role == "leader":
                    role_list = ["leader"]
                    if has_media:
                        role_list.append("media_uploader")
                else:
                    new_role = "member"
                    role_list = ["member"]
                    if has_media:
                        role_list.append("media_uploader")
                new_roles = ",".join(role_list)
                new_title = data.get("title", target["title"])
                new_position = (data.get("position") if "position" in data else (target["position"] or "")).strip()
                if new_role == "elder" and not new_position:
                    new_position = "Elder"
                new_pass = (data.get("password") or "").strip()
                if new_pass:
                    conn.execute(
                        "UPDATE users SET role=?, roles=?, position=?, title=?, pin=? WHERE id=?",
                        (new_role, new_roles, new_position, new_title, hash_password(new_pass), uid),
                    )
                else:
                    conn.execute(
                        "UPDATE users SET role=?, roles=?, position=?, title=? WHERE id=?",
                        (new_role, new_roles, new_position, new_title, uid),
                    )
                conn.commit()
                return self.send_json(self._format_user(conn.execute("SELECT id, name, role, roles, position, title, email, avatar_initials FROM users WHERE id=?", (uid,)).fetchone()))

            # Announcements update (Leaders only — supports updating or removing poster image)
            m = re.match(r"^/api/announcements/(\d+)$", path)
            if m:
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                aid = int(m.group(1))
                existing = conn.execute("SELECT image_path FROM announcements WHERE id=?", (aid,)).fetchone()
                image_path = existing["image_path"] if existing else ""
                if data.get("remove_image"):
                    image_path = ""
                if data.get("image_data"):
                    image_path = self.save_base64_image(data.get("image_data"), f"{cong}_ann")
                conn.execute(
                    "UPDATE announcements SET title=?, body=?, category=?, pinned=?, image_path=?, updated_at=? WHERE id=?",
                    (data.get("title"), data.get("body"), data.get("category") or "General", 1 if data.get("pinned") else 0, image_path, now_iso(), aid),
                )
                conn.commit()
                return self.send_json(row_to_dict(conn.execute("SELECT * FROM announcements WHERE id=?", (aid,)).fetchone()))

            # Team Member update (Leaders & Pastor)
            m = re.match(r"^/api/team/(\d+)$", path)
            if m:
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                tid = int(m.group(1))
                existing = conn.execute("SELECT photo_path FROM team_members WHERE id=?", (tid,)).fetchone()
                photo_path = existing["photo_path"] if existing else ""
                if data.get("remove_photo"):
                    photo_path = ""
                if data.get("photo_data"):
                    photo_path = self.save_base64_image(data.get("photo_data"), f"{cong}_team")
                conn.execute(
                    "UPDATE team_members SET name=?, role_title=?, bio=?, photo_path=?, email=?, sort_order=? WHERE id=?",
                    (
                        data.get("name"),
                        data.get("role_title") or "",
                        data.get("bio") or "",
                        photo_path,
                        data.get("email") or "",
                        int(data.get("sort_order") or 10),
                        tid,
                    ),
                )
                conn.commit()
                return self.send_json(row_to_dict(conn.execute("SELECT * FROM team_members WHERE id=?", (tid,)).fetchone()))

            # Events update (Leaders only)
            m = re.match(r"^/api/events/(\d+)$", path)
            if m:
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                eid = int(m.group(1))
                conn.execute(
                    "UPDATE events SET title=?, event_date=?, start_time=?, end_time=?, location=?, category=?, description=? WHERE id=?",
                    (
                        data.get("title"),
                        data.get("event_date"),
                        data.get("start_time") or "10:00",
                        data.get("end_time") or "",
                        data.get("location") or "",
                        data.get("category") or "Sabbath",
                        data.get("description") or "",
                        eid,
                    ),
                )
                conn.commit()
                return self.send_json(row_to_dict(conn.execute("SELECT * FROM events WHERE id=?", (eid,)).fetchone()))

            # Public prayer update (Leaders only)
            m = re.match(r"^/api/public-prayers/(\d+)$", path)
            if m:
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                pid = int(m.group(1))
                status = data.get("status") or "active"
                answered_at = now_iso() if status == "answered" else None
                conn.execute(
                    "UPDATE public_prayers SET status=?, answer_note=?, answered_at=? WHERE id=?",
                    (status, data.get("answer_note") or "", answered_at, pid),
                )
                conn.commit()
                return self.send_json(row_to_dict(conn.execute("SELECT * FROM public_prayers WHERE id=?", (pid,)).fetchone()))

            # Directory update (Secretary, Elders & Pastors only)
            m = re.match(r"^/api/directory/(\d+)$", path)
            if m:
                if not self.require_directory_clerk(user):
                    return
                pid = int(m.group(1))
                conn.execute(
                    """
                    UPDATE directory_people
                    SET full_name=?, status=?, email=?, phone=?, address=?, household=?, birthday=?, baptism_date=?, ministries=?, seeker_stage=?, notes=?, updated_at=?
                    WHERE id=?
                    """,
                    (
                        data.get("full_name"),
                        data.get("status") or "Member",
                        data.get("email") or "",
                        data.get("phone") or "",
                        data.get("address") or "",
                        data.get("household") or "",
                        data.get("birthday") or "",
                        data.get("baptism_date") or "",
                        data.get("ministries") or "",
                        data.get("seeker_stage") or "",
                        data.get("notes") or "",
                        now_iso(),
                        pid,
                    ),
                )
                conn.commit()
                return self.send_json(row_to_dict(conn.execute("SELECT * FROM directory_people WHERE id=?", (pid,)).fetchone()))

            # Leadership Minutes update (Leaders only)
            m = re.match(r"^/api/minutes/(\d+)$", path)
            if m:
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                mid = int(m.group(1))
                title = (data.get("title") or "").strip()
                body = (data.get("body") or "").strip()
                if not title or not body:
                    return self.send_error_json(400, "Meeting title and minutes body are required.")
                conn.execute(
                    """
                    UPDATE leadership_minutes
                    SET title=?, meeting_date=?, meeting_type=?, attendees=?, secretary=?, summary=?, body=?
                    WHERE id=?
                    """,
                    (
                        title,
                        (data.get("meeting_date") or "").strip(),
                        data.get("meeting_type") or "Church Board",
                        data.get("attendees") or "",
                        data.get("secretary") or user["name"],
                        data.get("summary") or "",
                        body,
                        mid,
                    ),
                )
                conn.commit()
                return self.send_json(row_to_dict(conn.execute("SELECT * FROM leadership_minutes WHERE id=?", (mid,)).fetchone()))

            # Leadership Decision update (Leaders only)
            m = re.match(r"^/api/decisions/(\d+)$", path)
            if m:
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                did = int(m.group(1))
                existing_dec = conn.execute("SELECT * FROM leadership_decisions WHERE id=?", (did,)).fetchone()
                if not existing_dec:
                    return self.send_error_json(404, "Decision not found.")
                conn.execute(
                    """
                    UPDATE leadership_decisions
                    SET minute_id=?, motion_number=?, title=?, category=?, outcome=?, status=?, owner=?, decision_date=?, due_date=?, priority=?, details=?
                    WHERE id=?
                    """,
                    (
                        data.get("minute_id") if "minute_id" in data else existing_dec["minute_id"],
                        (data.get("motion_number") or existing_dec["motion_number"]),
                        data.get("title") or existing_dec["title"],
                        data.get("category") or existing_dec["category"],
                        data.get("outcome") or existing_dec["outcome"],
                        data.get("status") or existing_dec["status"],
                        data.get("owner") if "owner" in data else existing_dec["owner"],
                        data.get("decision_date") or existing_dec["decision_date"],
                        (data.get("due_date") if "due_date" in data else (existing_dec["due_date"] or "")),
                        data.get("priority") or existing_dec["priority"] or "Normal",
                        data.get("details") if "details" in data else existing_dec["details"],
                        did,
                    ),
                )
                conn.commit()
                return self.send_json(row_to_dict(conn.execute("SELECT * FROM leadership_decisions WHERE id=?", (did,)).fetchone()))

            # Connect Card Follow-up Update (Leaders only)
            m = re.match(r"^/api/connect-cards/(\d+)$", path)
            if m:
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                cid = int(m.group(1))
                status = data.get("status") or "New"
                if status not in ("New", "Welcomed", "Connected"):
                    return self.send_error_json(400, "Invalid connect card status.")
                conn.execute(
                    "UPDATE connect_cards SET status=?, assigned_to=?, follow_up_notes=?, updated_at=? WHERE id=?",
                    (status, (data.get("assigned_to") or "").strip(), (data.get("follow_up_notes") or "").strip(), now_iso(), cid),
                )
                conn.commit()
                return self.send_json(row_to_dict(conn.execute("SELECT * FROM connect_cards WHERE id=?", (cid,)).fetchone()))

            # Membership Transfer Update (Secretary, Elders & Pastors only)
            m = re.match(r"^/api/transfers/(\d+)$", path)
            if m:
                if not self.require_directory_clerk(user):
                    return
                tid = int(m.group(1))
                conn.execute(
                    """
                    UPDATE membership_transfers
                    SET member_name=?, transfer_type=?, other_church=?, first_reading_date=?, second_reading_date=?, status=?, clerk_notes=?, updated_by=?, updated_at=?
                    WHERE id=?
                    """,
                    (
                        (data.get("member_name") or "").strip(),
                        data.get("transfer_type") or "Transfer In",
                        (data.get("other_church") or "").strip(),
                        (data.get("first_reading_date") or "").strip(),
                        (data.get("second_reading_date") or "").strip(),
                        data.get("status") or "First Reading",
                        (data.get("clerk_notes") or "").strip(),
                        user["name"],
                        now_iso(),
                        tid,
                    ),
                )
                conn.commit()
                return self.send_json(row_to_dict(conn.execute("SELECT * FROM membership_transfers WHERE id=?", (tid,)).fetchone()))

            # Personal Ministry List: Update Study Progress / Reassign Discipler (Leaders only — syncs directly to Personal Place!)
            m = re.match(r"^/api/leadership/personal-ministry/(\d+)$", path)
            if m:
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                sid = int(m.group(1))
                existing_s = conn.execute("SELECT * FROM discipleship_studies WHERE id = ?", (sid,)).fetchone()
                if not existing_s:
                    return self.send_error_json(404, "Bible study record not found.")
                target_uid = int(data.get("user_id") or existing_s["user_id"])
                status = data.get("status") or existing_s["status"]
                if status not in ("Active", "Baptism Prep", "Completed", "Paused"):
                    status = existing_s["status"]
                conn.execute(
                    """
                    UPDATE discipleship_studies
                    SET user_id=?, friend_name=?, current_lesson=?, meeting_schedule=?, questions_notes=?, prayer_focus=?, status=?, updated_at=?
                    WHERE id=?
                    """,
                    (
                        target_uid,
                        (data.get("friend_name") or existing_s["friend_name"]).strip(),
                        (data.get("current_lesson") if "current_lesson" in data else existing_s["current_lesson"]).strip(),
                        (data.get("meeting_schedule") if "meeting_schedule" in data else existing_s["meeting_schedule"]).strip(),
                        (data.get("questions_notes") if "questions_notes" in data else existing_s["questions_notes"]).strip(),
                        (data.get("prayer_focus") if "prayer_focus" in data else existing_s["prayer_focus"]).strip(),
                        status,
                        now_iso(),
                        sid,
                    ),
                )
                conn.commit()
                row = row_to_dict(
                    conn.execute(
                        """
                        SELECT ds.*, u.name AS discipler_name, u.email AS discipler_email, u.role AS discipler_role, u.position AS discipler_position, u.avatar_initials AS discipler_initials
                        FROM discipleship_studies ds LEFT JOIN users u ON u.id = ds.user_id
                        WHERE ds.id = ?
                        """,
                        (sid,),
                    ).fetchone()
                )
                return self.send_json(row)

            # Sabbath School Class Update (Leaders only)
            m = re.match(r"^/api/sabbath-school/(\d+)$", path)
            if m:
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                sid = int(m.group(1))
                conn.execute(
                    """
                    UPDATE sabbath_school_classes
                    SET class_name=?, division=?, room=?, lead_teacher=?, backup_teacher=?, next_sabbath_teacher=?, quarterly_guide=?, avg_attendance=?, notes=?, updated_at=?
                    WHERE id=?
                    """,
                    (
                        (data.get("class_name") or "").strip(),
                        (data.get("division") or "Adult").strip(),
                        (data.get("room") or "").strip(),
                        (data.get("lead_teacher") or "").strip(),
                        (data.get("backup_teacher") or "").strip(),
                        (data.get("next_sabbath_teacher") or "").strip(),
                        (data.get("quarterly_guide") or "").strip(),
                        max(0, int(data.get("avg_attendance") or 0)),
                        (data.get("notes") or "").strip(),
                        now_iso(),
                        sid,
                    ),
                )
                conn.commit()
                return self.send_json(row_to_dict(conn.execute("SELECT * FROM sabbath_school_classes WHERE id=?", (sid,)).fetchone()))

            # Annual Roadmap Item Update (Leaders only)
            m = re.match(r"^/api/roadmap/(\d+)$", path)
            if m:
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                rmid = int(m.group(1))
                quarter = data.get("quarter") or "Q1"
                if quarter not in ("Q1", "Q2", "Q3", "Q4"):
                    quarter = "Q1"
                status = data.get("status") or "Planned"
                if status not in ("Planned", "Approved", "In Progress", "Completed"):
                    status = "Planned"
                try:
                    budget = round(float(data.get("estimated_budget") or 0), 2)
                except (TypeError, ValueError):
                    budget = 0.0
                conn.execute(
                    """
                    UPDATE ministry_roadmap
                    SET plan_year=?, quarter=?, title=?, category=?, target_date=?, lead_coordinator=?, estimated_budget=?, status=?, notes=?, updated_at=?
                    WHERE id=?
                    """,
                    (
                        (data.get("plan_year") or "2027").strip(),
                        quarter,
                        (data.get("title") or "").strip(),
                        (data.get("category") or "Evangelism").strip(),
                        (data.get("target_date") or "").strip(),
                        (data.get("lead_coordinator") or "").strip(),
                        budget,
                        status,
                        (data.get("notes") or "").strip(),
                        now_iso(),
                        rmid,
                    ),
                )
                conn.commit()
                return self.send_json(row_to_dict(conn.execute("SELECT * FROM ministry_roadmap WHERE id=?", (rmid,)).fetchone()))

            # Room Booking Update with Overlap Check (Leaders only)
            m = re.match(r"^/api/room-bookings/(\d+)$", path)
            if m:
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                bid = int(m.group(1))
                room_name = (data.get("room_name") or "").strip()
                bdate = (data.get("booking_date") or "").strip()
                stime = (data.get("start_time") or "").strip()
                etime = (data.get("end_time") or "").strip()
                if etime <= stime:
                    return self.send_error_json(400, "End time must be after start time.")
                conflict = conn.execute(
                    """
                    SELECT * FROM room_bookings
                    WHERE id != ? AND LOWER(room_name) = LOWER(?) AND booking_date = ?
                      AND start_time < ? AND end_time > ?
                    LIMIT 1
                    """,
                    (bid, room_name, bdate, etime, stime),
                ).fetchone()
                if conflict:
                    return self.send_error_json(
                        409,
                        f"Room conflict! {conflict['room_name']} is already booked {conflict['start_time']}–{conflict['end_time']} on {bdate} for '{conflict['purpose']}'.",
                    )
                conn.execute(
                    """
                    UPDATE room_bookings
                    SET room_name=?, booking_date=?, start_time=?, end_time=?, purpose=?, ministry=?, booked_by=?, notes=?
                    WHERE id=?
                    """,
                    (room_name, bdate, stime, etime, (data.get("purpose") or "").strip(), (data.get("ministry") or "").strip(), (data.get("booked_by") or user["name"]).strip(), (data.get("notes") or "").strip(), bid),
                )
                conn.commit()
                return self.send_json(row_to_dict(conn.execute("SELECT * FROM room_bookings WHERE id=?", (bid,)).fetchone()))

            # Church Asset / Key Update (Leaders only)
            m = re.match(r"^/api/assets/(\d+)$", path)
            if m:
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                aid = int(m.group(1))
                cond = data.get("condition") or "Good"
                if cond not in ("Good", "Checked Out", "Needs Attention"):
                    cond = "Good"
                conn.execute(
                    """
                    UPDATE church_assets
                    SET item_name=?, category=?, holder_name=?, location=?, condition=?, notes=?, updated_at=?
                    WHERE id=?
                    """,
                    ((data.get("item_name") or "").strip(), (data.get("category") or "Keys").strip(), (data.get("holder_name") or "").strip(), (data.get("location") or "").strip(), cond, (data.get("notes") or "").strip(), now_iso(), aid),
                )
                conn.commit()
                return self.send_json(row_to_dict(conn.execute("SELECT * FROM church_assets WHERE id=?", (aid,)).fetchone()))

            # Finance Transaction Update (Leaders only)
            m = re.match(r"^/api/finances/transactions/(\d+)$", path)
            if m:
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                txid = int(m.group(1))
                try:
                    amount = round(float(data.get("amount")), 2)
                except (TypeError, ValueError):
                    return self.send_error_json(400, "Valid amount is required.")
                conn.execute(
                    """
                    UPDATE finance_transactions
                    SET tx_date=?, tx_type=?, department=?, description=?, amount=?, reference=?
                    WHERE id=?
                    """,
                    (
                        (data.get("tx_date") or "").strip(),
                        data.get("tx_type") or "Expense",
                        (data.get("department") or "").strip(),
                        (data.get("description") or "").strip(),
                        amount,
                        (data.get("reference") or "").strip(),
                        txid,
                    ),
                )
                conn.commit()
                return self.send_json(row_to_dict(conn.execute("SELECT * FROM finance_transactions WHERE id=?", (txid,)).fetchone()))

            # Church Officers Update (Secretary, Elders & Pastors only)
            m = re.match(r"^/api/officers/(\d+)$", path)
            if m:
                if not self.require_directory_clerk(user):
                    return
                oid = int(m.group(1))
                existing_o = conn.execute("SELECT * FROM church_officers WHERE id=?", (oid,)).fetchone()
                if not existing_o:
                    return self.send_error_json(404, "Officer entry not found.")
                order_map = {
                    "pastor": 1, "elder": 2, "secretary": 3, "treasurer": 4,
                    "sabbath_school": 5, "evangelism": 6, "worship": 7, "caregroup": 8,
                }
                pos_key = (data.get("position_key") or existing_o["position_key"]).strip()
                pos_label = (data.get("position_label") or existing_o["position_label"]).strip()
                sort_order = int(data.get("sort_order") or order_map.get(pos_key, existing_o["sort_order"]))
                conn.execute(
                    """
                    UPDATE church_officers
                    SET position_key=?, position_label=?, person_name=?, email=?, phone=?, term_year=?, notes=?, sort_order=?, updated_by=?, updated_at=?
                    WHERE id=?
                    """,
                    (
                        pos_key,
                        pos_label,
                        (data.get("person_name") if "person_name" in data else existing_o["person_name"]).strip(),
                        (data.get("email") if "email" in data else existing_o["email"]).strip(),
                        (data.get("phone") if "phone" in data else existing_o["phone"]).strip(),
                        (data.get("term_year") or existing_o["term_year"]).strip(),
                        (data.get("notes") if "notes" in data else existing_o["notes"]).strip(),
                        sort_order,
                        user["name"],
                        now_iso(),
                        oid,
                    ),
                )
                conn.commit()
                return self.send_json(row_to_dict(conn.execute("SELECT * FROM church_officers WHERE id=?", (oid,)).fetchone()))

            # Care Group Update (Leaders only)
            m = re.match(r"^/api/care-groups/(\d+)$", path)
            if m:
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                gid = int(m.group(1))
                status = data.get("status") or "Active"
                if status not in ("Active", "Multiplying", "On Break"):
                    status = "Active"
                conn.execute(
                    """
                    UPDATE care_groups
                    SET name=?, leader_name=?, co_leader=?, schedule=?, location=?, study_topic=?, members_list=?, prayer_notes=?, status=?, updated_at=?
                    WHERE id=?
                    """,
                    (
                        (data.get("name") or "").strip(),
                        (data.get("leader_name") or "").strip(),
                        (data.get("co_leader") or "").strip(),
                        (data.get("schedule") or "").strip(),
                        (data.get("location") or "").strip(),
                        (data.get("study_topic") or "").strip(),
                        (data.get("members_list") or "").strip(),
                        (data.get("prayer_notes") or "").strip(),
                        status,
                        now_iso(),
                        gid,
                    ),
                )
                conn.commit()
                return self.send_json(row_to_dict(conn.execute("SELECT * FROM care_groups WHERE id=?", (gid,)).fetchone()))

            # Safe Church Clearance Update (Secretary, Elders & Pastors only)
            m = re.match(r"^/api/clearances/(\d+)$", path)
            if m:
                if not self.require_directory_clerk(user):
                    return
                cid = int(m.group(1))
                adsafe_status = data.get("adsafe_status") or "Completed"
                if adsafe_status not in ("Completed", "Expiring Soon", "Pending", "Expired"):
                    adsafe_status = "Pending"
                conn.execute(
                    """
                    UPDATE volunteer_clearances
                    SET person_name=?, ministry_role=?, wwcc_number=?, wwcc_expiry=?, adsafe_status=?, adsafe_date=?, first_aid_expiry=?, food_safety_expiry=?, verified_by=?, notes=?, updated_at=?
                    WHERE id=?
                    """,
                    (
                        (data.get("person_name") or "").strip(),
                        (data.get("ministry_role") or "").strip(),
                        (data.get("wwcc_number") or "").strip(),
                        (data.get("wwcc_expiry") or "").strip(),
                        adsafe_status,
                        (data.get("adsafe_date") or "").strip(),
                        (data.get("first_aid_expiry") or "").strip(),
                        (data.get("food_safety_expiry") or "").strip(),
                        (data.get("verified_by") or user["name"]).strip(),
                        (data.get("notes") or "").strip(),
                        now_iso(),
                        cid,
                    ),
                )
                conn.commit()
                return self.send_json(row_to_dict(conn.execute("SELECT * FROM volunteer_clearances WHERE id=?", (cid,)).fetchone()))

            # Duty Roster update (Leaders only)
            m = re.match(r"^/api/roster/(\d+)$", path)
            if m:
                if not self.require_roles(user, ("leader",), "leaders"):
                    return
                rid = int(m.group(1))
                conn.execute(
                    """
                    UPDATE duty_rosters
                    SET sabbath_date=?, speaker=?, elder_host=?, song_leader=?, pianist=?, av_tech=?, deacons=?, childrens_story=?, hospitality=?, notes=?, updated_by=?, updated_at=?
                    WHERE id=?
                    """,
                    (
                        data.get("sabbath_date"),
                        data.get("speaker") or "",
                        data.get("elder_host") or "",
                        data.get("song_leader") or "",
                        data.get("pianist") or "",
                        data.get("av_tech") or "",
                        data.get("deacons") or "",
                        data.get("childrens_story") or "",
                        data.get("hospitality") or "",
                        data.get("notes") or "",
                        user["name"],
                        now_iso(),
                        rid,
                    ),
                )
                conn.commit()
                return self.send_json(row_to_dict(conn.execute("SELECT * FROM duty_rosters WHERE id=?", (rid,)).fetchone()))

            # Pastoral Visit update (Pastors & Congregation Elders)
            m = re.match(r"^/api/pastoral/visits/(\d+)$", path)
            if m:
                if not self.require_roles(user, ("pastor", "elder"), "pastors or elders"):
                    return
                vid = int(m.group(1))
                conn.execute(
                    "UPDATE pastoral_visits SET visit_date=?, visit_type=?, visitors=?, summary=?, prayer_points=?, follow_up_date=?, follow_up_status=? WHERE id=?",
                    (
                        data.get("visit_date"),
                        data.get("visit_type") or "Home Visit",
                        data.get("visitors") or user["name"],
                        data.get("summary") or "",
                        data.get("prayer_points") or "",
                        data.get("follow_up_date") or "",
                        data.get("follow_up_status") or "Completed",
                        vid,
                    ),
                )
                conn.commit()
                return self.send_json(row_to_dict(conn.execute("SELECT * FROM pastoral_visits WHERE id=?", (vid,)).fetchone()))

            # Pastoral Note flag toggle / edit (Pastors & Congregation Elders)
            m = re.match(r"^/api/pastoral/notes/(\d+)$", path)
            if m:
                if not self.require_roles(user, ("pastor", "elder"), "pastors or elders"):
                    return
                nid = int(m.group(1))
                existing = conn.execute("SELECT * FROM pastoral_notes WHERE id=?", (nid,)).fetchone()
                if not existing:
                    return self.send_error_json(404, "Note not found")
                conn.execute(
                    "UPDATE pastoral_notes SET category=?, note=?, is_flagged=? WHERE id=?",
                    (
                        data.get("category", existing["category"]),
                        data.get("note", existing["note"]),
                        1 if data.get("is_flagged", existing["is_flagged"]) else 0,
                        nid,
                    ),
                )
                conn.commit()
                return self.send_json(row_to_dict(conn.execute("SELECT * FROM pastoral_notes WHERE id=?", (nid,)).fetchone()))

            # Personal Prayer update (Registered members+)
            m = re.match(r"^/api/personal/prayers/(\d+)$", path)
            if m:
                if not self.require_roles(user, ("member", "leader", "elder", "pastor"), "registered members"):
                    return
                pid = int(m.group(1))
                pconn, close_p = self.get_personal_conn(conn, cong, user)
                try:
                    existing = pconn.execute(
                        "SELECT * FROM personal_prayers WHERE id=? AND user_id=?", (pid, user["id"])
                    ).fetchone()
                    if not existing:
                        return self.send_error_json(404, "Prayer not found")
                    status = data.get("status", existing["status"])
                    answer_note = data.get("answer_note", existing["answer_note"])
                    title = data.get("title", existing["title"])
                    body = data.get("body", existing["body"])
                    category = data.get("category", existing["category"])
                    answered_at = existing["answered_at"]
                    if status == "answered" and not answered_at:
                        answered_at = now_iso()
                    elif status == "praying":
                        answered_at = None

                    pconn.execute(
                        "UPDATE personal_prayers SET title=?, body=?, category=?, status=?, answer_note=?, answered_at=? WHERE id=?",
                        (title, body, category, status, answer_note, answered_at, pid),
                    )
                    if existing["is_published"] and existing["public_prayer_id"]:
                        pub_status = "answered" if status == "answered" else "active"
                        pconn.execute(
                            "UPDATE public_prayers SET title=?, body=?, status=?, answer_note=?, answered_at=? WHERE id=?",
                            (title, body, pub_status, answer_note, answered_at, existing["public_prayer_id"]),
                        )
                    pconn.commit()
                    return self.send_json(row_to_dict(pconn.execute("SELECT * FROM personal_prayers WHERE id=?", (pid,)).fetchone()))
                finally:
                    if close_p:
                        pconn.close()

            # Personal Devotion entry save (Registered members+)
            m = re.match(r"^/api/personal/devotions/(\d+)$", path)
            if m:
                if not self.require_roles(user, ("member", "leader", "elder", "pastor"), "registered members"):
                    return
                did = int(m.group(1))
                completed = 1 if data.get("completed") else 0
                note = data.get("reflection_note") or ""
                ts = now_iso()
                pconn, close_p = self.get_personal_conn(conn, cong, user)
                try:
                    pconn.execute(
                        """
                        INSERT INTO devotion_entries (user_id, devotion_id, completed, reflection_note, updated_at)
                        VALUES (?, ?, ?, ?, ?)
                        ON CONFLICT(user_id, devotion_id) DO UPDATE SET
                            completed = excluded.completed,
                            reflection_note = excluded.reflection_note,
                            updated_at = excluded.updated_at
                        """,
                        (user["id"], did, completed, note, ts),
                    )
                    pconn.commit()
                    return self.send_json({"devotion_id": did, "completed": completed, "reflection_note": note, "updated_at": ts})
                finally:
                    if close_p:
                        pconn.close()

            # Personal Biblical Knowledge Inventory update
            m = re.match(r"^/api/personal/inventory/(\d+)$", path)
            if m:
                if not self.require_roles(user, ("member", "leader", "elder", "pastor"), "registered members"):
                    return
                iid = int(m.group(1))
                pconn, close_p = self.get_personal_conn(conn, cong, user)
                try:
                    existing = pconn.execute(
                        "SELECT * FROM bible_inventory WHERE id=? AND user_id=?", (iid, user["id"])
                    ).fetchone()
                    if not existing:
                        return self.send_error_json(404, "Inventory item not found")
                    curriculum_fields = ("track", "title", "subtitle", "key_verses", "content", "study_guide")
                    editing_curriculum = any(k in data for k in curriculum_fields)
                    if editing_curriculum:
                        if not self.require_roles(user, ("pastor", "elder"), "pastors or elders"):
                            return
                    ts = now_iso()
                    pconn.execute(
                        "UPDATE bible_inventory SET status=?, personal_notes=?, updated_at=? WHERE id=?",
                        (
                            data.get("status", existing["status"]),
                            data.get("personal_notes", existing["personal_notes"]),
                            ts,
                            iid,
                        ),
                    )
                    if editing_curriculum:
                        new_track = data.get("track", existing["track"])
                        if new_track not in ("fast", "identity", "bible_study"):
                            new_track = existing["track"]
                        mkey = existing["module_key"]
                        if mkey:
                            pconn.execute(
                                """
                                UPDATE bible_inventory
                                SET track=?, title=?, subtitle=?, key_verses=?, content=?, study_guide=?, updated_at=?
                                WHERE module_key=?
                                """,
                                (
                                    new_track,
                                    data.get("title", existing["title"]),
                                    data.get("subtitle", existing["subtitle"]),
                                    data.get("key_verses", existing["key_verses"]),
                                    data.get("content", existing["content"]),
                                    data.get("study_guide", existing["study_guide"]),
                                    ts,
                                    mkey,
                                ),
                            )
                        else:
                            pconn.execute(
                                """
                                UPDATE bible_inventory
                                SET track=?, title=?, subtitle=?, key_verses=?, content=?, study_guide=?, updated_at=?
                                WHERE id=?
                                """,
                                (
                                    new_track,
                                    data.get("title", existing["title"]),
                                    data.get("subtitle", existing["subtitle"]),
                                    data.get("key_verses", existing["key_verses"]),
                                    data.get("content", existing["content"]),
                                    data.get("study_guide", existing["study_guide"]),
                                    ts,
                                    iid,
                                ),
                            )
                    pconn.commit()
                    return self.send_json(row_to_dict(pconn.execute("SELECT * FROM bible_inventory WHERE id=?", (iid,)).fetchone()))
                finally:
                    if close_p:
                        pconn.close()

            # Personal Discipleship Study update (Registered members+)
            if path == "/api/personal/care-groups/join":
                if not self.require_roles(user, ("member", "leader", "elder", "pastor"), "registered members"):
                    return
                pconn, close_p = self.get_personal_conn(conn, cong, user)
                try:
                    pconn.execute(
                        "DELETE FROM care_group_members WHERE user_id = ? OR LOWER(member_name) = LOWER(?)",
                        (user["id"], user.get("name") or ""),
                    )
                    pconn.commit()
                    return self.send_json({"removed": True})
                finally:
                    if close_p:
                        pconn.close()

            if path == "/api/personal/sabbath-school/enroll":
                if not self.require_roles(user, ("member", "leader", "elder", "pastor"), "registered members"):
                    return
                quarter = (query.get("quarter", ["2026 Q4"])[0] or "2026 Q4").strip()
                pconn, close_p = self.get_personal_conn(conn, cong, user)
                try:
                    pconn.execute(
                        "DELETE FROM sabbath_school_enrollments WHERE quarter = ? AND (user_id = ? OR LOWER(member_name) = LOWER(?))",
                        (quarter, user["id"], user.get("name") or ""),
                    )
                    pconn.commit()
                    return self.send_json({"removed": True, "quarter": quarter})
                finally:
                    if close_p:
                        pconn.close()

            m = re.match(r"^/api/personal/discipleship/(\d+)$", path)
            if m:
                if not self.require_roles(user, ("member", "leader", "elder", "pastor"), "registered members"):
                    return
                did = int(m.group(1))
                pconn, close_p = self.get_personal_conn(conn, cong, user)
                try:
                    pconn.execute(
                        """
                        UPDATE discipleship_studies
                        SET friend_name=?, current_lesson=?, meeting_schedule=?, questions_notes=?, prayer_focus=?, status=?, updated_at=?
                        WHERE id=? AND user_id=?
                        """,
                        (
                            data.get("friend_name"),
                            data.get("current_lesson") or "",
                            data.get("meeting_schedule") or "",
                            data.get("questions_notes") or "",
                            data.get("prayer_focus") or "",
                            data.get("status") or "Active",
                            now_iso(),
                            did,
                            user["id"],
                        ),
                    )
                    pconn.commit()
                    return self.send_json(row_to_dict(pconn.execute("SELECT * FROM discipleship_studies WHERE id=?", (did,)).fetchone()))
                finally:
                    if close_p:
                        pconn.close()

            # Personal Place 2.0 PUT endpoints (Sermon Notes, Memory Progress, Profile Self-Update, Spiritual Gifts)
            m = re.match(r"^/api/personal/sermon-notes/(\d+)$", path)
            if m:
                if not self.require_roles(user, ("member", "leader", "elder", "pastor"), "registered members"):
                    return
                snid = int(m.group(1))
                pconn, close_p = self.get_personal_conn(conn, cong, user)
                try:
                    pconn.execute(
                        """
                        UPDATE sermon_notes
                        SET sermon_date=?, sermon_title=?, speaker=?, scripture=?, notes=?, takeaway=?, action_step=?, updated_at=?
                        WHERE id=? AND user_id=?
                        """,
                        (
                            (data.get("sermon_date") or datetime.now().strftime("%Y-%m-%d")).strip(),
                            (data.get("sermon_title") or "").strip(),
                            (data.get("speaker") or "").strip(),
                            (data.get("scripture") or "").strip(),
                            (data.get("notes") or "").strip(),
                            (data.get("takeaway") or "").strip(),
                            (data.get("action_step") or "").strip(),
                            now_iso(),
                            snid,
                            user["id"],
                        ),
                    )
                    pconn.commit()
                    return self.send_json(row_to_dict(pconn.execute("SELECT * FROM sermon_notes WHERE id=? AND user_id=?", (snid, user["id"])).fetchone()))
                finally:
                    if close_p:
                        pconn.close()

            m = re.match(r"^/api/personal/memory/(\d+)$", path)
            if m:
                if not self.require_roles(user, ("member", "leader", "elder", "pastor"), "registered members"):
                    return
                mid = int(m.group(1))
                pconn, close_p = self.get_personal_conn(conn, cong, user)
                try:
                    existing = pconn.execute("SELECT * FROM memory_progress WHERE id=? AND user_id=?", (mid, user["id"])).fetchone()
                    if not existing:
                        return self.send_error_json(404, "Memory verse not found.")
                    mastery = data.get("mastery") or existing["mastery"]
                    if mastery not in ("learning", "practicing", "memorized"):
                        mastery = existing["mastery"]
                    inc = 1 if data.get("reviewed") else 0
                    new_cnt = int(existing["review_count"] or 0) + inc
                    today = datetime.now().strftime("%Y-%m-%d")
                    pconn.execute(
                        "UPDATE memory_progress SET mastery=?, review_count=?, last_reviewed=? WHERE id=? AND user_id=?",
                        (mastery, new_cnt, today, mid, user["id"]),
                    )
                    pconn.commit()
                    return self.send_json(row_to_dict(pconn.execute("SELECT * FROM memory_progress WHERE id=?", (mid,)).fetchone()))
                finally:
                    if close_p:
                        pconn.close()

            if path == "/api/personal/profile":
                if not self.require_roles(user, ("member", "leader", "elder", "pastor"), "registered members"):
                    return
                pconn, close_p = self.get_personal_conn(conn, cong, user)
                try:
                    uname_full = (user.get("name") or "").strip()
                    uname_core = re.sub(r"^(Pastor|Elder|Dr\.?)\s+", "", uname_full, flags=re.IGNORECASE).strip()
                    uemail = (user.get("email") or "").strip()
                    existing = None
                    if uemail:
                        existing = pconn.execute("SELECT * FROM directory_people WHERE LOWER(email) = LOWER(?) LIMIT 1", (uemail,)).fetchone()
                    if not existing:
                        existing = pconn.execute(
                            "SELECT * FROM directory_people WHERE LOWER(full_name) = LOWER(?) OR LOWER(full_name) = LOWER(?) LIMIT 1",
                            (uname_full, uname_core),
                        ).fetchone()
                    new_email = (data.get("email") or uemail).strip()
                    new_phone = (data.get("phone") or "").strip()
                    new_address = (data.get("address") or "").strip()
                    new_household = (data.get("household") or "").strip()
                    new_birthday = (data.get("birthday") or "").strip()
                    new_baptism = (data.get("baptism_date") or "").strip()
                    new_ministries = (data.get("ministries") or "").strip()
                    ts = now_iso()
                    if existing:
                        pconn.execute(
                            """
                            UPDATE directory_people
                            SET email=?, phone=?, address=?, household=?, birthday=?, baptism_date=?, ministries=?, updated_at=?
                            WHERE id=?
                            """,
                            (new_email, new_phone, new_address, new_household, new_birthday, new_baptism, new_ministries, ts, existing["id"]),
                        )
                        pid = existing["id"]
                    else:
                        cur = pconn.execute(
                            """
                            INSERT INTO directory_people
                            (full_name, status, email, phone, address, household, birthday, baptism_date, ministries, seeker_stage, notes, created_at, updated_at)
                            VALUES (?, 'Member', ?, ?, ?, ?, ?, ?, ?, '', 'Self-updated from Personal Place', ?, ?)
                            """,
                            (uname_full, new_email, new_phone, new_address, new_household, new_birthday, new_baptism, new_ministries, ts, ts),
                        )
                        pid = cur.lastrowid
                    if new_email and new_email != uemail:
                        pconn.execute("UPDATE users SET email = ? WHERE id = ?", (new_email, user["id"]))
                    pconn.commit()
                    return self.send_json(row_to_dict(pconn.execute("SELECT * FROM directory_people WHERE id = ?", (pid,)).fetchone()))
                finally:
                    if close_p:
                        pconn.close()

            if path == "/api/personal/gifts":
                if not self.require_roles(user, ("member", "leader", "elder", "pastor"), "registered members"):
                    return
                pconn, close_p = self.get_personal_conn(conn, cong, user)
                try:
                    scores_json = data.get("scores_json")
                    if isinstance(scores_json, dict):
                        scores_json = json.dumps(scores_json)
                    else:
                        scores_json = str(scores_json or "{}")
                    top_gifts = (data.get("top_gifts") or "").strip()
                    serving_interests = (data.get("serving_interests") or "").strip()
                    notes = (data.get("notes") or "").strip()
                    ts = now_iso()
                    pconn.execute(
                        """
                        INSERT INTO spiritual_gifts (user_id, scores_json, top_gifts, serving_interests, notes, updated_at)
                        VALUES (?, ?, ?, ?, ?, ?)
                        ON CONFLICT(user_id) DO UPDATE SET
                            scores_json = excluded.scores_json,
                            top_gifts = excluded.top_gifts,
                            serving_interests = excluded.serving_interests,
                            notes = excluded.notes,
                            updated_at = excluded.updated_at
                        """,
                        (user["id"], scores_json, top_gifts, serving_interests, notes, ts),
                    )
                    pconn.commit()
                    return self.send_json(row_to_dict(pconn.execute("SELECT * FROM spiritual_gifts WHERE user_id = ?", (user["id"],)).fetchone()))
                finally:
                    if close_p:
                        pconn.close()

            return self.send_error_json(404, "API route not found")
        except Exception as e:
            return self.send_error_json(500, str(e))
        finally:
            conn.close()

    def do_DELETE(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        cong = self.get_congregation()
        conn = get_conn(cong)
        try:
            user = self.get_current_user(conn, cong)

            routes = [
                (r"^/api/announcements/(\d+)$", ("leader",), "leaders", "announcements"),
                (r"^/api/events/(\d+)$", ("leader",), "leaders", "events"),
                (r"^/api/rsvps/(\d+)$", ("leader",), "leaders", "event_rsvps"),
                (r"^/api/sermons/(\d+)$", ("leader",), "leaders", "sermons"),
                (r"^/api/public-prayers/(\d+)$", ("leader",), "leaders", "public_prayers"),
                (r"^/api/encouragements/(\d+)$", ("leader",), "leaders", "prayer_encouragements"),
                (r"^/api/ministries/(\d+)$", ("leader",), "leaders", "ministries"),
                (r"^/api/team/(\d+)$", ("leader",), "leaders", "team_members"),
                (r"^/api/photos/(\d+)$", ("pastor", "elder", "media_uploader"), "pastors, elders, or designated photo uploaders", "photos"),
                (r"^/api/directory/(\d+)$", "directory_clerk", "Secretary, Elders, or Pastors", "directory_people"),
                (r"^/api/attendance/(\d+)$", ("leader",), "leaders", "attendance_sessions"),
                (r"^/api/minutes/(\d+)$", ("leader",), "leaders", "leadership_minutes"),
                (r"^/api/decisions/(\d+)$", ("leader",), "leaders", "leadership_decisions"),
                (r"^/api/roster/(\d+)$", ("leader",), "leaders", "duty_rosters"),
                (r"^/api/connect-cards/(\d+)$", ("leader",), "leaders", "connect_cards"),
                (r"^/api/transfers/(\d+)$", "directory_clerk", "Secretary, Elders, or Pastors", "membership_transfers"),
                (r"^/api/finances/transactions/(\d+)$", ("leader",), "leaders", "finance_transactions"),
                (r"^/api/finances/budgets/(\d+)$", ("leader",), "leaders", "finance_budgets"),
                (r"^/api/clearances/(\d+)$", "directory_clerk", "Secretary, Elders, or Pastors", "volunteer_clearances"),
                (r"^/api/officers/(\d+)$", "directory_clerk", "Secretary, Elders, or Pastors", "church_officers"),
                (r"^/api/care-groups/(\d+)$", ("leader",), "leaders", "care_groups"),
                (r"^/api/care-group-logs/(\d+)$", ("leader",), "leaders", "care_group_logs"),
                (r"^/api/care-group-members/(\d+)$", ("leader",), "leaders", "care_group_members"),
                (r"^/api/sabbath-school/(\d+)$", ("leader",), "leaders", "sabbath_school_classes"),
                (r"^/api/sabbath-school/enrollments/(\d+)$", ("leader",), "leaders", "sabbath_school_enrollments"),
                (r"^/api/roadmap/(\d+)$", ("leader",), "leaders", "ministry_roadmap"),
                (r"^/api/room-bookings/(\d+)$", ("leader",), "leaders", "room_bookings"),
                (r"^/api/assets/(\d+)$", ("leader",), "leaders", "church_assets"),
                (r"^/api/leadership/personal-ministry/(\d+)$", ("leader",), "leaders", "discipleship_studies"),
                (r"^/api/pastoral/visits/(\d+)$", ("pastor", "elder"), "pastors or elders", "pastoral_visits"),
                (r"^/api/pastoral/notes/(\d+)$", ("pastor", "elder"), "pastors or elders", "pastoral_notes"),
            ]
            for pattern, allowed, label, table in routes:
                m = re.match(pattern, path)
                if m:
                    if allowed == "directory_clerk":
                        if not self.require_directory_clerk(user):
                            return
                    elif not self.require_roles(user, allowed, label):
                        return
                    rid = int(m.group(1))
                    if table == "public_prayers":
                        conn.execute("UPDATE personal_prayers SET is_published=0, public_prayer_id=NULL WHERE public_prayer_id=?", (rid,))
                    conn.execute(f"DELETE FROM {table} WHERE id = ?", (rid,))
                    conn.commit()
                    return self.send_json({"deleted": True, "id": rid})

            m = re.match(r"^/api/personal/prayers/(\d+)$", path)
            if m:
                if not self.require_roles(user, ("member", "leader", "elder", "pastor"), "registered members"):
                    return
                pid = int(m.group(1))
                pconn, close_p = self.get_personal_conn(conn, cong, user)
                try:
                    row = pconn.execute("SELECT public_prayer_id FROM personal_prayers WHERE id=? AND user_id=?", (pid, user["id"])).fetchone()
                    if row and row["public_prayer_id"]:
                        pconn.execute("DELETE FROM public_prayers WHERE id=?", (row["public_prayer_id"],))
                    pconn.execute("DELETE FROM personal_prayers WHERE id=? AND user_id=?", (pid, user["id"]))
                    pconn.commit()
                    return self.send_json({"deleted": True, "id": pid})
                finally:
                    if close_p:
                        pconn.close()

            m = re.match(r"^/api/personal/inventory/(\d+)$", path)
            if m:
                if not self.require_roles(user, ("pastor", "elder"), "pastors or elders"):
                    return
                iid = int(m.group(1))
                pconn, close_p = self.get_personal_conn(conn, cong, user)
                try:
                    existing = pconn.execute("SELECT module_key FROM bible_inventory WHERE id=? AND user_id=?", (iid, user["id"])).fetchone()
                    if existing and existing["module_key"]:
                        pconn.execute("DELETE FROM bible_inventory WHERE module_key=?", (existing["module_key"],))
                    else:
                        pconn.execute("DELETE FROM bible_inventory WHERE id=?", (iid,))
                    pconn.commit()
                    return self.send_json({"deleted": True, "id": iid})
                finally:
                    if close_p:
                        pconn.close()

            if path == "/api/personal/care-groups/join":
                if not self.require_roles(user, ("member", "leader", "elder", "pastor"), "registered members"):
                    return
                pconn, close_p = self.get_personal_conn(conn, cong, user)
                try:
                    pconn.execute(
                        "DELETE FROM care_group_members WHERE user_id = ? OR LOWER(member_name) = LOWER(?)",
                        (user["id"], user.get("name") or ""),
                    )
                    pconn.commit()
                    return self.send_json({"removed": True})
                finally:
                    if close_p:
                        pconn.close()

            if path == "/api/personal/sabbath-school/enroll":
                if not self.require_roles(user, ("member", "leader", "elder", "pastor"), "registered members"):
                    return
                quarter = (query.get("quarter", ["2026 Q4"])[0] or "2026 Q4").strip()
                pconn, close_p = self.get_personal_conn(conn, cong, user)
                try:
                    pconn.execute(
                        "DELETE FROM sabbath_school_enrollments WHERE quarter = ? AND (user_id = ? OR LOWER(member_name) = LOWER(?))",
                        (quarter, user["id"], user.get("name") or ""),
                    )
                    pconn.commit()
                    return self.send_json({"removed": True, "quarter": quarter})
                finally:
                    if close_p:
                        pconn.close()

            m = re.match(r"^/api/qa/(\d+)$", path)
            if m:
                qid = int(m.group(1))
                qrow = conn.execute("SELECT * FROM qa_questions WHERE id = ?", (qid,)).fetchone()
                if not qrow:
                    return self.send_error_json(404, "Question not found.")
                is_owner = user.get("role") != "public" and qrow["user_id"] == user["id"]
                if not is_owner and not self.has_any_role(user, ("leader", "elder", "pastor")):
                    return self.send_error_json(403, "Only the question author or church leadership can remove this question.")
                conn.execute("DELETE FROM qa_questions WHERE id = ?", (qid,))
                conn.commit()
                return self.send_json({"deleted": True, "id": qid})

            m = re.match(r"^/api/qa/answers/(\d+)$", path)
            if m:
                aid = int(m.group(1))
                arow = conn.execute("SELECT * FROM qa_answers WHERE id = ?", (aid,)).fetchone()
                if not arow:
                    return self.send_error_json(404, "Answer not found.")
                is_owner = user.get("role") != "public" and arow["user_id"] == user["id"]
                if not is_owner and not self.has_any_role(user, ("leader", "elder", "pastor")):
                    return self.send_error_json(403, "Only the answer author or church leadership can remove this answer.")
                qid = arow["question_id"]
                conn.execute("DELETE FROM qa_answers WHERE id = ?", (aid,))
                has_off = conn.execute(
                    "SELECT COUNT(*) FROM qa_answers WHERE question_id = ? AND (is_official = 1 OR author_role IN ('pastor', 'elder'))",
                    (qid,),
                ).fetchone()[0]
                conn.execute("UPDATE qa_questions SET status = ? WHERE id = ?", ("answered" if has_off > 0 else "open", qid))
                conn.commit()
                return self.send_json({"deleted": True, "id": aid})

            m = re.match(r"^/api/personal/discipleship/(\d+)$", path)
            if m:
                if not self.require_roles(user, ("member", "leader", "elder", "pastor"), "registered members"):
                    return
                did = int(m.group(1))
                pconn, close_p = self.get_personal_conn(conn, cong, user)
                try:
                    pconn.execute("DELETE FROM discipleship_studies WHERE id=? AND user_id=?", (did, user["id"]))
                    pconn.commit()
                    return self.send_json({"deleted": True, "id": did})
                finally:
                    if close_p:
                        pconn.close()

            m = re.match(r"^/api/personal/sermon-notes/(\d+)$", path)
            if m:
                if not self.require_roles(user, ("member", "leader", "elder", "pastor"), "registered members"):
                    return
                snid = int(m.group(1))
                pconn, close_p = self.get_personal_conn(conn, cong, user)
                try:
                    pconn.execute("DELETE FROM sermon_notes WHERE id=? AND user_id=?", (snid, user["id"]))
                    pconn.commit()
                    return self.send_json({"deleted": True, "id": snid})
                finally:
                    if close_p:
                        pconn.close()

            m = re.match(r"^/api/personal/memory/(\d+)$", path)
            if m:
                if not self.require_roles(user, ("member", "leader", "elder", "pastor"), "registered members"):
                    return
                mid = int(m.group(1))
                pconn, close_p = self.get_personal_conn(conn, cong, user)
                try:
                    pconn.execute("DELETE FROM memory_progress WHERE id=? AND user_id=?", (mid, user["id"]))
                    pconn.commit()
                    return self.send_json({"deleted": True, "id": mid})
                finally:
                    if close_p:
                        pconn.close()

            m = re.match(r"^/api/personal/gratitude/(\d+)$", path)
            if m:
                if not self.require_roles(user, ("member", "leader", "elder", "pastor"), "registered members"):
                    return
                gid = int(m.group(1))
                pconn, close_p = self.get_personal_conn(conn, cong, user)
                try:
                    pconn.execute("DELETE FROM gratitude_entries WHERE id=? AND user_id=?", (gid, user["id"]))
                    pconn.commit()
                    return self.send_json({"deleted": True, "id": gid})
                finally:
                    if close_p:
                        pconn.close()

            return self.send_error_json(404, "API route not found")
        except Exception as e:
            return self.send_error_json(500, str(e))
        finally:
            conn.close()


def run_server():
    init_all_dbs()
    port = int(os.environ.get("PORT", "8080"))
    host = os.environ.get("HOST", "0.0.0.0" if os.environ.get("PORT") else "127.0.0.1")
    server = ThreadingHTTPServer((host, port), ChurchAppHandler)
    print(f"Gateway Adventist Center (West, City, East, Lighthouse) running at http://{host}:{port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down server...")
        server.server_close()


if __name__ == "__main__":
    run_server()
