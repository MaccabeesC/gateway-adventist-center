export const state = {
  congregation: localStorage.getItem("sanctuary_congregation") || "west",
  congregationMeta: { id: "west", name: "West", full_name: "Gateway West" },
  congregations: [],
  authToken: localStorage.getItem("sanctuary_auth_token") || "",
  user: null,
  loginAccounts: [],
  stats: {},
  spaceBanners: {},
  activePlace: "public",
  subTabs: {
    public: "home",
    personal: "today",
    leadership: "directory",
    pastoral: "care",
  },
  selectedPastoralMemberId: null,
  onNavigate: null,
  onSwitchCongregation: null,
  onJumpToPastoralMember: null,
  onOpenLogin: null,
};

export function setAuthToken(token) {
  state.authToken = token || "";
  if (state.authToken) localStorage.setItem("sanctuary_auth_token", state.authToken);
  else localStorage.removeItem("sanctuary_auth_token");
}

export function hasAnyRole(...roles) {
  if (!state.user) return false;
  const userRoles = Array.isArray(state.user.roles) ? state.user.roles : [state.user.role];
  return userRoles.some((r) => roles.includes(r));
}

export function canAccessPlace(place) {
  if (!state.user) return false;
  if (place === "public") return true;
  if (place === "personal") return hasAnyRole("member", "leader", "elder", "pastor");
  if (place === "leadership") return hasAnyRole("leader", "elder", "pastor");
  if (place === "pastoral") return hasAnyRole("pastor", "elder");
  if (place === "overview") return hasAnyRole("pastor", "elder");
  return false;
}

export function canAccessDirectoryClerk() {
  if (!state.user) return false;
  if (hasAnyRole("pastor", "elder")) return true;
  if (hasAnyRole("leader")) {
    const pos = (state.user.position || "").toLowerCase();
    const title = (state.user.title || "").toLowerCase();
    return pos.includes("secretar") || pos.includes("clerk") || (!pos && title.includes("secretar"));
  }
  return false;
}

export async function api(path, options = {}) {
  const headers = {
    "Content-Type": "application/json",
    "X-Congregation": state.congregation || "west",
    ...(state.authToken ? { "X-Auth-Token": state.authToken } : {}),
    ...(options.headers || {}),
  };
  const res = await fetch(path, { ...options, headers });
  const text = await res.text();
  let payload = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = { error: text };
  }
  if (!res.ok) {
    const msg = (payload && payload.error) || `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return payload;
}

export async function downloadCsv(apiPath, fallbackFilename) {
  try {
    const res = await fetch(apiPath, {
      headers: {
        "X-Congregation": state.congregation || "west",
        ...(state.authToken ? { "X-Auth-Token": state.authToken } : {}),
      },
    });
    if (!res.ok) throw new Error("Unable to export report");
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fallbackFilename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(`Exported ${fallbackFilename}`);
  } catch (err) {
    toast(err.message, "error");
  }
}

export function esc(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function formatDate(isoStr) {
  if (!isoStr) return "";
  const clean = isoStr.slice(0, 10);
  const parts = clean.split("-");
  if (parts.length !== 3) return isoStr;
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function formatShortDate(isoStr) {
  if (!isoStr) return { mon: "", day: "", dow: "" };
  const parts = isoStr.slice(0, 10).split("-");
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  return {
    mon: d.toLocaleDateString("en-US", { month: "short" }),
    day: String(d.getDate()),
    dow: d.toLocaleDateString("en-US", { weekday: "short" }),
  };
}

export function todayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function toast(message, type = "success") {
  const container = document.getElementById("toast-container");
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    el.style.transform = "translateY(6px)";
    el.style.transition = "all 0.2s ease";
    setTimeout(() => el.remove(), 220);
  }, 3000);
}

export function openModal(title, bodyHtml, onMount) {
  const overlay = document.getElementById("modal-overlay");
  const box = document.getElementById("modal-box");
  box.innerHTML = `
    <div class="modal-head">
      <h3>${esc(title)}</h3>
      <button type="button" class="icon-btn" id="modal-close-x" aria-label="Close modal">&times;</button>
    </div>
    <div class="modal-body">${bodyHtml}</div>
  `;
  overlay.classList.remove("hidden");
  box.querySelector("#modal-close-x").addEventListener("click", closeModal);
  if (onMount) onMount(box);
}

export function closeModal() {
  document.getElementById("modal-overlay").classList.add("hidden");
  document.getElementById("modal-box").innerHTML = "";
}

let lightboxPhotos = [];
let lightboxIdx = 0;

function renderLightboxCurrent() {
  const content = document.getElementById("lightbox-content");
  const photo = lightboxPhotos[lightboxIdx];
  if (!photo) return;
  const multi = lightboxPhotos.length > 1;
  content.innerHTML = `
    ${multi ? `<button type="button" class="lightbox-nav prev" id="lb-prev" aria-label="Previous photo">&lsaquo;</button>` : ""}
    <img src="${esc(photo.file_path)}" alt="${esc(photo.title)}" />
    ${multi ? `<button type="button" class="lightbox-nav next" id="lb-next" aria-label="Next photo">&rsaquo;</button>` : ""}
    <div class="lightbox-meta">
      <h3 class="serif" style="color:#fff;margin-bottom:0.25rem;">${esc(photo.title)}</h3>
      <div style="font-size:0.86rem;opacity:0.85;margin-bottom:0.4rem;">
        ${multi ? `<span>${lightboxIdx + 1} / ${lightboxPhotos.length}</span> &bull; ` : ""}
        ${esc(photo.event_name)} &bull; ${formatDate(photo.event_date)} &bull; Shared by ${esc(photo.uploaded_by)}
      </div>
      <p style="max-width:680px;margin:0 auto;font-size:0.93rem;">${esc(photo.caption)}</p>
    </div>
  `;
  content.querySelector("#lb-prev")?.addEventListener("click", (e) => {
    e.stopPropagation();
    stepLightbox(-1);
  });
  content.querySelector("#lb-next")?.addEventListener("click", (e) => {
    e.stopPropagation();
    stepLightbox(1);
  });
}

export function stepLightbox(delta) {
  if (!lightboxPhotos.length) return;
  lightboxIdx = (lightboxIdx + delta + lightboxPhotos.length) % lightboxPhotos.length;
  renderLightboxCurrent();
}

export function openLightbox(photoOrList, startIdx = 0) {
  if (Array.isArray(photoOrList)) {
    lightboxPhotos = photoOrList;
    lightboxIdx = Math.max(0, Math.min(startIdx, photoOrList.length - 1));
  } else {
    lightboxPhotos = [photoOrList];
    lightboxIdx = 0;
  }
  const overlay = document.getElementById("lightbox-overlay");
  renderLightboxCurrent();
  overlay.classList.remove("hidden");
}

export function closeLightbox() {
  document.getElementById("lightbox-overlay").classList.add("hidden");
  lightboxPhotos = [];
}

export function heroBannerAttrs(place) {
  const url = state.spaceBanners && state.spaceBanners[place];
  if (!url) return "";
  return ` has-banner" style="background-image:url('${esc(url)}')`;
}

export function openSpaceBannerModal(place, spaceTitle, onDone) {
  const currentUrl = (state.spaceBanners && state.spaceBanners[place]) || "";
  let imageDataUrl = "";

  openModal(
    `Edit Cover Picture — ${spaceTitle}`,
    `
      <form id="space-banner-form">
        <p style="color:var(--text-secondary);font-size:0.9rem;">Upload a custom cover photograph for <strong>${esc(state.congregationMeta.full_name)} — ${esc(spaceTitle)}</strong>.</p>
        <div class="form-group">
          <label>Choose Image (JPG, PNG, WEBP)</label>
          <input type="file" accept="image/*" class="form-control" id="banner-file-input" />
          <div id="banner-preview-wrap" style="margin-top:0.75rem;${currentUrl ? "" : "display:none;"}">
            <img id="banner-preview-img" src="${esc(currentUrl)}" alt="Cover preview" style="width:100%;max-height:190px;object-fit:cover;border-radius:12px;border:1px solid var(--border);" />
          </div>
        </div>
        <div class="modal-footer">
          ${currentUrl ? `<button type="button" class="btn btn-danger" id="banner-remove-btn">Remove Picture</button>` : ""}
          <button type="button" class="btn" id="cancel-m">Cancel</button>
          <button type="submit" class="btn btn-primary">Save Cover Picture</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      const fileInput = box.querySelector("#banner-file-input");
      const previewWrap = box.querySelector("#banner-preview-wrap");
      const previewImg = box.querySelector("#banner-preview-img");

      fileInput.addEventListener("change", () => {
        const file = fileInput.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          imageDataUrl = reader.result;
          previewImg.src = imageDataUrl;
          previewWrap.style.display = "block";
        };
        reader.readAsDataURL(file);
      });

      box.querySelector("#banner-remove-btn")?.addEventListener("click", async () => {
        try {
          await api(`/api/spaces/${place}/banner`, {
            method: "POST",
            body: JSON.stringify({ image_data: "" }),
          });
          delete state.spaceBanners[place];
          toast(`${spaceTitle} cover picture removed`);
          closeModal();
          if (onDone) onDone();
        } catch (err) {
          toast(err.message, "error");
        }
      });

      box.querySelector("#space-banner-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        if (!imageDataUrl) {
          toast("Please choose an image file to upload", "error");
          return;
        }
        try {
          const res = await api(`/api/spaces/${place}/banner`, {
            method: "POST",
            body: JSON.stringify({ image_data: imageDataUrl }),
          });
          state.spaceBanners[place] = res.banner_image;
          toast(`${spaceTitle} cover picture updated!`);
          closeModal();
          if (onDone) onDone();
        } catch (err) {
          toast(err.message, "error");
        }
      });
    }
  );
}

export function renderAccessGate({ title, description, requiredRole }) {
  return `
    <div class="card access-gate">
      <div class="access-gate-icon">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
      </div>
      <h2 class="serif" style="margin-bottom:0.45rem;">${esc(title)}</h2>
      <p style="color:var(--text-secondary);margin-bottom:1.35rem;">${esc(description)}</p>
      <div style="display:flex;justify-content:center;gap:0.65rem;flex-wrap:wrap;">
        <button class="btn btn-primary" id="gate-signin-btn">Sign In</button>
        <button class="btn" id="gate-public-btn">Return to Public Place</button>
      </div>
      <p style="font-size:0.78rem;color:var(--text-muted);margin-top:1rem;">
        Required permission: <strong>${esc(requiredRole)}</strong>
      </p>
    </div>
  `;
}

export function bindAccessGate(root) {
  const si = root.querySelector("#gate-signin-btn");
  if (si && state.onOpenLogin) {
    si.addEventListener("click", () => state.onOpenLogin());
  }
  const pub = root.querySelector("#gate-public-btn");
  if (pub && state.onNavigate) {
    pub.addEventListener("click", () => state.onNavigate("public"));
  }
}
