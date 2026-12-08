import { api, canAccessPlace, closeLightbox, closeModal, esc, openModal, setAuthToken, state, stepLightbox, toast } from "./api.js";
import { getLang, setLang, t } from "./i18n.js";
import { renderLeadershipPlace } from "./leadership.js";
import { renderPastorOverview } from "./pastor_overview.js";
import { renderPastoralPlace } from "./pastoral.js";
import { renderPersonalPlace } from "./personal.js";
import { renderPublicPlace } from "./public.js";

async function bootstrap() {
  const data = await api("/api/bootstrap");
  state.congregationMeta = data.congregation || { id: state.congregation, name: state.congregation, full_name: `Gateway ${state.congregation}` };
  state.congregations = data.congregations || [];
  state.user = data.user;
  state.loginAccounts = data.login_accounts || [];
  state.stats = data.stats;
  state.spaceBanners = data.space_banners || {};
  applyTranslations();
  renderCongregationUI();
  renderSidebarUser();
  updateNavVisibility();
}

function applyTranslations() {
  const lang = getLang();
  document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.dataset.i18n;
    el.textContent = t(key);
  });
  document.querySelectorAll(".lang-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.lang === lang);
  });
}

function renderCongregationUI() {
  const meta = state.congregationMeta;
  document.documentElement.dataset.cong = state.congregation || "west";
  document.title = `${meta.full_name} — Gateway Adventist Center`;
  const sub = document.getElementById("sidebar-cong-sub");
  if (sub) sub.textContent = getLang() === "zh" ? `${meta.full_name} 堂会` : `${meta.full_name} Congregation`;
  const mob = document.getElementById("mobile-brand-text");
  if (mob) mob.textContent = meta.full_name;
  document.querySelectorAll("#congregation-grid .cong-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.cong === state.congregation);
  });
}

function renderSidebarUser() {
  const user = state.user;
  const isGuest = user.role === "public";
  const isVisiting = user.is_home_congregation === false;
  const displayRoles = isVisiting && user.home_roles ? user.home_roles : (user.roles && user.roles.length ? user.roles : [user.role]);
  const roleLabel = displayRoles.filter((r) => r !== "media_uploader").map((r) => r.toUpperCase()).join(" & ");

  const summary = document.getElementById("active-user-summary");
  summary.innerHTML = `
    <div class="avatar-circle role-${esc(user.role)}">${esc(user.avatar_initials)}</div>
    <div class="active-user-meta">
      <strong>${esc(user.name)}</strong>
      <span>${esc(
        isGuest
          ? (getLang() === "zh" ? "访客模式 (Public)" : "Guest (Public)")
          : isVisiting
            ? (getLang() === "zh" ? `访问中 • 所属堂会: ${user.home_congregation_name}` : `Visiting • Home: ${user.home_congregation_name}`)
            : user.position
              ? `${user.position} • ${roleLabel}`
              : `${roleLabel} • ${user.title || ""}`
      )}</span>
    </div>
  `;

  const mobilePill = document.getElementById("mobile-user-pill");
  if (mobilePill) mobilePill.textContent = user.avatar_initials;

  const actions = document.getElementById("auth-actions");
  if (isGuest) {
    actions.innerHTML = `
      <div style="display:flex;gap:0.45rem;">
        <button type="button" id="open-login-btn" class="btn btn-primary btn-sm" style="flex:1;">🔐 ${esc(t("btn_sign_in"))}</button>
      </div>
      <button type="button" id="register-member-btn" class="btn btn-sm" style="width:100%;">${esc(t("btn_register"))}</button>
      <p class="role-hint">${esc(t("guest_hint"))}</p>
    `;
  } else {
    actions.innerHTML = `
      <div style="display:flex;gap:0.45rem;">
        <button type="button" id="open-login-btn" class="btn btn-sm" style="flex:1;">${getLang() === "zh" ? "切换账号" : "Switch Account"}</button>
        <button type="button" id="logout-btn" class="btn btn-sm btn-danger">${esc(t("btn_sign_out"))}</button>
      </div>
    `;
  }

  document.getElementById("open-login-btn")?.addEventListener("click", openLoginModal);
  document.getElementById("register-member-btn")?.addEventListener("click", openRegisterModal);
  document.getElementById("logout-btn")?.addEventListener("click", handleLogout);
}

function updateNavVisibility() {
  document.querySelectorAll(".nav-item[data-place]").forEach((btn) => {
    const place = btn.dataset.place;
    btn.classList.toggle("hidden", !canAccessPlace(place));
  });
}

async function navigate(place) {
  if (!canAccessPlace(place)) {
    place = "public";
  }
  state.activePlace = place;
  document.querySelectorAll(".nav-item").forEach((item) => {
    item.classList.toggle("active", item.dataset.place === place);
  });

  closeMobileSidebar();

  const root = document.getElementById("page-root");
  root.innerHTML = `<div class="loading-state">Loading...</div>`;

  try {
    if (place === "overview") await renderPastorOverview(root);
    else if (place === "public") await renderPublicPlace(root);
    else if (place === "personal") await renderPersonalPlace(root);
    else if (place === "leadership") await renderLeadershipPlace(root);
    else if (place === "pastoral") await renderPastoralPlace(root);
  } catch (err) {
    root.innerHTML = `<div class="card"><h3>Unable to load view</h3><p style="color:var(--danger);">${esc(err.message)}</p></div>`;
  }
}

function syncUrlWithCongregation() {
  try {
    const url = new URL(window.location.href);
    url.searchParams.set("cong", state.congregation);
    url.searchParams.delete("action");
    history.replaceState(null, "", url.pathname + url.search);
  } catch {}
}

async function switchCongregation(congId) {
  if (congId === state.congregation) return;
  state.congregation = congId;
  localStorage.setItem("sanctuary_congregation", congId);
  state.selectedPastoralMemberId = null;
  syncUrlWithCongregation();
  await bootstrap();
  toast(getLang() === "zh" ? `已切换至 ${state.congregationMeta.full_name}` : `Switched to ${state.congregationMeta.full_name}`);
  await navigate(state.activePlace);
}

async function jumpToPastoralMember(congId, personId) {
  state.congregation = congId;
  localStorage.setItem("sanctuary_congregation", congId);
  state.selectedPastoralMemberId = Number(personId);
  state.subTabs.pastoral = "care";
  await bootstrap();
  await navigate("pastoral");
}

function openLoginModal() {
  const zh = getLang() === "zh";
  const accounts = state.loginAccounts || [];

  openModal(
    zh ? `登录 — ${state.congregationMeta.full_name}` : `Sign In — ${state.congregationMeta.full_name}`,
    `
      <form id="login-form">
        <div class="form-group">
          <label>${zh ? "邮箱或姓名" : "Email or Full Name"}</label>
          <input class="form-control" name="identifier" id="login-id-input" required placeholder="chrisguo@adventist.org.au" />
        </div>
        <div class="form-group">
          <label>${zh ? "密码 / PIN" : "Password / PIN"}</label>
          <input type="password" class="form-control" name="password" id="login-pw-input" required placeholder="••••" />
        </div>
        <div class="modal-footer" style="margin-top:0.85rem;">
          <button type="button" class="btn" id="cancel-m">${zh ? "取消" : "Cancel"}</button>
          <button type="submit" class="btn btn-primary">🔐 ${zh ? "立即登录" : "Sign In"}</button>
        </div>
      </form>

      <details style="margin-top:1rem;background:var(--surface-subtle);border:1px solid var(--border);border-radius:10px;padding:0.75rem 0.9rem;">
        <summary style="cursor:pointer;font-size:0.83rem;font-weight:600;color:var(--text-secondary);">
          ${zh ? "快速选择演示账号（测试用）" : "Quick-Fill Accounts (for Testing)"}
        </summary>
        <div style="font-size:0.77rem;color:var(--text-muted);margin:0.45rem 0 0.65rem;">
          ${zh ? "默认测试 PIN：牧师 3333 • 长老 4444 • 同工 2222 • 会友 1111" : "Default PINs: Pastor 3333 • Elder 4444 • Leader 2222 • Member 1111"}
        </div>
        <div style="display:flex;flex-direction:column;gap:0.4rem;">
          ${accounts.map((a) => {
            const defPin = a.role === "pastor" ? "3333" : a.role === "elder" ? "4444" : a.role === "leader" ? "2222" : "1111";
            return `
              <button type="button" class="btn btn-sm quick-fill-acct" data-id="${esc(a.email || a.name)}" data-pin="${defPin}" style="justify-content:space-between;">
                <span><strong>${esc(a.name)}</strong> <small style="color:var(--text-muted);">(${a.roles.join(" & ").toUpperCase()})</small></span>
                <span style="font-size:0.75rem;color:var(--accent-public);">${zh ? "填入" : "Fill"}</span>
              </button>
            `;
          }).join("")}
        </div>
      </details>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelectorAll(".quick-fill-acct").forEach((b) => {
        b.addEventListener("click", () => {
          box.querySelector("#login-id-input").value = b.dataset.id;
          box.querySelector("#login-pw-input").value = b.dataset.pin;
        });
      });
      box.querySelector("#login-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        try {
          const res = await api("/api/auth/login", {
            method: "POST",
            body: JSON.stringify({
              identifier: fd.get("identifier"),
              password: fd.get("password"),
            }),
          });
          setAuthToken(res.token);
          closeModal();
          await bootstrap();
          toast(zh ? `欢迎回来，${res.user.name}！` : `Signed in as ${res.user.name}`);
          await navigate(state.activePlace);
        } catch (err) {
          toast(err.message, "error");
        }
      });
    }
  );
}

function openRegisterModal() {
  const zh = getLang() === "zh";
  openModal(
    zh ? `注册会友账号 — ${state.congregationMeta.full_name}` : `Register as Member — ${state.congregationMeta.full_name}`,
    `
      <form id="register-member-form">
        <p style="color:var(--text-secondary);font-size:0.9rem;">
          ${zh
            ? `注册成为 <strong>${esc(state.congregationMeta.full_name)}</strong> 会友，即可使用公共空间和专属个人空间（祷告日志、每日灵修、圣经知识清单与带人查经记录）。`
            : `Create your <strong>${esc(state.congregationMeta.full_name)}</strong> member account to access <strong>Public Place</strong> and your own private <strong>Personal Place</strong>.`}
        </p>
        <div class="form-group">
          <label>${zh ? "姓名" : "Full Name"}</label>
          <input class="form-control" name="name" required placeholder="e.g., Sarah Chen" />
        </div>
        <div class="form-group">
          <label>${zh ? "邮箱地址" : "Email Address"}</label>
          <input type="email" class="form-control" name="email" required placeholder="sarah@example.com" />
        </div>
        <div class="form-group">
          <label>${zh ? "设置登录密码 / PIN（至少4位）" : "Choose Password / PIN (min 4 chars)"}</label>
          <input type="password" class="form-control" name="password" required minlength="4" placeholder="••••" />
        </div>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">${zh ? "取消" : "Cancel"}</button>
          <button type="submit" class="btn btn-primary">${zh ? "创建会友账号" : "Create Member Account"}</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelector("#register-member-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        try {
          const res = await api("/api/auth/register", {
            method: "POST",
            body: JSON.stringify({
              name: fd.get("name"),
              email: fd.get("email"),
              password: fd.get("password"),
            }),
          });
          setAuthToken(res.token);
          closeModal();
          await bootstrap();
          toast(zh ? `欢迎加入 ${state.congregationMeta.full_name}，${res.user.name}！` : `Welcome to ${state.congregationMeta.full_name}, ${res.user.name}!`);
          await navigate("personal");
        } catch (err) {
          toast(err.message, "error");
        }
      });
    }
  );
}

async function handleLogout() {
  setAuthToken("");
  state.selectedPastoralMemberId = null;
  await bootstrap();
  toast(getLang() === "zh" ? "已退出登录（访客模式）" : "Signed out (Guest mode)");
  await navigate("public");
}

function openMobileSidebar() {
  document.getElementById("sidebar").classList.add("open");
  document.getElementById("sidebar-backdrop").classList.remove("hidden");
}

function closeMobileSidebar() {
  document.getElementById("sidebar").classList.remove("open");
  document.getElementById("sidebar-backdrop").classList.add("hidden");
}

async function init() {
  state.onNavigate = navigate;
  state.onSwitchCongregation = switchCongregation;
  state.onJumpToPastoralMember = jumpToPastoralMember;
  state.onOpenLogin = openLoginModal;

  // Apply saved Light / Warm Evening theme
  const applyTheme = (theme) => {
    const isEve = theme === "evening";
    if (isEve) document.documentElement.dataset.theme = "evening";
    else delete document.documentElement.dataset.theme;
    document.getElementById("theme-icon-moon")?.classList.toggle("hidden", isEve);
    document.getElementById("theme-icon-sun")?.classList.toggle("hidden", !isEve);
  };
  applyTheme(localStorage.getItem("sanctuary_theme") || "light");
  document.getElementById("theme-toggle-btn")?.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "evening" ? "light" : "evening";
    localStorage.setItem("sanctuary_theme", next);
    applyTheme(next);
    toast(next === "evening"
      ? (getLang() === "zh" ? "已切换至夜间会议护眼模式" : "Warm Evening Mode enabled")
      : (getLang() === "zh" ? "已切换至日间明亮模式" : "Light Sanctuary Mode enabled")
    );
  });

  // Register PWA Service Worker
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }

  document.querySelectorAll(".lang-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      setLang(btn.dataset.lang);
      applyTranslations();
      renderCongregationUI();
      renderSidebarUser();
      await navigate(state.activePlace);
    });
  });

  document.querySelectorAll("#congregation-grid .cong-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchCongregation(btn.dataset.cong));
  });

  document.querySelectorAll(".nav-item").forEach((btn) => {
    btn.addEventListener("click", () => navigate(btn.dataset.place));
  });

  document.getElementById("mobile-menu-btn").addEventListener("click", openMobileSidebar);
  document.getElementById("sidebar-backdrop").addEventListener("click", closeMobileSidebar);

  document.getElementById("modal-overlay").addEventListener("click", (e) => {
    if (e.target.id === "modal-overlay") closeModal();
  });
  document.getElementById("lightbox-close").addEventListener("click", closeLightbox);
  document.getElementById("lightbox-overlay").addEventListener("click", (e) => {
    if (e.target.id === "lightbox-overlay") closeLightbox();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeModal();
      closeLightbox();
    } else if (!document.getElementById("lightbox-overlay").classList.contains("hidden")) {
      if (e.key === "ArrowLeft") stepLightbox(-1);
      if (e.key === "ArrowRight") stepLightbox(1);
    }
  });

  // Support direct congregation & action URL deep links: /?cong=city&tab=calendar&action=connect
  const params = new URLSearchParams(window.location.search);
  const urlCong = (params.get("cong") || "").toLowerCase();
  if (["west", "city", "east", "lighthouse"].includes(urlCong)) {
    state.congregation = urlCong;
    localStorage.setItem("sanctuary_congregation", urlCong);
  }
  const urlTab = (params.get("tab") || "").toLowerCase();
  if (["home", "announcements", "sabbath", "calendar", "prayers", "photos", "ministries"].includes(urlTab)) {
    state.subTabs.public = urlTab;
  }
  const urlAction = (params.get("action") || "").toLowerCase();
  if (["connect", "prayer"].includes(urlAction)) {
    state.pendingDeepLinkAction = urlAction;
  }

  await bootstrap();
  syncUrlWithCongregation();
  await navigate("public");
}

init();
