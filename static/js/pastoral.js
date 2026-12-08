import {
  api,
  bindAccessGate,
  canAccessPlace,
  closeModal,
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

const CHURCH_POSITIONS = [
  "Pastor",
  "Elder",
  "Secretary",
  "Treasurer",
  "Sabbath School Coordinator",
  "Evangelism Coordinator",
  "Worship Coordinator",
  "Care Group Leader",
];

let pastoralSearch = "";

export async function renderPastoralPlace(root) {
  if (!canAccessPlace("pastoral")) {
    root.innerHTML = renderAccessGate({
      title: "Pastoral Place — Pastor & Elders Only",
      description: "Visitation records and confidential pastoral notes on each member and seeker are only available to the Pastor and local congregation Elders.",
      requiredRole: "Pastor / Elder",
    });
    bindAccessGate(root);
    return;
  }

  const isPastor = hasAnyRole("pastor", "elder");
  let tab = state.subTabs.pastoral || "care";
  if (tab === "roles" && !isPastor) {
    tab = "care";
    state.subTabs.pastoral = "care";
  }
  const zh = getLang() === "zh";
  const [overview, congUsers] = await Promise.all([
    api("/api/pastoral/overview"),
    isPastor ? api("/api/pastoral/users") : Promise.resolve([]),
  ]);
  const { people, visits, absentees = [] } = overview;

  if (!state.selectedPastoralMemberId && people.length > 0) {
    state.selectedPastoralMemberId = people[0].id;
  }

  const pendingFollowups = visits.filter((v) => v.follow_up_status === "Needs Follow-up");

  const selectedDetail = state.selectedPastoralMemberId && tab === "care"
    ? await api(`/api/pastoral/member/${state.selectedPastoralMemberId}`)
    : null;

  const q = pastoralSearch.trim().toLowerCase();
  const filteredPeople = people.filter((p) =>
    !q || p.full_name.toLowerCase().includes(q) || p.status.toLowerCase().includes(q) || (p.household || "").toLowerCase().includes(q)
  );

  root.innerHTML = `
    <section class="space-hero theme-pastoral${heroBannerAttrs("pastoral")}">
      <div>
        <div class="space-kicker kicker-pastoral">${esc(state.congregationMeta.full_name)} &bull; ${esc(t("past_kicker"))}</div>
        <h1>${esc(t("space_pastoral"))}</h1>
        <p>${esc(t("past_desc"))}</p>
      </div>
      <div class="hero-actions">
        <button class="btn btn-pastoral" id="past-log-visit">${esc(t("btn_log_visit"))}</button>
        <button class="btn" id="past-add-note">${esc(t("btn_add_note"))}</button>
        ${isPastor ? `<button class="btn" id="past-edit-banner">${esc(t("btn_cover_photo"))}</button>` : ""}
      </div>
    </section>

    <div class="pastoral-banner">
      <span>🔒</span>
      <div>
        <strong>${zh ? "机密牧养档案：" : "Confidential Pastoral Care Record:"}</strong>
        ${zh ? "仅牧师与本堂长老可见。探访详情与牧养笔记绝不会出现在公共或同工空间。" : "Only visible to the Pastor and local Elders. Visitation details and member notes are never shown in Public or Leadership places."}
      </div>
    </div>

    <div class="stats-strip">
      <div class="stat-card">
        <div class="stat-label">${zh ? "本堂会友与慕道友" : "Members & Seekers"}</div>
        <div class="stat-value">${people.length}</div>
        <div class="stat-sub">${zh ? "与教会名录联动" : "Linked to Church Directory"}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">${zh ? "已记录探访" : "Visits Recorded"}</div>
        <div class="stat-value">${visits.length}</div>
        <div class="stat-sub">${zh ? "家访、查经、电话与迎宾" : "Home, study, call & connect"}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">${zh ? "待跟进回访" : "Needs Follow-up"}</div>
        <div class="stat-value" style="color:${pendingFollowups.length ? "var(--warning)" : "var(--success)"};">${pendingFollowups.length}</div>
        <div class="stat-sub">${zh ? "优先关怀事项" : "Priority pastoral touchpoints"}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">${zh ? "缺席关怀预警" : "Absentee Care Alerts"}</div>
        <div class="stat-value" style="color:${absentees.length ? "var(--danger)" : "var(--success)"};">${absentees.length}</div>
        <div class="stat-sub">${zh ? "连续 2+ 安息日未出席" : "Missed 2+ consecutive Sabbaths"}</div>
      </div>
    </div>

    <div class="subtabs" id="past-subtabs">
      <button class="subtab ${tab === "care" ? "active" : ""}" data-tab="care">
        ${esc(t("tab_care"))} <span class="subtab-count">${people.length}</span>
      </button>
      ${isPastor ? `
        <button class="subtab ${tab === "roles" ? "active" : ""}" data-tab="roles">
          🔐 ${esc(t("tab_roles"))} <span class="subtab-count">${congUsers.length}</span>
        </button>
      ` : ""}
    </div>

    ${tab === "roles" ? renderRolesManagementTab(congUsers, zh) : `
      ${absentees.length > 0 ? `
        <div class="card" style="border-left:4px solid var(--danger);background:#FFF9F9;">
          <div style="font-size:0.78rem;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:var(--danger);margin-bottom:0.55rem;">
            🚨 ${zh ? "缺席自动关怀预警（连续 2+ 次未出席安息日崇拜）" : "Absentee Care Alerts — Missed 2+ Consecutive Worship Services"}
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:0.65rem;">
            ${absentees.map((a) => `
              <button class="btn btn-sm followup-chip" data-pid="${a.person_id}" style="background:#fff;border-color:#E7B8B5;">
                <strong>${esc(a.full_name)}</strong>
                <span class="badge badge-red">${a.missed_services} ${zh ? "次未到" : "missed"}</span>
                ${a.last_attended_date ? `<span style="color:var(--text-muted);font-size:0.77rem;">${zh ? "上次" : "Last"}: ${formatDate(a.last_attended_date)}</span>` : ""}
              </button>
            `).join("")}
          </div>
        </div>
      ` : ""}

      ${pendingFollowups.length > 0 ? `
        <div class="card" style="border-left:4px solid var(--warning);background:#FFFDF8;">
          <div style="font-size:0.78rem;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:var(--warning);margin-bottom:0.55rem;">
            ⏰ ${zh ? "优先待回访与新访客迎宾卡" : "Priority Follow-ups & Connect Cards"}
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:0.65rem;">
            ${pendingFollowups.map((v) => `
              <button class="btn btn-sm followup-chip" data-pid="${v.person_id}" style="background:#fff;border-color:#E7C896;">
                <strong>${esc(v.person_name)}</strong>
                <span style="color:var(--text-muted);">&bull; ${esc(v.visit_type)} ${v.follow_up_date ? `(${formatDate(v.follow_up_date)})` : ""}</span>
              </button>
            `).join("")}
          </div>
        </div>
      ` : ""}

      <div class="pastoral-layout">
        <!-- Left Member Selector -->
        <div class="card" style="padding:1.1rem;">
          <h3 class="serif" style="font-size:1.12rem;margin-bottom:0.65rem;">${zh ? "羊群关怀名录" : "Flock Care Directory"}</h3>
          <input type="search" id="pastoral-search" class="form-control" style="width:100%;margin-bottom:0.8rem;" placeholder="${zh ? "搜索会友或慕道友..." : "Search member or seeker..."}" value="${esc(pastoralSearch)}" />
          <div style="max-height:560px;overflow-y:auto;">
            ${filteredPeople.map((p) => `
              <div class="member-list-item ${p.id === state.selectedPastoralMemberId ? "active" : ""}" data-pid="${p.id}">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:0.4rem;">
                  <strong style="font-size:0.92rem;">${esc(p.full_name)}</strong>
                  <span class="badge ${p.status === "Member" ? "badge-green" : p.status === "Seeker" ? "badge-amber" : "badge-blue"}">${esc(p.status)}</span>
                </div>
                <div style="font-size:0.78rem;color:var(--text-muted);margin-top:0.25rem;display:flex;justify-content:space-between;flex-wrap:wrap;gap:0.3rem;">
                  <span>${p.last_visit_date ? `Last visit: ${formatDate(p.last_visit_date)}` : "No visits yet"}</span>
                  <span>${p.visit_count} visits &bull; ${p.note_count} notes</span>
                </div>
                ${p.pending_followups > 0 || p.flagged_notes > 0 ? `
                  <div style="margin-top:0.35rem;display:flex;gap:0.35rem;flex-wrap:wrap;">
                    ${p.pending_followups > 0 ? `<span class="badge badge-amber">Follow-up Needed</span>` : ""}
                    ${p.flagged_notes > 0 ? `<span class="badge badge-plum">⭐ Flagged Note</span>` : ""}
                  </div>
                ` : ""}
              </div>
            `).join("")}
          </div>
        </div>

        <!-- Right Selected Member Care Profile -->
        <div id="pastoral-profile-pane" style="display:flex;flex-direction:column;gap:1.1rem;">
          ${selectedDetail ? renderMemberCareProfile(selectedDetail) : `<div class="empty-state">Select a member or seeker to view their pastoral records.</div>`}
        </div>
      </div>
    `}
  `;

  root.querySelectorAll("#past-subtabs .subtab").forEach((b) => {
    b.addEventListener("click", () => {
      state.subTabs.pastoral = b.dataset.tab;
      renderPastoralPlace(root);
    });
  });

  // Wire events
  root.querySelector("#past-log-visit").addEventListener("click", () =>
    showVisitModal(people, state.selectedPastoralMemberId, () => renderPastoralPlace(root))
  );
  root.querySelector("#past-add-note").addEventListener("click", () =>
    showNoteModal(people, state.selectedPastoralMemberId, () => renderPastoralPlace(root))
  );
  root.querySelector("#past-edit-banner")?.addEventListener("click", () =>
    openSpaceBannerModal("pastoral", "Pastoral Place", () => renderPastoralPlace(root))
  );

  if (tab === "roles") {
    root.querySelector("#add-acct-btn")?.addEventListener("click", () => showCreateAccountModal(() => renderPastoralPlace(root)));
    root.querySelectorAll(".role-assign-sel").forEach((sel) => {
      sel.addEventListener("change", async () => {
        const u = congUsers.find((x) => x.id === Number(sel.dataset.id));
        const nextRole = sel.value;
        await api(`/api/pastoral/users/${u.id}`, {
          method: "PUT",
          body: JSON.stringify({ role: nextRole }),
        });
        toast(`${u.name} is now assigned as ${nextRole.toUpperCase()}`);
        renderPastoralPlace(root);
      });
    });
    root.querySelectorAll(".pos-assign-sel").forEach((sel) => {
      sel.addEventListener("change", async () => {
        const u = congUsers.find((x) => x.id === Number(sel.dataset.id));
        const nextPos = sel.value;
        const payload = { position: nextPos };
        if (nextPos === "Elder" && u.role !== "pastor") payload.role = "elder";
        else if (nextPos && u.role === "member") payload.role = "leader";
        await api(`/api/pastoral/users/${u.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        toast(nextPos ? `${u.name} assigned as ${nextPos}` : `Cleared leadership position for ${u.name}`);
        renderPastoralPlace(root);
      });
    });
    root.querySelectorAll(".toggle-media-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const u = congUsers.find((x) => x.id === Number(btn.dataset.id));
        const currentlyHas = (u.roles || []).includes("media_uploader");
        await api(`/api/pastoral/users/${u.id}`, {
          method: "PUT",
          body: JSON.stringify({ can_upload_photos: !currentlyHas }),
        });
        toast(!currentlyHas ? `${u.name} designated as Photo Uploader 📷` : `Removed Photo Uploader permission from ${u.name}`);
        renderPastoralPlace(root);
      });
    });
    root.querySelectorAll(".reset-pin-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const u = congUsers.find((x) => x.id === Number(btn.dataset.id));
        openModal(
          `Update Account — ${u.name}`,
          `
            <form id="upd-acct-form">
              <div class="form-group">
                <label>Church Leadership Position</label>
                <select class="form-control" name="position">
                  <option value="">— None / General Member —</option>
                  ${CHURCH_POSITIONS.map((p) => `<option value="${esc(p)}" ${u.position === p ? "selected" : ""}>${esc(p)}</option>`).join("")}
                </select>
              </div>
              <div class="form-group">
                <label>Title / Ministry Role</label>
                <input class="form-control" name="title" value="${esc(u.title || "")}" />
              </div>
              <div class="form-group">
                <label>New Password / PIN (leave blank to keep current)</label>
                <input type="password" class="form-control" name="password" placeholder="New PIN or password" />
              </div>
              <div class="modal-footer">
                <button type="button" class="btn" id="cancel-m">Cancel</button>
                <button type="submit" class="btn btn-pastoral">Save Account</button>
              </div>
            </form>
          `,
          (box) => {
            box.querySelector("#cancel-m").addEventListener("click", closeModal);
            box.querySelector("#upd-acct-form").addEventListener("submit", async (e) => {
              e.preventDefault();
              const fd = new FormData(e.target);
              await api(`/api/pastoral/users/${u.id}`, {
                method: "PUT",
                body: JSON.stringify({ position: fd.get("position"), title: fd.get("title"), password: fd.get("password") }),
              });
              toast("Account updated");
              closeModal();
              renderPastoralPlace(root);
            });
          }
        );
      });
    });
    return;
  }

  const searchInput = root.querySelector("#pastoral-search");
  if (searchInput) {
    searchInput.addEventListener("input", (e) => {
      pastoralSearch = e.target.value;
      renderPastoralPlace(root).then(() => {
        const next = root.querySelector("#pastoral-search");
        if (next) {
          next.focus();
          next.setSelectionRange(pastoralSearch.length, pastoralSearch.length);
        }
      });
    });
  }

  root.querySelectorAll(".member-list-item, .followup-chip").forEach((el) => {
    el.addEventListener("click", () => {
      state.selectedPastoralMemberId = Number(el.dataset.pid);
      renderPastoralPlace(root);
    });
  });

  root.querySelector("#profile-log-visit")?.addEventListener("click", () =>
    showVisitModal(people, state.selectedPastoralMemberId, () => renderPastoralPlace(root))
  );
  root.querySelector("#profile-add-note")?.addEventListener("click", () =>
    showNoteModal(people, state.selectedPastoralMemberId, () => renderPastoralPlace(root))
  );

  root.querySelectorAll(".complete-visit-btn").forEach((b) => {
    b.addEventListener("click", async () => {
      const v = selectedDetail.visits.find((x) => x.id === Number(b.dataset.id));
      await api(`/api/pastoral/visits/${v.id}`, {
        method: "PUT",
        body: JSON.stringify({ ...v, follow_up_status: "Completed" }),
      });
      toast("Follow-up marked completed");
      renderPastoralPlace(root);
    });
  });

  root.querySelectorAll(".del-visit-btn").forEach((b) => {
    b.addEventListener("click", async () => {
      if (!confirm("Delete this visitation record?")) return;
      await api(`/api/pastoral/visits/${b.dataset.id}`, { method: "DELETE" });
      toast("Visitation record removed");
      renderPastoralPlace(root);
    });
  });

  root.querySelectorAll(".flag-note-btn").forEach((b) => {
    b.addEventListener("click", async () => {
      const n = selectedDetail.notes.find((x) => x.id === Number(b.dataset.id));
      await api(`/api/pastoral/notes/${n.id}`, {
        method: "PUT",
        body: JSON.stringify({ is_flagged: !n.is_flagged }),
      });
      renderPastoralPlace(root);
    });
  });

  root.querySelectorAll(".del-note-btn").forEach((b) => {
    b.addEventListener("click", async () => {
      if (!confirm("Delete this private pastoral note?")) return;
      await api(`/api/pastoral/notes/${b.dataset.id}`, { method: "DELETE" });
      toast("Pastoral note deleted");
      renderPastoralPlace(root);
    });
  });
}

function renderRolesManagementTab(users, zh) {
  return `
    <div class="card">
      <div class="toolbar" style="margin-bottom:1rem;">
        <div>
          <h3 class="serif" style="font-size:1.22rem;">🔐 ${zh ? `${state.congregationMeta.full_name} 同工与会友权限管理` : `${state.congregationMeta.full_name} Leaders & Role Authorization`}</h3>
          <span style="font-size:0.83rem;color:var(--text-muted);">${zh ? "由牧师任命或取消本堂同工（Leader）权限、指定活动照片上传专员（Photo Uploader）或重置密码。" : "Promote members to Leaders, designate who is allowed to upload Event Photos, or reset passwords for this congregation."}</span>
        </div>
        <button class="btn btn-pastoral btn-sm" id="add-acct-btn">+ ${zh ? "创建同工/会友账号" : "Create Account"}</button>
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>${zh ? "姓名" : "Name"}</th>
              <th>${zh ? "邮箱" : "Email"}</th>
              <th>${zh ? "头衔" : "Title"}</th>
              <th>${zh ? "教会职分与权限" : "Leadership Position & Access"}</th>
              <th style="text-align:right;">${zh ? "牧师授权操作" : "Authorization"}</th>
            </tr>
          </thead>
          <tbody>
            ${users.map((u) => {
              const hasMedia = (u.roles || []).includes("media_uploader");
              return `
                <tr>
                  <td><strong>${esc(u.name)}</strong></td>
                  <td>${esc(u.email || "—")}</td>
                  <td>${esc(u.title || "—")}</td>
                  <td>
                    <div style="display:flex;gap:0.35rem;flex-wrap:wrap;">
                      ${u.position ? `<span class="badge badge-blue">🏛️ ${esc(u.position)}</span>` : ""}
                      <span class="badge ${u.role === "pastor" || u.role === "elder" ? "badge-plum" : u.role === "leader" ? "badge-blue" : "badge-green"}">
                        ${u.role === "pastor" ? "PASTOR • TOP AUTHORITY" : u.role === "elder" ? "ELDER • TOP AUTHORITY" : u.role.toUpperCase()}
                      </span>
                      ${u.role === "pastor" || u.role === "elder" || hasMedia ? `<span class="badge badge-amber">📷 ${zh ? "照片上传员" : "PHOTO UPLOADER"}</span>` : ""}
                    </div>
                  </td>
                  <td style="text-align:right;white-space:nowrap;">
                    ${u.role !== "pastor" ? `
                      <select class="form-control pos-assign-sel" data-id="${u.id}" title="${zh ? "指定教会8大领袖职分" : "Assign Gateway Leadership Position"}" style="display:inline-block;width:auto;max-width:175px;padding:0.32rem 0.45rem;font-size:0.8rem;margin-right:0.3rem;">
                        <option value="">${zh ? "— 职分 —" : "— Position —"}</option>
                        ${CHURCH_POSITIONS.filter((p) => p !== "Pastor").map((p) => `<option value="${esc(p)}" ${u.position === p ? "selected" : ""}>${esc(p)}</option>`).join("")}
                      </select>
                      <select class="form-control role-assign-sel" data-id="${u.id}" style="display:inline-block;width:auto;padding:0.32rem 0.45rem;font-size:0.8rem;margin-right:0.3rem;">
                        <option value="member" ${u.role === "member" ? "selected" : ""}>${zh ? "会友 Member" : "Member"}</option>
                        <option value="leader" ${u.role === "leader" ? "selected" : ""}>${zh ? "同工 Leader" : "Leader"}</option>
                        <option value="elder" ${u.role === "elder" ? "selected" : ""}>${zh ? "长老 Elder (最高权限)" : "Elder (Top Authority)"}</option>
                      </select>
                      <button class="btn btn-sm toggle-media-btn" data-id="${u.id}">
                        ${hasMedia ? (zh ? "取消上传权" : "Revoke 📷") : (zh ? "指定照片上传" : "Assign 📷")}
                      </button>
                    ` : `<span style="font-size:0.8rem;color:var(--text-muted);margin-right:0.5rem;">${zh ? "牧师全权" : "Full Pastor Rights"}</span>`}
                    <button class="btn btn-sm reset-pin-btn" data-id="${u.id}">${zh ? "编辑/密码" : "Edit / PIN"}</button>
                  </td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function showCreateAccountModal(onDone) {
  openModal(
    `Create Account — ${state.congregationMeta.full_name}`,
    `
      <form id="create-acct-form">
        <div class="form-row">
          <div class="form-group">
            <label>Full Name</label>
            <input class="form-control" name="name" required placeholder="e.g., Elder John Lee" />
          </div>
          <div class="form-group">
            <label>Role</label>
            <select class="form-control" name="role">
              <option value="elder">Elder (Highest Authority — All 4 Places & Congregations)</option>
              <option value="leader" selected>Leader (Public + Personal + Own Leadership Place)</option>
              <option value="member">Member (Public + Personal Place)</option>
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Email</label>
            <input type="email" class="form-control" name="email" placeholder="john@gatewayadventist.org" />
          </div>
          <div class="form-group">
            <label>Initial Password / PIN</label>
            <input class="form-control" name="password" required value="2222" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Church Leadership Position</label>
            <select class="form-control" name="position">
              <option value="">— None / General Member —</option>
              ${CHURCH_POSITIONS.filter((p) => p !== "Pastor").map((p) => `<option value="${esc(p)}">${esc(p)}</option>`).join("")}
            </select>
          </div>
          <div class="form-group">
            <label>Title / Ministry Office (optional)</label>
            <input class="form-control" name="title" placeholder="e.g., Head Elder, Youth Care Group" />
          </div>
        </div>
        <label class="checkbox-row">
          <input type="checkbox" name="can_upload_photos" />
          📷 Designate as Event Photo Uploader for ${esc(state.congregationMeta.full_name)}
        </label>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">Cancel</button>
          <button type="submit" class="btn btn-pastoral">Create Account</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelector("#create-acct-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const payload = {
          name: fd.get("name"),
          role: fd.get("role"),
          position: fd.get("position") || "",
          email: fd.get("email"),
          password: fd.get("password"),
          title: fd.get("title"),
          can_upload_photos: fd.get("can_upload_photos") === "on",
        };
        try {
          await api("/api/pastoral/users", { method: "POST", body: JSON.stringify(payload) });
          toast(`Account created for ${payload.name}!`);
          closeModal();
          onDone();
        } catch (err) {
          toast(err.message, "error");
        }
      });
    }
  );
}

function renderMemberCareProfile({ person, visits, notes }) {
  return `
    <div class="card">
      <div class="card-header" style="margin-bottom:0.5rem;">
        <div>
          <div style="display:flex;align-items:center;gap:0.55rem;flex-wrap:wrap;">
            <h2 class="serif" style="font-size:1.45rem;">${esc(person.full_name)}</h2>
            <span class="badge ${person.status === "Member" ? "badge-green" : person.status === "Seeker" ? "badge-amber" : "badge-blue"}">${esc(person.status)}</span>
            ${person.household ? `<span class="badge">${esc(person.household)}</span>` : ""}
          </div>
          <div style="font-size:0.84rem;color:var(--text-secondary);margin-top:0.35rem;display:flex;flex-wrap:wrap;gap:0.9rem;">
            ${person.phone ? `<span>📞 ${esc(person.phone)}</span>` : ""}
            ${person.email ? `<span>✉️ ${esc(person.email)}</span>` : ""}
            ${person.address ? `<span>🏠 ${esc(person.address)}</span>` : ""}
          </div>
          ${person.seeker_stage || person.ministries || person.baptism_date ? `
            <div style="font-size:0.82rem;color:var(--text-muted);margin-top:0.35rem;">
              ${person.baptism_date ? `Baptized: <strong>${formatDate(person.baptism_date)}</strong> &bull; ` : ""}
              ${person.seeker_stage ? `Bible Study: <strong>${esc(person.seeker_stage)}</strong> &bull; ` : ""}
              ${person.ministries ? `Ministries: ${esc(person.ministries)}` : ""}
            </div>
          ` : ""}
        </div>
        <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
          <button class="btn btn-pastoral btn-sm" id="profile-log-visit">+ Log Visit</button>
          <button class="btn btn-sm" id="profile-add-note">+ Private Note</button>
        </div>
      </div>
    </div>

    <!-- Private Notes -->
    <div class="card">
      <div class="card-header">
        <h3 class="serif" style="font-size:1.18rem;">Private Pastoral Notes (${notes.length})</h3>
      </div>
      ${notes.length === 0 ? `<div class="empty-state">No confidential notes for ${esc(person.full_name)} yet.</div>` : notes.map((n) => `
        <div class="note-card ${n.is_flagged ? "flagged" : ""}">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;margin-bottom:0.4rem;">
            <div style="display:flex;align-items:center;gap:0.45rem;">
              <span class="badge badge-plum">${esc(n.category)}</span>
              ${n.is_flagged ? `<span class="badge badge-amber">⭐ Flagged</span>` : ""}
              <span style="font-size:0.78rem;color:var(--text-muted);">${formatDate(n.created_at)} &bull; ${esc(n.created_by)}</span>
            </div>
            <div style="display:flex;gap:0.35rem;">
              <button class="btn btn-sm flag-note-btn" data-id="${n.id}">${n.is_flagged ? "Unflag" : "⭐ Flag"}</button>
              <button class="btn btn-sm btn-danger del-note-btn" data-id="${n.id}">&times;</button>
            </div>
          </div>
          <p style="margin:0;color:var(--text);white-space:pre-line;font-size:0.92rem;">${esc(n.note)}</p>
        </div>
      `).join("")}
    </div>

    <!-- Visitation Records -->
    <div class="card">
      <div class="card-header">
        <h3 class="serif" style="font-size:1.18rem;">Visitation History (${visits.length})</h3>
      </div>
      ${visits.length === 0 ? `<div class="empty-state">No visits logged for ${esc(person.full_name)} yet.</div>` : visits.map((v) => `
        <div class="timeline-item">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:0.5rem;margin-bottom:0.45rem;">
            <div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;">
              <strong>${formatDate(v.visit_date)}</strong>
              <span class="badge badge-plum">${esc(v.visit_type)}</span>
              <span class="badge ${v.follow_up_status === "Needs Follow-up" ? "badge-amber" : v.follow_up_status === "Scheduled" ? "badge-blue" : "badge-green"}">
                ${esc(v.follow_up_status)}
              </span>
            </div>
            <div style="display:flex;gap:0.35rem;">
              ${v.follow_up_status !== "Completed" ? `<button class="btn btn-sm complete-visit-btn" data-id="${v.id}">✓ Mark Done</button>` : ""}
              <button class="btn btn-sm btn-danger del-visit-btn" data-id="${v.id}">&times;</button>
            </div>
          </div>
          <div style="font-size:0.8rem;color:var(--text-muted);margin-bottom:0.45rem;">Visitors: ${esc(v.visitors)}</div>
          <p style="margin:0 0 0.5rem;color:var(--text);white-space:pre-line;font-size:0.92rem;">${esc(v.summary)}</p>
          ${v.prayer_points ? `
            <div style="font-size:0.85rem;color:#452E56;background:#F6F1FA;padding:0.5rem 0.75rem;border-radius:8px;margin-bottom:0.35rem;">
              <strong>🙏 Prayer Points:</strong> ${esc(v.prayer_points)}
            </div>
          ` : ""}
          ${v.follow_up_date ? `<div style="font-size:0.8rem;color:var(--text-muted);">Next Follow-up Target: <strong>${formatDate(v.follow_up_date)}</strong></div>` : ""}
        </div>
      `).join("")}
    </div>
  `;
}

function showVisitModal(people, defaultPersonId, onDone) {
  openModal(
    "Log Pastoral Visitation",
    `
      <form id="visit-form">
        <div class="form-row">
          <div class="form-group">
            <label>Member / Seeker</label>
            <select class="form-control" name="person_id" required>
              ${people.map((p) => `<option value="${p.id}" ${p.id === defaultPersonId ? "selected" : ""}>${esc(p.full_name)} (${esc(p.status)})</option>`).join("")}
            </select>
          </div>
          <div class="form-group">
            <label>Visit Date</label>
            <input type="date" class="form-control" name="visit_date" required value="${todayISO()}" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Visit Type</label>
            <select class="form-control" name="visit_type">
              <option>Home Visit</option>
              <option>Bible Study</option>
              <option>Phone Call</option>
              <option>Hospital Visit</option>
              <option>Coffee / Mentoring</option>
              <option>Counseling</option>
              <option>Bereavement Care</option>
            </select>
          </div>
          <div class="form-group">
            <label>Visitors Present</label>
            <input class="form-control" name="visitors" value="${esc(state.user?.name || "")}" />
          </div>
        </div>
        <div class="form-group">
          <label>Visitation Summary</label>
          <textarea class="form-control" name="summary" rows="4" required placeholder="Key conversation points, spiritual encouragement, family needs..."></textarea>
        </div>
        <div class="form-group">
          <label>Prayer Points</label>
          <input class="form-control" name="prayer_points" placeholder="Specific things to keep praying over..." />
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Follow-up Status</label>
            <select class="form-control" name="follow_up_status">
              <option>Completed</option>
              <option>Needs Follow-up</option>
              <option>Scheduled</option>
            </select>
          </div>
          <div class="form-group">
            <label>Follow-up Date (optional)</label>
            <input type="date" class="form-control" name="follow_up_date" />
          </div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">Cancel</button>
          <button type="submit" class="btn btn-pastoral">Save Visitation Record</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelector("#visit-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = Object.fromEntries(new FormData(e.target).entries());
        payload.person_id = Number(payload.person_id);
        try {
          await api("/api/pastoral/visits", { method: "POST", body: JSON.stringify(payload) });
          state.selectedPastoralMemberId = payload.person_id;
          toast("Visitation record saved confidentially");
          closeModal();
          onDone();
        } catch (err) {
          toast(err.message, "error");
        }
      });
    }
  );
}

function showNoteModal(people, defaultPersonId, onDone) {
  openModal(
    "Add Confidential Pastoral Note",
    `
      <form id="note-form">
        <div class="form-row">
          <div class="form-group">
            <label>Member / Seeker</label>
            <select class="form-control" name="person_id" required>
              ${people.map((p) => `<option value="${p.id}" ${p.id === defaultPersonId ? "selected" : ""}>${esc(p.full_name)} (${esc(p.status)})</option>`).join("")}
            </select>
          </div>
          <div class="form-group">
            <label>Note Category</label>
            <select class="form-control" name="category">
              <option>Care Note</option>
              <option>Baptism Prep</option>
              <option>Spiritual Milestone</option>
              <option>Family Care</option>
              <option>Counseling</option>
              <option>Leadership Care</option>
            </select>
          </div>
        </div>
        <div class="form-group">
          <label>Confidential Note</label>
          <textarea class="form-control" name="note" rows="4" required placeholder="Private pastoral observation, care preference, or prayer burden..."></textarea>
        </div>
        <label class="checkbox-row">
          <input type="checkbox" name="is_flagged" />
          Flag as important reminder on member profile
        </label>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">Cancel</button>
          <button type="submit" class="btn btn-pastoral">Save Pastoral Note</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelector("#note-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const personId = Number(fd.get("person_id"));
        try {
          await api("/api/pastoral/notes", {
            method: "POST",
            body: JSON.stringify({
              person_id: personId,
              category: fd.get("category"),
              note: fd.get("note"),
              is_flagged: fd.get("is_flagged") === "on",
            }),
          });
          state.selectedPastoralMemberId = personId;
          toast("Confidential pastoral note saved");
          closeModal();
          onDone();
        } catch (err) {
          toast(err.message, "error");
        }
      });
    }
  );
}
