import {
  api,
  closeModal,
  esc,
  formatDate,
  formatShortDate,
  hasAnyRole,
  heroBannerAttrs,
  openLightbox,
  openModal,
  openSpaceBannerModal,
  state,
  todayISO,
  toast,
} from "./api.js";
import { getLang, t } from "./i18n.js";
import { renderPublicQaTab, showAskQuestionModal } from "./qa.js";

let calYear = 2026;
let calMonth = 11; // December 2026
let selectedCalDate = null;
let calCategory = "All";
let calSearch = "";
let prayerFilter = "all";
let annCategory = "All";
let photoAlbumFilter = "All";

const QUICK_VERSES = [
  { ref: "Isaiah 41:10", label: "Isaiah 41:10 — Fear not, for I am with you" },
  { ref: "Philippians 4:6-7", label: "Philippians 4:6-7 — The peace of God will guard your heart" },
  { ref: "Psalm 23:1-4", label: "Psalm 23:1-4 — The Lord is my shepherd" },
  { ref: "Matthew 11:28", label: "Matthew 11:28 — Come to Me and I will give you rest" },
  { ref: "Romans 8:28", label: "Romans 8:28 — All things work together for good" },
];

async function shareText(title, text) {
  const zh = getLang() === "zh";
  const full = `${title}\n${text}\n— ${state.congregationMeta.full_name} (Gateway Adventist Center)`;
  try {
    if (navigator.share) {
      await navigator.share({ title, text: full });
      return;
    }
    await navigator.clipboard.writeText(full);
    toast(zh ? "已复制分享文案，可直接粘贴到微信 / WhatsApp！" : "Invitation copied — ready to paste into WhatsApp, WeChat, or SMS!");
  } catch {
    toast(zh ? "请手动复制内容进行分享" : "Copy link ready", "success");
  }
}

function downloadIcsEvent(ev) {
  const dt = (ev.event_date || "2026-12-12").replace(/-/g, "");
  const st = (ev.start_time || "10:00").replace(":", "") + "00";
  const en = (ev.end_time || ev.start_time || "11:30").replace(":", "") + "00";
  const safe = (s) => String(s || "").replace(/\r?\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Gateway Adventist Center//Church Hub//EN",
    "BEGIN:VEVENT",
    `UID:gateway-${state.congregation}-${ev.id}@gatewayadventist.org`,
    `DTSTART:${dt}T${st}`,
    `DTEND:${dt}T${en}`,
    `SUMMARY:${safe(`${ev.title} (${state.congregationMeta.full_name})`)}`,
    `LOCATION:${safe(ev.location)}`,
    `DESCRIPTION:${safe(ev.description)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${ev.event_date}_${ev.title.toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 32)}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast(getLang() === "zh" ? "已下载日历文件 (.ics)" : "Calendar file (.ics) downloaded!");
}

const DEFAULT_HERO_IMAGES = {
  west: "/uploads/sabbath_worship.jpg",
  city: "/uploads/community_outreach.jpg",
  east: "/uploads/fellowship_lunch.jpg",
  lighthouse: "/uploads/sabbath_worship.jpg",
};

const SVG = {
  plus: `<svg class="inline-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
  calendar: `<svg class="inline-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`,
  heart: `<svg class="inline-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`,
  pin: `<svg class="inline-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>`,
  camera: `<svg class="inline-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>`,
  image: `<svg class="inline-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`,
  edit: `<svg class="inline-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>`,
  clock: `<svg class="inline-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`,
  sun: `<svg class="inline-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 18a5 5 0 0 0-10 0"/><line x1="12" y1="9" x2="12" y2="2"/><line x1="4.22" y1="10.22" x2="5.64" y2="11.64"/><line x1="1" y1="18" x2="3" y2="18"/><line x1="21" y1="18" x2="23" y2="18"/><line x1="18.36" y1="11.64" x2="19.78" y2="10.22"/><line x1="23" y1="22" x2="1" y2="22"/></svg>`,
  users: `<svg class="inline-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
  gift: `<svg class="inline-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 12 20 22 4 22 4 12"/><rect x="2" y="7" width="20" height="5"/><line x1="12" y1="22" x2="12" y2="7"/><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"/><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/></svg>`,
  sliders: `<svg class="inline-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/></svg>`,
  slides: `<svg class="inline-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>`,
  qr: `<svg class="inline-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM20 14v3h-1M14 20h7"/></svg>`,
  chat: `<svg class="inline-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`,
};

export async function renderPublicPlace(root) {
  const tab = state.subTabs.public || "home";
  const zh = getLang() === "zh";
  const [announcements, sabbathData, events, prayers, photos, visitInfo, ministries, team, qaQuestions] = await Promise.all([
    api("/api/announcements"),
    api("/api/sabbath"),
    api("/api/events"),
    api("/api/public-prayers"),
    api("/api/photos"),
    api("/api/congregation-info"),
    api("/api/ministries"),
    api("/api/team"),
    api("/api/qa"),
  ]);

  const canManage = hasAnyRole("leader");
  const isPastor = hasAnyRole("pastor", "elder");
  const canUploadPhoto = hasAnyRole("pastor", "elder", "media_uploader");
  const showManageBar = canManage || isPastor || canUploadPhoto;
  const b = sabbathData.bulletin;

  const customBanner = state.spaceBanners && state.spaceBanners.public;
  const heroBg = customBanner || DEFAULT_HERO_IMAGES[state.congregation] || "/uploads/hero_west.jpg";
  const welcomeLine = visitInfo.welcome_note || (zh ? `欢迎来到 ${state.congregationMeta.full_name}，一个充满温暖、圣经真理与社区关怀的教会大家庭。` : `Welcome to ${state.congregationMeta.full_name} — a warm community growing together in grace, Scripture, and service.`);

  root.innerHTML = `
    <!-- Full-Bleed Editorial Hero -->
    <section class="public-hero-editorial" style="background-image:url('${esc(heroBg)}');">
      <div class="public-hero-top">
        <span class="hero-glass-pill">
          ${SVG.pin}
          <span>${esc(state.congregationMeta.full_name)} &bull; ${esc(t("pub_kicker"))}</span>
        </span>
        ${b ? `
          <span class="hero-glass-pill hero-sabbath-pill">
            ${SVG.sun}
            <span>${zh ? "本周安息日" : "This Sabbath"} &bull; ${formatDate(b.sabbath_date)} &bull; ${esc(b.worship_time)}</span>
          </span>
        ` : ""}
      </div>

      <div>
        <h1>${esc(state.congregationMeta.full_name)}</h1>
        <p>${esc(welcomeLine)}</p>
        <div class="public-hero-cta">
          <button class="btn btn-cong" id="pub-connect-card">
            ${SVG.users} <span>${zh ? "欢迎来访 / 登记迎宾卡" : "Plan a Visit & Connect"}</span>
          </button>
          <button class="btn btn-hero-glass" id="pub-new-prayer">
            ${SVG.heart} <span>${zh ? "提交公共代祷" : "Share a Prayer"}</span>
          </button>
          <button class="btn btn-hero-glass" id="pub-ask-qa">
            ${SVG.chat} <span>${zh ? "向牧师与长老提问" : "Ask Pastors & Elders"}</span>
          </button>
          ${visitInfo.egiving_url ? `
            <a href="${esc(visitInfo.egiving_url)}" target="_blank" rel="noopener" class="btn btn-hero-glass">
              ${SVG.gift} <span>${zh ? "线上奉献" : "Give Online"}</span>
            </a>
          ` : ""}
        </div>
      </div>
    </section>

    <!-- Separated Compact Manage Bar (Leaders / Pastor / Designated Photo Uploader ONLY) -->
    ${showManageBar ? `
      <div class="manage-bar">
        <span class="manage-bar-title">${SVG.sliders} ${esc(t("manage_bar_label"))}</span>
        <div style="display:flex;flex-wrap:wrap;gap:0.45rem;">
          ${canManage ? `<button class="btn btn-cong btn-sm" id="pub-new-ann">${SVG.plus} ${zh ? "发布公告" : "Announcement"}</button>` : ""}
          ${canManage ? `<button class="btn btn-sm" id="pub-export-ppt">${SVG.slides} ${zh ? "导出 PPT / 放映" : "Export PPT"}</button>` : ""}
          ${canManage ? `<button class="btn btn-sm" id="pub-qr-posters">${SVG.qr} ${zh ? "扫码海报" : "QR Posters"}</button>` : ""}
          ${canManage ? `<button class="btn btn-sm" id="pub-new-event">${SVG.calendar} ${zh ? "添加活动" : "Add Event"}</button>` : ""}
          ${canManage ? `<button class="btn btn-sm" id="edit-visit-info-btn">${SVG.edit} ${zh ? "来访信息" : "Visit Info"}</button>` : ""}
          ${canUploadPhoto ? `<button class="btn btn-sm" id="pub-new-photo">${SVG.camera} ${esc(t("btn_share_photo"))}</button>` : ""}
          ${isPastor ? `<button class="btn btn-sm" id="pub-edit-banner">${SVG.image} ${esc(t("btn_cover_photo"))}</button>` : ""}
        </div>
      </div>
    ` : ""}

    <div class="subtabs" id="public-subtabs">
      <button class="subtab ${tab === "home" ? "active" : ""}" data-tab="home">
        ${esc(t("tab_home"))}
      </button>
      <button class="subtab ${tab === "announcements" ? "active" : ""}" data-tab="announcements">
        ${esc(t("tab_announcements"))} <span class="subtab-count">${announcements.length}</span>
      </button>
      <button class="subtab ${tab === "sabbath" ? "active" : ""}" data-tab="sabbath">
        ${esc(t("tab_sabbath"))} <span class="subtab-count">${sabbathData.sermons.length}</span>
      </button>
      <button class="subtab ${tab === "calendar" ? "active" : ""}" data-tab="calendar">
        ${esc(t("tab_calendar"))} <span class="subtab-count">${events.length}</span>
      </button>
      <button class="subtab ${tab === "prayers" ? "active" : ""}" data-tab="prayers">
        ${esc(t("tab_prayers"))} <span class="subtab-count">${prayers.filter((p) => p.status === "active").length}</span>
      </button>
      <button class="subtab ${tab === "qa" ? "active" : ""}" data-tab="qa">
        ${zh ? "牧师长老问答" : "Ask Pastors & Elders"} <span class="subtab-count">${qaQuestions.length}</span>
      </button>
      <button class="subtab ${tab === "photos" ? "active" : ""}" data-tab="photos">
        ${esc(t("tab_photos"))} <span class="subtab-count">${photos.length}</span>
      </button>
      <button class="subtab ${tab === "ministries" ? "active" : ""}" data-tab="ministries">
        ${esc(t("tab_ministries"))} <span class="subtab-count">${ministries.length}</span>
      </button>
    </div>

    <div id="public-tab-body"></div>
  `;

  root.querySelectorAll("#public-subtabs .subtab").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.subTabs.public = btn.dataset.tab;
      renderPublicPlace(root);
    });
  });

  root.querySelector("#pub-new-ann")?.addEventListener("click", () => showAnnouncementModal(null, () => renderPublicPlace(root)));
  root.querySelector("#pub-export-ppt")?.addEventListener("click", () => showExportPptModal({ announcements, sabbathData, events, visitInfo }));
  root.querySelector("#pub-qr-posters")?.addEventListener("click", () => showQrPostersModal());
  root.querySelector("#pub-new-event")?.addEventListener("click", () => showEventModal(null, () => renderPublicPlace(root)));
  root.querySelector("#pub-new-prayer")?.addEventListener("click", () => showPublicPrayerModal(() => {
    state.subTabs.public = "prayers";
    renderPublicPlace(root);
  }));
  root.querySelector("#pub-ask-qa")?.addEventListener("click", () => showAskQuestionModal(() => {
    state.subTabs.public = "qa";
    renderPublicPlace(root);
  }, { endpoint: "/api/qa" }));
  root.querySelector("#pub-connect-card")?.addEventListener("click", () => showConnectCardModal());
  root.querySelector("#pub-new-photo")?.addEventListener("click", () => showPhotoUploadModal(() => {
    state.subTabs.public = "photos";
    renderPublicPlace(root);
  }));
  root.querySelector("#pub-edit-banner")?.addEventListener("click", () =>
    openSpaceBannerModal("public", "Public Place", () => renderPublicPlace(root))
  );
  root.querySelector("#edit-visit-info-btn")?.addEventListener("click", () =>
    showVisitInfoModal(visitInfo, () => renderPublicPlace(root))
  );

  const body = root.querySelector("#public-tab-body");
  if (tab === "home") renderHomeTab(body, { announcements, sabbathData, events, prayers, photos, visitInfo, ministries, team, qaQuestions, canManage }, root);
  if (tab === "announcements") renderAnnouncementsTab(body, announcements, canManage, () => renderPublicPlace(root), { sabbathData, events, visitInfo });
  if (tab === "sabbath") renderSabbathTab(body, sabbathData, canManage, () => renderPublicPlace(root));
  if (tab === "calendar") renderCalendarTab(body, events, canManage, () => renderPublicPlace(root));
  if (tab === "prayers") renderPublicPrayersTab(body, prayers, canManage, () => renderPublicPlace(root));
  if (tab === "qa") renderPublicQaTab(body, qaQuestions, () => renderPublicPlace(root));
  if (tab === "photos") renderPhotosTab(body, photos, canUploadPhoto, () => renderPublicPlace(root));
  if (tab === "ministries") renderMinistriesTab(body, ministries, visitInfo, canManage, () => renderPublicPlace(root));

  // Auto-open Connect Card or Prayer modal when opened via QR code deep link (?action=connect|prayer)
  if (state.pendingDeepLinkAction) {
    const act = state.pendingDeepLinkAction;
    state.pendingDeepLinkAction = null;
    if (act === "connect") showConnectCardModal();
    if (act === "prayer") showPublicPrayerModal(() => renderPublicPlace(root));
  }
}

function renderHomeTab(container, data, root) {
  const { announcements, sabbathData, events, prayers, photos, visitInfo, ministries = [], team = [], qaQuestions = [], canManage } = data;
  const zh = getLang() === "zh";
  const b = sabbathData.bulletin;
  const featuredAnns = announcements.slice(0, 3);
  const upcomingEvents = events.slice(0, 3);
  const activePrayers = prayers.filter((p) => p.status === "active").slice(0, 2);
  const recentPhotos = photos.slice(0, 3);
  const featuredQa = qaQuestions.slice(0, 2);

  container.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:1.35rem;">
      <!-- Top Interactive Row: Public Prayer Wall + Ask Pastors & Elders Q&A -->
      <div class="grid-2" style="align-items:stretch;">
        <div class="card" style="display:flex;flex-direction:column;">
          <div class="section-heading-row">
            <div>
              <div class="section-kicker">${esc(t("home_prayers"))}</div>
              <h3 class="serif" style="font-size:1.25rem;">${esc(t("tab_prayers"))}</h3>
            </div>
            <button class="btn btn-ghost btn-sm jump-tab" data-tab="prayers">${esc(t("view_all"))} (${prayers.filter((p) => p.status === "active").length}) &rarr;</button>
          </div>
          <div style="flex:1;">
            ${activePrayers.length === 0 ? `<div class="empty-state">${zh ? "暂无代祷事项" : "No active prayers yet."}</div>` : activePrayers.map((p) => `
              <div style="padding:0.8rem 0.9rem;border:1px solid var(--border);border-radius:12px;background:var(--surface-subtle);margin-bottom:0.65rem;">
                <strong class="serif" style="display:block;font-size:0.98rem;margin-bottom:0.25rem;">${esc(p.title)}</strong>
                <p style="font-size:0.85rem;color:var(--text-secondary);margin:0 0 0.6rem;">${esc(p.body.length > 130 ? p.body.slice(0, 130) + "…" : p.body)}</p>
                <div style="display:flex;align-items:center;justify-content:space-between;gap:0.4rem;flex-wrap:wrap;">
                  <span style="font-size:0.78rem;color:var(--text-muted);">${esc(p.author_name)}</span>
                  <div style="display:flex;gap:0.35rem;">
                    <button class="pray-btn home-pray-btn" data-id="${p.id}" style="padding:0.28rem 0.7rem;font-size:0.79rem;">🙏 <span>(${p.pray_count})</span></button>
                    <button class="btn btn-sm home-enc-btn" data-id="${p.id}">${esc(t("btn_encourage"))}</button>
                  </div>
                </div>
              </div>
            `).join("")}
          </div>
          <button class="btn btn-cong btn-sm" id="home-share-prayer-btn" style="width:100%;justify-content:center;margin-top:0.25rem;">+ ${zh ? "提交公共代祷" : "Share a Prayer Request"}</button>
        </div>

        <div class="card" style="display:flex;flex-direction:column;">
          <div class="section-heading-row">
            <div>
              <div class="section-kicker">${zh ? "开放圣经与信仰问答" : "OPEN Q&A"}</div>
              <h3 class="serif" style="font-size:1.25rem;">${zh ? "向牧师与长老提问" : "Ask Pastors & Elders"}</h3>
            </div>
            <button class="btn btn-ghost btn-sm jump-tab" data-tab="qa">${esc(t("view_all"))} (${qaQuestions.length}) &rarr;</button>
          </div>
          <div style="flex:1;">
            ${
              featuredQa.length === 0
                ? `<div class="empty-state">${zh ? "暂无提问，来开启第一个话题！" : "No questions yet — ask the first one!"}</div>`
                : featuredQa
                    .map(
                      (q) => `
                        <div style="padding:0.8rem 0.9rem;border:1px solid var(--border);border-radius:12px;background:var(--surface-subtle);margin-bottom:0.65rem;">
                          <div style="display:flex;align-items:center;gap:0.35rem;flex-wrap:wrap;margin-bottom:0.25rem;">
                            <span class="badge ${q.status === "answered" ? "badge-plum" : "badge-amber"}">${q.status === "answered" ? (zh ? "★ 牧师/长老已答" : "★ Pastoral Answered") : (zh ? "💬 开放讨论" : "💬 Open")}</span>
                            <span class="badge badge-green">${esc(q.category)}</span>
                          </div>
                          <strong class="serif" style="display:block;font-size:0.98rem;margin-bottom:0.35rem;">${esc(q.title)}</strong>
                          <div style="display:flex;align-items:center;justify-content:space-between;font-size:0.78rem;color:var(--text-muted);">
                            <span>${esc(q.display_author)} &bull; ${q.answer_count || 0} ${zh ? "条回复" : "answers"}</span>
                            <button class="btn btn-ghost btn-sm jump-tab" data-tab="qa" style="padding:0.15rem 0.45rem;">${zh ? "参与回答" : "Join / Answer"} &rarr;</button>
                          </div>
                        </div>
                      `
                    )
                    .join("")
            }
          </div>
          <button class="btn btn-cong btn-sm" id="home-ask-qa-btn" style="width:100%;justify-content:center;margin-top:0.25rem;">+ ${zh ? "向牧师与长老提出问题" : "Ask a Question"}</button>
        </div>
      </div>

      <!-- Editorial Two-Column Front Page -->
      <div class="home-editorial-grid">
        <!-- Left Main Column: Sabbath Spotlight + Featured Announcements -->
        <div style="display:flex;flex-direction:column;gap:1.2rem;">
          ${b ? `
            <article class="card spotlight-card">
              <div class="section-heading-row" style="margin-bottom:0.5rem;">
                <span class="section-kicker">${SVG.sun} ${esc(t("home_spotlight"))} &bull; ${formatDate(b.sabbath_date)}</span>
                <button class="btn btn-ghost btn-sm jump-tab" data-tab="sabbath">${zh ? "完整程序单" : "Full Bulletin"} &rarr;</button>
              </div>
              <h2 class="serif" style="font-size:1.55rem;line-height:1.25;margin-bottom:0.35rem;">“${esc(b.sermon_title)}”</h2>
              <div style="font-size:0.9rem;color:var(--text-secondary);margin-bottom:0.85rem;">
                <strong>${esc(b.speaker)}</strong> ${b.scripture_reading ? `&bull; ${esc(b.scripture_reading)}` : ""}
              </div>
              <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0.65rem;padding:0.85rem 1rem;background:rgba(255,255,255,0.72);border:1px solid var(--border);border-radius:12px;font-size:0.85rem;">
                <div>${SVG.clock} <strong>${zh ? "安息日学" : "Sabbath School"}:</strong> ${esc(b.sabbath_school_time)}</div>
                <div>${SVG.clock} <strong>${zh ? "证道崇拜" : "Divine Worship"}:</strong> ${esc(b.worship_time)}</div>
                <div>${SVG.sun} <strong>${zh ? "周五日落" : "Friday Sunset"}:</strong> ${esc(b.friday_sunset)}</div>
                <div>${SVG.sun} <strong>${zh ? "安息日日落" : "Sabbath Sunset"}:</strong> ${esc(b.sabbath_sunset)}</div>
              </div>
              ${b.sermon_link ? `
                <div style="margin-top:0.85rem;display:flex;gap:0.5rem;flex-wrap:wrap;">
                  <a href="${esc(b.sermon_link)}" target="_blank" rel="noopener" class="btn btn-cong btn-sm">▶ ${zh ? "观看直播 / 往期讲道" : "Watch Worship & Sermons"}</a>
                  <button class="btn btn-sm jump-tab" data-tab="sabbath">${zh ? "查看崇拜程序" : "Order of Worship"}</button>
                </div>
              ` : ""}
            </article>
          ` : ""}

          <div class="card">
            <div class="section-heading-row">
              <div>
                <div class="section-kicker">${esc(t("home_notices"))}</div>
                <h3 class="serif" style="font-size:1.22rem;">${esc(t("tab_announcements"))}</h3>
              </div>
              <button class="btn btn-ghost btn-sm jump-tab" data-tab="announcements">${esc(t("view_all"))} (${announcements.length}) &rarr;</button>
            </div>
            ${featuredAnns.length === 0 ? `<div class="empty-state">${zh ? "暂无公告" : "No announcements yet."}</div>` : featuredAnns.map((a) => `
              <div style="padding:0.85rem 0;border-bottom:1px solid var(--border);">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:0.4rem;margin-bottom:0.25rem;">
                  <div style="display:flex;align-items:center;gap:0.4rem;flex-wrap:wrap;">
                    ${a.pinned ? `<span class="badge badge-amber">📌 ${zh ? "置顶" : "Pinned"}</span>` : ""}
                    <span class="badge badge-green">${esc(a.category)}</span>
                    <span style="font-size:0.77rem;color:var(--text-muted);">${formatDate(a.created_at)}</span>
                  </div>
                  <button class="btn btn-ghost btn-sm home-share-ann" data-id="${a.id}" style="padding:0.2rem 0.45rem;">${esc(t("btn_share"))}</button>
                </div>
                <h4 class="serif" style="font-size:1.05rem;margin-bottom:0.25rem;">${esc(a.title)}</h4>
                <p style="font-size:0.87rem;color:var(--text-secondary);margin:0;">${esc(a.body.length > 165 ? a.body.slice(0, 165) + "…" : a.body)}</p>
                ${a.image_path ? `<div class="ann-poster-wrap home-ann-poster" data-id="${a.id}" style="max-height:170px;margin-top:0.55rem;"><img src="${esc(a.image_path)}" alt="${esc(a.title)}" style="max-height:170px;" loading="lazy" /></div>` : ""}
              </div>
            `).join("")}
          </div>
        </div>

        <!-- Right Column: Next Up on Calendar -->
        <div style="display:flex;flex-direction:column;gap:1.2rem;">
          <div class="card">
            <div class="section-heading-row">
              <div>
                <div class="section-kicker">${esc(t("home_upcoming"))}</div>
                <h3 class="serif" style="font-size:1.22rem;">${esc(t("tab_calendar"))}</h3>
              </div>
              <button class="btn btn-ghost btn-sm jump-tab" data-tab="calendar">${esc(t("view_all"))} &rarr;</button>
            </div>
            ${upcomingEvents.length === 0 ? `<div class="empty-state">${zh ? "暂无近期活动" : "No upcoming events."}</div>` : upcomingEvents.map((ev) => {
              const sd = formatShortDate(ev.event_date);
              return `
                <div class="event-list-item" style="margin-bottom:0.65rem;">
                  <div class="event-date-box">
                    <span class="mon" style="color:var(--cong-accent);">${sd.mon}</span>
                    <span class="day">${sd.day}</span>
                    <span style="font-size:0.66rem;color:var(--text-muted);">${sd.dow}</span>
                  </div>
                  <div style="flex:1;min-width:0;">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:0.35rem;flex-wrap:wrap;">
                      <strong style="font-size:0.92rem;">${esc(ev.title)}</strong>
                      ${ev.rsvp_total > 0 ? `<span class="badge badge-amber">${ev.rsvp_total} ${zh ? "人报名" : "going"}</span>` : ""}
                    </div>
                    <div style="font-size:0.79rem;color:var(--text-muted);margin:0.15rem 0 0.4rem;">
                      ${esc(ev.start_time)} &bull; ${esc(ev.location)}
                    </div>
                    <div style="display:flex;gap:0.35rem;flex-wrap:wrap;">
                      <button class="btn btn-cong btn-sm home-rsvp-ev" data-id="${ev.id}">${esc(t("btn_rsvp"))}</button>
                      <button class="btn btn-sm home-ics-ev" data-id="${ev.id}">${esc(t("btn_add_ics"))}</button>
                    </div>
                  </div>
                </div>
              `;
            }).join("")}
          </div>
        </div>
      </div>

      <!-- Recent Moments 3-Photo Filmstrip -->
      ${recentPhotos.length > 0 ? `
        <div class="card">
          <div class="section-heading-row">
            <div>
              <div class="section-kicker">${esc(t("home_moments"))}</div>
              <h3 class="serif" style="font-size:1.25rem;">${esc(t("tab_photos"))}</h3>
            </div>
            <button class="btn btn-ghost btn-sm jump-tab" data-tab="photos">${esc(t("view_all"))} (${photos.length}) &rarr;</button>
          </div>
          <div class="filmstrip-grid">
            ${recentPhotos.map((ph, idx) => `
              <div class="filmstrip-card home-photo-card" data-idx="${idx}">
                <img src="${esc(ph.file_path)}" alt="${esc(ph.title)}" loading="lazy" />
                <div class="filmstrip-caption">
                  <strong>${esc(ph.title)}</strong>
                  <span>${esc(ph.event_name)} &bull; ${formatDate(ph.event_date)}</span>
                </div>
              </div>
            `).join("")}
          </div>
        </div>
      ` : ""}

      <!-- Ministries & Small Groups Showcase -->
      ${ministries.length > 0 ? `
        <div class="card">
          <div class="section-heading-row">
            <div>
              <div class="section-kicker">${esc(t("home_ministries"))}</div>
              <h3 class="serif" style="font-size:1.25rem;">${zh ? `${esc(state.congregationMeta.full_name)} 事工与小组` : `Ministries & Small Groups`}</h3>
            </div>
            <button class="btn btn-ghost btn-sm jump-tab" data-tab="ministries">${esc(t("view_all"))} (${ministries.length}) &rarr;</button>
          </div>
          <div class="grid-2">
            ${ministries.map((m) => `
              <div style="padding:1rem 1.1rem;border:1px solid var(--border);border-radius:12px;background:var(--surface-subtle);display:flex;flex-direction:column;gap:0.45rem;">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:0.4rem;flex-wrap:wrap;">
                  <span class="badge badge-green">${esc(m.category)}</span>
                  ${m.leader_name ? `<span style="font-size:0.78rem;color:var(--text-muted);">${zh ? "负责人" : "Lead"}: <strong>${esc(m.leader_name)}</strong></span>` : ""}
                </div>
                <h4 class="serif" style="font-size:1.08rem;">${esc(m.name)}</h4>
                <div style="font-size:0.8rem;color:var(--text-muted);">
                  ${m.schedule ? `${SVG.clock} ${esc(m.schedule)}` : ""} ${m.location ? `&bull; ${SVG.pin} ${esc(m.location)}` : ""}
                </div>
                <p style="font-size:0.86rem;color:var(--text-secondary);margin:0;">${esc(m.description)}</p>
                <div style="margin-top:auto;padding-top:0.5rem;">
                  <button class="btn btn-cong btn-sm home-join-min" data-name="${esc(m.name)}">${esc(t("btn_interested"))}</button>
                </div>
              </div>
            `).join("")}
          </div>
        </div>
      ` : ""}

      <!-- Meet Our Pastoral & Welcome Team -->
      <div class="card">
        <div class="section-heading-row">
          <div>
            <div class="section-kicker">${zh ? "认识我们的牧养与迎宾团队" : "Friendly Faces"}</div>
            <h3 class="serif" style="font-size:1.25rem;">${zh ? "认识教会团队" : "Meet Our Pastoral & Welcome Team"}</h3>
          </div>
          ${canManage ? `<button class="btn btn-cong btn-sm" id="home-add-team">${SVG.plus} ${zh ? "添加团队成员" : "Add Team Member"}</button>` : ""}
        </div>
        ${team.length === 0 ? `<div class="empty-state">${zh ? "暂无团队介绍。" : "No team profiles added yet."}</div>` : `
          <div class="team-grid">
            ${team.map((tm) => {
              const initials = tm.name.split(/\s+/).filter(Boolean).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
              return `
                <article class="team-card">
                  <div style="display:flex;align-items:center;gap:0.75rem;">
                    <div class="team-avatar">
                      ${tm.photo_path ? `<img src="${esc(tm.photo_path)}" alt="${esc(tm.name)}" />` : esc(initials)}
                    </div>
                    <div style="min-width:0;">
                      <h4 class="serif" style="font-size:1.05rem;line-height:1.2;">${esc(tm.name)}</h4>
                      <div style="font-size:0.79rem;color:var(--cong-accent);font-weight:600;margin-top:2px;">${esc(tm.role_title)}</div>
                    </div>
                  </div>
                  ${tm.bio ? `<p style="font-size:0.85rem;color:var(--text-secondary);margin:0;">${esc(tm.bio)}</p>` : ""}
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:0.45rem;flex-wrap:wrap;margin-top:auto;padding-top:0.45rem;border-top:1px solid var(--border);font-size:0.78rem;">
                    ${tm.email ? `<a href="mailto:${esc(tm.email)}" title="${esc(tm.email)}" style="color:var(--text-muted);text-decoration:none;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0;flex:1 1 140px;">✉️ ${esc(tm.email)}</a>` : `<span></span>`}
                    ${canManage ? `
                      <div style="display:flex;gap:0.3rem;flex-shrink:0;">
                        <button class="btn btn-sm edit-team-btn" data-id="${tm.id}">${zh ? "编辑" : "Edit"}</button>
                        <button class="btn btn-sm btn-danger del-team-btn" data-id="${tm.id}">&times;</button>
                      </div>
                    ` : ""}
                  </div>
                </article>
              `;
            }).join("")}
          </div>
        `}
      </div>

      <!-- Plan Your Visit & eGiving Footer Card -->
      <div class="card" style="background:linear-gradient(125deg, #FFFFFF 0%, #F7F3EA 100%);">
        <div class="section-heading-row" style="margin-bottom:0.75rem;">
          <div>
            <div class="section-kicker">${esc(t("home_visit_title"))}</div>
            <h3 class="serif" style="font-size:1.25rem;">${zh ? `欢迎来到 ${esc(state.congregationMeta.full_name)}` : `Visit ${esc(state.congregationMeta.full_name)}`}</h3>
          </div>
          <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
            ${visitInfo.map_url ? `<a href="${esc(visitInfo.map_url)}" target="_blank" rel="noopener" class="btn btn-sm">${SVG.pin} ${zh ? "地图导航" : "Directions"}</a>` : ""}
            ${visitInfo.egiving_url ? `<a href="${esc(visitInfo.egiving_url)}" target="_blank" rel="noopener" class="btn btn-cong btn-sm">${SVG.gift} ${zh ? "线上奉献" : "Give via eGiving"}</a>` : ""}
            ${canManage ? `<button class="btn btn-sm home-edit-visit">${SVG.edit} ${zh ? "编辑" : "Edit"}</button>` : ""}
          </div>
        </div>
        <div class="visit-strip" style="border:none;padding:0;background:transparent;box-shadow:none;">
          <div>
            <div class="visit-col-label" style="color:var(--cong-accent);">${SVG.clock} ${esc(t("visit_when"))}</div>
            <div style="font-weight:600;font-size:0.92rem;">${esc(visitInfo.service_times || "Sabbath School 9:30 AM • Worship 11:00 AM")}</div>
          </div>
          <div>
            <div class="visit-col-label" style="color:var(--cong-accent);">${SVG.pin} ${esc(t("visit_where"))}</div>
            <div style="font-weight:600;font-size:0.92rem;">${esc(visitInfo.address || "Gateway Adventist Center")}</div>
            <div style="font-size:0.8rem;color:var(--text-muted);margin-top:0.2rem;">${esc(visitInfo.parking_info || "")}</div>
          </div>
          <div>
            <div class="visit-col-label" style="color:var(--cong-accent);">${SVG.users} ${esc(t("visit_welcome"))}</div>
            <div style="font-size:0.84rem;color:var(--text-secondary);">${esc(visitInfo.kids_info || "")}</div>
          </div>
        </div>
      </div>
    </div>
  `;

  container.querySelectorAll(".jump-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.subTabs.public = btn.dataset.tab;
      renderPublicPlace(root);
    });
  });
  container.querySelectorAll(".home-share-ann").forEach((b) => {
    b.addEventListener("click", () => {
      const a = announcements.find((x) => x.id === Number(b.dataset.id));
      if (a) shareText(a.title, a.body);
    });
  });
  container.querySelectorAll(".home-rsvp-ev").forEach((b) => {
    b.addEventListener("click", () => {
      const ev = events.find((x) => x.id === Number(b.dataset.id));
      if (ev) showRsvpModal(ev, () => renderPublicPlace(root));
    });
  });
  container.querySelectorAll(".home-ics-ev").forEach((b) => {
    b.addEventListener("click", () => {
      const ev = events.find((x) => x.id === Number(b.dataset.id));
      if (ev) downloadIcsEvent(ev);
    });
  });
  container.querySelectorAll(".home-pray-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const updated = await api(`/api/public-prayers/${btn.dataset.id}/pray`, { method: "POST", body: "{}" });
      btn.querySelector("span").textContent = `(${updated.pray_count})`;
      toast(zh ? "感谢您同心代祷 🙏" : "Thank you for praying with our church family 🙏");
    });
  });
  container.querySelectorAll(".home-enc-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const p = prayers.find((x) => x.id === Number(btn.dataset.id));
      if (p) showEncourageModal(p, () => renderPublicPlace(root));
    });
  });
  container.querySelectorAll(".home-photo-card").forEach((card) => {
    card.addEventListener("click", () => openLightbox(recentPhotos, Number(card.dataset.idx)));
  });
  container.querySelectorAll(".home-join-min").forEach((b) => {
    b.addEventListener("click", () => showConnectCardModal(b.dataset.name));
  });
  container.querySelectorAll(".home-ann-poster").forEach((w) => {
    w.addEventListener("click", () => {
      const a = announcements.find((x) => x.id === Number(w.dataset.id));
      if (a && a.image_path) {
        openLightbox({ title: a.title, event_name: a.category, event_date: a.created_at, caption: a.body, file_path: a.image_path, uploaded_by: a.author_name });
      }
    });
  });
  container.querySelector("#home-add-team")?.addEventListener("click", () => showTeamMemberModal(null, () => renderPublicPlace(root)));
  container.querySelector("#home-ask-qa-btn")?.addEventListener("click", () =>
    showAskQuestionModal(() => {
      state.subTabs.public = "qa";
      renderPublicPlace(root);
    }, { endpoint: "/api/qa" })
  );
  container.querySelector("#home-share-prayer-btn")?.addEventListener("click", () =>
    showPublicPrayerModal(() => {
      state.subTabs.public = "prayers";
      renderPublicPlace(root);
    })
  );
  container.querySelectorAll(".edit-team-btn").forEach((b) => {
    b.addEventListener("click", () => {
      const tm = team.find((x) => x.id === Number(b.dataset.id));
      if (tm) showTeamMemberModal(tm, () => renderPublicPlace(root));
    });
  });
  container.querySelectorAll(".del-team-btn").forEach((b) => {
    b.addEventListener("click", async () => {
      if (!confirm(zh ? "删除这位团队成员？" : "Remove this team member?")) return;
      await api(`/api/team/${b.dataset.id}`, { method: "DELETE" });
      toast(zh ? "已移除团队成员" : "Team member removed");
      renderPublicPlace(root);
    });
  });
  container.querySelector(".home-edit-visit")?.addEventListener("click", () =>
    showVisitInfoModal(visitInfo, () => renderPublicPlace(root))
  );
}

function showVisitInfoModal(existing, onDone) {
  const zh = getLang() === "zh";
  openModal(
    zh ? `编辑来访信息 — ${state.congregationMeta.full_name}` : `Edit Visit Info & Giving — ${state.congregationMeta.full_name}`,
    `
      <form id="visit-info-form">
        <div class="form-group">
          <label>${zh ? "教会地址" : "Church Address"}</label>
          <input class="form-control" name="address" value="${esc(existing?.address || "")}" />
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "Google 地图导航链接" : "Google Maps Directions URL"}</label>
            <input class="form-control" name="map_url" value="${esc(existing?.map_url || "")}" placeholder="https://maps.google.com/..." />
          </div>
          <div class="form-group">
            <label>${zh ? "线上奉献链接 (eGiving)" : "Online Giving URL (eGiving)"}</label>
            <input class="form-control" name="egiving_url" value="${esc(existing?.egiving_url || "https://egiving.org.au")}" placeholder="https://egiving.org.au" />
          </div>
        </div>
        <div class="form-group">
          <label>${zh ? "每周安息日聚会时间" : "Weekly Sabbath Service Times"}</label>
          <input class="form-control" name="service_times" value="${esc(existing?.service_times || "")}" />
        </div>
        <div class="form-group">
          <label>${zh ? "停车与交通指引" : "Parking & Transit Info"}</label>
          <input class="form-control" name="parking_info" value="${esc(existing?.parking_info || "")}" />
        </div>
        <div class="form-group">
          <label>${zh ? "儿童与家庭项目介绍" : "Kids & Family Programs Info"}</label>
          <input class="form-control" name="kids_info" value="${esc(existing?.kids_info || "")}" />
        </div>
        <div class="form-group">
          <label>${zh ? "欢迎寄语" : "Welcome Note for Guests"}</label>
          <textarea class="form-control" name="welcome_note" rows="2">${esc(existing?.welcome_note || "")}</textarea>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">${zh ? "取消" : "Cancel"}</button>
          <button type="submit" class="btn btn-primary">${zh ? "保存来访信息" : "Save Visit Info"}</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelector("#visit-info-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = Object.fromEntries(new FormData(e.target).entries());
        try {
          await api("/api/congregation-info", { method: "PUT", body: JSON.stringify(payload) });
          toast(zh ? "已更新来访信息与奉献链接！" : "Visit info & giving link updated!");
          closeModal();
          onDone();
        } catch (err) {
          toast(err.message, "error");
        }
      });
    }
  );
}

function showConnectCardModal(prefillInterest = "") {
  const zh = getLang() === "zh";
  openModal(
    zh ? `欢迎来到 ${state.congregationMeta.full_name} — 电子迎宾卡` : `Welcome to ${state.congregationMeta.full_name} — Connect Card`,
    `
      <form id="connect-card-form">
        <p style="color:var(--text-secondary);font-size:0.9rem;">
          ${zh
            ? "很高兴您来到我们中间！留下您的联系信息，我们的牧师或迎宾同工会温暖地与您联系。"
            : "We're so glad you joined us! Share your details and how we can welcome, pray for, or connect with you."}
        </p>
        <div class="form-group">
          <label>${zh ? "您的姓名 *" : "Full Name *"}</label>
          <input class="form-control" name="full_name" required value="${esc(state.user?.role === "public" ? "" : state.user?.name || "")}" placeholder="${zh ? "请输入姓名" : "Your name"}" />
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "联系电话" : "Phone"}</label>
            <input class="form-control" name="phone" placeholder="04xx xxx xxx" />
          </div>
          <div class="form-group">
            <label>${zh ? "电子邮箱" : "Email"}</label>
            <input type="email" class="form-control" name="email" value="${esc(state.user?.email || "")}" placeholder="you@example.com" />
          </div>
        </div>
        <div class="form-group">
          <label>${zh ? "我希望了解更多（可多选）" : "I'm interested in:"}</label>
          <label class="checkbox-row"><input type="checkbox" name="interest" value="Bible Study" ${prefillInterest.includes("Bible") ? "checked" : ""} /> 📖 ${zh ? "参加一对一或小组查经" : "Starting a Bible Study"}</label>
          <label class="checkbox-row"><input type="checkbox" name="interest" value="Pastor Visit" /> 🤝 ${zh ? "希望牧师联系或探访" : "Connecting with Pastor Chris Guo"}</label>
          <label class="checkbox-row"><input type="checkbox" name="interest" value="Youth / Children" /> 👨‍👩‍👧 ${zh ? "儿童、青少年与家庭事工" : "Youth, Pathfinders & Children's Ministry"}</label>
          <label class="checkbox-row"><input type="checkbox" name="interest" value="Fellowship" /> 🍽️ ${zh ? "加入教会小组与团契" : "Joining Small Groups & Fellowship"}</label>
          ${prefillInterest ? `<input type="hidden" name="interest" value="${esc(prefillInterest)}" />` : ""}
        </div>
        <div class="form-group">
          <label>${zh ? "留言或代祷事项" : "Message or Prayer Request (optional)"}</label>
          <textarea class="form-control" name="message" rows="3" placeholder="${zh ? "有什么我们可以为您祷告或协助的吗？" : "How can we pray for or serve you?"}">${prefillInterest ? (zh ? `我希望了解/加入：${prefillInterest}` : `I'd love to learn more about joining: ${prefillInterest}`) : ""}</textarea>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">${zh ? "取消" : "Cancel"}</button>
          <button type="submit" class="btn btn-primary">👋 ${zh ? "提交迎宾卡" : "Submit Connect Card"}</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelector("#connect-card-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const interests = Array.from(new Set(fd.getAll("interest")));
        try {
          await api("/api/connect-card", {
            method: "POST",
            body: JSON.stringify({
              full_name: fd.get("full_name"),
              phone: fd.get("phone"),
              email: fd.get("email"),
              interests,
              want_bible_study: interests.includes("Bible Study"),
              message: fd.get("message"),
            }),
          });
          toast(zh ? "感谢提交！已通知本堂牧师与事工同工跟进 🙏" : "Thank you! Our pastor & ministry team have received your Connect Card 🙏");
          closeModal();
        } catch (err) {
          toast(err.message, "error");
        }
      });
    }
  );
}

function renderSabbathTab(container, sabbathData, canManage, reload) {
  const zh = getLang() === "zh";
  const b = sabbathData.bulletin;
  const sermons = sabbathData.sermons || [];

  container.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:1.25rem;">
      ${b ? `
        <div class="sunset-banner">
          <div>
            <div style="font-size:0.74rem;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:var(--accent-personal);">
              🌅 ${zh ? "本周安息日日落与聚会时间" : "Sabbath Sunset & Service Times"} &bull; ${formatDate(b.sabbath_date)}
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:1.2rem;margin-top:0.35rem;font-size:0.93rem;">
              <span><strong>${zh ? "周五日落" : "Friday Sunset"}:</strong> ${esc(b.friday_sunset)}</span>
              <span><strong>${zh ? "安息日日落" : "Sabbath Sunset"}:</strong> ${esc(b.sabbath_sunset)}</span>
              <span><strong>${zh ? "安息日学" : "Sabbath School"}:</strong> ${esc(b.sabbath_school_time)}</span>
              <span><strong>${zh ? "证道崇拜" : "Divine Worship"}:</strong> ${esc(b.worship_time)}</span>
            </div>
          </div>
          ${canManage ? `<button class="btn btn-sm" id="edit-bulletin-btn">✎ ${zh ? "编辑本周程序单" : "Edit Bulletin"}</button>` : ""}
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <span class="badge badge-green">${zh ? "本周安息日程序单" : "Weekly Sabbath Bulletin"} &bull; ${formatDate(b.sabbath_date)}</span>
              <h2 class="serif" style="font-size:1.5rem;margin-top:0.45rem;">“${esc(b.sermon_title)}”</h2>
              <div style="font-size:0.88rem;color:var(--text-secondary);margin-top:0.25rem;">
                🎙️ <strong>${esc(b.speaker)}</strong> ${b.scripture_reading ? `&bull; 📖 ${esc(b.scripture_reading)}` : ""}
              </div>
            </div>
            ${b.sermon_link ? `<a href="${esc(b.sermon_link)}" target="_blank" rel="noopener" class="btn btn-primary btn-sm">▶ ${zh ? "观看/收听讲道" : "Watch / Listen"}</a>` : ""}
          </div>

          <div class="grid-2" style="margin-top:0.75rem;">
            <div style="background:var(--surface-subtle);border:1px solid var(--border);border-radius:12px;padding:1rem 1.15rem;">
              <div style="font-size:0.75rem;font-weight:700;text-transform:uppercase;color:var(--text-muted);margin-bottom:0.45rem;">${zh ? "崇拜程序" : "Order of Worship"}</div>
              <div style="white-space:pre-line;font-size:0.91rem;color:var(--text-secondary);line-height:1.65;">${esc(b.order_of_worship)}</div>
            </div>
            <div style="display:flex;flex-direction:column;gap:0.75rem;">
              <div style="background:#FBF7EE;border:1px solid #EAE0CD;border-radius:12px;padding:1rem 1.15rem;">
                <div style="font-size:0.75rem;font-weight:700;text-transform:uppercase;color:var(--accent-personal);margin-bottom:0.45rem;">${zh ? "本周赞美诗" : "Hymns & Scripture"}</div>
                <div style="font-size:0.9rem;">🎵 <strong>${zh ? "开会诗" : "Opening Hymn"}:</strong> ${esc(b.opening_hymn || "—")}</div>
                <div style="font-size:0.9rem;margin-top:0.35rem;">🎵 <strong>${zh ? "散会诗" : "Closing Hymn"}:</strong> ${esc(b.closing_hymn || "—")}</div>
                <div style="font-size:0.9rem;margin-top:0.35rem;">📜 <strong>${zh ? "主题经文" : "Key Scripture"}:</strong> ${esc(b.scripture_reading || "—")}</div>
              </div>
              <div style="background:var(--accent-public-soft);border:1px solid #C8E2D8;border-radius:12px;padding:1rem 1.15rem;">
                <div style="font-size:0.86rem;color:var(--accent-public);font-weight:600;margin-bottom:0.35rem;">👋 ${zh ? "第一次来到我们教会吗？" : "Visiting with us today?"}</div>
                <p style="font-size:0.84rem;color:var(--text-secondary);margin:0 0 0.6rem;">${zh ? "填写电子迎宾卡，让我们有机会为您祷告并安排爱宴接待。" : "Fill out our quick digital Connect Card so our church family can welcome you."}</p>
                <button class="btn btn-primary btn-sm" id="sabbath-connect-btn">${esc(t("btn_connect_card"))}</button>
              </div>
            </div>
          </div>
        </div>
      ` : `<div class="empty-state">${zh ? "暂未发布本周安息日程序单。" : "No Sabbath bulletin published yet."}</div>`}

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="serif" style="font-size:1.22rem;">🎙️ ${zh ? "往期讲道回顾" : "Recent Sermons & Messages"}</h3>
            <span style="font-size:0.82rem;color:var(--text-muted);">${zh ? "重温讲道经文摘要与音视频链接" : "Revisit past Sabbath sermons, scripture passages, and media links"}</span>
          </div>
          ${canManage ? `<button class="btn btn-primary btn-sm" id="add-sermon-btn">+ ${zh ? "添加讲道" : "Add Sermon"}</button>` : ""}
        </div>

        <div class="grid-3">
          ${sermons.map((s) => `
            <article class="card" style="background:var(--surface-subtle);display:flex;flex-direction:column;gap:0.45rem;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:0.4rem;">
                <span class="badge badge-green">${formatDate(s.sermon_date)}</span>
                ${s.series ? `<span class="badge">${esc(s.series)}</span>` : ""}
              </div>
              <h4 class="serif" style="font-size:1.06rem;">${esc(s.title)}</h4>
              <div style="font-size:0.82rem;color:var(--text-muted);">🎙️ ${esc(s.speaker)} ${s.scripture ? `&bull; 📖 ${esc(s.scripture)}` : ""}</div>
              ${s.summary ? `<p style="font-size:0.85rem;color:var(--text-secondary);margin:0;">${esc(s.summary)}</p>` : ""}
              <div style="display:flex;align-items:center;justify-content:space-between;margin-top:auto;padding-top:0.55rem;">
                ${s.media_url ? `<a href="${esc(s.media_url)}" target="_blank" rel="noopener" class="btn btn-sm">▶ ${zh ? "观看/收听" : "Listen"}</a>` : `<span></span>`}
                ${canManage ? `<button class="btn btn-sm btn-danger del-sermon" data-id="${s.id}">&times;</button>` : ""}
              </div>
            </article>
          `).join("")}
        </div>
      </div>
    </div>
  `;

  container.querySelector("#sabbath-connect-btn")?.addEventListener("click", () => showConnectCardModal());
  container.querySelector("#edit-bulletin-btn")?.addEventListener("click", () => showBulletinModal(b, reload));
  container.querySelector("#add-sermon-btn")?.addEventListener("click", () => showSermonModal(reload));
  container.querySelectorAll(".del-sermon").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm(zh ? "删除这篇讲道记录？" : "Delete this sermon entry?")) return;
      await api(`/api/sermons/${btn.dataset.id}`, { method: "DELETE" });
      toast(zh ? "讲道已删除" : "Sermon removed");
      reload();
    });
  });
}

function showBulletinModal(existing, onDone) {
  openModal(
    "Edit Weekly Sabbath Bulletin",
    `
      <form id="bul-form">
        <div class="form-row">
          <div class="form-group"><label>Sabbath Date</label><input type="date" class="form-control" name="sabbath_date" required value="${esc(existing?.sabbath_date || todayISO())}" /></div>
          <div class="form-group"><label>Speaker</label><input class="form-control" name="speaker" required value="${esc(existing?.speaker || "Pastor Chris Guo")}" /></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Friday Sunset</label><input class="form-control" name="friday_sunset" value="${esc(existing?.friday_sunset || "19:54")}" /></div>
          <div class="form-group"><label>Sabbath Sunset</label><input class="form-control" name="sabbath_sunset" value="${esc(existing?.sabbath_sunset || "19:55")}" /></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Sabbath School Time</label><input class="form-control" name="sabbath_school_time" value="${esc(existing?.sabbath_school_time || "09:30")}" /></div>
          <div class="form-group"><label>Divine Worship Time</label><input class="form-control" name="worship_time" value="${esc(existing?.worship_time || "11:00")}" /></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Sermon Title</label><input class="form-control" name="sermon_title" required value="${esc(existing?.sermon_title || "")}" /></div>
          <div class="form-group"><label>Scripture Reading</label><input class="form-control" name="scripture_reading" value="${esc(existing?.scripture_reading || "")}" /></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Opening Hymn</label><input class="form-control" name="opening_hymn" value="${esc(existing?.opening_hymn || "")}" /></div>
          <div class="form-group"><label>Closing Hymn</label><input class="form-control" name="closing_hymn" value="${esc(existing?.closing_hymn || "")}" /></div>
        </div>
        <div class="form-group"><label>Livestream / Sermon Link</label><input class="form-control" name="sermon_link" value="${esc(existing?.sermon_link || "")}" /></div>
        <div class="form-group"><label>Order of Worship</label><textarea class="form-control" name="order_of_worship" rows="5">${esc(existing?.order_of_worship || "")}</textarea></div>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">Cancel</button>
          <button type="submit" class="btn btn-primary">Save Bulletin</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelector("#bul-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = Object.fromEntries(new FormData(e.target).entries());
        try {
          await api("/api/sabbath/bulletin", { method: "PUT", body: JSON.stringify(payload) });
          toast("Sabbath bulletin updated!");
          closeModal();
          onDone();
        } catch (err) {
          toast(err.message, "error");
        }
      });
    }
  );
}

function showSermonModal(onDone) {
  openModal(
    "Add Sermon to Archive",
    `
      <form id="serm-form">
        <div class="form-group"><label>Sermon Title</label><input class="form-control" name="title" required /></div>
        <div class="form-row">
          <div class="form-group"><label>Date</label><input type="date" class="form-control" name="sermon_date" value="${todayISO()}" /></div>
          <div class="form-group"><label>Speaker</label><input class="form-control" name="speaker" value="${esc(state.user?.name || "Pastor Chris Guo")}" /></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Scripture Passage</label><input class="form-control" name="scripture" /></div>
          <div class="form-group"><label>Series Name</label><input class="form-control" name="series" /></div>
        </div>
        <div class="form-group"><label>YouTube / Audio Link</label><input class="form-control" name="media_url" placeholder="https://youtube.com/..." /></div>
        <div class="form-group"><label>Summary / Takeaway</label><textarea class="form-control" name="summary" rows="3"></textarea></div>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">Cancel</button>
          <button type="submit" class="btn btn-primary">Save Sermon</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelector("#serm-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = Object.fromEntries(new FormData(e.target).entries());
        try {
          await api("/api/sermons", { method: "POST", body: JSON.stringify(payload) });
          toast("Sermon added to archive!");
          closeModal();
          onDone();
        } catch (err) {
          toast(err.message, "error");
        }
      });
    }
  );
}

function renderAnnouncementsTab(container, announcements, canManage, reload, extraCtx = {}) {
  const zh = getLang() === "zh";
  const categories = ["All", "Sabbath", "Ministry", "Prayer", "Youth", "General"];
  const catLabel = (c) => (!zh ? c : ({ All: "全部", Sabbath: "安息日", Ministry: "事工", Prayer: "祷告", Youth: "青年", General: "综合" }[c] || c));
  const filtered = annCategory === "All" ? announcements : announcements.filter((a) => a.category === annCategory);

  container.innerHTML = `
    <div class="toolbar" style="margin-bottom:1.1rem;">
      <div class="pill-bar">
        ${categories.map((c) => `
          <button class="pill-btn ${annCategory === c ? "active" : ""}" data-cat="${c}">${catLabel(c)}</button>
        `).join("")}
      </div>
      ${canManage ? `
        <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
          <button class="btn btn-sm" id="ann-export-ppt-btn">${SVG.slides} ${zh ? "导出 PPT / 教会放映" : "Export to PPT"}</button>
          <button class="btn btn-primary btn-sm" id="ann-add-inline">${esc(t("btn_announcement"))}</button>
        </div>
      ` : ""}
    </div>

    <div style="display:flex;flex-direction:column;gap:1rem;">
      ${filtered.length === 0 ? `<div class="empty-state">${zh ? "该分类下暂无公告。" : "No announcements in this category yet."}</div>` : filtered.map((a) => `
        <article class="card announcement-card ${a.pinned ? "pinned" : ""}">
          <div class="card-header" style="margin-bottom:0.4rem;">
            <div>
              <div class="announcement-meta">
                ${a.pinned ? `<span class="badge badge-amber">📌 ${zh ? "置顶公告" : "Pinned Notice"}</span>` : ""}
                <span class="badge badge-green">${esc(catLabel(a.category))}</span>
                <span>${zh ? "发布人" : "Posted by"} ${esc(a.author_name)}</span>
                <span>&bull; ${formatDate(a.created_at)}</span>
              </div>
              <h3 class="serif" style="font-size:1.22rem;">${esc(a.title)}</h3>
            </div>
            <div style="display:flex;gap:0.4rem;flex-wrap:wrap;">
              <button class="btn btn-sm share-ann" data-id="${a.id}">${esc(t("btn_share"))}</button>
              ${canManage ? `<button class="btn btn-sm edit-ann" data-id="${a.id}">${zh ? "编辑" : "Edit"}</button>` : ""}
              ${canManage ? `<button class="btn btn-sm btn-danger del-ann" data-id="${a.id}">${zh ? "删除" : "Delete"}</button>` : ""}
            </div>
          </div>
          <p class="announcement-body">${esc(a.body)}</p>
          ${a.image_path ? `<div class="ann-poster-wrap ann-tab-poster" data-id="${a.id}"><img src="${esc(a.image_path)}" alt="${esc(a.title)}" loading="lazy" /></div>` : ""}
        </article>
      `).join("")}
    </div>
  `;

  container.querySelectorAll(".pill-btn").forEach((b) => {
    b.addEventListener("click", () => {
      annCategory = b.dataset.cat;
      renderAnnouncementsTab(container, announcements, canManage, reload);
    });
  });

  container.querySelector("#ann-export-ppt-btn")?.addEventListener("click", () =>
    showExportPptModal({ announcements, ...extraCtx })
  );
  container.querySelector("#ann-add-inline")?.addEventListener("click", () => showAnnouncementModal(null, reload));
  container.querySelectorAll(".share-ann").forEach((b) => {
    b.addEventListener("click", () => {
      const a = announcements.find((x) => x.id === Number(b.dataset.id));
      if (a) shareText(a.title, a.body);
    });
  });
  container.querySelectorAll(".ann-tab-poster").forEach((w) => {
    w.addEventListener("click", () => {
      const a = announcements.find((x) => x.id === Number(w.dataset.id));
      if (a && a.image_path) {
        openLightbox({ title: a.title, event_name: a.category, event_date: a.created_at, caption: a.body, file_path: a.image_path, uploaded_by: a.author_name });
      }
    });
  });
  container.querySelectorAll(".edit-ann").forEach((b) => {
    b.addEventListener("click", () => {
      const item = announcements.find((x) => x.id === Number(b.dataset.id));
      showAnnouncementModal(item, reload);
    });
  });
  container.querySelectorAll(".del-ann").forEach((b) => {
    b.addEventListener("click", async () => {
      if (!confirm(zh ? "确定删除这条公告？" : "Delete this announcement?")) return;
      await api(`/api/announcements/${b.dataset.id}`, { method: "DELETE" });
      toast(zh ? "公告已删除" : "Announcement deleted");
      reload();
    });
  });
}

function showExportPptModal({ announcements = [], sabbathData = {}, events = [], visitInfo = {} }) {
  const zh = getLang() === "zh";
  openModal(
    zh ? `导出教会公告 PPT — ${state.congregationMeta.full_name}` : `Export Announcements to PowerPoint (.pptx) — ${state.congregationMeta.full_name}`,
    `
      <form id="ppt-export-form">
        <p style="color:var(--text-secondary);font-size:0.89rem;">
          ${zh
            ? "自动生成 16:9 宽屏教会投影 PowerPoint 文件（支持 PowerPoint、Keynote、Google Slides 与 ProPresenter），或直接全屏循环播放。"
            : "Generate a 16:9 widescreen church projection PowerPoint deck styled for this congregation — or launch full-screen presentation mode right here."}
        </p>

        <div class="form-group">
          <label>${zh ? "选择要包含的公告幻灯片" : "Select Announcements to Include"}</label>
          <div style="max-height:175px;overflow-y:auto;border:1px solid var(--border);border-radius:10px;padding:0.55rem 0.75rem;background:var(--surface-subtle);">
            ${announcements.length === 0 ? `<div style="color:var(--text-muted);font-size:0.85rem;">No announcements available.</div>` : announcements.map((a) => `
              <label class="checkbox-row" style="padding:0.2rem 0;">
                <input type="checkbox" name="ann_id" value="${a.id}" checked />
                <span><strong>${esc(a.title)}</strong> <small style="color:var(--text-muted);">(${esc(a.category)})</small></span>
              </label>
            `).join("")}
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "附加幻灯片" : "Extra Church Slides"}</label>
            <label class="checkbox-row"><input type="checkbox" name="include_cover" checked /> ${zh ? "欢迎封面 & 本周安息日信息" : "Welcome & This Sabbath Cover"}</label>
            <label class="checkbox-row"><input type="checkbox" name="include_events" checked /> ${zh ? "近期教会日历预告页" : "Upcoming Calendar Events"}</label>
            <label class="checkbox-row"><input type="checkbox" name="include_closing" checked /> ${zh ? "安息日平安 & 线上奉献尾页" : "Happy Sabbath & eGiving Closing"}</label>
            <label class="checkbox-row"><input type="checkbox" name="include_qr" checked /> ${zh ? "在尾页嵌入本堂二维码（供会众扫码）" : "Embed Scannable QR Code on Closing Slide"}</label>
          </div>
          <div class="form-group">
            <label>${zh ? "自动切换间隔（会前循环播放）" : "Auto-Advance Loop Timing"}</label>
            <select class="form-control" name="auto_advance_sec">
              <option value="8" selected>${zh ? "每 8 秒自动切换（推荐）" : "Every 8 seconds (Recommended)"}</option>
              <option value="6">${zh ? "每 6 秒自动切换" : "Every 6 seconds"}</option>
              <option value="12">${zh ? "每 12 秒自动切换" : "Every 12 seconds"}</option>
              <option value="0">${zh ? "仅手动点击翻页" : "Manual click only"}</option>
            </select>
            <span style="font-size:0.76rem;color:var(--text-muted);margin-top:0.3rem;">${zh ? "写入 PowerPoint 原生自动翻页定时，点击放映即可自动循环。" : "Saved directly into PowerPoint's native slide transitions."}</span>
          </div>
        </div>

        <div class="modal-footer" style="justify-content:space-between;flex-wrap:wrap;">
          <button type="button" class="btn" id="ppt-present-now">▶ ${zh ? "立即全屏放映" : "Present Full-Screen"}</button>
          <div style="display:flex;gap:0.5rem;">
            <button type="button" class="btn" id="cancel-m">${zh ? "取消" : "Cancel"}</button>
            <button type="submit" class="btn btn-cong">📥 ${zh ? "下载 PowerPoint (.pptx)" : "Download .pptx"}</button>
          </div>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      const getOpts = () => {
        const fd = new FormData(box.querySelector("#ppt-export-form"));
        return {
          announcement_ids: fd.getAll("ann_id").map(Number),
          include_cover: fd.get("include_cover") === "on",
          include_events: fd.get("include_events") === "on",
          include_closing: fd.get("include_closing") === "on",
          include_qr: fd.get("include_qr") === "on",
          base_origin: window.location.origin,
          auto_advance_sec: Number(fd.get("auto_advance_sec") || 0),
        };
      };

      box.querySelector("#ppt-present-now").addEventListener("click", () => {
        const opts = getOpts();
        const chosen = announcements.filter((a) => opts.announcement_ids.includes(a.id));
        closeModal();
        launchProjectorSlideshow({
          announcements: chosen,
          bulletin: sabbathData.bulletin,
          events,
          visitInfo,
          ...opts,
        });
      });

      box.querySelector("#ppt-export-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const opts = getOpts();
        try {
          const res = await fetch("/api/export/announcements-pptx", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-Congregation": state.congregation || "west",
              ...(state.authToken ? { "X-Auth-Token": state.authToken } : {}),
            },
            body: JSON.stringify(opts),
          });
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || "Failed to generate PowerPoint file");
          }
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `gateway_${state.congregation}_announcements_${todayISO()}.pptx`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1500);
          toast(zh ? "PowerPoint (.pptx) 已生成并开始下载！" : "PowerPoint (.pptx) deck downloaded!");
          closeModal();
        } catch (err) {
          toast(err.message, "error");
        }
      });
    }
  );
}

function launchProjectorSlideshow({ announcements, bulletin, events, visitInfo, include_cover, include_events, include_closing, include_qr = true, auto_advance_sec }) {
  const congName = state.congregationMeta.full_name;
  const congDirectUrl = `${window.location.origin}/?cong=${state.congregation}`;
  const slides = [];

  if (include_cover) {
    slides.push(`
      <div class="proj-slide-dark">
        <div>
          <span class="badge badge-amber" style="font-size:0.85rem;padding:0.35rem 0.9rem;">GATEWAY ADVENTIST CENTER</span>
        </div>
        <div>
          <h1 class="serif" style="color:#fff;font-size:clamp(2rem,4vw,3.6rem);line-height:1.12;margin-bottom:0.6rem;">Welcome to ${esc(congName)}</h1>
          <div style="font-size:clamp(1.05rem,1.8vw,1.5rem);opacity:0.9;">Church Family Announcements & Upcoming Life</div>
          ${bulletin ? `
            <div style="margin-top:1.8rem;padding-top:1.2rem;border-top:1px solid rgba(255,255,255,0.22);">
              <div style="font-size:0.9rem;letter-spacing:0.08em;text-transform:uppercase;color:#F4D39B;font-weight:700;">THIS SABBATH &bull; ${formatDate(bulletin.sabbath_date)}</div>
              <div class="serif" style="font-size:clamp(1.2rem,2.1vw,1.85rem);margin-top:0.3rem;">“${esc(bulletin.sermon_title)}” — ${esc(bulletin.speaker)}</div>
              <div style="font-size:1rem;opacity:0.85;margin-top:0.35rem;">Sabbath School ${esc(bulletin.sabbath_school_time)} &bull; Worship ${esc(bulletin.worship_time)} &bull; Friday Sunset ${esc(bulletin.friday_sunset)}</div>
            </div>
          ` : ""}
        </div>
        <div style="font-size:0.95rem;opacity:0.8;">${esc(congName)} &bull; Happy Sabbath! We are glad you are here.</div>
      </div>
    `);
  }

  announcements.forEach((a, idx) => {
    slides.push(`
      <div class="proj-slide-light">
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <span class="badge" style="background:var(--cong-accent);color:#fff;font-size:0.85rem;padding:0.32rem 0.9rem;">${esc(a.category).toUpperCase()}${a.pinned ? " • PINNED" : ""}</span>
          <strong style="color:var(--cong-accent);letter-spacing:0.06em;font-size:0.9rem;">${esc(congName).toUpperCase()}</strong>
        </div>
        <div style="flex:1;display:grid;grid-template-columns:${a.image_path ? "1.15fr 0.85fr" : "1fr"};gap:1.5rem;align-items:center;margin:1rem 0;">
          <div style="display:flex;flex-direction:column;gap:0.9rem;">
            <h2 class="serif" style="font-size:clamp(1.6rem,3.1vw,2.8rem);line-height:1.18;">${esc(a.title)}</h2>
            <div style="width:110px;height:4px;background:#C4843D;border-radius:999px;"></div>
            <div style="background:#fff;border:1px solid #E6DFD3;border-radius:14px;padding:1.25rem 1.5rem;font-size:clamp(1rem,1.6vw,1.38rem);line-height:1.58;color:#2A312C;white-space:pre-line;">${esc(a.body)}</div>
          </div>
          ${a.image_path ? `<div style="border-radius:14px;overflow:hidden;border:2px solid #E6DFD3;max-height:56vh;"><img src="${esc(a.image_path)}" alt="${esc(a.title)}" style="width:100%;height:100%;object-fit:cover;display:block;" /></div>` : ""}
        </div>
        <div style="font-size:0.85rem;color:#7F8781;border-top:1px solid #E6DFD3;padding-top:0.65rem;">
          Gateway Adventist Center &bull; ${esc(congName)} &bull; Announcement ${idx + 1} of ${announcements.length}
        </div>
      </div>
    `);
  });

  if (include_events && events.length > 0) {
    slides.push(`
      <div class="proj-slide-light">
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <span class="badge badge-amber" style="font-size:0.85rem;padding:0.32rem 0.9rem;">CHURCH CALENDAR</span>
          <strong style="color:var(--cong-accent);font-size:0.9rem;">${esc(congName).toUpperCase()}</strong>
        </div>
        <div style="flex:1;display:flex;flex-direction:column;justify-content:center;gap:0.8rem;">
          <h2 class="serif" style="font-size:clamp(1.7rem,3vw,2.6rem);">Upcoming at ${esc(congName)}</h2>
          <div style="background:#fff;border:1px solid #E6DFD3;border-radius:14px;padding:1.2rem 1.6rem;display:flex;flex-direction:column;gap:0.75rem;">
            ${events.slice(0, 5).map((ev) => `
              <div style="display:flex;align-items:baseline;justify-content:space-between;gap:1rem;border-bottom:1px solid #F0ECE3;padding-bottom:0.5rem;">
                <strong class="serif" style="font-size:clamp(1rem,1.6vw,1.35rem);">${esc(ev.title)}</strong>
                <span style="font-size:0.95rem;color:#545D57;white-space:nowrap;">${formatDate(ev.event_date)} &bull; ${esc(ev.start_time)} &bull; ${esc(ev.location)}</span>
              </div>
            `).join("")}
          </div>
        </div>
        <div style="font-size:0.85rem;color:#7F8781;">Gateway Adventist Center &bull; ${esc(congName)}</div>
      </div>
    `);
  }

  if (include_closing) {
    slides.push(`
      <div class="proj-slide-dark" style="display:grid;grid-template-columns:${include_qr ? "1.35fr 0.75fr" : "1fr"};align-items:center;gap:2rem;border-left:none;border-top:12px solid #C4843D;">
        <div style="display:flex;flex-direction:column;gap:0.95rem;${include_qr ? "" : "align-items:center;text-align:center;"}">
          <h1 class="serif" style="color:#fff;font-size:clamp(2.2rem,4.2vw,3.8rem);">Happy Sabbath!</h1>
          <div style="font-size:clamp(1.1rem,1.8vw,1.5rem);opacity:0.92;">Thank you for worshipping with ${esc(congName)}</div>
          <div style="width:120px;height:4px;background:#C4843D;border-radius:999px;"></div>
          <div style="font-size:1.12rem;opacity:0.92;">${esc((visitInfo || {}).service_times || "")}</div>
          <div style="font-size:1rem;opacity:0.8;">${esc((visitInfo || {}).address || "")}</div>
          <div style="font-size:1.08rem;color:#F4D39B;font-weight:700;">Give Online: ${esc((visitInfo || {}).egiving_url || "https://egiving.org.au")}</div>
        </div>
        ${include_qr ? `
          <div style="background:#fff;color:#1E2420;border-radius:16px;padding:1.25rem;text-align:center;box-shadow:0 16px 36px rgba(0,0,0,0.3);">
            <img src="/api/qr?url=${encodeURIComponent(congDirectUrl)}&format=svg" alt="Scan QR" style="width:190px;height:190px;display:block;margin:0 auto 0.65rem;" />
            <div style="font-size:0.85rem;font-weight:800;letter-spacing:0.06em;color:var(--cong-accent);">SCAN TO CONNECT</div>
            <div style="font-size:0.78rem;color:#545D57;margin-top:2px;">Bulletin • Prayer • Connect Card</div>
          </div>
        ` : ""}
      </div>
    `);
  }

  if (slides.length === 0) return;

  let curIdx = 0;
  let playing = auto_advance_sec > 0;
  let timer = null;

  const overlay = document.createElement("div");
  overlay.className = "projector-overlay";
  overlay.innerHTML = `
    <div class="projector-stage" id="proj-stage"></div>
    <div class="proj-controls">
      <button class="btn btn-sm" id="proj-prev">&larr; Prev</button>
      <span id="proj-counter" style="font-size:0.88rem;min-width:65px;text-align:center;"></span>
      <button class="btn btn-sm" id="proj-next">Next &rarr;</button>
      <button class="btn btn-sm" id="proj-play">${playing ? "⏸ Pause Loop" : "▶ Auto-Loop"}</button>
      <button class="btn btn-sm" id="proj-fs">⛶ Fullscreen</button>
      <button class="btn btn-sm" id="proj-exit">✕ Exit</button>
    </div>
  `;
  document.body.appendChild(overlay);

  const stage = overlay.querySelector("#proj-stage");
  const counter = overlay.querySelector("#proj-counter");
  const playBtn = overlay.querySelector("#proj-play");

  const renderSlide = () => {
    stage.innerHTML = slides[curIdx];
    counter.textContent = `${curIdx + 1} / ${slides.length}`;
  };

  const resetTimer = () => {
    if (timer) clearInterval(timer);
    timer = null;
    if (playing) {
      const sec = auto_advance_sec > 0 ? auto_advance_sec : 8;
      timer = setInterval(() => {
        curIdx = (curIdx + 1) % slides.length;
        renderSlide();
      }, sec * 1000);
    }
  };

  const cleanup = () => {
    if (timer) clearInterval(timer);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    document.removeEventListener("keydown", onKey);
    overlay.remove();
  };

  const onKey = (e) => {
    if (e.key === "Escape") cleanup();
    else if (e.key === "ArrowRight" || e.key === " ") { curIdx = (curIdx + 1) % slides.length; renderSlide(); }
    else if (e.key === "ArrowLeft") { curIdx = (curIdx - 1 + slides.length) % slides.length; renderSlide(); }
  };
  document.addEventListener("keydown", onKey);

  overlay.querySelector("#proj-prev").addEventListener("click", () => { curIdx = (curIdx - 1 + slides.length) % slides.length; renderSlide(); });
  overlay.querySelector("#proj-next").addEventListener("click", () => { curIdx = (curIdx + 1) % slides.length; renderSlide(); });
  playBtn.addEventListener("click", () => {
    playing = !playing;
    playBtn.textContent = playing ? "⏸ Pause Loop" : "▶ Auto-Loop";
    resetTimer();
  });
  overlay.querySelector("#proj-fs").addEventListener("click", () => {
    if (!document.fullscreenElement) overlay.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.().catch(() => {});
  });
  overlay.querySelector("#proj-exit").addEventListener("click", cleanup);

  renderSlide();
  resetTimer();
}

function showQrPostersModal() {
  const zh = getLang() === "zh";
  const origin = window.location.origin;
  const cong = state.congregation;
  const congName = state.congregationMeta.full_name;

  const links = [
    {
      title: zh ? `${congName} 公共首页` : `${congName} Home`,
      sub: zh ? "公告、程序单、日历与活动照片" : "Announcements, bulletin, calendar & photos",
      url: `${origin}/?cong=${cong}`,
    },
    {
      title: zh ? "新访客电子迎宾卡" : "Digital Connect Card",
      sub: zh ? "扫码直接打开欢迎登记表" : "Opens Connect Card directly on phone",
      url: `${origin}/?cong=${cong}&action=connect`,
    },
    {
      title: zh ? "提交公共代祷" : "Share a Prayer Request",
      sub: zh ? "扫码直接提交教会代祷墙" : "Opens Prayer Request form directly",
      url: `${origin}/?cong=${cong}&action=prayer`,
    },
  ];

  openModal(
    zh ? `堂会直达链接与可打印扫码海报 — ${congName}` : `Direct Links & Printable QR Posters — ${congName}`,
    `
      <p style="color:var(--text-secondary);font-size:0.89rem;margin-bottom:1rem;">
        ${zh
          ? `每个堂会都有专属直达网址（<code>/?cong=${esc(cong)}</code>）。可下载高清 SVG 二维码，或点击“打印大厅海报”放置在教会接待台与周报中。`
          : `Share direct congregation links (<code>/?cong=${esc(cong)}</code>) on social media, bulletins, or print clean QR posters for your church lobby.`}
      </p>
      <div class="qr-grid">
        ${links.map((lk, idx) => `
          <div class="qr-card">
            <strong class="serif" style="font-size:0.96rem;">${esc(lk.title)}</strong>
            <img src="/api/qr?url=${encodeURIComponent(lk.url)}&format=svg" alt="${esc(lk.title)} QR" />
            <div style="font-size:0.75rem;color:var(--text-muted);">${esc(lk.sub)}</div>
            <div style="font-size:0.71rem;color:var(--text-secondary);word-break:break-all;background:#fff;padding:0.25rem 0.45rem;border-radius:6px;border:1px solid var(--border);width:100%;">${esc(lk.url)}</div>
            <div style="display:flex;gap:0.35rem;flex-wrap:wrap;justify-content:center;margin-top:0.2rem;">
              <button type="button" class="btn btn-sm copy-qr-url" data-url="${esc(lk.url)}">🔗 ${zh ? "复制链接" : "Copy"}</button>
              <a class="btn btn-sm" href="/api/qr?url=${encodeURIComponent(lk.url)}&format=png" download="gateway_${esc(cong)}_qr_${idx + 1}.png">⬇ PNG</a>
            </div>
          </div>
        `).join("")}
      </div>
      <div class="modal-footer" style="justify-content:space-between;flex-wrap:wrap;">
        <button type="button" class="btn btn-cong" id="print-qr-poster-btn">🖨 ${zh ? "打印教会大厅 QR 海报" : "Print Lobby QR Poster"}</button>
        <button type="button" class="btn" id="cancel-m">${zh ? "关闭" : "Close"}</button>
      </div>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelectorAll(".copy-qr-url").forEach((b) => {
        b.addEventListener("click", async () => {
          try {
            await navigator.clipboard.writeText(b.dataset.url);
            toast(zh ? "直达链接已复制！" : "Direct link copied!");
          } catch {
            toast(b.dataset.url);
          }
        });
      });
      box.querySelector("#print-qr-poster-btn").addEventListener("click", () => {
        const w = window.open("", "_blank", "width=860,height=1040");
        if (!w) {
          toast("Please allow pop-ups to print the QR poster", "error");
          return;
        }
        w.document.write(`<!DOCTYPE html><html><head><title>${esc(congName)} QR Poster</title>
          <style>
            body { font-family: Georgia, serif; background:#FAF8F4; color:#1E2420; padding:44px; text-align:center; }
            .card { background:#fff; border:2px solid #E6DFD3; border-radius:20px; padding:36px; max-width:720px; margin:0 auto; }
            .kicker { font-family: -apple-system, sans-serif; font-size:13px; letter-spacing:2px; font-weight:700; color:#245747; text-transform:uppercase; }
            h1 { font-size:36px; margin:10px 0 6px; }
            p { font-family: -apple-system, sans-serif; color:#545D57; margin:0 0 28px; }
            .grid { display:grid; grid-template-columns:repeat(3,1fr); gap:18px; }
            .box { border:1px solid #E6DFD3; border-radius:14px; padding:16px; background:#FAF8F4; }
            .box img { width:165px; height:165px; background:#fff; padding:6px; border-radius:10px; }
            .box h3 { font-size:16px; margin:10px 0 4px; }
            .box small { font-family:-apple-system, sans-serif; font-size:11px; color:#545D57; }
          </style></head><body>
          <div class="card">
            <div class="kicker">Gateway Adventist Center</div>
            <h1>Welcome to ${esc(congName)}</h1>
            <p>Scan with your phone camera for weekly announcements, prayer requests, or to connect with our church family.</p>
            <div class="grid">
              ${links.map((lk) => `<div class="box"><img src="${origin}/api/qr?url=${encodeURIComponent(lk.url)}&format=svg" /><h3>${esc(lk.title)}</h3><small>${esc(lk.sub)}</small></div>`).join("")}
            </div>
          </div>
          <script>window.onload = () => setTimeout(() => window.print(), 350);<\/script>
          </body></html>`);
        w.document.close();
      });
    }
  );
}

function showTeamMemberModal(existing, onDone) {
  const zh = getLang() === "zh";
  let photoDataUrl = "";
  let removePhoto = false;
  openModal(
    existing ? (zh ? `编辑团队成员 — ${existing.name}` : `Edit Team Member — ${existing.name}`) : (zh ? "添加牧养 / 迎宾团队成员" : "Add Pastoral / Welcome Team Member"),
    `
      <form id="team-form">
        <div class="form-row">
          <div class="form-group"><label>${zh ? "姓名 *" : "Full Name *"}</label><input class="form-control" name="name" required value="${esc(existing?.name || "")}" /></div>
          <div class="form-group"><label>${zh ? "服事头衔 *" : "Role / Title *"}</label><input class="form-control" name="role_title" required value="${esc(existing?.role_title || "")}" placeholder="e.g., Head Elder, Welcome Coordinator" /></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>${zh ? "联系邮箱（选填）" : "Email (optional)"}</label><input type="email" class="form-control" name="email" value="${esc(existing?.email || "")}" /></div>
          <div class="form-group"><label>${zh ? "排序（数字越小越靠前）" : "Display Order"}</label><input type="number" class="form-control" name="sort_order" value="${esc(existing?.sort_order ?? 10)}" /></div>
        </div>
        <div class="form-group"><label>${zh ? "简短介绍 / 欢迎语" : "Short Bio / Warm Greeting"}</label><textarea class="form-control" name="bio" rows="3">${esc(existing?.bio || "")}</textarea></div>
        <div class="form-group">
          <label>${zh ? "头像照片（选填）" : "Profile Photo (optional)"}</label>
          <input type="file" accept="image/*" class="form-control" id="team-photo-input" />
          <div id="team-photo-preview-wrap" style="margin-top:0.55rem;${existing?.photo_path ? "display:flex;align-items:center;gap:0.75rem;" : "display:none;"}">
            <img id="team-photo-preview" src="${esc(existing?.photo_path || "")}" style="width:60px;height:60px;border-radius:50%;object-fit:cover;border:1px solid var(--border);" />
            ${existing?.photo_path ? `<button type="button" class="btn btn-sm btn-danger" id="team-rm-photo">Remove Photo</button>` : ""}
          </div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">${zh ? "取消" : "Cancel"}</button>
          <button type="submit" class="btn btn-cong">${existing ? (zh ? "保存修改" : "Save Changes") : (zh ? "添加到团队" : "Add to Team")}</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      const inp = box.querySelector("#team-photo-input");
      const wrap = box.querySelector("#team-photo-preview-wrap");
      const img = box.querySelector("#team-photo-preview");
      inp.addEventListener("change", () => {
        const f = inp.files[0];
        if (!f) return;
        const r = new FileReader();
        r.onload = () => {
          photoDataUrl = r.result;
          removePhoto = false;
          img.src = photoDataUrl;
          wrap.style.display = "flex";
        };
        r.readAsDataURL(f);
      });
      box.querySelector("#team-rm-photo")?.addEventListener("click", () => {
        removePhoto = true;
        photoDataUrl = "";
        wrap.style.display = "none";
      });
      box.querySelector("#team-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const payload = {
          name: fd.get("name"),
          role_title: fd.get("role_title"),
          email: fd.get("email"),
          sort_order: Number(fd.get("sort_order") || 10),
          bio: fd.get("bio"),
          ...(photoDataUrl ? { photo_data: photoDataUrl } : {}),
          ...(removePhoto ? { remove_photo: true } : {}),
        };
        try {
          if (existing) {
            await api(`/api/team/${existing.id}`, { method: "PUT", body: JSON.stringify(payload) });
            toast("Team member updated");
          } else {
            await api("/api/team", { method: "POST", body: JSON.stringify(payload) });
            toast("Team member added!");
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

function showAnnouncementModal(existing, onDone) {
  const isPastor = hasAnyRole("pastor", "elder");
  const zh = getLang() === "zh";
  let imageDataUrl = "";
  let removeImage = false;
  openModal(
    existing ? (zh ? "编辑公告" : "Edit Announcement") : (zh ? "发布教会公告" : "New Church Announcement"),
    `
      <form id="ann-form">
        <div class="form-group">
          <label>${zh ? "公告标题" : "Title"}</label>
          <input class="form-control" name="title" required value="${esc(existing?.title || "")}" />
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "分类" : "Category"}</label>
            <select class="form-control" name="category">
              ${["Sabbath", "Ministry", "Prayer", "Youth", "General"].map((c) => `
                <option value="${c}" ${existing?.category === c ? "selected" : ""}>${c}</option>
              `).join("")}
            </select>
          </div>
          <div class="form-group" style="justify-content:flex-end;">
            <label class="checkbox-row" style="margin-top:1.5rem;">
              <input type="checkbox" name="pinned" ${existing?.pinned ? "checked" : ""} />
              ${zh ? "置顶显示" : "Pin to top of Public Place"}
            </label>
          </div>
        </div>
        <div class="form-group">
          <label>${zh ? "公告详情" : "Announcement Details"}</label>
          <textarea class="form-control" name="body" rows="4" required>${esc(existing?.body || "")}</textarea>
        </div>
        <div class="form-group">
          <label>${zh ? "公告海报 / 活动宣传图（选填 — 自动同步至导出 PPT）" : "Announcement Poster / Flier Image (optional — auto-embeds into exported PPT)"}</label>
          <input type="file" accept="image/*" class="form-control" id="ann-img-input" />
          <div id="ann-img-wrap" style="margin-top:0.55rem;${existing?.image_path ? "" : "display:none;"}">
            <img id="ann-img-preview" src="${esc(existing?.image_path || "")}" style="width:100%;max-height:160px;object-fit:cover;border-radius:10px;border:1px solid var(--border);" />
            ${existing?.image_path ? `<button type="button" class="btn btn-sm btn-danger" id="ann-rm-img" style="margin-top:0.4rem;">Remove Poster</button>` : ""}
          </div>
        </div>
        ${!existing && isPastor ? `
          <div style="background:var(--accent-pastoral-soft);border:1px solid #D9CBE5;border-radius:10px;padding:0.7rem 0.9rem;">
            <label class="checkbox-row" style="margin:0;">
              <input type="checkbox" name="broadcast_all" />
              <strong>🌐 ${zh ? "四堂联合发布：" : "Gateway-Wide Broadcast:"}</strong> ${zh ? "同步发布至 West、City、East、Lighthouse 全部四堂" : "Publish to all 4 congregations (West, City, East & Lighthouse)"}
            </label>
          </div>
        ` : ""}
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">${zh ? "取消" : "Cancel"}</button>
          <button type="submit" class="btn btn-primary">${existing ? (zh ? "保存修改" : "Save Changes") : (zh ? "发布公告" : "Publish Announcement")}</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      const inp = box.querySelector("#ann-img-input");
      const wrap = box.querySelector("#ann-img-wrap");
      const prev = box.querySelector("#ann-img-preview");
      inp.addEventListener("change", () => {
        const f = inp.files[0];
        if (!f) return;
        const r = new FileReader();
        r.onload = () => {
          imageDataUrl = r.result;
          removeImage = false;
          prev.src = imageDataUrl;
          wrap.style.display = "block";
        };
        r.readAsDataURL(f);
      });
      box.querySelector("#ann-rm-img")?.addEventListener("click", () => {
        removeImage = true;
        imageDataUrl = "";
        wrap.style.display = "none";
      });
      box.querySelector("#ann-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const broadcast = fd.get("broadcast_all") === "on";
        const payload = {
          title: fd.get("title"),
          category: fd.get("category"),
          pinned: fd.get("pinned") === "on",
          body: fd.get("body"),
          broadcast_all: broadcast,
          ...(imageDataUrl ? { image_data: imageDataUrl } : {}),
          ...(removeImage ? { remove_image: true } : {}),
        };
        try {
          if (existing) {
            await api(`/api/announcements/${existing.id}`, { method: "PUT", body: JSON.stringify(payload) });
            toast("Announcement updated");
          } else {
            await api("/api/announcements", { method: "POST", body: JSON.stringify(payload) });
            toast(broadcast ? "Published to all 4 congregations!" : "Announcement published");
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

function renderCalendarTab(container, events, canManage, reload) {
  const zh = getLang() === "zh";
  const calCategories = ["All", "Sabbath", "Prayer", "Fellowship", "Outreach", "Youth", "Leadership"];
  const q = calSearch.trim().toLowerCase();
  const filteredEvents = events.filter((ev) => {
    if (calCategory !== "All" && ev.category !== calCategory) return false;
    if (!q) return true;
    return [ev.title, ev.location, ev.category, ev.description].join(" ").toLowerCase().includes(q);
  });

  const monthNames = zh
    ? ["一月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "十一月", "十二月"]
    : ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const firstDay = new Date(calYear, calMonth, 1);
  const startDow = firstDay.getDay();
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const prevMonthDays = new Date(calYear, calMonth, 0).getDate();

  const eventsByDate = {};
  filteredEvents.forEach((ev) => {
    if (!eventsByDate[ev.event_date]) eventsByDate[ev.event_date] = [];
    eventsByDate[ev.event_date].push(ev);
  });

  const cells = [];
  for (let i = 0; i < 42; i++) {
    let dayNum, m = calMonth, y = calYear, other = false;
    if (i < startDow) {
      dayNum = prevMonthDays - startDow + i + 1;
      m = calMonth - 1;
      if (m < 0) { m = 11; y--; }
      other = true;
    } else if (i >= startDow + daysInMonth) {
      dayNum = i - (startDow + daysInMonth) + 1;
      m = calMonth + 1;
      if (m > 11) { m = 0; y++; }
      other = true;
    } else {
      dayNum = i - startDow + 1;
    }
    const iso = `${y}-${String(m + 1).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
    const isSabbath = i % 7 === 6;
    const dayEvents = eventsByDate[iso] || [];
    cells.push({ iso, dayNum, other, isSabbath, dayEvents });
  }

  const displayedEvents = selectedCalDate ? (eventsByDate[selectedCalDate] || []) : filteredEvents;

  container.innerHTML = `
    <div class="toolbar" style="margin-bottom:1rem;">
      <div class="pill-bar">
        ${calCategories.map((c) => `
          <button class="pill-btn cal-cat-pill ${calCategory === c ? "active" : ""}" data-cat="${c}">
            ${c === "All" ? (zh ? `全部 (${events.length})` : `All (${events.length})`) : c}
          </button>
        `).join("")}
      </div>
      <input type="search" id="cal-search-input" class="search-input" placeholder="${zh ? "搜索活动名称、地点..." : "Search events, location..."}" value="${esc(calSearch)}" />
    </div>

    <div class="calendar-layout">
      <div class="card">
        <div class="cal-header">
          <div>
            <h2 class="serif" style="font-size:1.35rem;">${zh ? `${calYear}年 ${monthNames[calMonth]}` : `${monthNames[calMonth]} ${calYear}`}</h2>
            <span style="font-size:0.8rem;color:var(--text-muted);">${zh ? "绿色底色为安息日 • 点击任意日期筛选活动" : "Sabbaths highlighted • Click any day to filter events"}</span>
          </div>
          <div style="display:flex;gap:0.4rem;">
            <button class="btn btn-sm" id="cal-prev">&larr;</button>
            <button class="btn btn-sm" id="cal-reset">Dec 2026</button>
            <button class="btn btn-sm" id="cal-next">&rarr;</button>
          </div>
        </div>
        <div class="cal-grid">
          ${(zh ? ["日", "一", "二", "三", "四", "五", "六"] : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]).map((d, idx) => `
            <div class="cal-dow ${idx === 6 ? "sabbath-col" : ""}">${d}</div>
          `).join("")}
          ${cells.map((c) => `
            <div class="cal-cell ${c.other ? "other-month" : ""} ${c.isSabbath ? "is-sabbath" : ""} ${selectedCalDate === c.iso ? "is-selected" : ""}" data-date="${c.iso}">
              <div class="cal-day-num">
                <span>${c.dayNum}</span>
                ${c.isSabbath && !c.other ? `<span style="font-size:0.65rem;color:var(--accent-public);font-weight:700;">${zh ? "安息" : "SAB"}</span>` : ""}
              </div>
              ${c.dayEvents.slice(0, 2).map((ev) => `
                <div class="cal-event-dot cat-${esc(ev.category)}" title="${esc(ev.title)}">${esc(ev.title)}</div>
              `).join("")}
              ${c.dayEvents.length > 2 ? `<div style="font-size:0.68rem;color:var(--text-muted);">+${c.dayEvents.length - 2}</div>` : ""}
            </div>
          `).join("")}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="serif" style="font-size:1.18rem;">
              ${selectedCalDate ? `${zh ? "当日活动" : "Events on"} ${formatDate(selectedCalDate)}` : (zh ? "近期教会活动安排" : "Upcoming Church Schedule")}
            </h3>
            ${selectedCalDate ? `<button class="btn btn-ghost btn-sm" id="cal-clear-date" style="padding-left:0;">${zh ? "显示全部活动" : "Show all events"}</button>` : ""}
          </div>
          ${canManage ? `<button class="btn btn-primary btn-sm" id="cal-add-btn">${esc(t("btn_event"))}</button>` : ""}
        </div>

        ${displayedEvents.length === 0 ? `<div class="empty-state">${zh ? "当天暂无活动安排。" : "No events scheduled for this date."}</div>` : displayedEvents.map((ev) => {
          const sd = formatShortDate(ev.event_date);
          return `
            <div class="event-list-item">
              <div class="event-date-box">
                <span class="mon">${sd.mon}</span>
                <span class="day">${sd.day}</span>
                <span style="font-size:0.67rem;color:var(--text-muted);">${sd.dow}</span>
              </div>
              <div style="flex:1;min-width:0;">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:0.4rem;flex-wrap:wrap;">
                  <strong style="font-size:0.95rem;">${esc(ev.title)}</strong>
                  <div style="display:flex;gap:0.3rem;align-items:center;">
                    ${ev.rsvp_total > 0 ? `<span class="badge badge-amber">👥 ${ev.rsvp_total} ${zh ? "人报名" : "going"}</span>` : ""}
                    <span class="badge badge-green">${esc(ev.category)}</span>
                  </div>
                </div>
                <div style="font-size:0.81rem;color:var(--text-muted);margin:0.2rem 0 0.35rem;">
                  🕒 ${esc(ev.start_time)}${ev.end_time ? ` – ${esc(ev.end_time)}` : ""} &bull; 📍 ${esc(ev.location)}
                </div>
                ${ev.description ? `<p style="font-size:0.85rem;color:var(--text-secondary);margin:0 0 0.5rem;">${esc(ev.description)}</p>` : ""}
                <div style="display:flex;gap:0.35rem;flex-wrap:wrap;">
                  <button class="btn btn-primary btn-sm rsvp-ev" data-id="${ev.id}">${esc(t("btn_rsvp"))}</button>
                  <button class="btn btn-sm ics-ev" data-id="${ev.id}">${esc(t("btn_add_ics"))}</button>
                  <button class="btn btn-sm share-ev" data-id="${ev.id}">${esc(t("btn_share"))}</button>
                  ${canManage ? `<button class="btn btn-sm view-rsvps-ev" data-id="${ev.id}">📋 ${zh ? "名单" : "RSVPs"} (${ev.rsvp_total || 0})</button>` : ""}
                  ${canManage ? `<button class="btn btn-sm edit-ev" data-id="${ev.id}">${zh ? "编辑" : "Edit"}</button>` : ""}
                  ${canManage ? `<button class="btn btn-sm btn-danger del-ev" data-id="${ev.id}">&times;</button>` : ""}
                </div>
              </div>
            </div>
          `;
        }).join("")}
      </div>
    </div>
  `;

  container.querySelectorAll(".cal-cat-pill").forEach((b) => {
    b.addEventListener("click", () => {
      calCategory = b.dataset.cat;
      renderCalendarTab(container, events, canManage, reload);
    });
  });
  const calSearchEl = container.querySelector("#cal-search-input");
  calSearchEl?.addEventListener("input", (e) => {
    calSearch = e.target.value;
    renderCalendarTab(container, events, canManage, reload);
    const next = container.querySelector("#cal-search-input");
    if (next) {
      next.focus();
      next.setSelectionRange(calSearch.length, calSearch.length);
    }
  });
  container.querySelector("#cal-prev").addEventListener("click", () => {
    calMonth--;
    if (calMonth < 0) { calMonth = 11; calYear--; }
    renderCalendarTab(container, events, canManage, reload);
  });
  container.querySelector("#cal-next").addEventListener("click", () => {
    calMonth++;
    if (calMonth > 11) { calMonth = 0; calYear++; }
    renderCalendarTab(container, events, canManage, reload);
  });
  container.querySelector("#cal-reset").addEventListener("click", () => {
    calYear = 2026;
    calMonth = 11;
    selectedCalDate = null;
    renderCalendarTab(container, events, canManage, reload);
  });
  container.querySelector("#cal-clear-date")?.addEventListener("click", () => {
    selectedCalDate = null;
    renderCalendarTab(container, events, canManage, reload);
  });
  container.querySelectorAll(".cal-cell").forEach((cell) => {
    cell.addEventListener("click", () => {
      selectedCalDate = selectedCalDate === cell.dataset.date ? null : cell.dataset.date;
      renderCalendarTab(container, events, canManage, reload);
    });
  });
  container.querySelector("#cal-add-btn")?.addEventListener("click", () => showEventModal(null, reload));
  container.querySelectorAll(".rsvp-ev").forEach((b) => {
    b.addEventListener("click", () => {
      const ev = events.find((x) => x.id === Number(b.dataset.id));
      if (ev) showRsvpModal(ev, reload);
    });
  });
  container.querySelectorAll(".view-rsvps-ev").forEach((b) => {
    b.addEventListener("click", () => {
      const ev = events.find((x) => x.id === Number(b.dataset.id));
      if (ev) showRsvpListModal(ev, reload);
    });
  });
  container.querySelectorAll(".ics-ev").forEach((b) => {
    b.addEventListener("click", () => {
      const ev = events.find((x) => x.id === Number(b.dataset.id));
      if (ev) downloadIcsEvent(ev);
    });
  });
  container.querySelectorAll(".share-ev").forEach((b) => {
    b.addEventListener("click", () => {
      const ev = events.find((x) => x.id === Number(b.dataset.id));
      if (ev) shareText(ev.title, `📅 ${formatDate(ev.event_date)} ${ev.start_time}\n📍 ${ev.location}\n${ev.description || ""}`);
    });
  });
  container.querySelectorAll(".edit-ev").forEach((b) => {
    b.addEventListener("click", () => {
      const ev = events.find((x) => x.id === Number(b.dataset.id));
      showEventModal(ev, reload);
    });
  });
  container.querySelectorAll(".del-ev").forEach((b) => {
    b.addEventListener("click", async () => {
      if (!confirm(zh ? "删除此活动？" : "Delete this calendar event?")) return;
      await api(`/api/events/${b.dataset.id}`, { method: "DELETE" });
      toast(zh ? "活动已删除" : "Event removed");
      reload();
    });
  });
}

function showRsvpModal(ev, onDone) {
  const zh = getLang() === "zh";
  openModal(
    zh ? `活动报名 — ${ev.title}` : `RSVP — ${ev.title}`,
    `
      <form id="rsvp-form">
        <p style="color:var(--text-secondary);font-size:0.88rem;">📅 ${formatDate(ev.event_date)} ${esc(ev.start_time)} &bull; 📍 ${esc(ev.location)}</p>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "您的姓名 *" : "Your Name *"}</label>
            <input class="form-control" name="name" required value="${esc(state.user?.role === "public" ? "" : state.user?.name || "")}" />
          </div>
          <div class="form-group">
            <label>${zh ? "参加人数（含同行亲友）" : "Total People Attending"}</label>
            <input type="number" min="1" max="20" class="form-control" name="guests_count" value="1" />
          </div>
        </div>
        <div class="form-group">
          <label>${zh ? "邮箱（选填）" : "Email (optional)"}</label>
          <input type="email" class="form-control" name="email" value="${esc(state.user?.email || "")}" />
        </div>
        <div class="form-group">
          <label>${zh ? "爱宴菜品 / 义工认领 / 备注（选填）" : "Potluck Dish / Volunteer Role / Note (optional)"}</label>
          <input class="form-control" name="note" placeholder="${zh ? "例如：带素食沙拉 / 愿意帮忙布置场地" : "e.g., Bringing vegetarian lasagna / Helping set up"}" />
        </div>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">${zh ? "取消" : "Cancel"}</button>
          <button type="submit" class="btn btn-primary">✋ ${zh ? "确认报名" : "Confirm RSVP"}</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelector("#rsvp-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        try {
          await api(`/api/events/${ev.id}/rsvp`, {
            method: "POST",
            body: JSON.stringify({
              name: fd.get("name"),
              email: fd.get("email"),
              guests_count: Number(fd.get("guests_count") || 1),
              note: fd.get("note"),
            }),
          });
          toast(zh ? "报名成功！期待与您相见 🙌" : "You're on the RSVP list! See you there 🙌");
          closeModal();
          onDone();
        } catch (err) {
          toast(err.message, "error");
        }
      });
    }
  );
}

async function showRsvpListModal(ev, onDone) {
  const list = await api(`/api/events/${ev.id}/rsvps`);
  const totalPeople = list.reduce((sum, r) => sum + (r.guests_count || 1), 0);
  openModal(
    `RSVPs — ${ev.title} (${totalPeople} total)`,
    `
      ${list.length === 0 ? `<div class="empty-state">No RSVPs yet for this event.</div>` : `
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Name</th><th>People</th><th>Dish / Volunteer Note</th><th></th></tr></thead>
            <tbody>
              ${list.map((r) => `
                <tr>
                  <td><strong>${esc(r.name)}</strong>${r.email ? `<div style="font-size:0.77rem;color:var(--text-muted);">${esc(r.email)}</div>` : ""}</td>
                  <td><span class="badge badge-amber">${r.guests_count}</span></td>
                  <td style="font-size:0.85rem;color:var(--text-secondary);">${esc(r.note || "—")}</td>
                  <td style="text-align:right;"><button class="btn btn-sm btn-danger del-rsvp-btn" data-id="${r.id}">&times;</button></td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      `}
      <div class="modal-footer"><button type="button" class="btn" id="cancel-m">Close</button></div>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelectorAll(".del-rsvp-btn").forEach((b) => {
        b.addEventListener("click", async () => {
          await api(`/api/rsvps/${b.dataset.id}`, { method: "DELETE" });
          toast("RSVP removed");
          closeModal();
          onDone();
        });
      });
    }
  );
}

function showEventModal(existing, onDone) {
  const isPastor = hasAnyRole("pastor", "elder");
  openModal(
    existing ? "Edit Calendar Event" : "Add Church Event",
    `
      <form id="ev-form">
        <div class="form-group"><label>Event Title</label><input class="form-control" name="title" required value="${esc(existing?.title || "")}" /></div>
        <div class="form-row">
          <div class="form-group"><label>Date</label><input type="date" class="form-control" name="event_date" required value="${esc(existing?.event_date || selectedCalDate || "2026-12-12")}" /></div>
          <div class="form-group">
            <label>Category</label>
            <select class="form-control" name="category">
              ${["Sabbath", "Prayer", "Fellowship", "Outreach", "Youth", "Leadership"].map((c) => `
                <option value="${c}" ${existing?.category === c ? "selected" : ""}>${c}</option>
              `).join("")}
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Start Time</label><input type="time" class="form-control" name="start_time" value="${esc(existing?.start_time || "11:00")}" /></div>
          <div class="form-group"><label>End Time</label><input type="time" class="form-control" name="end_time" value="${esc(existing?.end_time || "12:30")}" /></div>
        </div>
        <div class="form-group"><label>Location</label><input class="form-control" name="location" value="${esc(existing?.location || "Main Sanctuary")}" /></div>
        <div class="form-group"><label>Description</label><textarea class="form-control" name="description" rows="3">${esc(existing?.description || "")}</textarea></div>
        ${!existing && isPastor ? `
          <div style="background:var(--accent-pastoral-soft);border:1px solid #D9CBE5;border-radius:10px;padding:0.7rem 0.9rem;">
            <label class="checkbox-row" style="margin:0;">
              <input type="checkbox" name="broadcast_all" />
              <strong>🌐 Gateway-Wide Event:</strong> Add to all 4 congregation calendars (West, City, East & Lighthouse)
            </label>
          </div>
        ` : ""}
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">Cancel</button>
          <button type="submit" class="btn btn-primary">${existing ? "Save Changes" : "Add to Calendar"}</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelector("#ev-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const broadcast = fd.get("broadcast_all") === "on";
        const payload = Object.fromEntries(fd.entries());
        payload.broadcast_all = broadcast;
        try {
          if (existing) {
            await api(`/api/events/${existing.id}`, { method: "PUT", body: JSON.stringify(payload) });
            toast("Calendar event updated");
          } else {
            await api("/api/events", { method: "POST", body: JSON.stringify(payload) });
            toast(broadcast ? "Event added to all 4 calendars!" : "Event added to Church Calendar");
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

function renderPublicPrayersTab(container, prayers, canManage, reload) {
  const zh = getLang() === "zh";
  const filtered = prayerFilter === "all" ? prayers : prayers.filter((p) => p.status === prayerFilter);

  container.innerHTML = `
    <div class="toolbar" style="margin-bottom:1.1rem;">
      <div class="pill-bar">
        <button class="pill-btn ${prayerFilter === "all" ? "active" : ""}" data-pf="all">${zh ? "全部代祷" : "All Requests"} (${prayers.length})</button>
        <button class="pill-btn ${prayerFilter === "active" ? "active" : ""}" data-pf="active">${zh ? "代祷中" : "Active Prayers"} (${prayers.filter((p) => p.status === "active").length})</button>
        <button class="pill-btn ${prayerFilter === "answered" ? "active" : ""}" data-pf="answered">${zh ? "蒙应允见证" : "Answered & Praise"} (${prayers.filter((p) => p.status === "answered").length})</button>
      </div>
      <button class="btn btn-primary btn-sm" id="wall-add-prayer">${esc(t("btn_share_prayer"))}</button>
    </div>

    <div class="grid-2">
      ${filtered.length === 0 ? `<div class="empty-state" style="grid-column:1/-1;">${zh ? "暂无代祷事项。" : "No prayers match this filter yet."}</div>` : filtered.map((p) => {
        const encs = p.encouragements || [];
        return `
          <article class="card prayer-card ${p.status === "answered" ? "answered" : ""}">
            <div>
              <div class="announcement-meta" style="margin-bottom:0.45rem;">
                ${p.status === "answered"
                  ? `<span class="badge badge-green">✨ ${zh ? "蒙应允赞美" : "Answered Praise"}</span>`
                  : `<span class="badge badge-plum">🙏 ${zh ? "同心代祷" : "Praying Together"}</span>`}
                ${p.source_personal_id ? `<span class="badge badge-amber">${zh ? "来自个人祷告日志" : "Shared from Personal Journal"}</span>` : ""}
                <span>${formatDate(p.created_at)}</span>
              </div>
              <h3 class="serif" style="font-size:1.15rem;margin-bottom:0.4rem;">${esc(p.title)}</h3>
              <p style="color:var(--text-secondary);font-size:0.92rem;white-space:pre-line;">${esc(p.body)}</p>
              ${p.answer_note ? `<div class="answer-box"><strong>${zh ? "蒙应允见证" : "Praise Update"}</strong>${esc(p.answer_note)}</div>` : ""}

              ${encs.length > 0 ? `
                <div class="enc-list">
                  ${encs.map((e) => `
                    <div class="enc-item">
                      <div style="display:flex;align-items:center;justify-content:space-between;gap:0.4rem;margin-bottom:0.15rem;">
                        <div>
                          <strong style="font-size:0.8rem;">${esc(e.author_name)}</strong>
                          ${e.verse_ref ? `<span class="badge badge-green" style="margin-left:0.35rem;">📜 ${esc(e.verse_ref)}</span>` : ""}
                        </div>
                        ${canManage ? `<button class="icon-btn del-enc-btn" data-id="${e.id}" title="Remove note" style="font-size:0.85rem;padding:0.1rem 0.35rem;">&times;</button>` : ""}
                      </div>
                      <div style="color:var(--text-secondary);">${esc(e.message)}</div>
                    </div>
                  `).join("")}
                </div>
              ` : ""}
            </div>

            <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:0.6rem;padding-top:0.75rem;border-top:1px solid var(--border);">
              <span style="font-size:0.82rem;color:var(--text-muted);">${zh ? "代祷人" : "Requested by"} <strong>${esc(p.author_name)}</strong></span>
              <div style="display:flex;align-items:center;gap:0.4rem;flex-wrap:wrap;">
                <button class="pray-btn" data-id="${p.id}">🙏 ${zh ? "我已代祷" : "I Prayed"} <span>(${p.pray_count})</span></button>
                <button class="btn btn-sm encourage-btn" data-id="${p.id}">${esc(t("btn_encourage"))}</button>
                ${canManage && p.status !== "answered" ? `<button class="btn btn-sm mark-pub-ans" data-id="${p.id}">${zh ? "标记蒙应允" : "Mark Answered"}</button>` : ""}
                ${canManage ? `<button class="btn btn-sm btn-danger del-pub-p" data-id="${p.id}">&times;</button>` : ""}
              </div>
            </div>
          </article>
        `;
      }).join("")}
    </div>
  `;

  container.querySelectorAll(".pill-btn").forEach((b) => {
    b.addEventListener("click", () => {
      prayerFilter = b.dataset.pf;
      renderPublicPrayersTab(container, prayers, canManage, reload);
    });
  });

  container.querySelector("#wall-add-prayer").addEventListener("click", () => showPublicPrayerModal(reload));
  container.querySelectorAll(".pray-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const updated = await api(`/api/public-prayers/${btn.dataset.id}/pray`, { method: "POST", body: "{}" });
      btn.querySelector("span").textContent = `(${updated.pray_count})`;
      toast(zh ? "感谢您同心代祷 🙏" : "Thank you for praying with our church family 🙏");
    });
  });
  container.querySelectorAll(".encourage-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const p = prayers.find((x) => x.id === Number(btn.dataset.id));
      if (p) showEncourageModal(p, reload);
    });
  });
  container.querySelectorAll(".del-enc-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await api(`/api/encouragements/${btn.dataset.id}`, { method: "DELETE" });
      toast("Note removed");
      reload();
    });
  });
  container.querySelectorAll(".mark-pub-ans").forEach((btn) => {
    btn.addEventListener("click", () => {
      const p = prayers.find((x) => x.id === Number(btn.dataset.id));
      openModal(
        "Record Praise Report",
        `
          <form id="pub-ans-form">
            <p style="color:var(--text-secondary);">Share how God answered <strong>${esc(p.title)}</strong>:</p>
            <div class="form-group"><label>Praise / Answer Update</label><textarea class="form-control" name="answer_note" rows="3" required></textarea></div>
            <div class="modal-footer">
              <button type="button" class="btn" id="cancel-m">Cancel</button>
              <button type="submit" class="btn btn-primary">Save Praise Report</button>
            </div>
          </form>
        `,
        (box) => {
          box.querySelector("#cancel-m").addEventListener("click", closeModal);
          box.querySelector("#pub-ans-form").addEventListener("submit", async (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            await api(`/api/public-prayers/${p.id}`, {
              method: "PUT",
              body: JSON.stringify({ status: "answered", answer_note: fd.get("answer_note") }),
            });
            toast("Marked as Answered Praise!");
            closeModal();
            reload();
          });
        }
      );
    });
  });
  container.querySelectorAll(".del-pub-p").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("Remove this prayer from the public wall?")) return;
      await api(`/api/public-prayers/${btn.dataset.id}`, { method: "DELETE" });
      toast("Prayer removed");
      reload();
    });
  });
}

function showEncourageModal(prayer, onDone) {
  const zh = getLang() === "zh";
  openModal(
    zh ? `留言鼓励 — ${prayer.title}` : `Send Encouragement — ${prayer.title}`,
    `
      <form id="enc-form">
        <div class="form-group">
          <label>${zh ? "附上一句圣经应许（选填，一键选择）" : "Attach a Scripture Promise (optional)"}</label>
          <select class="form-control" name="verse_ref">
            <option value="">— ${zh ? "不选择经文" : "None"} —</option>
            ${QUICK_VERSES.map((v) => `<option value="${esc(v.ref)}">${esc(v.label)}</option>`).join("")}
          </select>
        </div>
        <div class="form-group">
          <label>${zh ? "鼓励的话语" : "Encouraging Note"}</label>
          <textarea class="form-control" name="message" rows="3" required placeholder="${zh ? "阿们！今天为你和家人祷告，主与你们同在。" : "Amen! Praying for God's peace and strength over you today."}"></textarea>
        </div>
        <div class="form-group">
          <label>${zh ? "您的署名" : "Your Name"}</label>
          <input class="form-control" name="author_name" value="${esc(state.user?.role === "public" ? "" : state.user?.name || "")}" placeholder="${zh ? "留空则显示“教会家人”" : "Leave blank for 'Church Friend'"}" />
        </div>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">${zh ? "取消" : "Cancel"}</button>
          <button type="submit" class="btn btn-primary">💬 ${zh ? "发送鼓励" : "Send Encouragement"}</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelector("#enc-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        try {
          await api(`/api/public-prayers/${prayer.id}/encourage`, {
            method: "POST",
            body: JSON.stringify({
              verse_ref: fd.get("verse_ref"),
              message: fd.get("message"),
              author_name: fd.get("author_name"),
            }),
          });
          toast(zh ? "已发送温暖鼓励与经文 🙏" : "Encouragement posted 🙏");
          closeModal();
          onDone();
        } catch (err) {
          toast(err.message, "error");
        }
      });
    }
  );
}

function showPublicPrayerModal(onDone) {
  const zh = getLang() === "zh";
  openModal(
    zh ? "提交公共代祷事项" : "Share a Public Prayer Request",
    `
      <form id="pub-prayer-form">
        <div class="form-group"><label>${zh ? "代祷主题" : "Prayer Title"}</label><input class="form-control" name="title" required /></div>
        <div class="form-group"><label>${zh ? "代祷内容" : "Prayer Request"}</label><textarea class="form-control" name="body" rows="4" required></textarea></div>
        <div class="form-group"><label>${zh ? "您的姓名（匿名可不填）" : "Your Name (optional if anonymous)"}</label><input class="form-control" name="author_name" value="${esc(state.user?.role === "public" ? "" : state.user?.name || "")}" /></div>
        <label class="checkbox-row"><input type="checkbox" name="is_anonymous" /> ${zh ? "匿名发布到公共代祷墙" : "Post anonymously on the Public Prayer Wall"}</label>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">${zh ? "取消" : "Cancel"}</button>
          <button type="submit" class="btn btn-primary">${zh ? "发布代祷" : "Post to Prayer Wall"}</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelector("#pub-prayer-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        try {
          await api("/api/public-prayers", {
            method: "POST",
            body: JSON.stringify({
              title: fd.get("title"),
              body: fd.get("body"),
              author_name: fd.get("author_name"),
              is_anonymous: fd.get("is_anonymous") === "on",
            }),
          });
          toast(zh ? "代祷已发布至公共代祷墙" : "Your prayer request is now on the Public Prayer Wall");
          closeModal();
          onDone();
        } catch (err) {
          toast(err.message, "error");
        }
      });
    }
  );
}

function renderPhotosTab(container, photos, canUploadPhoto, reload) {
  const zh = getLang() === "zh";
  const albums = ["All", ...Array.from(new Set(photos.map((p) => p.event_name).filter(Boolean)))];
  if (!albums.includes(photoAlbumFilter)) photoAlbumFilter = "All";
  const filtered = photoAlbumFilter === "All" ? photos : photos.filter((p) => p.event_name === photoAlbumFilter);

  container.innerHTML = `
    <div class="toolbar" style="margin-bottom:0.85rem;">
      <div>
        <h3 class="serif" style="font-size:1.25rem;">${zh ? "教会活动相册" : "Church Event Photo Gallery"}</h3>
        <span style="font-size:0.82rem;color:var(--text-muted);">${esc(t("photo_curated_note"))}</span>
      </div>
      ${canUploadPhoto ? `<button class="btn btn-primary btn-sm" id="upload-photo-btn">📷 ${zh ? "上传活动照片" : "Upload Event Photo"}</button>` : ""}
    </div>

    ${albums.length > 1 ? `
      <div class="pill-bar" style="margin-bottom:1.1rem;">
        ${albums.map((alb) => `
          <button class="pill-btn ${photoAlbumFilter === alb ? "active" : ""}" data-alb="${esc(alb)}">
            ${alb === "All" ? `${esc(t("all_photos"))} (${photos.length})` : `${esc(alb)} (${photos.filter((p) => p.event_name === alb).length})`}
          </button>
        `).join("")}
      </div>
    ` : ""}

    ${filtered.length === 0 ? `<div class="empty-state">${zh ? "暂无活动照片。" : "No event photos shared yet."}</div>` : `
      <div class="photo-grid">
        ${filtered.map((ph, idx) => `
          <article class="card photo-card">
            <div class="photo-thumb-wrap" data-idx="${idx}">
              <img src="${esc(ph.file_path)}" alt="${esc(ph.title)}" loading="lazy" />
            </div>
            <div class="photo-meta">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:0.4rem;">
                <span class="badge badge-green">${esc(ph.event_name)}</span>
                <span style="font-size:0.78rem;color:var(--text-muted);">${formatDate(ph.event_date)}</span>
              </div>
              <h4 class="serif" style="font-size:1.08rem;margin-top:0.2rem;">${esc(ph.title)}</h4>
              <p class="photo-caption">${esc(ph.caption)}</p>
              <div style="display:flex;align-items:center;justify-content:space-between;margin-top:auto;padding-top:0.55rem;font-size:0.78rem;color:var(--text-muted);">
                <span>${zh ? "上传者" : "Shared by"} ${esc(ph.uploaded_by)}</span>
                ${canUploadPhoto ? `<button class="btn btn-sm btn-danger del-photo" data-id="${ph.id}">${zh ? "删除" : "Delete"}</button>` : ""}
              </div>
            </div>
          </article>
        `).join("")}
      </div>
    `}
  `;

  container.querySelectorAll(".pill-btn").forEach((b) => {
    b.addEventListener("click", () => {
      photoAlbumFilter = b.dataset.alb;
      renderPhotosTab(container, photos, canUploadPhoto, reload);
    });
  });

  container.querySelector("#upload-photo-btn")?.addEventListener("click", () => showPhotoUploadModal(reload));
  container.querySelectorAll(".photo-thumb-wrap").forEach((wrap) => {
    wrap.addEventListener("click", () => {
      openLightbox(filtered, Number(wrap.dataset.idx));
    });
  });
  container.querySelectorAll(".del-photo").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm(zh ? "删除这张照片？" : "Delete this photo from the gallery?")) return;
      await api(`/api/photos/${btn.dataset.id}`, { method: "DELETE" });
      toast(zh ? "照片已删除" : "Photo removed");
      reload();
    });
  });
}

function showPhotoUploadModal(onDone) {
  let imageDataUrl = "";
  openModal(
    "Share an Event Photo",
    `
      <form id="photo-form">
        <div class="form-group">
          <label>Select Photo (PNG, JPG, WEBP)</label>
          <input type="file" accept="image/*" class="form-control" id="photo-file-input" required />
          <img id="photo-preview" class="hidden" style="margin-top:0.65rem;max-height:190px;width:100%;object-fit:cover;border-radius:10px;border:1px solid var(--border);" />
        </div>
        <div class="form-group"><label>Photo Title</label><input class="form-control" name="title" required placeholder="e.g., Pathfinder Induction Sabbath" /></div>
        <div class="form-row">
          <div class="form-group"><label>Event / Album Name</label><input class="form-control" name="event_name" required placeholder="e.g., Fellowship Potluck" /></div>
          <div class="form-group"><label>Event Date</label><input type="date" class="form-control" name="event_date" value="${todayISO()}" /></div>
        </div>
        <div class="form-group"><label>Caption</label><textarea class="form-control" name="caption" rows="2"></textarea></div>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">Cancel</button>
          <button type="submit" class="btn btn-primary">Upload to Gallery</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      const fileInput = box.querySelector("#photo-file-input");
      const preview = box.querySelector("#photo-preview");
      fileInput.addEventListener("change", () => {
        const file = fileInput.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          imageDataUrl = reader.result;
          preview.src = imageDataUrl;
          preview.classList.remove("hidden");
        };
        reader.readAsDataURL(file);
      });
      box.querySelector("#photo-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        if (!imageDataUrl) {
          toast("Please choose an image file first", "error");
          return;
        }
        const fd = new FormData(e.target);
        try {
          await api("/api/photos", {
            method: "POST",
            body: JSON.stringify({
              title: fd.get("title"),
              event_name: fd.get("event_name"),
              event_date: fd.get("event_date"),
              caption: fd.get("caption"),
              image_data: imageDataUrl,
            }),
          });
          toast("Photo shared in the Public Gallery!");
          closeModal();
          onDone();
        } catch (err) {
          toast(err.message, "error");
        }
      });
    }
  );
}

function renderMinistriesTab(container, ministries, visitInfo, canManage, reload) {
  const zh = getLang() === "zh";
  container.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:1.25rem;">
      <!-- eGiving Card -->
      <div class="card giving-card">
        <div>
          <span class="badge badge-amber">💛 ${zh ? "什一与感恩奉献" : "Tithe & Local Church Offerings"}</span>
          <h3 class="serif" style="font-size:1.3rem;margin-top:0.4rem;">${zh ? `支持 ${esc(state.congregationMeta.full_name)} 教会使命` : `Partner With ${esc(state.congregationMeta.full_name)}`}</h3>
          <p style="color:var(--text-secondary);font-size:0.9rem;margin:0.25rem 0 0;max-width:640px;">
            ${zh
              ? "您可以通过澳洲复临教会官方 eGiving 平台安全便捷地返回什一奉献或支持本堂社区关怀事工。"
              : "Return tithe and support local church mission, community outreach, and ministries securely via Adventist eGiving Australia."}
          </p>
        </div>
        <div style="display:flex;gap:0.5rem;flex-wrap:wrap;">
          <a href="${esc(visitInfo.egiving_url || "https://egiving.org.au")}" target="_blank" rel="noopener" class="btn btn-primary">
            💛 ${zh ? "前往 eGiving 奉献 ↗" : "Give via eGiving ↗"}
          </a>
          ${canManage ? `<button class="btn btn-sm" id="min-edit-giving">${zh ? "设置链接" : "Configure Link"}</button>` : ""}
        </div>
      </div>

      <!-- Ministries & Small Groups -->
      <div class="toolbar">
        <div>
          <h3 class="serif" style="font-size:1.28rem;">🤝 ${zh ? `${esc(state.congregationMeta.full_name)} 事工与小组` : `Ministries & Small Groups`}</h3>
          <span style="font-size:0.84rem;color:var(--text-muted);">${zh ? "找到适合您与家人的团契、查经或服事团队。" : "Find a welcoming group to grow in faith, build friendship, and serve our community."}</span>
        </div>
        ${canManage ? `<button class="btn btn-primary btn-sm" id="add-ministry-btn">+ ${zh ? "添加事工/小组" : "Add Ministry"}</button>` : ""}
      </div>

      ${ministries.length === 0 ? `<div class="empty-state">${zh ? "暂无事工信息。" : "No ministries listed yet."}</div>` : `
        <div class="grid-2">
          ${ministries.map((m) => `
            <article class="card" style="display:flex;flex-direction:column;gap:0.55rem;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;">
                <span class="badge badge-green">${esc(m.category)}</span>
                ${m.leader_name ? `<span style="font-size:0.79rem;color:var(--text-muted);">${zh ? "负责人" : "Lead"}: <strong>${esc(m.leader_name)}</strong></span>` : ""}
              </div>
              <h4 class="serif" style="font-size:1.16rem;">${esc(m.name)}</h4>
              <div style="font-size:0.82rem;color:var(--text-muted);">
                ${m.schedule ? `🕒 ${esc(m.schedule)}` : ""} ${m.location ? `&bull; 📍 ${esc(m.location)}` : ""}
              </div>
              <p style="font-size:0.89rem;color:var(--text-secondary);margin:0;">${esc(m.description)}</p>
              <div style="display:flex;align-items:center;justify-content:space-between;gap:0.4rem;margin-top:auto;padding-top:0.65rem;border-top:1px solid var(--border);">
                <button class="btn btn-primary btn-sm join-min-btn" data-name="${esc(m.name)}">${esc(t("btn_interested"))}</button>
                ${canManage ? `
                  <div style="display:flex;gap:0.35rem;">
                    <button class="btn btn-sm edit-min-btn" data-id="${m.id}">${zh ? "编辑" : "Edit"}</button>
                    <button class="btn btn-sm btn-danger del-min-btn" data-id="${m.id}">&times;</button>
                  </div>
                ` : ""}
              </div>
            </article>
          `).join("")}
        </div>
      `}
    </div>
  `;

  container.querySelector("#min-edit-giving")?.addEventListener("click", () => showVisitInfoModal(visitInfo, reload));
  container.querySelector("#add-ministry-btn")?.addEventListener("click", () => showMinistryModal(null, reload));
  container.querySelectorAll(".join-min-btn").forEach((b) => {
    b.addEventListener("click", () => showConnectCardModal(b.dataset.name));
  });
  container.querySelectorAll(".edit-min-btn").forEach((b) => {
    b.addEventListener("click", () => {
      const m = ministries.find((x) => x.id === Number(b.dataset.id));
      if (m) showMinistryModal(m, reload);
    });
  });
  container.querySelectorAll(".del-min-btn").forEach((b) => {
    b.addEventListener("click", async () => {
      if (!confirm("Delete this ministry?")) return;
      await api(`/api/ministries/${b.dataset.id}`, { method: "DELETE" });
      toast("Ministry removed");
      reload();
    });
  });
}

function showMinistryModal(existing, onDone) {
  openModal(
    existing ? "Edit Ministry / Small Group" : "Add Ministry / Small Group",
    `
      <form id="ministry-form">
        <div class="form-row">
          <div class="form-group"><label>Ministry Name</label><input class="form-control" name="name" required value="${esc(existing?.name || "")}" /></div>
          <div class="form-group">
            <label>Category</label>
            <select class="form-control" name="category">
              ${["Fellowship", "Youth & Kids", "Young Adults", "Bible Study", "Prayer & Study", "Outreach", "Health & Outreach", "Worship"].map((c) => `
                <option value="${c}" ${existing?.category === c ? "selected" : ""}>${c}</option>
              `).join("")}
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Schedule</label><input class="form-control" name="schedule" value="${esc(existing?.schedule || "")}" placeholder="e.g., Wednesdays • 7:00 PM" /></div>
          <div class="form-group"><label>Location</label><input class="form-control" name="location" value="${esc(existing?.location || "")}" /></div>
        </div>
        <div class="form-group"><label>Ministry Leader</label><input class="form-control" name="leader_name" value="${esc(existing?.leader_name || "")}" /></div>
        <div class="form-group"><label>Description</label><textarea class="form-control" name="description" rows="3">${esc(existing?.description || "")}</textarea></div>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">Cancel</button>
          <button type="submit" class="btn btn-primary">${existing ? "Save Changes" : "Add Ministry"}</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelector("#ministry-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = Object.fromEntries(new FormData(e.target).entries());
        try {
          if (existing) {
            await api(`/api/ministries/${existing.id}`, { method: "PUT", body: JSON.stringify(payload) });
            toast("Ministry updated");
          } else {
            await api("/api/ministries", { method: "POST", body: JSON.stringify(payload) });
            toast("Ministry added to Public Place!");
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
