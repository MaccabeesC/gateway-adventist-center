import {
  api,
  closeModal,
  downloadCsv,
  esc,
  formatDate,
  openModal,
  state,
  todayISO,
  toast,
} from "./api.js";
import { getLang } from "./i18n.js";

let connectFilter = "All";
let rsvpEventFilter = "all";
let finTypeFilter = "All";
let finDeptFilter = "All";

function miniAvatarHtml(name, extraCls = "") {
  const clean = (name || "").replace(/^(Pastor|Elder|Dr\.)\s+/i, "").trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  const init = parts.length ? (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() : "?";
  return `<span class="mini-avatar ${extraCls}">${esc(init)}</span>`;
}

export function copyTextWithToast(text, msgEn, msgZh) {
  const zh = getLang() === "zh";
  const done = () => toast(zh ? msgZh : msgEn);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done).catch(() => {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      done();
    });
  } else {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
    done();
  }
}

export function copySabbathReminder(r) {
  const zh = getLang() === "zh";
  const cong = state.congregationMeta?.full_name || "Gateway Adventist Center";
  const lines = zh
    ? [
        `🌿 ${cong} — 安息日服事提醒 (${formatDate(r.sabbath_date)})`,
        `━━━━━━━━━━━━━━━━`,
        `🎙️ 讲员: ${r.speaker || "待定"}`,
        `🙌 司会 / 值班长老: ${r.elder_host || "待定"}`,
        `🎵 领诗: ${r.song_leader || "待定"}`,
        `🎹 司琴 / 敬拜: ${r.pianist || "待定"}`,
        `🎛️ 音控 / 直播: ${r.av_tech || "待定"}`,
        `🤝 执事 / 接待: ${r.deacons || "待定"}`,
        `👧 儿童故事: ${r.childrens_story || "待定"}`,
        `🍽️ 爱宴服事: ${r.hospitality || "待定"}`,
        r.notes ? `📌 特别备注: ${r.notes}` : "",
        `感谢各位同工的忠心服事！愿主赐福这个安息日 🙏`,
      ]
    : [
        `🌿 ${cong} — Sabbath Service Reminder (${formatDate(r.sabbath_date)})`,
        `━━━━━━━━━━━━━━━━`,
        `🎙️ Speaker: ${r.speaker || "TBC"}`,
        `🙌 Platform Elder / Host: ${r.elder_host || "TBC"}`,
        `🎵 Song Leader: ${r.song_leader || "TBC"}`,
        `🎹 Pianist / Music: ${r.pianist || "TBC"}`,
        `🎛️ AV / Sound Tech: ${r.av_tech || "TBC"}`,
        `🤝 Deacons / Ushers: ${r.deacons || "TBC"}`,
        `👧 Children's Story: ${r.childrens_story || "TBC"}`,
        `🍽️ Hospitality / Lunch: ${r.hospitality || "TBC"}`,
        r.notes ? `📌 Notes: ${r.notes}` : "",
        `Thank you for serving our church family this Sabbath! 🙏`,
      ];
  copyTextWithToast(
    lines.filter(Boolean).join("\n"),
    "Sabbath team reminder copied — ready for WeChat / WhatsApp / SMS!",
    "安息日服事提醒已复制，可直接粘贴到微信 / WhatsApp 群！"
  );
}

export function copyMinutesSummary(m, linkedDecs) {
  const zh = getLang() === "zh";
  const cong = state.congregationMeta?.full_name || "Gateway Adventist Center";
  const lines = [
    `📋 ${cong} — ${m.title} (${formatDate(m.meeting_date)})`,
    `${zh ? "会议类型" : "Type"}: ${m.meeting_type} | ${zh ? "记录" : "Secretary"}: ${m.secretary}`,
    m.attendees ? `${zh ? "出席" : "Present"}: ${m.attendees}` : "",
    m.summary ? `\n${zh ? "核心摘要" : "Summary"}: ${m.summary}` : "",
    `\n${zh ? "会议内容" : "Minutes"}:\n${m.body}`,
  ];
  if (linkedDecs.length > 0) {
    lines.push(`\n${zh ? "决议与行动事项" : "Decisions & Action Items"}:`);
    linkedDecs.forEach((d) => {
      const due = d.due_date ? ` | Due ${formatDate(d.due_date)}` : "";
      lines.push(`• #${d.motion_number} ${d.title} [${d.outcome} / ${d.status}] — ${d.owner || "Unassigned"}${due}`);
    });
  }
  copyTextWithToast(
    lines.filter(Boolean).join("\n"),
    "Minutes & action items copied to clipboard!",
    "会议记录与决议摘要已复制到剪贴板！"
  );
}

export function openQuarterlyAttendanceReport(sessions, analytics, people) {
  const cong = state.congregationMeta?.full_name || "Gateway Adventist Center";
  const members = people.filter((p) => p.status === "Member").length;
  const seekers = people.filter((p) => p.status === "Seeker").length;
  const visitors = people.filter((p) => p.status === "Visitor").length;
  const qRows = (analytics?.quarterly || [])
    .map(
      (q) => `
      <tr>
        <td><strong>${esc(q.quarter)}</strong></td>
        <td>${q.sessions}</td>
        <td>${q.avg_present}</td>
        <td>${q.avg_visitors}</td>
        <td><strong>${q.avg_total}</strong></td>
        <td>${q.total_visitors}</td>
        <td>${q.peak}</td>
      </tr>`
    )
    .join("");
  const typeRows = (analytics?.by_type || [])
    .map(
      (t) => `
      <tr>
        <td><strong>${esc(t.service_type)}</strong></td>
        <td>${t.sessions}</td>
        <td>${t.avg_present}</td>
        <td>${t.avg_visitors}</td>
        <td><strong>${t.avg_total}</strong></td>
        <td>${t.peak}</td>
      </tr>`
    )
    .join("");
  const recentRows = sessions
    .slice(0, 12)
    .map(
      (s) => `
      <tr>
        <td>${formatDate(s.service_date)}</td>
        <td>${esc(s.service_type)}</td>
        <td>${s.present_count}</td>
        <td>${s.visitor_count}</td>
        <td><strong>${s.present_count + s.visitor_count}</strong></td>
        <td>${esc(s.notes || "—")}</td>
      </tr>`
    )
    .join("");

  const win = window.open("", "_blank", "width=920,height=760");
  if (!win) {
    toast("Please allow pop-ups to print the quarterly report.", "error");
    return;
  }
  win.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Quarterly Clerk & Attendance Report — ${esc(cong)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #1f2421; padding: 28px; max-width: 860px; margin: 0 auto; }
    h1 { margin: 0 0 4px; font-family: Georgia, serif; color: #1d3852; }
    .sub { color: #5b665f; font-size: 13px; margin-bottom: 18px; }
    .kpi { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 20px; }
    .kpi div { border: 1px solid #d9d4c7; border-radius: 8px; padding: 10px 12px; background: #faf8f4; }
    .kpi strong { display: block; font-size: 20px; color: #1d3852; }
    h2 { font-family: Georgia, serif; font-size: 16px; margin: 20px 0 8px; border-bottom: 1px solid #d9d4c7; padding-bottom: 4px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 14px; }
    th, td { text-align: left; padding: 7px 9px; border-bottom: 1px solid #e6e2d8; }
    th { background: #f4f1ea; font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: #555; }
    .actions { margin-top: 20px; display: flex; gap: 10px; }
    @media print { .actions { display: none; } body { padding: 10px; } }
  </style>
</head>
<body>
  <h1>${esc(cong)} — Quarterly Attendance & Clerk Report</h1>
  <div class="sub">Generated ${formatDate(todayISO())} &bull; Prepared by ${esc(state.user?.name || "Church Clerk")}</div>
  <div class="kpi">
    <div><span>Baptized Members</span><strong>${members}</strong></div>
    <div><span>Active Seekers</span><strong>${seekers}</strong></div>
    <div><span>Registered Visitors</span><strong>${visitors}</strong></div>
    <div><span>Recorded Services</span><strong>${sessions.length}</strong></div>
  </div>
  <h2>Quarterly Attendance Summary</h2>
  <table>
    <thead><tr><th>Quarter</th><th>Services</th><th>Avg Roster</th><th>Avg Guests</th><th>Avg Total</th><th>Total Guests</th><th>Peak</th></tr></thead>
    <tbody>${qRows || '<tr><td colspan="7">No sessions recorded.</td></tr>'}</tbody>
  </table>
  <h2>Breakdown by Service Type</h2>
  <table>
    <thead><tr><th>Service Type</th><th>Sessions</th><th>Avg Roster</th><th>Avg Guests</th><th>Avg Total</th><th>Peak</th></tr></thead>
    <tbody>${typeRows || '<tr><td colspan="6">No sessions recorded.</td></tr>'}</tbody>
  </table>
  <h2>Recent Recorded Services</h2>
  <table>
    <thead><tr><th>Date</th><th>Service</th><th>Roster</th><th>Guests</th><th>Total</th><th>Notes</th></tr></thead>
    <tbody>${recentRows || '<tr><td colspan="6">No sessions recorded.</td></tr>'}</tbody>
  </table>
  <div class="actions">
    <button onclick="window.print()" style="padding:8px 16px;background:#1d3852;color:#fff;border:none;border-radius:6px;cursor:pointer;">🖨 Print / Save PDF</button>
    <button onclick="window.close()" style="padding:8px 14px;background:#eee;border:1px solid #ccc;border-radius:6px;cursor:pointer;">Close</button>
  </div>
</body>
</html>`);
  win.document.close();
}

export function renderTransfersSection(container, transfers, reload) {
  const zh = getLang() === "zh";
  const pendingCount = transfers.filter((x) => !["Voted & Completed", "Withdrawn"].includes(x.status)).length;
  container.innerHTML = `
    <div class="card">
      <div class="toolbar" style="margin-bottom:1rem;">
        <div>
          <h3 class="serif" style="font-size:1.22rem;">📜 ${zh ? "教会书记：会籍转入/转出与洗礼宣告" : "Church Clerk: Membership Transfers & Readings"}</h3>
          <span style="font-size:0.83rem;color:var(--text-muted);">
            ${zh ? `追踪第一次宣告、第二次宣告及表决结果（${pendingCount} 项待完成）` : `Track 1st & 2nd readings for transfers, baptisms, and professions of faith (${pendingCount} pending)`}
          </span>
        </div>
        <div style="display:flex;gap:0.5rem;flex-wrap:wrap;">
          <button class="btn btn-sm" id="tr-print">🖨 ${zh ? "打印记录" : "Print"}</button>
          <button class="btn btn-leadership btn-sm" id="tr-add-btn">+ ${zh ? "登记会籍变动" : "Log Transfer / Reading"}</button>
        </div>
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>${zh ? "会友姓名" : "Member Name"}</th>
              <th>${zh ? "类别" : "Type"}</th>
              <th>${zh ? "来源 / 去向教会" : "From / To Church"}</th>
              <th>${zh ? "一读 / 二读日期" : "1st & 2nd Reading"}</th>
              <th>${zh ? "状态" : "Status"}</th>
              <th>${zh ? "书记备注" : "Clerk Notes"}</th>
              <th style="text-align:right;">${zh ? "操作" : "Actions"}</th>
            </tr>
          </thead>
          <tbody>
            ${
              transfers.length === 0
                ? `<tr><td colspan="7" style="text-align:center;padding:2rem;color:var(--text-muted);">${zh ? "暂无会籍变动记录。" : "No membership transfers or readings logged yet."}</td></tr>`
                : transfers
                    .map((tr) => {
                      const statusCls =
                        tr.status === "Voted & Completed"
                          ? "badge-green"
                          : tr.status === "First Reading" || tr.status === "Second Reading"
                          ? "badge-amber"
                          : tr.status === "Withdrawn"
                          ? ""
                          : "badge-blue";
                      const nextStep =
                        tr.status === "Requested"
                          ? "First Reading"
                          : tr.status === "First Reading"
                          ? "Second Reading"
                          : tr.status === "Second Reading"
                          ? "Voted & Completed"
                          : null;
                      return `
                        <tr>
                          <td><strong>${esc(tr.member_name)}</strong></td>
                          <td><span class="badge badge-blue">${esc(tr.transfer_type)}</span></td>
                          <td>${esc(tr.other_church || "—")}</td>
                          <td style="font-size:0.82rem;white-space:nowrap;">
                            <div>1st: <strong>${tr.first_reading_date ? formatDate(tr.first_reading_date) : "—"}</strong></div>
                            <div>2nd: <strong>${tr.second_reading_date ? formatDate(tr.second_reading_date) : "—"}</strong></div>
                          </td>
                          <td><span class="badge ${statusCls}">${esc(tr.status)}</span></td>
                          <td style="font-size:0.82rem;color:var(--text-secondary);">${esc(tr.clerk_notes || "—")}</td>
                          <td style="text-align:right;white-space:nowrap;">
                            ${nextStep ? `<button class="btn btn-sm advance-tr" data-id="${tr.id}" data-next="${nextStep}" title="Advance to ${nextStep}">→ ${nextStep === "Voted & Completed" ? (zh ? "完成表决" : "Complete") : nextStep}</button>` : ""}
                            <button class="btn btn-sm edit-tr" data-id="${tr.id}">${zh ? "编辑" : "Edit"}</button>
                            <button class="btn btn-sm btn-danger del-tr" data-id="${tr.id}">&times;</button>
                          </td>
                        </tr>
                      `;
                    })
                    .join("")
            }
          </tbody>
        </table>
      </div>
    </div>
  `;

  container.querySelector("#tr-print").addEventListener("click", () => window.print());
  container.querySelector("#tr-add-btn").addEventListener("click", () => showTransferModal(null, reload));
  container.querySelectorAll(".edit-tr").forEach((b) => {
    b.addEventListener("click", () => {
      const tr = transfers.find((x) => x.id === Number(b.dataset.id));
      showTransferModal(tr, reload);
    });
  });
  container.querySelectorAll(".advance-tr").forEach((b) => {
    b.addEventListener("click", async () => {
      const tr = transfers.find((x) => x.id === Number(b.dataset.id));
      const next = b.dataset.next;
      await api(`/api/transfers/${tr.id}`, {
        method: "PUT",
        body: JSON.stringify({ ...tr, status: next }),
      });
      toast(`Updated to ${next}`);
      reload();
    });
  });
  container.querySelectorAll(".del-tr").forEach((b) => {
    b.addEventListener("click", async () => {
      if (!confirm(zh ? "确定删除此会籍变动记录？" : "Delete this membership transfer record?")) return;
      await api(`/api/transfers/${b.dataset.id}`, { method: "DELETE" });
      toast(zh ? "已删除" : "Transfer record removed");
      reload();
    });
  });
}

export function showTransferModal(existing, onDone) {
  const zh = getLang() === "zh";
  openModal(
    existing ? (zh ? "编辑会籍变动" : "Edit Membership Transfer / Reading") : (zh ? "登记会籍变动与宣告" : "Log Membership Transfer or Reading"),
    `
      <form id="tr-form">
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "会友姓名" : "Member Name"} *</label>
            <input class="form-control" name="member_name" required value="${esc(existing?.member_name || "")}" placeholder="e.g., Caleb & Grace Lim" />
          </div>
          <div class="form-group">
            <label>${zh ? "变动类别" : "Transfer / Action Type"}</label>
            <select class="form-control" name="transfer_type">
              ${["Transfer In", "Transfer Out", "Baptism", "Profession of Faith"]
                .map((t) => `<option value="${t}" ${existing?.transfer_type === t ? "selected" : ""}>${t}</option>`)
                .join("")}
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "原教会 / 目标教会" : "From / To Church"}</label>
            <input class="form-control" name="other_church" value="${esc(existing?.other_church || "")}" placeholder="e.g., Wahroonga Adventist Church" />
          </div>
          <div class="form-group">
            <label>${zh ? "当前阶段" : "Reading / Vote Status"}</label>
            <select class="form-control" name="status">
              ${["Requested", "First Reading", "Second Reading", "Voted & Completed", "Withdrawn"]
                .map((s) => `<option value="${s}" ${(existing?.status || "First Reading") === s ? "selected" : ""}>${s}</option>`)
                .join("")}
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "第一次宣告日期" : "First Reading Date"}</label>
            <input type="date" class="form-control" name="first_reading_date" value="${esc(existing?.first_reading_date || todayISO())}" />
          </div>
          <div class="form-group">
            <label>${zh ? "第二次宣告日期" : "Second Reading Date"}</label>
            <input type="date" class="form-control" name="second_reading_date" value="${esc(existing?.second_reading_date || "")}" />
          </div>
        </div>
        <div class="form-group">
          <label>${zh ? "书记备注 (ACMS / 推荐信等)" : "Clerk Notes (Letter / ACMS Ref)"}</label>
          <textarea class="form-control" name="clerk_notes" rows="2" placeholder="Letter requested, vote recorded...">${esc(existing?.clerk_notes || "")}</textarea>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">${zh ? "取消" : "Cancel"}</button>
          <button type="submit" class="btn btn-leadership">${existing ? (zh ? "保存修改" : "Save Changes") : (zh ? "保存记录" : "Save Record")}</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelector("#tr-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = Object.fromEntries(new FormData(e.target).entries());
        try {
          if (existing) {
            await api(`/api/transfers/${existing.id}`, { method: "PUT", body: JSON.stringify(payload) });
            toast(zh ? "会籍变动已更新" : "Transfer record updated");
          } else {
            await api("/api/transfers", { method: "POST", body: JSON.stringify(payload) });
            toast(zh ? "已登记会籍变动" : "Membership transfer logged");
          }
          closeModal();
          onDone();
        } catch (err) {
          toast(err.message, "error");
        }
      });
    }
  );
}

export function renderConnectHubTab(container, connectData, people, reload) {
  const zh = getLang() === "zh";
  const cards = connectData.connect_cards || [];
  const rsvps = connectData.rsvps || [];
  const eventsSummary = connectData.events_summary || [];

  const filteredCards = cards.filter((c) => connectFilter === "All" || c.status === connectFilter);
  const filteredRsvps = rsvps.filter((r) => rsvpEventFilter === "all" || String(r.event_id) === String(rsvpEventFilter));
  const totalGuestsRsvp = filteredRsvps.reduce((acc, r) => acc + Number(r.guests_count || 1), 0);
  const newCount = cards.filter((c) => c.status === "New").length;

  container.innerHTML = `
    <div class="grid-2" style="align-items:start;">
      <!-- Left: Digital Connect Cards Inbox -->
      <div class="card">
        <div class="card-header" style="margin-bottom:0.75rem;">
          <div>
            <h3 class="serif" style="font-size:1.22rem;">🤝 ${zh ? "迎宾联系卡收件箱" : "Visitor Connect Cards Inbox"}</h3>
            <span style="font-size:0.82rem;color:var(--text-muted);">
              ${zh ? `来自公共页面的新朋友与事工报名（${newCount} 份待欢迎）` : `Incoming newcomers & ministry interests from Public Place (${newCount} awaiting welcome)`}
            </span>
          </div>
        </div>

        <div class="pill-bar" style="margin-bottom:1rem;">
          ${["All", "New", "Welcomed", "Connected"]
            .map((st) => {
              const cnt = st === "All" ? cards.length : cards.filter((c) => c.status === st).length;
              return `<button class="pill-btn cc-filter-btn ${connectFilter === st ? "active" : ""}" data-st="${st}">${st} (${cnt})</button>`;
            })
            .join("")}
        </div>

        ${
          filteredCards.length === 0
            ? `<div class="empty-state">${zh ? "当前筛选条件下没有联系卡。" : "No connect cards in this status."}</div>`
            : `<div style="display:flex;flex-direction:column;gap:0.75rem;">
                ${filteredCards
                  .map((c) => {
                    const cls = c.status === "New" ? "status-new" : c.status === "Welcomed" ? "status-welcomed" : "status-connected";
                    const bCls = c.status === "New" ? "badge-amber" : c.status === "Welcomed" ? "badge-blue" : "badge-green";
                    return `
                      <article class="connect-card-item ${cls}">
                        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:0.5rem;">
                          <div>
                            <strong style="font-size:0.98rem;">${esc(c.full_name)}</strong>
                            ${c.want_bible_study ? `<span class="badge badge-purple" style="margin-left:0.35rem;">📖 ${zh ? "想查经" : "Bible Study"}</span>` : ""}
                            <div style="font-size:0.79rem;color:var(--text-muted);margin-top:2px;">
                              ${c.phone ? `📞 ${esc(c.phone)}` : ""} ${c.email ? `&bull; ✉️ ${esc(c.email)}` : ""} &bull; ${formatDate(c.created_at)}
                            </div>
                          </div>
                          <span class="badge ${bCls}">${esc(c.status)}</span>
                        </div>
                        ${c.interests ? `<div style="font-size:0.81rem;color:var(--accent-leadership);font-weight:600;">✨ ${esc(c.interests)}</div>` : ""}
                        ${c.message ? `<p style="font-size:0.85rem;color:var(--text-secondary);margin:0;">"${esc(c.message)}"</p>` : ""}
                        <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap;padding-top:0.45rem;border-top:1px solid var(--border);font-size:0.79rem;">
                          <span style="color:var(--text-muted);">
                            ${c.assigned_to ? `${zh ? "跟进负责人" : "Assigned"}: <strong>${esc(c.assigned_to)}</strong>` : (zh ? "尚未指派迎宾同工" : "Unassigned")}
                            ${c.follow_up_notes ? ` &mdash; ${esc(c.follow_up_notes)}` : ""}
                          </span>
                          <div style="display:flex;gap:0.35rem;">
                            ${c.status === "New" ? `<button class="btn btn-sm quick-cc-status" data-id="${c.id}" data-st="Welcomed">✓ ${zh ? "已欢迎" : "Mark Welcomed"}</button>` : ""}
                            ${c.status === "Welcomed" ? `<button class="btn btn-sm quick-cc-status" data-id="${c.id}" data-st="Connected">🌿 ${zh ? "已融入" : "Connected"}</button>` : ""}
                            <button class="btn btn-sm edit-cc-btn" data-id="${c.id}">${zh ? "跟进" : "Follow-up"}</button>
                            <button class="btn btn-sm btn-danger del-cc-btn" data-id="${c.id}">&times;</button>
                          </div>
                        </div>
                      </article>
                    `;
                  })
                  .join("")}
              </div>`
        }
      </div>

      <!-- Right: Event RSVPs & Headcount Planner -->
      <div class="card">
        <div class="card-header" style="margin-bottom:0.75rem;">
          <div>
            <h3 class="serif" style="font-size:1.22rem;">🎟️ ${zh ? "活动报名 (RSVP) 名单与人数" : "Event RSVPs & Headcount Planner"}</h3>
            <span style="font-size:0.82rem;color:var(--text-muted);">
              ${zh ? `实时统计爱宴与教会活动出席人数（当前共 ${totalGuestsRsvp} 人）` : `Plan catering & seating from Public Place RSVPs (${totalGuestsRsvp} guests shown)`}
            </span>
          </div>
          <button class="btn btn-sm" id="rsvp-export-csv">⬇ ${zh ? "导出 CSV" : "Export CSV"}</button>
        </div>

        <div class="form-group" style="margin-bottom:0.85rem;">
          <select class="form-control" id="rsvp-event-filter">
            <option value="all">${zh ? `所有活动 (${rsvps.length} 组报名)` : `All Events (${rsvps.length} RSVPs)`}</option>
            ${eventsSummary
              .map(
                (ev) =>
                  `<option value="${ev.id}" ${String(rsvpEventFilter) === String(ev.id) ? "selected" : ""}>${formatDate(ev.event_date)} — ${esc(ev.title)} (${ev.total_guests} ${zh ? "人" : "guests"})</option>`
              )
              .join("")}
          </select>
        </div>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>${zh ? "活动" : "Event"}</th>
                <th>${zh ? "报名人" : "Guest"}</th>
                <th>${zh ? "人数" : "Party"}</th>
                <th>${zh ? "备注" : "Note"}</th>
                <th style="text-align:right;"></th>
              </tr>
            </thead>
            <tbody>
              ${
                filteredRsvps.length === 0
                  ? `<tr><td colspan="5" style="text-align:center;padding:1.8rem;color:var(--text-muted);">${zh ? "暂无活动 RSVP 报名记录。" : "No RSVPs recorded for this selection yet."}</td></tr>`
                  : filteredRsvps
                      .map(
                        (r) => `
                        <tr>
                          <td style="font-size:0.82rem;">
                            <strong>${esc(r.event_title)}</strong>
                            <div style="color:var(--text-muted);">${formatDate(r.event_date)}</div>
                          </td>
                          <td>
                            <strong>${esc(r.name)}</strong>
                            ${r.email ? `<div style="font-size:0.77rem;color:var(--text-muted);">${esc(r.email)}</div>` : ""}
                          </td>
                          <td><span class="badge badge-green">${r.guests_count}</span></td>
                          <td style="font-size:0.81rem;color:var(--text-secondary);">${esc(r.note || "—")}</td>
                          <td style="text-align:right;">
                            <button class="btn btn-sm btn-danger del-rsvp-btn" data-id="${r.id}">&times;</button>
                          </td>
                        </tr>
                      `
                      )
                      .join("")
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  container.querySelectorAll(".cc-filter-btn").forEach((b) => {
    b.addEventListener("click", () => {
      connectFilter = b.dataset.st;
      renderConnectHubTab(container, connectData, people, reload);
    });
  });

  container.querySelector("#rsvp-event-filter").addEventListener("change", (e) => {
    rsvpEventFilter = e.target.value;
    renderConnectHubTab(container, connectData, people, reload);
  });

  container.querySelector("#rsvp-export-csv").addEventListener("click", () =>
    downloadCsv("/api/export/rsvps", `gateway_${state.congregation}_event_rsvps.csv`)
  );

  container.querySelectorAll(".quick-cc-status").forEach((b) => {
    b.addEventListener("click", async () => {
      const card = cards.find((x) => x.id === Number(b.dataset.id));
      await api(`/api/connect-cards/${card.id}`, {
        method: "PUT",
        body: JSON.stringify({
          status: b.dataset.st,
          assigned_to: card.assigned_to || state.user?.name || "",
          follow_up_notes: card.follow_up_notes || "",
        }),
      });
      toast(`Marked ${card.full_name} as ${b.dataset.st}`);
      reload();
    });
  });

  container.querySelectorAll(".edit-cc-btn").forEach((b) => {
    b.addEventListener("click", () => {
      const card = cards.find((x) => x.id === Number(b.dataset.id));
      showConnectFollowUpModal(card, people, reload);
    });
  });

  container.querySelectorAll(".del-cc-btn").forEach((b) => {
    b.addEventListener("click", async () => {
      if (!confirm(zh ? "确定移除这张迎宾卡记录？" : "Remove this connect card?")) return;
      await api(`/api/connect-cards/${b.dataset.id}`, { method: "DELETE" });
      toast(zh ? "已移除" : "Connect card removed");
      reload();
    });
  });

  container.querySelectorAll(".del-rsvp-btn").forEach((b) => {
    b.addEventListener("click", async () => {
      if (!confirm(zh ? "删除此活动报名？" : "Remove this RSVP?")) return;
      await api(`/api/rsvps/${b.dataset.id}`, { method: "DELETE" });
      toast(zh ? "报名已移除" : "RSVP removed");
      reload();
    });
  });
}

function showConnectFollowUpModal(card, people, onDone) {
  const zh = getLang() === "zh";
  const leaderOptions = people.map((p) => `<option value="${esc(p.full_name)}"></option>`).join("");
  openModal(
    `${zh ? "跟进迎宾卡" : "Connect Card Follow-Up"} — ${card.full_name}`,
    `
      <form id="cc-form">
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "跟进状态" : "Follow-Up Status"}</label>
            <select class="form-control" name="status">
              ${["New", "Welcomed", "Connected"].map((s) => `<option value="${s}" ${card.status === s ? "selected" : ""}>${s}</option>`).join("")}
            </select>
          </div>
          <div class="form-group">
            <label>${zh ? "指派迎宾 / 事工同工" : "Assign Welcome Leader"}</label>
            <input class="form-control" name="assigned_to" list="cc-leaders-list" value="${esc(card.assigned_to || state.user?.name || "")}" placeholder="Leader name..." />
            <datalist id="cc-leaders-list">${leaderOptions}</datalist>
          </div>
        </div>
        <div class="form-group">
          <label>${zh ? "跟进记录" : "Follow-Up Notes"}</label>
          <textarea class="form-control" name="follow_up_notes" rows="3" placeholder="Called, invited to lunch, connected with Pathfinder leader...">${esc(card.follow_up_notes || "")}</textarea>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">${zh ? "取消" : "Cancel"}</button>
          <button type="submit" class="btn btn-leadership">${zh ? "保存跟进" : "Save Follow-Up"}</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelector("#cc-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = Object.fromEntries(new FormData(e.target).entries());
        await api(`/api/connect-cards/${card.id}`, { method: "PUT", body: JSON.stringify(payload) });
        toast(zh ? "跟进状态已保存" : "Connect card follow-up updated");
        closeModal();
        onDone();
      });
    }
  );
}

function fmtMoney(n) {
  const num = Number(n || 0);
  return `$${num.toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function renderFinancesTab(container, finData, reload) {
  const zh = getLang() === "zh";
  const budgets = finData.budgets || [];
  const txs = finData.transactions || [];
  const sum = finData.summary || { total_offerings: 0, total_expenses: 0, net_balance: 0, total_annual_budget: 0 };
  const depts = Array.from(new Set([...budgets.map((b) => b.department), ...txs.map((t) => t.department)]));

  const filteredTxs = txs.filter((t) => {
    if (finTypeFilter !== "All" && t.tx_type !== finTypeFilter) return false;
    if (finDeptFilter !== "All" && t.department !== finDeptFilter) return false;
    return true;
  });

  container.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:1.15rem;">
      <!-- Treasurer Summary KPIs -->
      <div class="stats-strip" style="margin-bottom:0;">
        <div class="stat-card">
          <div class="stat-label">${zh ? "已记录本地奉献" : "Recorded Offerings"}</div>
          <div class="stat-value" style="color:var(--success);">${fmtMoney(sum.total_offerings)}</div>
          <div class="stat-sub">${zh ? "本地预算与专项奉献" : "Local budget & special offerings"}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">${zh ? "已记录事工支出" : "Recorded Expenses"}</div>
          <div class="stat-value" style="color:#9A4C2A;">${fmtMoney(sum.total_expenses)}</div>
          <div class="stat-sub">${zh ? "各部门累计开销" : "Across all ministry departments"}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">${zh ? "当前结余" : "Net Period Balance"}</div>
          <div class="stat-value" style="color:${sum.net_balance >= 0 ? "var(--accent-leadership)" : "var(--danger)"};">${fmtMoney(sum.net_balance)}</div>
          <div class="stat-sub">${zh ? "奉献减去支出" : "Offerings minus expenses"}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">${zh ? "年度总预算" : "Annual Dept Budgets"}</div>
          <div class="stat-value">${fmtMoney(sum.total_annual_budget)}</div>
          <div class="stat-sub">${budgets.length} ${zh ? "个事工部门" : "ministry departments"}</div>
        </div>
      </div>

      <!-- Department Budgets vs. Actual -->
      <div class="card">
        <div class="toolbar" style="margin-bottom:1rem;">
          <div>
            <h3 class="serif" style="font-size:1.22rem;">📊 ${zh ? "各事工部门年度预算与使用进度" : "Department Budgets vs. Actual Spending"}</h3>
            <span style="font-size:0.82rem;color:var(--text-muted);">${zh ? "供司库与执委会会议审查各部门经费使用情况" : "Board-ready snapshot of department allocations, spending, and remaining balance"}</span>
          </div>
          <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
            <button class="btn btn-sm" id="fin-print-report">🖨 ${zh ? "打印财务简报" : "Print Board Report"}</button>
            <button class="btn btn-sm" id="fin-export-csv">⬇ ${zh ? "导出 CSV" : "Export CSV"}</button>
            <button class="btn btn-sm" id="fin-add-budget">+ ${zh ? "设置部门预算" : "Set Dept Budget"}</button>
            <button class="btn btn-leadership btn-sm" id="fin-add-tx">+ ${zh ? "登记奉献 / 支出" : "Record Offering / Expense"}</button>
          </div>
        </div>

        <div class="budget-grid">
          ${budgets
            .map((b) => {
              const pct = Math.min(100, Math.max(0, Number(b.pct_used || 0)));
              const barCls = b.pct_used > 100 ? "over" : b.pct_used >= 80 ? "warn" : "";
              return `
                <div class="budget-card">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:0.4rem;">
                    <strong style="font-size:0.93rem;">${esc(b.department)}</strong>
                    <span class="badge ${b.pct_used > 100 ? "badge-red" : b.pct_used >= 80 ? "badge-amber" : "badge-blue"}">${b.pct_used}%</span>
                  </div>
                  <div class="budget-bar-track">
                    <div class="budget-bar-fill ${barCls}" style="width:${pct}%;"></div>
                  </div>
                  <div style="display:flex;justify-content:space-between;font-size:0.79rem;color:var(--text-secondary);">
                    <span>${zh ? "已支" : "Spent"}: <strong>${fmtMoney(b.spent)}</strong></span>
                    <span>${zh ? "预算" : "Budget"}: ${fmtMoney(b.annual_budget)}</span>
                  </div>
                  <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.77rem;color:var(--text-muted);margin-top:2px;">
                    <span>${zh ? "剩余" : "Remaining"}: <strong style="color:${b.remaining < 0 ? "var(--danger)" : "var(--success)"};">${fmtMoney(b.remaining)}</strong></span>
                    <button class="btn btn-ghost btn-sm edit-budget-btn" data-id="${b.id}" style="padding:0.15rem 0.45rem;">${zh ? "调整" : "Adjust"}</button>
                  </div>
                </div>
              `;
            })
            .join("")}
        </div>
      </div>

      <!-- Ledger Table -->
      <div class="card">
        <div class="toolbar" style="margin-bottom:0.9rem;">
          <div class="pill-bar">
            ${["All", "Offering", "Expense"]
              .map((tp) => `<button class="pill-btn fin-type-btn ${finTypeFilter === tp ? "active" : ""}" data-tp="${tp}">${tp}</button>`)
              .join("")}
          </div>
          <select class="form-control" id="fin-dept-filter" style="max-width:240px;">
            <option value="All">${zh ? "所有部门" : "All Departments"}</option>
            ${depts.map((d) => `<option value="${esc(d)}" ${finDeptFilter === d ? "selected" : ""}>${esc(d)}</option>`).join("")}
          </select>
        </div>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>${zh ? "日期" : "Date"}</th>
                <th>${zh ? "类型" : "Type"}</th>
                <th>${zh ? "部门" : "Department"}</th>
                <th>${zh ? "说明" : "Description"}</th>
                <th>${zh ? "凭单号" : "Ref"}</th>
                <th style="text-align:right;">${zh ? "金额 (AUD)" : "Amount (AUD)"}</th>
                <th style="text-align:right;">${zh ? "操作" : "Actions"}</th>
              </tr>
            </thead>
            <tbody>
              ${
                filteredTxs.length === 0
                  ? `<tr><td colspan="7" style="text-align:center;padding:2rem;color:var(--text-muted);">${zh ? "暂无符合条件的财务记录。" : "No matching financial records."}</td></tr>`
                  : filteredTxs
                      .map(
                        (tx) => `
                        <tr>
                          <td style="white-space:nowrap;">${formatDate(tx.tx_date)}</td>
                          <td><span class="badge ${tx.tx_type === "Offering" ? "badge-green" : "badge-amber"}">${esc(tx.tx_type)}</span></td>
                          <td>${esc(tx.department)}</td>
                          <td><strong>${esc(tx.description)}</strong></td>
                          <td style="font-size:0.8rem;color:var(--text-muted);">${esc(tx.reference || "—")}</td>
                          <td style="text-align:right;font-weight:700;color:${tx.tx_type === "Offering" ? "var(--success)" : "#9A4C2A"};white-space:nowrap;">
                            ${tx.tx_type === "Offering" ? "+" : "-"}${fmtMoney(tx.amount)}
                          </td>
                          <td style="text-align:right;white-space:nowrap;">
                            <button class="btn btn-sm edit-tx-btn" data-id="${tx.id}">${zh ? "编辑" : "Edit"}</button>
                            <button class="btn btn-sm btn-danger del-tx-btn" data-id="${tx.id}">&times;</button>
                          </td>
                        </tr>
                      `
                      )
                      .join("")
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  container.querySelectorAll(".fin-type-btn").forEach((b) => {
    b.addEventListener("click", () => {
      finTypeFilter = b.dataset.tp;
      renderFinancesTab(container, finData, reload);
    });
  });
  container.querySelector("#fin-dept-filter").addEventListener("change", (e) => {
    finDeptFilter = e.target.value;
    renderFinancesTab(container, finData, reload);
  });
  container.querySelector("#fin-export-csv").addEventListener("click", () =>
    downloadCsv("/api/export/finances", `gateway_${state.congregation}_finances.csv`)
  );
  container.querySelector("#fin-print-report").addEventListener("click", () => openBoardFinanceReport(finData));
  container.querySelector("#fin-add-tx").addEventListener("click", () => showTransactionModal(null, depts, reload));
  container.querySelector("#fin-add-budget").addEventListener("click", () => showBudgetModal(null, reload));
  container.querySelectorAll(".edit-budget-btn").forEach((b) => {
    b.addEventListener("click", () => {
      const bg = budgets.find((x) => x.id === Number(b.dataset.id));
      showBudgetModal(bg, reload);
    });
  });
  container.querySelectorAll(".edit-tx-btn").forEach((b) => {
    b.addEventListener("click", () => {
      const tx = txs.find((x) => x.id === Number(b.dataset.id));
      showTransactionModal(tx, depts, reload);
    });
  });
  container.querySelectorAll(".del-tx-btn").forEach((b) => {
    b.addEventListener("click", async () => {
      if (!confirm(zh ? "确定删除这条财务记录？" : "Delete this financial entry?")) return;
      await api(`/api/finances/transactions/${b.dataset.id}`, { method: "DELETE" });
      toast(zh ? "记录已删除" : "Financial entry deleted");
      reload();
    });
  });
}

function showTransactionModal(existing, depts, onDone) {
  const zh = getLang() === "zh";
  const allDepts = Array.from(new Set([...depts, "Local Church Budget", "Sabbath School", "Youth & Pathfinders", "Community Outreach", "Facilities & AV", "Hospitality & Potluck"]));
  openModal(
    existing ? (zh ? "编辑财务记录" : "Edit Financial Transaction") : (zh ? "登记奉献或事工支出" : "Record Offering or Expense"),
    `
      <form id="tx-form">
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "类型" : "Type"}</label>
            <select class="form-control" name="tx_type">
              <option value="Offering" ${existing?.tx_type === "Offering" ? "selected" : ""}>Offering (Income)</option>
              <option value="Expense" ${(existing?.tx_type || "Expense") === "Expense" ? "selected" : ""}>Expense (Spending)</option>
            </select>
          </div>
          <div class="form-group">
            <label>${zh ? "日期" : "Date"}</label>
            <input type="date" class="form-control" name="tx_date" required value="${esc(existing?.tx_date || todayISO())}" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "事工部门" : "Department"}</label>
            <select class="form-control" name="department">
              ${allDepts.map((d) => `<option value="${esc(d)}" ${existing?.department === d ? "selected" : ""}>${esc(d)}</option>`).join("")}
            </select>
          </div>
          <div class="form-group">
            <label>${zh ? "金额 (AUD)" : "Amount (AUD)"} *</label>
            <input type="number" step="0.01" min="0.01" class="form-control" name="amount" required value="${existing ? existing.amount : ""}" placeholder="e.g., 450.00" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "用途 / 说明" : "Description"} *</label>
            <input class="form-control" name="description" required value="${esc(existing?.description || "")}" placeholder="e.g., Sabbath local budget offering / Youth camp supplies" />
          </div>
          <div class="form-group">
            <label>${zh ? "凭单 / 收据号" : "Receipt / Reference"}</label>
            <input class="form-control" name="reference" value="${esc(existing?.reference || "")}" placeholder="e.g., EGIV-1212 or INV-9001" />
          </div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">${zh ? "取消" : "Cancel"}</button>
          <button type="submit" class="btn btn-leadership">${existing ? (zh ? "保存修改" : "Save Changes") : (zh ? "保存记录" : "Save Entry")}</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelector("#tx-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = Object.fromEntries(new FormData(e.target).entries());
        try {
          if (existing) {
            await api(`/api/finances/transactions/${existing.id}`, { method: "PUT", body: JSON.stringify(payload) });
            toast(zh ? "财务记录已更新" : "Transaction updated");
          } else {
            await api("/api/finances/transactions", { method: "POST", body: JSON.stringify(payload) });
            toast(zh ? "已登记财务记录" : "Transaction recorded");
          }
          closeModal();
          onDone();
        } catch (err) {
          toast(err.message, "error");
        }
      });
    }
  );
}

function showBudgetModal(existing, onDone) {
  const zh = getLang() === "zh";
  openModal(
    existing ? `${zh ? "调整部门预算" : "Adjust Budget"} — ${existing.department}` : (zh ? "设置部门年度预算" : "Set Department Annual Budget"),
    `
      <form id="budget-form">
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "事工部门名称" : "Department Name"} *</label>
            <input class="form-control" name="department" required value="${esc(existing?.department || "")}" placeholder="e.g., Children's Ministry" />
          </div>
          <div class="form-group">
            <label>${zh ? "财年" : "Fiscal Year"}</label>
            <input class="form-control" name="fiscal_year" value="${esc(existing?.fiscal_year || "2026")}" />
          </div>
        </div>
        <div class="form-group">
          <label>${zh ? "年度预算金额 (AUD)" : "Annual Budget (AUD)"} *</label>
          <input type="number" step="0.01" min="0" class="form-control" name="annual_budget" required value="${existing ? existing.annual_budget : ""}" placeholder="e.g., 5000.00" />
        </div>
        <div class="form-group">
          <label>${zh ? "预算说明" : "Budget Notes"}</label>
          <input class="form-control" name="notes" value="${esc(existing?.notes || "")}" placeholder="Scope of ministry allocation..." />
        </div>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">${zh ? "取消" : "Cancel"}</button>
          <button type="submit" class="btn btn-leadership">${zh ? "保存预算" : "Save Budget"}</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelector("#budget-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = Object.fromEntries(new FormData(e.target).entries());
        try {
          await api("/api/finances/budgets", { method: "POST", body: JSON.stringify(payload) });
          toast(zh ? "部门预算已保存" : "Department budget saved");
          closeModal();
          onDone();
        } catch (err) {
          toast(err.message, "error");
        }
      });
    }
  );
}

function openBoardFinanceReport(finData) {
  const cong = state.congregationMeta?.full_name || "Gateway Adventist Center";
  const sum = finData.summary || {};
  const bRows = (finData.budgets || [])
    .map(
      (b) => `
      <tr>
        <td><strong>${esc(b.department)}</strong></td>
        <td>${fmtMoney(b.annual_budget)}</td>
        <td>${fmtMoney(b.spent)}</td>
        <td>${fmtMoney(b.remaining)}</td>
        <td>${b.pct_used}%</td>
      </tr>`
    )
    .join("");
  const tRows = (finData.transactions || [])
    .slice(0, 20)
    .map(
      (t) => `
      <tr>
        <td>${formatDate(t.tx_date)}</td>
        <td>${esc(t.tx_type)}</td>
        <td>${esc(t.department)}</td>
        <td>${esc(t.description)}</td>
        <td>${esc(t.reference || "—")}</td>
        <td style="text-align:right;">${t.tx_type === "Offering" ? "+" : "-"}${fmtMoney(t.amount)}</td>
      </tr>`
    )
    .join("");

  const win = window.open("", "_blank", "width=920,height=760");
  if (!win) {
    toast("Please allow pop-ups to print the financial report.", "error");
    return;
  }
  win.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Board Financial Report — ${esc(cong)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #1f2421; padding: 28px; max-width: 860px; margin: 0 auto; }
    h1 { margin: 0 0 4px; font-family: Georgia, serif; color: #1d3852; }
    .sub { color: #5b665f; font-size: 13px; margin-bottom: 18px; }
    .kpi { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 20px; }
    .kpi div { border: 1px solid #d9d4c7; border-radius: 8px; padding: 10px 12px; background: #faf8f4; }
    .kpi strong { display: block; font-size: 18px; color: #1d3852; }
    h2 { font-family: Georgia, serif; font-size: 16px; margin: 20px 0 8px; border-bottom: 1px solid #d9d4c7; padding-bottom: 4px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 14px; }
    th, td { text-align: left; padding: 7px 9px; border-bottom: 1px solid #e6e2d8; }
    th { background: #f4f1ea; font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: #555; }
    .actions { margin-top: 20px; display: flex; gap: 10px; }
    @media print { .actions { display: none; } body { padding: 10px; } }
  </style>
</head>
<body>
  <h1>${esc(cong)} — Church Board Financial Report</h1>
  <div class="sub">Prepared ${formatDate(todayISO())} &bull; Reported by ${esc(state.user?.name || "Church Treasurer")}</div>
  <div class="kpi">
    <div><span>Total Offerings</span><strong>${fmtMoney(sum.total_offerings)}</strong></div>
    <div><span>Total Expenses</span><strong>${fmtMoney(sum.total_expenses)}</strong></div>
    <div><span>Net Balance</span><strong>${fmtMoney(sum.net_balance)}</strong></div>
    <div><span>Annual Budgets</span><strong>${fmtMoney(sum.total_annual_budget)}</strong></div>
  </div>
  <h2>Department Budget vs. Actual</h2>
  <table>
    <thead><tr><th>Department</th><th>Annual Budget</th><th>Spent</th><th>Remaining</th><th>% Used</th></tr></thead>
    <tbody>${bRows}</tbody>
  </table>
  <h2>Recent Offerings & Expenses</h2>
  <table>
    <thead><tr><th>Date</th><th>Type</th><th>Department</th><th>Description</th><th>Ref</th><th style="text-align:right;">Amount</th></tr></thead>
    <tbody>${tRows}</tbody>
  </table>
  <div class="actions">
    <button onclick="window.print()" style="padding:8px 16px;background:#1d3852;color:#fff;border:none;border-radius:6px;cursor:pointer;">🖨 Print / Save PDF</button>
    <button onclick="window.close()" style="padding:8px 14px;background:#eee;border:1px solid #ccc;border-radius:6px;cursor:pointer;">Close</button>
  </div>
</body>
</html>`);
  win.document.close();
}


// ============================================================
// SAFE CHURCH (AdSafe / WWCC / First Aid / Food Safety)
// ============================================================
let clearanceFilter = "All";

function daysUntilISO(isoDate) {
  if (!isoDate || isoDate.length < 10) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const parts = isoDate.split("-");
  const target = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(target.getTime())) return null;
  return Math.round((target - today) / 86400000);
}

export function evaluateClearance(c) {
  const issues = [];
  let severity = "ok"; // ok | warn | expired
  const check = (label, iso) => {
    const d = daysUntilISO(iso);
    if (d === null) return;
    if (d < 0) {
      severity = "expired";
      issues.push(`${label} expired`);
    } else if (d <= 60) {
      if (severity !== "expired") severity = "warn";
      issues.push(`${label} in ${d}d`);
    }
  };
  check("WWCC", c.wwcc_expiry);
  check("First Aid", c.first_aid_expiry);
  check("Food Safety", c.food_safety_expiry);

  if (c.adsafe_status === "Expired") {
    severity = "expired";
    issues.push("AdSafe expired");
  } else if (c.adsafe_status === "Pending" || c.adsafe_status === "Expiring Soon") {
    if (severity !== "expired") severity = "warn";
    issues.push(`AdSafe ${c.adsafe_status}`);
  }
  return { severity, issues };
}

export function countClearanceAlerts(clearances) {
  return (clearances || []).filter((c) => evaluateClearance(c).severity !== "ok").length;
}

function fmtExpiryBadge(iso) {
  if (!iso) return `<span style="color:var(--text-muted);">—</span>`;
  const d = daysUntilISO(iso);
  if (d !== null && d < 0) return `<span class="badge badge-red">⚠️ ${formatDate(iso)}</span>`;
  if (d !== null && d <= 60) return `<span class="badge badge-amber">⏳ ${formatDate(iso)} (${d}d)</span>`;
  return `<span>${formatDate(iso)}</span>`;
}

export function renderClearancesSection(container, clearances, people, reload) {
  const zh = getLang() === "zh";
  const evaluated = clearances.map((c) => ({ ...c, _eval: evaluateClearance(c) }));
  const alertsCount = evaluated.filter((c) => c._eval.severity !== "ok").length;
  const expiredCount = evaluated.filter((c) => c._eval.severity === "expired").length;
  const okCount = evaluated.filter((c) => c._eval.severity === "ok").length;

  const filtered = evaluated.filter((c) => {
    if (clearanceFilter === "Alerts") return c._eval.severity !== "ok";
    if (clearanceFilter === "Compliant") return c._eval.severity === "ok";
    return true;
  });

  container.innerHTML = `
    <div class="card">
      <div class="toolbar" style="margin-bottom:1rem;">
        <div>
          <h3 class="serif" style="font-size:1.22rem;">🛡️ ${zh ? "安全教会合规管理 (AdSafe / WWCC)" : "Safe Church Compliance (AdSafe / WWCC)"}</h3>
          <span style="font-size:0.83rem;color:var(--text-muted);">
            ${zh ? `追踪长老、儿少主日学、先锋会及爱宴同工的 WWCC、AdSafe 培训、急救与食品安全资质（${alertsCount} 项需关注）` : `Track WWCC, AdSafe Safe Places Training, First Aid & Food Safety renewals (${expiredCount} expired, ${alertsCount - expiredCount} expiring/pending)`}
          </span>
        </div>
        <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
          <button class="btn btn-sm" id="cl-print-audit">🖨 ${zh ? "打印合规审计报告" : "Print Audit Report"}</button>
          <button class="btn btn-sm" id="cl-export-csv">⬇ ${zh ? "导出 CSV" : "Export CSV"}</button>
          <button class="btn btn-leadership btn-sm" id="cl-add-btn">+ ${zh ? "登记同工资质" : "Add Volunteer Clearance"}</button>
        </div>
      </div>

      <div class="pill-bar" style="margin-bottom:1rem;">
        <button class="pill-btn cl-filter-btn ${clearanceFilter === "All" ? "active" : ""}" data-f="All">${zh ? "全部" : "All"} (${evaluated.length})</button>
        <button class="pill-btn cl-filter-btn ${clearanceFilter === "Alerts" ? "active" : ""}" data-f="Alerts">⚠️ ${zh ? "需续期 / 待完成" : "Action Needed / Expiring"} (${alertsCount})</button>
        <button class="pill-btn cl-filter-btn ${clearanceFilter === "Compliant" ? "active" : ""}" data-f="Compliant">✓ ${zh ? "已合规" : "Compliant"} (${okCount})</button>
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>${zh ? "同工与服事岗位" : "Volunteer & Ministry Role"}</th>
              <th>${zh ? "WWCC 编号与有效期" : "WWCC Number & Expiry"}</th>
              <th>${zh ? "AdSafe 安全培训" : "AdSafe Training"}</th>
              <th>${zh ? "急救 / 食品安全" : "First Aid & Food Safety"}</th>
              <th>${zh ? "合规状态" : "Status"}</th>
              <th style="text-align:right;">${zh ? "操作" : "Actions"}</th>
            </tr>
          </thead>
          <tbody>
            ${
              filtered.length === 0
                ? `<tr><td colspan="6" style="text-align:center;padding:2rem;color:var(--text-muted);">${zh ? "当前筛选条件下没有记录。" : "No volunteer clearances match this filter."}</td></tr>`
                : filtered
                    .map((c) => {
                      const ev = c._eval;
                      const stBadge =
                        ev.severity === "expired"
                          ? `<span class="badge badge-red">⚠️ ${zh ? "已过期" : "Expired"}</span>`
                          : ev.severity === "warn"
                          ? `<span class="badge badge-amber">⏳ ${zh ? "需跟进" : "Action Needed"}</span>`
                          : `<span class="badge badge-green">✓ ${zh ? "合规" : "Compliant"}</span>`;
                      return `
                        <tr>
                          <td>
                            <div class="person-cell">
                              ${miniAvatarHtml(c.person_name, ev.severity === "expired" ? "av-amber" : ev.severity === "warn" ? "av-blue" : "")}
                              <div>
                                <strong>${esc(c.person_name)}</strong>
                                ${c.ministry_role ? `<div style="font-size:0.79rem;color:var(--text-muted);">${esc(c.ministry_role)}</div>` : ""}
                                ${c.notes ? `<div style="font-size:0.76rem;color:var(--text-secondary);margin-top:2px;">${esc(c.notes)}</div>` : ""}
                              </div>
                            </div>
                          </td>
                          <td style="font-size:0.83rem;">
                            <div><strong>${esc(c.wwcc_number || "—")}</strong></div>
                            <div style="margin-top:3px;">${fmtExpiryBadge(c.wwcc_expiry)}</div>
                          </td>
                          <td style="font-size:0.83rem;">
                            <span class="badge ${c.adsafe_status === "Completed" ? "badge-green" : c.adsafe_status === "Expired" ? "badge-red" : "badge-amber"}">${esc(c.adsafe_status)}</span>
                            ${c.adsafe_date ? `<div style="font-size:0.76rem;color:var(--text-muted);margin-top:3px;">${formatDate(c.adsafe_date)}</div>` : ""}
                          </td>
                          <td style="font-size:0.8rem;">
                            <div>🩹 FA: ${fmtExpiryBadge(c.first_aid_expiry)}</div>
                            <div style="margin-top:3px;">🍽️ Food: ${fmtExpiryBadge(c.food_safety_expiry)}</div>
                          </td>
                          <td>
                            ${stBadge}
                            ${ev.issues.length ? `<div style="font-size:0.74rem;color:var(--text-muted);margin-top:3px;">${esc(ev.issues.join(" • "))}</div>` : ""}
                          </td>
                          <td style="text-align:right;white-space:nowrap;">
                            <button class="btn btn-sm edit-cl-btn" data-id="${c.id}">${zh ? "编辑" : "Edit"}</button>
                            <button class="btn btn-sm btn-danger del-cl-btn" data-id="${c.id}">&times;</button>
                          </td>
                        </tr>
                      `;
                    })
                    .join("")
            }
          </tbody>
        </table>
      </div>
    </div>
  `;

  container.querySelectorAll(".cl-filter-btn").forEach((b) => {
    b.addEventListener("click", () => {
      clearanceFilter = b.dataset.f;
      renderClearancesSection(container, clearances, people, reload);
    });
  });
  container.querySelector("#cl-export-csv").addEventListener("click", () =>
    downloadCsv("/api/export/clearances", `gateway_${state.congregation}_safe_church_clearances.csv`)
  );
  container.querySelector("#cl-print-audit").addEventListener("click", () => openSafeChurchAuditReport(evaluated));
  container.querySelector("#cl-add-btn").addEventListener("click", () => showClearanceModal(null, people, reload));
  container.querySelectorAll(".edit-cl-btn").forEach((b) => {
    b.addEventListener("click", () => {
      const c = clearances.find((x) => x.id === Number(b.dataset.id));
      showClearanceModal(c, people, reload);
    });
  });
  container.querySelectorAll(".del-cl-btn").forEach((b) => {
    b.addEventListener("click", async () => {
      if (!confirm(zh ? "确定删除此安全教会合规记录？" : "Remove this Safe Church clearance record?")) return;
      await api(`/api/clearances/${b.dataset.id}`, { method: "DELETE" });
      toast(zh ? "记录已删除" : "Clearance record removed");
      reload();
    });
  });
}

function showClearanceModal(existing, people, onDone) {
  const zh = getLang() === "zh";
  const dirNames = Array.from(new Set(["Pastor Chris Guo", ...(people || []).map((p) => p.full_name)]));
  openModal(
    existing ? `${zh ? "编辑安全教会资质" : "Edit Safe Church Clearance"} — ${existing.person_name}` : (zh ? "登记同工 AdSafe / WWCC 资质" : "Add Volunteer Clearance (AdSafe / WWCC)"),
    `
      <datalist id="cl-dir-names">${dirNames.map((n) => `<option value="${esc(n)}"></option>`).join("")}</datalist>
      <form id="cl-form">
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "同工姓名" : "Volunteer Name"} *</label>
            <input class="form-control" name="person_name" list="cl-dir-names" required value="${esc(existing?.person_name || "")}" placeholder="Pick from directory or type..." />
          </div>
          <div class="form-group">
            <label>${zh ? "事工岗位" : "Ministry Role"}</label>
            <input class="form-control" name="ministry_role" value="${esc(existing?.ministry_role || "")}" placeholder="e.g., Children's Sabbath School, Pathfinders, Elder" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "WWCC / Blue Card 编号" : "WWCC / Blue Card Number"}</label>
            <input class="form-control" name="wwcc_number" value="${esc(existing?.wwcc_number || "")}" placeholder="e.g., WWC2094418V" />
          </div>
          <div class="form-group">
            <label>${zh ? "WWCC 有效期" : "WWCC Expiry Date"}</label>
            <input type="date" class="form-control" name="wwcc_expiry" value="${esc(existing?.wwcc_expiry || "")}" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "AdSafe 安全场所培训状态" : "AdSafe Safe Places Training"}</label>
            <select class="form-control" name="adsafe_status">
              ${["Completed", "Expiring Soon", "Pending", "Expired"]
                .map((s) => `<option value="${s}" ${(existing?.adsafe_status || "Completed") === s ? "selected" : ""}>${s}</option>`)
                .join("")}
            </select>
          </div>
          <div class="form-group">
            <label>${zh ? "AdSafe 完成日期" : "AdSafe Completed Date"}</label>
            <input type="date" class="form-control" name="adsafe_date" value="${esc(existing?.adsafe_date || "")}" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "急救证书有效期（可选）" : "First Aid Expiry (optional)"}</label>
            <input type="date" class="form-control" name="first_aid_expiry" value="${esc(existing?.first_aid_expiry || "")}" />
          </div>
          <div class="form-group">
            <label>${zh ? "食品安全证书有效期（可选）" : "Food Safety Expiry (optional)"}</label>
            <input type="date" class="form-control" name="food_safety_expiry" value="${esc(existing?.food_safety_expiry || "")}" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "核验人" : "Verified By"}</label>
            <input class="form-control" name="verified_by" value="${esc(existing?.verified_by || state.user?.name || "")}" />
          </div>
          <div class="form-group">
            <label>${zh ? "备注" : "Compliance Notes"}</label>
            <input class="form-control" name="notes" value="${esc(existing?.notes || "")}" placeholder="Portal verification ref, renewal reminder..." />
          </div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">${zh ? "取消" : "Cancel"}</button>
          <button type="submit" class="btn btn-leadership">${existing ? (zh ? "保存修改" : "Save Changes") : (zh ? "保存资质" : "Save Clearance")}</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelector("#cl-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = Object.fromEntries(new FormData(e.target).entries());
        try {
          if (existing) {
            await api(`/api/clearances/${existing.id}`, { method: "PUT", body: JSON.stringify(payload) });
            toast(zh ? "安全教会资质已更新" : "Volunteer clearance updated");
          } else {
            await api("/api/clearances", { method: "POST", body: JSON.stringify(payload) });
            toast(zh ? "已登记同工安全资质" : "Volunteer clearance added");
          }
          closeModal();
          onDone();
        } catch (err) {
          toast(err.message, "error");
        }
      });
    }
  );
}

function openSafeChurchAuditReport(evaluated) {
  const cong = state.congregationMeta?.full_name || "Gateway Adventist Center";
  const okCount = evaluated.filter((c) => c._eval.severity === "ok").length;
  const warnCount = evaluated.filter((c) => c._eval.severity === "warn").length;
  const expCount = evaluated.filter((c) => c._eval.severity === "expired").length;
  const rowsHtml = evaluated
    .map(
      (c) => `
      <tr>
        <td><strong>${esc(c.person_name)}</strong><br/><span style="color:#666;font-size:11px;">${esc(c.ministry_role)}</span></td>
        <td>${esc(c.wwcc_number || "—")}<br/><span style="font-size:11px;">Exp: ${c.wwcc_expiry ? formatDate(c.wwcc_expiry) : "—"}</span></td>
        <td>${esc(c.adsafe_status)} ${c.adsafe_date ? `(${formatDate(c.adsafe_date)})` : ""}</td>
        <td>FA: ${c.first_aid_expiry ? formatDate(c.first_aid_expiry) : "—"}<br/>Food: ${c.food_safety_expiry ? formatDate(c.food_safety_expiry) : "—"}</td>
        <td><strong>${c._eval.severity === "expired" ? "EXPIRED" : c._eval.severity === "warn" ? "ACTION NEEDED" : "COMPLIANT"}</strong>${c._eval.issues.length ? `<br/><span style="font-size:11px;color:#8c2d2d;">${esc(c._eval.issues.join(", "))}</span>` : ""}</td>
      </tr>`
    )
    .join("");

  const win = window.open("", "_blank", "width=920,height=760");
  if (!win) {
    toast("Please allow pop-ups to print the audit report.", "error");
    return;
  }
  win.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Safe Church (AdSafe / WWCC) Audit Report — ${esc(cong)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #1f2421; padding: 28px; max-width: 860px; margin: 0 auto; }
    h1 { margin: 0 0 4px; font-family: Georgia, serif; color: #1d3852; }
    .sub { color: #5b665f; font-size: 13px; margin-bottom: 18px; }
    .kpi { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 20px; }
    .kpi div { border: 1px solid #d9d4c7; border-radius: 8px; padding: 10px 12px; background: #faf8f4; }
    .kpi strong { display: block; font-size: 20px; color: #1d3852; }
    table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
    th, td { text-align: left; padding: 7px 9px; border-bottom: 1px solid #e6e2d8; vertical-align: top; }
    th { background: #f4f1ea; font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: #555; }
    .actions { margin-top: 20px; display: flex; gap: 10px; }
    @media print { .actions { display: none; } body { padding: 10px; } }
  </style>
</head>
<body>
  <h1>${esc(cong)} — Safe Church (AdSafe / WWCC) Audit Register</h1>
  <div class="sub">Generated ${formatDate(todayISO())} &bull; Prepared by ${esc(state.user?.name || "AdSafe Coordinator")}</div>
  <div class="kpi">
    <div><span>Total Tracked</span><strong>${evaluated.length}</strong></div>
    <div><span>Compliant</span><strong style="color:#2b6f4e;">${okCount}</strong></div>
    <div><span>Expiring / Pending</span><strong style="color:#b06818;">${warnCount}</strong></div>
    <div><span>Expired</span><strong style="color:#a62626;">${expCount}</strong></div>
  </div>
  <table>
    <thead><tr><th>Volunteer & Role</th><th>WWCC</th><th>AdSafe Training</th><th>First Aid / Food</th><th>Compliance Status</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="actions">
    <button onclick="window.print()" style="padding:8px 16px;background:#1d3852;color:#fff;border:none;border-radius:6px;cursor:pointer;">🖨 Print / Save PDF</button>
    <button onclick="window.close()" style="padding:8px 14px;background:#eee;border:1px solid #ccc;border-radius:6px;cursor:pointer;">Close</button>
  </div>
</body>
</html>`);
  win.document.close();
}

// ============================================================
// AUTO-GENERATED BOARD AGENDA BUILDER & "START MINUTES" FLOW
// ============================================================
export function showBoardAgendaModal(ctx, onStartMinutes) {
  const zh = getLang() === "zh";
  const cong = state.congregationMeta?.full_name || "Gateway Adventist Center";
  const openActions = (ctx.decisions || []).filter((d) => d.status !== "Completed");
  const pendingTransfers = (ctx.transfers || []).filter((x) => !["Voted & Completed", "Withdrawn"].includes(x.status));
  const newConnects = (ctx.connectData?.connect_cards || []).filter((c) => c.status === "New");
  const clearanceAlerts = (ctx.clearances || []).filter((c) => evaluateClearance(c).severity !== "ok");
  const latestAtt = (ctx.attData?.sessions || [])[0];
  const qLatest = (ctx.attData?.analytics?.quarterly || [])[0];
  const finSum = ctx.finData?.summary || { total_offerings: 0, total_expenses: 0, net_balance: 0 };

  const defaultTitle = `${cong} — ${new Date().toLocaleDateString("en-AU", { month: "long", year: "numeric" })} Church Board Meeting`;

  const buildAgendaText = (title, mDate, mType, extraItems) => {
    const lines = [
      `📋 ${title}`,
      `Date: ${formatDate(mDate)} | Type: ${mType} | Chair: Pastor Chris Guo`,
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
      `1. Opening Devotion & Season of Prayer`,
      `2. Review & Acceptance of Previous Minutes`,
      ``,
      `3. Follow-Up on Open Board Action Items (${openActions.length}):`,
    ];
    if (openActions.length === 0) {
      lines.push(`   • All previous motions completed!`);
    } else {
      openActions.forEach((d) => {
        const over = d.due_date && d.due_date < todayISO() ? " [OVERDUE]" : "";
        const due = d.due_date ? ` (Due ${formatDate(d.due_date)}${over})` : "";
        lines.push(`   • #${d.motion_number} ${d.title} — Owner: ${d.owner || "Unassigned"}${due}`);
      });
    }
    lines.push(``);
    lines.push(`4. Church Clerk Report: Membership Readings (${pendingTransfers.length} pending) & Attendance`);
    if (pendingTransfers.length === 0) {
      lines.push(`   • No pending membership transfers or baptism readings.`);
    } else {
      pendingTransfers.forEach((tr) => {
        lines.push(`   • [${tr.status}] ${tr.member_name} — ${tr.transfer_type} (${tr.other_church || cong})`);
      });
    }
    if (latestAtt) {
      lines.push(`   • Latest Service (${formatDate(latestAtt.service_date)}): ${latestAtt.present_count + latestAtt.visitor_count} total (${latestAtt.visitor_count} guests)${qLatest ? ` | ${qLatest.quarter} Avg: ${qLatest.avg_total}/wk` : ""}`);
    }
    lines.push(``);
    lines.push(`5. Treasurer's Financial Snapshot`);
    lines.push(`   • Recorded Offerings: ${fmtMoney(finSum.total_offerings)} | Expenses: ${fmtMoney(finSum.total_expenses)} | Net Balance: ${fmtMoney(finSum.net_balance)}`);
    lines.push(``);
    lines.push(`6. Evangelism & Visitor Welcome (${newConnects.length} New Connect Cards)`);
    if (newConnects.length === 0) {
      lines.push(`   • All recent Digital Connect Cards have been welcomed.`);
    } else {
      newConnects.forEach((c) => {
        lines.push(`   • ${c.full_name} — Interests: ${c.interests || "General Visit"}${c.want_bible_study ? " [Bible Study Requested]" : ""}`);
      });
    }
    lines.push(``);
    lines.push(`7. Safe Church Compliance (AdSafe / WWCC — ${clearanceAlerts.length} Alerts)`);
    if (clearanceAlerts.length === 0) {
      lines.push(`   • All tracked volunteers are 100% compliant.`);
    } else {
      clearanceAlerts.forEach((c) => {
        const ev = evaluateClearance(c);
        lines.push(`   • ${c.person_name} (${c.ministry_role}): ${ev.issues.join(", ")}`);
      });
    }
    const customLines = (extraItems || "").split("\n").map((s) => s.trim()).filter(Boolean);
    if (customLines.length > 0) {
      lines.push(``);
      lines.push(`8. New Business & Ministry Proposals`);
      customLines.forEach((item) => lines.push(`   • ${item.replace(/^[•\-*]\s*/, "")}`));
    }
    lines.push(``);
    lines.push(`${customLines.length > 0 ? "9" : "8"}. Closing Prayer & Next Board Meeting Date`);
    return lines.join("\n");
  };

  openModal(
    zh ? `自动生成执委会会议议程 — ${cong}` : `Auto-Generated Board Agenda Builder — ${cong}`,
    `
      <div style="display:flex;flex-direction:column;gap:0.85rem;">
        <div style="background:var(--accent-leadership-soft);padding:0.75rem 0.95rem;border-radius:10px;font-size:0.83rem;color:#1D3852;">
          ✨ ${zh ? "已自动汇总待办决议、待宣告会籍、财务简报、新迎宾卡与安全教会提醒：" : "Auto-pulled live congregation data for your board packet:"}
          <strong>${openActions.length}</strong> ${zh ? "项待办决议" : "open actions"} &bull;
          <strong>${pendingTransfers.length}</strong> ${zh ? "项会籍宣告" : "clerk readings"} &bull;
          <strong>${newConnects.length}</strong> ${zh ? "份新迎宾卡" : "new connect cards"} &bull;
          <strong>${clearanceAlerts.length}</strong> ${zh ? "项安全合规提醒" : "Safe Church alerts"}
        </div>

        <div class="form-row">
          <div class="form-group" style="margin-bottom:0;">
            <label>${zh ? "会议标题" : "Meeting Title"}</label>
            <input class="form-control" id="ag-title" value="${esc(defaultTitle)}" />
          </div>
          <div class="form-group" style="margin-bottom:0;">
            <label>${zh ? "会议日期" : "Meeting Date"}</label>
            <input type="date" class="form-control" id="ag-date" value="${todayISO()}" />
          </div>
        </div>

        <div class="form-row">
          <div class="form-group" style="margin-bottom:0;">
            <label>${zh ? "会议类型" : "Meeting Type"}</label>
            <select class="form-control" id="ag-type">
              <option>Church Board</option>
              <option>Business Meeting</option>
              <option>Elders Council</option>
              <option>Ministry Leaders</option>
            </select>
          </div>
          <div class="form-group" style="margin-bottom:0;">
            <label>${zh ? "新增自定义议题（每行一条）" : "Add Custom New Business (one per line)"}</label>
            <textarea class="form-control" id="ag-extra" rows="2" placeholder="e.g., Plan Q1 2027 Evangelistic Series&#10;Approve Sanctuary Sound Upgrade Quote"></textarea>
          </div>
        </div>

        <div class="form-group" style="margin-bottom:0;">
          <label>${zh ? "议程预览（可直接编辑）" : "Agenda Packet Preview (editable)"}</label>
          <textarea class="form-control" id="ag-preview" rows="11" style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:0.8rem;line-height:1.45;"></textarea>
        </div>

        <div class="modal-footer" style="justify-content:space-between;flex-wrap:wrap;gap:0.5rem;">
          <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
            <button type="button" class="btn btn-sm" id="ag-copy-btn">📋 ${zh ? "复制议程发送" : "Copy Agenda Packet"}</button>
            <button type="button" class="btn btn-sm" id="ag-print-btn">🖨 ${zh ? "打印议程" : "Print Packet"}</button>
          </div>
          <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
            <button type="button" class="btn" id="cancel-m">${zh ? "关闭" : "Close"}</button>
            <button type="button" class="btn btn-leadership" id="ag-start-min-btn">📝 ${zh ? "转为会议记录草稿" : "Start Minutes from Agenda"}</button>
          </div>
        </div>
      </div>
    `,
    (box) => {
      const titleEl = box.querySelector("#ag-title");
      const dateEl = box.querySelector("#ag-date");
      const typeEl = box.querySelector("#ag-type");
      const extraEl = box.querySelector("#ag-extra");
      const previewEl = box.querySelector("#ag-preview");

      const refreshPreview = () => {
        previewEl.value = buildAgendaText(titleEl.value, dateEl.value, typeEl.value, extraEl.value);
      };
      refreshPreview();
      [titleEl, dateEl, typeEl, extraEl].forEach((el) => el.addEventListener("input", refreshPreview));

      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelector("#ag-copy-btn").addEventListener("click", () => {
        copyTextWithToast(
          previewEl.value,
          "Board agenda packet copied — ready to share with leaders!",
          "执委会议程已复制，可直接发送给各位同工！"
        );
      });
      box.querySelector("#ag-print-btn").addEventListener("click", () => {
        const win = window.open("", "_blank", "width=860,height=740");
        if (!win) {
          toast("Please allow pop-ups to print the agenda packet.", "error");
          return;
        }
        win.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${esc(titleEl.value)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #1f2421; padding: 30px; max-width: 800px; margin: 0 auto; }
    h1 { font-family: Georgia, serif; color: #1d3852; margin: 0 0 6px; font-size: 22px; }
    pre { white-space: pre-wrap; font-family: inherit; font-size: 13.5px; line-height: 1.65; background: #faf8f4; padding: 18px 20px; border: 1px solid #dcd6c8; border-radius: 10px; }
    .actions { margin-top: 18px; display: flex; gap: 10px; }
    @media print { .actions { display: none; } body { padding: 10px; } }
  </style>
</head>
<body>
  <h1>${esc(titleEl.value)}</h1>
  <pre>${esc(previewEl.value)}</pre>
  <div class="actions">
    <button onclick="window.print()" style="padding:8px 16px;background:#1d3852;color:#fff;border:none;border-radius:6px;cursor:pointer;">🖨 Print / Save PDF</button>
    <button onclick="window.close()" style="padding:8px 14px;background:#eee;border:1px solid #ccc;border-radius:6px;cursor:pointer;">Close</button>
  </div>
</body>
</html>`);
        win.document.close();
      });
      box.querySelector("#ag-start-min-btn").addEventListener("click", () => {
        const draft = {
          title: titleEl.value.trim() || defaultTitle,
          meeting_date: dateEl.value || todayISO(),
          meeting_type: typeEl.value || "Church Board",
          summary: `Board review covering ${openActions.length} open actions, ${pendingTransfers.length} clerk readings, financial snapshot, and ${newConnects.length} connect cards.`,
          body: previewEl.value,
        };
        closeModal();
        if (onStartMinutes) onStartMinutes(draft);
      });
    }
  );
}


// ============================================================
// GATEWAY 8 OFFICIAL LEADERSHIP POSITIONS & QUICK-FOCUS STRIP
// ============================================================
export const GATEWAY_POSITIONS = [
  { key: "pastor", label: "Pastor", labelZh: "牧师", icon: "✝️", order: 1 },
  { key: "elder", label: "Elder", labelZh: "长老", icon: "🕊️", order: 2 },
  { key: "secretary", label: "Secretary", labelZh: "书记", icon: "📝", order: 3 },
  { key: "treasurer", label: "Treasurer", labelZh: "司库", icon: "💰", order: 4 },
  { key: "sabbath_school", label: "Sabbath School Coordinator", labelZh: "安息日学协调人", icon: "📖", order: 5 },
  { key: "evangelism", label: "Evangelism Coordinator", labelZh: "布道协调人", icon: "🌱", order: 6 },
  { key: "worship", label: "Worship Coordinator", labelZh: "敬拜协调人", icon: "🎵", order: 7 },
  { key: "caregroup", label: "Care Group Leader", labelZh: "关怀小组组长", icon: "🏡", order: 8 },
];

export function getPositionFocusConfig(position, zh) {
  const pos = (position || "").toLowerCase();
  if (pos.includes("treasur")) {
    return {
      icon: "💰",
      roleName: zh ? "司库 (Treasurer)" : "Treasurer",
      tip: zh ? "快速查看部门预算、奉献支出与执委会财务简报。" : "Quick access to department budgets, offerings & expenses, and board financial reports.",
      actions: [
        { label: zh ? "财务与预算" : "Finances & Budgets", tab: "finances" },
        { label: zh ? "执委会会议议程" : "Board Agenda", action: "agenda" },
        { label: zh ? "待办决议" : "Open Actions", tab: "minutes", sub: "actions" },
      ],
    };
  }
  if (pos.includes("secretar")) {
    return {
      icon: "📝",
      roleName: zh ? "书记 (Secretary)" : "Secretary",
      tip: zh ? "会友名录、会籍转入转出宣告、每周出席、安全教会与会议纪要一站式管理。" : "Manage Church Directory, 1st/2nd readings, weekly attendance, Safe Church compliance, and board minutes.",
      actions: [
        { label: zh ? "会籍宣告" : "Transfers & Readings", tab: "directory", sub: "transfers" },
        { label: zh ? "安全教会 AdSafe" : "Safe Church / WWCC", tab: "directory", sub: "safechurch" },
        { label: zh ? "每周出席登记" : "Weekly Attendance", tab: "attendance" },
        { label: zh ? "执委会会议议程" : "Board Agenda", action: "agenda" },
      ],
    };
  }
  if (pos.includes("sabbath")) {
    return {
      icon: "📖",
      roleName: zh ? "安息日学协调人 (Sabbath School Coordinator)" : "Sabbath School Coordinator",
      tip: zh ? "追踪安息日学出席人数、儿少主日学同工 AdSafe/WWCC 合规资质与关怀小组。" : "Track Sabbath School attendance, teacher AdSafe/WWCC clearances, and small-group Bible study.",
      actions: [
        { label: zh ? "安息日学班级与教师" : "Sabbath School Classes", tab: "roster", sub: "sabbath_school" },
        { label: zh ? "每周出席登记" : "Sabbath School Attendance", tab: "attendance" },
        { label: zh ? "关怀小组" : "Care Groups", tab: "caregroups" },
      ],
    };
  }
  if (pos.includes("evangel")) {
    return {
      icon: "🌱",
      roleName: zh ? "布道协调人 (Evangelism Coordinator)" : "Evangelism Coordinator",
      tip: zh ? "跟进新朋友迎宾卡、慕道友查经与外展活动报名人数。" : "Follow up new Digital Connect Cards, seekers, outreach RSVPs, and Care Group invitations.",
      actions: [
        { label: zh ? "个人布道查经名单" : "Personal Ministry List", tab: "personal_ministry" },
        { label: zh ? "迎宾卡与活动报名" : "Connect Cards & RSVPs", tab: "connect" },
        { label: zh ? "年度布道规划 Q1–Q4" : "Annual Roadmap (Q1–Q4)", tab: "minutes", sub: "roadmap" },
      ],
    };
  }
  if (pos.includes("worship")) {
    return {
      icon: "🎵",
      roleName: zh ? "敬拜协调人 (Worship Coordinator)" : "Worship Coordinator",
      tip: zh ? "安排每周讲员、领诗、司琴与音控排班，并一键同步到公共页面安息日周报。" : "Schedule weekly speakers, music & AV teams, send reminders, and sync straight to the Public Sabbath Bulletin.",
      actions: [
        { label: zh ? "安息日服事排班" : "Sabbath Duty Roster", tab: "roster", sub: "roster" },
        { label: zh ? "场地预约与音控" : "Rooms & Equipment", tab: "facilities" },
        { label: zh ? "公共安息日周报" : "Public Sabbath Bulletin", place: "public" },
      ],
    };
  }
  if (pos.includes("care")) {
    return {
      icon: "🏡",
      roleName: zh ? "关怀小组组长 (Care Group Leader)" : "Care Group Leader",
      tip: zh ? "记录每周小组聚会人数、查经主题与代祷事项，迎接新朋友融入小组。" : "Log weekly Care Group attendance, Bible study topics & prayer notes, and welcome newcomers from Connect Cards.",
      actions: [
        { label: zh ? "关怀小组管理" : "Care Groups Tracker", tab: "caregroups" },
        { label: zh ? "迎宾卡收件箱" : "Connect Cards Inbox", tab: "connect" },
        { label: zh ? "场地预约" : "Rooms & Assets", tab: "facilities" },
      ],
    };
  }
  if (pos.includes("elder")) {
    return {
      icon: "🕊️",
      roleName: zh ? "长老 (Elder)" : "Elder",
      tip: zh ? "统筹教会职分同工、执委会议程、关怀小组与牧养探访。" : "Oversee church officers, board agenda & actions, Care Groups, and pastoral flock care.",
      actions: [
        { label: zh ? "生成执委会议程" : "Board Agenda", action: "agenda" },
        { label: zh ? "教会8大职分" : "Officers Board", tab: "directory", sub: "officers" },
        { label: zh ? "关怀小组" : "Care Groups", tab: "caregroups" },
        { label: zh ? "牧养探访空间" : "Pastoral Care", place: "pastoral" },
      ],
    };
  }
  const isPastorRole = pos.includes("pastor");
  return {
    icon: isPastorRole ? "✝️" : "🤝",
    roleName: isPastorRole ? (zh ? "主任牧师 (Pastor)" : "Senior Pastor") : (zh ? "教会执委同工" : "Church Board Leader"),
    tip: isPastorRole
      ? (zh ? "涵盖 Gateway 八大教会领袖职分（牧师、长老、书记、司库、安息日学、布道、敬拜、关怀小组）。" : "Unified board workspace for all 8 Gateway leadership positions: Pastor, Elder, Secretary, Treasurer, Sabbath School, Evangelism, Worship & Care Group Leaders.")
      : (zh ? "管理本堂出席、安息日排班、关怀小组、迎宾卡、财务与年度规划。" : "Collaborate across Weekly Attendance, Duty Roster & SS, Care Groups, Connect & RSVPs, Finances, Minutes & Facilities."),
    actions: isPastorRole
      ? [
          { label: zh ? "教会8大职分板" : "Officers Board (8 Roles)", tab: "directory", sub: "officers" },
          { label: zh ? "关怀小组追踪" : "Care Groups", tab: "caregroups" },
          { label: zh ? "生成执委会议程" : "Board Agenda", action: "agenda" },
          { label: zh ? "财务与预算" : "Finances", tab: "finances" },
        ]
      : [
          { label: zh ? "服事排班与主日学" : "Roster & SS", tab: "roster" },
          { label: zh ? "关怀小组追踪" : "Care Groups", tab: "caregroups" },
          { label: zh ? "生成执委会议程" : "Board Agenda", action: "agenda" },
          { label: zh ? "场地与设备" : "Rooms & Assets", tab: "facilities" },
        ],
  };
}

// ============================================================
// CHURCH OFFICERS BOARD (8 GATEWAY LEADERSHIP POSITIONS)
// ============================================================
export function renderOfficersBoardSection(container, officers, people, reload) {
  const zh = getLang() === "zh";
  const vacantCount = officers.filter((o) => !(o.person_name || "").trim()).length;
  const filledCount = officers.length - vacantCount;

  const iconByKey = Object.fromEntries(GATEWAY_POSITIONS.map((p) => [p.key, p.icon]));

  container.innerHTML = `
    <div class="card">
      <div class="toolbar" style="margin-bottom:1rem;">
        <div>
          <h3 class="serif" style="font-size:1.22rem;">🏛️ ${zh ? "教会领袖职分委员会 (2026–2027)" : "Gateway Church Officers Board (2026–2027)"}</h3>
          <span style="font-size:0.83rem;color:var(--text-muted);">
            ${zh ? `八大官方领袖职分：牧师、长老、书记、司库、安息日学协调人、布道协调人、敬拜协调人、关怀小组组长（已任命 ${filledCount} 席，空缺 ${vacantCount} 席）` : `All 8 official positions: Pastor, Elder, Secretary, Treasurer, Sabbath School, Evangelism, Worship & Care Group Leaders (${filledCount} filled, ${vacantCount} vacant)`}
          </span>
        </div>
        <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
          <button class="btn btn-sm" id="off-print">🖨 ${zh ? "打印职分表" : "Print Officers"}</button>
          <button class="btn btn-sm" id="off-export-csv">⬇ ${zh ? "导出 CSV" : "Export CSV"}</button>
          <button class="btn btn-leadership btn-sm" id="off-add-btn">+ ${zh ? "新增 / 任命职分" : "Add Officer Seat"}</button>
        </div>
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>${zh ? "领袖职分" : "Leadership Position"}</th>
              <th>${zh ? "任职同工" : "Appointed Officer"}</th>
              <th>${zh ? "任期" : "Term"}</th>
              <th>${zh ? "联系方式" : "Contact"}</th>
              <th>${zh ? "职责范围 / 备注" : "Ministry Scope / Notes"}</th>
              <th style="text-align:right;">${zh ? "操作" : "Actions"}</th>
            </tr>
          </thead>
          <tbody>
            ${
              officers.length === 0
                ? `<tr><td colspan="6" style="text-align:center;padding:2rem;color:var(--text-muted);">${zh ? "暂无教会职分记录。" : "No church officers listed yet."}</td></tr>`
                : officers
                    .map((o) => {
                      const isVacant = !(o.person_name || "").trim();
                      const icon = iconByKey[o.position_key] || "🏛️";
                      return `
                        <tr style="${isVacant ? "background:var(--warning-soft);" : ""}">
                          <td style="white-space:nowrap;">
                            <span class="badge ${isVacant ? "badge-amber" : "badge-blue"}">${icon} ${esc(o.position_label)}</span>
                          </td>
                          <td>
                            ${
                              isVacant
                                ? `<span class="badge badge-amber">⚠️ ${zh ? "空缺 — 待提名" : "Vacant — Needs Assignment"}</span>`
                                : `<div class="person-cell">${miniAvatarHtml(o.person_name, o.position_key === "pastor" || o.position_key === "elder" ? "av-plum" : "av-blue")}<strong>${esc(o.person_name)}</strong></div>`
                            }
                          </td>
                          <td style="white-space:nowrap;font-size:0.82rem;color:var(--text-muted);">${esc(o.term_year || "2026-2027")}</td>
                          <td style="font-size:0.81rem;">
                            ${o.phone ? `<div>📞 ${esc(o.phone)}</div>` : ""}
                            ${o.email ? `<div style="color:var(--text-muted);"><a href="mailto:${esc(o.email)}" style="color:inherit;text-decoration:none;">✉️ ${esc(o.email)}</a></div>` : (!o.phone ? "—" : "")}
                          </td>
                          <td style="font-size:0.82rem;color:var(--text-secondary);">${esc(o.notes || "—")}</td>
                          <td style="text-align:right;white-space:nowrap;">
                            <button class="btn btn-sm ${isVacant ? "btn-leadership" : ""} edit-off-btn" data-id="${o.id}">${isVacant ? (zh ? "任命同工" : "Assign") : (zh ? "编辑" : "Edit")}</button>
                            <button class="btn btn-sm btn-danger del-off-btn" data-id="${o.id}">&times;</button>
                          </td>
                        </tr>
                      `;
                    })
                    .join("")
            }
          </tbody>
        </table>
      </div>
    </div>
  `;

  container.querySelector("#off-print").addEventListener("click", () => openOfficersPrintReport(officers));
  container.querySelector("#off-export-csv").addEventListener("click", () =>
    downloadCsv("/api/export/officers", `gateway_${state.congregation}_church_officers.csv`)
  );
  container.querySelector("#off-add-btn").addEventListener("click", () => showOfficerModal(null, people, reload));
  container.querySelectorAll(".edit-off-btn").forEach((b) => {
    b.addEventListener("click", () => {
      const o = officers.find((x) => x.id === Number(b.dataset.id));
      showOfficerModal(o, people, reload);
    });
  });
  container.querySelectorAll(".del-off-btn").forEach((b) => {
    b.addEventListener("click", async () => {
      if (!confirm(zh ? "确定删除这个职分席位？" : "Remove this officer seat from the board?")) return;
      await api(`/api/officers/${b.dataset.id}`, { method: "DELETE" });
      toast(zh ? "职分已移除" : "Officer seat removed");
      reload();
    });
  });
}

function showOfficerModal(existing, people, onDone) {
  const zh = getLang() === "zh";
  const dirNames = Array.from(new Set(["Pastor Chris Guo", ...(people || []).map((p) => p.full_name)]));
  openModal(
    existing ? `${zh ? "编辑教会职分" : "Assign / Edit Church Officer"} — ${existing.position_label}` : (zh ? "新增教会领袖职分席位" : "Add Church Officer Seat"),
    `
      <datalist id="off-dir-names">${dirNames.map((n) => `<option value="${esc(n)}"></option>`).join("")}</datalist>
      <form id="off-form">
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "官方职分" : "Leadership Position"} *</label>
            <select class="form-control" name="position_key">
              ${GATEWAY_POSITIONS.map(
                (p) => `<option value="${p.key}" ${(existing?.position_key || "caregroup") === p.key ? "selected" : ""}>${p.icon} ${p.label}</option>`
              ).join("")}
            </select>
          </div>
          <div class="form-group">
            <label>${zh ? "任期" : "Church Term"}</label>
            <input class="form-control" name="term_year" value="${esc(existing?.term_year || "2026-2027")}" placeholder="2026-2027" />
          </div>
        </div>
        <div class="form-group">
          <label>${zh ? "任职同工姓名（留空表示空缺 Vacant）" : "Officer Full Name (leave blank if Vacant)"}</label>
          <input class="form-control" name="person_name" list="off-dir-names" value="${esc(existing?.person_name || "")}" placeholder="Pick from directory or leave blank for Vacant..." />
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "电话" : "Phone"}</label>
            <input class="form-control" name="phone" value="${esc(existing?.phone || "")}" placeholder="0411 220 100" />
          </div>
          <div class="form-group">
            <label>${zh ? "电子邮箱" : "Email"}</label>
            <input type="email" class="form-control" name="email" value="${esc(existing?.email || "")}" placeholder="name@gatewayadventist.org" />
          </div>
        </div>
        <div class="form-group">
          <label>${zh ? "职责范围 / 备注" : "Ministry Scope / Notes"}</label>
          <textarea class="form-control" name="notes" rows="2" placeholder="Ministry responsibilities or nominating committee notes...">${esc(existing?.notes || "")}</textarea>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">${zh ? "取消" : "Cancel"}</button>
          <button type="submit" class="btn btn-leadership">${existing ? (zh ? "保存职分" : "Save Assignment") : (zh ? "添加职分" : "Add Officer Seat")}</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      // Auto-fill email/phone when picking a person from directory
      const nameInput = box.querySelector('input[name="person_name"]');
      const phoneInput = box.querySelector('input[name="phone"]');
      const emailInput = box.querySelector('input[name="email"]');
      nameInput.addEventListener("change", () => {
        const match = (people || []).find((p) => p.full_name.toLowerCase() === nameInput.value.trim().toLowerCase());
        if (match) {
          if (!phoneInput.value && match.phone) phoneInput.value = match.phone;
          if (!emailInput.value && match.email) emailInput.value = match.email;
        }
      });
      box.querySelector("#off-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = Object.fromEntries(new FormData(e.target).entries());
        const meta = GATEWAY_POSITIONS.find((p) => p.key === fd.position_key) || GATEWAY_POSITIONS[7];
        const payload = { ...fd, position_label: meta.label, sort_order: meta.order };
        try {
          if (existing) {
            await api(`/api/officers/${existing.id}`, { method: "PUT", body: JSON.stringify(payload) });
            toast(zh ? "教会职分已更新" : "Church officer updated");
          } else {
            await api("/api/officers", { method: "POST", body: JSON.stringify(payload) });
            toast(zh ? "已添加教会职分席位" : "Officer seat added");
          }
          closeModal();
          onDone();
        } catch (err) {
          toast(err.message, "error");
        }
      });
    }
  );
}

function openOfficersPrintReport(officers) {
  const cong = state.congregationMeta?.full_name || "Gateway Adventist Center";
  const rowsHtml = officers
    .map(
      (o) => `
      <tr>
        <td><strong>${esc(o.position_label)}</strong></td>
        <td>${o.person_name ? esc(o.person_name) : '<em style="color:#a05a10;">Vacant</em>'}</td>
        <td>${esc(o.term_year || "2026-2027")}</td>
        <td>${esc(o.phone || "—")}<br/><span style="color:#555;font-size:11px;">${esc(o.email || "")}</span></td>
        <td>${esc(o.notes || "—")}</td>
      </tr>`
    )
    .join("");
  const win = window.open("", "_blank", "width=880,height=720");
  if (!win) {
    toast("Please allow pop-ups to print the officers directory.", "error");
    return;
  }
  win.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Church Officers Directory — ${esc(cong)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #1f2421; padding: 28px; max-width: 840px; margin: 0 auto; }
    h1 { margin: 0 0 4px; font-family: Georgia, serif; color: #1d3852; }
    .sub { color: #5b665f; font-size: 13px; margin-bottom: 18px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #e6e2d8; vertical-align: top; }
    th { background: #f4f1ea; font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: #555; }
    .actions { margin-top: 20px; display: flex; gap: 10px; }
    @media print { .actions { display: none; } body { padding: 10px; } }
  </style>
</head>
<body>
  <h1>${esc(cong)} — Church Leadership & Officers Directory</h1>
  <div class="sub">Printed ${formatDate(todayISO())} &bull; Official 8 Gateway Leadership Positions</div>
  <table>
    <thead><tr><th>Position</th><th>Officer</th><th>Term</th><th>Contact</th><th>Ministry Scope</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="actions">
    <button onclick="window.print()" style="padding:8px 16px;background:#1d3852;color:#fff;border:none;border-radius:6px;cursor:pointer;">🖨 Print / Save PDF</button>
    <button onclick="window.close()" style="padding:8px 14px;background:#eee;border:1px solid #ccc;border-radius:6px;cursor:pointer;">Close</button>
  </div>
</body>
</html>`);
  win.document.close();
}

// ============================================================
// CARE GROUPS TRACKER (For Care Group Leaders & Board)
// ============================================================
export function renderCareGroupsTab(container, careGroups, people, reload) {
  const zh = getLang() === "zh";
  const activeCount = careGroups.filter((g) => g.status !== "On Break").length;
  const totalLastAtt = careGroups.reduce((acc, g) => acc + Number(g.last_attendance || 0), 0);

  const totalEnrolled = careGroups.reduce((acc, g) => acc + Number(g.enrolled_count || (g.enrolled_members || []).length), 0);

  container.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:1.1rem;">
      <div class="card">
        <div class="toolbar">
          <div>
            <h3 class="serif" style="font-size:1.25rem;">🏡 ${zh ? "关怀小组管理与每周聚会打卡" : "Care Groups & Small-Group Check-Ins"}</h3>
            <span style="font-size:0.83rem;color:var(--text-muted);">
              ${zh ? `实时同步个人空间选组（${activeCount} 个活跃小组 • ${totalEnrolled} 位小组成员 • 最近一周共 ${totalLastAtt} 人出席）` : `Live sync with Personal Place signups (${activeCount} active groups • ${totalEnrolled} enrolled members • ${totalLastAtt} last weekly attendance)`}
            </span>
          </div>
          <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
            <button class="btn btn-sm" id="cg-print">🖨 ${zh ? "打印小组列表" : "Print Groups"}</button>
            <button class="btn btn-leadership btn-sm" id="cg-add-btn">+ ${zh ? "新建关怀小组" : "New Care Group"}</button>
          </div>
        </div>
      </div>

      ${
        careGroups.length === 0
          ? `<div class="empty-state">${zh ? "尚未创建关怀小组，点击“新建关怀小组”开始。" : "No Care Groups created yet. Click New Care Group to start."}</div>`
          : `<div class="grid-2" style="align-items:start;">
              ${careGroups
                .map((g) => {
                  const statusCls = g.status === "Multiplying" ? "badge-purple" : g.status === "Active" ? "badge-green" : "";
                  const enrolled = g.enrolled_members || [];
                  const logs = g.logs || [];
                  return `
                    <article class="card" style="display:flex;flex-direction:column;gap:0.75rem;">
                      <div class="card-header" style="margin-bottom:0;">
                        <div>
                          <div style="display:flex;align-items:center;gap:0.4rem;flex-wrap:wrap;margin-bottom:0.25rem;">
                            <span class="badge ${statusCls}">${esc(g.status)}</span>
                            <span class="badge badge-green">👥 ${enrolled.length} ${zh ? "位成员" : "enrolled"}</span>
                            ${g.last_meeting_date ? `<span style="font-size:0.78rem;color:var(--text-muted);">${zh ? "最近聚会" : "Last met"} ${formatDate(g.last_meeting_date)} (${g.last_attendance} ${zh ? "人" : "attended"})</span>` : ""}
                          </div>
                          <h3 class="serif" style="font-size:1.2rem;">${esc(g.name)}</h3>
                        </div>
                        <div style="display:flex;gap:0.3rem;">
                          <button class="btn btn-sm edit-cg-btn" data-id="${g.id}">${zh ? "编辑" : "Edit"}</button>
                          <button class="btn btn-sm btn-danger del-cg-btn" data-id="${g.id}">&times;</button>
                        </div>
                      </div>

                      <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0.45rem;background:var(--surface-subtle);padding:0.7rem 0.85rem;border-radius:10px;font-size:0.82rem;">
                        <div>👤 <strong>${zh ? "组长" : "Leader"}:</strong> ${esc(g.leader_name || "—")}${g.co_leader ? ` &amp; ${esc(g.co_leader)}` : ""}</div>
                        <div>🕒 <strong>${zh ? "时间" : "When"}:</strong> ${esc(g.schedule || "—")}</div>
                        <div>📍 <strong>${zh ? "地点" : "Where"}:</strong> ${esc(g.location || "—")}</div>
                        <div>📖 <strong>${zh ? "查经" : "Study"}:</strong> ${esc(g.study_topic || "—")}</div>
                      </div>

                      <div>
                        <div style="display:flex;align-items:center;justify-content:space-between;gap:0.4rem;margin-bottom:0.4rem;">
                          <span style="font-size:0.74rem;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:var(--text-muted);">
                            ${zh ? `本组已加入成员 (${enrolled.length})` : `Group Members (${enrolled.length} • Synced with Personal Place)`}
                          </span>
                          <button class="btn btn-ghost btn-sm add-cg-mem-btn" data-id="${g.id}" style="padding:0.12rem 0.5rem;font-size:0.75rem;">+ ${zh ? "添加成员" : "Add Member"}</button>
                        </div>
                        ${
                          enrolled.length === 0
                            ? `<span style="font-size:0.79rem;color:var(--text-muted);">${zh ? "暂无成员加入此关怀小组" : "No members enrolled yet"}</span>`
                            : `<div style="display:flex;flex-wrap:wrap;gap:0.35rem;">
                                ${enrolled
                                  .map(
                                    (m) => `
                                    <span class="badge" title="${esc(m.note || m.email || "Enrolled via Personal Place")}" style="font-weight:500;display:inline-flex;align-items:center;gap:0.28rem;">
                                      ${esc(m.member_name)}${m.note ? ` <small style="color:var(--text-muted);">(${esc(m.note.slice(0, 18))}${m.note.length > 18 ? "…" : ""})</small>` : ""}
                                      <button type="button" class="del-cg-mem" data-mid="${m.id}" title="${zh ? "移出小组" : "Remove from group"}" style="border:none;background:none;color:var(--danger);cursor:pointer;font-weight:700;padding:0 2px;line-height:1;">&times;</button>
                                    </span>
                                  `
                                  )
                                  .join("")}
                              </div>`
                        }
                      </div>

                      ${g.prayer_notes ? `
                        <div style="background:var(--warning-soft);border:1px solid var(--border);border-radius:8px;padding:0.65rem 0.8rem;font-size:0.83rem;color:var(--text-secondary);">
                          🙏 <strong>${zh ? "小组代祷与近况" : "Prayer & Care Notes"}:</strong> ${esc(g.prayer_notes)}
                        </div>
                      ` : ""}

                      ${logs.length > 0 ? `
                        <div style="border-top:1px solid var(--border);padding-top:0.65rem;">
                          <div style="font-size:0.74rem;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:var(--text-muted);margin-bottom:0.4rem;">
                            ${zh ? "近期聚会打卡记录" : "Recent Weekly Check-Ins"}
                          </div>
                          ${logs.slice(0, 3).map((lg) => `
                            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:0.5rem;font-size:0.8rem;padding:0.4rem 0.55rem;background:var(--surface-subtle);border-radius:7px;margin-bottom:0.3rem;">
                              <div>
                                <strong>${formatDate(lg.meeting_date)}</strong> &bull; <span class="badge badge-green" style="font-size:0.7rem;">${lg.attendance_count} ${zh ? "人" : "present"}</span>
                                ${lg.topic ? `<span style="color:var(--text-secondary);margin-left:0.3rem;">${esc(lg.topic)}</span>` : ""}
                                ${lg.notes ? `<div style="color:var(--text-muted);font-size:0.76rem;margin-top:2px;">${esc(lg.notes)}</div>` : ""}
                              </div>
                              <button class="btn btn-ghost btn-sm del-cg-log" data-id="${lg.id}" style="padding:0.1rem 0.35rem;color:var(--danger);">&times;</button>
                            </div>
                          `).join("")}
                        </div>
                      ` : ""}

                      <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;margin-top:auto;padding-top:0.55rem;border-top:1px solid var(--border);">
                        <button class="btn btn-sm copy-cg-invite" data-id="${g.id}">📋 ${zh ? "复制小组邀请" : "Copy Invite"}</button>
                        <button class="btn btn-leadership btn-sm log-cg-btn" data-id="${g.id}">✓ ${zh ? "记录本周聚会打卡" : "Log Weekly Check-In"}</button>
                      </div>
                    </article>
                  `;
                })
                .join("")}
            </div>`
      }
    </div>
  `;

  container.querySelector("#cg-print").addEventListener("click", () => window.print());
  container.querySelector("#cg-add-btn").addEventListener("click", () => showCareGroupModal(null, people, reload));
  container.querySelectorAll(".edit-cg-btn").forEach((b) => {
    b.addEventListener("click", () => {
      const g = careGroups.find((x) => x.id === Number(b.dataset.id));
      showCareGroupModal(g, people, reload);
    });
  });
  container.querySelectorAll(".log-cg-btn").forEach((b) => {
    b.addEventListener("click", () => {
      const g = careGroups.find((x) => x.id === Number(b.dataset.id));
      showCareGroupCheckInModal(g, reload);
    });
  });
  container.querySelectorAll(".copy-cg-invite").forEach((b) => {
    b.addEventListener("click", () => {
      const g = careGroups.find((x) => x.id === Number(b.dataset.id));
      const cong = state.congregationMeta?.full_name || "Gateway Adventist Center";
      const text = `🏡 ${g.name} (${cong})\n🕒 ${g.schedule || "Weekly"}\n📍 ${g.location || "Contact leader"}\n📖 Study: ${g.study_topic || "Bible Fellowship"}\n👤 Led by ${g.leader_name || "Care Group Leader"}\nYou are warmly invited to join us this week! 🙏`;
      copyTextWithToast(text, "Care Group invite copied!", "关怀小组邀请已复制！");
    });
  });
  container.querySelectorAll(".del-cg-btn").forEach((b) => {
    b.addEventListener("click", async () => {
      if (!confirm(zh ? "确定删除此关怀小组？" : "Delete this Care Group?")) return;
      await api(`/api/care-groups/${b.dataset.id}`, { method: "DELETE" });
      toast(zh ? "小组已删除" : "Care Group removed");
      reload();
    });
  });
  container.querySelectorAll(".del-cg-log").forEach((b) => {
    b.addEventListener("click", async () => {
      await api(`/api/care-group-logs/${b.dataset.id}`, { method: "DELETE" });
      toast(zh ? "打卡记录已删除" : "Check-in removed");
      reload();
    });
  });
  container.querySelectorAll(".add-cg-mem-btn").forEach((b) => {
    b.addEventListener("click", () => {
      const g = careGroups.find((x) => x.id === Number(b.dataset.id));
      showAddCareGroupMemberModal(g, people, reload);
    });
  });
  container.querySelectorAll(".del-cg-mem").forEach((b) => {
    b.addEventListener("click", async () => {
      await api(`/api/care-group-members/${b.dataset.mid}`, { method: "DELETE" });
      toast(zh ? "已移出关怀小组" : "Member removed from Care Group");
      reload();
    });
  });
}

function showAddCareGroupMemberModal(group, people, onDone) {
  const zh = getLang() === "zh";
  const dirNames = Array.from(new Set(["Pastor Chris Guo", ...(people || []).map((p) => p.full_name)]));
  openModal(
    `${zh ? "添加成员到关怀小组" : "Add Member to Care Group"} — ${group.name}`,
    `
      <datalist id="cg-mem-dir">${dirNames.map((n) => `<option value="${esc(n)}"></option>`).join("")}</datalist>
      <form id="cg-mem-form">
        <div class="form-group">
          <label>${zh ? "会友 / 慕道友姓名" : "Member / Seeker Name"} *</label>
          <input class="form-control" name="member_name" list="cg-mem-dir" required placeholder="Pick from Church Directory or type name..." />
        </div>
        <div class="form-group">
          <label>${zh ? "备注（可选）" : "Note (optional)"}</label>
          <input class="form-control" name="note" placeholder="e.g., Joins on Zoom, Host family..." />
        </div>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">${zh ? "取消" : "Cancel"}</button>
          <button type="submit" class="btn btn-leadership">✓ ${zh ? "添加到小组" : "Add to Care Group"}</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelector("#cg-mem-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = Object.fromEntries(new FormData(e.target).entries());
        try {
          await api(`/api/care-groups/${group.id}/members`, { method: "POST", body: JSON.stringify(payload) });
          toast(zh ? `已将 ${payload.member_name} 添加到「${group.name}」！` : `Added ${payload.member_name} to ${group.name}!`);
          closeModal();
          onDone();
        } catch (err) {
          toast(err.message, "error");
        }
      });
    }
  );
}

function showCareGroupModal(existing, people, onDone) {
  const zh = getLang() === "zh";
  const dirNames = Array.from(new Set(["Pastor Chris Guo", ...(people || []).map((p) => p.full_name)]));
  openModal(
    existing ? `${zh ? "编辑关怀小组" : "Edit Care Group"} — ${existing.name}` : (zh ? "新建关怀小组" : "Create New Care Group"),
    `
      <datalist id="cg-dir-names">${dirNames.map((n) => `<option value="${esc(n)}"></option>`).join("")}</datalist>
      <form id="cg-form">
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "小组名称" : "Care Group Name"} *</label>
            <input class="form-control" name="name" required value="${esc(existing?.name || "")}" placeholder="e.g., Westside Families Care Group" />
          </div>
          <div class="form-group">
            <label>${zh ? "状态" : "Status"}</label>
            <select class="form-control" name="status">
              ${["Active", "Multiplying", "On Break"].map((s) => `<option value="${s}" ${(existing?.status || "Active") === s ? "selected" : ""}>${s}</option>`).join("")}
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "关怀小组组长" : "Care Group Leader"}</label>
            <input class="form-control" name="leader_name" list="cg-dir-names" value="${esc(existing?.leader_name || state.user?.name || "")}" />
          </div>
          <div class="form-group">
            <label>${zh ? "副组长 / 接待家庭" : "Co-Leader / Host"}</label>
            <input class="form-control" name="co_leader" list="cg-dir-names" value="${esc(existing?.co_leader || "")}" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "聚会时间" : "Weekly Schedule"}</label>
            <input class="form-control" name="schedule" value="${esc(existing?.schedule || "")}" placeholder="e.g., Wednesdays 7:30 PM" />
          </div>
          <div class="form-group">
            <label>${zh ? "聚会地点 / Zoom" : "Location / Zoom"}</label>
            <input class="form-control" name="location" value="${esc(existing?.location || "")}" placeholder="e.g., Morales Home / Zoom" />
          </div>
        </div>
        <div class="form-group">
          <label>${zh ? "当前查经 / 分享主题" : "Current Bible Study Topic"}</label>
          <input class="form-control" name="study_topic" value="${esc(existing?.study_topic || "")}" placeholder="e.g., Gospel of John • FAST Study" />
        </div>
        <div class="form-group">
          <label>${zh ? "小组成员名单（逗号分隔）" : "Members & Regular Seekers (comma-separated)"}</label>
          <textarea class="form-control" name="members_list" rows="2" placeholder="David Tan, Grace Tan, Rachel Lin...">${esc(existing?.members_list || "")}</textarea>
        </div>
        <div class="form-group">
          <label>${zh ? "小组代祷与牧养备注" : "Group Prayer & Care Notes"}</label>
          <textarea class="form-control" name="prayer_notes" rows="2" placeholder="Prayer requests, newcomers to welcome...">${esc(existing?.prayer_notes || "")}</textarea>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">${zh ? "取消" : "Cancel"}</button>
          <button type="submit" class="btn btn-leadership">${existing ? (zh ? "保存修改" : "Save Care Group") : (zh ? "创建小组" : "Create Care Group")}</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelector("#cg-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = Object.fromEntries(new FormData(e.target).entries());
        try {
          if (existing) {
            await api(`/api/care-groups/${existing.id}`, { method: "PUT", body: JSON.stringify(payload) });
            toast(zh ? "关怀小组已更新" : "Care Group updated");
          } else {
            await api("/api/care-groups", { method: "POST", body: JSON.stringify(payload) });
            toast(zh ? "已创建关怀小组" : "Care Group created!");
          }
          closeModal();
          onDone();
        } catch (err) {
          toast(err.message, "error");
        }
      });
    }
  );
}

function showCareGroupCheckInModal(group, onDone) {
  const zh = getLang() === "zh";
  openModal(
    `${zh ? "记录每周小组聚会打卡" : "Log Weekly Care Group Check-In"} — ${group.name}`,
    `
      <form id="cg-log-form">
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "聚会日期" : "Meeting Date"}</label>
            <input type="date" class="form-control" name="meeting_date" required value="${todayISO()}" />
          </div>
          <div class="form-group">
            <label>${zh ? "出席人数" : "Attendance Count"}</label>
            <input type="number" min="0" class="form-control" name="attendance_count" required value="${group.last_attendance || 8}" />
          </div>
        </div>
        <div class="form-group">
          <label>${zh ? "本次查经 / 分享主题" : "Study Topic / Passage"}</label>
          <input class="form-control" name="topic" value="${esc(group.study_topic || "")}" placeholder="e.g., John 15 — Abiding in Christ" />
        </div>
        <div class="form-group">
          <label>${zh ? "小组近况、新朋友与代祷事项" : "Highlights, Newcomers & Prayer Requests"}</label>
          <textarea class="form-control" name="notes" rows="3" placeholder="Who attended, praise reports, anyone needing pastoral care..."></textarea>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">${zh ? "取消" : "Cancel"}</button>
          <button type="submit" class="btn btn-leadership">✓ ${zh ? "保存打卡记录" : "Save Check-In"}</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelector("#cg-log-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = Object.fromEntries(new FormData(e.target).entries());
        try {
          await api(`/api/care-groups/${group.id}/logs`, { method: "POST", body: JSON.stringify(payload) });
          toast(zh ? "小组聚会打卡已保存！" : "Care Group check-in logged!");
          closeModal();
          onDone();
        } catch (err) {
          toast(err.message, "error");
        }
      });
    }
  );
}
