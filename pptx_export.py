import io
import os
import zipfile
from datetime import datetime
from xml.sax.saxutils import escape as xml_esc

# 16:9 Widescreen slide dimensions in EMUs (13.333" x 7.5")
SLIDE_W = 12192000
SLIDE_H = 6858000

CONG_THEMES = {
    "west": {"primary": "245747", "dark": "183B30", "gold": "C4843D", "soft": "E8F2EE", "bg": "FAF8F4"},
    "city": {"primary": "244A68", "dark": "173247", "gold": "C4843D", "soft": "E8F0F7", "bg": "FAF8F4"},
    "east": {"primary": "8B5428", "dark": "5E3719", "gold": "B98A44", "soft": "F9EFE6", "bg": "FAF8F4"},
    "lighthouse": {"primary": "583E6E", "dark": "3B284C", "gold": "D19A45", "soft": "F1ECF6", "bg": "FAF8F4"},
}


def _fmt_date(iso_str):
    if not iso_str:
        return ""
    s = str(iso_str)[:10]
    parts = s.split("-")
    if len(parts) != 3:
        return s
    try:
        dt = datetime(int(parts[0]), int(parts[1]), int(parts[2]))
        return dt.strftime("%b %d, %Y")
    except Exception:
        return s


def _rect_xml(sp_id, name, x, y, cx, cy, fill_hex, line_hex=None):
    ln = (
        f'<a:ln w="12700"><a:solidFill><a:srgbClr val="{line_hex}"/></a:solidFill></a:ln>'
        if line_hex
        else "<a:ln><a:noFill/></a:ln>"
    )
    return f"""
      <p:sp>
        <p:nvSpPr>
          <p:cNvPr id="{sp_id}" name="{xml_esc(name)}"/>
          <p:cNvSpPr/>
          <p:nvPr/>
        </p:nvSpPr>
        <p:spPr>
          <a:xfrm><a:off x="{x}" y="{y}"/><a:ext cx="{cx}" cy="{cy}"/></a:xfrm>
          <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
          <a:solidFill><a:srgbClr val="{fill_hex}"/></a:solidFill>
          {ln}
        </p:spPr>
        <p:txBody><a:bodyPr/><a:lstStyle/><a:p/></p:txBody>
      </p:sp>"""


def _round_rect_xml(sp_id, name, x, y, cx, cy, fill_hex, text, font_pt=14, color_hex="FFFFFF", bold=True, align="ctr"):
    b_attr = ' b="1"' if bold else ""
    sz = int(font_pt * 100)
    return f"""
      <p:sp>
        <p:nvSpPr>
          <p:cNvPr id="{sp_id}" name="{xml_esc(name)}"/>
          <p:cNvSpPr/>
          <p:nvPr/>
        </p:nvSpPr>
        <p:spPr>
          <a:xfrm><a:off x="{x}" y="{y}"/><a:ext cx="{cx}" cy="{cy}"/></a:xfrm>
          <a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 50000"/></a:avLst></a:prstGeom>
          <a:solidFill><a:srgbClr val="{fill_hex}"/></a:solidFill>
          <a:ln><a:noFill/></a:ln>
        </p:spPr>
        <p:txBody>
          <a:bodyPr wrap="square" anchor="ctr" lIns="100000" rIns="100000" tIns="40000" bIns="40000"/>
          <a:lstStyle/>
          <a:p>
            <a:pPr algn="{align}"/>
            <a:r>
              <a:rPr lang="en-US" sz="{sz}"{b_attr} dirty="0">
                <a:solidFill><a:srgbClr val="{color_hex}"/></a:solidFill>
                <a:latin typeface="Calibri"/>
              </a:rPr>
              <a:t>{xml_esc(text)}</a:t>
            </a:r>
          </a:p>
        </p:txBody>
      </p:sp>"""


def _pic_xml(sp_id, name, rel_id, x, y, cx, cy):
    return f"""
      <p:pic>
        <p:nvPicPr>
          <p:cNvPr id="{sp_id}" name="{xml_esc(name)}"/>
          <p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr>
          <p:nvPr/>
        </p:nvPicPr>
        <p:blipFill>
          <a:blip r:embed="{rel_id}"/>
          <a:stretch><a:fillRect/></a:stretch>
        </p:blipFill>
        <p:spPr>
          <a:xfrm><a:off x="{x}" y="{y}"/><a:ext cx="{cx}" cy="{cy}"/></a:xfrm>
          <a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 4000"/></a:avLst></a:prstGeom>
          <a:ln w="12700"><a:solidFill><a:srgbClr val="E6DFD3"/></a:solidFill></a:ln>
        </p:spPr>
      </p:pic>"""


def _textbox_xml(sp_id, name, x, y, cx, cy, paragraphs, anchor="t"):
    p_xml = []
    for p in paragraphs:
        lines = str(p.get("text") or "").split("\n")
        sz = int((p.get("size_pt") or 22) * 100)
        color = p.get("color") or "1E2420"
        b_attr = ' b="1"' if p.get("bold") else ""
        i_attr = ' i="1"' if p.get("italic") else ""
        font = p.get("font") or "Calibri"
        align = p.get("align") or "l"
        spc_after = int((p.get("space_after_pt") or 8) * 100)
        for line in lines:
            p_xml.append(
                f"""
                <a:p>
                  <a:pPr algn="{align}"><a:spcAft><a:spcPts val="{spc_after}"/></a:spcAft></a:pPr>
                  <a:r>
                    <a:rPr lang="en-US" sz="{sz}"{b_attr}{i_attr} dirty="0">
                      <a:solidFill><a:srgbClr val="{color}"/></a:solidFill>
                      <a:latin typeface="{xml_esc(font)}"/>
                    </a:rPr>
                    <a:t>{xml_esc(line)}</a:t>
                  </a:r>
                </a:p>"""
            )
    if not p_xml:
        p_xml.append("<a:p/>")
    return f"""
      <p:sp>
        <p:nvSpPr>
          <p:cNvPr id="{sp_id}" name="{xml_esc(name)}"/>
          <p:cNvSpPr txBox="1"/>
          <p:nvPr/>
        </p:nvSpPr>
        <p:spPr>
          <a:xfrm><a:off x="{x}" y="{y}"/><a:ext cx="{cx}" cy="{cy}"/></a:xfrm>
          <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
          <a:noFill/>
          <a:ln><a:noFill/></a:ln>
        </p:spPr>
        <p:txBody>
          <a:bodyPr wrap="square" anchor="{anchor}" lIns="60000" rIns="60000" tIns="40000" bIns="40000"/>
          <a:lstStyle/>
          {''.join(p_xml)}
        </p:txBody>
      </p:sp>"""


def _wrap_slide(bg_hex, shapes_xml, auto_advance_sec=0):
    if auto_advance_sec and auto_advance_sec > 0:
        ms = int(auto_advance_sec) * 1000
        transition_xml = f'<p:transition spd="med" advClick="1" advTm="{ms}"><p:fade/></p:transition>'
    else:
        transition_xml = '<p:transition spd="med" advClick="1"><p:fade/></p:transition>'

    return f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
       xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
       xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:bg>
      <p:bgPr>
        <a:solidFill><a:srgbClr val="{bg_hex}"/></a:solidFill>
        <a:effectLst/>
      </p:bgPr>
    </p:bg>
    <p:spTree>
      <p:nvGrpSpPr>
        <p:cNvPr id="1" name=""/>
        <p:cNvGrpSpPr/>
        <p:nvPr/>
      </p:nvGrpSpPr>
      <p:grpSpPr>
        <a:xfrm>
          <a:off x="0" y="0"/><a:ext cx="0" cy="0"/>
          <a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/>
        </a:xfrm>
      </p:grpSpPr>
      {''.join(shapes_xml)}
    </p:spTree>
  </p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
  {transition_xml}
</p:sld>"""


def build_announcements_pptx(
    cong_slug,
    cong_full_name,
    announcements,
    bulletin=None,
    events=None,
    visit_info=None,
    include_cover=True,
    include_events=True,
    include_closing=True,
    auto_advance_sec=8,
    uploads_dir=None,
    qr_png_bytes=None,
    qr_url_label="",
):
    theme = CONG_THEMES.get(cong_slug, CONG_THEMES["west"])
    slides = []  # list of dicts: {"xml": str, "media": [(rel_id, media_filename, raw_bytes)]}
    media_counter = [0]

    def add_media(ext, raw_bytes):
        media_counter[0] += 1
        clean_ext = ext.lower().lstrip(".")
        if clean_ext == "jpeg":
            clean_ext = "jpg"
        return f"image{media_counter[0]}.{clean_ext}", raw_bytes

    # Slide 1: Cover / Welcome Slide
    if include_cover:
        shapes = [
            _rect_xml(2, "Left Accent", 0, 0, 420000, SLIDE_H, theme["gold"]),
            _rect_xml(3, "Bottom Bar", 420000, SLIDE_H - 680000, SLIDE_W - 420000, 680000, theme["dark"]),
            _round_rect_xml(4, "Church Pill", 960000, 820000, 4600000, 460000, theme["gold"], "GATEWAY ADVENTIST CENTER", font_pt=14, color_hex="FFFFFF"),
            _textbox_xml(
                5,
                "Welcome Title",
                960000,
                1560000,
                10400000,
                1800000,
                [
                    {"text": f"Welcome to {cong_full_name}", "size_pt": 46, "color": "FFFFFF", "bold": True, "font": "Georgia", "space_after_pt": 14},
                    {"text": "Church Family Announcements & Upcoming Life", "size_pt": 24, "color": "E6EFEA", "font": "Calibri", "space_after_pt": 8},
                ],
            ),
        ]
        if bulletin:
            sabbath_lines = [
                {"text": f"THIS SABBATH  •  {_fmt_date(bulletin.get('sabbath_date'))}", "size_pt": 15, "color": "F4D39B", "bold": True, "space_after_pt": 8},
                {"text": f"“{bulletin.get('sermon_title') or 'Sabbath Worship'}”  —  {bulletin.get('speaker') or 'Pastor Chris Guo'}", "size_pt": 22, "color": "FFFFFF", "bold": True, "font": "Georgia", "space_after_pt": 6},
                {"text": f"Sabbath School {bulletin.get('sabbath_school_time', '09:30')}  •  Divine Worship {bulletin.get('worship_time', '11:00')}  •  Friday Sunset {bulletin.get('friday_sunset', '19:54')}", "size_pt": 16, "color": "D7E4DE", "space_after_pt": 4},
            ]
            shapes.append(_textbox_xml(6, "Sabbath Info", 960000, 3920000, 10400000, 1850000, sabbath_lines))
        shapes.append(
            _textbox_xml(
                7,
                "Footer",
                960000,
                SLIDE_H - 520000,
                10400000,
                400000,
                [{"text": f"{cong_full_name}  •  Happy Sabbath! We are so glad you are here.", "size_pt": 15, "color": "E6EFEA"}],
            )
        )
        slides.append({"xml": _wrap_slide(theme["primary"], shapes, auto_advance_sec), "media": []})

    # Slides 2..N: Announcement Slides (with optional embedded Poster / Flier Image!)
    for idx, ann in enumerate(announcements):
        body_text = (ann.get("body") or "").strip()
        title_text = (ann.get("title") or "Church Announcement").strip()
        cat_label = ((ann.get("category") or "General") + ("  •  PINNED" if ann.get("pinned") else "")).upper()

        poster_media = []
        poster_path = (ann.get("image_path") or "").strip()
        if poster_path and uploads_dir and poster_path.startswith("/uploads/"):
            fname = os.path.basename(poster_path)
            full_p = os.path.join(uploads_dir, fname)
            ext = os.path.splitext(fname)[1].lower()
            if os.path.isfile(full_p) and ext in (".jpg", ".jpeg", ".png", ".gif"):
                with open(full_p, "rb") as f:
                    mname, mbytes = add_media(ext, f.read())
                poster_media.append(("rId2", mname, mbytes))

        if poster_media:
            # Split layout: Left text column + Right framed poster image
            title_pt = 32 if len(title_text) < 38 else 26
            body_pt = 21 if len(body_text) < 200 else 18
            shapes = [
                _rect_xml(2, "Top Accent Bar", 0, 0, SLIDE_W, 160000, theme["primary"]),
                _rect_xml(3, "Left Margin Strip", 0, 160000, 220000, SLIDE_H - 160000, theme["soft"]),
                _round_rect_xml(4, "Category Badge", 720000, 520000, 3200000, 420000, theme["primary"], cat_label, font_pt=13, color_hex="FFFFFF"),
                _textbox_xml(
                    5,
                    "Header Brand",
                    7600000,
                    540000,
                    3900000,
                    400000,
                    [{"text": cong_full_name.upper(), "size_pt": 14, "color": theme["primary"], "bold": True, "align": "r"}],
                ),
                _textbox_xml(
                    6,
                    "Announcement Title",
                    720000,
                    1120000,
                    5900000,
                    1300000,
                    [{"text": title_text, "size_pt": title_pt, "color": "1E2420", "bold": True, "font": "Georgia", "space_after_pt": 6}],
                ),
                _rect_xml(7, "Gold Divider", 720000, 2450000, 1800000, 50000, theme["gold"]),
                _rect_xml(8, "Content Card", 720000, 2720000, 5900000, 3050000, "FFFFFF", line_hex="E6DFD3"),
                _textbox_xml(
                    9,
                    "Announcement Body",
                    940000,
                    2920000,
                    5460000,
                    2700000,
                    [{"text": body_text, "size_pt": body_pt, "color": "2F3631", "font": "Calibri", "space_after_pt": 10}],
                ),
                _pic_xml(10, "Announcement Poster", "rId2", 6950000, 1120000, 4550000, 4650000),
                _rect_xml(11, "Footer Line", 720000, 6080000, 10780000, 18000, "E6DFD3"),
                _textbox_xml(
                    12,
                    "Slide Footer",
                    720000,
                    6180000,
                    10780000,
                    420000,
                    [{"text": f"Gateway Adventist Center  •  {cong_full_name}  •  Announcement {idx + 1} of {len(announcements)}", "size_pt": 13, "color": "7F8781"}],
                ),
            ]
        else:
            body_pt = 24 if len(body_text) < 220 else (21 if len(body_text) < 380 else 18)
            title_pt = 38 if len(title_text) < 42 else 32
            shapes = [
                _rect_xml(2, "Top Accent Bar", 0, 0, SLIDE_W, 160000, theme["primary"]),
                _rect_xml(3, "Left Margin Strip", 0, 160000, 220000, SLIDE_H - 160000, theme["soft"]),
                _round_rect_xml(4, "Category Badge", 760000, 560000, 3300000, 440000, theme["primary"], cat_label, font_pt=13, color_hex="FFFFFF"),
                _textbox_xml(
                    5,
                    "Header Brand",
                    7600000,
                    580000,
                    3900000,
                    420000,
                    [{"text": cong_full_name.upper(), "size_pt": 14, "color": theme["primary"], "bold": True, "align": "r"}],
                ),
                _textbox_xml(
                    6,
                    "Announcement Title",
                    760000,
                    1220000,
                    10700000,
                    1250000,
                    [{"text": title_text, "size_pt": title_pt, "color": "1E2420", "bold": True, "font": "Georgia", "space_after_pt": 6}],
                ),
                _rect_xml(7, "Gold Divider", 760000, 2500000, 2100000, 55000, theme["gold"]),
                _rect_xml(8, "Content Card", 760000, 2820000, 10700000, 2900000, "FFFFFF", line_hex="E6DFD3"),
                _textbox_xml(
                    9,
                    "Announcement Body",
                    1040000,
                    3040000,
                    10140000,
                    2500000,
                    [{"text": body_text, "size_pt": body_pt, "color": "2F3631", "font": "Calibri", "space_after_pt": 12}],
                ),
                _rect_xml(10, "Footer Line", 760000, 6080000, 10700000, 18000, "E6DFD3"),
                _textbox_xml(
                    11,
                    "Slide Footer",
                    760000,
                    6180000,
                    10700000,
                    420000,
                    [{"text": f"Gateway Adventist Center  •  {cong_full_name}  •  Announcement {idx + 1} of {len(announcements)}", "size_pt": 13, "color": "7F8781"}],
                ),
            ]
        slides.append({"xml": _wrap_slide(theme["bg"], shapes, auto_advance_sec), "media": poster_media})

    # Optional Upcoming Events Slide
    if include_events and events:
        top_events = events[:5]
        ev_paragraphs = []
        for ev in top_events:
            d_str = _fmt_date(ev.get("event_date"))
            t_str = ev.get("start_time") or ""
            loc = ev.get("location") or ""
            ev_paragraphs.append(
                {
                    "text": f"{d_str}  ({t_str})   —   {ev.get('title')}",
                    "size_pt": 22,
                    "color": "1E2420",
                    "bold": True,
                    "font": "Georgia",
                    "space_after_pt": 2,
                }
            )
            ev_paragraphs.append(
                {
                    "text": f"     {loc}" + (f"  •  {ev.get('category')}" if ev.get("category") else ""),
                    "size_pt": 15,
                    "color": "5A635D",
                    "space_after_pt": 14,
                }
            )
        shapes = [
            _rect_xml(2, "Top Accent", 0, 0, SLIDE_W, 160000, theme["primary"]),
            _round_rect_xml(3, "Cal Badge", 760000, 520000, 3100000, 440000, theme["gold"], "CHURCH CALENDAR", font_pt=13, color_hex="FFFFFF"),
            _textbox_xml(
                4,
                "Cal Heading",
                760000,
                1120000,
                10700000,
                760000,
                [{"text": f"Upcoming at {cong_full_name}", "size_pt": 36, "color": "1E2420", "bold": True, "font": "Georgia"}],
            ),
            _rect_xml(5, "Card", 760000, 1980000, 10700000, 4120000, "FFFFFF", line_hex="E6DFD3"),
            _textbox_xml(6, "Events List", 1040000, 2180000, 10140000, 3800000, ev_paragraphs),
        ]
        slides.append({"xml": _wrap_slide(theme["bg"], shapes, auto_advance_sec), "media": []})

    # Optional Closing / Welcome, eGiving & Scan QR Slide
    if include_closing:
        addr = (visit_info or {}).get("address") or "Gateway Adventist Center"
        times = (visit_info or {}).get("service_times") or "Sabbath School 9:30 AM • Divine Worship 11:00 AM"
        egiving = (visit_info or {}).get("egiving_url") or "https://egiving.org.au"
        qr_media = []
        if qr_png_bytes:
            mname, mbytes = add_media("png", qr_png_bytes)
            qr_media.append(("rId2", mname, mbytes))

        if qr_media:
            shapes = [
                _rect_xml(2, "Top Gold", 0, 0, SLIDE_W, 140000, theme["gold"]),
                _textbox_xml(
                    3,
                    "Closing Title",
                    860000,
                    1180000,
                    6800000,
                    1600000,
                    [
                        {"text": "Happy Sabbath!", "size_pt": 46, "color": "FFFFFF", "bold": True, "font": "Georgia", "space_after_pt": 12},
                        {"text": f"Thank you for worshipping with {cong_full_name}", "size_pt": 22, "color": "E6EFEA"},
                    ],
                ),
                _rect_xml(4, "Divider", 860000, 2900000, 2200000, 45000, theme["gold"]),
                _textbox_xml(
                    5,
                    "Details",
                    860000,
                    3280000,
                    6800000,
                    2400000,
                    [
                        {"text": times, "size_pt": 19, "color": "FFFFFF", "bold": True, "space_after_pt": 10},
                        {"text": addr, "size_pt": 17, "color": "D7E4DE", "space_after_pt": 16},
                        {"text": f"Tithe & Offerings:  {egiving}", "size_pt": 17, "color": "F4D39B", "bold": True},
                    ],
                ),
                _rect_xml(6, "QR Card", 8120000, 1280000, 3260000, 4280000, "FFFFFF"),
                _pic_xml(7, "Congregation QR Code", "rId2", 8400000, 1520000, 2700000, 2700000),
                _textbox_xml(
                    8,
                    "QR Caption",
                    8240000,
                    4380000,
                    3020000,
                    1050000,
                    [
                        {"text": "SCAN TO CONNECT", "size_pt": 14, "color": theme["primary"], "bold": True, "align": "ctr", "space_after_pt": 4},
                        {"text": "Bulletin • Prayer • Connect Card", "size_pt": 12, "color": "545D57", "align": "ctr", "space_after_pt": 4},
                        {"text": qr_url_label or cong_full_name, "size_pt": 10, "color": "7F8781", "align": "ctr"},
                    ],
                ),
            ]
        else:
            shapes = [
                _rect_xml(2, "Top Gold", 0, 0, SLIDE_W, 140000, theme["gold"]),
                _textbox_xml(
                    3,
                    "Closing Title",
                    960000,
                    1250000,
                    10272000,
                    1600000,
                    [
                        {"text": "Happy Sabbath!", "size_pt": 48, "color": "FFFFFF", "bold": True, "font": "Georgia", "align": "ctr", "space_after_pt": 14},
                        {"text": f"Thank you for worshipping with {cong_full_name}", "size_pt": 24, "color": "E6EFEA", "align": "ctr"},
                    ],
                ),
                _rect_xml(4, "Center Divider", 4800000, 3050000, 2592000, 45000, theme["gold"]),
                _textbox_xml(
                    5,
                    "Details",
                    1200000,
                    3450000,
                    9800000,
                    2200000,
                    [
                        {"text": times, "size_pt": 20, "color": "FFFFFF", "bold": True, "align": "ctr", "space_after_pt": 10},
                        {"text": addr, "size_pt": 18, "color": "D7E4DE", "align": "ctr", "space_after_pt": 16},
                        {"text": f"Tithe & Offerings Online:  {egiving}", "size_pt": 18, "color": "F4D39B", "bold": True, "align": "ctr"},
                    ],
                ),
            ]
        slides.append({"xml": _wrap_slide(theme["dark"], shapes, auto_advance_sec), "media": qr_media})

    if not slides:
        slides.append(
            {
                "xml": _wrap_slide(
                    theme["bg"],
                    [_textbox_xml(2, "Empty", 960000, 2600000, 10272000, 1200000, [{"text": f"{cong_full_name} Announcements", "size_pt": 40, "bold": True, "font": "Georgia", "align": "ctr"}])],
                    auto_advance_sec,
                ),
                "media": [],
            }
        )

    return _package_pptx(slides, f"{cong_full_name} Announcements")


def _package_pptx(slides, title):
    n = len(slides)
    now = datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ")

    slide_overrides = "\n".join(
        f'  <Override PartName="/ppt/slides/slide{i}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>'
        for i in range(1, n + 1)
    )
    content_types = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Default Extension="jpg" ContentType="image/jpeg"/>
  <Default Extension="gif" ContentType="image/gif"/>
  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
  <Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>
  <Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>
  <Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>
{slide_overrides}
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
  <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>"""

    root_rels = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>"""

    sld_id_list = "\n".join(
        f'    <p:sldId id="{255 + i}" r:id="rId{i + 1}"/>' for i in range(1, n + 1)
    )
    presentation_xml = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
                xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
                xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:sldMasterIdLst>
    <p:sldMasterId id="2147483648" r:id="rId1"/>
  </p:sldMasterIdLst>
  <p:sldIdLst>
{sld_id_list}
  </p:sldIdLst>
  <p:sldSz cx="{SLIDE_W}" cy="{SLIDE_H}"/>
  <p:notesSz cx="{SLIDE_H}" cy="{SLIDE_W}"/>
</p:presentation>"""

    pres_rels_items = [
        '  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>'
    ]
    for i in range(1, n + 1):
        pres_rels_items.append(
            f'  <Relationship Id="rId{i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide{i}.xml"/>'
        )
    pres_rels = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n'
        + "\n".join(pres_rels_items)
        + "\n</Relationships>"
    )

    slide_master = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
             xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
             xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>
    </p:spTree>
  </p:cSld>
  <p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>
  <p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>
</p:sldMaster>"""

    slide_master_rels = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/>
</Relationships>"""

    slide_layout = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
             xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
             xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank" preserve="1">
  <p:cSld name="Blank">
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>
    </p:spTree>
  </p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sldLayout>"""

    slide_layout_rels = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>
</Relationships>"""

    theme_xml = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Gateway Sanctuary">
  <a:themeElements>
    <a:clrScheme name="Gateway">
      <a:dk1><a:srgbClr val="1E2420"/></a:dk1>
      <a:lt1><a:srgbClr val="FAF8F4"/></a:lt1>
      <a:dk2><a:srgbClr val="245747"/></a:dk2>
      <a:lt2><a:srgbClr val="F4EFE6"/></a:lt2>
      <a:accent1><a:srgbClr val="245747"/></a:accent1>
      <a:accent2><a:srgbClr val="C4843D"/></a:accent2>
      <a:accent3><a:srgbClr val="244A68"/></a:accent3>
      <a:accent4><a:srgbClr val="583E6E"/></a:accent4>
      <a:accent5><a:srgbClr val="8B5428"/></a:accent5>
      <a:accent6><a:srgbClr val="3D7A65"/></a:accent6>
      <a:hlink><a:srgbClr val="245747"/></a:hlink>
      <a:folHlink><a:srgbClr val="583E6E"/></a:folHlink>
    </a:clrScheme>
    <a:fontScheme name="Gateway">
      <a:majorFont><a:latin typeface="Georgia"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont>
      <a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont>
    </a:fontScheme>
    <a:fmtScheme name="Gateway">
      <a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst>
      <a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="25400"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst>
      <a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst>
      <a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst>
    </a:fmtScheme>
  </a:themeElements>
</a:theme>"""

    core_xml = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties"
                   xmlns:dc="http://purl.org/dc/elements/1.1/"
                   xmlns:dcterms="http://purl.org/dc/terms/"
                   xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:title>{xml_esc(title)}</dc:title>
  <dc:creator>Gateway Adventist Center</dc:creator>
  <dcterms:created xsi:type="dcterms:W3CDTF">{now}</dcterms:created>
  <dcterms:modified xsi:type="dcterms:W3CDTF">{now}</dcterms:modified>
</cp:coreProperties>"""

    app_xml = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">
  <Application>Gateway Adventist Center Church Hub</Application>
  <Slides>{n}</Slides>
</Properties>"""

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("[Content_Types].xml", content_types)
        zf.writestr("_rels/.rels", root_rels)
        zf.writestr("ppt/presentation.xml", presentation_xml)
        zf.writestr("ppt/_rels/presentation.xml.rels", pres_rels)
        zf.writestr("ppt/slideMasters/slideMaster1.xml", slide_master)
        zf.writestr("ppt/slideMasters/_rels/slideMaster1.xml.rels", slide_master_rels)
        zf.writestr("ppt/slideLayouts/slideLayout1.xml", slide_layout)
        zf.writestr("ppt/slideLayouts/_rels/slideLayout1.xml.rels", slide_layout_rels)
        zf.writestr("ppt/theme/theme1.xml", theme_xml)
        zf.writestr("docProps/core.xml", core_xml)
        zf.writestr("docProps/app.xml", app_xml)
        for i, sl in enumerate(slides, start=1):
            zf.writestr(f"ppt/slides/slide{i}.xml", sl["xml"])
            rels_lines = [
                '  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>'
            ]
            for rid, mname, mbytes in sl["media"]:
                zf.writestr(f"ppt/media/{mname}", mbytes)
                rels_lines.append(
                    f'  <Relationship Id="{rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/{mname}"/>'
                )
            slide_rels_xml = (
                '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
                '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n'
                + "\n".join(rels_lines)
                + "\n</Relationships>"
            )
            zf.writestr(f"ppt/slides/_rels/slide{i}.xml.rels", slide_rels_xml)
    return buf.getvalue()
