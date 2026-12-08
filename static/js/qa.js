import { api, closeModal, esc, formatDate, hasAnyRole, openModal, state, toast } from "./api.js";
import { getLang } from "./i18n.js";

const QA_CATEGORIES = [
  "Bible & Doctrine",
  "Faith & Daily Life",
  "Church & Sabbath",
  "Family & Youth",
  "Prophecy & Hope",
  "General",
];

let pubQaFilter = "all"; // 'all' | 'open' | 'answered' | 'mine'
let pubQaCategory = "All";
let pubQaSearch = "";
let openReplyIds = new Set();

let persQaSub = "my_questions"; // 'my_questions' | 'my_answers' | 'open'

function qaInitials(name) {
  const clean = (name || "").replace(/^(Pastor|Elder|Dr\.)\s+/i, "").trim();
  if (!clean || clean.toLowerCase() === "anonymous") return "?";
  const parts = clean.split(/\s+/).filter(Boolean);
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase().slice(0, 2);
}

function renderAnswerCard(a, isPastoralUser, canModerate, zh) {
  const isPastoral = a.author_role === "pastor" || a.author_role === "elder";
  const isEndorsed = !isPastoral && Boolean(a.is_official);
  const cardCls = isPastoral ? "pastoral" : isEndorsed ? "endorsed" : "";
  const avCls = isPastoral ? "av-plum" : a.author_role === "leader" ? "av-blue" : "av-amber";
  const roleBadge = isPastoral
    ? `<span class="badge badge-plum">★ ${a.author_role === "pastor" ? (zh ? "牧师回复" : "Pastor Response") : (zh ? "长老回复" : "Elder Response")}</span>`
    : isEndorsed
    ? `<span class="badge badge-green">✓ ${zh ? "牧师/长老推荐回答" : "Endorsed by Pastor / Elder"}</span>`
    : a.author_role === "leader"
    ? `<span class="badge badge-blue">${esc(a.author_position || (zh ? "教会同工" : "Church Leader"))}</span>`
    : a.author_role === "member"
    ? `<span class="badge">${zh ? "会友分享" : "Community Answer"}</span>`
    : `<span class="badge">${zh ? "访客分享" : "Guest Answer"}</span>`;

  return `
    <div class="qa-answer-item ${cardCls}">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap;">
        <div class="person-cell">
          <span class="mini-avatar ${avCls}">${esc(qaInitials(a.author_name))}</span>
          <div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap;">
            <strong style="font-size:0.88rem;">${esc(a.author_name)}</strong>
            ${roleBadge}
            <span style="font-size:0.75rem;color:var(--text-muted);">${formatDate(a.created_at)}</span>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:0.35rem;">
          <button class="btn btn-sm qa-helpful-btn" data-aid="${a.id}" title="${zh ? "有帮助" : "Mark helpful"}">👍 ${a.helpful_count || 0}</button>
          ${
            isPastoralUser && !isPastoral
              ? `<button class="btn btn-sm qa-endorse-btn" data-aid="${a.id}">${a.is_official ? (zh ? "取消推荐" : "Unendorse") : `★ ${zh ? "推荐" : "Endorse"}`}</button>`
              : ""
          }
          ${
            a.is_mine || canModerate
              ? `<button class="btn btn-sm btn-danger qa-del-ans-btn" data-aid="${a.id}">&times;</button>`
              : ""
          }
        </div>
      </div>
      <p style="margin:0;font-size:0.9rem;color:var(--text);white-space:pre-line;line-height:1.55;">${esc(a.body)}</p>
      ${a.scripture_ref ? `<span class="qa-scripture-pill">📖 ${esc(a.scripture_ref)}</span>` : ""}
    </div>
  `;
}

export function renderPublicQaTab(container, questions, reload) {
  const zh = getLang() === "zh";
  const isSignedIn = state.user && state.user.role !== "public";
  const isPastoralUser = hasAnyRole("pastor", "elder");
  const canModerate = hasAnyRole("leader", "elder", "pastor");

  const openCount = questions.filter((q) => q.status === "open").length;
  const answeredCount = questions.filter((q) => q.status === "answered").length;
  const myCount = questions.filter((q) => q.is_mine).length;

  const qStr = pubQaSearch.trim().toLowerCase();
  const filtered = questions.filter((q) => {
    if (pubQaFilter === "open" && q.status !== "open") return false;
    if (pubQaFilter === "answered" && q.status !== "answered") return false;
    if (pubQaFilter === "mine" && !q.is_mine) return false;
    if (pubQaCategory !== "All" && q.category !== pubQaCategory) return false;
    if (!qStr) return true;
    const ansText = (q.answers || []).map((a) => `${a.author_name} ${a.body} ${a.scripture_ref}`).join(" ");
    return [q.title, q.body, q.category, q.display_author, ansText].join(" ").toLowerCase().includes(qStr);
  });

  container.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:1.15rem;">
      <div class="card">
        <div class="toolbar" style="margin-bottom:0.85rem;">
          <div>
            <div class="section-kicker" style="margin-bottom:0.2rem;">${zh ? "互动问答 • 牧师长老与会友同行" : "INTERACTIVE Q&A • PASTORS, ELDERS & COMMUNITY"}</div>
            <h2 class="serif" style="font-size:1.45rem;">${zh ? "向牧师与长老提问" : "Ask Pastors & Elders"}</h2>
            <p style="font-size:0.86rem;color:var(--text-secondary);margin:0.25rem 0 0;">
              ${
                zh
                  ? "任何人都可以提出关于圣经、信仰或生活的问题（支持匿名），也欢迎大家共同尝试解答、分享经文与亮光，牧师与长老也会亲自回复。"
                  : "Anyone can ask any question about the Bible, faith, or life (anonymously if you prefer) — and everyone is warmly invited to attempt an answer alongside our Pastors & Elders."
              }
            </p>
          </div>
          <div style="display:flex;gap:0.45rem;flex-wrap:wrap;align-items:center;">
            ${
              isSignedIn
                ? `<button class="btn btn-sm" id="qa-jump-personal">💬 ${zh ? "我的问答（个人空间）" : "My Q&A in Personal Place"} &rarr;</button>`
                : ""
            }
            <button class="btn btn-cong" id="qa-ask-btn">+ ${zh ? "提出问题" : "Ask a Question"}</button>
          </div>
        </div>

        <div class="toolbar" style="gap:0.65rem;">
          <div class="segmented-bar" style="margin-bottom:0;">
            <button class="seg-btn qa-filter-btn ${pubQaFilter === "all" ? "active" : ""}" data-f="all">${zh ? "全部" : "All"} (${questions.length})</button>
            <button class="seg-btn qa-filter-btn ${pubQaFilter === "open" ? "active" : ""}" data-f="open">${zh ? "待回复 / 开放讨论" : "Open for Answers"} (${openCount})</button>
            <button class="seg-btn qa-filter-btn ${pubQaFilter === "answered" ? "active" : ""}" data-f="answered">${zh ? "牧师/长老已答" : "Pastoral Answered"} (${answeredCount})</button>
            ${
              isSignedIn
                ? `<button class="seg-btn qa-filter-btn ${pubQaFilter === "mine" ? "active" : ""}" data-f="mine">${zh ? "我的提问" : "My Questions"} (${myCount})</button>`
                : ""
            }
          </div>
          <div style="display:flex;gap:0.45rem;flex-wrap:wrap;align-items:center;">
            <select class="form-control" id="qa-cat-filter" style="width:auto;max-width:195px;">
              <option value="All">${zh ? "所有主题分类" : "All Topics"}</option>
              ${QA_CATEGORIES.map((c) => `<option value="${esc(c)}" ${pubQaCategory === c ? "selected" : ""}>${esc(c)}</option>`).join("")}
            </select>
            <input type="search" id="qa-search" class="search-input" placeholder="${zh ? "搜索问题、经文或回答..." : "Search questions, verses, answers..."}" value="${esc(pubQaSearch)}" />
          </div>
        </div>
      </div>

      ${
        filtered.length === 0
          ? `<div class="card"><div class="empty-state">${zh ? "暂无符合条件的问题，点击上方「提出问题」开启第一个互动话题！" : "No questions match this filter yet. Click '+ Ask a Question' above to start a conversation!"}</div></div>`
          : filtered
              .map((q) => {
                const isOpenReply = openReplyIds.has(q.id);
                const answers = q.answers || [];
                return `
                  <article class="card qa-card">
                    <div class="qa-card-header">
                      <div style="display:flex;flex-wrap:wrap;align-items:center;gap:0.4rem;">
                        <span class="badge ${q.status === "answered" ? "badge-plum" : "badge-amber"}">
                          ${q.status === "answered" ? (zh ? "★ 牧师/长老已回复" : "★ Pastor / Elder Answered") : (zh ? "💬 开放讨论中" : "💬 Open for Answers")}
                        </span>
                        <span class="badge badge-green">${esc(q.category)}</span>
                        ${q.is_mine ? `<span class="badge badge-blue">${zh ? "我的提问" : "My Question"}</span>` : ""}
                        ${q.is_anonymous ? `<span class="badge">${zh ? "匿名" : "Anonymous"}</span>` : ""}
                      </div>
                      <div style="display:flex;align-items:center;gap:0.4rem;">
                        <button class="btn btn-sm qa-upvote-btn" data-qid="${q.id}">🙋 ${zh ? "我也想问" : "Me too"} (${q.upvotes || 0})</button>
                        ${
                          q.is_mine || canModerate
                            ? `<button class="btn btn-sm btn-danger qa-del-q-btn" data-qid="${q.id}" title="${zh ? "删除问题" : "Delete question"}">&times;</button>`
                            : ""
                        }
                      </div>
                    </div>

                    <div>
                      <h3 class="serif" style="font-size:1.22rem;line-height:1.35;margin-bottom:0.35rem;">${esc(q.title)}</h3>
                      ${q.body ? `<p style="color:var(--text-secondary);font-size:0.92rem;margin:0 0 0.55rem;white-space:pre-line;line-height:1.55;">${esc(q.body)}</p>` : ""}
                      <div class="person-cell" style="font-size:0.8rem;color:var(--text-muted);">
                        <span class="mini-avatar av-slate" style="width:24px;height:24px;font-size:0.68rem;">${esc(qaInitials(q.display_author))}</span>
                        <span>${zh ? "提问者：" : "Asked by"} <strong>${esc(q.display_author)}</strong> &bull; ${formatDate(q.created_at)} &bull; ${answers.length} ${zh ? "条回复" : answers.length === 1 ? "answer" : "answers"}</span>
                      </div>
                    </div>

                    ${
                      answers.length > 0
                        ? `<div class="qa-answers-list">
                            ${answers.map((a) => renderAnswerCard(a, isPastoralUser, canModerate, zh)).join("")}
                          </div>`
                        : `<div style="font-size:0.84rem;color:var(--text-muted);padding:0.55rem 0.85rem;background:var(--surface-subtle);border-radius:10px;border:1px dashed var(--border);">
                            ${zh ? "还没有回复——欢迎率先分享你的想法或相关经文！" : "No answers yet — be the first to share a thoughtful answer or helpful Bible verse!"}
                          </div>`
                    }

                    <div class="qa-reply-box">
                      <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap;">
                        <button class="btn btn-sm ${isPastoralUser ? "btn-pastoral" : "btn-cong"} qa-toggle-reply" data-qid="${q.id}">
                          ${
                            isOpenReply
                              ? (zh ? "收起回复框" : "Hide Answer Box")
                              : isPastoralUser
                              ? (zh ? "★ 以牧师/长老身份回复" : "★ Post Pastor / Elder Answer")
                              : (zh ? "✍️ 尝试回答 / 分享想法" : "✍️ Attempt an Answer")
                          }
                        </button>
                        <span style="font-size:0.78rem;color:var(--text-muted);">
                          ${
                            isPastoralUser
                              ? (zh ? "您的回复将自动标示为「牧师/长老回复」并同步至提问者的个人空间" : "Your reply is highlighted as a Pastor / Elder response and syncs to the asker's Personal Place")
                              : (zh ? "欢迎所有会友与访客分享体会与圣经经文" : "Everyone is welcome to share insights & Scripture references")
                          }
                        </span>
                      </div>
                      ${
                        isOpenReply
                          ? `
                            <form class="qa-reply-form" data-qid="${q.id}" style="display:flex;flex-direction:column;gap:0.55rem;margin-top:0.35rem;">
                              ${
                                !isSignedIn
                                  ? `<input class="form-control" name="author_name" placeholder="${zh ? "您的姓名（选填，留空显示为访客）" : "Your name (optional — defaults to Guest Visitor)"}" />`
                                  : ""
                              }
                              <textarea class="form-control" name="body" rows="3" required placeholder="${
                                isPastoralUser
                                  ? (zh ? "写下牧养回复与圣经亮光..." : "Write a pastoral answer and encouragement...")
                                  : (zh ? "分享你的想法、见证或尝试解答..." : "Share your thoughts, perspective, or attempted answer...")
                              }"></textarea>
                              <div style="display:flex;gap:0.55rem;flex-wrap:wrap;align-items:center;justify-content:space-between;">
                                <input class="form-control" name="scripture_ref" style="flex:1;min-width:200px;" placeholder="${zh ? "相关经文（选填，如：以赛亚书 58:13-14）" : "Optional Scripture reference (e.g. Isaiah 58:13-14)"}" />
                                <button type="submit" class="btn btn-sm ${isPastoralUser ? "btn-pastoral" : "btn-cong"}">
                                  ${zh ? "发布回复" : "Post Answer"}
                                </button>
                              </div>
                            </form>
                          `
                          : ""
                      }
                    </div>
                  </article>
                `;
              })
              .join("")
      }
    </div>
  `;

  container.querySelector("#qa-ask-btn")?.addEventListener("click", () => showAskQuestionModal(reload, { endpoint: "/api/qa" }));
  container.querySelector("#qa-jump-personal")?.addEventListener("click", () => {
    state.subTabs.personal = "qa";
    if (state.onNavigate) state.onNavigate("personal");
  });

  container.querySelectorAll(".qa-filter-btn").forEach((b) => {
    b.addEventListener("click", () => {
      pubQaFilter = b.dataset.f;
      renderPublicQaTab(container, questions, reload);
    });
  });

  container.querySelector("#qa-cat-filter")?.addEventListener("change", (e) => {
    pubQaCategory = e.target.value;
    renderPublicQaTab(container, questions, reload);
  });

  const searchInp = container.querySelector("#qa-search");
  searchInp?.addEventListener("input", (e) => {
    pubQaSearch = e.target.value;
    const pos = e.target.selectionStart;
    renderPublicQaTab(container, questions, reload);
    const next = container.querySelector("#qa-search");
    if (next) {
      next.focus();
      try { next.setSelectionRange(pos, pos); } catch {}
    }
  });

  container.querySelectorAll(".qa-toggle-reply").forEach((b) => {
    b.addEventListener("click", () => {
      const qid = Number(b.dataset.qid);
      if (openReplyIds.has(qid)) openReplyIds.delete(qid);
      else openReplyIds.add(qid);
      renderPublicQaTab(container, questions, reload);
    });
  });

  container.querySelectorAll(".qa-reply-form").forEach((form) => {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const qid = Number(form.dataset.qid);
      const payload = Object.fromEntries(new FormData(form).entries());
      try {
        await api(`/api/qa/${qid}/answers`, { method: "POST", body: JSON.stringify(payload) });
        openReplyIds.delete(qid);
        toast(zh ? "感谢您的回复，已同步发布！" : "Your answer has been posted!");
        reload();
      } catch (err) {
        toast(err.message, "error");
      }
    });
  });

  container.querySelectorAll(".qa-upvote-btn").forEach((b) => {
    b.addEventListener("click", async () => {
      try {
        await api(`/api/qa/${b.dataset.qid}/upvote`, { method: "POST", body: "{}" });
        reload();
      } catch (err) {
        toast(err.message, "error");
      }
    });
  });

  container.querySelectorAll(".qa-helpful-btn").forEach((b) => {
    b.addEventListener("click", async () => {
      try {
        await api(`/api/qa/answers/${b.dataset.aid}/helpful`, { method: "POST", body: "{}" });
        reload();
      } catch (err) {
        toast(err.message, "error");
      }
    });
  });

  container.querySelectorAll(".qa-endorse-btn").forEach((b) => {
    b.addEventListener("click", async () => {
      try {
        const res = await api(`/api/qa/answers/${b.dataset.aid}/endorse`, { method: "PUT", body: "{}" });
        toast(res.is_official ? (zh ? "已推荐为牧师/长老认证回答" : "Answer endorsed!") : (zh ? "已取消推荐" : "Endorsement removed"));
        reload();
      } catch (err) {
        toast(err.message, "error");
      }
    });
  });

  container.querySelectorAll(".qa-del-q-btn").forEach((b) => {
    b.addEventListener("click", async () => {
      if (!confirm(zh ? "确定删除这个问题及所有回复吗？" : "Delete this question and all its answers?")) return;
      try {
        await api(`/api/qa/${b.dataset.qid}`, { method: "DELETE" });
        toast(zh ? "问题已删除" : "Question removed");
        reload();
      } catch (err) {
        toast(err.message, "error");
      }
    });
  });

  container.querySelectorAll(".qa-del-ans-btn").forEach((b) => {
    b.addEventListener("click", async () => {
      if (!confirm(zh ? "确定删除这条回复吗？" : "Delete this answer?")) return;
      try {
        await api(`/api/qa/answers/${b.dataset.aid}`, { method: "DELETE" });
        toast(zh ? "回复已删除" : "Answer removed");
        reload();
      } catch (err) {
        toast(err.message, "error");
      }
    });
  });
}

export function showAskQuestionModal(onDone, options = {}) {
  const zh = getLang() === "zh";
  const isSignedIn = state.user && state.user.role !== "public";
  const endpoint = options.endpoint || "/api/qa";

  openModal(
    zh ? "向牧师与长老提问" : "Ask Pastors & Elders",
    `
      <form id="qa-ask-form">
        <p style="font-size:0.86rem;color:var(--text-secondary);margin-top:0;">
          ${
            zh
              ? "您的问题将发布在公共空间的「向牧师与长老提问」板块，牧师、长老和教会大家庭都可以一起交流解答。"
              : "Your question will appear on the Public Place Q&A board where Pastors, Elders, and our church community can respond."
          }
        </p>
        <div class="form-group">
          <label>${zh ? "您的问题 *" : "Your Question *"}</label>
          <input class="form-control" name="title" required placeholder="${zh ? "例如：如何在忙碌的一周里保持安息日的喜乐？" : "e.g., How can I explain the Sabbath simply to a curious friend?"}" />
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>${zh ? "问题分类" : "Topic Category"}</label>
            <select class="form-control" name="category">
              ${QA_CATEGORIES.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("")}
            </select>
          </div>
          ${
            !isSignedIn
              ? `
                <div class="form-group">
                  <label>${zh ? "您的名字（选填）" : "Your Name (optional)"}</label>
                  <input class="form-control" name="author_name" placeholder="${zh ? "留空将显示为访客" : "Leave blank for Guest Visitor"}" />
                </div>
              `
              : `
                <div class="form-group">
                  <label>${zh ? "提问账号（已关联个人空间）" : "Asking As (Linked to Personal Place)"}</label>
                  <input class="form-control" value="${esc(state.user.name)}" disabled />
                </div>
              `
          }
        </div>
        <div class="form-group">
          <label>${zh ? "背景说明或相关经文（选填）" : "Background Details or Bible Verse (optional)"}</label>
          <textarea class="form-control" name="body" rows="3" placeholder="${zh ? "补充您想了解的背景、情境或读到的经文..." : "Share any helpful context, passage you were reading, or what sparked this question..."}"></textarea>
        </div>
        <div style="background:var(--surface-subtle);border:1px solid var(--border);border-radius:10px;padding:0.7rem 0.9rem;">
          <label class="checkbox-row" style="margin:0;">
            <input type="checkbox" name="is_anonymous" />
            <span>
              <strong>${zh ? "在公共空间匿名显示" : "Post Anonymously on Public Board"}</strong>
              ${
                isSignedIn
                  ? `<span style="display:block;font-size:0.78rem;color:var(--text-muted);">${zh ? "公共板块将隐藏您的姓名，但仍会自动关联到您的个人空间以便追踪牧师与大家的回复。" : "Your name stays hidden publicly, while still privately synced to your Personal Place so you can follow all answers."}</span>`
                  : ""
              }
            </span>
          </label>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn" id="cancel-m">${zh ? "取消" : "Cancel"}</button>
          <button type="submit" class="btn btn-cong">${zh ? "提交问题" : "Post Question"}</button>
        </div>
      </form>
    `,
    (box) => {
      box.querySelector("#cancel-m").addEventListener("click", closeModal);
      box.querySelector("#qa-ask-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const payload = {
          title: fd.get("title"),
          category: fd.get("category"),
          body: fd.get("body"),
          author_name: fd.get("author_name") || "",
          is_anonymous: fd.get("is_anonymous") === "on",
        };
        try {
          await api(endpoint, { method: "POST", body: JSON.stringify(payload) });
          toast(
            isSignedIn
              ? (zh ? "问题已发布到公共空间，并已同步到您的个人空间！" : "Question posted to Public Place & linked to your Personal Place!")
              : (zh ? "问题已发布，欢迎查看大家的回复！" : "Question posted to Ask Pastors & Elders!")
          );
          closeModal();
          onDone();
        } catch (err) {
          toast(err.message, "error");
        }
      });
    }
  );
}

export function renderPersonalQaTab(container, qaData, reload) {
  const zh = getLang() === "zh";
  const myQuestions = qaData?.my_questions || [];
  const myAnswers = qaData?.my_answers || [];
  const openQuestions = qaData?.open_questions || [];
  const isPastoralUser = hasAnyRole("pastor", "elder");
  const canModerate = hasAnyRole("leader", "elder", "pastor");

  container.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:1.1rem;">
      <div class="card">
        <div class="toolbar" style="margin-bottom:0.85rem;">
          <div>
            <h3 class="serif" style="font-size:1.3rem;">💬 ${zh ? "我的问答 — 与公共空间「向牧师与长老提问」实时同步" : "My Q&A — Linked with Public Place 'Ask Pastors & Elders'"}</h3>
            <p style="font-size:0.84rem;color:var(--text-secondary);margin:0.2rem 0 0;">
              ${
                zh
                  ? "追踪您向牧师与长老提出的所有问题（包含匿名提问）、查看您参与解答的讨论，或直接回复开放中的问题。"
                  : "Track every question you've asked (including anonymous ones), review answers you've shared, or help answer open community questions."
              }
            </p>
          </div>
          <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
            <button class="btn btn-sm" id="pqa-go-public">${zh ? "前往公共问答区" : "Open Public Q&A"} &rarr;</button>
            <button class="btn btn-personal btn-sm" id="pqa-ask-btn">+ ${zh ? "向牧师与长老提问" : "Ask Pastors & Elders"}</button>
          </div>
        </div>

        <div class="segmented-bar" style="margin-bottom:0;">
          <button class="seg-btn pqa-sub-btn ${persQaSub === "my_questions" ? "active" : ""}" data-sub="my_questions">
            ${zh ? "我提的问题" : "My Questions"} (${myQuestions.length})
          </button>
          <button class="seg-btn pqa-sub-btn ${persQaSub === "my_answers" ? "active" : ""}" data-sub="my_answers">
            ${zh ? "我的回答" : "My Answers"} (${myAnswers.length})
          </button>
          <button class="seg-btn pqa-sub-btn ${persQaSub === "open" ? "active" : ""}" data-sub="open">
            ${isPastoralUser ? (zh ? "待牧师/长老回复" : "Open Questions Awaiting Reply") : (zh ? "开放讨论 / 尝试回答" : "Open Questions to Answer")} (${openQuestions.length})
          </button>
        </div>
      </div>

      <div id="pqa-sub-body"></div>
    </div>
  `;

  container.querySelector("#pqa-ask-btn").addEventListener("click", () =>
    showAskQuestionModal(reload, { endpoint: "/api/personal/qa" })
  );
  container.querySelector("#pqa-go-public").addEventListener("click", () => {
    state.subTabs.public = "qa";
    if (state.onNavigate) state.onNavigate("public");
  });
  container.querySelectorAll(".pqa-sub-btn").forEach((b) => {
    b.addEventListener("click", () => {
      persQaSub = b.dataset.sub;
      renderPersonalQaTab(container, qaData, reload);
    });
  });

  const subBody = container.querySelector("#pqa-sub-body");

  if (persQaSub === "my_questions") {
    if (myQuestions.length === 0) {
      subBody.innerHTML = `<div class="card"><div class="empty-state">${zh ? "您还没有提出问题。点击上方「+ 向牧师与长老提问」，问题会实时同步到公共空间！" : "You haven't asked a question yet. Click '+ Ask Pastors & Elders' above — it will post live to Public Place and track replies right here!"}</div></div>`;
      return;
    }
    subBody.innerHTML = `<div style="display:flex;flex-direction:column;gap:1rem;">
      ${myQuestions
        .map((q) => {
          const answers = q.answers || [];
          return `
            <article class="card qa-card">
              <div class="qa-card-header">
                <div style="display:flex;flex-wrap:wrap;align-items:center;gap:0.4rem;">
                  <span class="badge ${q.status === "answered" ? "badge-plum" : "badge-amber"}">
                    ${q.status === "answered" ? (zh ? "★ 牧师/长老已回复" : "★ Pastor / Elder Answered") : (zh ? "💬 等待更多回复" : "💬 Open for Answers")}
                  </span>
                  <span class="badge badge-green">${esc(q.category)}</span>
                  ${q.is_anonymous ? `<span class="badge badge-blue">🕶️ ${zh ? "公共板块匿名显示" : "Anonymous on Public Board"}</span>` : `<span class="badge">🌐 ${zh ? "公开实名" : "Live on Public Place"}</span>`}
                  <span style="font-size:0.78rem;color:var(--text-muted);">${formatDate(q.created_at)}</span>
                </div>
                <div style="display:flex;gap:0.35rem;">
                  <button class="btn btn-ghost btn-sm pqa-view-pub">${zh ? "在公共空间查看" : "View on Public"} &rarr;</button>
                  <button class="btn btn-sm btn-danger pqa-del-q" data-qid="${q.id}">&times;</button>
                </div>
              </div>
              <div>
                <h4 class="serif" style="font-size:1.15rem;margin-bottom:0.3rem;">${esc(q.title)}</h4>
                ${q.body ? `<p style="color:var(--text-secondary);font-size:0.9rem;margin:0;white-space:pre-line;">${esc(q.body)}</p>` : ""}
              </div>
              ${
                answers.length > 0
                  ? `<div class="qa-answers-list">${answers.map((a) => renderAnswerCard(a, isPastoralUser, canModerate, zh)).join("")}</div>`
                  : `<div style="font-size:0.84rem;color:var(--text-muted);padding:0.55rem 0.85rem;background:var(--surface-subtle);border-radius:10px;">${zh ? "已发布到公共空间，正在等待牧师、长老或弟兄姐妹的回复。" : "Live on Public Place — waiting for Pastors, Elders, or church family to respond."}</div>`
              }
            </article>
          `;
        })
        .join("")}
    </div>`;
  } else if (persQaSub === "my_answers") {
    if (myAnswers.length === 0) {
      subBody.innerHTML = `<div class="card"><div class="empty-state">${zh ? "您还没有参与解答问题。点击「开放讨论 / 尝试回答」一起分享亮光与经文吧！" : "You haven't posted any answers yet. Switch to 'Open Questions to Answer' to share a thought or Scripture!"}</div></div>`;
      return;
    }
    subBody.innerHTML = `<div style="display:flex;flex-direction:column;gap:0.85rem;">
      ${myAnswers
        .map(
          (a) => `
            <article class="card" style="display:flex;flex-direction:column;gap:0.55rem;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap;">
                <div style="display:flex;align-items:center;gap:0.4rem;flex-wrap:wrap;">
                  <span class="badge badge-green">${esc(a.question_category)}</span>
                  ${a.is_official ? `<span class="badge badge-plum">★ ${zh ? "牧师/长老认证回复" : "Official / Endorsed"}</span>` : `<span class="badge">${zh ? "我的社区回答" : "Community Answer"}</span>`}
                  <span style="font-size:0.78rem;color:var(--text-muted);">${formatDate(a.created_at)} &bull; 👍 ${a.helpful_count || 0}</span>
                </div>
                <button class="btn btn-ghost btn-sm pqa-view-pub">${zh ? "查看原问题" : "View Thread"} &rarr;</button>
              </div>
              <div style="font-size:0.84rem;color:var(--text-muted);">${zh ? "回复问题：" : "In reply to:"} <strong style="color:var(--text);">${esc(a.question_title)}</strong></div>
              <p style="margin:0;font-size:0.91rem;color:var(--text-secondary);white-space:pre-line;">${esc(a.body)}</p>
              ${a.scripture_ref ? `<span class="qa-scripture-pill">📖 ${esc(a.scripture_ref)}</span>` : ""}
            </article>
          `
        )
        .join("")}
    </div>`;
  } else {
    if (openQuestions.length === 0) {
      subBody.innerHTML = `<div class="card"><div class="empty-state">${zh ? "太棒了！目前所有公开问题都已收到牧师或长老的回复。" : "Wonderful! All current public questions have received a Pastor or Elder response."}</div></div>`;
      return;
    }
    subBody.innerHTML = `<div style="display:flex;flex-direction:column;gap:1rem;">
      ${openQuestions
        .map((q) => {
          const answers = q.answers || [];
          return `
            <article class="card qa-card">
              <div class="qa-card-header">
                <div style="display:flex;flex-wrap:wrap;align-items:center;gap:0.4rem;">
                  <span class="badge badge-amber">💬 ${zh ? "开放讨论" : "Open for Answers"}</span>
                  <span class="badge badge-green">${esc(q.category)}</span>
                  <span style="font-size:0.78rem;color:var(--text-muted);">${esc(q.display_author)} &bull; ${formatDate(q.created_at)}</span>
                </div>
                <span style="font-size:0.78rem;color:var(--text-muted);">${answers.length} ${zh ? "条已有回复" : "existing answers"}</span>
              </div>
              <div>
                <h4 class="serif" style="font-size:1.14rem;margin-bottom:0.3rem;">${esc(q.title)}</h4>
                ${q.body ? `<p style="color:var(--text-secondary);font-size:0.89rem;margin:0;white-space:pre-line;">${esc(q.body)}</p>` : ""}
              </div>
              ${answers.length > 0 ? `<div class="qa-answers-list">${answers.map((a) => renderAnswerCard(a, isPastoralUser, canModerate, zh)).join("")}</div>` : ""}
              <form class="pqa-reply-form" data-qid="${q.id}" style="display:flex;flex-direction:column;gap:0.5rem;border-top:1px dashed var(--border);padding-top:0.75rem;">
                <textarea class="form-control" name="body" rows="2" required placeholder="${
                  isPastoralUser
                    ? (zh ? "以牧师/长老身份直接回复（将同步至公共空间）..." : "Write your Pastor / Elder answer (syncs live to Public Place)...")
                    : (zh ? "尝试分享你的想法或安慰（将同步至公共空间）..." : "Attempt an answer or share encouragement (syncs live to Public Place)...")
                }"></textarea>
                <div style="display:flex;gap:0.5rem;flex-wrap:wrap;align-items:center;justify-content:space-between;">
                  <input class="form-control" name="scripture_ref" style="flex:1;min-width:190px;" placeholder="${zh ? "附带圣经经文（选填）" : "Optional Scripture reference (e.g. Psalm 23:1)"}" />
                  <button type="submit" class="btn btn-sm ${isPastoralUser ? "btn-pastoral" : "btn-personal"}">
                    ${isPastoralUser ? (zh ? "★ 发布牧师/长老回复" : "★ Post Pastoral Answer") : (zh ? "✍️ 发布我的回答" : "✍️ Post My Answer")}
                  </button>
                </div>
              </form>
            </article>
          `;
        })
        .join("")}
    </div>`;
  }

  subBody.querySelectorAll(".pqa-view-pub").forEach((b) => {
    b.addEventListener("click", () => {
      state.subTabs.public = "qa";
      if (state.onNavigate) state.onNavigate("public");
    });
  });

  subBody.querySelectorAll(".pqa-del-q").forEach((b) => {
    b.addEventListener("click", async () => {
      if (!confirm(zh ? "确定删除这个问题吗？公共空间也会同步移除。" : "Delete this question? It will also be removed from Public Place.")) return;
      try {
        await api(`/api/qa/${b.dataset.qid}`, { method: "DELETE" });
        toast(zh ? "问题已删除" : "Question removed");
        reload();
      } catch (err) {
        toast(err.message, "error");
      }
    });
  });

  subBody.querySelectorAll(".qa-helpful-btn").forEach((b) => {
    b.addEventListener("click", async () => {
      try {
        await api(`/api/qa/answers/${b.dataset.aid}/helpful`, { method: "POST", body: "{}" });
        reload();
      } catch (err) {
        toast(err.message, "error");
      }
    });
  });

  subBody.querySelectorAll(".qa-endorse-btn").forEach((b) => {
    b.addEventListener("click", async () => {
      try {
        await api(`/api/qa/answers/${b.dataset.aid}/endorse`, { method: "PUT", body: "{}" });
        toast(zh ? "已更新推荐状态" : "Endorsement updated");
        reload();
      } catch (err) {
        toast(err.message, "error");
      }
    });
  });

  subBody.querySelectorAll(".qa-del-ans-btn").forEach((b) => {
    b.addEventListener("click", async () => {
      if (!confirm(zh ? "确定删除这条回复吗？" : "Delete this answer?")) return;
      try {
        await api(`/api/qa/answers/${b.dataset.aid}`, { method: "DELETE" });
        toast(zh ? "回复已删除" : "Answer removed");
        reload();
      } catch (err) {
        toast(err.message, "error");
      }
    });
  });

  subBody.querySelectorAll(".pqa-reply-form").forEach((form) => {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const qid = Number(form.dataset.qid);
      const payload = Object.fromEntries(new FormData(form).entries());
      try {
        await api(`/api/personal/qa/${qid}/answers`, { method: "POST", body: JSON.stringify(payload) });
        toast(zh ? "回复已发布并同步到公共空间！" : "Answer posted & synced live to Public Place!");
        reload();
      } catch (err) {
        toast(err.message, "error");
      }
    });
  });
}
