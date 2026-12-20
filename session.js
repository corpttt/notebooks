/* Session «Сегодня»: plan + progress + ticket SRS. Progress in localStorage only. */
(function (global) {
  "use strict";

  const STATE_KEY = "ucheba-session-progress";
  const TAB_KEY = "ucheba-session-tab";
  const SUBJECT_TITLE = {
    matan: "Матанализ",
    algebra: "Алгебра",
    geometry: "Геометрия",
    discrete: "Дискрет",
  };
  const DEFAULT_SRS = [0, 1, 3, 7];

  const REVIEW_STATE_KEY = "ucheba-review-state";
  const REVIEW_UNTIL_KEY = "ucheba-review-until";
  const PROGRESS_URL = "./session/my-progress.json";

  /** @type {any} */
  let plan = null;
  /** @type {Map<string, any>} */
  let catalog = new Map();
  /** @type {Map<string, {sut?: string, forms?: string[], algo?: string[]}>} */
  let skeletons = new Map();
  /** @type {Map<string, string[]>} ticketId → fact-card ids */
  let cardsByTicket = new Map();
  /** @type {Map<string, any>} card id → card */
  let examCardsById = new Map();
  /** Due-fact player state (main screen) */
  let dueFactQueue = [];
  let dueFactIdx = 0;
  let dueFactFlipped = false;
  let dueFactKey = "";
  /** Manual «билет целиком» for current card; dismiss suppresses auto once */
  let dueFactPeekManual = false;
  let dueFactPeekDismissId = "";
  let dueFactAnimating = false;
  const CARD_LEVEL_DAYS = [0, 2, 7, 30];
  /** ~share of flips that auto-open full ticket (boosted if card is weak) */
  const PEEK_BASE_PCT = 28;
  /** @type {string} */
  let viewDate = "";
  /** @type {HTMLElement | null} */
  let todayRoot = null;
  /** @type {HTMLElement | null} */
  let calendarRoot = null;
  /** @type {(name: string) => void} */
  let activateTab = () => {};
  /** @type {Map<string, Document>} exam HTML cache by page URL */
  const examDocCache = new Map();
  /** @type {Map<string, string>} ticketId → extracted HTML */
  const ticketHtmlCache = new Map();
  /** @type {Promise<void> | null} */
  let katexReady = null;
  /** Currently open accordion ticket id */
  let openTicketId = "";

  function todayStr() {
    const d = new Date();
    return isoDate(d);
  }

  function isoDate(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function parseIso(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d);
  }

  function addDays(iso, n) {
    const dt = parseIso(iso);
    dt.setDate(dt.getDate() + n);
    return isoDate(dt);
  }

  function fmtRu(iso) {
    const dt = parseIso(iso);
    return dt.toLocaleDateString("ru-RU", {
      weekday: "long",
      day: "numeric",
      month: "long",
    });
  }

  function loadState() {
    try {
      const raw = JSON.parse(localStorage.getItem(STATE_KEY) || "{}");
      if (!raw || typeof raw !== "object") return emptyState();
      return {
        version: 1,
        tickets: raw.tickets && typeof raw.tickets === "object" ? raw.tickets : {},
        checks: raw.checks && typeof raw.checks === "object" ? raw.checks : {},
      };
    } catch (_) {
      return emptyState();
    }
  }

  function emptyState() {
    return { version: 1, tickets: {}, checks: {} };
  }

  function saveState(state) {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function toast(msg) {
    const el =
      document.getElementById("toast") || document.getElementById("nb-toast");
    if (!el) {
      try {
        console.log(msg);
      } catch (_) {}
      return;
    }
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove("show"), 2400);
  }

  function loadReviewState() {
    try {
      const raw = JSON.parse(localStorage.getItem(REVIEW_STATE_KEY) || "{}");
      return raw && typeof raw === "object" ? raw : {};
    } catch (_) {
      return {};
    }
  }

  function loadReviewUntil() {
    try {
      const raw = JSON.parse(localStorage.getItem(REVIEW_UNTIL_KEY) || "{}");
      return raw && typeof raw === "object" ? raw : {};
    } catch (_) {
      return {};
    }
  }

  function buildProgressBlob() {
    const session = loadState();
    return {
      version: 1,
      kind: "ucheba-session-progress",
      exportedAt: new Date().toISOString(),
      session: {
        version: 1,
        tickets: session.tickets || {},
        checks: session.checks || {},
      },
      review: loadReviewState(),
      reviewUntil: loadReviewUntil(),
    };
  }

  function betterTicket(a, b) {
    if (!a) return b;
    if (!b) return a;
    const af = a.firstDone ? 1 : 0;
    const bf = b.firstDone ? 1 : 0;
    if (af !== bf) return af > bf ? a : b;
    const al = Number(a.level) || 0;
    const bl = Number(b.level) || 0;
    if (al !== bl) return al > bl ? a : b;
    if (a.firstDone && b.firstDone && a.firstDone !== b.firstDone) {
      return a.firstDone <= b.firstDone ? a : b;
    }
    if (a.due && b.due && a.due !== b.due) return a.due >= b.due ? a : b;
    return a;
  }

  function betterReview(a, b) {
    if (!a) return b;
    if (!b) return a;
    const al = Number(a.level) || 0;
    const bl = Number(b.level) || 0;
    if (al !== bl) return al > bl ? a : b;
    if (a.due && b.due && a.due !== b.due) return a.due >= b.due ? a : b;
    return a;
  }

  function applyProgressBlob(blob, mode) {
    if (!blob || typeof blob !== "object") throw new Error("пустой файл");
    const remoteSession = blob.session || blob;
    const remoteTickets =
      (remoteSession && remoteSession.tickets) || blob.tickets || {};
    const remoteChecks =
      (remoteSession && remoteSession.checks) || blob.checks || {};
    const remoteReview = blob.review || {};
    const remoteUntil = blob.reviewUntil || {};

    const local = loadState();
    const next = {
      version: 1,
      tickets: {},
      checks: {},
    };

    if (mode === "replace") {
      next.tickets = { ...remoteTickets };
      next.checks = { ...remoteChecks };
    } else {
      const ids = new Set([
        ...Object.keys(local.tickets || {}),
        ...Object.keys(remoteTickets || {}),
      ]);
      for (const id of ids) {
        next.tickets[id] = betterTicket(
          local.tickets[id],
          remoteTickets[id]
        );
      }
      next.checks = { ...(local.checks || {}), ...(remoteChecks || {}) };
    }
    saveState(next);

    if (mode === "replace") {
      try {
        localStorage.setItem(REVIEW_STATE_KEY, JSON.stringify(remoteReview || {}));
        localStorage.setItem(REVIEW_UNTIL_KEY, JSON.stringify(remoteUntil || {}));
      } catch (_) {}
    } else {
      const localR = loadReviewState();
      const mergedR = { ...localR };
      for (const id of Object.keys(remoteReview || {})) {
        mergedR[id] = betterReview(localR[id], remoteReview[id]);
      }
      const localU = loadReviewUntil();
      const mergedU = { ...localU, ...remoteUntil };
      try {
        localStorage.setItem(REVIEW_STATE_KEY, JSON.stringify(mergedR));
        localStorage.setItem(REVIEW_UNTIL_KEY, JSON.stringify(mergedU));
      } catch (_) {}
    }
    return next;
  }

  function downloadProgress() {
    const blob = buildProgressBlob();
    const text = JSON.stringify(blob, null, 2);
    const stamp = todayStr();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([text], { type: "application/json;charset=utf-8" })
    );
    a.download = `ucheba-session-progress-${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    toast("Скачан JSON — положи в репо и сделай publish");
  }

  function importProgressFile(file, mode) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const data = JSON.parse(String(reader.result || ""));
          applyProgressBlob(data, mode);
          refreshAll();
          toast(
            mode === "replace"
              ? "Прогресс заменён из файла"
              : "Прогресс слит с файлом"
          );
          resolve();
        } catch (e) {
          toast("Не удалось прочитать JSON");
          reject(e);
        }
      };
      reader.onerror = () => {
        toast("Ошибка чтения файла");
        reject(reader.error);
      };
      reader.readAsText(file, "utf-8");
    });
  }

  async function pullProgressFromSite(mode) {
    toast("Тяну прогресс с GitHub Pages…");
    try {
      const res = await fetch(PROGRESS_URL + "?t=" + Date.now(), {
        cache: "no-cache",
      });
      if (res.status === 404) {
        toast("На сайте ещё нет my-progress.json — сначала publish");
        return;
      }
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      if (!data || (data.kind && data.kind !== "ucheba-session-progress")) {
        // allow raw session shape too
        if (!data.session && !data.tickets) {
          throw new Error("не тот формат");
        }
      }
      applyProgressBlob(data, mode);
      refreshAll();
      toast(
        mode === "replace"
          ? "Прогресс с сайта подставлен"
          : "Прогресс с сайта слит"
      );
    } catch (e) {
      toast("Не удалось подтянуть: " + (e && e.message ? e.message : e));
    }
  }

  function wireSyncUi(root) {
    root.querySelector('[data-sync="export"]')?.addEventListener("click", () => {
      downloadProgress();
    });
    root.querySelector('[data-sync="pull-merge"]')?.addEventListener("click", () => {
      pullProgressFromSite("merge");
    });
    root.querySelector('[data-sync="pull-replace"]')?.addEventListener("click", () => {
      if (
        confirm(
          "Заменить весь локальный прогресс тем, что на сайте? Локальное, чего нет на сайте, пропадёт."
        )
      ) {
        pullProgressFromSite("replace");
      }
    });
    const fileInput = root.querySelector("#ss-progress-file");
    root.querySelector('[data-sync="import"]')?.addEventListener("click", () => {
      fileInput?.click();
    });
    fileInput?.addEventListener("change", () => {
      const f = fileInput.files && fileInput.files[0];
      if (!f) return;
      importProgressFile(f, "merge").finally(() => {
        fileInput.value = "";
      });
    });
    root
      .querySelector('[data-sync="import-replace"]')
      ?.addEventListener("click", () => {
        const input = root.querySelector("#ss-progress-file-replace");
        input?.click();
      });
    const fileReplace = root.querySelector("#ss-progress-file-replace");
    fileReplace?.addEventListener("change", () => {
      const f = fileReplace.files && fileReplace.files[0];
      if (!f) return;
      if (
        confirm("Заменить весь локальный прогресс содержимым файла?")
      ) {
        importProgressFile(f, "replace").finally(() => {
          fileReplace.value = "";
        });
      } else {
        fileReplace.value = "";
      }
    });
  }

  function ticketState(state, id) {
    const t = state.tickets[id];
    if (!t || typeof t !== "object") {
      return { firstDone: null, level: 0, due: null };
    }
    return {
      firstDone: typeof t.firstDone === "string" ? t.firstDone : null,
      level: Number.isFinite(+t.level) ? Math.max(0, Math.min(3, +t.level)) : 0,
      due: typeof t.due === "string" ? t.due : null,
    };
  }

  function srsDays() {
    const arr = plan && Array.isArray(plan.ticketSrsDays) ? plan.ticketSrsDays : DEFAULT_SRS;
    return arr.length ? arr : DEFAULT_SRS;
  }

  /** How many tickets already marked firstDone on this calendar day. */
  function countFirstDoneOn(state, day) {
    let n = 0;
    const tickets = (state && state.tickets) || {};
    for (const id of Object.keys(tickets)) {
      const t = tickets[id];
      if (t && t.firstDone === day) n += 1;
    }
    return n;
  }

  /**
   * First due after «пройден»: stagger by batches so a catch-up day
   * does not dump everything onto tomorrow.
   * Batch 0 → +base days, batch 1 → +base+1, …
   */
  function staggeredFirstDue(state, day) {
    const base = srsDays()[1] || 1;
    const batch =
      (plan && Number(plan.firstDueStaggerBatch)) > 0
        ? Number(plan.firstDueStaggerBatch)
        : 6;
    const already = countFirstDoneOn(state, day);
    const extra = Math.floor(already / batch);
    return addDays(day, Math.max(1, base + extra));
  }

  function syncFactCards(ticketId, level, due) {
    const ids = cardsByTicket.get(ticketId) || [];
    if (!ids.length) return;
    let review;
    try {
      review = JSON.parse(localStorage.getItem(REVIEW_STATE_KEY) || "{}");
      if (!review || typeof review !== "object") review = {};
    } catch (_) {
      review = {};
    }
    for (const cid of ids) {
      review[cid] = { level, due };
    }
    try {
      localStorage.setItem(REVIEW_STATE_KEY, JSON.stringify(review));
    } catch (_) {}
  }

  function markFirstDone(id, when) {
    const state = loadState();
    const cur = ticketState(state, id);
    const day = when || todayStr();
    let level = 1;
    let due = staggeredFirstDue(state, day);
    if (!cur.firstDone) {
      state.tickets[id] = { firstDone: day, level, due };
    } else {
      level = cur.level || 1;
      due = cur.due || due;
      state.tickets[id] = { firstDone: cur.firstDone, level, due };
    }
    saveState(state);
    syncFactCards(id, level, due);
  }

  function gradeTicket(id, kind) {
    const state = loadState();
    const today = todayStr();
    const cur = ticketState(state, id);
    let level = cur.level;
    let due = today;
    const ladder = srsDays();

    if (kind === "again") {
      // Fail → shortest step (+1 day), leave today's due list (not due=today).
      level = 0;
      due = addDays(today, 1);
    } else if (kind === "hard") {
      level = Math.max(1, Math.min(level, 1));
      due = addDays(today, ladder[1] || 1);
    } else {
      if (level < 1) level = 1;
      else if (level === 1) level = 2;
      else level = 3;
      const days = ladder[level] != null ? ladder[level] : 7;
      due = addDays(today, Math.max(1, days));
    }
    if (!cur.firstDone) {
      if (kind !== "again") {
        // First touch via grade: same stagger as «пройден»
        due = staggeredFirstDue(state, today);
      }
      state.tickets[id] = { firstDone: today, level, due };
    } else {
      state.tickets[id] = { firstDone: cur.firstDone, level, due };
    }
    saveState(state);
    syncFactCards(id, level, due);
  }

  function checkKey(dateIso, id) {
    return dateIso + "|" + id;
  }

  function isChecked(state, dateIso, id) {
    return !!state.checks[checkKey(dateIso, id)];
  }

  function setChecked(dateIso, id, on) {
    const state = loadState();
    const key = checkKey(dateIso, id);
    if (on) state.checks[key] = true;
    else delete state.checks[key];
    let synced = null;
    if (on) {
      const cur = ticketState(state, id);
      if (!cur.firstDone) {
        const level = 1;
        const due = staggeredFirstDue(state, dateIso);
        state.tickets[id] = { firstDone: dateIso, level, due };
        synced = { level, due };
      }
    }
    saveState(state);
    if (synced) syncFactCards(id, synced.level, synced.due);
  }

  function dayByDate(iso) {
    if (!plan || !Array.isArray(plan.days)) return null;
    return plan.days.find((d) => d.date === iso) || null;
  }

  function allPlannedBefore(iso) {
    if (!plan) return [];
    const out = [];
    const seen = new Set();
    for (const day of plan.days) {
      if (day.date >= iso) break;
      for (const it of day.new || []) {
        if (!it || !it.id || seen.has(it.id)) continue;
        seen.add(it.id);
        out.push({ ...it, planned: day.date });
      }
    }
    return out;
  }

  /** Keep first occurrence of each ticket id (due before accent). */
  function uniqueByTicketId(list) {
    const out = [];
    const seen = new Set();
    for (const it of list || []) {
      if (!it || !it.id || seen.has(it.id)) continue;
      seen.add(it.id);
      out.push(it);
    }
    return out;
  }

  function progressStats(state) {
    const total = catalog.size;
    let done = 0;
    const bySubject = {};
    for (const sid of Object.keys(SUBJECT_TITLE)) {
      bySubject[sid] = { done: 0, total: 0 };
    }
    for (const [id, meta] of catalog) {
      const sid = meta.subject || id.split(":")[0];
      if (!bySubject[sid]) bySubject[sid] = { done: 0, total: 0 };
      bySubject[sid].total += 1;
      if (ticketState(state, id).firstDone) {
        done += 1;
        bySubject[sid].done += 1;
      }
    }
    return {
      done,
      total,
      pct: total ? Math.round((100 * done) / total) : 0,
      bySubject,
    };
  }

  function dayProgress(state, day) {
    const items = day.new || [];
    if (!items.length) {
      return { done: 0, total: 0, pct: 100, status: day.mode === "review_only" ? "review" : "empty" };
    }
    let done = 0;
    for (const it of items) {
      if (ticketState(state, it.id).firstDone) done += 1;
    }
    const total = items.length;
    const pct = Math.round((100 * done) / total);
    let status = "todo";
    if (done === total) status = "done";
    else if (done > 0) status = "partial";
    return { done, total, pct, status };
  }

  function fmtShort(iso) {
    const dt = parseIso(iso);
    return dt.toLocaleDateString("ru-RU", {
      weekday: "short",
      day: "numeric",
      month: "short",
    });
  }

  function subjectChips(items) {
    const counts = {};
    for (const it of items || []) {
      counts[it.subject] = (counts[it.subject] || 0) + 1;
    }
    return Object.keys(counts)
      .map(
        (s) =>
          `<span class="${chipClass(s)}">${esc(SUBJECT_TITLE[s] || s)} ${counts[s]}</span>`
      )
      .join(" ");
  }

  function dayFocus(day) {
    if (day && Array.isArray(day.focus)) return day.focus;
    return [];
  }

  function dueTickets(state, iso, focusIds) {
    const focus = Array.isArray(focusIds) ? focusIds : [];
    const list = [];
    for (const [id, meta] of catalog) {
      const st = ticketState(state, id);
      if (!st.firstDone) continue;
      if (!st.due || st.due <= iso) list.push({ id, meta, st });
    }
    list.sort((a, b) => {
      const af = focus.includes(a.meta.subject) ? 0 : 1;
      const bf = focus.includes(b.meta.subject) ? 0 : 1;
      if (af !== bf) return af - bf;
      if (a.st.due !== b.st.due) return (a.st.due || "").localeCompare(b.st.due || "");
      return a.id.localeCompare(b.id);
    });
    return list;
  }

  /** Extra focus-subject tickets (already learned) to drill before an exam. */
  function accentTickets(state, iso, focusIds, excludeIds) {
    const focus = Array.isArray(focusIds) ? focusIds : [];
    if (!focus.length) return [];
    const skip = new Set(excludeIds || []);
    const list = [];
    for (const [id, meta] of catalog) {
      if (!focus.includes(meta.subject)) continue;
      if (skip.has(id)) continue;
      const st = ticketState(state, id);
      if (!st.firstDone) continue;
      // Already in the due queue — never show twice in «Вспомни».
      if (!st.due || st.due <= iso) continue;
      list.push({ id, meta, st, accent: true });
    }
    list.sort((a, b) => {
      const ad = a.st.due || "9999";
      const bd = b.st.due || "9999";
      if (ad !== bd) return ad.localeCompare(bd);
      return a.id.localeCompare(b.id);
    });
    const kind = (dayByDate(iso) || {}).focusKind;
    const limit = kind === "exam_day" ? 10 : kind === "pre_exam" ? 8 : 4;
    return list.slice(0, limit);
  }

  const CATCHUP_ORDER = { matan: 0, discrete: 1, algebra: 2 };

  function cmpCatchup(a, b) {
    const sa = CATCHUP_ORDER[a.subject] != null ? CATCHUP_ORDER[a.subject] : 9;
    const sb = CATCHUP_ORDER[b.subject] != null ? CATCHUP_ORDER[b.subject] : 9;
    if (sa !== sb) return sa - sb;
    return (a.n || 0) - (b.n || 0);
  }

  function debtItems(state, iso) {
    const pending = [];
    for (const it of allPlannedBefore(iso)) {
      const st = ticketState(state, it.id);
      if (st.firstDone) continue;
      if (isChecked(state, it.planned, it.id)) continue;
      pending.push(it);
    }
    pending.sort(cmpCatchup);
    return {
      show: pending,
      more: 0,
      total: pending.length,
    };
  }

  /** One first-pass queue: overdue debt + today's new (deduped). */
  function firstPassQueue(state, iso) {
    const debt = debtItems(state, iso);
    const day = dayByDate(iso) || { new: [] };
    const seen = new Set(debt.show.map((it) => it.id));
    const items = debt.show.map((it) => ({
      ...it,
      debt: true,
      planned: it.planned,
    }));
    for (const it of day.new || []) {
      if (!it || !it.id || seen.has(it.id)) continue;
      if (ticketState(state, it.id).firstDone) continue;
      seen.add(it.id);
      items.push({ ...it, debt: false, planned: iso });
    }
    items.sort(cmpCatchup);
    return { items, debtTotal: debt.total };
  }

  function chipClass(subject) {
    return "ss-chip ss-chip-" + subject;
  }

  /* Маркер ключевых слов — тот же набор, что в тетрадь.js (билеты) */
  const KW_GROUPS = [
    {
      cls: "nb-kw-thm",
      words: [
        "Теорема",
        "Лемма",
        "Предложение",
        "Следствие",
        "Утверждение",
        "Corollary",
        "Theorem",
        "Lemma",
      ],
    },
    {
      cls: "nb-kw-def",
      words: ["Определение", "Критерий", "Аксиома", "Definition", "Axiom"],
    },
    {
      cls: "nb-kw-ex",
      words: [
        "Пример",
        "Контрпример",
        "Замечание",
        "Example",
        "Remark",
        "Note",
      ],
    },
    {
      cls: "nb-kw-pf",
      words: ["Доказательство", "Своими словами", "Идея", "Proof"],
    },
  ];
  const KW_SKIP =
    "SCRIPT,STYLE,NOSCRIPT,TEXTAREA,CODE,PRE,KBD,SAMP,.katex,.katex-display,.nb-chrome,.nb-app-header,.nb-menu-panel,.ss-side-rail,mark.nb-kw,.ss-chip,button.ss-btn,button.ss-side-btn";

  function kwEscape(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function buildKwMatcher() {
    const items = [];
    KW_GROUPS.forEach((g) => {
      g.words.forEach((w) => items.push({ word: w, cls: g.cls }));
    });
    items.sort((a, b) => b.word.length - a.word.length);
    const clsByLower = {};
    items.forEach((it) => {
      const k = it.word.toLowerCase();
      if (!clsByLower[k]) clsByLower[k] = it.cls;
    });
    const alt = items.map((it) => kwEscape(it.word)).join("|");
    const re = new RegExp(
      "(?<![\\p{L}\\p{N}_])(" + alt + ")(?![\\p{L}\\p{N}_])",
      "giu"
    );
    return { re, clsByLower };
  }

  const kwMatcher = buildKwMatcher();

  function shouldSkipKwNode(node) {
    if (!node || node.nodeType !== 1) return false;
    if (node.matches && node.matches(KW_SKIP)) return true;
    if (node.closest && node.closest(KW_SKIP)) return true;
    return false;
  }

  function highlightKeywords(root) {
    if (!root) return;
    const m = kwMatcher;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || !node.nodeValue.trim()) {
          return NodeFilter.FILTER_REJECT;
        }
        if (shouldSkipKwNode(node.parentElement)) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach((textNode) => {
      const text = textNode.nodeValue;
      m.re.lastIndex = 0;
      if (!m.re.test(text)) return;
      m.re.lastIndex = 0;
      const frag = document.createDocumentFragment();
      let last = 0;
      let match;
      while ((match = m.re.exec(text))) {
        if (match.index > last) {
          frag.appendChild(
            document.createTextNode(text.slice(last, match.index))
          );
        }
        const mark = document.createElement("mark");
        const cls = m.clsByLower[match[1].toLowerCase()] || "nb-kw-thm";
        mark.className = "nb-kw " + cls;
        mark.textContent = match[1];
        frag.appendChild(mark);
        last = match.index + match[1].length;
      }
      if (last < text.length) {
        frag.appendChild(document.createTextNode(text.slice(last)));
      }
      textNode.parentNode.replaceChild(frag, textNode);
    });
  }

  function esc(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function isLocalHub() {
    const path = (global.location && global.location.pathname) || "";
    // Only the timetable app shell (…/notebooks.html). Published Pages is
    // /notebooks/ or /notebooks/index.html — flat HTML next to index.
    return /notebooks\.html$/i.test(path);
  }

  function ticketHref(meta) {
    if (!meta) return "#";
    let href = meta.href || "#";
    if (!isLocalHub()) {
      // catalog stores ./notebooks/file.html#… for the local app layout
      href = href.replace(/^\.\/notebooks\//, "./");
    }
    return href || "#";
  }

  function splitHref(href) {
    const raw = String(href || "#");
    const i = raw.indexOf("#");
    if (i < 0) return { path: raw, hash: "" };
    return { path: raw.slice(0, i) || "./", hash: raw.slice(i + 1) };
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error("script " + src));
      document.head.appendChild(s);
    });
  }

  function ensureKatex() {
    if (global.renderMathInElement && global.katex) return Promise.resolve();
    if (katexReady) return katexReady;
    const localBase = "./vendor/katex";
    const cdnBase = "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist";
    katexReady = (async () => {
      const bases = [localBase, cdnBase];
      let lastErr = null;
      for (const base of bases) {
        try {
          if (![...document.querySelectorAll("link[rel=stylesheet]")].some((l) =>
            (l.href || "").includes("katex")
          )) {
            const link = document.createElement("link");
            link.rel = "stylesheet";
            link.href = base + "/katex.min.css";
            document.head.appendChild(link);
          }
          if (!global.katex) await loadScript(base + "/katex.min.js");
          if (!global.renderMathInElement) {
            await loadScript(base + "/contrib/auto-render.min.js");
          }
          return;
        } catch (err) {
          lastErr = err;
        }
      }
      throw lastErr || new Error("katex");
    })().catch((err) => {
      katexReady = null;
      throw err;
    });
    return katexReady;
  }

  function renderKatexIn(el) {
    if (!el || !global.renderMathInElement) return;
    try {
      global.renderMathInElement(el, {
        delimiters: [
          { left: "$$", right: "$$", display: true },
          { left: "\\(", right: "\\)", display: false },
          { left: "\\[", right: "\\]", display: true },
          { left: "$", right: "$", display: false },
        ],
        throwOnError: false,
      });
    } catch (_) {}
  }

  function rewriteRelativeUrls(root, pageUrl) {
    const base = new URL(String(pageUrl).split("#")[0], location.href);
    root.querySelectorAll("[src], [href]").forEach((node) => {
      ["src", "href"].forEach((attr) => {
        const v = node.getAttribute(attr);
        if (
          !v ||
          v.startsWith("#") ||
          v.startsWith("data:") ||
          /^(https?:|mailto:|javascript:)/i.test(v)
        ) {
          return;
        }
        try {
          node.setAttribute(attr, new URL(v, base).href);
        } catch (_) {}
      });
    });
  }

  function examPathCandidates(pagePath) {
    const p = String(pagePath || "./");
    const out = [p];
    if (p.includes("/notebooks/")) {
      out.push(p.replace("/notebooks/", "/"));
    } else if (/^\.\/[^/]+\.html$/i.test(p)) {
      out.push("./notebooks/" + p.slice(2));
    }
    return out;
  }

  async function fetchExamDoc(pagePath) {
    if (examDocCache.has(pagePath)) return examDocCache.get(pagePath);
    let lastErr = null;
    let doc = null;
    let usedPath = pagePath;
    for (const cand of examPathCandidates(pagePath)) {
      if (examDocCache.has(cand)) {
        doc = examDocCache.get(cand);
        usedPath = cand;
        break;
      }
      try {
        const res = await fetch(cand, { cache: "no-cache" });
        if (!res.ok) {
          lastErr = new Error("HTTP " + res.status + " " + cand);
          continue;
        }
        const html = await res.text();
        doc = new DOMParser().parseFromString(html, "text/html");
        usedPath = cand;
        examDocCache.set(cand, doc);
        break;
      } catch (err) {
        lastErr = err;
      }
    }
    if (!doc) throw lastErr || new Error("fetch " + pagePath);
    examDocCache.set(pagePath, doc);
    return doc;
  }

  function findTicketHeading(doc, hash) {
    const raw = decodeURIComponent(String(hash || "").replace(/^#/, "")).trim();
    if (!raw) return null;
    let start = doc.getElementById(raw);
    if (start) return start;
    const heads = [...doc.querySelectorAll("h2[id]")];
    // Exact / prefix: discrete-билет-1 → discrete-билет-1-…
    start = heads.find((h) => h.id === raw || h.id.startsWith(raw + "-"));
    if (start) return start;
    // Numbered fallback: …билет-12…
    const m = raw.match(/(?:^|-)(?:билет-)?(\d+)(?:-|$)/i) || raw.match(/^(\d+)-/);
    if (m) {
      const n = m[1];
      const re = new RegExp("(^|-)(билет-)?" + n + "(-|$)", "i");
      start = heads.find((h) => re.test(h.id));
      if (start) return start;
    }
    return null;
  }

  function extractTicketHtml(doc, hash, pagePath) {
    const start = findTicketHeading(doc, hash);
    if (!start) return "";
    const box = doc.createElement("div");
    box.appendChild(start.cloneNode(true));
    let el = start.nextElementSibling;
    while (el && String(el.tagName || "").toUpperCase() !== "H2") {
      box.appendChild(el.cloneNode(true));
      el = el.nextElementSibling;
    }
    rewriteRelativeUrls(box, pagePath);
    return box.innerHTML;
  }

  function skeletonHtml(ticketId) {
    const sk = skeletons.get(ticketId);
    if (!sk) return "";
    const forms = (sk.forms || []).map((x) => `<li>${x}</li>`).join("");
    const algo = (sk.algo || []).map((x) => `<li>${x}</li>`).join("");
    return (
      `<div class="ticket-skeleton">` +
      `<p><strong>Скелет.</strong></p>` +
      `<p><strong>Суть:</strong> ${sk.sut || ""}</p>` +
      (forms
        ? `<p><strong>Формулировки:</strong></p><ul>${forms}</ul>`
        : "") +
      (algo
        ? `<p><strong>Алгоритм доказательства:</strong></p><ol>${algo}</ol>`
        : "") +
      `</div>`
    );
  }

  async function loadTicketBody(ticketId, meta) {
    if (ticketHtmlCache.has(ticketId)) return ticketHtmlCache.get(ticketId);
    const href = ticketHref(meta);
    const { path, hash } = splitHref(href);
    const doc = await fetchExamDoc(path);
    let html = extractTicketHtml(doc, hash, path);
    if (!html) throw new Error("билет не найден: #" + hash);
    // Prefer JSON skeleton at top; drop duplicate inlined skeleton from notebook
    html = html.replace(
      /<div class="ticket-skeleton">[\s\S]*?<\/div>/i,
      ""
    );
    html = html.replace(
      /<p[^>]*>\s*<strong>\s*Скелет\.?\s*<\/strong>[\s\S]*?(?=<h2|<h3|<p[^>]*>\s*<strong>\s*(Определение|Теорема|Лемма|Предложение|Утверждение))/i,
      ""
    );
    const sk = skeletonHtml(ticketId);
    if (sk) html = sk + html;
    ticketHtmlCache.set(ticketId, html);
    return html;
  }

  function shellOf(el) {
    return el && el.closest ? el.closest(".ss-card-shell") : null;
  }

  const RAIL_TOP_PAD = 4.6 * 16;
  const RAIL_OUTSIDE_GAP = 10;
  let railRaf = 0;

  function clearRailInline(rail) {
    if (!rail) return;
    rail.style.top = "";
    rail.style.left = "";
    rail.style.right = "";
    rail.style.visibility = "";
  }

  function pinOpenSideRail() {
    if (!todayRoot) return;
    const shell = todayRoot.querySelector(".ss-card-shell.is-open");
    const rail = shell && shell.querySelector(".ss-side-rail");
    if (!shell || !rail) return;

    /* Anchor to the gray section panel — rail must sit past its right border */
    const panel =
      shell.closest(".ss-section") ||
      shell.closest(".ss-debt") ||
      shell;
    const panelRect = panel.getBoundingClientRect();
    const shellRect = shell.getBoundingClientRect();
    const railH = Math.max(rail.offsetHeight, 48);
    const railW = Math.max(rail.offsetWidth, 46);
    const viewH = window.innerHeight || 0;
    const viewW = window.innerWidth || 0;

    if (shellRect.bottom < RAIL_TOP_PAD || shellRect.top > viewH - 24) {
      rail.style.visibility = "hidden";
      return;
    }
    rail.style.visibility = "visible";

    let top = Math.min(
      Math.max(shellRect.top, RAIL_TOP_PAD),
      shellRect.bottom - railH - 8
    );
    top = Math.max(8, Math.min(top, viewH - railH - 8));

    let left = panelRect.right + RAIL_OUTSIDE_GAP;
    if (left + railW > viewW - 6) {
      left = Math.max(6, viewW - railW - 6);
    }

    rail.style.right = "auto";
    rail.style.left = Math.round(left) + "px";
    rail.style.top = Math.round(top) + "px";
  }

  function schedulePinSideRail() {
    if (railRaf) return;
    railRaf = requestAnimationFrame(() => {
      railRaf = 0;
      pinOpenSideRail();
    });
  }

  function closeAllAccordions(exceptId) {
    if (!todayRoot) return;
    todayRoot.querySelectorAll(".ss-card-shell.is-open").forEach((shell) => {
      if (exceptId && shell.getAttribute("data-id") === exceptId) return;
      shell.classList.remove("is-open");
      shell.querySelector(".ss-card")?.classList.remove("is-open");
      clearRailInline(shell.querySelector(".ss-side-rail"));
      const btn = shell.querySelector('[data-act="toggle"]');
      if (btn) btn.setAttribute("aria-expanded", "false");
    });
    if (!exceptId) openTicketId = "";
  }

  async function openAccordion(el) {
    const shell = shellOf(el) || el;
    const id = shell.getAttribute("data-id");
    const meta = catalog.get(id) || {};
    const body = shell.querySelector(".ss-ticket-body");
    const toggle = shell.querySelector('[data-act="toggle"]');
    if (!body) return;

    closeAllAccordions(id);
    shell.classList.add("is-open");
    shell.querySelector(".ss-card")?.classList.add("is-open");
    if (toggle) toggle.setAttribute("aria-expanded", "true");
    openTicketId = id;
    schedulePinSideRail();

    if (!body.getAttribute("data-loaded")) {
      body.innerHTML = `<p class="ss-empty">Загрузка билета…</p>`;
      try {
        await ensureKatex();
        const html = await loadTicketBody(id, meta);
        body.innerHTML = html;
        body.setAttribute("data-loaded", "1");
        highlightKeywords(body);
        renderKatexIn(body);
      } catch (e) {
        const href = ticketHref(meta);
        body.innerHTML = `<p class="ss-empty">Не удалось встроить билет. <a href="${esc(
          href
        )}">Открыть отдельно</a></p>`;
      }
      schedulePinSideRail();
    } else {
      renderKatexIn(body);
    }

    requestAnimationFrame(() => {
      try {
        shell.scrollIntoView({ behavior: "smooth", block: "nearest" });
      } catch (_) {}
      schedulePinSideRail();
    });
  }

  function toggleAccordion(el) {
    const shell = shellOf(el) || el;
    if (shell.classList.contains("is-open")) {
      closeAllAccordions();
      return;
    }
    openAccordion(shell);
  }

  function renderLearnItem(it, state, dateIso, opts) {
    const meta = catalog.get(it.id) || {};
    const title = meta.title || "Билет " + it.n;
    const done =
      !!ticketState(state, it.id).firstDone || isChecked(state, dateIso, it.id);
    let debtChip = "";
    if (opts && opts.debt && it.planned) {
      const lag = Math.round(
        (parseIso(dateIso) - parseIso(it.planned)) / 86400000
      );
      const lagNote = lag > 0 ? ` · ${lag} дн` : "";
      debtChip = `<span class="ss-chip ss-chip-debt">долг с ${esc(fmtShort(it.planned))}${lagNote}</span>`;
    }
    const open = openTicketId === it.id ? " is-open" : "";
    return `<div class="ss-card-shell${open}" data-id="${esc(it.id)}" data-kind="learn">
      <article class="ss-card ss-item${done ? " is-done" : ""}${open}">
        <div class="ss-card-head">
          <button type="button" class="ss-expand" data-act="toggle" aria-expanded="${
            open ? "true" : "false"
          }">
            <div class="ss-expand-main">
              <div class="ss-item-tags">
                <span class="${chipClass(it.subject)}">${esc(SUBJECT_TITLE[it.subject] || it.subject)}</span>
                ${debtChip}
              </div>
              <span class="ss-item-title">№ ${it.n}. ${esc(title)}</span>
            </div>
            <span class="ss-chevron" aria-hidden="true"></span>
          </button>
        </div>
        <div class="ss-expand-panel">
          <div class="ss-expand-panel-inner">
            <div class="ss-ticket-body"${
              openTicketId === it.id && ticketHtmlCache.has(it.id) ? ' data-loaded="1"' : ""
            }>${
              openTicketId === it.id && ticketHtmlCache.has(it.id)
                ? ticketHtmlCache.get(it.id)
                : ""
            }</div>
          </div>
        </div>
      </article>
      <aside class="ss-side-rail" aria-label="Действия">
        <button type="button" class="ss-side-btn ss-side-done${done ? " is-done" : ""}" data-act="done"${
          done ? " disabled" : ""
        } title="Пройден" aria-label="Пройден"><span>✓</span></button>
      </aside>
    </div>`;
  }

  function renderRecall(list) {
    if (!list.length) {
      return `<p class="ss-empty">На сегодня нет due-повторов.</p>`;
    }
    return list
      .map(({ id, meta, st, accent }) => {
        const title = meta.title || id;
        const open = openTicketId === id ? " is-open" : "";
        return `<div class="ss-card-shell${open}" data-id="${esc(id)}" data-kind="recall">
          <article class="ss-card ss-recall${accent ? " is-accent" : ""}${open}">
            <div class="ss-card-head">
              <button type="button" class="ss-expand" data-act="toggle" aria-expanded="${
                open ? "true" : "false"
              }">
                <div class="ss-expand-main">
                  <div class="ss-item-tags">
                    <span class="${chipClass(meta.subject)}">${esc(SUBJECT_TITLE[meta.subject] || meta.subject)}</span>
                    ${accent ? '<span class="ss-chip ss-chip-accent">акцент</span>' : ""}
                    <span class="ss-chip">due ${esc(st.due || "—")} · ур. ${st.level}</span>
                  </div>
                  <span class="ss-item-title">№ ${meta.n}. ${esc(title)}</span>
                </div>
                <span class="ss-chevron" aria-hidden="true"></span>
              </button>
            </div>
            <div class="ss-expand-panel">
              <div class="ss-expand-panel-inner">
                <div class="ss-ticket-body"${
                  openTicketId === id && ticketHtmlCache.has(id) ? ' data-loaded="1"' : ""
                }>${
                  openTicketId === id && ticketHtmlCache.has(id)
                    ? ticketHtmlCache.get(id)
                    : ""
                }</div>
              </div>
            </div>
          </article>
          <aside class="ss-side-rail ss-side-rail-lights" aria-label="Оценка">
            <button type="button" class="ss-side-btn ss-side-again" data-grade="again" title="Не вспомнил" aria-label="Не вспомнил"><span>✕</span></button>
            <button type="button" class="ss-side-btn ss-side-hard" data-grade="hard" title="Шатко" aria-label="Шатко"><span>~</span></button>
            <button type="button" class="ss-side-btn ss-side-good" data-grade="good" title="Вспомнил" aria-label="Вспомнил"><span>✓</span></button>
          </aside>
        </div>`;
      })
      .join("");
  }

  function refreshAll() {
    if (todayRoot) renderToday(todayRoot);
    if (calendarRoot) renderCalendar(calendarRoot);
  }

  function renderCalendar(root) {
    if (!root || !plan) return;
    const state = loadState();
    const today = todayStr();
    const stats = progressStats(state);
    const debt = debtItems(state, today);
    const todayDay = dayByDate(today);
    const due = dueTickets(state, today, dayFocus(todayDay));

    const examsHtml = (plan.exams || [])
      .map((ex) => {
        const title = ex.title || SUBJECT_TITLE[ex.subject] || ex.subject;
        return `<li><span class="${chipClass(ex.subject)}">${esc(
          title
        )}</span> ${esc(ex.date)}</li>`;
      })
      .join("");

    const subjectBars = Object.keys(SUBJECT_TITLE)
      .map((sid) => {
        const s = stats.bySubject[sid] || { done: 0, total: 0 };
        if (!s.total) return "";
        const pct = Math.round((100 * s.done) / s.total);
        return `<div class="ss-cal-subj">
          <div class="ss-cal-subj-head">
            <span class="${chipClass(sid)}">${esc(SUBJECT_TITLE[sid])}</span>
            <span class="ss-meta">${s.done}/${s.total}</span>
          </div>
          <div class="ss-progress-bar" aria-hidden="true"><div class="ss-progress-fill" style="width:${pct}%"></div></div>
        </div>`;
      })
      .join("");

    const rows = (plan.days || [])
      .map((day) => {
        const prog = dayProgress(state, day);
        const isToday = day.date === today;
        const isPast = day.date < today;
        const cls = [
          "ss-cal-day",
          "is-" + prog.status,
          isToday ? "is-today" : "",
          isPast && prog.status !== "done" && prog.total ? "is-debt" : "",
        ]
          .filter(Boolean)
          .join(" ");
        const statusLabel =
          prog.status === "done"
            ? "готово"
            : prog.status === "partial"
              ? `${prog.done}/${prog.total}`
              : prog.status === "review"
                ? "повтор"
                : prog.status === "empty"
                  ? "—"
                  : isPast
                    ? "долг"
                    : `${prog.total} нов.`;
          const focus = dayFocus(day);
        const focusChip = focus.length
          ? focus
              .map(
                (s) =>
                  `<span class="${chipClass(s)}">акцент · ${esc(
                    SUBJECT_TITLE[s] || s
                  )}</span>`
              )
              .join(" ")
          : "";
        const ticketsPreview = (day.new || [])
          .slice(0, 4)
          .map((it) => {
            const meta = catalog.get(it.id) || {};
            const ok = !!ticketState(state, it.id).firstDone;
            return `<li class="${ok ? "is-done" : ""}"><span class="${chipClass(
              it.subject
            )}">${esc(SUBJECT_TITLE[it.subject] || it.subject)}</span> №${it.n}${
              meta.title ? " · " + esc(meta.title) : ""
            }</li>`;
          })
          .join("");
        const more =
          (day.new || []).length > 4
            ? `<li class="ss-meta">…ещё ${(day.new || []).length - 4}</li>`
            : "";
        return `<button type="button" class="${cls}" data-open-day="${esc(day.date)}">
          <div class="ss-cal-day-top">
            <span class="ss-cal-date">${esc(fmtShort(day.date))}${
          isToday ? " · сегодня" : ""
        }</span>
            <span class="ss-cal-status">${esc(statusLabel)}</span>
          </div>
          <div class="ss-cal-label">${esc(day.label || "")}</div>
          <div class="ss-cal-chips">${focusChip || subjectChips(day.new)}</div>
          ${
            ticketsPreview
              ? `<ul class="ss-cal-tickets">${ticketsPreview}${more}</ul>`
              : `<p class="ss-empty">Только повтор due-билетов</p>`
          }
          ${
            prog.total
              ? `<div class="ss-progress-bar ss-cal-mini" aria-hidden="true"><div class="ss-progress-fill" style="width:${prog.pct}%"></div></div>`
              : ""
          }
        </button>`;
      })
      .join("");

    root.innerHTML = `
      <div class="ss-hero">
        <p class="ss-kicker">Календарь сессии</p>
        <h1 class="ss-title">План и прогресс</h1>
        <div class="ss-progress">
          <div class="ss-progress-bar" aria-hidden="true"><div class="ss-progress-fill" style="width:${stats.pct}%"></div></div>
          <p class="ss-progress-label">Первый проход: ${stats.done} / ${stats.total} (${stats.pct}%)</p>
        </div>
      </div>

      <section class="ss-section">
        <h2>Экзамены</h2>
        <ul class="ss-exam-list">${examsHtml || '<li class="ss-empty">Нет дат</li>'}</ul>
        <p class="ss-section-lead" style="margin-top:.55rem">За ${plan.focusWindow || 6} дней до предмета — акцент повтора именно на нём.</p>
      </section>

      <section class="ss-section">
        <h2>По предметам</h2>
        <div class="ss-cal-subjects">${subjectBars || '<p class="ss-empty">Нет каталога</p>'}</div>
        <p class="ss-meta" style="margin-top:.75rem">due на сегодня: ${due.length}</p>
      </section>

      <section class="ss-section">
        <h2>Синхронизация · GitHub</h2>
        <p class="ss-section-lead">
          Прогресс в браузере. Через GitHub Pages: скачай JSON → на ПК
          <code>python scripts/install_session_progress.py файл.json</code>
          → <code>publish_notebooks</code> → на другом устройстве «С сайта».
        </p>
        <div class="ss-item-actions ss-sync-actions">
          <button type="button" class="ss-btn ss-btn-primary" data-sync="export">Скачать JSON</button>
          <button type="button" class="ss-btn" data-sync="import">Слить из файла</button>
          <button type="button" class="ss-btn" data-sync="import-replace">Заменить из файла</button>
          <button type="button" class="ss-btn" data-sync="pull-merge">С сайта · слить</button>
          <button type="button" class="ss-btn" data-sync="pull-replace">С сайта · заменить</button>
        </div>
        <input id="ss-progress-file" type="file" accept="application/json,.json" hidden>
        <input id="ss-progress-file-replace" type="file" accept="application/json,.json" hidden>
      </section>

      <section class="ss-section">
        <h2>Дни</h2>
        <p class="ss-section-lead">Нажми день — откроется занятие на вкладке «Сегодня».</p>
        <div class="ss-cal-list">${rows}</div>
      </section>
    `;

    wireSyncUi(root);

    root.querySelectorAll("[data-open-day]").forEach((btn) => {
      btn.addEventListener("click", () => {
        viewDate = btn.getAttribute("data-open-day") || todayStr();
        activateTab("today");
        refreshAll();
        todayRoot?.scrollIntoView?.({ behavior: "smooth", block: "start" });
      });
    });

    /* не скроллим к «сегодня» при открытии вкладки — иначе прыжок в середину */
  }

  function renderToday(root) {
    if (!root || !plan) return;
    const state = loadState();
    if (!viewDate) viewDate = todayStr();
    // clamp to plan range
    if (viewDate < plan.start) viewDate = plan.start;
    if (viewDate > plan.end) viewDate = plan.end;

    const day = dayByDate(viewDate) || {
      date: viewDate,
      minutes: plan.minutes || 120,
      mode: viewDate > plan.firstPassEnd ? "review_only" : "first_pass",
      label: "День",
      new: [],
    };
    const stats = progressStats(state);
    const focus = dayFocus(day);
    const due = dueTickets(state, viewDate, focus);
    const accent = accentTickets(
      state,
      viewDate,
      focus,
      due.map((x) => x.id)
    );
    const recallList = uniqueByTicketId(due.concat(accent));
    const fp = firstPassQueue(state, viewDate);
    const isToday = viewDate === todayStr();
    const principles = (plan.principles || [])
      .map((p) => `<li>${esc(p)}</li>`)
      .join("");
    const focusNote = focus.length
      ? `Акцент: ${focus.map((s) => SUBJECT_TITLE[s] || s).join(", ")}.`
      : "";
    function ticketWord(n) {
      const m10 = n % 10;
      const m100 = n % 100;
      if (m10 === 1 && m100 !== 11) return "билет";
      if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return "билета";
      return "билетов";
    }
    function dayWord(n) {
      const m10 = n % 10;
      const m100 = n % 100;
      if (m10 === 1 && m100 !== 11) return "день";
      if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return "дня";
      return "дней";
    }
    const leftToPass = Math.max(0, (stats.total || 0) - (stats.done || 0));
    const anchorIso = plan.firstPassEnd || (plan.exams && plan.exams[0] && plan.exams[0].date) || plan.end;
    const daysLeft = anchorIso
      ? Math.ceil((parseIso(anchorIso) - parseIso(viewDate)) / 86400000)
      : 0;
    let lagNote = "Отставания по плану нет.";
    if (fp.debtTotal > 0 || leftToPass > 0) {
      const parts = [];
      if (fp.debtTotal > 0) {
        parts.push(
          `к плану не закрыто ${fp.debtTotal} ${ticketWord(fp.debtTotal)}`
        );
      }
      parts.push(`всего осталось ${leftToPass} ${ticketWord(leftToPass)}`);
      if (daysLeft > 0 && leftToPass > 0) {
        const pace = Math.max(1, Math.ceil(leftToPass / daysLeft));
        parts.push(
          `до ${fmtShort(anchorIso)} ≈${daysLeft} ${dayWord(daysLeft)} → ориентир ~${pace} ${ticketWord(pace)}/день (скелет)`
        );
      } else if (daysLeft <= 0 && leftToPass > 0) {
        parts.push("дата первого прохода уже прошла — бери столько, сколько тянешь");
      }
      lagNote = parts.join(". ") + ".";
    }

    const firstPassHtml = fp.items.length
      ? fp.items
          .map((it) =>
            renderLearnItem(it, state, viewDate, {
              debt: !!it.debt,
            })
          )
          .join("")
      : `<p class="ss-empty">${
          day.mode === "review_only"
            ? day.focusKind === "exam_day"
              ? "День экзамена — лёгкий повтор по предмету, без нового."
              : "Первый проход закрыт по плану — только повтор."
            : "На этот день очередь первого прохода пуста."
        }</p>`;

    root.innerHTML = `
      <div class="ss-hero">
        <p class="ss-kicker">${isToday ? "Сегодня" : "День плана"} · ${esc(fmtRu(viewDate))}</p>
        <h1 class="ss-title">${esc(day.label || "Занятие")}</h1>
        <div class="ss-progress">
          <div class="ss-progress-bar" aria-hidden="true"><div class="ss-progress-fill" style="width:${stats.pct}%"></div></div>
          <p class="ss-progress-label">Первый проход: ${stats.done} / ${stats.total} (${stats.pct}%)</p>
          <p class="ss-meta">${esc(lagNote)}</p>
        </div>
      </div>

      <div class="ss-nav">
        <button type="button" class="ss-btn" data-nav="-1">← Вчера</button>
        <button type="button" class="ss-btn ss-btn-primary" data-nav="today">Сегодня</button>
        <button type="button" class="ss-btn" data-nav="1">Завтра →</button>
      </div>

      <section class="ss-section">
        <h2>Вспомни · due${focus.length ? " + акцент" : ""}</h2>
        <p class="ss-section-lead">Повтор — карточки по сегодняшним due-билетам. Иногда после переворота откроется билет целиком.${
          focusNote ? " " + esc(focusNote) : ""
        }</p>
        ${renderDueFactsBlock(recallList)}
        ${renderDueTicketFallback(recallList)}
      </section>

      <section class="ss-section${fp.debtTotal ? " ss-section-debtish" : ""}">
        <h2>Первый проход</h2>
        <p class="ss-section-lead">${esc(lagNote)} Отметь «пройден», когда можешь назвать условия и идею доказательства вслух.</p>
        ${firstPassHtml}
      </section>

      <section class="ss-section">
        <h2>Принципы</h2>
        <ul class="ss-principles">${principles}</ul>
        <p class="ss-meta" style="margin-top:.75rem">Прогресс хранится в браузере (localStorage). Кнопка «Обновить» кэш не стирает отметки.</p>
      </section>
    `;

    highlightKeywords(root);
    wireDueFacts(root);

    root.querySelectorAll("[data-nav]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const v = btn.getAttribute("data-nav");
        if (v === "today") viewDate = todayStr();
        else viewDate = addDays(viewDate, Number(v));
        openTicketId = "";
        dueFactKey = "";
        dueFactPeekManual = false;
        dueFactPeekDismissId = "";
        refreshAll();
      });
    });

    root.querySelectorAll(".ss-card-shell").forEach((shell) => {
      const id = shell.getAttribute("data-id");
      const kind = shell.getAttribute("data-kind");
      shell.querySelector('[data-act="toggle"]')?.addEventListener("click", (e) => {
        e.preventDefault();
        toggleAccordion(shell);
      });
      shell.querySelectorAll('[data-act="done"]').forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          openTicketId = "";
          setChecked(viewDate, id, true);
          markFirstDone(id, viewDate);
          refreshAll();
        });
      });
      if (kind === "recall") {
        shell.querySelectorAll("[data-grade]").forEach((btn) => {
          btn.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            openTicketId = "";
            gradeTicket(id, btn.getAttribute("data-grade"));
            refreshAll();
          });
        });
      }
    });

    // Restore KaTeX if an open card was re-rendered with cached HTML
    const openBody = root.querySelector(
      ".ss-card-shell.is-open .ss-ticket-body[data-loaded]"
    );
    if (openBody) {
      highlightKeywords(openBody);
      ensureKatex()
        .then(() => {
          renderKatexIn(openBody);
          schedulePinSideRail();
        })
        .catch(() => schedulePinSideRail());
    } else {
      schedulePinSideRail();
    }
  }

  async function fetchJson(url) {
    const res = await fetch(url, { cache: "no-cache" });
    if (!res.ok) throw new Error("HTTP " + res.status + " " + url);
    return res.json();
  }

  function indexFactCards(cards) {
    cardsByTicket = new Map();
    examCardsById = new Map();
    if (!Array.isArray(cards)) return;
    for (const card of cards) {
      if (!card || !card.id || !card.subject) continue;
      examCardsById.set(card.id, card);
      const m = String(card.anchor || "").match(/Билет\s+(\d+)/i);
      if (!m) continue;
      const tid = card.subject + ":" + m[1];
      if (!cardsByTicket.has(tid)) cardsByTicket.set(tid, []);
      cardsByTicket.get(tid).push(card.id);
    }
  }

  function loadReviewCardState() {
    try {
      const raw = JSON.parse(localStorage.getItem(REVIEW_STATE_KEY) || "{}");
      return raw && typeof raw === "object" ? raw : {};
    } catch (_) {
      return {};
    }
  }

  function saveReviewCardState(state) {
    try {
      localStorage.setItem(REVIEW_STATE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function reviewCardState(state, id) {
    const s = state[id];
    if (!s || typeof s !== "object") return { level: 0, due: todayStr() };
    return {
      level: Number.isFinite(+s.level) ? Math.max(0, Math.min(3, +s.level)) : 0,
      due: typeof s.due === "string" ? s.due : todayStr(),
    };
  }

  function shuffleInPlace(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = arr[i];
      arr[i] = arr[j];
      arr[j] = t;
    }
    return arr;
  }

  /** Cards for today's due(+accent) tickets; prefer card-due, else all for those tickets. */
  function buildDueFactQueue(recallList) {
    const ticketIds = recallList.map((x) => x.id);
    const today = todayStr();
    const rstate = loadReviewCardState();
    const pool = [];
    const seen = new Set();
    for (const tid of ticketIds) {
      for (const cid of cardsByTicket.get(tid) || []) {
        if (seen.has(cid)) continue;
        const card = examCardsById.get(cid);
        if (!card) continue;
        seen.add(cid);
        pool.push(card);
      }
    }
    if (!pool.length) return [];
    const dueOnly = pool.filter((c) => {
      if (!rstate[c.id]) return true;
      return reviewCardState(rstate, c.id).due <= today;
    });
    return shuffleInPlace(dueOnly.length ? dueOnly.slice() : pool.slice());
  }

  function ensureDueFactQueue(recallList) {
    const key =
      viewDate +
      "|" +
      recallList
        .map((x) => x.id)
        .sort()
        .join(",");
    if (key !== dueFactKey) {
      dueFactKey = key;
      dueFactQueue = buildDueFactQueue(recallList);
      dueFactIdx = 0;
      dueFactFlipped = false;
      dueFactPeekManual = false;
      dueFactPeekDismissId = "";
    }
  }

  function currentDueFact() {
    return dueFactQueue[dueFactIdx] || null;
  }

  function factTicketLabel(card) {
    const a = String(card?.anchor || "").trim();
    if (/^(Билет|Вопрос|Вопросы)\b/i.test(a)) return a;
    const nMatch = a.match(/(\d+)/);
    return nMatch ? "Билет " + nMatch[1] : "";
  }

  function factOriginLine(card) {
    if (!card) return "";
    const subj = SUBJECT_TITLE[card.subject] || card.subject || "";
    const ticket = factTicketLabel(card);
    if (subj && ticket) return subj + " · " + ticket;
    return subj || ticket || "";
  }

  function ticketIdForCard(card) {
    if (!card || !card.subject) return "";
    const m = String(card.anchor || "").match(/Билет\s+(\d+)/i);
    return m ? card.subject + ":" + m[1] : "";
  }

  function hashStr(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  /** Stable ~28% (more if card is weak): after flip, show full ticket with the answer. */
  function shouldAutoPeekTicket(card) {
    if (!card) return false;
    const st = reviewCardState(loadReviewCardState(), card.id);
    const roll = hashStr(String(card.id) + "|" + viewDate + "|peek") % 100;
    let thr = PEEK_BASE_PCT;
    if (st.level <= 0) thr = 48;
    else if (st.level === 1) thr = 36;
    return roll < thr;
  }

  function peekWanted(card) {
    if (!dueFactFlipped || !card) return false;
    if (dueFactPeekManual) return true;
    if (dueFactPeekDismissId === card.id) return false;
    return shouldAutoPeekTicket(card);
  }

  function gradeButtonsHtml(hidden) {
    return `
      <div class="ss-fact-grade${hidden ? " is-hidden" : ""}" role="group" aria-label="Оценка">
        <button type="button" class="ss-fact-grade-btn ss-fact-again" data-act="fact-grade" data-grade="again">
          <span class="ss-fact-grade-ico" aria-hidden="true">✕</span>
          <span class="ss-fact-grade-text">
            <span class="ss-fact-grade-lab">Не знаю</span>
            <span class="ss-fact-grade-sub">ещё раз сегодня</span>
          </span>
        </button>
        <button type="button" class="ss-fact-grade-btn ss-fact-hard" data-act="fact-grade" data-grade="hard">
          <span class="ss-fact-grade-ico" aria-hidden="true">~</span>
          <span class="ss-fact-grade-text">
            <span class="ss-fact-grade-lab">Шатко</span>
            <span class="ss-fact-grade-sub">через 2 дня</span>
          </span>
        </button>
        <button type="button" class="ss-fact-grade-btn ss-fact-good" data-act="fact-grade" data-grade="good">
          <span class="ss-fact-grade-ico" aria-hidden="true">✓</span>
          <span class="ss-fact-grade-text">
            <span class="ss-fact-grade-lab">Знаю</span>
            <span class="ss-fact-grade-sub">интервал ↑</span>
          </span>
        </button>
      </div>`;
  }

  function renderDueTicketFallback(recallList) {
    const orphans = (recallList || []).filter(
      (x) => !(cardsByTicket.get(x.id) || []).length
    );
    if (!orphans.length) return "";
    return `
      <h3 class="ss-subhead">Билеты без карточек</h3>
      <p class="ss-meta" style="margin:0 0 .55rem">Для этих due пока нет фактов в банке — оцени целиком.</p>
      ${renderRecall(orphans)}`;
  }

  function renderDueFactsBlock(recallList) {
    ensureDueFactQueue(recallList);
    if (!dueFactQueue.length) {
      return `<p class="ss-empty">По сегодняшним due-билетам карточек пока нет. Полный банк — в «Карточки».</p>`;
    }
    if (dueFactIdx >= dueFactQueue.length) {
      return `<p class="ss-empty">Карточки по сегодняшним due пройдены. Новый — в «Первый проход»; полный банк — «Карточки».</p>`;
    }
    const card = currentDueFact();
    const origin = factOriginLine(card);
    const peekOn = peekWanted(card);
    const autoPeek = shouldAutoPeekTicket(card);
    return `
      <div class="ss-facts" data-ss-facts="1">
        <p class="ss-facts-meta">${dueFactIdx + 1} / ${dueFactQueue.length}</p>
        <button type="button" class="ss-fact-card is-enter" data-act="fact-flip" aria-label="Перевернуть карточку">
          <span class="ss-fact-label">${dueFactFlipped ? "Ответ" : "Вопрос"}</span>
          <span class="ss-fact-ticket">${esc(origin)}</span>
          <div class="ss-fact-body">${dueFactFlipped ? card.back || "" : card.front || ""}</div>
          <span class="ss-fact-hint">${
            dueFactFlipped ? "нажми, чтобы вернуть вопрос" : "нажми, чтобы перевернуть"
          }</span>
        </button>
        ${gradeButtonsHtml(!dueFactFlipped)}
        <div class="ss-fact-peek-bar${dueFactFlipped ? "" : " is-hidden"}">
          <button type="button" class="ss-fact-peek-btn${peekOn ? " is-on" : ""}" data-act="fact-peek">
            ${peekOn ? "Скрыть билет" : "Билет целиком"}
          </button>
        </div>
        <div class="ss-fact-peek${peekOn ? "" : " is-hidden"}" data-ss-fact-peek="1">
          <p class="ss-fact-peek-title">${
            peekOn && autoPeek && !dueFactPeekManual
              ? "Билет целиком · авто"
              : "Билет целиком"
          }</p>
          <div class="ss-fact-peek-body"><p class="ss-empty">Загрузка…</p></div>
        </div>
        <p class="ss-meta" style="margin-top:.55rem">Полный банк: «Карточки». Иногда после ответа сам откроется билет — глянь структуру.</p>
      </div>`;
  }

  async function fillDueFactPeek(box, card) {
    const peek = box && box.querySelector("[data-ss-fact-peek]");
    const body = peek && peek.querySelector(".ss-fact-peek-body");
    if (!body || !card) return;
    const tid = ticketIdForCard(card);
    const meta = catalog.get(tid) || {
      subject: card.subject,
      n: (String(card.anchor || "").match(/(\d+)/) || [])[1],
      title: factTicketLabel(card),
    };
    const sk = tid ? skeletonHtml(tid) : "";
    body.innerHTML =
      sk || `<p class="ss-empty">Скелета нет — гружу текст билета…</p>`;
    renderKatexIn(body);
    if (!tid) return;
    try {
      await ensureKatex();
      const html = await loadTicketBody(tid, meta);
      if (currentDueFact() && ticketIdForCard(currentDueFact()) === tid) {
        body.innerHTML = html;
        highlightKeywords(body);
        renderKatexIn(body);
      }
    } catch (_) {
      if (!sk) {
        body.innerHTML = `<p class="ss-empty">Не удалось открыть билет.</p>`;
      }
    }
  }

  function paintDueFactInPlace(root, opts) {
    const box = root.querySelector("[data-ss-facts]");
    if (!box) return;
    const card = currentDueFact();
    if (!card) {
      box.outerHTML = `<p class="ss-empty">Карточки по сегодняшним due пройдены. Новый — в «Первый проход»; полный банк — «Карточки».</p>`;
      return;
    }
    const animate = opts && opts.animate;
    const metaEl = box.querySelector(".ss-facts-meta");
    const ticketEl = box.querySelector(".ss-fact-ticket");
    const body = box.querySelector(".ss-fact-body");
    const label = box.querySelector(".ss-fact-label");
    const hint = box.querySelector(".ss-fact-hint");
    const grade = box.querySelector(".ss-fact-grade");
    const cardEl = box.querySelector(".ss-fact-card");
    const peekBar = box.querySelector(".ss-fact-peek-bar");
    const peekBtn = box.querySelector("[data-act=fact-peek]");
    const peek = box.querySelector("[data-ss-fact-peek]");
    const peekOn = peekWanted(card);
    const autoPeek = shouldAutoPeekTicket(card);
    const peekTitle = box.querySelector(".ss-fact-peek-title");

    if (metaEl) metaEl.textContent = `${dueFactIdx + 1} / ${dueFactQueue.length}`;
    if (ticketEl) ticketEl.textContent = factOriginLine(card);
    if (label) label.textContent = dueFactFlipped ? "Ответ" : "Вопрос";
    if (body) body.innerHTML = dueFactFlipped ? card.back || "" : card.front || "";
    if (hint)
      hint.textContent = dueFactFlipped
        ? "нажми, чтобы вернуть вопрос"
        : "нажми, чтобы перевернуть";
    if (grade) {
      grade.classList.toggle("is-hidden", !dueFactFlipped);
      if (dueFactFlipped) {
        grade.classList.remove("is-pop");
        void grade.offsetWidth;
        grade.classList.add("is-pop");
      }
    }
    if (peekBar) peekBar.classList.toggle("is-hidden", !dueFactFlipped);
    if (peekBtn) {
      peekBtn.classList.toggle("is-on", peekOn);
      peekBtn.textContent = peekOn ? "Скрыть билет" : "Билет целиком";
    }
    if (peekTitle) {
      peekTitle.textContent =
        peekOn && autoPeek && !dueFactPeekManual
          ? "Билет целиком · авто"
          : "Билет целиком";
    }
    if (peek) {
      const wasHidden = peek.classList.contains("is-hidden");
      peek.classList.toggle("is-hidden", !peekOn);
      if (
        peekOn &&
        (wasHidden ||
          !peek.getAttribute("data-loaded-for") ||
          peek.getAttribute("data-loaded-for") !== card.id)
      ) {
        peek.setAttribute("data-loaded-for", card.id);
        fillDueFactPeek(box, card);
      }
    }
    if (cardEl && animate === "flip") {
      cardEl.classList.remove("is-enter", "is-exit");
      cardEl.classList.add("is-flip");
      window.setTimeout(() => cardEl.classList.remove("is-flip"), 220);
    } else if (cardEl && animate === "enter") {
      cardEl.classList.remove("is-exit", "is-flip");
      cardEl.classList.remove("is-enter");
      void cardEl.offsetWidth;
      cardEl.classList.add("is-enter");
    }
    if (cardEl) cardEl.classList.toggle("is-flipped", !!dueFactFlipped);
    renderKatexIn(body);
  }

  function remainingCardsForTicket(tid, fromIdx) {
    if (!tid) return 0;
    let n = 0;
    for (let i = fromIdx; i < dueFactQueue.length; i++) {
      if (ticketIdForCard(dueFactQueue[i]) === tid) n += 1;
    }
    return n;
  }

  function gradeDueFact(kind) {
    const card = currentDueFact();
    if (!card || !dueFactFlipped || dueFactAnimating) return;
    const tid = ticketIdForCard(card);
    const state = loadReviewCardState();
    const today = todayStr();
    const cur = reviewCardState(state, card.id);
    let level = cur.level;
    let due = today;
    if (kind === "again") {
      level = 0;
      due = today;
      dueFactQueue.push(card);
    } else if (kind === "hard") {
      level = 1;
      due = addDays(today, 2);
    } else {
      if (level < 1) level = 1;
      else if (level === 1) level = 2;
      else level = 3;
      const days = CARD_LEVEL_DAYS[level] || 30;
      due = addDays(today, days < 2 ? 2 : days);
    }
    state[card.id] = { level, due };
    saveReviewCardState(state);

    const box = todayRoot && todayRoot.querySelector("[data-ss-facts]");
    const cardEl = box && box.querySelector(".ss-fact-card");
    dueFactAnimating = true;
    if (cardEl) {
      cardEl.classList.remove("is-enter", "is-flip");
      cardEl.classList.add("is-exit");
    }

    window.setTimeout(() => {
      dueFactIdx += 1;
      dueFactFlipped = false;
      dueFactPeekManual = false;
      dueFactPeekDismissId = "";
      // Last card of this ticket in remaining queue → move ticket SRS too
      if (kind !== "again" && tid && remainingCardsForTicket(tid, dueFactIdx) === 0) {
        gradeTicket(tid, kind);
      }
      dueFactAnimating = false;
      if (todayRoot) {
        const facts = todayRoot.querySelector("[data-ss-facts]");
        if (!facts || !currentDueFact()) {
          refreshAll();
          return;
        }
        paintDueFactInPlace(todayRoot, { animate: "enter" });
      }
    }, 180);
  }

  function wireDueFacts(root) {
    const box = root.querySelector("[data-ss-facts]");
    if (!box) return;
    box.querySelector("[data-act=fact-flip]")?.addEventListener("click", (e) => {
      e.preventDefault();
      if (dueFactAnimating) return;
      dueFactFlipped = !dueFactFlipped;
      if (!dueFactFlipped) dueFactPeekManual = false;
      paintDueFactInPlace(root, { animate: "flip" });
    });
    box.querySelectorAll("[data-act=fact-grade]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        gradeDueFact(btn.getAttribute("data-grade"));
      });
    });
    box.querySelector("[data-act=fact-peek]")?.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const card = currentDueFact();
      if (!card || !dueFactFlipped) return;
      if (peekWanted(card)) {
        dueFactPeekManual = false;
        dueFactPeekDismissId = card.id;
      } else {
        dueFactPeekManual = true;
        dueFactPeekDismissId = "";
      }
      paintDueFactInPlace(root);
    });
    const body = box.querySelector(".ss-fact-body");
    if (body) {
      ensureKatex().then(() => renderKatexIn(body)).catch(() => {});
    }
    const card = currentDueFact();
    if (card && peekWanted(card)) fillDueFactPeek(box, card);
  }

  async function init(rootOrOpts) {
    if (rootOrOpts && rootOrOpts.nodeType === 1) {
      todayRoot = rootOrOpts;
      calendarRoot = document.getElementById("session-calendar");
    } else {
      todayRoot =
        (rootOrOpts && rootOrOpts.today) ||
        document.getElementById("session-today");
      calendarRoot =
        (rootOrOpts && rootOrOpts.calendar) ||
        document.getElementById("session-calendar");
    }
    if (todayRoot) todayRoot.innerHTML = `<p class="ss-empty">Загрузка плана сессии…</p>`;
    if (calendarRoot) calendarRoot.innerHTML = `<p class="ss-empty">Загрузка календаря…</p>`;
    try {
      const [p, c, sk] = await Promise.all([
        fetchJson("./session/plan.json"),
        fetchJson("./session/catalog.json"),
        fetchJson("./session/skeletons.json").catch(() => ({})),
      ]);
      plan = p;
      catalog = new Map();
      for (const t of c.tickets || []) catalog.set(t.id, t);
      skeletons = new Map();
      if (sk && typeof sk === "object") {
        for (const [id, val] of Object.entries(sk)) {
          if (val && typeof val === "object") skeletons.set(id, val);
        }
      }
      try {
        const bank = await fetchJson("./review/cards-exam.json");
        indexFactCards(bank.cards || []);
      } catch (_) {
        cardsByTicket = new Map();
        examCardsById = new Map();
      }
      viewDate = todayStr();
      if (viewDate < plan.start) viewDate = plan.start;
      refreshAll();
      if (!window.__ssRailPinned) {
        window.__ssRailPinned = true;
        window.addEventListener("scroll", schedulePinSideRail, {
          passive: true,
        });
        window.addEventListener("resize", schedulePinSideRail);
      }
    } catch (e) {
      const msg = `<p class="ss-empty">Не удалось загрузить session/plan.json (${esc(
        String(e && e.message ? e.message : e)
      )}). Проверь офлайн-кэш или нажми «Обновить» онлайн.</p>`;
      if (todayRoot) todayRoot.innerHTML = msg;
      if (calendarRoot) calendarRoot.innerHTML = msg;
    }
  }

  function wireTabs() {
    const tabs = document.querySelectorAll(".nb-tab");
    const panels = {
      today: document.getElementById("panel-today"),
      calendar: document.getElementById("panel-calendar"),
      notebooks: document.getElementById("panel-notebooks"),
    };
    const allowed = new Set(["today", "calendar", "notebooks"]);
    activateTab = function activate(name) {
      if (!allowed.has(name)) name = "today";
      tabs.forEach((t) => {
        const on = t.getAttribute("data-tab") === name;
        t.classList.toggle("is-active", on);
        t.setAttribute("aria-selected", on ? "true" : "false");
      });
      Object.entries(panels).forEach(([k, el]) => {
        if (!el) return;
        el.hidden = k !== name;
      });
      if (name === "calendar" && calendarRoot && plan) renderCalendar(calendarRoot);
      try {
        localStorage.setItem(TAB_KEY, name);
      } catch (_) {}
      try {
        window.scrollTo(0, 0);
      } catch (_) {}
    };
    tabs.forEach((t) =>
      t.addEventListener("click", () => activateTab(t.getAttribute("data-tab")))
    );
    let start = "today";
    try {
      const saved = localStorage.getItem(TAB_KEY);
      if (allowed.has(saved)) start = saved;
    } catch (_) {}
    const q = new URLSearchParams(location.search).get("tab");
    if (allowed.has(q)) start = q;
    activateTab(start);
  }

  global.SessionToday = {
    init,
    wireTabs,
    STATE_KEY,
  };
})(window);
