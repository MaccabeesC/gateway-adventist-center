import {
  api,
  closeModal,
  esc,
  formatDate,
  hasAnyRole,
  heroBannerAttrs,
  openModal,
  openSpaceBannerModal,
  state,
  toast,
} from "./api.js";
import { getLang, t } from "./i18n.js";
import { renderPersonalQaTab, showAskQuestionModal } from "./qa.js";
import {
  renderMyProfileSection,
  renderMyServingSection,
  renderScriptureMemorySection,
  renderSermonNotesSection,
  renderSpiritualGiftsSection,
  renderTodayTab,
  showSermonNoteModal,
} from "./personal_plus.js";

let prayerJournalFilter = "all";
let selectedDevotionId = null;
let selectedTrack = "fast"; // 'fast' | 'identity' | 'bible_study'
let expandedModuleIds = new Set();
let selectedSSQuarter = "2026 Q4";
let studySubTab = "devotions"; // 'devotions' | 'memory' | 'sermon_notes' | 'inventory'
let servingSubTab = "duties"; // 'duties' | 'sabbath_school' | 'care_group'
let profileSubTab = "contact"; // 'contact' | 'gifts'

const P_SVG = {
  sun: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`,
  sunset: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 18a5 5 0 0 0-10 0"/><line x1="12" y1="9" x2="12" y2="2"/><line x1="4.22" y1="10.22" x2="5.64" y2="11.64"/><line x1="1" y1="18" x2="3" y2="18"/><line x1="21" y1="18" x2="23" y2="18"/><line x1="18.36" y1="11.64" x2="19.78" y2="10.22"/><line x1="23" y1="22" x2="1" y2="22"/></svg>`,
  heart: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`,
  book: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>`,
  note: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>`,
  users: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
  calendar: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`,
  home: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>`,
  chat: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`,
  spark: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8z"/></svg>`,
  user: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
  image: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`,
  plus: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
};

function personalGreeting(userName, zh) {
  const hr = new Date().getHours();
  const cleanName = (userName || "").trim();
  const shortName = /^(Pastor|Elder)\s+/i.test(cleanName)
    ? cleanName.split(/\s+/).slice(0, 2).join(" ")
    : cleanName.split(/\s+/)[0] || cleanName;
  if (zh) {
    const sal = hr < 12 ? "早安" : hr < 18 ? "午安" : "晚安";
    return `${sal}，${shortName}`;
  }
  const sal = hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : "Peaceful evening";
  return `${sal}, ${shortName}`;
}

const TRACK_META = {
  fast: {
    name: "FAST Study",
    tagline: "Scripture memory, foundational discipleship & living faith",
    icon: "⚡",
  },
  identity: {
    name: "Adventist Identity",
    tagline: "Core biblical pillars, Sabbath, Sanctuary, Hope & Mission",
    icon: "🕊️",
  },
  bible_study: {
    name: "How to Give Bible Study",
    tagline: "Practical tools, 5-step study flow & 10-lesson outline",
    icon: "📖",
  },
};

export async function renderPersonalPlace(root) {
  // Normalize legacy deep-link subtabs cleanly into our 7 Level-1 tabs
  let tab = state.subTabs.personal || "today";
  if (tab === "devotions") { tab = "study"; studySubTab = "devotions"; state.subTabs.personal = "study"; }
  if (tab === "inventory") { tab = "study"; studySubTab = "inventory"; state.subTabs.personal = "study"; }
  if (tab === "sabbath_school") { tab = "serving"; servingSubTab = "sabbath_school"; state.subTabs.personal = "serving"; }
  if (tab === "care_group") { tab = "serving"; servingSubTab = "care_group"; state.subTabs.personal = "serving"; }

  const zh = getLang() === "zh";
  const [
    prayers,
    devotions,
    inventory,
    discipleship,
    ssData,
    cgData,
    qaData,
    servingData,
    sermonData,
    memData,
    profileData,
    giftsData,
  ] = await Promise.all([
    api("/api/personal/prayers"),
    api("/api/personal/devotions"),
    api("/api/personal/inventory"),
    api("/api/personal/discipleship"),
    api(`/api/personal/sabbath-school?quarter=${encodeURIComponent(selectedSSQuarter)}`),
    api("/api/personal/care-groups"),
    api("/api/personal/qa"),
    api("/api/personal/serving"),
    api("/api/personal/sermon-notes"),
    api("/api/personal/memory"),
    api("/api/personal/profile"),
    api("/api/personal/gifts"),
  ]);

  const activePrayers = prayers.filter((p) => p.status === "praying").length;
  const answeredCount = prayers.filter((p) => p.status === "answered").length;
  const completedDevotions = devotions.filter((d) => d.completed).length;
  const masteredModules = inventory.filter((m) => m.status === "mastered").length;
  const memorizedVerses = (memData.verses || []).filter((v) => v.mastery === "memorized").length;
  const sermonNotesCount = (sermonData.notes || []).length;
  const dutiesCount = (servingData.duties || []).length;
  const confirmedDuties = (servingData.duties || []).filter((d) => d.status === "Confirmed").length;
  const isPastor = hasAnyRole("pastor", "elder");
  const bul = sermonData?.current_bulletin;
  const todayLabel = new Date().toLocaleDateString(zh ? "zh-CN" : "en-US", { weekday: "long", month: "short", day: "numeric" });

  const jumpTo = (nextTab, nextSub) => {
    state.subTabs.personal = nextTab;
    if (nextTab === "study" && nextSub) studySubTab = nextSub;
    if (nextTab === "serving" && nextSub) servingSubTab = nextSub;
    if (nextTab === "profile" && nextSub) profileSubTab = nextSub;
    renderPersonalPlace(root);
  };

  root.innerHTML = `
    <section class="space-hero theme-personal${heroBannerAttrs("personal")}">
      <div>
        <div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.45rem;">
          <span class="space-kicker kicker-personal" style="margin-bottom:0;">${esc(state.congregationMeta.full_name)} &bull; ${esc(todayLabel)}</span>
          ${
            bul?.friday_sunset
              ? `<span class="sabbath-sunset-pill">${P_SVG.sunset} ${zh ? `安息日周五日落 ${esc(bul.friday_sunset)}` : `Sabbath begins Fri ${esc(bul.friday_sunset)}`}</span>`
              : ""
          }
        </div>
        <h1>${esc(personalGreeting(state.user.name, zh))}</h1>
        <p>${zh ? "在安静中亲近神、记录感恩与祷告，并与教会大家庭同行。" : "A quiet sanctuary for Scripture, prayer, sermon reflections, and church fellowship."}</p>
      </div>
      <div class="hero-actions single-row">
        <button class="btn btn-personal" id="pers-add-prayer">${P_SVG.plus} ${zh ? "新建祷告" : "New Prayer"}</button>
        <button class="btn" id="pers-new-sermon-note">${P_SVG.note} ${zh ? "讲道笔记" : "Sermon Note"}</button>
        <div class="quick-add-wrap">
          <button class="btn" id="pers-quick-toggle">${P_SVG.plus} ${zh ? "快捷操作" : "Quick Add"} &#9662;</button>
          <div class="quick-add-menu" id="pers-quick-menu" style="display:none;">
            <button class="quick-add-item" id="pers-add-disciple">${P_SVG.users} ${esc(t("btn_add_disciple"))}</button>
            <button class="quick-add-item" id="pers-ask-qa">${P_SVG.chat} ${zh ? "向牧师与长老提问" : "Ask Pastors & Elders"}</button>
            ${isPastor ? `<button class="quick-add-item" id="pers-add-study">${P_SVG.book} ${esc(t("btn_add_study"))}</button>` : ""}
            ${isPastor ? `<button class="quick-add-item" id="pers-edit-banner">${P_SVG.image} ${esc(t("btn_cover_photo"))}</button>` : ""}
          </div>
        </div>
      </div>
    </section>

    <div class="pers-glance-strip">
      <button type="button" class="pers-glance-chip g-sage pers-kpi-jump" data-tab="prayers">
        <span class="pers-glance-icon">${P_SVG.heart}</span>
        <span class="pers-glance-body">
          <span class="pers-glance-title">${zh ? "守望祷告" : "Prayer Journal"}</span>
          <span class="pers-glance-metric">${activePrayers} <span>/ ${answeredCount} ${zh ? "蒙应允" : "answered"}</span></span>
          <span class="pers-glance-sub">${prayers.filter((p) => p.is_published).length} ${zh ? "条同步公共墙" : "on Public Wall"}</span>
        </span>
      </button>

      <button type="button" class="pers-glance-chip g-blue pers-kpi-jump" data-tab="study">
        <span class="pers-glance-icon">${P_SVG.book}</span>
        <span class="pers-glance-body">
          <span class="pers-glance-title">${zh ? "灵修与背经" : "Devotions & Study"}</span>
          <span class="pers-glance-metric">${completedDevotions}/${devotions.length} <span>&bull; ${memorizedVerses} ${zh ? "熟记" : "mem."}</span></span>
          <span class="pers-glance-sub">${sermonNotesCount} ${zh ? "篇讲道笔记" : "sermon notes saved"}</span>
        </span>
      </button>

      <button type="button" class="pers-glance-chip pers-kpi-jump" data-tab="serving">
        <span class="pers-glance-icon">${P_SVG.calendar}</span>
        <span class="pers-glance-body">
          <span class="pers-glance-title">${zh ? "服事与小组" : "Serving & Groups"}</span>
          <span class="pers-glance-metric">${dutiesCount} <span>${zh ? "项排班" : "duties"} (${confirmedDuties} ✓)</span></span>
          <span class="pers-glance-sub">${ssData.my_enrollment ? "Sabbath School ✓" : "Pick SS"} &bull; ${cgData.my_membership ? "Care Group ✓" : "Pick CG"}</span>
        </span>
      </button>

      <button type="button" class="pers-glance-chip g-plum pers-kpi-jump" data-tab="discipleship">
        <span class="pers-glance-icon">${P_SVG.users}</span>
        <span class="pers-glance-body">
          <span class="pers-glance-title">${zh ? "查经与问答" : "Studies & Q&A"}</span>
          <span class="pers-glance-metric">${discipleship.length} <span>/ ${(qaData.my_questions || []).length} Q&amp;A</span></span>
          <span class="pers-glance-sub">${masteredModules}/${inventory.length} ${zh ? "装备已掌握" : "modules mastered"}</span>
        </span>
      </button>
    </div>

    <div class="subtabs subtabs-lined" id="pers-subtabs">
      <button class="subtab ${tab === "today" ? "active" : ""}" data-tab="today">
        ${P_SVG.sun} ${zh ? "今日灵修" : "Today"}
      </button>
      <button class="subtab ${tab === "prayers" ? "active" : ""}" data-tab="prayers">
        ${P_SVG.heart} ${zh ? "祷告日记" : "Prayers"} <span class="subtab-count">${prayers.length}</span>
      </button>
      <button class="subtab ${tab === "study" ? "active" : ""}" data-tab="study">
        ${P_SVG.book} ${zh ? "灵修与研经" : "Devotions & Study"} <span class="subtab-count">${completedDevotions}/${devotions.length}</span>
      </button>
      <button class="subtab ${tab === "discipleship" ? "active" : ""}" data-tab="discipleship">
        ${P_SVG.users} ${esc(t("tab_discipleship"))} <span class="subtab-count">${discipleship.length}</span>
      </button>
      <button class="subtab ${tab === "serving" ? "active" : ""}" data-tab="serving">
        ${P_SVG.calendar} ${zh ? "服事与小组" : "Serving & Groups"} <span class="subtab-count">${dutiesCount}</span>
      </button>
      <button class="subtab ${tab === "qa" ? "active" : ""}" data-tab="qa">
        ${P_SVG.chat} ${zh ? "牧师长老问答" : "My Q&A"} <span class="subtab-count">${(qaData.my_questions || []).length}</span>
      </button>
      <button class="subtab ${tab === "profile" ? "active" : ""}" data-tab="profile">
        ${P_SVG.spark} ${zh ? "恩赐与档案" : "Gifts & Profile"}
      </button>
    </div>

    <div id="pers-tab-body"></div>
  `;

  root.querySelectorAll("#pers-subtabs .subtab, .pers-kpi-jump").forEach((b) => {
    b.addEventListener("click", () => {
      state.subTabs.personal = b.dataset.tab;
      renderPersonalPlace(root);
    });
  });

  // Hero Quick-Add Dropdown
  const qToggle = root.querySelector("#pers-quick-toggle");
  const qMenu = root.querySelector("#pers-quick-menu");
  qToggle?.addEventListener("click", (e) => {
    e.stopPropagation();
    qMenu.style.display = qMenu.style.display === "none" ? "flex" : "none";
  });
  document.addEventListener("click", () => {
    if (qMenu) qMenu.style.display = "none";
  }, { once: true });

  root.querySelector("#pers-add-prayer").addEventListener("click", () => showPersonalPrayerModal(null, () => jumpTo("prayers")));
  root.querySelector("#pers-new-sermon-note").addEventListener("click", () => {
    const prefill = bul ? { sermon_date: bul.sabbath_date, sermon_title: bul.sermon_title, speaker: bul.speaker, scripture: bul.scripture_reading } : null;
    showSermonNoteModal(null, prefill, () => jumpTo("study", "sermon_notes"));
  });
  root.querySelector("#pers-add-disciple")?.addEventListener("click", () => showDiscipleshipModal(null, () => jumpTo("discipleship")));
  root.querySelector("#pers-ask-qa")?.addEventListener("click", () =>
    showAskQuestionModal(() => jumpTo("qa"), { endpoint: "/api/personal/qa" })
  );
  root.querySelector("#pers-add-study")?.addEventListener("click", () => showStudyItemModal(null, () => jumpTo("study", "inventory")));
  root.querySelector("#pers-edit-banner")?.addEventListener("click", () =>
    openSpaceBannerModal("personal", "Personal Place", () => renderPersonalPlace(root))
  );

  const reload = () => renderPersonalPlace(root);
  const body = root.querySelector("#pers-tab-body");

  if (tab === "today") {
    renderTodayTab(body, { prayers, devotions, servingData, sermonData, memData, ssData, cgData, qaData }, jumpTo, reload);
  } else if (tab === "prayers") {
    renderPrayerJournalTab(body, prayers, reload);
  } else if (tab === "study") {
    body.innerHTML = `
      <div class="segmented-bar" id="pers-study-seg">
        <button class="seg-btn ${studySubTab === "devotions" ? "active" : ""}" data-sub="devotions">${P_SVG.book} ${zh ? "每日灵修" : "Daily Devotions"} (${completedDevotions}/${devotions.length})</button>
        <button class="seg-btn ${studySubTab === "memory" ? "active" : ""}" data-sub="memory">${P_SVG.spark} ${zh ? "圣经背诵卡" : "Scripture Memory"} (${memorizedVerses}/${(memData.verses || []).length})</button>
        <button class="seg-btn ${studySubTab === "sermon_notes" ? "active" : ""}" data-sub="sermon_notes">${P_SVG.note} ${zh ? "讲道笔记" : "Sermon Notes"} (${sermonNotesCount})</button>
        <button class="seg-btn ${studySubTab === "inventory" ? "active" : ""}" data-sub="inventory">${P_SVG.sun} ${zh ? "圣经装备库" : "Biblical Inventory"} (${masteredModules}/${inventory.length})</button>
      </div>
      <div id="pers-study-inner"></div>
    `;
    body.querySelectorAll("#pers-study-seg .seg-btn").forEach((b) => {
      b.addEventListener("click", () => {
        studySubTab = b.dataset.sub;
        renderPersonalPlace(root);
      });
    });
    const inner = body.querySelector("#pers-study-inner");
    if (studySubTab === "devotions") renderDevotionsTab(inner, devotions, reload);
    if (studySubTab === "memory") renderScriptureMemorySection(inner, memData, reload);
    if (studySubTab === "sermon_notes") renderSermonNotesSection(inner, sermonData, reload);
    if (studySubTab === "inventory") renderInventoryTab(inner, inventory, reload);
  } else if (tab === "discipleship") {
    renderDiscipleshipTab(body, discipleship, reload);
  } else if (tab === "serving") {
    body.innerHTML = `
      <div class="segmented-bar" id="pers-serving-seg">
        <button class="seg-btn ${servingSubTab === "duties" ? "active" : ""}" data-sub="duties">${P_SVG.calendar} ${zh ? "我的安息日服事与报名" : "My Sabbath Serving & RSVPs"} (${dutiesCount})</button>
        <button class="seg-btn ${servingSubTab === "sabbath_school" ? "active" : ""}" data-sub="sabbath_school">${P_SVG.book} ${zh ? "我的安息日学" : "My Sabbath School"} (${ssData.my_enrollment ? "✓" : "—"})</button>
        <button class="seg-btn ${servingSubTab === "care_group" ? "active" : ""}" data-sub="care_group">${P_SVG.home} ${zh ? "我的关怀小组" : "My Care Group"} (${cgData.my_membership ? "✓" : "—"})</button>
      </div>
      <div id="pers-serving-inner"></div>
    `;
    body.querySelectorAll("#pers-serving-seg .seg-btn").forEach((b) => {
      b.addEventListener("click", () => {
        servingSubTab = b.dataset.sub;
        renderPersonalPlace(root);
      });
    });
    const inner = body.querySelector("#pers-serving-inner");
    if (servingSubTab === "duties") renderMyServingSection(inner, servingData, reload);
    if (servingSubTab === "sabbath_school") renderMySabbathSchoolTab(inner, ssData, reload);
    if (servingSubTab === "care_group") renderMyCareGroupTab(inner, cgData, reload);
  } else if (tab === "qa") {
    renderPersonalQaTab(body, qaData, reload);
  } else if (tab === "profile") {
    body.innerHTML = `
      <div class="segmented-bar" id="pers-prof-seg">
        <button class="seg-btn ${profileSubTab === "contact" ? "active" : ""}" data-sub="contact">${P_SVG.user} ${zh ? "我的通讯录与家庭档案" : "My Household & Contact"}</button>
        <button class="seg-btn ${profileSubTab === "gifts" ? "active" : ""}" data-sub="gifts">${P_SVG.spark} ${zh ? "属灵恩赐与事奉呼召" : "Spiritual Gifts & Serving"}</button>
      </div>
      <div id="pers-prof-inner"></div>
    `;
    body.querySelectorAll("#pers-prof-seg .seg-btn").forEach((b) => {
      b.addEventListener("click", () => {
        profileSubTab = b.dataset.sub;
        renderPersonalPlace(root);
      });
    });
    const inner = body.querySelector("#pers-prof-inner");
    if (profileSubTab === "contact") renderMyProfileSection(inner, profileData, reload);
    if (profileSubTab === "gifts") renderSpiritualGiftsSection(inner, giftsData, reload);
  }
}

function renderPrayerJournalTab(container, prayers, reload) {
  const filtered = prayerJournalFilter === "all"
    ? prayers
    : prayerJournalFilter === "published"
      ? prayers.filter((p) => p.is_published)
      : prayers.filter((p) => p.status === prayerJournalFilter);

  container.innerHTML = `
    <div class="toolbar" style="margin-bottom:1.1rem;">
      <div class="pill-bar">
        <button class="pill-btn ${prayerJournalFilter === "all" ? "active" : ""}" data-jf="all">All (${prayers.length})</button>
        <button class="pill-btn ${prayerJournalFilter === "praying" ? "active" : ""}" data-jf="praying">Praying (${prayers.filter((p) => p.status === "praying").length})</button>
        <button class="pill-btn ${prayerJournalFilter === "answered" ? "active" : ""}" data-jf="answered">Answered (${prayers.filter((p) => p.status === "answered").length})</button>
        <button class="pill-btn ${prayerJournalFilter === "published" ? "active" : ""}" data-jf="published">Published to Public (${prayers.filter((p) => p.is_published).length})</button>
      </div>
      <button class="btn btn-personal btn-sm" id="pj-new-btn">+ Write in Prayer Journal</button>
    </div>

    ${filtered.length === 0 ? `<div class="empty-state">No prayer entries in this view yet. Start by writing a prayer above.</div>` : `
      <div class="grid-2">
        ${filtered.map((p) => `
          <article class="card prayer-card ${p.status === "answered" ? "answered" : ""}">
            <div>
              <div class="announcement-meta">
                <span class="badge ${p.status === "answered" ? "badge-green" : "badge-amber"}">
                  ${p.status === "answered" ? "✨ Answered" : "🙏 Praying"}
                </span>
                <span class="badge">${esc(p.category)}</span>
                ${p.is_published ? `<span class="badge badge-blue">🌐 Published to Public${p.publish_anonymous ? " (Anonymous)" : ""}</span>` : `<span class="badge">🔒 Private</span>`}
                <span>${formatDate(p.created_at)}</span>
              </div>
              <h3 class="serif" style="font-size:1.16rem;margin-bottom:0.4rem;">${esc(p.title)}</h3>
              <p style="color:var(--text-secondary);font-size:0.92rem;white-space:pre-line;">${esc(p.body)}</p>
              ${p.answer_note ? `
                <div class="answer-box">
                  <strong>Answer of Prayer ${p.answered_at ? `• ${formatDate(p.answered_at)}` : ""}</strong>
                  ${esc(p.answer_note)}
                </div>
              ` : ""}
            </div>

            <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0.5rem;padding-top:0.75rem;border-top:1px solid var(--border);">
              <div style="display:flex;flex-wrap:wrap;gap:0.4rem;">
                <button class="btn btn-sm record-ans-btn" data-id="${p.id}">
                  ${p.status === "answered" ? "✎ Edit Answer" : "✨ Record Answer"}
                </button>
                <button class="btn btn-sm publish-toggle-btn" data-id="${p.id}">
                  ${p.is_published ? "Unpublish from Public" : "🌐 Publish to Public Place"}
                </button>
              </div>
              <div style="display:flex;gap:0.35rem;">
                ${p.is_published ? `<button class="btn btn-ghost btn-sm view-on-public">View Wall &rarr;</button>` : ""}
                <button class="btn btn-sm btn-danger del-pj-btn" data-id="${p.id}">&times;</button>
              </div>
            </div>
          </article>
        `).join("")}
      </div>
    `}
  `;

  container.querySelectorAll(".pill-btn").forEach((b) => {
    b.addEventListener("click", () => {
      prayerJournalFilter = b.dataset.jf;
      renderPrayerJournalTab(container, prayers, reload);
    });
  });

  container.querySelector("#pj-new-btn").addEventListener("click", () => showPersonalPrayerModal(null, reload));

  container.querySelectorAll(".view-on-public").forEach((b) => {
    b.addEventListener("click", () => {
      state.subTabs.public = "prayers";
      if (state.onNavigate) state.onNavigate("public");
    });
  });

  container.querySelectorAll(".record-ans-btn").forEach((b) => {
    b.addEventListener("click", () => {
      const prayer = prayers.find((x) => x.id === Number(b.dataset.id));
      openModal(
        "Record Answer of Prayer",
        `
          <form id="ans-form">
            <p style="color:var(--text-secondary);">Celebrate how God answered <strong>${esc(prayer.title)}</strong>:</p>
            <div class="form-group">
              <label>Answer / Testimony Note</label>
              <textarea class="form-control" name="answer_note" rows="4" required placeholder="Write how God answered, moved, or brought peace...">${esc(prayer.answer_note || "")}</textarea>
            </div>
            ${prayer.is_published ? `<p style="font-size:0.82rem;color:var(--accent-public);">✨ Because this prayer is published, your praise update will also sync automatically to the Public Prayer Wall.</p>` : ""}
            <div class="modal-footer">
              ${prayer.status === "answered" ? `<button type="button" class="btn" id="reopen-prayer">Move Back to Praying</button>` : ""}
              <button type="button" class="btn" id="cancel-m">Cancel</button>
              <button type="submit" class="btn btn-primary">Save Answer</button>
            </div>
          </form>
        `,
        (box) => {
          box.querySelector("#cancel-m").addEventListener("click", closeModal);
          box.querySelector("#reopen-prayer")?.addEventListener("click", async () => {
            await api(`/api/personal/prayers/${prayer.id}`, {
              method: "PUT",
              body: JSON.stringify({ status: "praying", answer_note: "" }),
            });
            toast("Moved back to active praying list");
            closeModal();
            reload();
          });
          box.querySelector("#ans-form").addEventListener("submit", async (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            await api(`/api/personal/prayers/${prayer.id}`, {
              method: "PUT",
              body: JSON.stringify({ status: "answered", answer_note: fd.get("answer_note") }),
            });
            toast("Answer of prayer recorded! Praise God ✨");
            closeModal();
            reload();
          });
        }
      );
    });
  });

  container.querySelectorAll(".publish-toggle-btn").forEach((b) => {
    b.addEventListener("click", async () => {
      const prayer = prayers.find((x) => x.id === Number(b.dataset.id));
      if (prayer.is_published) {
        if (!confirm("Remove this prayer from the Public Prayer Wall? It will remain private in your personal journal.")) return;
        await api(`/api/personal/prayers/${prayer.id}/publish`, {
          method: "POST",
          body: JSON.stringify({ publish: false }),
        });
        toast("Prayer unpublished (kept privately in your journal)");
        reload();
        return;
      }

      openModal(
        "Publish Prayer to Public Place",
        `
          <form id="pub-opt-form">
            <p style="color:var(--text-secondary);">Share <strong>${esc(prayer.title)}</strong> with our church family on the Public Prayer Wall so everyone can pray along with you.</p>
            <label class="checkbox-row" style="margin:1rem 0;">
              <input type="checkbox" name="anonymous" />
              Share anonymously (hide my name on the Public Wall)
            </label>
            <div class="modal-footer">
              <button type="button" class="btn" id="cancel-m">Cancel</button>
              <button type="submit" class="btn btn-primary">🌐 Publish to Public Prayer Wall</button>
            </div>
          </form>
        `,
        (box) => {
          box.querySelector("#cancel-m").addEventListener("click", closeModal);
          box.querySelector("#pub-opt-form").addEventListener("submit", async (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            await api(`/api/personal/prayers/${prayer.id}/publish`, {
              method: "POST",
              body: JSON.stringify({ publish: true, anonymous: fd.get("anonymous") === "on" }),
            });
            toast("Published to Public Place Prayer Wall!");
            closeModal();
            reload();
          });
        }
      );
    });
  });

  container.querySelectorAll(".del-pj-btn").forEach((b) => {
    b.addEventListener("click", async () => {
      if (!confirm("Delete this prayer entry?")) return;
      await api(`/api/personal/prayers/${b.dataset.id}`, { method: "DELETE" });
      toast("Prayer deleted");
      reload();
    });
  });
}

function showPersonalPrayerModal(existing, onDone) {
  openModal(
    "New Personal Prayer Entry",
    `
      <form id="pj-form">
        <div class="form-group">
          <label>Prayer Title</label>
          <input class="form-control" name="title" required placeholder="e.g., Guidance for Next Season" />
        </div>
        <div class="form-group">
          <label>Category</label>
          <select class="form-control" name="category">
            <option>Personal</option>
            <option>Family</option>
            <option>Health</option>
            <option>Intercession</option>
            <option>Ministry</option>
            <option>Gratitude</option>
          </select>
        </div>
        <div class="form-group">
          <label>Your Prayer</label>
          <textarea class="form-control" name="body" rows="4" required placeholder="Pour out your heart, request, or thanksgiving..."></textarea>
        </div>
        <div style="background:var(--surface-subtle);border:1px solid var(--border);border-radius:10px;padding:0.8rem 0.95rem;">
          <label class="checkbox-row">
            <input type="checkbox" name="is_published" id="pj-pub-chk" />
            <strong>Also publish to Public Place Prayer Wall</strong>
          </label>
          <label class="checkbox-row hidden" id="pj-anon-wrap" style="margin-left:1.5rem;">
            <input type="checkbox" name="publish_anonymous" />
            Post anonymously on the Public Wall
          </label>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">Cancel</button>
          <button type="submit" class="btn btn-personal">Save to Prayer Journal</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      const pubChk = box.querySelector("#pj-pub-chk");
      const anonWrap = box.querySelector("#pj-anon-wrap");
      pubChk.addEventListener("change", () => {
        anonWrap.classList.toggle("hidden", !pubChk.checked);
      });
      box.querySelector("#pj-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        try {
          await api("/api/personal/prayers", {
            method: "POST",
            body: JSON.stringify({
              title: fd.get("title"),
              category: fd.get("category"),
              body: fd.get("body"),
              is_published: fd.get("is_published") === "on",
              publish_anonymous: fd.get("publish_anonymous") === "on",
            }),
          });
          toast(fd.get("is_published") === "on" ? "Saved & published to Public Place!" : "Saved privately to Prayer Journal");
          closeModal();
          onDone();
        } catch (err) {
          toast(err.message, "error");
        }
      });
    }
  );
}

function renderDevotionsTab(container, devotions, reload) {
  if (!selectedDevotionId && devotions.length > 0) {
    const nextUnread = devotions.find((d) => !d.completed) || devotions[0];
    selectedDevotionId = nextUnread.id;
  }
  const active = devotions.find((d) => d.id === selectedDevotionId) || devotions[0];
  const doneCount = devotions.filter((d) => d.completed).length;
  const pct = devotions.length ? Math.round((doneCount / devotions.length) * 100) : 0;
  const zh = getLang() === "zh";

  container.innerHTML = `
    <div class="sunset-banner" style="margin-bottom:1.15rem;">
      <div>
        <strong style="font-size:0.95rem;">📖 ${zh ? "安息日学每周学课（Sabbath School Quarterly）" : "Adult Sabbath School Quarterly"}</strong>
        <div style="font-size:0.83rem;color:var(--text-secondary);">${zh ? "配合每日灵修一起阅读全球复临教会本周安息日学学课。" : "Study this week's global Adventist Sabbath School Bible Study Guide alongside your daily devotion."}</div>
      </div>
      <a href="https://www.sabbath.school" target="_blank" rel="noopener" class="btn btn-primary btn-sm">
        ${zh ? "打开安息日学学课 ↗" : "Open Sabbath School ↗"}
      </a>
    </div>

    <div class="devotion-layout">
      <div class="card" style="padding:1.1rem;">
        <h3 class="serif" style="font-size:1.12rem;">Daily Devotion Plan</h3>
        <div style="font-size:0.8rem;color:var(--text-muted);margin-top:0.2rem;">${doneCount} of ${devotions.length} readings completed (${pct}%)</div>
        <div class="progress-bar-bg" style="margin-bottom:1rem;">
          <div class="progress-bar-fill" style="width:${pct}%;"></div>
        </div>
        ${devotions.map((d) => `
          <button class="devotion-day-btn ${active && d.id === active.id ? "active" : ""}" data-did="${d.id}">
            <div>
              <div style="font-size:0.73rem;font-weight:700;color:var(--accent-personal);">DAY ${d.day_number}</div>
              <strong style="font-size:0.88rem;">${esc(d.title)}</strong>
              <div style="font-size:0.76rem;color:var(--text-muted);">${esc(d.scripture_ref)}</div>
            </div>
            <span style="font-size:1rem;">${d.completed ? "✅" : "○"}</span>
          </button>
        `).join("")}
      </div>

      ${active ? `
        <article class="card" style="padding:1.75rem 2rem;">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:0.6rem;">
            <span class="badge badge-amber">Day ${active.day_number} Devotion</span>
            <button class="btn ${active.completed ? "btn-primary" : ""}" id="dev-toggle-done">
              ${active.completed ? "✅ Completed" : "Mark Reading Complete"}
            </button>
          </div>
          <h2 class="serif" style="font-size:1.7rem;margin-top:0.6rem;">${esc(active.title)}</h2>

          <blockquote class="scripture-quote">
            “${esc(active.scripture_text)}”
            <span class="scripture-ref">— ${esc(active.scripture_ref)}</span>
          </blockquote>

          <p style="font-size:1.02rem;line-height:1.75;color:var(--text);margin-bottom:1.25rem;">${esc(active.content)}</p>

          <div style="background:var(--surface-subtle);border:1px solid var(--border);border-radius:12px;padding:1.05rem 1.2rem;margin-bottom:1.1rem;">
            <div style="font-size:0.75rem;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:var(--accent-public);margin-bottom:0.3rem;">Reflection Question</div>
            <p style="margin:0 0 0.75rem;font-weight:500;">${esc(active.reflection_question)}</p>
            <div style="font-size:0.75rem;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:var(--accent-personal);margin-bottom:0.25rem;">Prayer Prompt</div>
            <p style="margin:0;font-style:italic;color:var(--text-secondary);">${esc(active.prayer_prompt)}</p>
          </div>

          <div class="form-group">
            <label>My Personal Reflection Notes</label>
            <textarea class="form-control" id="dev-reflection-note" rows="4" placeholder="Write what God spoke to your heart during today's reading...">${esc(active.reflection_note || "")}</textarea>
          </div>
          <div style="display:flex;justify-content:flex-end;">
            <button class="btn btn-personal" id="dev-save-note">Save Reflection & Progress</button>
          </div>
        </article>
      ` : ""}
    </div>
  `;

  container.querySelectorAll(".devotion-day-btn").forEach((b) => {
    b.addEventListener("click", () => {
      selectedDevotionId = Number(b.dataset.did);
      renderDevotionsTab(container, devotions, reload);
    });
  });

  const saveEntry = async (completedVal) => {
    const note = container.querySelector("#dev-reflection-note").value;
    await api(`/api/personal/devotions/${active.id}`, {
      method: "PUT",
      body: JSON.stringify({ completed: completedVal, reflection_note: note }),
    });
    toast(completedVal ? "Devotion completed & note saved!" : "Reflection saved");
    reload();
  };

  container.querySelector("#dev-toggle-done")?.addEventListener("click", () => saveEntry(!active.completed));
  container.querySelector("#dev-save-note")?.addEventListener("click", () => saveEntry(true));
}

function renderInventoryTab(container, inventory, reload) {
  const tracks = ["fast", "identity", "bible_study"];
  const itemsInTrack = inventory.filter((m) => m.track === selectedTrack);
  const isPastor = hasAnyRole("pastor", "elder");

  container.innerHTML = `
    <div class="track-cards" style="margin-bottom:1.3rem;">
      ${tracks.map((tr) => {
        const list = inventory.filter((m) => m.track === tr);
        const mastered = list.filter((m) => m.status === "mastered").length;
        const studying = list.filter((m) => m.status === "studying").length;
        const pct = list.length ? Math.round((mastered / list.length) * 100) : 0;
        const meta = TRACK_META[tr];
        return `
          <div class="card track-card ${selectedTrack === tr ? "active" : ""}" data-track="${tr}">
            <div style="display:flex;align-items:center;justify-content:space-between;">
              <span style="font-size:1.35rem;">${meta.icon}</span>
              <span class="badge ${pct === 100 ? "badge-green" : "badge-amber"}">${mastered}/${list.length} Mastered</span>
            </div>
            <h3 class="serif" style="font-size:1.18rem;margin-top:0.5rem;">${meta.name}</h3>
            <p style="font-size:0.83rem;color:var(--text-secondary);margin:0.25rem 0 0.5rem;">${meta.tagline}</p>
            <div style="font-size:0.77rem;color:var(--text-muted);">${studying} currently studying &bull; ${pct}% complete</div>
            <div class="progress-bar-bg">
              <div class="progress-bar-fill" style="width:${pct}%;"></div>
            </div>
          </div>
        `;
      }).join("")}
    </div>

    <div class="toolbar" style="margin-bottom:1rem;">
      <div>
        <h3 class="serif" style="font-size:1.32rem;">${TRACK_META[selectedTrack].icon} ${TRACK_META[selectedTrack].name}</h3>
        <span style="font-size:0.84rem;color:var(--text-muted);">Track your progress from Not Started &rarr; Studying &rarr; Mastered, and record personal study notes.</span>
      </div>
      <div style="display:flex;gap:0.5rem;">
        ${selectedTrack === "fast" ? `<button class="btn btn-sm" id="fast-quiz-btn">🎴 Practice FAST Verses</button>` : ""}
        ${isPastor ? `<button class="btn btn-personal btn-sm" id="inv-add-custom">+ Add Study Topic</button>` : ""}
      </div>
    </div>

    <div>
      ${itemsInTrack.map((m) => {
        const isOpen = expandedModuleIds.has(m.id);
        const verses = (m.key_verses || "").split("|").map((v) => v.trim()).filter(Boolean);
        return `
          <div class="card study-module-card">
            <div class="card-header" style="margin-bottom:0.45rem;">
              <div style="flex:1;cursor:pointer;" class="toggle-mod" data-id="${m.id}">
                <div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.25rem;">
                  <span style="font-size:0.76rem;font-weight:700;color:var(--text-muted);text-transform:uppercase;">${esc(m.subtitle)}</span>
                  <span class="badge ${m.status === "mastered" ? "badge-green" : m.status === "studying" ? "badge-amber" : ""}">
                    ${m.status === "mastered" ? "✓ Mastered" : m.status === "studying" ? "📖 Studying" : "Not Started"}
                  </span>
                  ${m.is_custom ? `<span class="badge badge-blue">Custom</span>` : ""}
                </div>
                <h4 class="serif" style="font-size:1.15rem;">${esc(m.title)}</h4>
              </div>
              <div style="display:flex;align-items:center;gap:0.4rem;flex-wrap:wrap;">
                <select class="form-control mod-status-sel" data-id="${m.id}" style="padding:0.35rem 0.55rem;font-size:0.82rem;">
                  <option value="not_started" ${m.status === "not_started" ? "selected" : ""}>Not Started</option>
                  <option value="studying" ${m.status === "studying" ? "selected" : ""}>Studying</option>
                  <option value="mastered" ${m.status === "mastered" ? "selected" : ""}>Mastered</option>
                </select>
                ${isPastor ? `<button class="btn btn-sm edit-mod" data-id="${m.id}">✎ Edit</button>` : ""}
                <button class="btn btn-sm toggle-mod" data-id="${m.id}">${isOpen ? "Hide Guide" : "Open Study"}</button>
                ${isPastor ? `<button class="btn btn-sm btn-danger del-mod" data-id="${m.id}" title="Delete module">&times;</button>` : ""}
              </div>
            </div>

            ${verses.length > 0 ? `
              <div class="verse-chips">
                ${verses.map((v) => `<span class="verse-chip">📜 ${esc(v)}</span>`).join("")}
              </div>
            ` : ""}

            <p style="color:var(--text-secondary);font-size:0.91rem;margin-top:0.4rem;">${esc(m.content)}</p>

            ${isOpen ? `
              ${m.study_guide ? `<div class="study-guide-box">${esc(m.study_guide)}</div>` : ""}
              <div class="form-group" style="margin-top:0.85rem;margin-bottom:0.5rem;">
                <label>Personal Study Notes & Insights</label>
                <textarea class="form-control mod-note-input" data-id="${m.id}" rows="3" placeholder="Record memory tips, Bible study stories, or questions to explore...">${esc(m.personal_notes || "")}</textarea>
              </div>
              <div style="display:flex;justify-content:flex-end;">
                <button class="btn btn-primary btn-sm save-mod-note" data-id="${m.id}">Save Study Note</button>
              </div>
            ` : m.personal_notes ? `
              <div style="font-size:0.83rem;color:var(--accent-personal);background:#FCF8F1;padding:0.45rem 0.7rem;border-radius:8px;margin-top:0.35rem;">
                <strong>My Note:</strong> ${esc(m.personal_notes)}
              </div>
            ` : ""}
          </div>
        `;
      }).join("")}
    </div>
  `;

  container.querySelectorAll(".track-card").forEach((c) => {
    c.addEventListener("click", () => {
      selectedTrack = c.dataset.track;
      renderInventoryTab(container, inventory, reload);
    });
  });

  container.querySelector("#inv-add-custom")?.addEventListener("click", () => showStudyItemModal(null, reload));

  container.querySelectorAll(".edit-mod").forEach((btn) => {
    btn.addEventListener("click", () => {
      const mod = inventory.find((x) => x.id === Number(btn.dataset.id));
      if (mod) showStudyItemModal(mod, reload);
    });
  });

  container.querySelector("#fast-quiz-btn")?.addEventListener("click", () => {
    const fastItems = inventory.filter((m) => m.track === "fast");
    showFastFlashcardModal(fastItems);
  });

  container.querySelectorAll(".toggle-mod").forEach((el) => {
    el.addEventListener("click", () => {
      const id = Number(el.dataset.id);
      if (expandedModuleIds.has(id)) expandedModuleIds.delete(id);
      else expandedModuleIds.add(id);
      renderInventoryTab(container, inventory, reload);
    });
  });

  container.querySelectorAll(".mod-status-sel").forEach((sel) => {
    sel.addEventListener("change", async () => {
      await api(`/api/personal/inventory/${sel.dataset.id}`, {
        method: "PUT",
        body: JSON.stringify({ status: sel.value }),
      });
      toast("Study mastery status updated");
      reload();
    });
  });

  container.querySelectorAll(".save-mod-note").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.id;
      const note = container.querySelector(`.mod-note-input[data-id="${id}"]`).value;
      await api(`/api/personal/inventory/${id}`, {
        method: "PUT",
        body: JSON.stringify({ personal_notes: note }),
      });
      toast("Personal study note saved!");
      reload();
    });
  });

  container.querySelectorAll(".del-mod").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("Delete this study module from your Biblical Knowledge Inventory?")) return;
      await api(`/api/personal/inventory/${btn.dataset.id}`, { method: "DELETE" });
      toast("Study module removed");
      reload();
    });
  });
}

function renderDiscipleshipTab(container, studies, reload) {
  const zh = getLang() === "zh";
  container.innerHTML = `
    <div class="toolbar" style="margin-bottom:1.1rem;">
      <div>
        <h3 class="serif" style="font-size:1.28rem;">🤝 ${zh ? "我的带人查经记录（门徒训练）" : "My Bible Study Friends (Discipleship Log)"}</h3>
        <span style="font-size:0.84rem;color:var(--text-muted);">${zh ? "私人记录您正在带领查经的朋友、查经进度、对方提问与代祷负担。" : "Privately track friends you are studying the Bible with — lesson progress, questions, and prayer focus."}</span>
      </div>
      <button class="btn btn-personal btn-sm" id="disc-add-btn">+ ${zh ? "记录新的查经朋友" : "Add Bible Study Friend"}</button>
    </div>

    ${studies.length === 0 ? `<div class="empty-state">${zh ? "还没有带人查经记录。您可以先在“圣经知识清单 → How to Give Bible Study”里预备，然后记录第一位查经朋友！" : "No Bible study friends logged yet. Add a friend you are studying Scripture with above!"}</div>` : `
      <div class="grid-2">
        ${studies.map((s) => `
          <article class="card" style="display:flex;flex-direction:column;gap:0.6rem;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;">
              <div>
                <h4 class="serif" style="font-size:1.15rem;">${esc(s.friend_name)}</h4>
                <div style="font-size:0.8rem;color:var(--text-muted);">📖 ${esc(s.current_lesson)} ${s.meeting_schedule ? `&bull; 🕒 ${esc(s.meeting_schedule)}` : ""}</div>
              </div>
              <span class="badge ${s.status === "Baptism Prep" ? "badge-plum" : s.status === "Completed" ? "badge-green" : s.status === "Active" ? "badge-amber" : ""}">
                ${esc(s.status)}
              </span>
            </div>
            ${s.questions_notes ? `<p style="font-size:0.88rem;color:var(--text-secondary);margin:0;white-space:pre-line;"><strong>${zh ? "查经笔记 / 提问：" : "Notes & Questions:"}</strong> ${esc(s.questions_notes)}</p>` : ""}
            ${s.prayer_focus ? `<div style="font-size:0.84rem;background:#FBF7EE;border:1px solid #EAE0CD;padding:0.55rem 0.75rem;border-radius:8px;"><strong>🙏 ${zh ? "代祷事项：" : "Prayer Focus:"}</strong> ${esc(s.prayer_focus)}</div>` : ""}
            <div style="display:flex;justify-content:flex-end;gap:0.4rem;margin-top:auto;padding-top:0.55rem;border-top:1px solid var(--border);">
              <button class="btn btn-sm edit-disc" data-id="${s.id}">Edit</button>
              <button class="btn btn-sm btn-danger del-disc" data-id="${s.id}">&times;</button>
            </div>
          </article>
        `).join("")}
      </div>
    `}
  `;

  container.querySelector("#disc-add-btn").addEventListener("click", () => showDiscipleshipModal(null, reload));
  container.querySelectorAll(".edit-disc").forEach((b) => {
    b.addEventListener("click", () => {
      const s = studies.find((x) => x.id === Number(b.dataset.id));
      showDiscipleshipModal(s, reload);
    });
  });
  container.querySelectorAll(".del-disc").forEach((b) => {
    b.addEventListener("click", async () => {
      if (!confirm("Delete this Bible study friend record?")) return;
      await api(`/api/personal/discipleship/${b.dataset.id}`, { method: "DELETE" });
      toast("Discipleship record removed");
      reload();
    });
  });
}

function showDiscipleshipModal(existing, onDone) {
  openModal(
    existing ? `Edit Study — ${existing.friend_name}` : "Log a Bible Study Friend",
    `
      <form id="disc-form">
        <div class="form-row">
          <div class="form-group">
            <label>Friend's Name</label>
            <input class="form-control" name="friend_name" required value="${esc(existing?.friend_name || "")}" placeholder="e.g., Alex Chen" />
          </div>
          <div class="form-group">
            <label>Status</label>
            <select class="form-control" name="status">
              ${["Active", "Baptism Prep", "Completed", "Paused"].map((st) => `
                <option value="${st}" ${existing?.status === st ? "selected" : ""}>${st}</option>
              `).join("")}
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Current Lesson</label>
            <input class="form-control" name="current_lesson" value="${esc(existing?.current_lesson || "Lesson 1: Can We Trust the Bible?")}" />
          </div>
          <div class="form-group">
            <label>Meeting Schedule</label>
            <input class="form-control" name="meeting_schedule" value="${esc(existing?.meeting_schedule || "")}" placeholder="e.g., Thursdays 7:00 PM" />
          </div>
        </div>
        <div class="form-group">
          <label>Discussion Notes & Questions</label>
          <textarea class="form-control" name="questions_notes" rows="3" placeholder="Questions they asked, scriptures that resonated...">${esc(existing?.questions_notes || "")}</textarea>
        </div>
        <div class="form-group">
          <label>Prayer Focus for This Friend</label>
          <input class="form-control" name="prayer_focus" value="${esc(existing?.prayer_focus || "")}" placeholder="Specific prayer needs..." />
        </div>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">Cancel</button>
          <button type="submit" class="btn btn-personal">${existing ? "Save Changes" : "Save Study Log"}</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelector("#disc-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = Object.fromEntries(new FormData(e.target).entries());
        try {
          if (existing) {
            await api(`/api/personal/discipleship/${existing.id}`, { method: "PUT", body: JSON.stringify(payload) });
            toast("Bible study log updated");
          } else {
            await api("/api/personal/discipleship", { method: "POST", body: JSON.stringify(payload) });
            toast("Bible study friend logged!");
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

function showFastFlashcardModal(fastItems) {
  let idx = 0;
  let revealed = false;

  const renderCard = (box) => {
    const item = fastItems[idx];
    const body = box.querySelector(".modal-body");
    body.innerHTML = `
      <div style="text-align:center;padding:0.5rem 0;">
        <div class="badge badge-amber" style="margin-bottom:0.75rem;">Card ${idx + 1} of ${fastItems.length} &bull; ${esc(item.title)}</div>
        <div style="background:#FBF7EE;border:1px solid var(--border-strong);border-radius:14px;padding:1.6rem 1.35rem;min-height:170px;display:flex;flex-direction:column;justify-content:center;">
          <div style="font-size:0.82rem;text-transform:uppercase;letter-spacing:0.06em;color:var(--accent-personal);font-weight:700;margin-bottom:0.5rem;">Key Memory Verses</div>
          <h3 class="serif" style="font-size:1.3rem;margin-bottom:0.85rem;">${esc(item.key_verses)}</h3>
          ${revealed
            ? `<div style="text-align:left;white-space:pre-line;font-size:0.9rem;color:var(--text-secondary);border-top:1px solid var(--border);padding-top:0.85rem;">${esc(item.study_guide)}</div>`
            : `<p style="color:var(--text-muted);font-size:0.88rem;margin:0;">Try reciting the verse(s) aloud from memory, then reveal the text and application.</p>`
          }
        </div>
        <div style="display:flex;justify-content:center;gap:0.6rem;margin-top:1.1rem;flex-wrap:wrap;">
          <button class="btn" id="fc-prev" ${idx === 0 ? "disabled" : ""}>&larr; Previous</button>
          <button class="btn btn-personal" id="fc-flip">${revealed ? "Hide Text" : "Reveal Verses & Guide"}</button>
          <button class="btn" id="fc-next" ${idx === fastItems.length - 1 ? "disabled" : ""}>Next &rarr;</button>
        </div>
      </div>
    `;
    body.querySelector("#fc-flip").addEventListener("click", () => {
      revealed = !revealed;
      renderCard(box);
    });
    body.querySelector("#fc-prev").addEventListener("click", () => {
      if (idx > 0) { idx--; revealed = false; renderCard(box); }
    });
    body.querySelector("#fc-next").addEventListener("click", () => {
      if (idx < fastItems.length - 1) { idx++; revealed = false; renderCard(box); }
    });
  };

  openModal("FAST Scripture Memory Practice", "", (box) => renderCard(box));
}

function showStudyItemModal(existing, onDone) {
  const activeTrack = existing ? existing.track : selectedTrack;
  openModal(
    existing ? "Edit Biblical Knowledge Module" : "Add Biblical Knowledge Topic",
    `
      <form id="custom-inv-form">
        <div class="form-row">
          <div class="form-group">
            <label>Inventory Track</label>
            <select class="form-control" name="track">
              <option value="fast" ${activeTrack === "fast" ? "selected" : ""}>FAST Study</option>
              <option value="identity" ${activeTrack === "identity" ? "selected" : ""}>Adventist Identity</option>
              <option value="bible_study" ${activeTrack === "bible_study" ? "selected" : ""}>How to Give Bible Study</option>
            </select>
          </div>
          <div class="form-group">
            <label>Mastery Status</label>
            <select class="form-control" name="status">
              <option value="not_started" ${(existing?.status || "studying") === "not_started" ? "selected" : ""}>Not Started</option>
              <option value="studying" ${(existing?.status || "studying") === "studying" ? "selected" : ""}>Studying</option>
              <option value="mastered" ${existing?.status === "mastered" ? "selected" : ""}>Mastered</option>
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Topic / Lesson Title</label>
            <input class="form-control" name="title" required value="${esc(existing?.title || "")}" placeholder="e.g., Daniel 2 & Prophetic History" />
          </div>
          <div class="form-group">
            <label>Subtitle / Module Label</label>
            <input class="form-control" name="subtitle" value="${esc(existing?.subtitle || "")}" placeholder="e.g., FAST Foundations • Module 1" />
          </div>
        </div>
        <div class="form-group">
          <label>Key Scripture Verses (separate with | )</label>
          <input class="form-control" name="key_verses" value="${esc(existing?.key_verses || "")}" placeholder="Daniel 2:44 | Isaiah 46:9-10" />
        </div>
        <div class="form-group">
          <label>Summary / Core Truth</label>
          <textarea class="form-control" name="content" rows="3" placeholder="Brief summary of this study topic...">${esc(existing?.content || "")}</textarea>
        </div>
        <div class="form-group">
          <label>Study Guide / Outline / Memory Practice</label>
          <textarea class="form-control" name="study_guide" rows="5" placeholder="Key points, questions, outlines, or memory verses...">${esc(existing?.study_guide || "")}</textarea>
        </div>
        <div class="form-group">
          <label>Personal Study Notes</label>
          <textarea class="form-control" name="personal_notes" rows="2" placeholder="Your personal notes or reflections...">${esc(existing?.personal_notes || "")}</textarea>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">Cancel</button>
          <button type="submit" class="btn btn-personal">${existing ? "Save Changes" : "Add to Inventory"}</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelector("#custom-inv-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = Object.fromEntries(new FormData(e.target).entries());
        try {
          if (existing) {
            await api(`/api/personal/inventory/${existing.id}`, { method: "PUT", body: JSON.stringify(payload) });
            toast("Biblical knowledge module updated!");
          } else {
            await api("/api/personal/inventory", { method: "POST", body: JSON.stringify(payload) });
            toast("Added to your Biblical Knowledge Inventory!");
          }
          selectedTrack = payload.track;
          closeModal();
          onDone();
        } catch (err) {
          toast(err.message, "error");
        }
      });
    }
  );
}


function renderMySabbathSchoolTab(container, ssData, reload) {
  const zh = getLang() === "zh";
  const quarter = ssData.quarter || selectedSSQuarter;
  const quarters = ssData.quarters || ["2026 Q4", "2027 Q1", "2027 Q2", "2027 Q3", "2027 Q4"];
  const classes = ssData.classes || [];
  const myEnr = ssData.my_enrollment || null;
  const myClass = myEnr ? classes.find((c) => c.id === myEnr.class_id) : null;
  const allMine = ssData.all_my_enrollments || [];

  container.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:1.15rem;">
      <!-- Quarter Picker & Active Class Summary -->
      <div class="card" style="background:linear-gradient(125deg,#FFFFFF 0%,#FDF8F1 100%);">
        <div class="toolbar" style="margin-bottom:0.9rem;">
          <div>
            <div class="section-kicker">${zh ? "按季度选择您的安息日学班级" : "Quarterly Sabbath School Class Selection"}</div>
            <h3 class="serif" style="font-size:1.25rem;">📖 ${zh ? "我的安息日学班级" : "Choose Your Sabbath School Class"} (${esc(quarter)})</h3>
            <span style="font-size:0.83rem;color:var(--text-muted);">
              ${zh ? "您的选择将实时同步给安息日学协调人与执委会，方便为您准备季度学课与教室座位。" : "Your choice syncs live with your congregation's Sabbath School Coordinator so teachers & study guides are ready for you."}
            </span>
          </div>
          <a href="https://sabbath-school.adventech.io/en" target="_blank" rel="noopener" class="btn btn-sm">
            🌐 ${zh ? "在线阅读安息日学课" : "Open SS Lesson Online"}
          </a>
        </div>

        <div class="pill-bar" style="margin-bottom:1rem;">
          ${quarters
            .map(
              (q) => `<button class="pill-btn pss-q-btn ${quarter === q ? "active" : ""}" data-q="${esc(q)}">${esc(q)}${allMine.some((x) => x.quarter === q) ? " ✓" : ""}</button>`
            )
            .join("")}
        </div>

        ${
          myClass
            ? `
              <div style="display:flex;justify-content:space-between;align-items:center;gap:0.85rem;flex-wrap:wrap;padding:0.9rem 1.05rem;border:1px solid #B7D9C8;border-left:4px solid var(--success);border-radius:10px;background:#F3FAF6;">
                <div>
                  <div style="font-size:0.74rem;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:var(--success);">
                    ✓ ${zh ? `您已加入 ${quarter} 季度班级` : `Enrolled for ${quarter}`}
                  </div>
                  <div style="font-size:1.08rem;font-weight:700;font-family:var(--font-serif);margin-top:2px;">
                    ${esc(myClass.class_name)}
                  </div>
                  <div style="font-size:0.82rem;color:var(--text-secondary);margin-top:3px;">
                    📍 ${esc(myClass.room || "TBC")} &bull; 🎓 ${zh ? "本周主讲" : "Next Sabbath"}: <strong>${esc(myClass.next_sabbath_teacher || myClass.lead_teacher || "TBC")}</strong>
                    ${myClass.quarterly_guide ? ` &bull; 📖 ${esc(myClass.quarterly_guide)}` : ""}
                  </div>
                  ${myEnr.note ? `<div style="font-size:0.79rem;color:var(--text-muted);margin-top:3px;">💬 ${zh ? "我的备注" : "Your note"}: ${esc(myEnr.note)}</div>` : ""}
                </div>
                <div style="display:flex;gap:0.4rem;flex-wrap:wrap;">
                  <button class="btn btn-sm" id="pss-edit-note">✏️ ${zh ? "更新备注" : "Edit Note"}</button>
                  <button class="btn btn-sm btn-danger" id="pss-leave-btn">${zh ? "退出本季班级" : "Leave Class"}</button>
                </div>
              </div>
            `
            : `
              <div style="padding:0.85rem 1rem;border:1px dashed var(--border-strong);border-radius:10px;background:var(--surface-subtle);font-size:0.86rem;color:var(--text-secondary);">
                👋 ${zh ? `您尚未选择 ${quarter} 季度的安息日学班级，请在下方挑选一个适合您的班级加入！` : `You haven't picked a Sabbath School class for ${quarter} yet — choose a class below to join in one click!`}
              </div>
            `
        }
      </div>

      <!-- Available Congregation Sabbath School Classes -->
      ${
        classes.length === 0
          ? `<div class="empty-state">${zh ? "本堂会尚未设置安息日学班级。" : "No Sabbath School classes have been set up yet."}</div>`
          : `<div class="grid-2" style="align-items:start;">
              ${classes
                .map(
                  (c) => `
                  <article class="card" style="display:flex;flex-direction:column;gap:0.55rem;${c.is_enrolled ? "border-color:var(--success);box-shadow:0 0 0 1px rgba(46,125,86,0.2);" : ""}">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:0.4rem;flex-wrap:wrap;">
                      <div style="display:flex;gap:0.35rem;flex-wrap:wrap;">
                        <span class="badge badge-blue">${esc(c.division)}</span>
                        <span class="badge">👥 ${c.enrolled_count || 0} ${zh ? "人已报名" : "enrolled"}</span>
                      </div>
                      ${c.is_enrolled ? `<span class="badge badge-green">✓ ${zh ? "我的当前班级" : "My Class"}</span>` : ""}
                    </div>
                    <h4 class="serif" style="font-size:1.12rem;margin:0.1rem 0;">${esc(c.class_name)}</h4>
                    <div style="font-size:0.82rem;color:var(--text-secondary);display:flex;flex-direction:column;gap:0.25rem;">
                      <div>📍 <strong>${zh ? "教室" : "Room"}:</strong> ${esc(c.room || "TBC")}</div>
                      <div>👤 <strong>${zh ? "主讲教师" : "Lead Teacher"}:</strong> ${esc(c.lead_teacher || "TBC")}${c.backup_teacher ? ` <span style="color:var(--text-muted);">(${zh ? "替补" : "Backup"}: ${esc(c.backup_teacher)})</span>` : ""}</div>
                      <div>🎓 <strong>${zh ? "下个安息日主讲" : "Next Sabbath"}:</strong> ${esc(c.next_sabbath_teacher || c.lead_teacher || "TBC")}</div>
                      ${c.quarterly_guide ? `<div>📖 <strong>${zh ? "学课" : "Guide"}:</strong> ${esc(c.quarterly_guide)}</div>` : ""}
                    </div>
                    ${c.notes ? `<p style="font-size:0.81rem;color:var(--text-muted);margin:0;">${esc(c.notes)}</p>` : ""}
                    <div style="margin-top:auto;padding-top:0.55rem;border-top:1px solid var(--border);display:flex;justify-content:flex-end;">
                      ${
                        c.is_enrolled
                          ? `<button class="btn btn-sm pss-join-btn" data-id="${c.id}" data-name="${esc(c.class_name)}">✏️ ${zh ? "更新本班备注" : "Update Note"}</button>`
                          : `<button class="btn btn-personal btn-sm pss-join-btn" data-id="${c.id}" data-name="${esc(c.class_name)}">✓ ${myClass ? (zh ? "转入此班" : "Switch to This Class") : (zh ? "加入此安息日学班" : "Join This Class")}</button>`
                      }
                    </div>
                  </article>
                `
                )
                .join("")}
            </div>`
      }

      ${
        allMine.length > 0
          ? `
            <div class="card">
              <div class="section-kicker">${zh ? "我的各季度选班记录" : "My Quarterly Selections"}</div>
              <div style="display:flex;flex-wrap:wrap;gap:0.5rem;margin-top:0.45rem;">
                ${allMine
                  .map(
                    (e) => `
                    <span class="milestone-chip baptism">
                      <strong>${esc(e.quarter)}</strong> &bull; ${esc(e.class_name)} (${esc(e.room || "TBC")})
                    </span>
                  `
                  )
                  .join("")}
              </div>
            </div>
          `
          : ""
      }
    </div>
  `;

  container.querySelectorAll(".pss-q-btn").forEach((b) => {
    b.addEventListener("click", () => {
      selectedSSQuarter = b.dataset.q;
      reload();
    });
  });

  const openEnrollModal = (classId, className, existingNote = "") => {
    openModal(
      `${zh ? "报名安息日学班级" : "Join Sabbath School Class"} — ${quarter}`,
      `
        <form id="pss-enroll-form">
          <div style="background:var(--surface-subtle);padding:0.75rem 0.9rem;border-radius:10px;margin-bottom:0.85rem;font-size:0.88rem;">
            <strong>📖 ${esc(className)}</strong><br/>
            <span style="color:var(--text-muted);">${zh ? "季度" : "Quarter"}: ${esc(quarter)} &bull; ${esc(state.user?.name || "")}</span>
          </div>
          <div class="form-group">
            <label>${zh ? "给安息日学协调人的备注（可选，如大字版学课、语言偏好）" : "Note for Sabbath School Coordinator (optional — e.g., large-print guide, language)"}</label>
            <input class="form-control" name="note" value="${esc(existingNote)}" placeholder="e.g., Need Mandarin quarterly or large-print copy..." />
          </div>
          <div class="modal-footer">
            <button type="button" class="btn" id="cancel-m">${zh ? "取消" : "Cancel"}</button>
            <button type="submit" class="btn btn-personal">✓ ${zh ? "确认加入本季班级" : "Confirm Enrollment"}</button>
          </div>
        </form>
      `,
      (box) => {
        box.querySelector("#cancel-m").addEventListener("click", closeModal);
        box.querySelector("#pss-enroll-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const note = new FormData(e.target).get("note") || "";
          try {
            await api("/api/personal/sabbath-school/enroll", {
              method: "POST",
              body: JSON.stringify({ class_id: Number(classId), quarter, note }),
            });
            toast(zh ? `已加入 ${quarter}「${className}」！` : `Enrolled in ${className} for ${quarter}!`);
            closeModal();
            reload();
          } catch (err) {
            toast(err.message, "error");
          }
        });
      }
    );
  };

  container.querySelectorAll(".pss-join-btn").forEach((b) => {
    b.addEventListener("click", () => {
      const cid = Number(b.dataset.id);
      const isSame = myEnr && myEnr.class_id === cid;
      openEnrollModal(cid, b.dataset.name, isSame ? myEnr.note || "" : "");
    });
  });

  container.querySelector("#pss-edit-note")?.addEventListener("click", () => {
    if (myClass) openEnrollModal(myClass.id, myClass.class_name, myEnr?.note || "");
  });

  container.querySelector("#pss-leave-btn")?.addEventListener("click", async () => {
    if (!confirm(zh ? `确定退出 ${quarter} 季度的安息日学班级？` : `Leave your Sabbath School class for ${quarter}?`)) return;
    await api(`/api/personal/sabbath-school/enroll?quarter=${encodeURIComponent(quarter)}`, { method: "DELETE" });
    toast(zh ? "已退出本季班级" : `Cleared your ${quarter} class selection`);
    reload();
  });
}


function renderMyCareGroupTab(container, cgData, reload) {
  const zh = getLang() === "zh";
  const groups = cgData.groups || [];
  const myMem = cgData.my_membership || null;
  const myGroup = myMem ? groups.find((g) => g.id === myMem.group_id) : null;

  container.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:1.15rem;">
      <!-- Current Care Group Banner -->
      <div class="card" style="background:linear-gradient(125deg,#FFFFFF 0%,#F5FAF7 100%);">
        <div class="section-kicker">${zh ? "小家团契与彼此关怀" : "Small-Group Fellowship & Mutual Care"}</div>
        <h3 class="serif" style="font-size:1.25rem;margin-bottom:0.25rem;">🏡 ${zh ? "我的关怀小组" : "Choose Your Care Group"}</h3>
        <p style="font-size:0.83rem;color:var(--text-muted);margin-bottom:0.9rem;">
          ${zh ? "选择您正在参加或想加入的关怀小组，您的选择会实时同步到同工空间，方便组长联系与代祷关怀。" : "Pick the Care Group you attend—your selection syncs live with your congregation's Care Group Leaders in Leadership Place."}
        </p>

        ${
          myGroup
            ? `
              <div style="display:flex;justify-content:space-between;align-items:center;gap:0.85rem;flex-wrap:wrap;padding:0.95rem 1.05rem;border:1px solid #B7D9C8;border-left:4px solid var(--success);border-radius:10px;background:#F3FAF6;">
                <div>
                  <div style="font-size:0.74rem;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:var(--success);">
                    ✓ ${zh ? "您当前所属关怀小组" : "Your Active Care Group"}
                  </div>
                  <div style="font-size:1.1rem;font-weight:700;font-family:var(--font-serif);margin-top:2px;">
                    ${esc(myGroup.name)}
                  </div>
                  <div style="font-size:0.82rem;color:var(--text-secondary);margin-top:3px;">
                    👤 ${zh ? "组长" : "Leader"}: <strong>${esc(myGroup.leader_name || "TBC")}</strong>${myGroup.co_leader ? ` &amp; ${esc(myGroup.co_leader)}` : ""}
                    &bull; 🕒 ${esc(myGroup.schedule || "Weekly")}
                    &bull; 📍 ${esc(myGroup.location || "Contact leader")}
                  </div>
                  ${myGroup.study_topic ? `<div style="font-size:0.81rem;color:var(--text-secondary);margin-top:3px;">📖 ${zh ? "当前查经" : "Current Study"}: ${esc(myGroup.study_topic)}</div>` : ""}
                  ${myMem.note ? `<div style="font-size:0.79rem;color:var(--text-muted);margin-top:3px;">💬 ${zh ? "我的备注" : "Your note"}: ${esc(myMem.note)}</div>` : ""}
                </div>
                <div style="display:flex;gap:0.4rem;flex-wrap:wrap;">
                  <button class="btn btn-sm" id="pcg-edit-note">✏️ ${zh ? "更新备注" : "Edit Note"}</button>
                  <button class="btn btn-sm btn-danger" id="pcg-leave-btn">${zh ? "退出小组" : "Leave Group"}</button>
                </div>
              </div>
            `
            : `
              <div style="padding:0.85rem 1rem;border:1px dashed var(--border-strong);border-radius:10px;background:var(--surface-subtle);font-size:0.86rem;color:var(--text-secondary);">
                👋 ${zh ? "您尚未选择关怀小组，请在下方挑选一个时间地点适合您的小组加入！" : "You haven't joined a Care Group yet — pick a welcoming group below to connect this week!"}
              </div>
            `
        }
      </div>

      <!-- Congregation Care Groups Grid -->
      ${
        groups.length === 0
          ? `<div class="empty-state">${zh ? "本堂会尚未创建关怀小组。" : "No Care Groups available yet."}</div>`
          : `<div class="grid-2" style="align-items:start;">
              ${groups
                .map((g) => {
                  const statusCls = g.status === "Multiplying" ? "badge-purple" : g.status === "Active" ? "badge-green" : "";
                  return `
                    <article class="card" style="display:flex;flex-direction:column;gap:0.55rem;${g.is_member ? "border-color:var(--success);box-shadow:0 0 0 1px rgba(46,125,86,0.2);" : ""}">
                      <div style="display:flex;justify-content:space-between;align-items:center;gap:0.4rem;flex-wrap:wrap;">
                        <div style="display:flex;gap:0.35rem;flex-wrap:wrap;">
                          <span class="badge ${statusCls}">${esc(g.status)}</span>
                          <span class="badge">👥 ${g.enrolled_count || 0} ${zh ? "位成员" : "members"}</span>
                        </div>
                        ${g.is_member ? `<span class="badge badge-green">✓ ${zh ? "我的小组" : "My Group"}</span>` : ""}
                      </div>
                      <h4 class="serif" style="font-size:1.12rem;margin:0.1rem 0;">${esc(g.name)}</h4>
                      <div style="font-size:0.82rem;color:var(--text-secondary);display:flex;flex-direction:column;gap:0.25rem;">
                        <div>👤 <strong>${zh ? "组长" : "Leader"}:</strong> ${esc(g.leader_name || "TBC")}${g.co_leader ? ` &amp; ${esc(g.co_leader)}` : ""}</div>
                        <div>🕒 <strong>${zh ? "时间" : "When"}:</strong> ${esc(g.schedule || "TBC")}</div>
                        <div>📍 <strong>${zh ? "地点" : "Where"}:</strong> ${esc(g.location || "TBC")}</div>
                        ${g.study_topic ? `<div>📖 <strong>${zh ? "查经主题" : "Study"}:</strong> ${esc(g.study_topic)}</div>` : ""}
                      </div>
                      ${g.prayer_notes ? `<div style="background:#FFFBF2;border:1px solid #EDE0C2;border-radius:8px;padding:0.55rem 0.7rem;font-size:0.8rem;color:var(--text-secondary);">🙏 ${esc(g.prayer_notes)}</div>` : ""}
                      <div style="margin-top:auto;padding-top:0.55rem;border-top:1px solid var(--border);display:flex;justify-content:flex-end;">
                        ${
                          g.is_member
                            ? `<button class="btn btn-sm pcg-join-btn" data-id="${g.id}" data-name="${esc(g.name)}">✏️ ${zh ? "更新我的备注" : "Update Note"}</button>`
                            : `<button class="btn btn-personal btn-sm pcg-join-btn" data-id="${g.id}" data-name="${esc(g.name)}">✓ ${myGroup ? (zh ? "转入此关怀小组" : "Switch to This Group") : (zh ? "加入此关怀小组" : "Join This Care Group")}</button>`
                        }
                      </div>
                    </article>
                  `;
                })
                .join("")}
            </div>`
      }
    </div>
  `;

  const openJoinModal = (groupId, groupName, existingNote = "") => {
    openModal(
      `${zh ? "加入关怀小组" : "Join Care Group"} — ${groupName}`,
      `
        <form id="pcg-join-form">
          <div style="background:var(--surface-subtle);padding:0.75rem 0.9rem;border-radius:10px;margin-bottom:0.85rem;font-size:0.88rem;">
            <strong>🏡 ${esc(groupName)}</strong><br/>
            <span style="color:var(--text-muted);">${esc(state.user?.name || "")}</span>
          </div>
          <div class="form-group">
            <label>${zh ? "给关怀小组组长的留言（可选，如线上参加、代祷需要、家庭成员）" : "Note for Care Group Leader (optional — e.g., joining on Zoom, bringing family)"}</label>
            <input class="form-control" name="note" value="${esc(existingNote)}" placeholder="e.g., Attending in person with family / Joining via Zoom..." />
          </div>
          <div class="modal-footer">
            <button type="button" class="btn" id="cancel-m">${zh ? "取消" : "Cancel"}</button>
            <button type="submit" class="btn btn-personal">✓ ${zh ? "确认加入小组" : "Confirm Care Group"}</button>
          </div>
        </form>
      `,
      (box) => {
        box.querySelector("#cancel-m").addEventListener("click", closeModal);
        box.querySelector("#pcg-join-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const note = new FormData(e.target).get("note") || "";
          try {
            await api("/api/personal/care-groups/join", {
              method: "POST",
              body: JSON.stringify({ group_id: Number(groupId), note }),
            });
            toast(zh ? `已加入「${groupName}」关怀小组！` : `Joined ${groupName}!`);
            closeModal();
            reload();
          } catch (err) {
            toast(err.message, "error");
          }
        });
      }
    );
  };

  container.querySelectorAll(".pcg-join-btn").forEach((b) => {
    b.addEventListener("click", () => {
      const gid = Number(b.dataset.id);
      const isSame = myMem && myMem.group_id === gid;
      openJoinModal(gid, b.dataset.name, isSame ? myMem.note || "" : "");
    });
  });

  container.querySelector("#pcg-edit-note")?.addEventListener("click", () => {
    if (myGroup) openJoinModal(myGroup.id, myGroup.name, myMem?.note || "");
  });

  container.querySelector("#pcg-leave-btn")?.addEventListener("click", async () => {
    if (!confirm(zh ? "确定退出当前的关怀小组？" : "Leave your current Care Group?")) return;
    await api("/api/personal/care-groups/join", { method: "DELETE" });
    toast(zh ? "已退出关怀小组" : "Left Care Group");
    reload();
  });
}
