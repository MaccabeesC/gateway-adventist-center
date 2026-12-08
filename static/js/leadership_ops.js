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

let roadmapQuarterFilter = "All";
let roomFilter = "All";
let assetCatFilter = "All";
let leadSSQuarter = "2026 Q4";

export function getLeadershipSSQuarter() {
  return leadSSQuarter;
}

const SS_QUARTERS = ["2026 Q4", "2027 Q1", "2027 Q2", "2027 Q3", "2027 Q4"];

function fmtMoney(n) {
  const num = Number(n || 0);
  return `$${num.toLocaleString("en-AU", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

// ============================================================
// 1. SABBATH SCHOOL CLASSES, TEACHER ROTATION & QUARTERLY ROSTER
// ============================================================
export function renderSabbathSchoolSection(container, classes, people, reload) {
  const zh = getLang() === "zh";
  const totalAvg = classes.reduce((acc, c) => acc + Number(c.avg_attendance || 0), 0);
  const totalEnrolled = classes.reduce((acc, c) => acc + Number(c.enrolled_count || (c.enrollments || []).length), 0);

  container.innerHTML = `
    <div class="card">
      <div class="toolbar" style="margin-bottom:0.85rem;">
        <div>
          <h3 class="serif" style="font-size:1.22rem;">📖 ${zh ? "安息日学班级、教师轮值与季度名单" : "Sabbath School Classes, Teachers & Quarterly Roster"}</h3>
          <span style="font-size:0.83rem;color:var(--text-muted);">
            ${zh ? `实时同步个人空间选班（${leadSSQuarter}：${classes.length} 个班级 • ${totalEnrolled} 人已选班 • 周均 ${totalAvg} 人）` : `Live sync with Personal Place quarterly signups (${leadSSQuarter}: ${classes.length} classes • ${totalEnrolled} enrolled • ~${totalAvg} avg weekly)`}
          </span>
        </div>
        <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
          <button class="btn btn-sm" id="ss-print">🖨 ${zh ? "打印班级表" : "Print"}</button>
          <button class="btn btn-sm" id="ss-export-csv">⬇ ${zh ? "导出 CSV" : "Export CSV"}</button>
          <button class="btn btn-sm" id="ss-enroll-any-btn">+ ${zh ? "手动分班" : "Assign Member"}</button>
          <button class="btn btn-leadership btn-sm" id="ss-add-btn">+ ${zh ? "添加安息日学班级" : "Add SS Class"}</button>
        </div>
      </div>

      <div class="pill-bar" style="margin-bottom:1rem;">
        ${SS_QUARTERS.map(
          (q) => `<button class="pill-btn lss-q-btn ${leadSSQuarter === q ? "active" : ""}" data-q="${esc(q)}">📅 ${esc(q)}</button>`
        ).join("")}
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>${zh ? "班级、教室与学课" : "Class, Room & Guide"}</th>
              <th>${zh ? "教师与轮值" : "Teachers & Rotation"}</th>
              <th>${zh ? `本季已报名会友 (${leadSSQuarter})` : `Enrolled Members (${leadSSQuarter})`}</th>
              <th style="text-align:right;">${zh ? "操作" : "Actions"}</th>
            </tr>
          </thead>
          <tbody>
            ${
              classes.length === 0
                ? `<tr><td colspan="4" style="text-align:center;padding:2rem;color:var(--text-muted);">${zh ? "尚未添加安息日学班级。" : "No Sabbath School classes added yet."}</td></tr>`
                : classes
                    .map((c) => {
                      const enrolled = c.enrollments || [];
                      return `
                        <tr>
                          <td style="min-width:210px;">
                            <strong>${esc(c.class_name)}</strong>
                            <div style="display:flex;gap:0.35rem;flex-wrap:wrap;margin-top:4px;">
                              <span class="badge badge-blue">${esc(c.division)}</span>
                              <span class="badge">📍 ${esc(c.room || "TBC")}</span>
                              <span class="badge">~${c.avg_attendance || 0} ${zh ? "均人" : "avg"}</span>
                            </div>
                            ${c.quarterly_guide ? `<div style="font-size:0.79rem;color:var(--text-secondary);margin-top:4px;">📖 ${esc(c.quarterly_guide)}</div>` : ""}
                            ${c.notes ? `<div style="font-size:0.76rem;color:var(--text-muted);margin-top:2px;">${esc(c.notes)}</div>` : ""}
                          </td>
                          <td style="font-size:0.82rem;white-space:nowrap;">
                            <div><strong>${esc(c.lead_teacher || "—")}</strong></div>
                            <div style="font-size:0.76rem;color:var(--text-muted);">${zh ? "替补" : "Backup"}: ${esc(c.backup_teacher || "—")}</div>
                            <div style="margin-top:5px;"><span class="badge badge-green">🎓 ${esc(c.next_sabbath_teacher || c.lead_teacher || "TBC")}</span></div>
                          </td>
                          <td style="min-width:230px;">
                            <div style="display:flex;align-items:center;gap:0.4rem;margin-bottom:0.4rem;">
                              <span class="badge badge-green">👥 ${enrolled.length} ${zh ? "人" : "enrolled"}</span>
                              <button class="btn btn-ghost btn-sm enroll-in-class-btn" data-id="${c.id}" style="padding:0.12rem 0.45rem;font-size:0.74rem;">+ ${zh ? "加入此班" : "Add"}</button>
                            </div>
                            ${
                              enrolled.length === 0
                                ? `<span style="font-size:0.78rem;color:var(--text-muted);">${zh ? "暂无人选择此班" : "No members enrolled for this quarter yet"}</span>`
                                : `<div style="display:flex;flex-wrap:wrap;gap:0.35rem;">
                                    ${enrolled
                                      .map(
                                        (e) => `
                                        <span class="badge" title="${esc(e.note || e.email || "Enrolled via Personal Place")}" style="font-weight:500;display:inline-flex;align-items:center;gap:0.28rem;">
                                          ${esc(e.member_name)}${e.note ? ` <small style="color:var(--text-muted);">(${esc(e.note.slice(0, 18))}${e.note.length > 18 ? "…" : ""})</small>` : ""}
                                          <button type="button" class="del-ss-enr" data-eid="${e.id}" title="${zh ? "移出本班" : "Remove from class"}" style="border:none;background:none;color:var(--danger);cursor:pointer;font-weight:700;padding:0 2px;line-height:1;">&times;</button>
                                        </span>
                                      `
                                      )
                                      .join("")}
                                  </div>`
                            }
                          </td>
                          <td style="text-align:right;white-space:nowrap;">
                            ${
                              c.backup_teacher
                                ? `<button class="btn btn-sm swap-ss-teacher" data-id="${c.id}" title="${zh ? "在主讲与替补教师间快速切换" : "Toggle Next Sabbath teacher between Lead & Backup"}">🔁 ${zh ? "轮换" : "Rotate"}</button>`
                                : ""
                            }
                            <button class="btn btn-sm edit-ss-btn" data-id="${c.id}">${zh ? "编辑" : "Edit"}</button>
                            <button class="btn btn-sm btn-danger del-ss-btn" data-id="${c.id}">&times;</button>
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

  container.querySelectorAll(".lss-q-btn").forEach((b) => {
    b.addEventListener("click", () => {
      leadSSQuarter = b.dataset.q;
      reload();
    });
  });
  container.querySelector("#ss-print").addEventListener("click", () => window.print());
  container.querySelector("#ss-export-csv").addEventListener("click", () =>
    downloadCsv(`/api/export/sabbath-school?quarter=${encodeURIComponent(leadSSQuarter)}`, `gateway_${state.congregation}_sabbath_school_${leadSSQuarter.replace(/\s+/g, "_")}.csv`)
  );
  container.querySelector("#ss-add-btn").addEventListener("click", () => showSabbathSchoolModal(null, people, reload));
  container.querySelector("#ss-enroll-any-btn").addEventListener("click", () => showAssignSSMemberModal(classes, null, people, reload));
  container.querySelectorAll(".enroll-in-class-btn").forEach((b) => {
    b.addEventListener("click", () => showAssignSSMemberModal(classes, Number(b.dataset.id), people, reload));
  });
  container.querySelectorAll(".del-ss-enr").forEach((b) => {
    b.addEventListener("click", async () => {
      await api(`/api/sabbath-school/enrollments/${b.dataset.eid}`, { method: "DELETE" });
      toast(zh ? "已移出班级名单" : "Member removed from class roster");
      reload();
    });
  });
  container.querySelectorAll(".swap-ss-teacher").forEach((b) => {
    b.addEventListener("click", async () => {
      const c = classes.find((x) => x.id === Number(b.dataset.id));
      const nextT = c.next_sabbath_teacher === c.lead_teacher ? c.backup_teacher : c.lead_teacher;
      await api(`/api/sabbath-school/${c.id}`, {
        method: "PUT",
        body: JSON.stringify({ ...c, next_sabbath_teacher: nextT }),
      });
      toast(`Next Sabbath teacher for ${c.class_name}: ${nextT}`);
      reload();
    });
  });
  container.querySelectorAll(".edit-ss-btn").forEach((b) => {
    b.addEventListener("click", () => {
      const c = classes.find((x) => x.id === Number(b.dataset.id));
      showSabbathSchoolModal(c, people, reload);
    });
  });
  container.querySelectorAll(".del-ss-btn").forEach((b) => {
    b.addEventListener("click", async () => {
      if (!confirm(zh ? "确定删除这个安息日学班级？" : "Remove this Sabbath School class?")) return;
      await api(`/api/sabbath-school/${b.dataset.id}`, { method: "DELETE" });
      toast(zh ? "班级已删除" : "Sabbath School class removed");
      reload();
    });
  });
}

function showAssignSSMemberModal(classes, defaultClassId, people, onDone) {
  const zh = getLang() === "zh";
  const dirNames = Array.from(new Set(["Pastor Chris Guo", ...(people || []).map((p) => p.full_name)]));
  openModal(
    `${zh ? "将成员分配到安息日学班级" : "Assign Member to Sabbath School Class"} — ${leadSSQuarter}`,
    `
      <datalist id="ss-enr-people">${dirNames.map((n) => `<option value="${esc(n)}"></option>`).join("")}</datalist>
      <form id="ss-enr-form">
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "季度" : "Quarter"}</label>
            <select class="form-control" name="quarter">
              ${SS_QUARTERS.map((q) => `<option value="${esc(q)}" ${q === leadSSQuarter ? "selected" : ""}>${esc(q)}</option>`).join("")}
            </select>
          </div>
          <div class="form-group">
            <label>${zh ? "安息日学班级" : "Sabbath School Class"} *</label>
            <select class="form-control" name="class_id" required>
              ${classes.map((c) => `<option value="${c.id}" ${c.id === defaultClassId ? "selected" : ""}>${esc(c.class_name)} (${esc(c.division)})</option>`).join("")}
            </select>
          </div>
        </div>
        <div class="form-group">
          <label>${zh ? "会友 / 慕道友姓名" : "Member / Seeker Name"} *</label>
          <input class="form-control" name="member_name" list="ss-enr-people" required placeholder="Pick from Church Directory or type name..." />
        </div>
        <div class="form-group">
          <label>${zh ? "备注（可选）" : "Note (optional)"}</label>
          <input class="form-control" name="note" placeholder="e.g., Large-print quarterly, Mandarin guide..." />
        </div>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">${zh ? "取消" : "Cancel"}</button>
          <button type="submit" class="btn btn-leadership">✓ ${zh ? "确认加入班级" : "Assign to Class"}</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelector("#ss-enr-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = Object.fromEntries(new FormData(e.target).entries());
        try {
          await api("/api/sabbath-school/enrollments", { method: "POST", body: JSON.stringify(payload) });
          leadSSQuarter = payload.quarter;
          toast(zh ? `已将 ${payload.member_name} 分配到 ${payload.quarter} 班级！` : `Assigned ${payload.member_name} for ${payload.quarter}!`);
          closeModal();
          onDone();
        } catch (err) {
          toast(err.message, "error");
        }
      });
    }
  );
}

function showSabbathSchoolModal(existing, people, onDone) {
  const zh = getLang() === "zh";
  const dirNames = Array.from(new Set(["Pastor Chris Guo", ...(people || []).map((p) => p.full_name)]));
  openModal(
    existing ? `${zh ? "编辑安息日学班级" : "Edit Sabbath School Class"} — ${existing.class_name}` : (zh ? "添加安息日学班级" : "Add Sabbath School Class"),
    `
      <datalist id="ss-dir-names">${dirNames.map((n) => `<option value="${esc(n)}"></option>`).join("")}</datalist>
      <form id="ss-form">
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "班级名称" : "Class Name"} *</label>
            <input class="form-control" name="class_name" required value="${esc(existing?.class_name || "")}" placeholder="e.g., Adult Sanctuary Class (English)" />
          </div>
          <div class="form-group">
            <label>${zh ? "年龄分部" : "Division"}</label>
            <select class="form-control" name="division">
              ${["Adult", "Young Adults", "Youth", "Juniors", "Primary", "Kindergarten", "Beginners"]
                .map((d) => `<option value="${d}" ${(existing?.division || "Adult") === d ? "selected" : ""}>${d}</option>`)
                .join("")}
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "教室 / 地点" : "Room / Location"}</label>
            <input class="form-control" name="room" value="${esc(existing?.room || "")}" placeholder="e.g., Main Sanctuary Front / Room 3" />
          </div>
          <div class="form-group">
            <label>${zh ? "周均出席人数" : "Avg Weekly Attendance"}</label>
            <input type="number" min="0" class="form-control" name="avg_attendance" value="${existing ? existing.avg_attendance : 10}" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "主讲教师" : "Lead Teacher"}</label>
            <input class="form-control" name="lead_teacher" list="ss-dir-names" value="${esc(existing?.lead_teacher || "")}" />
          </div>
          <div class="form-group">
            <label>${zh ? "替补教师" : "Backup / Substitute Teacher"}</label>
            <input class="form-control" name="backup_teacher" list="ss-dir-names" value="${esc(existing?.backup_teacher || "")}" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "下个安息日值班教师" : "Next Sabbath Teacher"}</label>
            <input class="form-control" name="next_sabbath_teacher" list="ss-dir-names" value="${esc(existing?.next_sabbath_teacher || "")}" placeholder="Defaults to Lead Teacher" />
          </div>
          <div class="form-group">
            <label>${zh ? "季度学课指南" : "Quarterly Study Guide"}</label>
            <input class="form-control" name="quarterly_guide" value="${esc(existing?.quarterly_guide || "")}" placeholder="e.g., Q1 2027: Alive in Jesus / InVerse" />
          </div>
        </div>
        <div class="form-group">
          <label>${zh ? "班级备注" : "Notes"}</label>
          <input class="form-control" name="notes" value="${esc(existing?.notes || "")}" placeholder="Supplies, bilingual sheets, parent sign-in..." />
        </div>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">${zh ? "取消" : "Cancel"}</button>
          <button type="submit" class="btn btn-leadership">${existing ? (zh ? "保存班级" : "Save Class") : (zh ? "添加班级" : "Add Class")}</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelector("#ss-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = Object.fromEntries(new FormData(e.target).entries());
        try {
          if (existing) {
            await api(`/api/sabbath-school/${existing.id}`, { method: "PUT", body: JSON.stringify(payload) });
            toast(zh ? "安息日学班级已更新" : "Sabbath School class updated");
          } else {
            await api("/api/sabbath-school", { method: "POST", body: JSON.stringify(payload) });
            toast(zh ? "已添加安息日学班级" : "Sabbath School class added");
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

// ============================================================
// 2. ANNUAL MINISTRY & EVANGELISM ROADMAP (Q1–Q4)
// ============================================================
export function renderRoadmapSection(container, roadmap, people, reload) {
  const zh = getLang() === "zh";
  const filtered = roadmap.filter((r) => roadmapQuarterFilter === "All" || r.quarter === roadmapQuarterFilter);
  const totalBudget = filtered.reduce((acc, r) => acc + Number(r.estimated_budget || 0), 0);

  container.innerHTML = `
    <div class="card">
      <div class="toolbar" style="margin-bottom:1rem;">
        <div>
          <h3 class="serif" style="font-size:1.22rem;">🗓️ ${zh ? "年度事工与布道规划路线图 (Q1–Q4)" : "Annual Ministry & Evangelism Roadmap (Q1–Q4)"}</h3>
          <span style="font-size:0.83rem;color:var(--text-muted);">
            ${zh ? `统筹全年健康讲座、祷告周、布道会与圣诞外展 — 支持一键发布至公共教会日历（当前预算合计 ${fmtMoney(totalBudget)}）` : `Plan church-year evangelism, prayer weeks & outreach across Q1–Q4, and publish straight to Public Calendar (${fmtMoney(totalBudget)} est. budget)`}
          </span>
        </div>
        <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
          <button class="btn btn-sm" id="rm-print">🖨 ${zh ? "打印年度规划" : "Print Plan"}</button>
          <button class="btn btn-leadership btn-sm" id="rm-add-btn">+ ${zh ? "添加季度计划" : "Add Initiative"}</button>
        </div>
      </div>

      <div class="pill-bar" style="margin-bottom:1rem;">
        ${["All", "Q1", "Q2", "Q3", "Q4"]
          .map((q) => {
            const cnt = q === "All" ? roadmap.length : roadmap.filter((x) => x.quarter === q).length;
            return `<button class="pill-btn rm-q-btn ${roadmapQuarterFilter === q ? "active" : ""}" data-q="${q}">${q} (${cnt})</button>`;
          })
          .join("")}
      </div>

      ${
        filtered.length === 0
          ? `<div class="empty-state">${zh ? "该季度暂无规划项目。" : "No roadmap initiatives in this quarter yet."}</div>`
          : `<div class="grid-2" style="align-items:start;">
              ${filtered
                .map((r) => {
                  const stCls =
                    r.status === "Completed"
                      ? "badge-green"
                      : r.status === "Approved" || r.status === "In Progress"
                      ? "badge-blue"
                      : "badge-amber";
                  return `
                    <article class="connect-card-item" style="border-left:4px solid var(--accent-leadership);">
                      <div style="display:flex;justify-content:space-between;align-items:center;gap:0.4rem;flex-wrap:wrap;">
                        <div style="display:flex;gap:0.35rem;flex-wrap:wrap;">
                          <span class="badge badge-blue"><strong>${esc(r.plan_year)} ${esc(r.quarter)}</strong></span>
                          <span class="badge">${esc(r.category)}</span>
                          <span class="badge ${stCls}">${esc(r.status)}</span>
                        </div>
                        <strong style="font-size:0.86rem;color:var(--accent-leadership);">${fmtMoney(r.estimated_budget)}</strong>
                      </div>
                      <h4 class="serif" style="font-size:1.1rem;margin:0.15rem 0;">${esc(r.title)}</h4>
                      <div style="font-size:0.8rem;color:var(--text-muted);">
                        📅 ${r.target_date ? formatDate(r.target_date) : (zh ? "日期待定" : "Date TBC")} &bull; 👤 ${zh ? "负责协调人" : "Lead"}: <strong>${esc(r.lead_coordinator || "TBC")}</strong>
                      </div>
                      ${r.notes ? `<p style="font-size:0.84rem;color:var(--text-secondary);margin:0;">${esc(r.notes)}</p>` : ""}
                      <div style="display:flex;justify-content:space-between;align-items:center;gap:0.4rem;flex-wrap:wrap;padding-top:0.5rem;border-top:1px solid var(--border);margin-top:auto;">
                        ${
                          r.published_event_id
                            ? `<span class="badge badge-green">✓ ${zh ? "已发布到公共日历" : "On Public Calendar"}</span>`
                            : `<button class="btn btn-sm pub-rm-btn" data-id="${r.id}">📅 ${zh ? "发布到公共日历" : "Publish to Calendar"}</button>`
                        }
                        <div style="display:flex;gap:0.3rem;">
                          <button class="btn btn-sm edit-rm-btn" data-id="${r.id}">${zh ? "编辑" : "Edit"}</button>
                          <button class="btn btn-sm btn-danger del-rm-btn" data-id="${r.id}">&times;</button>
                        </div>
                      </div>
                    </article>
                  `;
                })
                .join("")}
            </div>`
      }
    </div>
  `;

  container.querySelectorAll(".rm-q-btn").forEach((b) => {
    b.addEventListener("click", () => {
      roadmapQuarterFilter = b.dataset.q;
      renderRoadmapSection(container, roadmap, people, reload);
    });
  });
  container.querySelector("#rm-print").addEventListener("click", () => window.print());
  container.querySelector("#rm-add-btn").addEventListener("click", () => showRoadmapModal(null, people, reload));
  container.querySelectorAll(".pub-rm-btn").forEach((b) => {
    b.addEventListener("click", async () => {
      const item = roadmap.find((x) => x.id === Number(b.dataset.id));
      await api(`/api/roadmap/${item.id}/publish-event`, { method: "POST", body: JSON.stringify({}) });
      toast(zh ? `已将「${item.title}」发布到公共教会日历！` : `Published "${item.title}" to Public Church Calendar!`);
      reload();
    });
  });
  container.querySelectorAll(".edit-rm-btn").forEach((b) => {
    b.addEventListener("click", () => {
      const item = roadmap.find((x) => x.id === Number(b.dataset.id));
      showRoadmapModal(item, people, reload);
    });
  });
  container.querySelectorAll(".del-rm-btn").forEach((b) => {
    b.addEventListener("click", async () => {
      if (!confirm(zh ? "确定删除这个季度规划项目？" : "Delete this roadmap initiative?")) return;
      await api(`/api/roadmap/${b.dataset.id}`, { method: "DELETE" });
      toast(zh ? "已删除" : "Roadmap initiative removed");
      reload();
    });
  });
}

function showRoadmapModal(existing, people, onDone) {
  const zh = getLang() === "zh";
  const dirNames = Array.from(new Set(["Pastor Chris Guo", ...(people || []).map((p) => p.full_name)]));
  openModal(
    existing ? (zh ? "编辑年度规划项目" : "Edit Ministry Roadmap Initiative") : (zh ? "添加季度事工 / 布道计划" : "Add Annual Roadmap Initiative"),
    `
      <datalist id="rm-dir-names">${dirNames.map((n) => `<option value="${esc(n)}"></option>`).join("")}</datalist>
      <form id="rm-form">
        <div class="form-group">
          <label>${zh ? "活动 / 事工名称" : "Initiative Title"} *</label>
          <input class="form-control" name="title" required value="${esc(existing?.title || "")}" placeholder="e.g., Spring Bible Prophecy & Hope Series" />
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "年份" : "Plan Year"}</label>
            <input class="form-control" name="plan_year" value="${esc(existing?.plan_year || "2027")}" />
          </div>
          <div class="form-group">
            <label>${zh ? "季度" : "Quarter"}</label>
            <select class="form-control" name="quarter">
              ${["Q1", "Q2", "Q3", "Q4"].map((q) => `<option value="${q}" ${(existing?.quarter || "Q1") === q ? "selected" : ""}>${q}</option>`).join("")}
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "类别" : "Category"}</label>
            <select class="form-control" name="category">
              ${["Evangelism", "Outreach", "Prayer", "Sabbath", "Youth", "Fellowship", "Leadership"]
                .map((c) => `<option value="${c}" ${(existing?.category || "Evangelism") === c ? "selected" : ""}>${c}</option>`)
                .join("")}
            </select>
          </div>
          <div class="form-group">
            <label>${zh ? "目标日期" : "Target Date"}</label>
            <input type="date" class="form-control" name="target_date" value="${esc(existing?.target_date || "2027-03-15")}" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "负责协调人" : "Lead Coordinator"}</label>
            <input class="form-control" name="lead_coordinator" list="rm-dir-names" value="${esc(existing?.lead_coordinator || state.user?.name || "")}" />
          </div>
          <div class="form-group">
            <label>${zh ? "预估预算 (AUD)" : "Estimated Budget (AUD)"}</label>
            <input type="number" step="50" min="0" class="form-control" name="estimated_budget" value="${existing ? existing.estimated_budget : 500}" />
          </div>
        </div>
        <div class="form-group">
          <label>${zh ? "状态" : "Approval Status"}</label>
          <select class="form-control" name="status">
            ${["Planned", "Approved", "In Progress", "Completed"]
              .map((s) => `<option value="${s}" ${(existing?.status || "Planned") === s ? "selected" : ""}>${s}</option>`)
              .join("")}
          </select>
        </div>
        <div class="form-group">
          <label>${zh ? "计划详情与所需资源" : "Plan Notes & Ministry Needs"}</label>
          <textarea class="form-control" name="notes" rows="2" placeholder="Guest speaker, Care Group involvement, outreach flyers...">${esc(existing?.notes || "")}</textarea>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">${zh ? "取消" : "Cancel"}</button>
          <button type="submit" class="btn btn-leadership">${existing ? (zh ? "保存修改" : "Save Changes") : (zh ? "加入路线图" : "Add to Roadmap")}</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelector("#rm-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = Object.fromEntries(new FormData(e.target).entries());
        try {
          if (existing) {
            await api(`/api/roadmap/${existing.id}`, { method: "PUT", body: JSON.stringify(payload) });
            toast(zh ? "规划已更新" : "Roadmap initiative updated");
          } else {
            await api("/api/roadmap", { method: "POST", body: JSON.stringify(payload) });
            toast(zh ? "已添加到年度规划路线图" : "Added to annual roadmap!");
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

// ============================================================
// 4. ROOM BOOKINGS (WITH OVERLAP GUARD) + KEYS & EQUIPMENT
// ============================================================
export function renderFacilitiesTab(container, facData, people, reload) {
  const zh = getLang() === "zh";
  const bookings = facData.bookings || [];
  const assets = facData.assets || [];
  const rooms = Array.from(new Set(["Main Sanctuary", "Youth Loft / Hall", "Fellowship Kitchen & Courtyard", "Prayer Room", ...bookings.map((b) => b.room_name)]));
  const filteredBookings = bookings.filter((b) => roomFilter === "All" || b.room_name === roomFilter);
  const assetCats = ["All", "Keys", "Audio / Visual", "Communion & Worship", "Kitchen & Hospitality", "Facilities"];
  const filteredAssets = assets.filter((a) => assetCatFilter === "All" || a.category === assetCatFilter);
  const attnAssets = assets.filter((a) => a.condition === "Needs Attention").length;

  container.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:1.15rem;">
      <!-- Room Bookings Card -->
      <div class="card">
        <div class="toolbar" style="margin-bottom:0.95rem;">
          <div>
            <h3 class="serif" style="font-size:1.22rem;">🏛️ ${zh ? "教会场地与教室预约（自动防冲突）" : "Church Room & Facility Bookings (Auto Conflict Check)"}</h3>
            <span style="font-size:0.82rem;color:var(--text-muted);">${zh ? "预约大堂、青年活动室、厨房与祷告室，系统自动拦截同一时段的重复预订" : "Reserve Sanctuary, Youth Loft, Kitchen & Prayer Room — overlapping bookings are blocked automatically"}</span>
          </div>
          <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
            <select class="form-control" id="fac-room-filter" style="width:auto;max-width:220px;">
              <option value="All">${zh ? "所有场地" : "All Rooms"} (${bookings.length})</option>
              ${rooms.map((r) => `<option value="${esc(r)}" ${roomFilter === r ? "selected" : ""}>${esc(r)}</option>`).join("")}
            </select>
            <button class="btn btn-leadership btn-sm" id="fac-add-booking">+ ${zh ? "预约场地" : "Reserve Room"}</button>
          </div>
        </div>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>${zh ? "日期与时段" : "Date & Time"}</th>
                <th>${zh ? "预约场地" : "Room"}</th>
                <th>${zh ? "用途与事工" : "Purpose & Ministry"}</th>
                <th>${zh ? "预约人" : "Booked By"}</th>
                <th>${zh ? "备注" : "Notes"}</th>
                <th style="text-align:right;">${zh ? "操作" : "Actions"}</th>
              </tr>
            </thead>
            <tbody>
              ${
                filteredBookings.length === 0
                  ? `<tr><td colspan="6" style="text-align:center;padding:1.8rem;color:var(--text-muted);">${zh ? "暂无场地预约记录。" : "No room bookings for this selection."}</td></tr>`
                  : filteredBookings
                      .map(
                        (b) => `
                        <tr>
                          <td style="white-space:nowrap;">
                            <strong>${formatDate(b.booking_date)}</strong>
                            <div style="font-size:0.8rem;color:var(--accent-leadership);font-weight:600;">${esc(b.start_time)} – ${esc(b.end_time)}</div>
                          </td>
                          <td><span class="badge badge-blue">📍 ${esc(b.room_name)}</span></td>
                          <td>
                            <strong>${esc(b.purpose)}</strong>
                            ${b.ministry ? `<div style="font-size:0.78rem;color:var(--text-muted);">${esc(b.ministry)}</div>` : ""}
                          </td>
                          <td style="font-size:0.83rem;">${esc(b.booked_by || "—")}</td>
                          <td style="font-size:0.81rem;color:var(--text-secondary);">${esc(b.notes || "—")}</td>
                          <td style="text-align:right;white-space:nowrap;">
                            <button class="btn btn-sm edit-bk-btn" data-id="${b.id}">${zh ? "编辑" : "Edit"}</button>
                            <button class="btn btn-sm btn-danger del-bk-btn" data-id="${b.id}">&times;</button>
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

      <!-- Church Keys & Equipment Register -->
      <div class="card">
        <div class="toolbar" style="margin-bottom:0.95rem;">
          <div>
            <h3 class="serif" style="font-size:1.22rem;">🔑 ${zh ? "教会钥匙、音控与设备登记簿" : "Church Keys & Equipment Register"}</h3>
            <span style="font-size:0.82rem;color:var(--text-muted);">
              ${zh ? `清晰追踪谁持有教会大门钥匙、无线麦克风、投影设备与圣餐器具（${attnAssets} 项需维护）` : `Track key holders, wireless mics, projector gear, communion supplies & maintenance (${attnAssets} needs attention)`}
            </span>
          </div>
          <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
            <button class="btn btn-sm" id="fac-print">🖨 ${zh ? "打印清单" : "Print"}</button>
            <button class="btn btn-leadership btn-sm" id="fac-add-asset">+ ${zh ? "登记钥匙 / 设备" : "Register Key / Asset"}</button>
          </div>
        </div>

        <div class="pill-bar" style="margin-bottom:0.95rem;">
          ${assetCats
            .map((cat) => {
              const cnt = cat === "All" ? assets.length : assets.filter((a) => a.category === cat).length;
              return `<button class="pill-btn asset-cat-btn ${assetCatFilter === cat ? "active" : ""}" data-cat="${esc(cat)}">${esc(cat)} (${cnt})</button>`;
            })
            .join("")}
        </div>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>${zh ? "钥匙 / 设备名称" : "Key / Equipment Item"}</th>
                <th>${zh ? "类别" : "Category"}</th>
                <th>${zh ? "当前持有人 / 负责人" : "Assigned Holder"}</th>
                <th>${zh ? "存放位置" : "Storage Location"}</th>
                <th>${zh ? "状态" : "Condition"}</th>
                <th>${zh ? "备注" : "Notes"}</th>
                <th style="text-align:right;">${zh ? "操作" : "Actions"}</th>
              </tr>
            </thead>
            <tbody>
              ${
                filteredAssets.length === 0
                  ? `<tr><td colspan="7" style="text-align:center;padding:1.8rem;color:var(--text-muted);">${zh ? "暂无符合条件的设备或钥匙记录。" : "No matching keys or assets."}</td></tr>`
                  : filteredAssets
                      .map((a) => {
                        const condCls = a.condition === "Good" ? "badge-green" : a.condition === "Checked Out" ? "badge-blue" : "badge-amber";
                        return `
                          <tr>
                            <td><strong>${esc(a.item_name)}</strong></td>
                            <td><span class="badge">${esc(a.category)}</span></td>
                            <td>${esc(a.holder_name || "—")}</td>
                            <td style="font-size:0.82rem;color:var(--text-secondary);">${esc(a.location || "—")}</td>
                            <td><span class="badge ${condCls}">${a.condition === "Needs Attention" ? "⚠️ " : ""}${esc(a.condition)}</span></td>
                            <td style="font-size:0.81rem;color:var(--text-secondary);">${esc(a.notes || "—")}</td>
                            <td style="text-align:right;white-space:nowrap;">
                              <button class="btn btn-sm edit-as-btn" data-id="${a.id}">${zh ? "编辑" : "Edit"}</button>
                              <button class="btn btn-sm btn-danger del-as-btn" data-id="${a.id}">&times;</button>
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
    </div>
  `;

  container.querySelector("#fac-room-filter").addEventListener("change", (e) => {
    roomFilter = e.target.value;
    renderFacilitiesTab(container, facData, people, reload);
  });
  container.querySelectorAll(".asset-cat-btn").forEach((b) => {
    b.addEventListener("click", () => {
      assetCatFilter = b.dataset.cat;
      renderFacilitiesTab(container, facData, people, reload);
    });
  });
  container.querySelector("#fac-print").addEventListener("click", () => window.print());
  container.querySelector("#fac-add-booking").addEventListener("click", () => showRoomBookingModal(null, rooms, people, reload));
  container.querySelectorAll(".edit-bk-btn").forEach((b) => {
    b.addEventListener("click", () => {
      const bk = bookings.find((x) => x.id === Number(b.dataset.id));
      showRoomBookingModal(bk, rooms, people, reload);
    });
  });
  container.querySelectorAll(".del-bk-btn").forEach((b) => {
    b.addEventListener("click", async () => {
      if (!confirm(zh ? "确定取消此场地预约？" : "Cancel this room booking?")) return;
      await api(`/api/room-bookings/${b.dataset.id}`, { method: "DELETE" });
      toast(zh ? "场地预约已取消" : "Room booking cancelled");
      reload();
    });
  });

  container.querySelector("#fac-add-asset").addEventListener("click", () => showAssetModal(null, people, reload));
  container.querySelectorAll(".edit-as-btn").forEach((b) => {
    b.addEventListener("click", () => {
      const a = assets.find((x) => x.id === Number(b.dataset.id));
      showAssetModal(a, people, reload);
    });
  });
  container.querySelectorAll(".del-as-btn").forEach((b) => {
    b.addEventListener("click", async () => {
      if (!confirm(zh ? "确定删除这条钥匙/设备记录？" : "Delete this key/equipment entry?")) return;
      await api(`/api/assets/${b.dataset.id}`, { method: "DELETE" });
      toast(zh ? "记录已删除" : "Asset record removed");
      reload();
    });
  });
}

function showRoomBookingModal(existing, rooms, people, onDone) {
  const zh = getLang() === "zh";
  const dirNames = Array.from(new Set(["Pastor Chris Guo", ...(people || []).map((p) => p.full_name)]));
  openModal(
    existing ? (zh ? "编辑场地预约" : "Edit Room Booking") : (zh ? "预约教会场地" : "Reserve Church Room"),
    `
      <datalist id="bk-rooms">${rooms.map((r) => `<option value="${esc(r)}"></option>`).join("")}</datalist>
      <datalist id="bk-people">${dirNames.map((n) => `<option value="${esc(n)}"></option>`).join("")}</datalist>
      <form id="bk-form">
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "选择场地" : "Room / Space"} *</label>
            <input class="form-control" name="room_name" list="bk-rooms" required value="${esc(existing?.room_name || "Main Sanctuary")}" />
          </div>
          <div class="form-group">
            <label>${zh ? "日期" : "Date"} *</label>
            <input type="date" class="form-control" name="booking_date" required value="${esc(existing?.booking_date || todayISO())}" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "开始时间" : "Start Time"} *</label>
            <input type="time" class="form-control" name="start_time" required value="${esc(existing?.start_time || "14:00")}" />
          </div>
          <div class="form-group">
            <label>${zh ? "结束时间" : "End Time"} *</label>
            <input type="time" class="form-control" name="end_time" required value="${esc(existing?.end_time || "16:00")}" />
          </div>
        </div>
        <div class="form-group">
          <label>${zh ? "预约用途" : "Purpose / Event"} *</label>
          <input class="form-control" name="purpose" required value="${esc(existing?.purpose || "")}" placeholder="e.g., Choir Rehearsal / Youth Bible Study" />
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "所属事工" : "Ministry"}</label>
            <input class="form-control" name="ministry" value="${esc(existing?.ministry || "")}" placeholder="e.g., Worship, Youth, Care Group" />
          </div>
          <div class="form-group">
            <label>${zh ? "预约负责人" : "Booked By"}</label>
            <input class="form-control" name="booked_by" list="bk-people" value="${esc(existing?.booked_by || state.user?.name || "")}" />
          </div>
        </div>
        <div class="form-group">
          <label>${zh ? "设备 / 空调 / 备注" : "Setup & AV Notes"}</label>
          <input class="form-control" name="notes" value="${esc(existing?.notes || "")}" placeholder="e.g., Needs wireless mic & chairs..." />
        </div>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">${zh ? "取消" : "Cancel"}</button>
          <button type="submit" class="btn btn-leadership">${existing ? (zh ? "保存修改" : "Save Booking") : (zh ? "确认预约" : "Reserve Room")}</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelector("#bk-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = Object.fromEntries(new FormData(e.target).entries());
        try {
          if (existing) {
            await api(`/api/room-bookings/${existing.id}`, { method: "PUT", body: JSON.stringify(payload) });
            toast(zh ? "场地预约已更新" : "Room booking updated");
          } else {
            await api("/api/room-bookings", { method: "POST", body: JSON.stringify(payload) });
            toast(zh ? "场地预约成功！" : "Room reserved!");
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

function showAssetModal(existing, people, onDone) {
  const zh = getLang() === "zh";
  const dirNames = Array.from(new Set(["Pastor Chris Guo", ...(people || []).map((p) => p.full_name)]));
  openModal(
    existing ? (zh ? "编辑钥匙 / 设备记录" : "Edit Key / Equipment Entry") : (zh ? "登记钥匙或教会设备" : "Register Church Key or Asset"),
    `
      <datalist id="as-people">${dirNames.map((n) => `<option value="${esc(n)}"></option>`).join("")}</datalist>
      <form id="as-form">
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "钥匙 / 设备名称" : "Item / Key Name"} *</label>
            <input class="form-control" name="item_name" required value="${esc(existing?.item_name || "")}" placeholder="e.g., Main Sanctuary Key Set #3" />
          </div>
          <div class="form-group">
            <label>${zh ? "类别" : "Category"}</label>
            <select class="form-control" name="category">
              ${["Keys", "Audio / Visual", "Communion & Worship", "Kitchen & Hospitality", "Facilities"]
                .map((c) => `<option value="${c}" ${(existing?.category || "Keys") === c ? "selected" : ""}>${c}</option>`)
                .join("")}
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "当前持有人 / 负责人" : "Assigned Holder"}</label>
            <input class="form-control" name="holder_name" list="as-people" value="${esc(existing?.holder_name || "")}" />
          </div>
          <div class="form-group">
            <label>${zh ? "状态" : "Condition / Status"}</label>
            <select class="form-control" name="condition">
              ${["Good", "Checked Out", "Needs Attention"]
                .map((c) => `<option value="${c}" ${(existing?.condition || "Good") === c ? "selected" : ""}>${c}</option>`)
                .join("")}
            </select>
          </div>
        </div>
        <div class="form-group">
          <label>${zh ? "存放位置" : "Storage Location"}</label>
          <input class="form-control" name="location" value="${esc(existing?.location || "")}" placeholder="e.g., Sanctuary AV Cabinet / With Head Elder" />
        </div>
        <div class="form-group">
          <label>${zh ? "维护 / 交接备注" : "Maintenance / Handover Notes"}</label>
          <input class="form-control" name="notes" value="${esc(existing?.notes || "")}" placeholder="Serial #, spare batteries, doors opened..." />
        </div>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">${zh ? "取消" : "Cancel"}</button>
          <button type="submit" class="btn btn-leadership">${existing ? (zh ? "保存修改" : "Save Changes") : (zh ? "登记入册" : "Register Item")}</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelector("#as-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = Object.fromEntries(new FormData(e.target).entries());
        try {
          if (existing) {
            await api(`/api/assets/${existing.id}`, { method: "PUT", body: JSON.stringify(payload) });
            toast(zh ? "设备记录已更新" : "Asset updated");
          } else {
            await api("/api/assets", { method: "POST", body: JSON.stringify(payload) });
            toast(zh ? "已登记钥匙/设备" : "Key / asset registered!");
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


// ============================================================
// 5. PERSONAL MINISTRY LIST (Synced with Personal Place -> Bible Study Friends)
// ============================================================
let pmStatusFilter = "All";
let pmDisciplerFilter = "All";
let pmSearch = "";

function pmInitials(name) {
  const clean = (name || "").replace(/^(Pastor|Elder|Dr\.)\s+/i, "").trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

function parseLessonProgress(lessonStr, status) {
  if (status === "Completed") return { pct: 100, label: "100%" };
  const s = (lessonStr || "").trim();
  const ofMatch = s.match(/(\d+)\s*(?:of|\/)\s*(\d+)/i);
  if (ofMatch) {
    const cur = Number(ofMatch[1]);
    const tot = Math.max(1, Number(ofMatch[2]));
    const pct = Math.min(100, Math.round((cur / tot) * 100));
    return { pct, label: `${cur}/${tot}` };
  }
  const numMatch = s.match(/(?:lesson|study|第)\s*(\d+)/i);
  if (numMatch) {
    const cur = Number(numMatch[1]);
    const pct = Math.min(100, Math.round((cur / 10) * 100));
    return { pct, label: `${cur}/10` };
  }
  if (status === "Baptism Prep") return { pct: 85, label: "85%" };
  return { pct: 20, label: "" };
}

export function renderPersonalMinistryTab(container, pmData, people, reload) {
  const zh = getLang() === "zh";
  const studies = pmData?.studies || [];
  const disciplers = pmData?.disciplers || [];

  const baptismCount = studies.filter((s) => s.status === "Baptism Prep").length;
  const activeCount = studies.filter((s) => s.status === "Active").length;
  const uniqueDisciplers = new Set(studies.map((s) => s.discipler_name).filter(Boolean)).size;

  const q = pmSearch.trim().toLowerCase();
  const filtered = studies.filter((s) => {
    if (pmStatusFilter !== "All" && s.status !== pmStatusFilter) return false;
    if (pmDisciplerFilter !== "All" && String(s.user_id) !== String(pmDisciplerFilter)) return false;
    if (!q) return true;
    return [s.friend_name, s.discipler_name, s.current_lesson, s.meeting_schedule, s.questions_notes, s.prayer_focus, s.status]
      .join(" ")
      .toLowerCase()
      .includes(q);
  });

  const statuses = ["All", "Baptism Prep", "Active", "Completed", "Paused"];

  container.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:1.1rem;">
      <div class="card">
        <div class="toolbar" style="margin-bottom:0.9rem;">
          <div>
            <h3 class="serif" style="font-size:1.25rem;">${zh ? "个人布道名单 — 查经配对与进度总览" : "Personal Ministry List — Bible Study Friends & Progress"}</h3>
            <span style="font-size:0.83rem;color:var(--text-muted);">
              ${zh ? `与个人空间「查经朋友」实时双向同步（共 ${studies.length} 组查经 • ${baptismCount} 位洗礼预备 • ${activeCount} 组进行中 • ${uniqueDisciplers} 位同工/会友带领）` : `Live two-way sync with Personal Place "Bible Study Friends" (${studies.length} studies • ${baptismCount} Baptism Prep • ${activeCount} Active • ${uniqueDisciplers} disciplers)`}
            </span>
          </div>
          <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
            <button class="btn btn-sm" id="pm-print">${zh ? "打印名单" : "Print"}</button>
            <button class="btn btn-sm" id="pm-export-csv">${zh ? "导出 CSV" : "Export CSV"}</button>
            <button class="btn btn-leadership btn-sm" id="pm-add-btn">+ ${zh ? "安排 / 登记查经" : "Assign Bible Study"}</button>
          </div>
        </div>

        <div class="toolbar" style="margin-bottom:1rem;gap:0.65rem;">
          <div class="segmented-bar" style="margin-bottom:0;">
            ${statuses
              .map((st) => {
                const cnt = st === "All" ? studies.length : studies.filter((s) => s.status === st).length;
                return `<button class="seg-btn pm-st-btn ${pmStatusFilter === st ? "active" : ""}" data-st="${esc(st)}">${esc(st)} (${cnt})</button>`;
              })
              .join("")}
          </div>
          <div style="display:flex;gap:0.45rem;flex-wrap:wrap;align-items:center;">
            <select class="form-control" id="pm-disc-filter" style="width:auto;max-width:210px;">
              <option value="All">${zh ? "所有带查经会友" : "All Studying Members"}</option>
              ${disciplers
                .map((u) => `<option value="${u.id}" ${String(pmDisciplerFilter) === String(u.id) ? "selected" : ""}>${esc(u.name)}</option>`)
                .join("")}
            </select>
            <input type="search" id="pm-search" class="search-input" placeholder="${zh ? "搜索慕道友、同工、课程..." : "Search seeker, member, lesson..."}" value="${esc(pmSearch)}" />
          </div>
        </div>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>${zh ? "慕道友 / 查经朋友" : "Seeker / Bible Study Friend"}</th>
                <th>${zh ? "带领查经同工 / 会友" : "Studying With (Member)"}</th>
                <th>${zh ? "课程进度、笔记与代祷" : "Lesson, Progress & Notes"}</th>
                <th>${zh ? "状态" : "Status"}</th>
                <th style="text-align:right;">${zh ? "操作" : "Actions"}</th>
              </tr>
            </thead>
            <tbody>
              ${
                filtered.length === 0
                  ? `<tr><td colspan="5" style="text-align:center;padding:2rem;color:var(--text-muted);">${zh ? "暂无符合条件的查经记录。" : "No Bible study pairs match this filter."}</td></tr>`
                  : filtered
                      .map((s) => {
                        const prog = parseLessonProgress(s.current_lesson, s.status);
                        const stBadge =
                          s.status === "Baptism Prep"
                            ? "badge-plum"
                            : s.status === "Active"
                            ? "badge-green"
                            : s.status === "Completed"
                            ? "badge-blue"
                            : "badge-amber";
                        const seekerAvCls = s.status === "Baptism Prep" ? "av-plum" : "av-amber";
                        const discAvCls = s.discipler_role === "pastor" || s.discipler_role === "elder" ? "av-plum" : "av-blue";
                        return `
                          <tr>
                            <td style="min-width:170px;">
                              <div class="person-cell">
                                <span class="mini-avatar ${seekerAvCls}">${esc(pmInitials(s.friend_name))}</span>
                                <div>
                                  <strong>${esc(s.friend_name)}</strong>
                                  ${s.meeting_schedule ? `<div style="font-size:0.78rem;color:var(--text-muted);">${esc(s.meeting_schedule)}</div>` : ""}
                                </div>
                              </div>
                            </td>
                            <td style="min-width:160px;">
                              <div class="person-cell">
                                <span class="mini-avatar ${discAvCls}">${esc(s.discipler_initials || pmInitials(s.discipler_name))}</span>
                                <div>
                                  <strong>${esc(s.discipler_name || "Unassigned")}</strong>
                                  ${s.discipler_position ? `<div style="font-size:0.76rem;color:var(--text-muted);">${esc(s.discipler_position)}</div>` : ""}
                                </div>
                              </div>
                            </td>
                            <td style="min-width:240px;">
                              <div style="font-size:0.84rem;font-weight:600;margin-bottom:4px;">${esc(s.current_lesson || "Lesson 1")}</div>
                              <div style="display:flex;align-items:center;gap:0.45rem;max-width:260px;">
                                <div class="budget-bar-track" style="height:7px;flex:1;">
                                  <div class="budget-bar-fill" style="width:${prog.pct}%;background:${s.status === "Baptism Prep" ? "var(--accent-pastoral)" : "var(--cong-accent)"};"></div>
                                </div>
                                ${prog.label ? `<span style="font-size:0.73rem;color:var(--text-muted);font-weight:600;white-space:nowrap;">${esc(prog.label)}</span>` : ""}
                              </div>
                              ${s.questions_notes ? `<div style="font-size:0.78rem;color:var(--text-secondary);margin-top:5px;line-height:1.4;">${esc(s.questions_notes)}</div>` : ""}
                              ${s.prayer_focus ? `<div style="font-size:0.77rem;color:var(--accent-personal);margin-top:3px;line-height:1.35;">🙏 ${esc(s.prayer_focus)}</div>` : ""}
                            </td>
                            <td style="white-space:nowrap;">
                              <span class="badge ${stBadge}">${esc(s.status)}</span>
                              <div style="font-size:0.73rem;color:var(--text-muted);margin-top:3px;">${formatDate(s.updated_at)}</div>
                            </td>
                            <td style="text-align:right;white-space:nowrap;">
                              <button class="btn btn-sm edit-pm-btn" data-id="${s.id}">${zh ? "更新进度" : "Update"}</button>
                              <button class="btn btn-sm btn-danger del-pm-btn" data-id="${s.id}">&times;</button>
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
    </div>
  `;

  container.querySelectorAll(".pm-st-btn").forEach((b) => {
    b.addEventListener("click", () => {
      pmStatusFilter = b.dataset.st;
      renderPersonalMinistryTab(container, pmData, people, reload);
    });
  });

  container.querySelector("#pm-disc-filter").addEventListener("change", (e) => {
    pmDisciplerFilter = e.target.value;
    renderPersonalMinistryTab(container, pmData, people, reload);
  });

  const searchEl = container.querySelector("#pm-search");
  searchEl.addEventListener("input", (e) => {
    pmSearch = e.target.value;
    renderPersonalMinistryTab(container, pmData, people, reload);
    const next = container.querySelector("#pm-search");
    next.focus();
    next.setSelectionRange(pmSearch.length, pmSearch.length);
  });

  container.querySelector("#pm-print").addEventListener("click", () => window.print());
  container.querySelector("#pm-export-csv").addEventListener("click", () =>
    downloadCsv("/api/export/personal-ministry", `gateway_${state.congregation}_personal_ministry_list.csv`)
  );
  container.querySelector("#pm-add-btn").addEventListener("click", () => showPersonalMinistryModal(null, disciplers, people, reload));
  container.querySelectorAll(".edit-pm-btn").forEach((b) => {
    b.addEventListener("click", () => {
      const s = studies.find((x) => x.id === Number(b.dataset.id));
      showPersonalMinistryModal(s, disciplers, people, reload);
    });
  });
  container.querySelectorAll(".del-pm-btn").forEach((b) => {
    b.addEventListener("click", async () => {
      if (!confirm(zh ? "确定移除这条查经配对记录？（也将同步从该会友的个人空间移除）" : "Remove this Bible study record? (Also removes it from that member's Personal Place)")) return;
      await api(`/api/leadership/personal-ministry/${b.dataset.id}`, { method: "DELETE" });
      toast(zh ? "查经记录已移除" : "Bible study removed");
      reload();
    });
  });
}

function showPersonalMinistryModal(existing, disciplers, people, onDone) {
  const zh = getLang() === "zh";
  const seekerNames = Array.from(new Set((people || []).map((p) => p.full_name)));
  openModal(
    existing ? `${zh ? "更新查经进度" : "Update Bible Study Progress"} — ${existing.friend_name}` : (zh ? "安排新的个人布道查经配对" : "Assign Bible Study Pair"),
    `
      <datalist id="pm-seeker-list">${seekerNames.map((n) => `<option value="${esc(n)}"></option>`).join("")}</datalist>
      <form id="pm-form">
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "慕道友 / 查经朋友姓名" : "Seeker / Bible Study Friend"} *</label>
            <input class="form-control" name="friend_name" list="pm-seeker-list" required value="${esc(existing?.friend_name || "")}" placeholder="e.g., Elena Kowalski" />
          </div>
          <div class="form-group">
            <label>${zh ? "带领查经会友（同步到其个人空间）" : "Studying With (Syncs to Their Personal Place)"} *</label>
            <select class="form-control" name="user_id" required>
              ${disciplers
                .map(
                  (u) =>
                    `<option value="${u.id}" ${(existing?.user_id || state.user?.id) === u.id ? "selected" : ""}>${esc(u.name)}${u.position ? ` (${esc(u.position)})` : ""}</option>`
                )
                .join("")}
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "当前课程与进度" : "Current Lesson / Progress"}</label>
            <input class="form-control" name="current_lesson" value="${esc(existing?.current_lesson || "Lesson 1 of 10: Can We Trust the Bible?")}" placeholder="e.g., Lesson 4 of 10: Cross & Grace" />
          </div>
          <div class="form-group">
            <label>${zh ? "状态" : "Status"}</label>
            <select class="form-control" name="status">
              ${["Active", "Baptism Prep", "Completed", "Paused"]
                .map((st) => `<option value="${st}" ${(existing?.status || "Active") === st ? "selected" : ""}>${st}</option>`)
                .join("")}
            </select>
          </div>
        </div>
        <div class="form-group">
          <label>${zh ? "查经时间与地点" : "Meeting Schedule & Location"}</label>
          <input class="form-control" name="meeting_schedule" value="${esc(existing?.meeting_schedule || "")}" placeholder="e.g., Thursdays 7:00 PM at Café or Zoom" />
        </div>
        <div class="form-group">
          <label>${zh ? "查经进展 / 慕道友问题" : "Study Notes & Questions"}</label>
          <textarea class="form-control" name="questions_notes" rows="2" placeholder="Topics discussed, openness to Sabbath/baptism...">${esc(existing?.questions_notes || "")}</textarea>
        </div>
        <div class="form-group">
          <label>${zh ? "代祷重点" : "Prayer Focus"}</label>
          <input class="form-control" name="prayer_focus" value="${esc(existing?.prayer_focus || "")}" placeholder="Specific prayer request for this friend..." />
        </div>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">${zh ? "取消" : "Cancel"}</button>
          <button type="submit" class="btn btn-leadership">${existing ? (zh ? "保存进度" : "Save Progress") : (zh ? "确认分配查经" : "Assign Bible Study")}</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelector("#pm-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = Object.fromEntries(new FormData(e.target).entries());
        payload.user_id = Number(payload.user_id);
        try {
          if (existing) {
            await api(`/api/leadership/personal-ministry/${existing.id}`, { method: "PUT", body: JSON.stringify(payload) });
            toast(zh ? "查经进度已更新（已同步至个人空间）！" : "Bible study progress updated & synced to Personal Place!");
          } else {
            await api("/api/leadership/personal-ministry", { method: "POST", body: JSON.stringify(payload) });
            toast(zh ? "已登记查经配对并同步到该会友个人空间！" : "Bible study assigned & synced to Personal Place!");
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
