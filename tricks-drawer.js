(function () {
  const DATA_URL = "./matan-tricks.json";
  const ALLOWED = new Set([
    "",
    "index.html",
    "notebooks.html",
    "review.html",
    "matan-exam.html",
  ]);

  const page = (location.pathname.split("/").pop() || "").toLowerCase();
  if (!ALLOWED.has(page)) return;
  if (document.getElementById("nb-tricks-tab")) return;

  let rows = [];
  let katexReady = null;
  let lastFocus = null;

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
    if (window.renderMathInElement && window.katex) return Promise.resolve();
    if (katexReady) return katexReady;
    const bases = ["./vendor/katex", "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist"];
    katexReady = (async () => {
      let lastErr = null;
      for (const base of bases) {
        try {
          if (
            ![...document.querySelectorAll("link[rel=stylesheet]")].some((l) =>
              (l.href || "").includes("katex")
            )
          ) {
            const link = document.createElement("link");
            link.rel = "stylesheet";
            link.href = base + "/katex.min.css";
            document.head.appendChild(link);
          }
          if (!window.katex) await loadScript(base + "/katex.min.js");
          if (!window.renderMathInElement) {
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

  function renderMath(el) {
    if (!window.renderMathInElement || !el) return;
    window.renderMathInElement(el, {
      delimiters: [
        { left: "$$", right: "$$", display: true },
        { left: "\\(", right: "\\)", display: false },
        { left: "\\[", right: "\\]", display: true },
      ],
      throwOnError: false,
    });
  }

  function currentTicket() {
    const hash = decodeURIComponent(location.hash || "");
    const m = hash.match(/билет-(\d+)/i);
    return m ? Number(m[1]) : null;
  }

  function mount() {
    const tab = document.createElement("button");
    tab.type = "button";
    tab.id = "nb-tricks-tab";
    tab.className = "nb-tricks-tab";
    tab.setAttribute("aria-controls", "nb-tricks-drawer");
    tab.setAttribute("aria-expanded", "false");
    tab.setAttribute("aria-label", "Открыть таблицу трюков");
    tab.innerHTML = '<span class="nb-tricks-tab-icon" aria-hidden="true">›</span>';

    const overlay = document.createElement("div");
    overlay.className = "nb-tricks-overlay";
    overlay.id = "nb-tricks-overlay";

    const drawer = document.createElement("aside");
    drawer.id = "nb-tricks-drawer";
    drawer.className = "nb-tricks-drawer";
    drawer.setAttribute("role", "dialog");
    drawer.setAttribute("aria-modal", "true");
    drawer.setAttribute("aria-labelledby", "nb-tricks-title");
    drawer.setAttribute("aria-hidden", "true");
    drawer.innerHTML =
      '<div class="nb-tricks-head">' +
      '<h2 class="nb-tricks-title" id="nb-tricks-title">Трюки</h2>' +
      '<input class="nb-tricks-search" id="nb-tricks-search" type="search" placeholder="Найти" aria-label="Найти билет">' +
      '<button type="button" class="nb-tricks-close" id="nb-tricks-close" aria-label="Закрыть">×</button>' +
      "</div>" +
      '<div class="nb-tricks-body" id="nb-tricks-body">' +
      '<p class="nb-tricks-status">Загрузка…</p>' +
      "</div>";

    document.body.appendChild(tab);
    document.body.appendChild(overlay);
    document.body.appendChild(drawer);

    tab.addEventListener("click", () => {
      if (drawer.classList.contains("is-open")) close();
      else open();
    });
    overlay.addEventListener("click", close);
    drawer.querySelector("#nb-tricks-close").addEventListener("click", close);
    drawer.querySelector("#nb-tricks-search").addEventListener("input", (e) => {
      filterRows(String(e.target.value || ""));
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && drawer.classList.contains("is-open")) {
        e.preventDefault();
        close();
      }
    });
  }

  function setOpen(open) {
    const tab = document.getElementById("nb-tricks-tab");
    const drawer = document.getElementById("nb-tricks-drawer");
    const overlay = document.getElementById("nb-tricks-overlay");
    const icon = tab && tab.querySelector(".nb-tricks-tab-icon");
    if (!tab || !drawer || !overlay) return;
    drawer.classList.toggle("is-open", open);
    overlay.classList.toggle("is-open", open);
    drawer.setAttribute("aria-hidden", open ? "false" : "true");
    tab.setAttribute("aria-expanded", open ? "true" : "false");
    tab.setAttribute("aria-label", open ? "Закрыть таблицу трюков" : "Открыть таблицу трюков");
    if (icon) icon.textContent = open ? "‹" : "›";
    document.body.classList.toggle("nb-tricks-lock", open);
  }

  async function open() {
    lastFocus = document.activeElement;
    setOpen(true);
    const closeBtn = document.getElementById("nb-tricks-close");
    if (closeBtn) closeBtn.focus();
    if (!rows.length) await loadRows();
    highlightCurrent();
  }

  function close() {
    setOpen(false);
    const tab = document.getElementById("nb-tricks-tab");
    if (lastFocus && typeof lastFocus.focus === "function") lastFocus.focus();
    else if (tab) tab.focus();
  }

  function filterRows(query) {
    const q = query.trim().toLowerCase();
    document.querySelectorAll("#nb-tricks-body tbody tr").forEach((tr) => {
      const hay = (tr.getAttribute("data-hay") || "").toLowerCase();
      tr.hidden = q !== "" && !hay.includes(q);
    });
  }

  function highlightCurrent() {
    const n = currentTicket();
    const body = document.getElementById("nb-tricks-body");
    if (!body) return;
    body.querySelectorAll("tr.is-current").forEach((tr) => tr.classList.remove("is-current"));
    if (!n) return;
    const row = body.querySelector('tr[data-n="' + n + '"]');
    if (!row) return;
    row.classList.add("is-current");
    row.scrollIntoView({ block: "center" });
  }

  function renderTable(list) {
    const body = document.getElementById("nb-tricks-body");
    if (!body) return;
    const table = document.createElement("table");
    table.className = "nb-tricks-table";
    table.innerHTML =
      "<thead><tr>" +
      '<th class="nb-tricks-n">Билет</th>' +
      '<th class="nb-tricks-title-col">Утверждение</th>' +
      "<th>Главный трюк</th>" +
      "</tr></thead>";
    const tbody = document.createElement("tbody");
    list.forEach((row) => {
      const tr = document.createElement("tr");
      tr.setAttribute("data-n", String(row.n));
      tr.setAttribute(
        "data-hay",
        [row.n, row.title, row.trick].join(" ")
      );
      const tdN = document.createElement("td");
      tdN.className = "nb-tricks-n";
      const link = document.createElement("a");
      link.href = "./matan-exam.html#билет-" + row.n;
      link.textContent = String(row.n);
      tdN.appendChild(link);
      const tdTitle = document.createElement("td");
      tdTitle.className = "nb-tricks-title-col";
      tdTitle.textContent = row.title;
      const tdTrick = document.createElement("td");
      tdTrick.textContent = row.trick;
      tr.appendChild(tdN);
      tr.appendChild(tdTitle);
      tr.appendChild(tdTrick);
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    body.replaceChildren(table);
  }

  async function loadRows() {
    const body = document.getElementById("nb-tricks-body");
    try {
      const res = await fetch(DATA_URL, { credentials: "same-origin" });
      if (!res.ok) throw new Error("json " + res.status);
      const data = await res.json();
      rows = Array.isArray(data.rows) ? data.rows : [];
      if (!rows.length) throw new Error("empty");
      renderTable(rows);
      try {
        await ensureKatex();
        renderMath(body);
      } catch (_) {}
    } catch (_) {
      if (body) {
        body.innerHTML = '<p class="nb-tricks-status">Таблица не загрузилась.</p>';
      }
    }
  }

  function boot() {
    if (!document.querySelector('link[href*="tricks-drawer.css"]')) {
      const self = document.querySelector('script[src*="tricks-drawer.js"]');
      const ver = self && /[?&]v=(\d+)/.exec(self.src || "");
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = "./tricks-drawer.css" + (ver ? "?v=" + ver[1] : "");
      document.head.appendChild(link);
    }
    mount();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
