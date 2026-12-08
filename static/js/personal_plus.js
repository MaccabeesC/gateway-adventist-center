import { api, closeModal, esc, formatDate, openModal, state, todayISO, toast } from "./api.js";
import { getLang } from "./i18n.js";

const IC = {
  book: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>`,
  note: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>`,
  spark: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8z"/></svg>`,
  cal: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`,
  home: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>`,
  check: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
  lock: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>`,
  globe: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>`,
  user: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
  chat: `<svg class="svg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`,
};

let memFilter = "all";
let memIdx = 0;
let memMode = "full"; // 'full' | 'blanks' | 'recall'
let recallShown = false;
let sermonSearch = "";

const GIFT_AREAS = [
  { key: "hospitality", label: "Hospitality & Welcome", zh: "接待与爱宴关怀", keywords: ["hospitality", "welcome", "fellowship", "lunch", "care", "café", "cafe"] },
  { key: "teaching", label: "Teaching & Bible Study", zh: "教导与圣经查经", keywords: ["bible", "study", "sabbath", "discovery", "small", "fast", "group"] },
  { key: "worship", label: "Worship & Music", zh: "敬拜与圣乐事奉", keywords: ["worship", "music", "choir", "band", "praise"] },
  { key: "care", label: "Pastoral Care & Visitation", zh: "探访与属灵关怀", keywords: ["care", "senior", "family", "prayer", "support"] },
  { key: "tech", label: "Media, AV & Tech", zh: "音视频与媒体同工", keywords: ["worship", "av", "media", "tech", "stream"] },
  { key: "outreach", label: "Evangelism & Community Outreach", zh: "布道与社区外展", keywords: ["outreach", "community", "health", "street", "beacon", "evangelism"] },
  { key: "youth", label: "Youth, Pathfinders & Kids", zh: "青年与儿童事工", keywords: ["youth", "kids", "children", "pathfinder", "adventurer", "young"] },
  { key: "prayer", label: "Prayer & Intercession", zh: "代祷守望事工", keywords: ["prayer", "intercession", "devotion"] },
];

// ============================================================
// 1. TODAY WITH GOD — CALM SANCTUARY HOME OVERVIEW (#6 + #3)
// ============================================================
export function renderTodayTab(container, ctx, jumpTo, reload) {
  const zh = getLang() === "zh";
  const { prayers, devotions, servingData, sermonData, memData, ssData, cgData, qaData } = ctx;

  const nextDev = devotions.find((d) => !d.completed) || devotions[0];
  const completedCount = devotions.filter((d) => d.completed).length;
  const activePrayer = prayers.find((p) => p.status === "praying") || prayers[0];
  const duties = servingData?.duties || [];
  const gratitude = memData?.gratitude || [];
  const verses = memData?.verses || [];
  const memorizedCount = verses.filter((v) => v.mastery === "memorized").length;
  const myQs = qaData?.my_questions || [];
  const latestAnsweredQ = myQs.find((q) => (q.answers || []).length > 0) || myQs[0];
  const bul = sermonData?.current_bulletin;

  const mySSClass = ssData?.my_enrollment
    ? (ssData.classes || []).find((c) => c.id === ssData.my_enrollment.class_id)
    : null;
  const myCG = cgData?.my_membership
    ? (cgData.groups || []).find((g) => g.id === cgData.my_membership.group_id)
    : null;

  // Gentle 7-day quiet-time rhythm indicator (calm, non-guilt)
  const dayLabels = zh ? ["日", "一", "二", "三", "四", "五", "安"] : ["S", "M", "T", "W", "T", "F", "Sab"];
  const activeDays = Math.min(7, Math.max(1, completedCount + Math.min(2, gratitude.length)));

  container.innerHTML = `
    <div class="today-grid">
      <!-- LEFT: Today's Devotion + Gentle Rhythm + Daily Gratitude -->
      <div style="display:flex;flex-direction:column;gap:1.1rem;">
        <div class="card">
          <div class="section-heading-row" style="margin-bottom:0.75rem;">
            <div>
              <div class="section-kicker">${zh ? "今日与神同行" : "TODAY WITH GOD"}</div>
              <h3 class="serif" style="font-size:1.3rem;">${nextDev ? `${zh ? "第" : "Day"} ${nextDev.day_number}: ${esc(nextDev.title)}` : (zh ? "每日灵修" : "Daily Quiet Time")}</h3>
            </div>
            <button class="btn btn-ghost btn-sm today-jump" data-tab="study" data-sub="devotions">${zh ? "打开灵修" : "Open Devotions"} &rarr;</button>
          </div>
          ${
            nextDev
              ? `
                <div class="today-verse-callout">
                  ${esc(nextDev.scripture_text || nextDev.reflection.slice(0, 160))}
                  <div><span class="today-verse-ref">${IC.book} ${esc(nextDev.scripture_ref)}</span></div>
                </div>
                <p style="font-size:0.87rem;color:var(--text-secondary);margin:0.75rem 0 0.85rem;line-height:1.58;">
                  ${esc((nextDev.reflection || "").slice(0, 190))}${(nextDev.reflection || "").length > 190 ? "…" : ""}
                </p>
                <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap;">
                  <button class="btn btn-personal btn-sm" id="today-toggle-dev" data-id="${nextDev.id}" data-done="${nextDev.completed ? "1" : "0"}">
                    ${IC.check} ${nextDev.completed ? (zh ? "今日灵修已完成" : "Completed Today") : (zh ? "标记今日灵修完成" : "Mark Today Complete")}
                  </button>
                  <button class="btn btn-sm today-jump" data-tab="study" data-sub="memory">${IC.spark} ${zh ? "背诵经文卡" : "Practice Memory Verse"} (${memorizedCount}/${verses.length})</button>
                </div>
              `
              : `<div class="empty-state">${zh ? "暂无灵修内容" : "No devotions loaded yet."}</div>`
          }

          <div style="margin-top:1.1rem;padding-top:0.9rem;border-top:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;gap:0.75rem;flex-wrap:wrap;">
            <div>
              <div style="font-size:0.76rem;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:var(--text-muted);">${zh ? "柔和灵修节奏" : "Gentle Weekly Rhythm"}</div>
              <div style="font-size:0.82rem;color:var(--text-secondary);">${zh ? `本周已亲近神 ${activeDays} 天 • 恩典胜过完美` : `${activeDays} of 7 quiet moments this week • Grace over perfection`}</div>
            </div>
            <div class="rhythm-strip">
              ${dayLabels
                .map((dl, idx) => `<span class="rhythm-day ${idx < activeDays ? "done" : ""}" title="${dl}">${idx < activeDays ? "✓" : dl}</span>`)
                .join("")}
            </div>
          </div>
        </div>

        <div class="card">
          <div class="section-heading-row" style="margin-bottom:0.65rem;">
            <div>
              <div class="section-kicker">${zh ? "每日感恩 / 看见神恩" : "GOD SIGHTINGS & GRATITUDE"}</div>
              <h3 class="serif" style="font-size:1.16rem;">${zh ? "今天感恩的一件事" : "One Gratitude Note Today"}</h3>
            </div>
            <span class="badge badge-amber">${gratitude.length} ${zh ? "条记录" : "saved"}</span>
          </div>
          <form id="today-grat-form" class="gratitude-form">
            <input class="form-control" name="note" required placeholder="${zh ? "今天在何处经历了神的恩典或平安？" : "Where did you notice God's grace or peace today?"}" />
            <button type="submit" class="btn btn-personal btn-sm" style="white-space:nowrap;">+ ${zh ? "记录" : "Save"}</button>
          </form>
          ${
            gratitude.length === 0
              ? `<div style="font-size:0.84rem;color:var(--text-muted);">${zh ? "写下你的第一条感恩记录吧。" : "Write your first gratitude note above."}</div>`
              : `<div style="display:flex;flex-direction:column;gap:0.45rem;">
                  ${gratitude
                    .slice(0, 3)
                    .map(
                      (g) => `
                        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:0.5rem;padding:0.55rem 0.75rem;border-radius:10px;background:var(--surface-subtle);border:1px solid var(--border);font-size:0.85rem;">
                          <div>
                            <span style="color:var(--text);">${esc(g.note)}</span>
                            <div style="font-size:0.73rem;color:var(--text-muted);margin-top:2px;">${formatDate(g.entry_date)}</div>
                          </div>
                          <button class="btn btn-ghost btn-sm today-del-grat" data-id="${g.id}" style="padding:0.1rem 0.4rem;">&times;</button>
                        </div>
                      `
                    )
                    .join("")}
                </div>`
          }
        </div>
      </div>

      <!-- RIGHT: Upcoming Sabbath Serving & Groups + Active Prayer + Q&A Pulse -->
      <div style="display:flex;flex-direction:column;gap:1.1rem;">
        <div class="card">
          <div class="section-heading-row" style="margin-bottom:0.75rem;">
            <div>
              <div class="section-kicker">${zh ? "本周安息日 • 我的服事与小组" : "THIS SABBATH • MY SERVING & GROUPS"}</div>
              <h3 class="serif" style="font-size:1.22rem;">${bul ? `${formatDate(bul.sabbath_date)} — “${esc(bul.sermon_title)}”` : (zh ? "安息日预备" : "Sabbath Rhythm")}</h3>
            </div>
            <button class="btn btn-ghost btn-sm today-jump" data-tab="serving" data-sub="duties">${zh ? "全部服事" : "All Serving"} &rarr;</button>
          </div>

          <div style="display:flex;flex-direction:column;gap:0.55rem;margin-bottom:0.85rem;">
            ${
              duties.length > 0
                ? duties
                    .slice(0, 2)
                    .map(
                      (d) => `
                        <div class="duty-row-card ${d.status === "Confirmed" ? "confirmed" : d.status === "Swap Requested" ? "swap" : ""}">
                          <div>
                            <div style="display:flex;align-items:center;gap:0.4rem;flex-wrap:wrap;">
                              <span class="badge ${d.status === "Confirmed" ? "badge-green" : d.status === "Swap Requested" ? "badge-amber" : "badge-blue"}">${d.status === "Confirmed" ? "✓ Confirmed" : esc(d.status)}</span>
                              <strong style="font-size:0.9rem;">${esc(d.role_slot)}</strong>
                            </div>
                            <div style="font-size:0.78rem;color:var(--text-muted);margin-top:3px;">${IC.cal} ${formatDate(d.sabbath_date)} ${d.roster_notes ? `&bull; ${esc(d.roster_notes)}` : ""}</div>
                          </div>
                          <div style="display:flex;align-items:center;gap:0.45rem;">
                            ${
                              d.status === "Confirmed"
                                ? `<button type="button" class="duty-link-btn today-swap-duty" data-rid="${d.roster_id}" data-slot="${esc(d.role_slot)}">${zh ? "需要调班？" : "Need a swap?"}</button>`
                                : `
                                  <button class="btn btn-cong btn-sm today-conf-duty" data-rid="${d.roster_id}" data-slot="${esc(d.role_slot)}">${IC.check} ${zh ? "确认" : "Confirm"}</button>
                                  <button type="button" class="duty-link-btn today-swap-duty" data-rid="${d.roster_id}" data-slot="${esc(d.role_slot)}">${zh ? "申请调班" : "Swap"}</button>
                                `
                            }
                          </div>
                        </div>
                      `
                    )
                    .join("")
                : `<div style="font-size:0.84rem;color:var(--text-muted);padding:0.6rem 0.8rem;border-radius:10px;background:var(--surface-subtle);border:1px solid var(--border);">${zh ? "近期服事表暂无排班，欢迎在「恩赐与档案」查看事奉机会。" : "No upcoming Sabbath duty rostered yet — explore serving in 'Gifts & Profile'!"}</div>`
            }

            <div class="grid-2" style="gap:0.55rem;">
              <div style="padding:0.68rem 0.8rem;border:1px solid var(--border);border-radius:10px;background:var(--surface-subtle);">
                <div style="font-size:0.71rem;font-weight:700;text-transform:uppercase;color:var(--text-muted);display:flex;align-items:center;gap:0.3rem;">${IC.book} ${zh ? "我的安息日学" : "My Sabbath School"}</div>
                <div style="font-size:0.86rem;font-weight:600;margin-top:3px;">${mySSClass ? esc(mySSClass.class_name) : (zh ? "尚未选择班级" : "Not selected yet")}</div>
              </div>
              <div style="padding:0.68rem 0.8rem;border:1px solid var(--border);border-radius:10px;background:var(--surface-subtle);">
                <div style="font-size:0.71rem;font-weight:700;text-transform:uppercase;color:var(--text-muted);display:flex;align-items:center;gap:0.3rem;">${IC.home} ${zh ? "我的关怀小组" : "My Care Group"}</div>
                <div style="font-size:0.86rem;font-weight:600;margin-top:3px;">${myCG ? esc(myCG.name) : (zh ? "尚未加入小组" : "Not joined yet")}</div>
              </div>
            </div>
          </div>

          <button class="btn btn-sm" id="today-take-sermon-note" style="width:100%;justify-content:center;">
            ${IC.note} ${bul ? (zh ? `记录本周讲道笔记：「${esc(bul.sermon_title)}」` : `Take Notes on This Sabbath's Sermon: "${esc(bul.sermon_title)}"`) : (zh ? "写一篇讲道笔记" : "Write a Sermon Note")}
          </button>
        </div>

        <div class="card">
          <div class="section-heading-row" style="margin-bottom:0.55rem;">
            <div>
              <div class="section-kicker">${zh ? "守望祷告" : "PRAYER FOCUS"}</div>
              <h3 class="serif" style="font-size:1.15rem;">${activePrayer ? esc(activePrayer.title) : (zh ? "个人祷告日记" : "Personal Prayer Journal")}</h3>
            </div>
            <button class="btn btn-ghost btn-sm today-jump" data-tab="prayers">${zh ? "祷告日记" : "Journal"} &rarr;</button>
          </div>
          ${
            activePrayer
              ? `<p style="font-size:0.86rem;color:var(--text-secondary);margin:0 0 0.55rem;">${esc(activePrayer.body.slice(0, 150))}${activePrayer.body.length > 150 ? "…" : ""}</p>
                 <div style="font-size:0.76rem;color:var(--text-muted);display:flex;align-items:center;gap:0.3rem;">${activePrayer.is_published ? `${IC.globe} Published on Public Prayer Wall` : `${IC.lock} Private Prayer`} &bull; ${formatDate(activePrayer.created_at)}</div>`
              : `<div style="font-size:0.84rem;color:var(--text-muted);">${zh ? "写下您今天的第一个祷告事项吧。" : "Start your prayer journal with a fresh prayer today."}</div>`
          }
        </div>

        ${
          latestAnsweredQ
            ? `
              <div class="card">
                <div class="section-heading-row" style="margin-bottom:0.45rem;">
                  <div>
                    <div class="section-kicker">${IC.chat} ${zh ? "我的牧师长老问答" : "MY Q&A PULSE"}</div>
                    <h3 class="serif" style="font-size:1.08rem;">${esc(latestAnsweredQ.title)}</h3>
                  </div>
                  <button class="btn btn-ghost btn-sm today-jump" data-tab="qa">${zh ? "查看回复" : "Open Q&A"} &rarr;</button>
                </div>
                <div style="font-size:0.82rem;color:var(--text-secondary);">
                  <span class="badge ${latestAnsweredQ.status === "answered" ? "badge-plum" : "badge-amber"}" style="margin-right:0.35rem;">
                    ${latestAnsweredQ.status === "answered" ? "★ Pastor / Elder Answered" : "💬 Open"}
                  </span>
                  ${(latestAnsweredQ.answers || []).length} ${zh ? "条回复" : "answers"}
                </div>
              </div>
            `
            : ""
        }
      </div>
    </div>
  `;

  container.querySelectorAll(".today-jump").forEach((b) => {
    b.addEventListener("click", () => jumpTo(b.dataset.tab, b.dataset.sub));
  });

  container.querySelector("#today-toggle-dev")?.addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    const isDone = btn.dataset.done === "1";
    await api(`/api/personal/devotions/${btn.dataset.id}`, {
      method: "PUT",
      body: JSON.stringify({ completed: !isDone }),
    });
    toast(!isDone ? (zh ? "赞美主！已完成今日灵修" : "Today's devotion marked complete!") : (zh ? "已取消完成标记" : "Marked unread"));
    reload();
  });

  container.querySelector("#today-grat-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const note = new FormData(e.target).get("note");
    try {
      await api("/api/personal/gratitude", { method: "POST", body: JSON.stringify({ note, entry_date: todayISO() }) });
      toast(zh ? "感恩记录已保存 ✨" : "Gratitude note saved ✨");
      reload();
    } catch (err) {
      toast(err.message, "error");
    }
  });

  container.querySelectorAll(".today-del-grat").forEach((b) => {
    b.addEventListener("click", async () => {
      await api(`/api/personal/gratitude/${b.dataset.id}`, { method: "DELETE" });
      reload();
    });
  });

  container.querySelectorAll(".today-conf-duty").forEach((b) => {
    b.addEventListener("click", async () => {
      await api("/api/personal/serving/confirm", {
        method: "POST",
        body: JSON.stringify({ roster_id: Number(b.dataset.rid), role_slot: b.dataset.slot, status: "Confirmed", note: "" }),
      });
      toast(zh ? "已确认服事排班，同工将实时看到！" : "Duty confirmed & synced to Leadership Duty Roster!");
      reload();
    });
  });

  container.querySelectorAll(".today-swap-duty").forEach((b) => {
    b.addEventListener("click", () => showSwapDutyModal(Number(b.dataset.rid), b.dataset.slot, reload));
  });

  container.querySelector("#today-take-sermon-note")?.addEventListener("click", () => {
    const prefill = bul
      ? { sermon_date: bul.sabbath_date, sermon_title: bul.sermon_title, speaker: bul.speaker, scripture: bul.scripture_reading }
      : null;
    showSermonNoteModal(null, prefill, () => {
      jumpTo("study", "sermon_notes");
    });
  });
}

// ============================================================
// 2. SERMON NOTES ARCHIVE (#2 — Linked with Public Bulletin & Sermons)
// ============================================================
export function renderSermonNotesSection(container, sermonData, reload) {
  const zh = getLang() === "zh";
  const notes = sermonData?.notes || [];
  const bul = sermonData?.current_bulletin;
  const recentSermons = sermonData?.recent_sermons || [];
  const q = sermonSearch.trim().toLowerCase();
  const filtered = q
    ? notes.filter((n) => [n.sermon_title, n.speaker, n.scripture, n.notes, n.takeaway, n.action_step].join(" ").toLowerCase().includes(q))
    : notes;

  container.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:1.1rem;">
      ${
        bul
          ? `
            <div class="card" style="background:linear-gradient(135deg, var(--surface) 0%, var(--surface-subtle) 100%);border-left:4px solid var(--cong-accent);">
              <div class="toolbar">
                <div>
                  <div class="section-kicker">${zh ? "本周安息日证道（同步自公共空间）" : "THIS SABBATH'S SERMON (SYNCED FROM PUBLIC BULLETIN)"}</div>
                  <h3 class="serif" style="font-size:1.28rem;">“${esc(bul.sermon_title)}”</h3>
                  <div style="font-size:0.84rem;color:var(--text-secondary);margin-top:0.2rem;">
                    🎙️ <strong>${esc(bul.speaker)}</strong> &bull; 📅 ${formatDate(bul.sabbath_date)} ${bul.scripture_reading ? `&bull; 📖 ${esc(bul.scripture_reading)}` : ""}
                  </div>
                </div>
                <button class="btn btn-personal btn-sm" id="sn-this-sabbath">+ ${zh ? "记录本周讲道笔记" : "Take Notes on This Sermon"}</button>
              </div>
            </div>
          `
          : ""
      }

      <div class="card">
        <div class="toolbar" style="margin-bottom:0.9rem;">
          <div>
            <h3 class="serif" style="font-size:1.25rem;">📝 ${zh ? "我的讲道笔记库" : "My Sermon Notes & Takeaways"}</h3>
            <span style="font-size:0.83rem;color:var(--text-muted);">${zh ? `共保存 ${notes.length} 篇个人讲道笔记与回应行动` : `${notes.length} saved sermon reflections & weekly action steps`}</span>
          </div>
          <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
            <input type="search" id="sn-search" class="search-input" placeholder="${zh ? "搜索标题、经文、笔记..." : "Search title, verse, notes..."}" value="${esc(sermonSearch)}" />
            <button class="btn btn-personal btn-sm" id="sn-new-btn">+ ${zh ? "新建笔记" : "New Sermon Note"}</button>
          </div>
        </div>

        ${
          recentSermons.length > 0
            ? `
              <div style="display:flex;align-items:center;gap:0.4rem;flex-wrap:wrap;margin-bottom:1rem;font-size:0.8rem;color:var(--text-muted);">
                <span>${zh ? "快速选择往期讲道：" : "Quick-start from archive:"}</span>
                ${recentSermons
                  .slice(0, 4)
                  .map(
                    (s) => `<button class="btn btn-sm sn-quick-sermon" data-sid="${s.id}" style="font-size:0.76rem;padding:0.2rem 0.6rem;">+ ${esc(s.title)}</button>`
                  )
                  .join("")}
              </div>
            `
            : ""
        }

        ${
          filtered.length === 0
            ? `<div class="empty-state">${zh ? "暂无符合条件的讲道笔记。点击上方按钮开始记录！" : "No sermon notes match your search yet. Click '+ New Sermon Note' above to begin!"}</div>`
            : `<div class="grid-2">
                ${filtered
                  .map(
                    (n) => `
                      <article class="card" style="background:var(--surface-subtle);display:flex;flex-direction:column;gap:0.55rem;">
                        <div style="display:flex;align-items:center;justify-content:space-between;gap:0.4rem;flex-wrap:wrap;">
                          <div style="display:flex;gap:0.35rem;flex-wrap:wrap;">
                            <span class="badge badge-green">${formatDate(n.sermon_date)}</span>
                            ${n.scripture ? `<span class="qa-scripture-pill">📖 ${esc(n.scripture)}</span>` : ""}
                          </div>
                          <div style="display:flex;gap:0.3rem;">
                            <button class="btn btn-sm sn-edit-btn" data-id="${n.id}">${zh ? "编辑" : "Edit"}</button>
                            <button class="btn btn-sm btn-danger sn-del-btn" data-id="${n.id}">&times;</button>
                          </div>
                        </div>
                        <h4 class="serif" style="font-size:1.12rem;margin:0;">${esc(n.sermon_title)}</h4>
                        ${n.speaker ? `<div style="font-size:0.8rem;color:var(--text-muted);">🎙️ ${esc(n.speaker)}</div>` : ""}
                        ${n.notes ? `<p style="font-size:0.88rem;color:var(--text-secondary);white-space:pre-line;margin:0;line-height:1.55;">${esc(n.notes)}</p>` : ""}
                        ${
                          n.takeaway
                            ? `<div style="background:var(--surface);border-left:3px solid var(--accent-personal);border-radius:8px;padding:0.55rem 0.75rem;font-size:0.84rem;">
                                <strong>💡 ${zh ? "核心收获：" : "Key Takeaway:"}</strong> ${esc(n.takeaway)}
                              </div>`
                            : ""
                        }
                        ${
                          n.action_step
                            ? `<div style="font-size:0.82rem;color:var(--cong-accent);font-weight:600;">🎯 ${zh ? "本周行动：" : "This Week's Step:"} ${esc(n.action_step)}</div>`
                            : ""
                        }
                      </article>
                    `
                  )
                  .join("")}
              </div>`
        }
      </div>
    </div>
  `;

  container.querySelector("#sn-this-sabbath")?.addEventListener("click", () => {
    showSermonNoteModal(null, { sermon_date: bul.sabbath_date, sermon_title: bul.sermon_title, speaker: bul.speaker, scripture: bul.scripture_reading }, reload);
  });
  container.querySelector("#sn-new-btn")?.addEventListener("click", () => showSermonNoteModal(null, null, reload));
  container.querySelectorAll(".sn-quick-sermon").forEach((b) => {
    b.addEventListener("click", () => {
      const s = recentSermons.find((x) => x.id === Number(b.dataset.sid));
      if (s) showSermonNoteModal(null, { sermon_date: s.sermon_date, sermon_title: s.title, speaker: s.speaker, scripture: s.scripture }, reload);
    });
  });
  const sinp = container.querySelector("#sn-search");
  sinp?.addEventListener("input", (e) => {
    sermonSearch = e.target.value;
    const pos = e.target.selectionStart;
    renderSermonNotesSection(container, sermonData, reload);
    const next = container.querySelector("#sn-search");
    if (next) {
      next.focus();
      try { next.setSelectionRange(pos, pos); } catch {}
    }
  });
  container.querySelectorAll(".sn-edit-btn").forEach((b) => {
    b.addEventListener("click", () => {
      const item = notes.find((x) => x.id === Number(b.dataset.id));
      if (item) showSermonNoteModal(item, null, reload);
    });
  });
  container.querySelectorAll(".sn-del-btn").forEach((b) => {
    b.addEventListener("click", async () => {
      if (!confirm(zh ? "删除这篇讲道笔记？" : "Delete this sermon note?")) return;
      await api(`/api/personal/sermon-notes/${b.dataset.id}`, { method: "DELETE" });
      toast(zh ? "讲道笔记已删除" : "Sermon note removed");
      reload();
    });
  });
}

export function showSermonNoteModal(existing, prefill, onDone) {
  const zh = getLang() === "zh";
  const src = existing || prefill || {};
  openModal(
    existing ? (zh ? "编辑讲道笔记" : "Edit Sermon Note") : (zh ? "新建讲道笔记" : "New Sermon Note"),
    `
      <form id="sn-form">
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "讲道日期" : "Sermon Date"}</label>
            <input type="date" class="form-control" name="sermon_date" value="${esc(src.sermon_date || todayISO())}" />
          </div>
          <div class="form-group">
            <label>${zh ? "讲员" : "Speaker"}</label>
            <input class="form-control" name="speaker" value="${esc(src.speaker || "Pastor Chris Guo")}" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "讲道题目 *" : "Sermon Title *"}</label>
            <input class="form-control" name="sermon_title" required value="${esc(src.sermon_title || "")}" placeholder="e.g. At the Table of Grace" />
          </div>
          <div class="form-group">
            <label>${zh ? "主题经文" : "Scripture Passage"}</label>
            <input class="form-control" name="scripture" value="${esc(src.scripture || "")}" placeholder="e.g. Luke 22:14-20" />
          </div>
        </div>
        <div class="form-group">
          <label>${zh ? "讲道笔记" : "My Sermon Notes"}</label>
          <textarea class="form-control" name="notes" rows="4" placeholder="${zh ? "记录触动你的经文、故事与要点..." : "Write key points, verses, and impressions during worship..."}">${esc(src.notes || "")}</textarea>
        </div>
        <div class="form-group">
          <label>💡 ${zh ? "核心收获 / 一句话总结" : "Key Takeaway"}</label>
          <input class="form-control" name="takeaway" value="${esc(src.takeaway || "")}" placeholder="${zh ? "今天神最想对我说的一句话..." : "One truth to carry into the week..."}" />
        </div>
        <div class="form-group">
          <label>🎯 ${zh ? "本周回应行动" : "Practical Action Step"}</label>
          <input class="form-control" name="action_step" value="${esc(src.action_step || "")}" placeholder="${zh ? "例如：发一条鼓励信息给朋友 / 重读路加福音22章" : "e.g., Pray with my family Friday night / Text an encouragement"}" />
        </div>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">${zh ? "取消" : "Cancel"}</button>
          <button type="submit" class="btn btn-personal">${existing ? (zh ? "保存修改" : "Save Changes") : (zh ? "保存讲道笔记" : "Save Sermon Note")}</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelector("#sn-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = Object.fromEntries(new FormData(e.target).entries());
        try {
          if (existing) {
            await api(`/api/personal/sermon-notes/${existing.id}`, { method: "PUT", body: JSON.stringify(payload) });
            toast(zh ? "讲道笔记已更新" : "Sermon note updated!");
          } else {
            await api("/api/personal/sermon-notes", { method: "POST", body: JSON.stringify(payload) });
            toast(zh ? "讲道笔记已保存！" : "Sermon note saved!");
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
// 3. INTERACTIVE SCRIPTURE MEMORY CARDS (#3)
// ============================================================
function renderVerseHtml(text, mode) {
  if (mode === "full") return esc(text);
  if (mode === "recall") {
    if (recallShown) return esc(text);
    const words = text.split(/\s+/);
    const hint = words.slice(0, 4).join(" ");
    return `${esc(hint)} <span style="color:var(--text-muted);font-style:italic;">… (${words.length - 4} words hidden — click "Reveal Full Verse" below to check!)</span>`;
  }
  // Fill-in-the-blank: hide ~35% of longer words deterministically
  return text
    .split(/(\s+)/)
    .map((tok, i) => {
      if (/^\s+$/.test(tok)) return tok;
      const clean = tok.replace(/[^A-Za-z]/g, "");
      if (clean.length >= 4 && i % 4 === 2) {
        return `<span class="memory-blank" title="Click to reveal">${esc(tok)}</span>`;
      }
      return esc(tok);
    })
    .join("");
}

export function renderScriptureMemorySection(container, memData, reload) {
  const zh = getLang() === "zh";
  const verses = memData?.verses || [];
  const filtered = memFilter === "all" ? verses : verses.filter((v) => v.mastery === memFilter);
  if (memIdx >= filtered.length) memIdx = 0;
  const active = filtered[memIdx] || null;

  const memCounts = {
    all: verses.length,
    learning: verses.filter((v) => v.mastery === "learning").length,
    practicing: verses.filter((v) => v.mastery === "practicing").length,
    memorized: verses.filter((v) => v.mastery === "memorized").length,
  };

  container.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:1.1rem;">
      <div class="card">
        <div class="toolbar" style="margin-bottom:0.85rem;">
          <div>
            <h3 class="serif" style="font-size:1.28rem;">✨ ${zh ? "圣经背诵互动卡" : "Interactive Scripture Memory Studio"}</h3>
            <span style="font-size:0.83rem;color:var(--text-muted);">${zh ? "切换「完整经文 → 填空练习 → 默背测试」，把神的话藏在心里" : "Practice with Full Verse, Fill-in-the-Blank, and Recall modes to hide God's Word in your heart"}</span>
          </div>
          <button class="btn btn-personal btn-sm" id="mem-add-btn">+ ${zh ? "添加背诵经文" : "Add Verse"}</button>
        </div>

        <div class="segmented-bar" style="margin-bottom:1rem;">
          <button class="seg-btn mem-f-btn ${memFilter === "all" ? "active" : ""}" data-mf="all">${zh ? "全部" : "All"} (${memCounts.all})</button>
          <button class="seg-btn mem-f-btn ${memFilter === "learning" ? "active" : ""}" data-mf="learning">${zh ? "开始背诵" : "Learning"} (${memCounts.learning})</button>
          <button class="seg-btn mem-f-btn ${memFilter === "practicing" ? "active" : ""}" data-mf="practicing">${zh ? "复习巩固" : "Practicing"} (${memCounts.practicing})</button>
          <button class="seg-btn mem-f-btn ${memFilter === "memorized" ? "active" : ""}" data-mf="memorized">✓ ${zh ? "已熟记" : "Memorized"} (${memCounts.memorized})</button>
        </div>

        ${
          !active
            ? `<div class="empty-state">${zh ? "此分类暂无经文，点击「+ 添加背诵经文」或切换分类。" : "No verses in this filter yet. Add a favorite verse or switch filters."}</div>`
            : `
              <div class="memory-stage">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap;">
                  <div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap;">
                    <span class="badge badge-green">${esc(active.theme)}</span>
                    <strong class="serif" style="font-size:1.18rem;color:var(--accent-personal);">📖 ${esc(active.verse_ref)}</strong>
                    <span style="font-size:0.78rem;color:var(--text-muted);">${memIdx + 1} / ${filtered.length} &bull; ${active.review_count || 0} ${zh ? "次复习" : "reviews"}</span>
                  </div>
                  <div class="segmented-bar" style="margin-bottom:0;">
                    <button class="seg-btn mem-mode-btn ${memMode === "full" ? "active" : ""}" data-mode="full">📖 ${zh ? "完整" : "Full"}</button>
                    <button class="seg-btn mem-mode-btn ${memMode === "blanks" ? "active" : ""}" data-mode="blanks">🧩 ${zh ? "填空" : "Blanks"}</button>
                    <button class="seg-btn mem-mode-btn ${memMode === "recall" ? "active" : ""}" data-mode="recall">💭 ${zh ? "默背" : "Recall"}</button>
                  </div>
                </div>

                <div class="memory-verse-display" id="mem-verse-box">
                  ${renderVerseHtml(active.verse_text, memMode)}
                </div>

                <div style="display:flex;align-items:center;justify-content:space-between;gap:0.65rem;flex-wrap:wrap;">
                  <div style="display:flex;gap:0.4rem;flex-wrap:wrap;">
                    <button class="btn btn-sm" id="mem-prev">&larr; ${zh ? "上一节" : "Prev"}</button>
                    <button class="btn btn-sm" id="mem-next">${zh ? "下一节" : "Next"} &rarr;</button>
                    ${
                      memMode === "recall"
                        ? `<button class="btn btn-sm" id="mem-reveal">${recallShown ? (zh ? "隐藏经文" : "Hide Verse") : (zh ? "显示完整经文" : "Reveal Full Verse")}</button>`
                        : ""
                    }
                  </div>
                  <div style="display:flex;gap:0.4rem;flex-wrap:wrap;align-items:center;">
                    <button class="btn btn-personal btn-sm" id="mem-practiced">✓ ${zh ? "今日已练习 (+1)" : "Practiced Today (+1)"}</button>
                    <select class="form-control" id="mem-mastery-sel" style="width:auto;padding:0.35rem 0.6rem;font-size:0.82rem;">
                      <option value="learning" ${active.mastery === "learning" ? "selected" : ""}>Learning</option>
                      <option value="practicing" ${active.mastery === "practicing" ? "selected" : ""}>Practicing</option>
                      <option value="memorized" ${active.mastery === "memorized" ? "selected" : ""}>✓ Memorized</option>
                    </select>
                    <button class="btn btn-sm btn-danger" id="mem-del-cur">&times;</button>
                  </div>
                </div>
              </div>
            `
        }
      </div>
    </div>
  `;

  container.querySelectorAll(".mem-f-btn").forEach((b) => {
    b.addEventListener("click", () => {
      memFilter = b.dataset.mf;
      memIdx = 0;
      recallShown = false;
      renderScriptureMemorySection(container, memData, reload);
    });
  });

  container.querySelectorAll(".mem-mode-btn").forEach((b) => {
    b.addEventListener("click", () => {
      memMode = b.dataset.mode;
      recallShown = false;
      renderScriptureMemorySection(container, memData, reload);
    });
  });

  container.querySelectorAll(".memory-blank").forEach((sp) => {
    sp.addEventListener("click", () => sp.classList.toggle("revealed"));
  });

  container.querySelector("#mem-prev")?.addEventListener("click", () => {
    memIdx = (memIdx - 1 + filtered.length) % filtered.length;
    recallShown = false;
    renderScriptureMemorySection(container, memData, reload);
  });
  container.querySelector("#mem-next")?.addEventListener("click", () => {
    memIdx = (memIdx + 1) % filtered.length;
    recallShown = false;
    renderScriptureMemorySection(container, memData, reload);
  });
  container.querySelector("#mem-reveal")?.addEventListener("click", () => {
    recallShown = !recallShown;
    renderScriptureMemorySection(container, memData, reload);
  });
  container.querySelector("#mem-practiced")?.addEventListener("click", async () => {
    if (!active) return;
    const nextMastery = active.mastery === "learning" ? "practicing" : active.mastery;
    await api(`/api/personal/memory/${active.id}`, {
      method: "PUT",
      body: JSON.stringify({ reviewed: true, mastery: nextMastery }),
    });
    toast(zh ? "太棒了！已记录今日背诵练习 ✨" : "Practice logged! God's Word grows deeper each day ✨");
    reload();
  });
  container.querySelector("#mem-mastery-sel")?.addEventListener("change", async (e) => {
    if (!active) return;
    await api(`/api/personal/memory/${active.id}`, {
      method: "PUT",
      body: JSON.stringify({ mastery: e.target.value }),
    });
    toast(zh ? "掌握程度已更新" : "Verse mastery updated");
    reload();
  });
  container.querySelector("#mem-del-cur")?.addEventListener("click", async () => {
    if (!active || !confirm(zh ? "从背诵列表中移除这节经文？" : "Remove this verse from your memory deck?")) return;
    await api(`/api/personal/memory/${active.id}`, { method: "DELETE" });
    memIdx = 0;
    reload();
  });
  container.querySelector("#mem-add-btn")?.addEventListener("click", () => {
    openModal(
      zh ? "添加背诵经文" : "Add Scripture Memory Verse",
      `
        <form id="add-mem-form">
          <div class="form-row">
            <div class="form-group"><label>${zh ? "经文章节 *" : "Reference *"}</label><input class="form-control" name="verse_ref" required placeholder="e.g. Psalm 23:1-3" /></div>
            <div class="form-group"><label>${zh ? "主题" : "Theme"}</label><input class="form-control" name="theme" value="Personal Favorite" /></div>
          </div>
          <div class="form-group"><label>${zh ? "经文全文 *" : "Verse Text *"}</label><textarea class="form-control" name="verse_text" rows="4" required placeholder="Paste or type the verse text..."></textarea></div>
          <div class="modal-footer">
            <button type="button" class="btn" id="cancel-m">${zh ? "取消" : "Cancel"}</button>
            <button type="submit" class="btn btn-personal">${zh ? "加入背诵卡" : "Add to Deck"}</button>
          </div>
        </form>
      `,
      (box) => {
        box.querySelector("#cancel-m").addEventListener("click", closeModal);
        box.querySelector("#add-mem-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const payload = Object.fromEntries(new FormData(e.target).entries());
          try {
            await api("/api/personal/memory", { method: "POST", body: JSON.stringify(payload) });
            toast(zh ? "已添加到背诵经文卡！" : "Verse added to your memory deck!");
            closeModal();
            reload();
          } catch (err) {
            toast(err.message, "error");
          }
        });
      }
    );
  });
}

// ============================================================
// 4. MY SABBATH SERVING SCHEDULE & RSVPS (#1 — Syncs with Duty Roster)
// ============================================================
export function showSwapDutyModal(rosterId, roleSlot, onDone) {
  const zh = getLang() === "zh";
  openModal(
    zh ? `申请服事调班 — ${roleSlot}` : `Request Duty Swap — ${roleSlot}`,
    `
      <form id="swap-duty-form">
        <p style="font-size:0.86rem;color:var(--text-secondary);margin-top:0;">
          ${zh ? "您的调班提醒将实时显示在同工空间的「安息日服事表」中，方便敬拜统筹及时安排替补。" : "Your swap request will appear immediately on the Leadership Duty Roster so coordinators can arrange cover."}
        </p>
        <div class="form-group">
          <label>${zh ? "备注或建议替补人选（选填）" : "Note or Suggested Cover (optional)"}</label>
          <input class="form-control" name="note" placeholder="${zh ? "例如：本周出差，已联系 Caleb 帮忙替补" : "e.g., Traveling this Sabbath — asked Caleb if available"}" />
        </div>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">${zh ? "取消" : "Cancel"}</button>
          <button type="submit" class="btn btn-personal">🔄 ${zh ? "提交调班请求" : "Send Swap Request"}</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelector("#swap-duty-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const note = new FormData(e.target).get("note") || "";
        try {
          await api("/api/personal/serving/confirm", {
            method: "POST",
            body: JSON.stringify({ roster_id: rosterId, role_slot: roleSlot, status: "Swap Requested", note }),
          });
          toast(zh ? "调班请求已同步至同工服事表！" : "Swap request synced to Leadership Duty Roster!");
          closeModal();
          onDone();
        } catch (err) {
          toast(err.message, "error");
        }
      });
    }
  );
}

export function renderMyServingSection(container, servingData, reload) {
  const zh = getLang() === "zh";
  const duties = servingData?.duties || [];
  const ssTeaching = servingData?.ss_teaching || [];
  const rsvps = servingData?.rsvps || [];

  container.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:1.1rem;">
      <div class="card">
        <div class="section-heading-row" style="margin-bottom:0.85rem;">
          <div>
            <h3 class="serif" style="font-size:1.28rem;">📅 ${zh ? "我的安息日服事排班" : "My Upcoming Sabbath Serving Schedule"}</h3>
            <span style="font-size:0.83rem;color:var(--text-muted);">${zh ? "自动与同工空间「安息日服事表」双向同步，一键确认或申请调班" : "Live two-way sync with Leadership Duty Roster — confirm attendance or request a swap in one click"}</span>
          </div>
          <span class="badge badge-green">${duties.length} ${zh ? "项排班" : "assigned"}</span>
        </div>

        ${
          duties.length === 0
            ? `<div class="empty-state">${zh ? "目前服事表中暂无您的排班。如果您愿意参与事奉，欢迎前往「恩赐与档案」告诉我们！" : "You don't have any upcoming Sabbath duties rostered yet. Visit 'Gifts & Profile' if you'd love to serve!"}</div>`
            : `<div style="display:flex;flex-direction:column;gap:0.65rem;">
                ${duties
                  .map(
                    (d) => `
                      <div class="duty-row-card ${d.status === "Confirmed" ? "confirmed" : d.status === "Swap Requested" ? "swap" : ""}">
                        <div>
                          <div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap;">
                            <span class="badge ${d.status === "Confirmed" ? "badge-green" : d.status === "Swap Requested" ? "badge-amber" : "badge-blue"}">
                              ${d.status === "Confirmed" ? "✓ Confirmed" : d.status === "Swap Requested" ? "🔄 Swap Requested" : "⏳ Pending"}
                            </span>
                            <strong style="font-size:0.96rem;">${esc(d.role_slot)}</strong>
                            <span style="font-size:0.82rem;color:var(--text-muted);">&bull; 📅 ${formatDate(d.sabbath_date)}</span>
                          </div>
                          ${d.roster_notes ? `<div style="font-size:0.82rem;color:var(--text-secondary);margin-top:4px;">📋 ${esc(d.roster_notes)}</div>` : ""}
                          ${d.note ? `<div style="font-size:0.8rem;color:var(--accent-personal);margin-top:3px;">💬 ${zh ? "我的备注：" : "My note:"} ${esc(d.note)}</div>` : ""}
                        </div>
                        <div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;">
                          ${
                            d.status === "Confirmed"
                              ? `<button type="button" class="duty-link-btn srv-swap-btn" data-rid="${d.roster_id}" data-slot="${esc(d.role_slot)}">${zh ? "需要调班？" : "Need a swap?"}</button>`
                              : `
                                <button class="btn btn-cong btn-sm srv-confirm-btn" data-rid="${d.roster_id}" data-slot="${esc(d.role_slot)}">${IC.check} ${zh ? "确认出席" : "Confirm"}</button>
                                <button type="button" class="duty-link-btn srv-swap-btn" data-rid="${d.roster_id}" data-slot="${esc(d.role_slot)}">${zh ? "申请调班" : "Request Swap"}</button>
                              `
                          }
                        </div>
                      </div>
                    `
                  )
                  .join("")}
              </div>`
        }
      </div>

      <div class="grid-2">
        <div class="card">
          <h3 class="serif" style="font-size:1.15rem;margin-bottom:0.65rem;">📖 ${zh ? "我的安息日学教导安排" : "Sabbath School Teaching Rotation"}</h3>
          ${
            ssTeaching.length === 0
              ? `<div style="font-size:0.85rem;color:var(--text-muted);">${zh ? "暂无安息日学老师排班。" : "Not currently listed on a Sabbath School teaching rotation."}</div>`
              : `<div style="display:flex;flex-direction:column;gap:0.55rem;">
                  ${ssTeaching
                    .map(
                      (t) => `
                        <div style="padding:0.7rem 0.85rem;border:1px solid var(--border);border-radius:10px;background:var(--surface-subtle);">
                          <div style="display:flex;align-items:center;justify-content:space-between;gap:0.4rem;">
                            <strong style="font-size:0.9rem;">${esc(t.class_name)}</strong>
                            <span class="badge badge-blue">${esc(t.role)}</span>
                          </div>
                          <div style="font-size:0.79rem;color:var(--text-muted);margin-top:3px;">📍 ${esc(t.room || "TBD")} ${t.quarterly_guide ? `&bull; ${esc(t.quarterly_guide)}` : ""}</div>
                        </div>
                      `
                    )
                    .join("")}
                </div>`
          }
        </div>

        <div class="card">
          <h3 class="serif" style="font-size:1.15rem;margin-bottom:0.65rem;">🎟️ ${zh ? "我已报名的教会活动" : "My Upcoming Event RSVPs"}</h3>
          ${
            rsvps.length === 0
              ? `<div style="font-size:0.85rem;color:var(--text-muted);">${zh ? "暂无活动报名记录，可在公共空间日历一键报名。" : "No upcoming event RSVPs yet — RSVP to any event from the Public Place Calendar!"}</div>`
              : `<div style="display:flex;flex-direction:column;gap:0.55rem;">
                  ${rsvps
                    .map(
                      (r) => `
                        <div style="padding:0.7rem 0.85rem;border:1px solid var(--border);border-radius:10px;background:var(--surface-subtle);">
                          <div style="display:flex;align-items:center;justify-content:space-between;gap:0.4rem;">
                            <strong style="font-size:0.9rem;">${esc(r.event_title)}</strong>
                            <span class="badge badge-amber">${r.guests_count} ${zh ? "位" : "guest(s)"}</span>
                          </div>
                          <div style="font-size:0.79rem;color:var(--text-muted);margin-top:3px;">📅 ${formatDate(r.event_date)} ${esc(r.start_time)} &bull; 📍 ${esc(r.location)}</div>
                        </div>
                      `
                    )
                    .join("")}
                </div>`
          }
        </div>
      </div>
    </div>
  `;

  container.querySelectorAll(".srv-confirm-btn").forEach((b) => {
    b.addEventListener("click", async () => {
      await api("/api/personal/serving/confirm", {
        method: "POST",
        body: JSON.stringify({ roster_id: Number(b.dataset.rid), role_slot: b.dataset.slot, status: "Confirmed", note: "" }),
      });
      toast(zh ? "已确认服事排班并同步至同工空间！" : "Duty confirmed & synced to Leadership Place!");
      reload();
    });
  });

  container.querySelectorAll(".srv-swap-btn").forEach((b) => {
    b.addEventListener("click", () => showSwapDutyModal(Number(b.dataset.rid), b.dataset.slot, reload));
  });
}

// ============================================================
// 5. MY HOUSEHOLD & CONTACT SELF-UPDATE (#4 — Syncs with Directory & Clerk)
// ============================================================
export function renderMyProfileSection(container, profileData, reload) {
  const zh = getLang() === "zh";
  const rec = profileData?.directory_record || {};
  const u = profileData?.user || state.user || {};
  const household = profileData?.household_members || [];

  container.innerHTML = `
    <div class="grid-2" style="align-items:start;">
      <div class="card">
        <div class="section-heading-row" style="margin-bottom:0.85rem;">
          <div>
            <h3 class="serif" style="font-size:1.26rem;">👤 ${zh ? "我的资料与家庭通讯录更新" : "My Contact & Household Self-Update"}</h3>
            <span style="font-size:0.82rem;color:var(--text-muted);">${zh ? "保存后将直接同步更新至教会书记名录（Directory & Clerk）" : "Updates sync directly with the Church Secretary's Directory & Clerk records"}</span>
          </div>
          ${rec.status ? `<span class="badge badge-green">${esc(rec.status)}</span>` : ""}
        </div>

        <form id="pers-profile-form">
          <div class="form-row">
            <div class="form-group">
              <label>${zh ? "姓名" : "Full Name"}</label>
              <input class="form-control" value="${esc(rec.full_name || u.name || "")}" disabled />
            </div>
            <div class="form-group">
              <label>${zh ? "家庭名称" : "Household / Family Name"}</label>
              <input class="form-control" name="household" value="${esc(rec.household || "")}" placeholder="e.g., Lin Household" />
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label>${zh ? "电子邮箱" : "Email Address"}</label>
              <input type="email" class="form-control" name="email" value="${esc(rec.email || u.email || "")}" />
            </div>
            <div class="form-group">
              <label>${zh ? "联系电话" : "Mobile / Phone"}</label>
              <input class="form-control" name="phone" value="${esc(rec.phone || "")}" placeholder="e.g., 0412 345 678" />
            </div>
          </div>
          <div class="form-group">
            <label>${zh ? "家庭住址" : "Home Address"}</label>
            <input class="form-control" name="address" value="${esc(rec.address || "")}" placeholder="Street address & suburb" />
          </div>
          <div class="form-row">
            <div class="form-group">
              <label>🎂 ${zh ? "生日" : "Birthday"}</label>
              <input type="date" class="form-control" name="birthday" value="${esc(rec.birthday || "")}" />
            </div>
            <div class="form-group">
              <label>🕊️ ${zh ? "受洗纪念日" : "Baptism Anniversary"}</label>
              <input type="date" class="form-control" name="baptism_date" value="${esc(rec.baptism_date || "")}" />
            </div>
          </div>
          <div class="form-group">
            <label>${zh ? "参与的事工" : "Ministries & Teams"}</label>
            <input class="form-control" name="ministries" value="${esc(rec.ministries || "")}" placeholder="e.g., Choir, Hospitality, Youth, Care Group" />
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;padding-top:0.5rem;">
            <span style="font-size:0.78rem;color:var(--text-muted);">${rec.updated_at ? `${zh ? "上次更新：" : "Last synced:"} ${formatDate(rec.updated_at)}` : ""}</span>
            <button type="submit" class="btn btn-personal">${zh ? "保存并同步至名录" : "Save & Sync to Clerk Directory"}</button>
          </div>
        </form>
      </div>

      <div style="display:flex;flex-direction:column;gap:1rem;">
        <div class="card">
          <h3 class="serif" style="font-size:1.18rem;margin-bottom:0.55rem;">🏡 ${zh ? "我的家庭成员" : "My Household Card"}</h3>
          ${
            household.length === 0
              ? `<div style="font-size:0.85rem;color:var(--text-muted);">${zh ? "填写左侧「家庭名称」后，同一家庭的成员将自动归组显示。" : "Add your Household / Family Name on the left to group your household members cleanly."}</div>`
              : `<div style="display:flex;flex-direction:column;gap:0.55rem;">
                  ${household
                    .map(
                      (hm) => `
                        <div style="padding:0.7rem 0.85rem;border:1px solid var(--border);border-radius:10px;background:var(--surface-subtle);display:flex;align-items:center;justify-content:space-between;gap:0.5rem;">
                          <div>
                            <strong style="font-size:0.9rem;">${esc(hm.full_name)}</strong>
                            ${hm.ministries ? `<div style="font-size:0.77rem;color:var(--text-muted);">${esc(hm.ministries)}</div>` : ""}
                          </div>
                          <span class="badge badge-green">${esc(hm.status)}</span>
                        </div>
                      `
                    )
                    .join("")}
                </div>`
          }
        </div>

        <div class="card" style="background:var(--surface-subtle);">
          <div style="font-size:0.78rem;font-weight:700;text-transform:uppercase;color:var(--accent-personal);margin-bottom:0.35rem;">🔒 ${zh ? "隐私说明" : "Privacy & Clerk Sync"}</div>
          <p style="font-size:0.84rem;color:var(--text-secondary);margin:0;line-height:1.55;">
            ${zh ? "您的联络方式与生日纪念日仅对教会书记、长老与牧师可见，不会在公共空间公开显示。" : "Your phone, address, and anniversaries are visible only to the Church Secretary, Elders, and Pastors — never shown publicly."}
          </p>
        </div>
      </div>
    </div>
  `;

  container.querySelector("#pers-profile-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = Object.fromEntries(new FormData(e.target).entries());
    try {
      await api("/api/personal/profile", { method: "PUT", body: JSON.stringify(payload) });
      toast(zh ? "个人资料已更新并同步至教会名录！" : "Contact info updated & synced to Church Directory!");
      reload();
    } catch (err) {
      toast(err.message, "error");
    }
  });
}

// ============================================================
// 6. SPIRITUAL GIFTS & MINISTRY DISCOVERY (#5)
// ============================================================
export function renderSpiritualGiftsSection(container, giftsData, reload) {
  const zh = getLang() === "zh";
  const saved = giftsData?.profile || null;
  const ministries = giftsData?.ministries || [];

  let scores = {};
  try {
    scores = saved?.scores_json ? JSON.parse(saved.scores_json) : {};
  } catch {
    scores = {};
  }
  GIFT_AREAS.forEach((g) => {
    if (!scores[g.key]) scores[g.key] = 3;
  });

  function computeTop() {
    return [...GIFT_AREAS]
      .map((g) => ({ ...g, score: Number(scores[g.key] || 3) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);
  }

  function renderInner() {
    const top3 = computeTop();
    const topKeywords = top3.flatMap((t) => t.keywords);
    const matched = ministries.filter((m) => {
      const hay = `${m.name} ${m.category} ${m.description}`.toLowerCase();
      return topKeywords.some((k) => hay.includes(k));
    });
    const recs = matched.length > 0 ? matched : ministries.slice(0, 3);

    container.innerHTML = `
      <div class="grid-2" style="align-items:start;">
        <div class="card">
          <div class="section-heading-row" style="margin-bottom:0.85rem;">
            <div>
              <h3 class="serif" style="font-size:1.26rem;">🌱 ${zh ? "属灵恩赐与事奉呼召自测" : "Spiritual Gifts & Serving Discovery"}</h3>
              <span style="font-size:0.82rem;color:var(--text-muted);">${zh ? "按 1（较少）到 5（充满热情）评估神放在你心中的负担与喜乐" : "Rate 1 (Low) to 5 (Brings me deep joy) to discover matching Gateway ministries"}</span>
            </div>
          </div>

          <div style="display:flex;flex-direction:column;gap:0.55rem;margin-bottom:0.9rem;">
            ${GIFT_AREAS.map(
              (g) => `
                <div class="gift-row">
                  <strong style="font-size:0.88rem;">${zh ? esc(g.zh) : esc(g.label)}</strong>
                  <div class="gift-scale">
                    ${[1, 2, 3, 4, 5]
                      .map(
                        (n) => `<button type="button" class="gift-dot-btn ${Number(scores[g.key]) === n ? "active" : ""}" data-key="${g.key}" data-val="${n}">${n}</button>`
                      )
                      .join("")}
                  </div>
                </div>
              `
            ).join("")}
          </div>

          <div class="form-group">
            <label>${zh ? "我的事奉心愿与祷告备注" : "Personal Calling Notes"}</label>
            <textarea class="form-control" id="gifts-notes" rows="2" placeholder="${zh ? "分享你希望在未来一年尝试或学习的事奉方向..." : "Share how you'd love to grow or serve this year..."}">${esc(saved?.notes || "")}</textarea>
          </div>
          <button type="button" class="btn btn-personal" id="save-gifts-btn" style="width:100%;justify-content:center;">
            ✨ ${zh ? "保存我的属灵恩赐评估" : "Save My Spiritual Gifts Reflection"}
          </button>
        </div>

        <div style="display:flex;flex-direction:column;gap:1rem;">
          <div class="card" style="border-left:4px solid var(--accent-personal);">
            <div class="section-kicker">${zh ? "你的前三项事奉强项" : "YOUR TOP 3 SERVING STRENGTHS"}</div>
            <div style="display:flex;flex-wrap:wrap;gap:0.45rem;margin-top:0.55rem;">
              ${top3.map((t, idx) => `<span class="badge ${idx === 0 ? "badge-plum" : "badge-green"}">#${idx + 1} ${zh ? esc(t.zh) : esc(t.label)} (${t.score}/5)</span>`).join("")}
            </div>
          </div>

          <div class="card">
            <h3 class="serif" style="font-size:1.18rem;margin-bottom:0.6rem;">🤝 ${zh ? "为您推荐的教会事工团队" : "Recommended Gateway Ministries for You"}</h3>
            <div style="display:flex;flex-direction:column;gap:0.65rem;">
              ${recs
                .map(
                  (m) => `
                    <div style="padding:0.8rem 0.95rem;border:1px solid var(--border);border-radius:12px;background:var(--surface-subtle);display:flex;flex-direction:column;gap:0.35rem;">
                      <div style="display:flex;align-items:center;justify-content:space-between;gap:0.4rem;flex-wrap:wrap;">
                        <strong style="font-size:0.93rem;">${esc(m.name)}</strong>
                        <span class="badge badge-green">${esc(m.category)}</span>
                      </div>
                      <p style="font-size:0.82rem;color:var(--text-secondary);margin:0;">${esc(m.description || "")}</p>
                      <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;margin-top:0.25rem;flex-wrap:wrap;">
                        <span style="font-size:0.76rem;color:var(--text-muted);">${m.schedule ? `🕒 ${esc(m.schedule)}` : ""} ${m.leader_name ? `&bull; ${esc(m.leader_name)}` : ""}</span>
                        <button type="button" class="btn btn-cong btn-sm gift-vol-btn" data-name="${esc(m.name)}">🙋 ${zh ? "我愿意参与" : "I'd Love to Serve Here"}</button>
                      </div>
                    </div>
                  `
                )
                .join("")}
            </div>
          </div>
        </div>
      </div>
    `;

    container.querySelectorAll(".gift-dot-btn").forEach((b) => {
      b.addEventListener("click", () => {
        scores[b.dataset.key] = Number(b.dataset.val);
        renderInner();
      });
    });

    container.querySelector("#save-gifts-btn").addEventListener("click", async () => {
      const topLabels = computeTop().map((t) => t.label).join(", ");
      const notes = container.querySelector("#gifts-notes")?.value || "";
      try {
        await api("/api/personal/gifts", {
          method: "PUT",
          body: JSON.stringify({ scores_json: scores, top_gifts: topLabels, serving_interests: topLabels, notes }),
        });
        toast(zh ? "属灵恩赐评估已保存！✨" : "Spiritual gifts reflection saved! ✨");
        reload();
      } catch (err) {
        toast(err.message, "error");
      }
    });

    container.querySelectorAll(".gift-vol-btn").forEach((b) => {
      b.addEventListener("click", async () => {
        const mName = b.dataset.name;
        const topLabels = computeTop().map((t) => t.label).join(", ");
        try {
          await api("/api/personal/gifts/volunteer", {
            method: "POST",
            body: JSON.stringify({
              ministry_name: mName,
              message: `I'd love to get involved with ${mName}! My top spiritual gift areas: ${topLabels}.`,
            }),
          });
          toast(zh ? `已向教会同工发送参与「${mName}」的心愿卡！` : `Sent your interest in "${mName}" straight to Leadership Place!`);
        } catch (err) {
          toast(err.message, "error");
        }
      });
    });
  }

  renderInner();
}
