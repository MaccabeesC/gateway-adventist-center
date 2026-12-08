import {
  api,
  bindAccessGate,
  canAccessPlace,
  closeModal,
  esc,
  formatDate,
  openModal,
  renderAccessGate,
  state,
  todayISO,
  toast,
} from "./api.js";
import { getLang, t } from "./i18n.js";

export async function renderPastorOverview(root) {
  if (!canAccessPlace("overview")) {
    root.innerHTML = renderAccessGate({
      title: "Pastor & Elders Overview — Senior Leadership Only",
      description: "The multi-congregation shepherd dashboard across West, City, East, and Lighthouse is available to Pastors and Elders.",
      requiredRole: "Pastor / Elder",
    });
    bindAccessGate(root);
    return;
  }

  const zh = getLang() === "zh";
  const data = await api("/api/pastor/overview-all");
  const { totals, congregations, follow_ups, absentees } = data;
  const maxAtt = Math.max(10, ...congregations.map((c) => c.latest_attendance || 0));

  root.innerHTML = `
    <section class="space-hero theme-pastoral">
      <div>
        <div class="space-kicker kicker-pastoral">${esc(t("ov_kicker"))}</div>
        <h1>${esc(t("ov_title"))}</h1>
        <p>${esc(t("ov_desc"))}</p>
      </div>
      <div class="hero-actions">
        <button class="btn btn-pastoral" id="ov-broadcast-ann">${esc(t("btn_broadcast_ann"))}</button>
        <button class="btn" id="ov-broadcast-ev">${esc(t("btn_broadcast_ev"))}</button>
      </div>
    </section>

    <div class="stats-strip">
      <div class="stat-card">
        <div class="stat-label">${zh ? "四堂在册会友" : "Total Members (All 4)"}</div>
        <div class="stat-value">${totals.members}</div>
        <div class="stat-sub">${totals.seekers} ${zh ? "位慕道友" : "seekers"} &bull; ${totals.visitors} ${zh ? "位新访客" : "visitors"}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">${zh ? "最近安息日总出席" : "Latest Combined Attendance"}</div>
        <div class="stat-value">${totals.latest_attendance}</div>
        <div class="stat-sub">${zh ? "West + City + East + Lighthouse" : "Across all 4 congregations"}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">${zh ? "待回访总数" : "Pending Follow-ups"}</div>
        <div class="stat-value" style="color:${totals.follow_ups ? "var(--warning)" : "var(--success)"};">${totals.follow_ups}</div>
        <div class="stat-sub">${zh ? "探访与迎宾卡跟进" : "Visits & Connect Cards"}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">${zh ? "缺席关怀预警" : "Absentee Care Alerts"}</div>
        <div class="stat-value" style="color:${totals.absentees ? "var(--danger)" : "var(--success)"};">${totals.absentees}</div>
        <div class="stat-sub">${zh ? "连续2+次未出席主日" : "Missed 2+ consecutive Sabbaths"}</div>
      </div>
    </div>

    <!-- 4 Congregation Cards -->
    <div class="cong-overview-grid">
      ${congregations.map((c) => `
        <div class="card" style="border-top:4px solid ${esc(c.accent)};display:flex;flex-direction:column;gap:0.55rem;">
          <div style="display:flex;align-items:center;justify-content:space-between;">
            <h3 class="serif" style="font-size:1.18rem;">${esc(c.full_name)}</h3>
            <span class="badge">${c.latest_attendance} ${zh ? "人出席" : "att."}</span>
          </div>
          <div style="font-size:0.84rem;color:var(--text-secondary);display:grid;grid-template-columns:1fr 1fr;gap:0.35rem;">
            <div>${zh ? "会友" : "Members"}: <strong>${c.members}</strong></div>
            <div>${zh ? "慕道友" : "Seekers"}: <strong>${c.seekers}</strong></div>
            <div>${zh ? "待回访" : "Follow-ups"}: <strong style="color:${c.pending_followups ? "var(--warning)" : "inherit"};">${c.pending_followups}</strong></div>
            <div>${zh ? "缺席预警" : "Absentees"}: <strong style="color:${c.absentees ? "var(--danger)" : "inherit"};">${c.absentees}</strong></div>
          </div>
          <div style="display:flex;gap:0.35rem;flex-wrap:wrap;margin-top:auto;padding-top:0.5rem;border-top:1px solid var(--border);">
            <button class="btn btn-sm ov-open-cong" data-cong="${c.id}" data-place="public">${zh ? "公共" : "Public"}</button>
            <button class="btn btn-sm ov-open-cong" data-cong="${c.id}" data-place="leadership">${zh ? "同工" : "Leadership"}</button>
            <button class="btn btn-sm btn-pastoral ov-open-cong" data-cong="${c.id}" data-place="pastoral">${zh ? "牧养" : "Pastoral"}</button>
          </div>
        </div>
      `).join("")}
    </div>

    <!-- Attendance Comparison Bar Chart -->
    <div class="card">
      <div class="card-header" style="margin-bottom:0.4rem;">
        <div>
          <h3 class="serif" style="font-size:1.2rem;">${zh ? "四堂最新安息日出席对比" : "Latest Sabbath Attendance Across All 4 Congregations"}</h3>
          <span style="font-size:0.82rem;color:var(--text-muted);">${zh ? "含在册会友、慕道友与来宾总数" : "Total registered attendees + guests in each congregation's latest recorded service"}</span>
        </div>
      </div>
      <div class="chart-bars" style="height:165px;">
        ${congregations.map((c) => {
          const h = Math.max(14, Math.round(((c.latest_attendance || 0) / maxAtt) * 115));
          return `
            <div class="chart-col">
              <span class="chart-val">${c.latest_attendance}</span>
              <div style="width:100%;max-width:68px;height:${h}px;border-radius:8px 8px 0 0;background:${esc(c.accent)};"></div>
              <span class="chart-lbl" style="font-weight:600;color:var(--text);">${esc(c.full_name)}</span>
              <span class="chart-lbl">${c.latest_attendance_date ? formatDate(c.latest_attendance_date) : "—"}</span>
            </div>
          `;
        }).join("")}
      </div>
    </div>

    <div class="grid-2">
      <!-- Unified Follow-ups -->
      <div class="card">
        <div class="card-header">
          <h3 class="serif" style="font-size:1.18rem;">⏰ ${zh ? "四堂待回访与迎宾跟进" : "All-Congregation Priority Follow-ups"} (${follow_ups.length})</h3>
        </div>
        ${follow_ups.length === 0 ? `<div class="empty-state">${zh ? "四个堂会目前没有积压的待回访事项！" : "All follow-ups across all 4 congregations are caught up!"}</div>` : follow_ups.map((f) => `
          <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:0.65rem;padding:0.75rem 0.9rem;border:1px solid var(--border);border-left:3px solid var(--warning);border-radius:10px;background:var(--surface-subtle);margin-bottom:0.55rem;">
            <div>
              <div style="display:flex;align-items:center;gap:0.4rem;flex-wrap:wrap;margin-bottom:0.2rem;">
                <span class="badge badge-plum">${esc(f.congregation_name)}</span>
                <strong>${esc(f.person_name)}</strong>
                <span class="badge badge-amber">${esc(f.visit_type)}</span>
              </div>
              <div style="font-size:0.83rem;color:var(--text-secondary);">${esc(f.summary)}</div>
              ${f.follow_up_date ? `<div style="font-size:0.76rem;color:var(--text-muted);margin-top:0.2rem;">Target: ${formatDate(f.follow_up_date)}</div>` : ""}
            </div>
            <button class="btn btn-sm ov-jump-member" data-cong="${f.congregation}" data-pid="${f.person_id}">${zh ? "进入牧养" : "Open"} &rarr;</button>
          </div>
        `).join("")}
      </div>

      <!-- Unified Absentee Alerts -->
      <div class="card">
        <div class="card-header">
          <h3 class="serif" style="font-size:1.18rem;">🚨 ${zh ? "四堂连续缺席关怀预警" : "Absentee Care Alerts (All 4)"} (${absentees.length})</h3>
        </div>
        ${absentees.length === 0 ? `<div class="empty-state">${zh ? "近期没有连续缺席 2 次以上的会友或慕道友。" : "No active members or seekers have missed 2+ consecutive worship services."}</div>` : absentees.map((a) => `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:0.65rem;padding:0.72rem 0.9rem;border:1px solid #F0CACA;border-left:3px solid var(--danger);border-radius:10px;background:#FFF9F9;margin-bottom:0.55rem;">
            <div>
              <div style="display:flex;align-items:center;gap:0.4rem;flex-wrap:wrap;">
                <span class="badge badge-plum">${esc(a.congregation_name)}</span>
                <strong>${esc(a.full_name)}</strong>
                <span class="badge badge-red">${a.missed_services} ${zh ? "次连续缺席" : "missed"}</span>
              </div>
              <div style="font-size:0.79rem;color:var(--text-muted);margin-top:0.2rem;">
                ${esc(a.status)} ${a.phone ? `&bull; 📞 ${esc(a.phone)}` : ""} ${a.last_attended_date ? `&bull; ${zh ? "上次出席" : "Last seen"}: ${formatDate(a.last_attended_date)}` : ""}
              </div>
            </div>
            <button class="btn btn-sm ov-jump-member" data-cong="${a.congregation}" data-pid="${a.person_id}">${zh ? "立即关怀" : "Care"} &rarr;</button>
          </div>
        `).join("")}
      </div>
    </div>
  `;

  root.querySelectorAll(".ov-open-cong").forEach((btn) => {
    btn.addEventListener("click", async () => {
      state.activePlace = btn.dataset.place;
      if (state.onSwitchCongregation) {
        if (state.congregation === btn.dataset.cong) {
          await state.onNavigate(btn.dataset.place);
        } else {
          await state.onSwitchCongregation(btn.dataset.cong);
        }
      }
    });
  });

  root.querySelectorAll(".ov-jump-member").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (state.onJumpToPastoralMember) {
        state.onJumpToPastoralMember(btn.dataset.cong, Number(btn.dataset.pid));
      }
    });
  });

  root.querySelector("#ov-broadcast-ann").addEventListener("click", () => showBroadcastAnnouncementModal(() => renderPastorOverview(root)));
  root.querySelector("#ov-broadcast-ev").addEventListener("click", () => showBroadcastEventModal(() => renderPastorOverview(root)));
}

function showBroadcastAnnouncementModal(onDone) {
  const zh = getLang() === "zh";
  openModal(
    zh ? "四堂联合发布公告（West / City / East / Lighthouse）" : "Broadcast Announcement to All 4 Congregations",
    `
      <form id="bc-ann-form">
        <p style="color:var(--text-secondary);font-size:0.89rem;">${zh ? "此公告将一键同步发布到 Gateway West、City、East、Lighthouse 全部四个堂会的公共空间。" : "This announcement will be published simultaneously to Gateway West, City, East, and Lighthouse."}</p>
        <div class="form-group">
          <label>${zh ? "公告标题" : "Title"}</label>
          <input class="form-control" name="title" required placeholder="e.g., Gateway Combined Christmas Eve Candlelight Service" />
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "分类" : "Category"}</label>
            <select class="form-control" name="category">
              <option>Sabbath</option><option>Ministry</option><option>Prayer</option><option>Youth</option><option>General</option>
            </select>
          </div>
          <div class="form-group" style="justify-content:flex-end;">
            <label class="checkbox-row" style="margin-top:1.4rem;">
              <input type="checkbox" name="pinned" checked />
              ${zh ? "在四个堂会全部置顶" : "Pin to top in all 4 congregations"}
            </label>
          </div>
        </div>
        <div class="form-group">
          <label>${zh ? "公告内容" : "Announcement Message"}</label>
          <textarea class="form-control" name="body" rows="4" required></textarea>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">${zh ? "取消" : "Cancel"}</button>
          <button type="submit" class="btn btn-pastoral">🌐 ${zh ? "同步发布至全部四堂" : "Publish to All 4 Congregations"}</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelector("#bc-ann-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        try {
          await api("/api/announcements", {
            method: "POST",
            body: JSON.stringify({
              title: fd.get("title"),
              category: fd.get("category"),
              pinned: fd.get("pinned") === "on",
              body: fd.get("body"),
              broadcast_all: true,
            }),
          });
          toast(zh ? "已成功同步发布至全部 4 个堂会！" : "Published to all 4 Gateway congregations!");
          closeModal();
          onDone();
        } catch (err) {
          toast(err.message, "error");
        }
      });
    }
  );
}

function showBroadcastEventModal(onDone) {
  const zh = getLang() === "zh";
  openModal(
    zh ? "四堂联合添加日历活动" : "Broadcast Calendar Event to All 4 Congregations",
    `
      <form id="bc-ev-form">
        <div class="form-group">
          <label>${zh ? "活动标题" : "Event Title"}</label>
          <input class="form-control" name="title" required placeholder="e.g., Gateway Combined Baptismal Sabbath" />
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "日期" : "Date"}</label>
            <input type="date" class="form-control" name="event_date" required value="${todayISO()}" />
          </div>
          <div class="form-group">
            <label>${zh ? "分类" : "Category"}</label>
            <select class="form-control" name="category">
              <option>Sabbath</option><option>Outreach</option><option>Fellowship</option><option>Prayer</option><option>Youth</option>
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "开始时间" : "Start Time"}</label>
            <input type="time" class="form-control" name="start_time" value="10:30" />
          </div>
          <div class="form-group">
            <label>${zh ? "地点" : "Location"}</label>
            <input class="form-control" name="location" value="Gateway Adventist Center Main Hall" />
          </div>
        </div>
        <div class="form-group">
          <label>${zh ? "活动说明" : "Description"}</label>
          <textarea class="form-control" name="description" rows="3"></textarea>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">${zh ? "取消" : "Cancel"}</button>
          <button type="submit" class="btn btn-pastoral">🌐 ${zh ? "同步添加至全部四堂日历" : "Add to All 4 Calendars"}</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelector("#bc-ev-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = Object.fromEntries(new FormData(e.target).entries());
        payload.broadcast_all = true;
        try {
          await api("/api/events", { method: "POST", body: JSON.stringify(payload) });
          toast(zh ? "已同步添加至全部 4 个堂会日历！" : "Event added to all 4 congregation calendars!");
          closeModal();
          onDone();
        } catch (err) {
          toast(err.message, "error");
        }
      });
    }
  );
}
