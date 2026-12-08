import {
  api,
  bindAccessGate,
  canAccessDirectoryClerk,
  canAccessPlace,
  closeModal,
  downloadCsv,
  esc,
  formatDate,
  hasAnyRole,
  heroBannerAttrs,
  openModal,
  openSpaceBannerModal,
  renderAccessGate,
  state,
  todayISO,
  toast,
} from "./api.js";
import { getLang, t } from "./i18n.js";
import {
  copyMinutesSummary,
  copySabbathReminder,
  countClearanceAlerts,
  getPositionFocusConfig,
  openQuarterlyAttendanceReport,
  renderCareGroupsTab,
  renderClearancesSection,
  renderConnectHubTab,
  renderFinancesTab,
  renderOfficersBoardSection,
  renderTransfersSection,
  showBoardAgendaModal,
} from "./leadership_extras.js";

import {
  getLeadershipSSQuarter,
  renderFacilitiesTab,
  renderPersonalMinistryTab,
  renderRoadmapSection,
  renderSabbathSchoolSection,
} from "./leadership_ops.js";

let dirSearch = "";
let dirStatusFilter = "All";
let dirSubView = "directory"; // 'directory' | 'officers' | 'transfers' | 'safechurch'
let rosterSubView = "roster"; // 'roster' | 'sabbath_school'
let attSelectedDate = "2026-12-12";
let attSelectedType = "Divine Worship";
let attEditingSessionId = null;
let attLastCong = null;
let minutesSubView = "minutes"; // 'minutes' | 'actions' | 'decisions' | 'roadmap'
let decisionSearch = "";

const LSVG = {
  users: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
  checkSq: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>`,
  calendar: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`,
  home: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>`,
  inbox: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg>`,
  dollar: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>`,
  fileText: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>`,
  key: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/></svg>`,
  clipboard: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/></svg>`,
  plus: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
  shield: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
  book: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>`,
  compass: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>`,
  award: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="7"/><polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"/></svg>`,
  zap: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
  printer: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>`,
  download: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`,
  image: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`,
  chevron: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>`,
};

function initialsOf(name) {
  const clean = (name || "").replace(/^(Pastor|Elder|Dr\.)\s+/i, "").trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

function getUpcomingMilestones(people, windowDays = 45) {
  const now = new Date();
  const baseYear = now.getFullYear();
  const todayMid = new Date(baseYear, now.getMonth(), now.getDate());
  const results = [];

  const checkDate = (person, isoDate, kind) => {
    if (!isoDate || isoDate.length < 10) return;
    const parts = isoDate.split("-");
    if (parts.length < 3) return;
    const origYear = Number(parts[0]);
    const month = Number(parts[1]) - 1;
    const day = Number(parts[2]);
    if (Number.isNaN(month) || Number.isNaN(day)) return;
    let nextOcc = new Date(baseYear, month, day);
    if (nextOcc < todayMid) nextOcc = new Date(baseYear + 1, month, day);
    const diffDays = Math.round((nextOcc - todayMid) / 86400000);
    if (diffDays >= 0 && diffDays <= windowDays) {
      const years = nextOcc.getFullYear() - origYear;
      results.push({
        person,
        kind,
        diffDays,
        dateLabel: nextOcc.toLocaleDateString("en-AU", { month: "short", day: "numeric" }),
        years: years > 0 ? years : null,
      });
    }
  };

  people.forEach((p) => {
    checkDate(p, p.birthday, "birthday");
    checkDate(p, p.baptism_date, "baptism");
  });
  return results.sort((a, b) => a.diffDays - b.diffDays);
}

function findRosterConflicts(r) {
  const fields = [
    ["Speaker", r.speaker],
    ["Host", r.elder_host],
    ["Song Leader", r.song_leader],
    ["Pianist", r.pianist],
    ["AV Tech", r.av_tech],
    ["Deacons", r.deacons],
    ["Children's Story", r.childrens_story],
    ["Hospitality", r.hospitality],
  ];
  const seen = new Map();
  fields.forEach(([role, val]) => {
    const clean = (val || "").trim();
    if (!clean || clean === "—") return;
    // Ignore obvious group labels like "Choir Ensemble" or "Team"
    const key = clean.toLowerCase();
    if (key.includes("team") || key.includes("ensemble") || key.includes("families") || key.includes("household")) return;
    if (!seen.has(key)) seen.set(key, { name: clean, roles: [] });
    seen.get(key).roles.push(role);
  });
  return Array.from(seen.values()).filter((x) => x.roles.length > 1);
}

function isDecisionOverdue(d) {
  if (!d || d.status === "Completed" || !d.due_date) return false;
  return d.due_date < todayISO();
}

export async function renderLeadershipPlace(root) {
  if (!canAccessPlace("leadership")) {
    root.innerHTML = renderAccessGate({
      title: "Leadership Place — Leaders Only",
      description: "The church directory, secretary attendance records, duty roster, connect inbox, finances, and leadership board minutes are only available to church leaders.",
      requiredRole: "Leader",
      suggestedUserId: 3,
      suggestedLabel: "David Tan (Church Leader / Secretary)",
    });
    bindAccessGate(root);
    return;
  }

  const canSeeDirClerk = canAccessDirectoryClerk();
  let tab = state.subTabs.leadership || (canSeeDirClerk ? "directory" : "attendance");
  if (tab === "directory" && !canSeeDirClerk) {
    const pos = (state.user?.position || "").toLowerCase();
    tab = pos.includes("treasur")
      ? "finances"
      : pos.includes("care")
      ? "caregroups"
      : pos.includes("evangel")
      ? "connect"
      : pos.includes("worship") || pos.includes("sabbath")
      ? "roster"
      : "attendance";
    state.subTabs.leadership = tab;
  }
  const zh = getLang() === "zh";
  const [directory, attData, minData, rosters, transfers, connectData, finData, clearances, officers, careGroups, ssClasses, roadmap, facilities, pmData] = await Promise.all([
    canSeeDirClerk ? api("/api/directory") : api("/api/leadership/roster-names"),
    api("/api/attendance"),
    api("/api/minutes"),
    api("/api/roster"),
    canSeeDirClerk ? api("/api/transfers") : Promise.resolve([]),
    api("/api/leadership/connect-hub"),
    api("/api/finances"),
    canSeeDirClerk ? api("/api/clearances") : Promise.resolve([]),
    canSeeDirClerk ? api("/api/officers") : Promise.resolve([]),
    api("/api/care-groups"),
    api(`/api/sabbath-school?quarter=${encodeURIComponent(getLeadershipSSQuarter())}`),
    api("/api/roadmap"),
    api("/api/facilities"),
    api("/api/leadership/personal-ministry"),
  ]);

  const membersCount = directory.filter((p) => p.status === "Member").length;
  const seekersCount = directory.filter((p) => p.status === "Seeker").length;
  const latestAtt = attData.sessions[0];
  const openActions = minData.decisions.filter((d) => d.status !== "Completed");
  const overdueCount = openActions.filter((d) => isDecisionOverdue(d)).length;
  const newConnects = (connectData.connect_cards || []).filter((c) => c.status === "New").length;
  const totalRsvpGuests = (connectData.rsvps || []).reduce((acc, r) => acc + Number(r.guests_count || 1), 0);
  const pendingTransfers = transfers.filter((x) => !["Voted & Completed", "Withdrawn"].includes(x.status)).length;
  const safeChurchAlerts = countClearanceAlerts(clearances);
  const vacantOfficers = officers.filter((o) => !(o.person_name || "").trim()).length;
  const focusCfg = getPositionFocusConfig(state.user?.position || state.user?.role, zh);

  const agendaCtx = {
    decisions: minData.decisions,
    transfers,
    connectData,
    clearances,
    attData,
    finData,
  };
  const openAgendaBuilder = () => {
    showBoardAgendaModal(agendaCtx, (draft) => {
      showMinuteModal(
        draft,
        () => {
          state.subTabs.leadership = "minutes";
          minutesSubView = "minutes";
          renderLeadershipPlace(root);
        },
        true
      );
    });
  };

  const isPastor = hasAnyRole("pastor", "elder");

  root.innerHTML = `
    <section class="space-hero theme-leadership hero-leadership-rich${heroBannerAttrs("leadership")}">
      <div>
        <div class="space-kicker kicker-leadership">${esc(state.congregationMeta.full_name)} &bull; ${esc(t("lead_kicker"))}</div>
        <h1>${esc(t("space_leadership"))}</h1>
        <p>${zh ? `管理 ${esc(state.congregationMeta.full_name)} ${t("lead_desc")}` : `Manage the ${esc(state.congregationMeta.full_name)} ${t("lead_desc")}`}</p>
      </div>
      <div class="hero-actions single-row">
        ${canSeeDirClerk ? `<button class="btn btn-leadership" id="lead-add-person">${LSVG.plus} ${zh ? "登记会友" : "Register Person"}</button>` : ""}
        <button class="btn ${!canSeeDirClerk ? "btn-leadership" : ""}" id="lead-build-agenda">${LSVG.clipboard} ${zh ? "执委会议程" : "Board Agenda"}</button>
        <div class="quick-add-wrap">
          <button class="btn" id="lead-quick-add-toggle">${LSVG.plus} ${zh ? "快捷操作" : "Quick Actions"} ${LSVG.chevron}</button>
          <div class="quick-add-menu hidden" id="lead-quick-add-menu">
            <button type="button" class="quick-add-item" id="lead-add-roster">${LSVG.calendar} ${zh ? "添加安息日服事排班" : "Add Duty Roster"}</button>
            <button type="button" class="quick-add-item" id="lead-add-minute">${LSVG.fileText} ${zh ? "记录会议纪要" : "Record Board Minutes"}</button>
            <button type="button" class="quick-add-item" id="lead-add-decision">${LSVG.zap} ${zh ? "登记决议 / 行动事项" : "Log Decision / Action"}</button>
            ${isPastor ? `<button type="button" class="quick-add-item" id="lead-edit-banner">${LSVG.image} ${zh ? "更换空间封面图" : "Change Cover Photo"}</button>` : ""}
          </div>
        </div>
      </div>
    </section>

    <!-- Slim Single-Line Ministry Focus Ribbon -->
    <div class="focus-ribbon">
      <div class="focus-ribbon-meta">
        <span class="focus-ribbon-icon">${LSVG.compass}</span>
        <span class="focus-ribbon-title">${esc(focusCfg.roleName)}</span>
        <span class="focus-ribbon-tip">&bull; ${esc(focusCfg.tip)}</span>
      </div>
      <div style="display:flex;gap:0.35rem;flex-wrap:wrap;">
        ${focusCfg.actions.map((a, idx) => `
          <button class="btn btn-sm focus-quick-btn" data-idx="${idx}">${esc(a.label)} &rarr;</button>
        `).join("")}
      </div>
    </div>

    <!-- Clickable Interactive KPI Cards -->
    <div class="stats-strip">
      ${canSeeDirClerk ? `
        <div class="stat-card stat-interactive" data-kpi-tab="directory" data-kpi-sub="${safeChurchAlerts > 0 ? "safechurch" : "directory"}">
          <div class="stat-head-row">
            <div class="stat-label">${zh ? "会友与慕道友" : "Members & Seekers"}</div>
            <span class="stat-icon-chip">${LSVG.users}</span>
          </div>
          <div class="stat-value">${membersCount} <span style="font-size:1rem;color:var(--text-muted);font-weight:500;">/ ${seekersCount}</span></div>
          <div class="stat-sub">${pendingTransfers} ${zh ? "项宣告" : "readings"} &bull; ${safeChurchAlerts > 0 ? `<span style="color:var(--warning);font-weight:600;">${safeChurchAlerts} ${zh ? "项安全提醒" : "Safe Church"}</span>` : (zh ? "安全合规" : "Safe Church OK")}</div>
        </div>
      ` : `
        <div class="stat-card stat-interactive" data-kpi-tab="roster" data-kpi-sub="sabbath_school">
          <div class="stat-head-row">
            <div class="stat-label">${zh ? "安息日学与关怀小组" : "SS Classes & Care Groups"}</div>
            <span class="stat-icon-chip">${LSVG.book}</span>
          </div>
          <div class="stat-value">${ssClasses.length} <span style="font-size:1rem;color:var(--text-muted);font-weight:500;">/ ${careGroups.length}</span></div>
          <div class="stat-sub">${zh ? `${ssClasses.length} 个主日学班 • ${careGroups.length} 个关怀小组` : `${ssClasses.length} SS classes • ${careGroups.length} Care Groups`}</div>
        </div>
      `}
      <div class="stat-card stat-interactive kpi-blue" data-kpi-tab="attendance">
        <div class="stat-head-row">
          <div class="stat-label">${zh ? "最近一次出席" : "Last Recorded Service"}</div>
          <span class="stat-icon-chip">${LSVG.checkSq}</span>
        </div>
        <div class="stat-value">${latestAtt ? latestAtt.present_count + latestAtt.visitor_count : 0}</div>
        <div class="stat-sub">${latestAtt ? `${formatDate(latestAtt.service_date)} (${latestAtt.visitor_count} ${zh ? "访客" : "guests"})` : (zh ? "暂无记录" : "No records yet")}</div>
      </div>
      <div class="stat-card stat-interactive ${newConnects > 0 ? "kpi-amber" : ""}" data-kpi-tab="connect">
        <div class="stat-head-row">
          <div class="stat-label">${zh ? "迎宾卡与活动报名" : "Connect Cards & RSVPs"}</div>
          <span class="stat-icon-chip">${LSVG.inbox}</span>
        </div>
        <div class="stat-value">${newConnects} <span style="font-size:1rem;color:var(--text-muted);font-weight:500;">/ ${totalRsvpGuests}</span></div>
        <div class="stat-sub">${zh ? `${newConnects} 份待欢迎 • ${totalRsvpGuests} 位报名` : `${newConnects} new cards • ${totalRsvpGuests} RSVP guests`}</div>
      </div>
      <div class="stat-card stat-interactive ${overdueCount > 0 ? "kpi-warn" : "kpi-blue"}" data-kpi-tab="minutes" data-kpi-sub="actions">
        <div class="stat-head-row">
          <div class="stat-label">${zh ? "待办执委决议" : "Open Board Actions"}</div>
          <span class="stat-icon-chip">${LSVG.zap}</span>
        </div>
        <div class="stat-value" style="color:${overdueCount > 0 ? "var(--danger)" : "inherit"};">${openActions.length}</div>
        <div class="stat-sub">${overdueCount > 0 ? (zh ? `${overdueCount} 项已逾期需跟进` : `${overdueCount} overdue for review`) : (zh ? `${rosters.length} 周服事排班就绪` : `${rosters.length} Sabbath rosters scheduled`)}</div>
      </div>
    </div>

    <!-- Single-Line Underlined Level-1 Tab Bar -->
    <div class="subtabs subtabs-lined" id="lead-subtabs">
      ${canSeeDirClerk ? `
        <button class="subtab ${tab === "directory" ? "active" : ""}" data-tab="directory">
          ${LSVG.users} ${zh ? "名录与书记" : "Directory & Clerk"} <span class="subtab-count">${directory.length}</span>
        </button>
      ` : ""}
      <button class="subtab ${tab === "attendance" ? "active" : ""}" data-tab="attendance">
        ${LSVG.checkSq} ${zh ? "每周出席" : "Attendance"} <span class="subtab-count">${attData.sessions.length}</span>
      </button>
      <button class="subtab ${tab === "roster" ? "active" : ""}" data-tab="roster">
        ${LSVG.calendar} ${zh ? "排班与主日学" : "Roster & SS"} <span class="subtab-count">${rosters.length + ssClasses.length}</span>
      </button>
      <button class="subtab ${tab === "caregroups" ? "active" : ""}" data-tab="caregroups">
        ${LSVG.home} ${zh ? "关怀小组" : "Care Groups"} <span class="subtab-count">${careGroups.length}</span>
      </button>
      <button class="subtab ${tab === "personal_ministry" ? "active" : ""}" data-tab="personal_ministry">
        ${LSVG.book} ${zh ? "个人布道名单" : "Personal Ministry List"} <span class="subtab-count">${(pmData.studies || []).length}</span>
      </button>
      <button class="subtab ${tab === "connect" ? "active" : ""}" data-tab="connect">
        ${LSVG.inbox} ${zh ? "迎宾与报名" : "Connect"} <span class="subtab-count">${(connectData.connect_cards || []).length}</span>
      </button>
      <button class="subtab ${tab === "finances" ? "active" : ""}" data-tab="finances">
        ${LSVG.dollar} ${zh ? "财务预算" : "Finances"} <span class="subtab-count">${(finData.budgets || []).length}</span>
      </button>
      <button class="subtab ${tab === "minutes" ? "active" : ""}" data-tab="minutes">
        ${LSVG.fileText} ${zh ? "会议与规划" : "Minutes & Plan"} <span class="subtab-count">${openActions.length}</span>
      </button>
      <button class="subtab ${tab === "facilities" ? "active" : ""}" data-tab="facilities">
        ${LSVG.key} ${zh ? "场地与设备" : "Rooms & Assets"} <span class="subtab-count">${(facilities.bookings || []).length}</span>
      </button>
    </div>

    <div id="lead-tab-body"></div>
  `;

  root.querySelectorAll("#lead-subtabs .subtab").forEach((b) => {
    b.addEventListener("click", () => {
      state.subTabs.leadership = b.dataset.tab;
      renderLeadershipPlace(root);
    });
  });

  // Clickable KPI Cards
  root.querySelectorAll(".stat-interactive[data-kpi-tab]").forEach((card) => {
    card.addEventListener("click", () => {
      const targetTab = card.dataset.kpiTab;
      const targetSub = card.dataset.kpiSub;
      state.subTabs.leadership = targetTab;
      if (targetTab === "directory" && targetSub) dirSubView = targetSub;
      if (targetTab === "roster" && targetSub) rosterSubView = targetSub;
      if (targetTab === "minutes" && targetSub) minutesSubView = targetSub;
      renderLeadershipPlace(root);
    });
  });

  // Hero Quick-Actions Dropdown
  const qaToggle = root.querySelector("#lead-quick-add-toggle");
  const qaMenu = root.querySelector("#lead-quick-add-menu");
  qaToggle?.addEventListener("click", (e) => {
    e.stopPropagation();
    qaMenu?.classList.toggle("hidden");
  });
  document.addEventListener("click", () => qaMenu?.classList.add("hidden"), { once: true });

  root.querySelectorAll(".focus-quick-btn").forEach((b) => {
    b.addEventListener("click", () => {
      const act = focusCfg.actions[Number(b.dataset.idx)];
      if (!act) return;
      if (act.action === "agenda") {
        openAgendaBuilder();
        return;
      }
      if (act.place && state.onNavigate) {
        state.onNavigate(act.place);
        return;
      }
      if (act.tab) {
        state.subTabs.leadership = act.tab;
        if (act.tab === "directory" && act.sub) dirSubView = act.sub;
        if (act.tab === "roster" && act.sub) rosterSubView = act.sub;
        if (act.tab === "minutes" && act.sub) minutesSubView = act.sub;
        renderLeadershipPlace(root);
      }
    });
  });

  root.querySelector("#lead-add-person")?.addEventListener("click", () => showPersonModal(null, () => renderLeadershipPlace(root)));
  root.querySelector("#lead-build-agenda").addEventListener("click", openAgendaBuilder);
  root.querySelector("#lead-add-roster").addEventListener("click", () => showRosterModal(null, directory, () => {
    state.subTabs.leadership = "roster";
    renderLeadershipPlace(root);
  }));
  root.querySelector("#lead-add-minute").addEventListener("click", () => showMinuteModal(null, () => {
    state.subTabs.leadership = "minutes";
    minutesSubView = "minutes";
    renderLeadershipPlace(root);
  }));
  root.querySelector("#lead-add-decision").addEventListener("click", () => showDecisionModal(minData.minutes, null, directory, () => {
    state.subTabs.leadership = "minutes";
    minutesSubView = "actions";
    renderLeadershipPlace(root);
  }));
  root.querySelector("#lead-edit-banner")?.addEventListener("click", () =>
    openSpaceBannerModal("leadership", "Leadership Place", () => renderLeadershipPlace(root))
  );

  const body = root.querySelector("#lead-tab-body");
  if (tab === "directory" && canSeeDirClerk) renderDirectoryAndClerkTab(body, directory, officers, transfers, clearances, vacantOfficers, () => renderLeadershipPlace(root));
  if (tab === "attendance") renderAttendanceTab(body, directory, attData.sessions, attData.analytics, () => renderLeadershipPlace(root));
  if (tab === "roster") renderRosterAndSSTab(body, rosters, ssClasses, directory, () => renderLeadershipPlace(root));
  if (tab === "caregroups") renderCareGroupsTab(body, careGroups, directory, () => renderLeadershipPlace(root));
  if (tab === "personal_ministry") renderPersonalMinistryTab(body, pmData, directory, () => renderLeadershipPlace(root));
  if (tab === "connect") renderConnectHubTab(body, connectData, directory, () => renderLeadershipPlace(root));
  if (tab === "finances") renderFinancesTab(body, finData, () => renderLeadershipPlace(root));
  if (tab === "minutes") renderMinutesTab(body, minData.minutes, minData.decisions, roadmap, directory, openAgendaBuilder, () => renderLeadershipPlace(root));
  if (tab === "facilities") renderFacilitiesTab(body, facilities, directory, () => renderLeadershipPlace(root));
}

function renderDirectoryAndClerkTab(container, people, officers, transfers, clearances, vacantOfficers, reload) {
  const zh = getLang() === "zh";
  const milestones = getUpcomingMilestones(people, 45);
  const pendingTransfers = transfers.filter((x) => !["Voted & Completed", "Withdrawn"].includes(x.status)).length;
  const clearanceAlerts = countClearanceAlerts(clearances);

  container.innerHTML = `
    ${milestones.length > 0 ? `
      <div class="card" style="margin-bottom:1.1rem;background:linear-gradient(125deg,#FFFFFF 0%,#FCF8F0 100%);">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap;">
          <div>
            <div class="section-kicker">${zh ? "未来 45 天教会大家庭纪念日" : "Celebrate Our Church Family • Next 45 Days"}</div>
            <h3 class="serif" style="font-size:1.12rem;">🎂 ${zh ? "即将到来的生日与受洗纪念日" : "Upcoming Birthdays & Baptism Anniversaries"}</h3>
          </div>
          <span class="badge badge-amber">${milestones.length} ${zh ? "个纪念日" : "upcoming"}</span>
        </div>
        <div class="milestone-strip">
          ${milestones.slice(0, 8).map((m) => `
            <span class="milestone-chip ${m.kind === "baptism" ? "baptism" : ""}">
              ${m.kind === "baptism" ? "💧" : "🎂"}
              <strong>${esc(m.person.full_name)}</strong>
              <span>&bull; ${esc(m.dateLabel)}${m.kind === "baptism" && m.years ? ` (${m.years}y ${zh ? "受洗" : "baptism"})` : ""}</span>
              ${m.diffDays === 0 ? `<span class="badge badge-green" style="padding:0.1rem 0.4rem;">${zh ? "今天!" : "Today!"}</span>` : ""}
            </span>
          `).join("")}
        </div>
      </div>
    ` : ""}

    <div class="segmented-bar">
      <button class="seg-btn dir-sv-btn ${dirSubView === "directory" ? "active" : ""}" data-sv="directory">
        ${LSVG.users} ${zh ? `会友名录 (${people.length})` : `Church Directory (${people.length})`}
      </button>
      <button class="seg-btn dir-sv-btn ${dirSubView === "officers" ? "active" : ""}" data-sv="officers">
        ${LSVG.award} ${zh ? `教会8大职分 (${officers.length})` : `Officers Board (${officers.length})`}${vacantOfficers ? ` • ${vacantOfficers} ${zh ? "空缺" : "vacant"}` : ""}
      </button>
      <button class="seg-btn dir-sv-btn ${dirSubView === "transfers" ? "active" : ""}" data-sv="transfers">
        ${LSVG.fileText} ${zh ? `会籍转入转出 (${transfers.length}${pendingTransfers ? ` • ${pendingTransfers}` : ""})` : `Transfers & Readings (${transfers.length}${pendingTransfers ? ` • ${pendingTransfers}` : ""})`}
      </button>
      <button class="seg-btn dir-sv-btn ${dirSubView === "safechurch" ? "active" : ""}" data-sv="safechurch">
        ${LSVG.shield} ${zh ? `安全教会 AdSafe (${clearances.length})` : `Safe Church (${clearances.length})`}${clearanceAlerts ? ` • ${clearanceAlerts}` : ""}
      </button>
    </div>

    <div id="dir-clerk-body"></div>
  `;

  container.querySelectorAll(".dir-sv-btn").forEach((b) => {
    b.addEventListener("click", () => {
      dirSubView = b.dataset.sv;
      renderDirectoryAndClerkTab(container, people, officers, transfers, clearances, vacantOfficers, reload);
    });
  });

  const subBody = container.querySelector("#dir-clerk-body");
  if (dirSubView === "officers") {
    renderOfficersBoardSection(subBody, officers, people, reload);
  } else if (dirSubView === "transfers") {
    renderTransfersSection(subBody, transfers, reload);
  } else if (dirSubView === "safechurch") {
    renderClearancesSection(subBody, clearances, people, reload);
  } else {
    renderDirectoryTab(subBody, people, reload);
  }
}

function renderDirectoryTab(container, people, reload) {
  const zh = getLang() === "zh";
  const statuses = ["All", "Member", "Seeker", "Visitor", "Inactive"];
  const q = dirSearch.trim().toLowerCase();
  const filtered = people.filter((p) => {
    if (dirStatusFilter !== "All" && p.status !== dirStatusFilter) return false;
    if (!q) return true;
    return [p.full_name, p.email, p.phone, p.household, p.ministries, p.seeker_stage, p.notes]
      .join(" ")
      .toLowerCase()
      .includes(q);
  });

  const isPastor = canAccessPlace("pastoral");

  container.innerHTML = `
    <div class="card">
      <div class="toolbar" style="margin-bottom:1rem;">
        <div class="pill-bar">
          ${statuses.map((st) => `
            <button class="pill-btn ${dirStatusFilter === st ? "active" : ""}" data-st="${st}">
              ${st}${st === "All" ? ` (${people.length})` : ` (${people.filter((p) => p.status === st).length})`}
            </button>
          `).join("")}
        </div>
        <div style="display:flex;gap:0.5rem;flex-wrap:wrap;">
          <input type="search" id="dir-search" class="search-input" placeholder="${zh ? "搜索姓名、家庭、事工..." : "Search name, household, ministry..."}" value="${esc(dirSearch)}" />
          <button class="btn btn-sm" id="dir-export-csv">${LSVG.download} ${zh ? "导出 CSV" : "Export CSV"}</button>
          <button class="btn btn-sm" id="dir-print">${LSVG.printer} ${zh ? "打印" : "Print"}</button>
          <button class="btn btn-leadership btn-sm" id="dir-add-btn">${LSVG.plus} ${zh ? "登记会友" : "Register Person"}</button>
        </div>
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>${zh ? "姓名与家庭" : "Name & Household"}</th>
              <th>${zh ? "身份状态" : "Status"}</th>
              <th>${zh ? "联系方式" : "Contact"}</th>
              <th>${zh ? "参与事工 / 查经进度" : "Ministries / Seeker Stage"}</th>
              <th>${zh ? "重要纪念日" : "Milestones"}</th>
              <th style="text-align:right;">${zh ? "操作" : "Actions"}</th>
            </tr>
          </thead>
          <tbody>
            ${filtered.length === 0 ? `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:2rem;">${zh ? "没有找到匹配的会友记录。" : "No matching people found in directory."}</td></tr>` : filtered.map((p) => {
              const avCls = p.status === "Seeker" ? "av-amber" : p.status === "Visitor" ? "av-blue" : "";
              return `
              <tr>
                <td>
                  <div class="person-cell">
                    <span class="mini-avatar ${avCls}">${esc(initialsOf(p.full_name))}</span>
                    <div>
                      <strong>${esc(p.full_name)}</strong>
                      ${p.household ? `<div style="font-size:0.79rem;color:var(--text-muted);">${esc(p.household)}</div>` : ""}
                    </div>
                  </div>
                </td>
                <td>
                  <span class="badge ${p.status === "Member" ? "badge-green" : p.status === "Seeker" ? "badge-amber" : p.status === "Visitor" ? "badge-blue" : ""}">
                    ${esc(p.status)}
                  </span>
                </td>
                <td>
                  <div>${esc(p.phone || "—")}</div>
                  <div style="font-size:0.79rem;color:var(--text-muted);">${esc(p.email)}</div>
                  ${p.address ? `<div style="font-size:0.77rem;color:var(--text-muted);">${esc(p.address)}</div>` : ""}
                </td>
                <td>
                  ${p.ministries ? `<div style="font-size:0.84rem;">${esc(p.ministries)}</div>` : ""}
                  ${p.seeker_stage ? `<div style="font-size:0.8rem;color:var(--accent-personal);margin-top:2px;">📖 ${esc(p.seeker_stage)}</div>` : ""}
                  ${p.notes ? `<div style="font-size:0.78rem;color:var(--text-muted);margin-top:3px;">${esc(p.notes)}</div>` : ""}
                </td>
                <td style="font-size:0.81rem;color:var(--text-secondary);">
                  ${p.baptism_date ? `<div>${zh ? "受洗" : "Baptized"}: ${formatDate(p.baptism_date)}</div>` : ""}
                  ${p.birthday ? `<div>${zh ? "生日" : "Birthday"}: ${formatDate(p.birthday)}</div>` : ""}
                </td>
                <td style="text-align:right;white-space:nowrap;">
                  ${isPastor ? `<button class="btn btn-sm open-pastoral-btn" data-id="${p.id}" title="Open Pastoral Care file">💜 ${zh ? "关怀" : "Care"}</button>` : ""}
                  <button class="btn btn-sm edit-person" data-id="${p.id}">${zh ? "编辑" : "Edit"}</button>
                  <button class="btn btn-sm btn-danger del-person" data-id="${p.id}">&times;</button>
                </td>
              </tr>
            `; }).join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;

  container.querySelectorAll(".pill-btn").forEach((b) => {
    b.addEventListener("click", () => {
      dirStatusFilter = b.dataset.st;
      renderDirectoryTab(container, people, reload);
    });
  });

  const searchEl = container.querySelector("#dir-search");
  searchEl.addEventListener("input", (e) => {
    dirSearch = e.target.value;
    renderDirectoryTab(container, people, reload);
    const next = container.querySelector("#dir-search");
    next.focus();
    next.setSelectionRange(dirSearch.length, dirSearch.length);
  });

  container.querySelector("#dir-export-csv").addEventListener("click", () => downloadCsv("/api/export/directory", `gateway_${state.congregation}_directory.csv`));
  container.querySelector("#dir-print").addEventListener("click", () => window.print());
  container.querySelector("#dir-add-btn").addEventListener("click", () => showPersonModal(null, reload));
  container.querySelectorAll(".edit-person").forEach((b) => {
    b.addEventListener("click", () => {
      const person = people.find((x) => x.id === Number(b.dataset.id));
      showPersonModal(person, reload);
    });
  });
  container.querySelectorAll(".del-person").forEach((b) => {
    b.addEventListener("click", async () => {
      if (!confirm(zh ? "确定从会友名录中移除此人？" : "Remove this person from the church directory?")) return;
      await api(`/api/directory/${b.dataset.id}`, { method: "DELETE" });
      toast(zh ? "已从名录移除" : "Removed from directory");
      reload();
    });
  });
  container.querySelectorAll(".open-pastoral-btn").forEach((b) => {
    b.addEventListener("click", () => {
      state.selectedPastoralMemberId = Number(b.dataset.id);
      if (state.onNavigate) state.onNavigate("pastoral");
    });
  });
}

function showPersonModal(existing, onDone) {
  const zh = getLang() === "zh";
  openModal(
    existing ? `${zh ? "编辑" : "Edit"}: ${existing.full_name}` : (zh ? "登记会友或慕道友" : "Register Member or Seeker"),
    `
      <form id="person-form">
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "姓名" : "Full Name"}</label>
            <input class="form-control" name="full_name" required value="${esc(existing?.full_name || "")}" placeholder="e.g., Noah Patel" />
          </div>
          <div class="form-group">
            <label>${zh ? "登记身份" : "Registration Status"}</label>
            <select class="form-control" name="status">
              ${["Member", "Seeker", "Visitor", "Inactive"].map((s) => `
                <option value="${s}" ${existing?.status === s ? "selected" : ""}>${s}</option>
              `).join("")}
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "电话" : "Phone"}</label>
            <input class="form-control" name="phone" value="${esc(existing?.phone || "")}" placeholder="0412 345 678" />
          </div>
          <div class="form-group">
            <label>${zh ? "电子邮箱" : "Email"}</label>
            <input type="email" class="form-control" name="email" value="${esc(existing?.email || "")}" placeholder="name@example.org" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "家庭组" : "Household / Family Group"}</label>
            <input class="form-control" name="household" value="${esc(existing?.household || "")}" placeholder="e.g., Tan Family" />
          </div>
          <div class="form-group">
            <label>${zh ? "住址" : "Address"}</label>
            <input class="form-control" name="address" value="${esc(existing?.address || "")}" placeholder="Street address" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "生日" : "Birthday"}</label>
            <input type="date" class="form-control" name="birthday" value="${esc(existing?.birthday || "")}" />
          </div>
          <div class="form-group">
            <label>${zh ? "受洗日期（如已受洗）" : "Baptism Date (if baptized)"}</label>
            <input type="date" class="form-control" name="baptism_date" value="${esc(existing?.baptism_date || "")}" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "参与事工 / 教会职分" : "Ministries / Church Roles"}</label>
            <input class="form-control" name="ministries" value="${esc(existing?.ministries || "")}" placeholder="Sabbath School, Choir, Deacons..." />
          </div>
          <div class="form-group">
            <label>${zh ? "查经进度" : "Seeker / Bible Study Stage"}</label>
            <input class="form-control" name="seeker_stage" value="${esc(existing?.seeker_stage || "")}" placeholder="e.g., Lesson 4 of 10" />
          </div>
        </div>
        <div class="form-group">
          <label>${zh ? "名录备注" : "Directory Notes"}</label>
          <textarea class="form-control" name="notes" rows="2" placeholder="General ministry or contact notes...">${esc(existing?.notes || "")}</textarea>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">${zh ? "取消" : "Cancel"}</button>
          <button type="submit" class="btn btn-leadership">${existing ? (zh ? "保存资料" : "Save Profile") : (zh ? "登记入名录" : "Register in Directory")}</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelector("#person-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = Object.fromEntries(new FormData(e.target).entries());
        try {
          if (existing) {
            await api(`/api/directory/${existing.id}`, { method: "PUT", body: JSON.stringify(payload) });
            toast(zh ? "会友资料已更新" : "Directory record updated");
          } else {
            await api("/api/directory", { method: "POST", body: JSON.stringify(payload) });
            toast(`${payload.full_name} ${zh ? "已加入会友名录" : "registered in Church Directory"}`);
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

async function renderAttendanceTab(container, people, sessions, analytics, reload) {
  const zh = getLang() === "zh";
  if (attLastCong !== state.congregation) {
    attEditingSessionId = null;
    attLastCong = state.congregation;
  }
  let checkedIds = new Set();
  let visitorCount = 0;
  let sessionNotes = "";

  const matched = attEditingSessionId
    ? sessions.find((s) => s.id === attEditingSessionId)
    : sessions.find((s) => s.service_date === attSelectedDate && s.service_type === attSelectedType);

  if (matched) {
    attSelectedDate = matched.service_date;
    attSelectedType = matched.service_type;
    visitorCount = matched.visitor_count || 0;
    sessionNotes = matched.notes || "";
    const detail = await api(`/api/attendance?session_id=${matched.id}`);
    Object.entries(detail.records || {}).forEach(([pid, isPres]) => {
      if (isPres) checkedIds.add(Number(pid));
    });
  }

  let rosterFilter = "";
  const byType = analytics?.by_type || [];
  const quarterly = analytics?.quarterly || [];

  const draw = () => {
    const recentForChart = [...sessions].slice(0, 6).reverse();
    const maxTotal = Math.max(10, ...recentForChart.map((s) => s.present_count + s.visitor_count));
    const filteredRoster = people.filter((p) =>
      p.full_name.toLowerCase().includes(rosterFilter.toLowerCase()) ||
      p.status.toLowerCase().includes(rosterFilter.toLowerCase())
    );

    container.innerHTML = `
      <!-- Quarterly & Service-Type Analytics Strip -->
      <div class="card" style="margin-bottom:1.15rem;">
        <div class="toolbar" style="margin-bottom:0.85rem;">
          <div>
            <h3 class="serif" style="font-size:1.18rem;">📈 ${zh ? "季度出席统计与聚会类型对比" : "Attendance Analytics & Quarterly Summary"}</h3>
            <span style="font-size:0.81rem;color:var(--text-muted);">${zh ? "按季度与聚会类别汇总平均人数，支持一键打印季度书记报告" : "Compare average attendance across service types & quarters, and print a Clerk Quarterly Report"}</span>
          </div>
          <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
            <button class="btn btn-leadership btn-sm" id="att-quarterly-report">🖨 ${zh ? "打印季度书记报告" : "Print Quarterly Clerk Report"}</button>
            <button class="btn btn-sm" id="att-export-csv-top">⬇ ${zh ? "导出 CSV" : "Export CSV"}</button>
          </div>
        </div>
        <div class="analytics-mini-grid">
          ${quarterly.map((q) => `
            <div class="analytics-tile">
              <div style="font-size:0.73rem;font-weight:700;text-transform:uppercase;color:var(--accent-leadership);">${esc(q.quarter)}</div>
              <div style="font-size:1.35rem;font-weight:700;font-family:var(--font-serif);">${q.avg_total} <span style="font-size:0.78rem;font-weight:500;color:var(--text-muted);">${zh ? "人/周" : "avg/wk"}</span></div>
              <div style="font-size:0.77rem;color:var(--text-secondary);">${q.sessions} ${zh ? "次记录" : "services"} &bull; ${zh ? "峰值" : "Peak"} ${q.peak} &bull; ${q.total_visitors} ${zh ? "位访客" : "guests"}</div>
            </div>
          `).join("")}
          ${byType.map((bt) => `
            <div class="analytics-tile">
              <div style="font-size:0.73rem;font-weight:700;text-transform:uppercase;color:var(--text-muted);">${esc(bt.service_type)}</div>
              <div style="font-size:1.35rem;font-weight:700;font-family:var(--font-serif);">${bt.avg_total} <span style="font-size:0.78rem;font-weight:500;color:var(--text-muted);">${zh ? "均人" : "avg"}</span></div>
              <div style="font-size:0.77rem;color:var(--text-secondary);">${bt.avg_present} ${zh ? "会友" : "roster"} + ${bt.avg_visitors} ${zh ? "访客" : "guests"} (${bt.sessions}x)</div>
            </div>
          `).join("")}
        </div>
      </div>

      <div class="attendance-layout">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="serif" style="font-size:1.25rem;">${zh ? "书记每周出席点名表" : "Secretary Weekly Attendance Sheet"}</h3>
              <span style="font-size:0.83rem;color:var(--text-muted);">
                ${matched ? `${zh ? "正在编辑已记录场次" : "Editing recorded session"} (${formatDate(matched.service_date)})` : (zh ? "登记新的聚会出席人数" : "Recording new service attendance")}
              </span>
            </div>
            <span class="badge badge-blue" id="att-live-total">
              ${checkedIds.size} ${zh ? "在册" : "Roster"} + ${visitorCount} ${zh ? "访客" : "Guests"} = ${checkedIds.size + Number(visitorCount)} ${zh ? "总计" : "Total"}
            </span>
          </div>

          <div class="form-row" style="margin-bottom:0.85rem;">
            <div class="form-group" style="margin-bottom:0;">
              <label>${zh ? "聚会日期" : "Service Date"}</label>
              <input type="date" class="form-control" id="att-date" value="${esc(attSelectedDate)}" />
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label>${zh ? "聚会类别" : "Service Type"}</label>
              <select class="form-control" id="att-type">
                ${["Divine Worship", "Sabbath School", "Prayer Meeting", "Youth / AY", "Special Event"].map((tp) => `
                  <option value="${tp}" ${attSelectedType === tp ? "selected" : ""}>${tp}</option>
                `).join("")}
              </select>
            </div>
          </div>

          <div class="form-row" style="margin-bottom:0.9rem;">
            <div class="form-group" style="margin-bottom:0;">
              <label>${zh ? "临时访客 / 未登记新朋友" : "Walk-in Visitors / Unregistered Guests"}</label>
              <input type="number" min="0" class="form-control" id="att-visitors" value="${visitorCount}" />
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label>${zh ? "书记备注" : "Secretary Notes"}</label>
              <input class="form-control" id="att-notes" value="${esc(sessionNotes)}" placeholder="e.g., Special music, weather, guest speaker..." />
            </div>
          </div>

          <div class="toolbar" style="margin-bottom:0.75rem;">
            <input type="search" class="search-input" id="att-roster-search" placeholder="${zh ? "筛选姓名..." : "Filter roster..."}" value="${esc(rosterFilter)}" style="min-width:190px;flex:1;" />
            <div style="display:flex;gap:0.45rem;">
              <button class="btn btn-sm" id="att-mark-members">${zh ? "全选会友" : "Mark All Members"}</button>
              <button class="btn btn-sm" id="att-clear-all">${zh ? "清空" : "Clear"}</button>
            </div>
          </div>

          <div style="max-height:390px;overflow-y:auto;padding-right:4px;margin-bottom:1rem;">
            ${filteredRoster.map((p) => {
              const isChecked = checkedIds.has(p.id);
              return `
                <div class="roster-check-item ${isChecked ? "checked" : ""}" data-pid="${p.id}">
                  <div>
                    <strong>${esc(p.full_name)}</strong>
                    <span class="badge ${p.status === "Member" ? "badge-green" : p.status === "Seeker" ? "badge-amber" : "badge-blue"}" style="margin-left:0.4rem;">${esc(p.status)}</span>
                    ${p.household ? `<span style="font-size:0.78rem;color:var(--text-muted);margin-left:0.4rem;">${esc(p.household)}</span>` : ""}
                  </div>
                  <div class="check-toggle">${isChecked ? "✓" : ""}</div>
                </div>
              `;
            }).join("")}
          </div>

          <div style="display:flex;justify-content:space-between;align-items:center;gap:0.6rem;flex-wrap:wrap;">
            <button class="btn btn-sm" id="att-new-session">${zh ? "开始新日期" : "Start Fresh Date"}</button>
            <button class="btn btn-leadership" id="att-save-btn">💾 ${zh ? "保存本周出席记录" : "Save Weekly Attendance"}</button>
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:1.1rem;">
          <div class="card">
            <h3 class="serif" style="font-size:1.15rem;margin-bottom:0.2rem;">${zh ? "近期出席趋势" : "Recent Attendance Trend"}</h3>
            <span style="font-size:0.79rem;color:var(--text-muted);">${zh ? "深蓝 = 在册会友与慕道友 • 浅蓝 = 访客" : "Dark blue = Registered Members & Seekers • Light blue = Guests"}</span>
            ${recentForChart.length === 0 ? `<div class="empty-state" style="margin-top:0.8rem;">No sessions yet</div>` : `
              <div class="chart-bars">
                ${recentForChart.map((s) => {
                  const total = s.present_count + s.visitor_count;
                  const hTotal = Math.max(12, Math.round((total / maxTotal) * 110));
                  const hMem = total > 0 ? Math.round((s.present_count / total) * hTotal) : 0;
                  const hVis = Math.max(0, hTotal - hMem);
                  return `
                    <div class="chart-col" title="${esc(s.service_type)} on ${formatDate(s.service_date)}: ${s.present_count} roster + ${s.visitor_count} guests">
                      <span class="chart-val">${total}</span>
                      <div class="chart-bar-stack" style="height:${hTotal}px;">
                        <div class="chart-bar-members" style="height:${hMem}px;"></div>
                        <div class="chart-bar-visitors" style="height:${hVis}px;"></div>
                      </div>
                      <span class="chart-lbl">${s.service_date.slice(5)}</span>
                    </div>
                  `;
                }).join("")}
              </div>
            `}
          </div>

          <div class="card">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;margin-bottom:0.75rem;">
              <h3 class="serif" style="font-size:1.15rem;">${zh ? "历史出席记录" : "Recorded Attendance History"}</h3>
              <button class="btn btn-sm" id="att-export-csv">⬇ CSV</button>
            </div>
            ${sessions.length === 0 ? `<div class="empty-state">${zh ? "尚无出席记录。" : "No attendance sessions recorded yet."}</div>` : sessions.map((s) => `
              <div style="display:flex;align-items:center;justify-content:space-between;padding:0.7rem 0.75rem;border:1px solid ${matched && matched.id === s.id ? "var(--accent-leadership)" : "var(--border)"};border-radius:10px;margin-bottom:0.55rem;background:${matched && matched.id === s.id ? "var(--accent-leadership-soft)" : "var(--surface-subtle)"};">
                <div>
                  <strong style="font-size:0.9rem;">${formatDate(s.service_date)} &bull; ${esc(s.service_type)}</strong>
                  <div style="font-size:0.79rem;color:var(--text-secondary);">
                    ${s.present_count} ${zh ? "在册" : "present"} + ${s.visitor_count} ${zh ? "访客" : "guests"} = <strong>${s.present_count + s.visitor_count} ${zh ? "总计" : "total"}</strong>
                  </div>
                  ${s.notes ? `<div style="font-size:0.76rem;color:var(--text-muted);">${esc(s.notes)}</div>` : ""}
                </div>
                <div style="display:flex;gap:0.35rem;">
                  <button class="btn btn-sm load-sess" data-id="${s.id}">${zh ? "打开" : "Open"}</button>
                  <button class="btn btn-sm btn-danger del-sess" data-id="${s.id}">&times;</button>
                </div>
              </div>
            `).join("")}
          </div>
        </div>
      </div>
    `;

    container.querySelector("#att-quarterly-report").addEventListener("click", () =>
      openQuarterlyAttendanceReport(sessions, analytics, people)
    );
    container.querySelector("#att-export-csv-top").addEventListener("click", () =>
      downloadCsv("/api/export/attendance", `gateway_${state.congregation}_attendance.csv`)
    );
    container.querySelector("#att-date").addEventListener("change", (e) => {
      attSelectedDate = e.target.value;
      attEditingSessionId = null;
      renderAttendanceTab(container, people, sessions, analytics, reload);
    });
    container.querySelector("#att-type").addEventListener("change", (e) => {
      attSelectedType = e.target.value;
      attEditingSessionId = null;
      renderAttendanceTab(container, people, sessions, analytics, reload);
    });
    container.querySelector("#att-visitors").addEventListener("input", (e) => {
      visitorCount = Math.max(0, Number(e.target.value || 0));
      container.querySelector("#att-live-total").textContent = `${checkedIds.size} ${zh ? "在册" : "Roster"} + ${visitorCount} ${zh ? "访客" : "Guests"} = ${checkedIds.size + visitorCount} ${zh ? "总计" : "Total"}`;
    });
    container.querySelector("#att-notes").addEventListener("input", (e) => {
      sessionNotes = e.target.value;
    });
    container.querySelector("#att-roster-search").addEventListener("input", (e) => {
      rosterFilter = e.target.value;
      draw();
      const inp = container.querySelector("#att-roster-search");
      inp.focus();
      inp.setSelectionRange(rosterFilter.length, rosterFilter.length);
    });
    container.querySelector("#att-mark-members").addEventListener("click", () => {
      people.filter((p) => p.status === "Member").forEach((p) => checkedIds.add(p.id));
      draw();
    });
    container.querySelector("#att-clear-all").addEventListener("click", () => {
      checkedIds.clear();
      draw();
    });
    container.querySelector("#att-new-session").addEventListener("click", () => {
      attEditingSessionId = null;
      attSelectedDate = todayISO();
      checkedIds.clear();
      visitorCount = 0;
      sessionNotes = "";
      renderAttendanceTab(container, people, sessions, analytics, reload);
    });
    container.querySelectorAll(".roster-check-item").forEach((el) => {
      el.addEventListener("click", () => {
        const pid = Number(el.dataset.pid);
        if (checkedIds.has(pid)) checkedIds.delete(pid);
        else checkedIds.add(pid);
        draw();
      });
    });
    container.querySelector("#att-save-btn").addEventListener("click", async () => {
      try {
        const res = await api("/api/attendance", {
          method: "POST",
          body: JSON.stringify({
            service_date: attSelectedDate,
            service_type: attSelectedType,
            visitor_count: visitorCount,
            notes: sessionNotes,
            present_ids: Array.from(checkedIds),
          }),
        });
        attEditingSessionId = res.session_id;
        toast(zh ? "本周出席记录已保存！" : "Weekly attendance saved!");
        reload();
      } catch (err) {
        toast(err.message, "error");
      }
    });
    container.querySelector("#att-export-csv")?.addEventListener("click", () =>
      downloadCsv("/api/export/attendance", `gateway_${state.congregation}_attendance.csv`)
    );
    container.querySelectorAll(".load-sess").forEach((b) => {
      b.addEventListener("click", () => {
        attEditingSessionId = Number(b.dataset.id);
        renderAttendanceTab(container, people, sessions, analytics, reload);
      });
    });
    container.querySelectorAll(".del-sess").forEach((b) => {
      b.addEventListener("click", async () => {
        if (!confirm(zh ? "确定删除这条出席记录？" : "Delete this attendance record?")) return;
        await api(`/api/attendance/${b.dataset.id}`, { method: "DELETE" });
        attEditingSessionId = null;
        toast(zh ? "出席记录已删除" : "Attendance session deleted");
        reload();
      });
    });
  };

  draw();
}

function renderMinutesTab(container, minutes, decisions, roadmap, people, openAgendaBuilder, reload) {
  const zh = getLang() === "zh";
  const q = decisionSearch.trim().toLowerCase();
  const filteredDecisions = decisions.filter((d) => {
    if (!q) return true;
    return [d.motion_number, d.title, d.category, d.owner, d.details, d.outcome, d.status, d.priority]
      .join(" ")
      .toLowerCase()
      .includes(q);
  });
  const openActions = decisions
    .filter((d) => d.status !== "Completed")
    .sort((a, b) => {
      const aOver = isDecisionOverdue(a) ? 0 : 1;
      const bOver = isDecisionOverdue(b) ? 0 : 1;
      if (aOver !== bOver) return aOver - bOver;
      return (a.due_date || "9999-99-99").localeCompare(b.due_date || "9999-99-99");
    });
  const overdueActions = openActions.filter((d) => isDecisionOverdue(d));

  container.innerHTML = `
    <div class="toolbar" style="margin-bottom:1rem;">
      <div class="segmented-bar" style="margin-bottom:0;">
        <button class="seg-btn ${minutesSubView === "minutes" ? "active" : ""}" data-mv="minutes">
          ${LSVG.fileText} ${zh ? `会议记录 (${minutes.length})` : `Minutes (${minutes.length})`}
        </button>
        <button class="seg-btn ${minutesSubView === "actions" ? "active" : ""}" data-mv="actions">
          ${LSVG.zap} ${zh ? `待办事项 (${openActions.length})` : `Open Actions (${openActions.length})`}${overdueActions.length ? ` • ${overdueActions.length}` : ""}
        </button>
        <button class="seg-btn ${minutesSubView === "decisions" ? "active" : ""}" data-mv="decisions">
          ${LSVG.book} ${zh ? `历次决议 (${decisions.length})` : `Decisions (${decisions.length})`}
        </button>
        <button class="seg-btn ${minutesSubView === "roadmap" ? "active" : ""}" data-mv="roadmap">
          ${LSVG.calendar} ${zh ? `年度规划 (${roadmap.length})` : `Annual Roadmap (${roadmap.length})`}
        </button>
      </div>
      <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
        <button class="btn btn-sm" id="min-build-agenda">${LSVG.clipboard} ${zh ? "生成议程" : "Board Agenda"}</button>
        <button class="btn btn-sm" id="dec-export-csv">${LSVG.download} CSV</button>
        <button class="btn btn-sm" id="min-print">${LSVG.printer} ${zh ? "打印" : "Print"}</button>
        <button class="btn btn-leadership btn-sm" id="min-new-btn">${LSVG.plus} ${zh ? "记录纪要" : "Record Minutes"}</button>
        <button class="btn btn-sm" id="dec-new-btn">${LSVG.plus} ${zh ? "登记决议" : "Log Action"}</button>
      </div>
    </div>

    ${minutesSubView === "minutes" ? `
      <div style="display:flex;flex-direction:column;gap:1rem;">
        ${minutes.length === 0 ? `<div class="empty-state">${zh ? "暂无执委会议记录。" : "No leadership minutes recorded yet."}</div>` : minutes.map((m) => {
          const linkedDecs = decisions.filter((d) => d.minute_id === m.id);
          return `
            <article class="card">
              <div class="card-header">
                <div>
                  <div class="announcement-meta">
                    <span class="badge badge-blue">${esc(m.meeting_type)}</span>
                    <span>📅 ${formatDate(m.meeting_date)}</span>
                    <span>&bull; ${zh ? "记录" : "Secretary"}: ${esc(m.secretary)}</span>
                  </div>
                  <h3 class="serif" style="font-size:1.25rem;">${esc(m.title)}</h3>
                </div>
                <div style="display:flex;gap:0.35rem;flex-wrap:wrap;">
                  <button class="btn btn-sm copy-min-btn" data-id="${m.id}">📋 ${zh ? "复制摘要" : "Copy Summary"}</button>
                  <button class="btn btn-sm edit-min" data-id="${m.id}">${zh ? "编辑" : "Edit"}</button>
                  <button class="btn btn-sm btn-danger del-min" data-id="${m.id}">&times;</button>
                </div>
              </div>
              ${m.attendees ? `<div style="font-size:0.83rem;color:var(--text-muted);margin-bottom:0.65rem;"><strong>${zh ? "出席" : "Present"}:</strong> ${esc(m.attendees)}</div>` : ""}
              ${m.summary ? `<div style="background:var(--accent-leadership-soft);padding:0.7rem 0.9rem;border-radius:8px;font-size:0.88rem;margin-bottom:0.8rem;color:#1D3852;"><strong>${zh ? "核心摘要" : "Key Summary"}:</strong> ${esc(m.summary)}</div>` : ""}
              <div style="white-space:pre-line;color:var(--text-secondary);font-size:0.91rem;margin-bottom:0.9rem;">${esc(m.body)}</div>
              ${linkedDecs.length > 0 ? `
                <div style="border-top:1px solid var(--border);padding-top:0.75rem;">
                  <div style="font-size:0.75rem;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:var(--text-muted);margin-bottom:0.45rem;">${zh ? "本次会议决议与行动事项" : "Decisions & Action Items From This Meeting"}</div>
                  ${linkedDecs.map((d) => {
                    const over = isDecisionOverdue(d);
                    return `
                      <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap;padding:0.48rem 0.7rem;background:var(--surface-subtle);border-radius:8px;margin-bottom:0.35rem;font-size:0.85rem;">
                        <span>
                          <strong>#${esc(d.motion_number)}</strong> &mdash; ${esc(d.title)}
                          ${d.owner ? `<span style="color:var(--text-muted);"> (${esc(d.owner)})</span>` : ""}
                        </span>
                        <div style="display:flex;gap:0.35rem;align-items:center;">
                          ${d.due_date ? `<span class="badge ${over ? "badge-red" : ""}">${over ? "⚠️ Overdue: " : "Due "}${formatDate(d.due_date)}</span>` : ""}
                          <span class="badge ${d.outcome === "Carried" ? "badge-green" : "badge-amber"}">${esc(d.outcome)} &bull; ${esc(d.status)}</span>
                        </div>
                      </div>
                    `;
                  }).join("")}
                </div>
              ` : ""}
            </article>
          `;
        }).join("")}
      </div>
    ` : minutesSubView === "actions" ? `
      <div class="card">
        <div class="toolbar" style="margin-bottom:1rem;">
          <div>
            <h3 class="serif" style="font-size:1.22rem;">⚡ ${zh ? "执委会待办行动事项追踪" : "Board Open Action Items Tracker"}</h3>
            <span style="font-size:0.82rem;color:var(--text-muted);">
              ${zh ? "每次执委会开场直接核对未完成与逾期事项，确保决议落地" : "Review at the start of every board meeting so no voted motion slips through the cracks."}
            </span>
          </div>
          ${overdueActions.length > 0 ? `<span class="badge badge-red">⚠️ ${overdueActions.length} ${zh ? "项已逾期" : "Overdue"}</span>` : `<span class="badge badge-green">✓ ${zh ? "全部按期推进" : "All on track"}</span>`}
        </div>

        ${openActions.length === 0 ? `<div class="empty-state">🎉 ${zh ? "所有执委会行动事项均已完成！" : "Every voted board action item has been completed!"}</div>` : `
          <div style="display:flex;flex-direction:column;gap:0.7rem;">
            ${openActions.map((d) => {
              const over = isDecisionOverdue(d);
              return `
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:0.85rem;flex-wrap:wrap;padding:0.85rem 1rem;border:1px solid ${over ? "#E8B4B4" : "var(--border)"};border-left:4px solid ${over ? "#B83535" : d.priority === "High" || d.priority === "Urgent" ? "#C9822B" : "var(--accent-leadership)"};border-radius:10px;background:${over ? "#FFF9F9" : "var(--surface-subtle)"};">
                  <div style="flex:1;min-width:240px;">
                    <div style="display:flex;align-items:center;gap:0.4rem;flex-wrap:wrap;margin-bottom:0.25rem;">
                      <strong>#${esc(d.motion_number)}</strong>
                      <span class="badge badge-blue">${esc(d.category)}</span>
                      ${d.priority && d.priority !== "Normal" ? `<span class="badge ${d.priority === "Urgent" ? "badge-red" : "badge-amber"}">${esc(d.priority)}</span>` : ""}
                      ${d.due_date ? `<span class="badge ${over ? "badge-red" : ""}">${over ? "⚠️ Overdue • " : "📅 Due "}${formatDate(d.due_date)}</span>` : ""}
                    </div>
                    <div style="font-weight:700;font-size:0.96rem;">${esc(d.title)}</div>
                    ${d.details ? `<div style="font-size:0.82rem;color:var(--text-secondary);margin-top:3px;">${esc(d.details)}</div>` : ""}
                    <div style="font-size:0.79rem;color:var(--text-muted);margin-top:4px;">
                      👤 ${zh ? "负责人" : "Owner"}: <strong>${esc(d.owner || (zh ? "未指派" : "Unassigned"))}</strong> &bull; ${zh ? "表决日期" : "Voted"} ${formatDate(d.decision_date)}
                    </div>
                  </div>
                  <div style="display:flex;gap:0.35rem;flex-shrink:0;">
                    <button class="btn btn-sm edit-dec" data-id="${d.id}">${zh ? "编辑" : "Edit"}</button>
                    <button class="btn btn-leadership btn-sm toggle-dec-status" data-id="${d.id}">✓ ${zh ? "标记完成" : "Complete"}</button>
                  </div>
                </div>
              `;
            }).join("")}
          </div>
        `}
      </div>
    ` : minutesSubView === "roadmap" ? `
      <div id="roadmap-host"></div>
    ` : `
      <div class="card">
        <div class="toolbar" style="margin-bottom:1rem;">
          <div>
            <h3 class="serif" style="font-size:1.2rem;">${zh ? "可检索历次执委会决议总表" : "Searchable Past Decisions Register"}</h3>
            <span style="font-size:0.82rem;color:var(--text-muted);">${zh ? "快速查阅历年表决决议、政策、截止日期与负责人" : "Quickly reference voted motions, policies, due dates, and action owners across church board history."}</span>
          </div>
          <input type="search" id="dec-search" class="search-input" placeholder="${zh ? "搜索决议号、政策、负责人..." : "Search motion, policy, owner..."}" value="${esc(decisionSearch)}" />
        </div>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>${zh ? "决议编号" : "Motion #"}</th>
                <th>${zh ? "日期 / 截止" : "Date / Due"}</th>
                <th>${zh ? "决议与详情" : "Decision & Details"}</th>
                <th>${zh ? "类别" : "Category"}</th>
                <th>${zh ? "表决 / 状态" : "Vote / Status"}</th>
                <th>${zh ? "负责人" : "Action Owner"}</th>
                <th style="text-align:right;">${zh ? "操作" : "Actions"}</th>
              </tr>
            </thead>
            <tbody>
              ${filteredDecisions.length === 0 ? `<tr><td colspan="7" style="text-align:center;padding:2rem;color:var(--text-muted);">${zh ? "未找到匹配的决议。" : "No matching decisions found."}</td></tr>` : filteredDecisions.map((d) => {
                const over = isDecisionOverdue(d);
                return `
                  <tr>
                    <td><strong>${esc(d.motion_number)}</strong></td>
                    <td style="white-space:nowrap;font-size:0.82rem;">
                      <div>${formatDate(d.decision_date)}</div>
                      ${d.due_date ? `<div style="margin-top:3px;"><span class="badge ${over ? "badge-red" : ""}" style="font-size:0.7rem;">${over ? "⚠️ " : "Due "}${formatDate(d.due_date)}</span></div>` : ""}
                    </td>
                    <td>
                      <strong>${esc(d.title)}</strong>
                      ${d.priority && d.priority !== "Normal" ? `<span class="badge ${d.priority === "Urgent" ? "badge-red" : "badge-amber"}" style="margin-left:0.35rem;">${esc(d.priority)}</span>` : ""}
                      ${d.details ? `<div style="font-size:0.81rem;color:var(--text-secondary);margin-top:3px;">${esc(d.details)}</div>` : ""}
                    </td>
                    <td><span class="badge badge-blue">${esc(d.category)}</span></td>
                    <td>
                      <span class="badge ${d.outcome === "Carried" ? "badge-green" : "badge-amber"}">${esc(d.outcome)}</span>
                      <div style="margin-top:4px;"><span class="badge">${esc(d.status)}</span></div>
                    </td>
                    <td>${esc(d.owner || "—")}</td>
                    <td style="text-align:right;white-space:nowrap;">
                      <button class="btn btn-sm edit-dec" data-id="${d.id}">${zh ? "编辑" : "Edit"}</button>
                      <button class="btn btn-sm toggle-dec-status" data-id="${d.id}">${d.status === "Completed" ? (zh ? "重开" : "Reopen") : (zh ? "完成" : "Complete")}</button>
                      <button class="btn btn-sm btn-danger del-dec" data-id="${d.id}">&times;</button>
                    </td>
                  </tr>
                `;
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `}
  `;

  container.querySelectorAll("[data-mv]").forEach((b) => {
    b.addEventListener("click", () => {
      minutesSubView = b.dataset.mv;
      renderMinutesTab(container, minutes, decisions, roadmap, people, openAgendaBuilder, reload);
    });
  });

  if (minutesSubView === "roadmap") {
    renderRoadmapSection(container.querySelector("#roadmap-host"), roadmap, people, reload);
  }

  container.querySelector("#min-build-agenda").addEventListener("click", () => openAgendaBuilder && openAgendaBuilder());
  container.querySelector("#dec-export-csv").addEventListener("click", () =>
    downloadCsv("/api/export/decisions", `gateway_${state.congregation}_decisions.csv`)
  );
  container.querySelector("#min-print").addEventListener("click", () => window.print());
  container.querySelector("#min-new-btn").addEventListener("click", () => showMinuteModal(null, reload));
  container.querySelector("#dec-new-btn").addEventListener("click", () => showDecisionModal(minutes, null, people, reload));

  const decSearchEl = container.querySelector("#dec-search");
  if (decSearchEl) {
    decSearchEl.addEventListener("input", (e) => {
      decisionSearch = e.target.value;
      renderMinutesTab(container, minutes, decisions, roadmap, people, openAgendaBuilder, reload);
      const next = container.querySelector("#dec-search");
      next.focus();
      next.setSelectionRange(decisionSearch.length, decisionSearch.length);
    });
  }

  container.querySelectorAll(".copy-min-btn").forEach((b) => {
    b.addEventListener("click", () => {
      const m = minutes.find((x) => x.id === Number(b.dataset.id));
      const linked = decisions.filter((d) => d.minute_id === m.id);
      copyMinutesSummary(m, linked);
    });
  });

  container.querySelectorAll(".edit-min").forEach((b) => {
    b.addEventListener("click", () => {
      const m = minutes.find((x) => x.id === Number(b.dataset.id));
      showMinuteModal(m, reload);
    });
  });

  container.querySelectorAll(".del-min").forEach((b) => {
    b.addEventListener("click", async () => {
      if (!confirm(zh ? "确定删除这份会议记录？" : "Delete this meeting minutes record?")) return;
      await api(`/api/minutes/${b.dataset.id}`, { method: "DELETE" });
      toast(zh ? "会议记录已删除" : "Meeting minutes deleted");
      reload();
    });
  });

  container.querySelectorAll(".edit-dec").forEach((b) => {
    b.addEventListener("click", () => {
      const dec = decisions.find((x) => x.id === Number(b.dataset.id));
      showDecisionModal(minutes, dec, people, reload);
    });
  });

  container.querySelectorAll(".toggle-dec-status").forEach((b) => {
    b.addEventListener("click", async () => {
      const dec = decisions.find((x) => x.id === Number(b.dataset.id));
      const nextStatus = dec.status === "Completed" ? "Active" : "Completed";
      await api(`/api/decisions/${dec.id}`, {
        method: "PUT",
        body: JSON.stringify({ ...dec, status: nextStatus }),
      });
      toast(`Decision marked ${nextStatus}`);
      reload();
    });
  });

  container.querySelectorAll(".del-dec").forEach((b) => {
    b.addEventListener("click", async () => {
      if (!confirm(zh ? "确定删除这项决议？" : "Delete this recorded decision?")) return;
      await api(`/api/decisions/${b.dataset.id}`, { method: "DELETE" });
      toast(zh ? "决议已删除" : "Decision removed");
      reload();
    });
  });
}

function renderRosterAndSSTab(container, rosters, ssClasses, people, reload) {
  const zh = getLang() === "zh";
  container.innerHTML = `
    <div class="segmented-bar">
      <button class="seg-btn ros-sv-btn ${rosterSubView === "roster" ? "active" : ""}" data-sv="roster">
        ${LSVG.calendar} ${zh ? `安息日服事排班表 (${rosters.length})` : `Sabbath Duty Roster (${rosters.length})`}
      </button>
      <button class="seg-btn ros-sv-btn ${rosterSubView === "sabbath_school" ? "active" : ""}" data-sv="sabbath_school">
        ${LSVG.book} ${zh ? `安息日学班级与季度名单 (${ssClasses.length})` : `Sabbath School Classes (${ssClasses.length})`}
      </button>
    </div>
    <div id="ros-ss-body"></div>
  `;
  container.querySelectorAll(".ros-sv-btn").forEach((b) => {
    b.addEventListener("click", () => {
      rosterSubView = b.dataset.sv;
      renderRosterAndSSTab(container, rosters, ssClasses, people, reload);
    });
  });
  const subBody = container.querySelector("#ros-ss-body");
  if (rosterSubView === "sabbath_school") {
    renderSabbathSchoolSection(subBody, ssClasses, people, reload);
  } else {
    renderRosterTab(subBody, rosters, people, reload);
  }
}

function renderRosterTab(container, rosters, people, reload) {
  const zh = getLang() === "zh";
  const lastRoster = rosters.length > 0 ? rosters[rosters.length - 1] : null;
  container.innerHTML = `
    <div class="card">
      <div class="toolbar" style="margin-bottom:1rem;">
        <div>
          <h3 class="serif" style="font-size:1.22rem;">📋 ${zh ? "安息日服事排班表" : "Sabbath Service Duty Roster"}</h3>
          <span style="font-size:0.83rem;color:var(--text-muted);">${zh ? "安排每周讲员、司会、领诗、司琴、音控、执事与爱宴 — 支持名录联想、冲突提醒与一键复制微信通知" : "Coordinate weekly speakers, hosts, music, AV, deacons & hospitality — with directory autocomplete, conflict alerts & one-click team reminders"}</span>
        </div>
        <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
          ${lastRoster ? `<button class="btn btn-sm" id="roster-dup-btn">📄 ${zh ? "复制上周排班" : "Duplicate Last Sabbath"}</button>` : ""}
          <button class="btn btn-sm" id="roster-print">🖨 ${zh ? "打印排班表" : "Print Roster"}</button>
          <button class="btn btn-leadership btn-sm" id="roster-add-btn">+ ${zh ? "添加安息日排班" : "Add Sabbath Roster"}</button>
        </div>
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>${zh ? "安息日日期" : "Sabbath Date"}</th>
              <th>${zh ? "讲员 / 司会" : "Speaker & Host"}</th>
              <th>${zh ? "领诗 / 司琴" : "Worship & Music"}</th>
              <th>${zh ? "音控 / 执事" : "AV & Deacons"}</th>
              <th>${zh ? "儿童故事 / 爱宴" : "Children & Hospitality"}</th>
              <th>${zh ? "备注" : "Notes"}</th>
              <th style="text-align:right;">${zh ? "操作" : "Actions"}</th>
            </tr>
          </thead>
          <tbody>
            ${rosters.length === 0 ? `<tr><td colspan="7" style="text-align:center;padding:2rem;color:var(--text-muted);">${zh ? "尚未添加安息日排班。" : "No duty roster scheduled yet."}</td></tr>` : rosters.map((r) => {
              const conflicts = findRosterConflicts(r);
              return `
                <tr>
                  <td style="white-space:nowrap;">
                    <strong>${formatDate(r.sabbath_date)}</strong>
                    ${conflicts.map((c) => `
                      <div><span class="roster-conflict-pill" title="${esc(c.name)}: ${esc(c.roles.join(' + '))}">⚠️ ${esc(c.name)} (${c.roles.length} ${zh ? "职" : "roles"})</span></div>
                    `).join("")}
                  </td>
                  <td>
                    <div>🎙️ <strong>${esc(r.speaker || "—")}</strong></div>
                    <div style="font-size:0.8rem;color:var(--text-muted);">${zh ? "司会" : "Host"}: ${esc(r.elder_host || "—")}</div>
                  </td>
                  <td>
                    <div>🎵 ${esc(r.song_leader || "—")}</div>
                    <div style="font-size:0.8rem;color:var(--text-muted);">🎹 ${esc(r.pianist || "—")}</div>
                  </td>
                  <td>
                    <div>🎛️ ${esc(r.av_tech || "—")}</div>
                    <div style="font-size:0.8rem;color:var(--text-muted);">🤝 ${esc(r.deacons || "—")}</div>
                  </td>
                  <td>
                    <div>👧 ${esc(r.childrens_story || "—")}</div>
                    <div style="font-size:0.8rem;color:var(--text-muted);">🍽️ ${esc(r.hospitality || "—")}</div>
                  </td>
                  <td style="font-size:0.82rem;color:var(--text-secondary);">
                    <div>${esc(r.notes || "—")}</div>
                    ${
                      (r.confirmations || []).length > 0
                        ? `<div style="display:flex;flex-wrap:wrap;gap:0.3rem;margin-top:4px;">
                            ${r.confirmations
                              .map(
                                (cf) => `<span class="badge ${cf.status === "Confirmed" ? "badge-green" : "badge-amber"}" title="${esc(cf.note || cf.status)}">${cf.status === "Confirmed" ? "✓" : "🔄"} ${esc(cf.member_name)} (${esc(cf.role_slot)})</span>`
                              )
                              .join("")}
                          </div>`
                        : ""
                    }
                  </td>
                  <td style="text-align:right;white-space:nowrap;">
                    <button class="btn btn-sm sync-roster-bulletin" data-id="${r.id}" title="${zh ? "一键同步到公共页面安息日崇拜单" : "Sync speaker & order of worship to Public Sabbath Bulletin"}">🔄 ${zh ? "同步周报" : "Sync Bulletin"}</button>
                    <button class="btn btn-sm copy-roster-rem" data-id="${r.id}" title="${zh ? "复制服事提醒到微信/WhatsApp" : "Copy formatted Sabbath reminder"}">📣 ${zh ? "提醒" : "Remind"}</button>
                    <button class="btn btn-sm edit-roster" data-id="${r.id}">${zh ? "编辑" : "Edit"}</button>
                    <button class="btn btn-sm btn-danger del-roster" data-id="${r.id}">&times;</button>
                  </td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;

  container.querySelector("#roster-print").addEventListener("click", () => window.print());
  container.querySelector("#roster-add-btn").addEventListener("click", () => showRosterModal(null, people, reload));
  container.querySelector("#roster-dup-btn")?.addEventListener("click", () => {
    if (!lastRoster) return;
    // Suggest +7 days from the last scheduled Sabbath
    const d = new Date(lastRoster.sabbath_date + "T12:00:00");
    d.setDate(d.getDate() + 7);
    const nextDate = d.toISOString().slice(0, 10);
    showRosterModal({ ...lastRoster, id: null, sabbath_date: nextDate }, people, reload, true);
  });
  container.querySelectorAll(".sync-roster-bulletin").forEach((b) => {
    b.addEventListener("click", async () => {
      const r = rosters.find((x) => x.id === Number(b.dataset.id));
      try {
        await api(`/api/roster/${r.id}/sync-bulletin`, { method: "POST", body: JSON.stringify({}) });
        toast(zh ? `已将 ${formatDate(r.sabbath_date)} 排班同步到公共页面安息日崇拜单！` : `Synced ${formatDate(r.sabbath_date)} roster to Public Sabbath Bulletin!`);
      } catch (err) {
        toast(err.message, "error");
      }
    });
  });
  container.querySelectorAll(".copy-roster-rem").forEach((b) => {
    b.addEventListener("click", () => {
      const r = rosters.find((x) => x.id === Number(b.dataset.id));
      copySabbathReminder(r);
    });
  });
  container.querySelectorAll(".edit-roster").forEach((b) => {
    b.addEventListener("click", () => {
      const r = rosters.find((x) => x.id === Number(b.dataset.id));
      showRosterModal(r, people, reload);
    });
  });
  container.querySelectorAll(".del-roster").forEach((b) => {
    b.addEventListener("click", async () => {
      if (!confirm(zh ? "确定删除该周排班？" : "Delete this duty roster entry?")) return;
      await api(`/api/roster/${b.dataset.id}`, { method: "DELETE" });
      toast(zh ? "排班已删除" : "Roster entry deleted");
      reload();
    });
  });
}

function showRosterModal(existing, people, onDone, isDuplicate = false) {
  const zh = getLang() === "zh";
  const isEditing = Boolean(existing && existing.id && !isDuplicate);
  const directoryNames = Array.from(new Set(["Pastor Chris Guo", ...(people || []).map((p) => p.full_name)]));
  const datalistHtml = `<datalist id="roster-dir-names">${directoryNames.map((n) => `<option value="${esc(n)}"></option>`).join("")}</datalist>`;

  openModal(
    isEditing ? (zh ? "编辑安息日服事排班" : "Edit Sabbath Duty Roster") : isDuplicate ? (zh ? "复制排班到下周安息日" : "Duplicate Roster for Next Sabbath") : (zh ? "添加安息日服事排班" : "Add Sabbath Duty Roster"),
    `
      ${datalistHtml}
      <form id="roster-form">
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "安息日日期" : "Sabbath Date"}</label>
            <input type="date" class="form-control" name="sabbath_date" required value="${esc(existing?.sabbath_date || todayISO())}" />
          </div>
          <div class="form-group">
            <label>${zh ? "讲员" : "Speaker / Preacher"}</label>
            <input class="form-control" name="speaker" list="roster-dir-names" value="${esc(existing?.speaker || "Pastor Chris Guo")}" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "司会 / 值班长老" : "Platform Elder / Host"}</label>
            <input class="form-control" name="elder_host" list="roster-dir-names" value="${esc(existing?.elder_host || "")}" placeholder="Pick from directory or type..." />
          </div>
          <div class="form-group">
            <label>${zh ? "领诗" : "Song Leader"}</label>
            <input class="form-control" name="song_leader" list="roster-dir-names" value="${esc(existing?.song_leader || "")}" placeholder="Pick from directory or type..." />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "司琴 / 敬拜团队" : "Pianist / Music Team"}</label>
            <input class="form-control" name="pianist" list="roster-dir-names" value="${esc(existing?.pianist || "")}" />
          </div>
          <div class="form-group">
            <label>${zh ? "音控 / 直播同工" : "AV / Sound Tech"}</label>
            <input class="form-control" name="av_tech" list="roster-dir-names" value="${esc(existing?.av_tech || "")}" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "执事 / 迎宾接待" : "Deacons / Ushers"}</label>
            <input class="form-control" name="deacons" list="roster-dir-names" value="${esc(existing?.deacons || "")}" />
          </div>
          <div class="form-group">
            <label>${zh ? "儿童故事" : "Children's Story"}</label>
            <input class="form-control" name="childrens_story" list="roster-dir-names" value="${esc(existing?.childrens_story || "")}" />
          </div>
        </div>
        <div class="form-group">
          <label>${zh ? "爱宴接待小组" : "Hospitality / Potluck Team"}</label>
          <input class="form-control" name="hospitality" list="roster-dir-names" value="${esc(existing?.hospitality || "")}" />
        </div>
        <div class="form-group">
          <label>${zh ? "特别备注" : "Special Notes"}</label>
          <input class="form-control" name="notes" value="${esc(existing?.notes || "")}" placeholder="e.g., Communion emblems, baptism robes..." />
        </div>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">${zh ? "取消" : "Cancel"}</button>
          <button type="submit" class="btn btn-leadership">${isEditing ? (zh ? "保存修改" : "Save Changes") : (zh ? "加入排班表" : "Add to Duty Roster")}</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelector("#roster-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = Object.fromEntries(new FormData(e.target).entries());
        try {
          if (isEditing) {
            await api(`/api/roster/${existing.id}`, { method: "PUT", body: JSON.stringify(payload) });
            toast(zh ? "服事排班已更新" : "Duty roster updated");
          } else {
            await api("/api/roster", { method: "POST", body: JSON.stringify(payload) });
            toast(zh ? "已添加到安息日排班表！" : "Added to Sabbath Duty Roster!");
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

function showMinuteModal(existing, onDone, isDraft = false) {
  const zh = getLang() === "zh";
  const isEditing = Boolean(existing && existing.id && !isDraft);
  openModal(
    isEditing ? (zh ? "编辑执委会议记录" : "Edit Leadership Meeting Minutes") : isDraft ? (zh ? "从议程开始记录会议纪要" : "Start Minutes from Board Agenda") : (zh ? "记录执委会议纪要" : "Record Leadership Meeting Minutes"),
    `
      <form id="min-form">
        <div class="form-group">
          <label>${zh ? "会议标题" : "Meeting Title"}</label>
          <input class="form-control" name="title" required value="${esc(existing?.title || "")}" placeholder="e.g., December Church Board Meeting" />
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "会议日期" : "Meeting Date"}</label>
            <input type="date" class="form-control" name="meeting_date" required value="${esc(existing?.meeting_date || todayISO())}" />
          </div>
          <div class="form-group">
            <label>${zh ? "会议类型" : "Meeting Type"}</label>
            <select class="form-control" name="meeting_type">
              ${["Church Board", "Business Meeting", "Elders Council", "Ministry Leaders"].map((mt) => `
                <option value="${mt}" ${existing?.meeting_type === mt ? "selected" : ""}>${mt}</option>
              `).join("")}
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "书记 / 记录人" : "Secretary / Recorder"}</label>
            <input class="form-control" name="secretary" value="${esc(existing?.secretary || state.user?.name || "")}" />
          </div>
          <div class="form-group">
            <label>${zh ? "出席人员" : "Attendees"}</label>
            <input class="form-control" name="attendees" value="${esc(existing?.attendees || "")}" placeholder="Names of leaders present..." />
          </div>
        </div>
        <div class="form-group">
          <label>${zh ? "核心摘要" : "Executive Summary"}</label>
          <input class="form-control" name="summary" value="${esc(existing?.summary || "")}" placeholder="One-line highlight of key outcomes..." />
        </div>
        <div class="form-group">
          <label>${zh ? "完整会议记录" : "Full Minutes"}</label>
          <textarea class="form-control" name="body" rows="6" required placeholder="1. Opening devotion & prayer...&#10;2. Previous minutes...&#10;3. Agenda items discussed...">${esc(existing?.body || "")}</textarea>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">${zh ? "取消" : "Cancel"}</button>
          <button type="submit" class="btn btn-leadership">${isEditing ? (zh ? "保存修改" : "Save Changes") : (zh ? "保存会议纪要" : "Save Minutes")}</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelector("#min-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = Object.fromEntries(new FormData(e.target).entries());
        try {
          if (isEditing) {
            await api(`/api/minutes/${existing.id}`, { method: "PUT", body: JSON.stringify(payload) });
            toast(zh ? "会议记录已更新" : "Meeting minutes updated");
          } else {
            await api("/api/minutes", { method: "POST", body: JSON.stringify(payload) });
            toast(zh ? "会议记录已保存" : "Leadership minutes recorded");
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

function showDecisionModal(minutes, existing, people, onDone) {
  const zh = getLang() === "zh";
  const ownerList = Array.from(new Set(["Pastor Chris Guo", ...(people || []).map((p) => p.full_name)]));
  openModal(
    existing ? (zh ? "编辑决议与行动事项" : "Edit Leadership Decision / Action") : (zh ? "登记执委会决议 / 行动事项" : "Log Leadership Decision / Action"),
    `
      <datalist id="dec-owners-list">${ownerList.map((n) => `<option value="${esc(n)}"></option>`).join("")}</datalist>
      <form id="dec-form">
        <div class="form-group">
          <label>${zh ? "决议 / 行动标题" : "Decision / Motion Title"}</label>
          <input class="form-control" name="title" required value="${esc(existing?.title || "")}" placeholder="e.g., Approve 2027 Youth Camp Scholarship Fund" />
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "决议编号（留空自动生成）" : "Motion Number (auto if blank)"}</label>
            <input class="form-control" name="motion_number" value="${esc(existing?.motion_number || "")}" placeholder="e.g., 2026-12-01" />
          </div>
          <div class="form-group">
            <label>${zh ? "表决日期" : "Decision Date"}</label>
            <input type="date" class="form-control" name="decision_date" required value="${esc(existing?.decision_date || todayISO())}" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "行动截止日期（可选）" : "Action Due Date (optional)"}</label>
            <input type="date" class="form-control" name="due_date" value="${esc(existing?.due_date || "")}" />
          </div>
          <div class="form-group">
            <label>${zh ? "优先级" : "Priority"}</label>
            <select class="form-control" name="priority">
              ${["Normal", "High", "Urgent"].map((pr) => `<option value="${pr}" ${(existing?.priority || "Normal") === pr ? "selected" : ""}>${pr}</option>`).join("")}
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "类别" : "Category"}</label>
            <select class="form-control" name="category">
              ${["Ministry", "Finance", "Facilities", "Membership", "Policy"].map((c) => `<option value="${c}" ${(existing?.category || "Ministry") === c ? "selected" : ""}>${c}</option>`).join("")}
            </select>
          </div>
          <div class="form-group">
            <label>${zh ? "表决结果" : "Vote Outcome"}</label>
            <select class="form-control" name="outcome">
              ${["Carried", "Tabled", "Declined"].map((o) => `<option value="${o}" ${(existing?.outcome || "Carried") === o ? "selected" : ""}>${o}</option>`).join("")}
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "关联会议（可选）" : "Linked Meeting (optional)"}</label>
            <select class="form-control" name="minute_id">
              <option value="">— ${zh ? "独立决议" : "Standalone Decision"} —</option>
              ${minutes.map((m) => `<option value="${m.id}" ${existing?.minute_id === m.id ? "selected" : ""}>${formatDate(m.meeting_date)} — ${esc(m.title)}</option>`).join("")}
            </select>
          </div>
          <div class="form-group">
            <label>${zh ? "负责人" : "Action Owner"}</label>
            <input class="form-control" name="owner" list="dec-owners-list" value="${esc(existing?.owner || "")}" placeholder="Person responsible..." />
          </div>
        </div>
        <div class="form-group">
          <label>${zh ? "详情与执行说明" : "Details & Implementation Notes"}</label>
          <textarea class="form-control" name="details" rows="3" placeholder="Budget amounts, scope, deadlines...">${esc(existing?.details || "")}</textarea>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">${zh ? "取消" : "Cancel"}</button>
          <button type="submit" class="btn btn-leadership">${existing ? (zh ? "保存修改" : "Save Changes") : (zh ? "登记决议" : "Record Decision")}</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelector("#dec-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = Object.fromEntries(new FormData(e.target).entries());
        payload.minute_id = payload.minute_id ? Number(payload.minute_id) : null;
        try {
          if (existing) {
            await api(`/api/decisions/${existing.id}`, { method: "PUT", body: JSON.stringify({ ...existing, ...payload }) });
            toast(zh ? "决议已更新" : "Decision updated");
          } else {
            await api("/api/decisions", { method: "POST", body: JSON.stringify(payload) });
            toast(zh ? "已添加到执委会决议总表" : "Decision added to Past Decisions Register");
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
