/* Общая оболочка тетрадей: тема, верхний chrome, меню, таблицы, лайтбокс */
(function () {
  "use strict";

  var THEME_KEY = "ucheba-theme"; /* light | dark | system */

  function ready(fn) {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", fn);
    } else {
      fn();
    }
  }

  /* Icons8 ios7 PNG (data-URL — стабильно на github.io) */
  var ICONS = {
    close:
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAYAAABXAvmHAAAACXBIWXMAAAsTAAALEwEAmpwYAAABBklEQVR4nO2ZWwqDMBREZwlDuodS6PbtJlqwS7II+ZAiYuJ9Be58+aM5x0cyQSCTyWSi5g7gBeDmyEAAE4Bnz8kr/AJgBlBgn1LHXipLl/27XuBr/CQI4CMxtocEpeA9JCgNbylBLXgLCWrDa0rQCl5DgtbwkhJu8BIS7vBXJMLA90iEg2+RCAt/RiI8/JHEMPB7NXj+O/ao5ZefxDB3fpvtazOcQBn5FeLOB+u5s2vK0WwTXoInpsqwEmyY58NJsGORCiPBCyusuwQF6oGbhGS3obWERjGjlYRmq6S2hEUlppaEZZ+ntITHZoRSEp47KUpIDP+D41FP9OzwpTKsLJlMJoN4+QEIX7k5RvgYrgAAAABJRU5ErkJggg==",
    home:
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAYAAABXAvmHAAAACXBIWXMAAAsTAAALEwEAmpwYAAACT0lEQVR4nO2ZT0gVURSHP9GkBBPrgYtQJFcuamO6aJOQ5qJW0io0IVq4aym4CmrhIqJNiwgJamPRooWgERK4iAihVopFQSEUlYmpJaRN3PgNXKz5o2+m7sD94DDz5p5z7vm9d+dwZx54ImkEpoBHOi8UncAHIJB9Bk5QACqAYWBDhd+SBbo2LB8n2QvcV7HrwAVr7CzwTWPjQD2OcRh4pQLfAu1/8WnXWCBfE2PTCnRZduQf1U4/sKbCHgKlGN+SfALF9Ov6Uet+sa0nz8Krgeua6CdwCahMEVcpXxMTKMdpnb8B7gHz+tyXV/GmLT7VJEvAqR3kMDFLVpcyx1GNXc1TwHHgoyZ4DrSUkatFOcIlcztPARXqLD+U/A5Qk0He3cBNq9VeBK5lLaAOeGC1yEGyZ1C5zRyrWQo4BLxUwndAB/nRoTnCJXW+3IRnrG/jMdBA/uwHJjXnd+DcTpJUASNWixxJ2SKzvN+GgE3VcENtOxUHgCcKXAZ6+X+cBL6olhmgOSngGPBeAS/KbJFZ0QQ8U02fgO64nyzcRc5l1CKzokY1ha12aOuu9q613s1xGveY3lLjWDiwC1jUTnGgAAIGVOuims1v9gF7tKV1XUCrajU1/0FRBETiBRRZQK2eddNYrWsCrkQ8EkaZaYWXXRIwobgF4HWCLcjXxDgnoC2Fr/HxAqLwAkjGCyAGL4BkvABi8AJIxgsgBi+AZLwAYvACcETAit5FprVlxc2m8J213rvObMNW0ggoWY4u2le9fk/8N+ago1a3zWXnIW9+AZ8jiAG01bOLAAAAAElFTkSuQmCC",
    menu:
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAYAAABXAvmHAAAACXBIWXMAAAsTAAALEwEAmpwYAAAAV0lEQVR4nO3YsQ3AMAzEQM6g2ksYWic7Zdu0SZ1OpQzxAA7w7YMkSX8BXE0LChJ4m5aVAQu4m7YqAyRJkibbwNO0PWKAJEnSZOv0azFPP3fj9HtdkjTHB4XK3MkdWVDmAAAAAElFTkSuQmCC",
    moon:
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAYAAABXAvmHAAAACXBIWXMAAAsTAAALEwEAmpwYAAADtElEQVR4nO2ZbWhNcRzHP9eemiUvhHiDsjcelilka4oXEnlLHhrKZIZ4o5Y8vLTwVoiFRM1eeKNQSHnKynOstNDaZISxrbWxq399T/07O+ees93du7/at0733v/v9z/n9zv/3/OFMUQiFyjkP8YLIAn80veLQDUwg/8E9cCAlPBfTUAVUITjmAucBfpCFPkC7AMKcBzzgMcSugs4Dby0FHkPLMdxjANOWEosA9YALVr7CxwEEjiOvfKNHzqZ8UAd8EeKNAD5OI6jErbZcmRzGr+1fsN1v0gAjRL2lLVeCrRp/bLr5jQF+C7TKbHW5wOdUqIWx1EjQa/71lcB/Qq/S3AYBcBXncIsH+2QlHulssRZHJOgRmC/cu9EMyflLEol5NMA2grRWl0OrTnATyWyoNrooZTYgsO4JSEXB9A2inYPh3FeQq4PoOWr6DMnNB1HUScFdoTQr4q+CUdxRALuDqHvFN2U5k7iZISjzhXdOLSTaJCAK0Po40XvwFG8kYCp+uVuleGmr3AKkxRh2iOqz09ScoK9aLR5rjA2WtgmwS5F8LUEKVCoxQE5ymjgvmRYHcHXoZMaZEKdoxiilurZHyMqzgJVrIFO7E0H+tRMZAsJ4IGevSuC1wujhn8QLlrjjSdZ9PKdeqaJQHkRvJXiPRNErPYNm46TeSwEetR1lcfgvyDZNgQRZ1jCd+lzD5nDbODzEHrePNm+8YGpYUxNuuE5KTGg0UciA2/eE74+5v3Xiv92KqYqMb3WxOyHfjdqepAuErL5Hkv43Jh778SpRItUcyc1YJqnoVNSo4+aNAZNZVa06ZfZJGLurdC+DzEcnf1iblHxVKShkzfy61ADXqo2MBUmK8N6ScqLNnEc1oN5xjPt3U4MmDf8VhtMg+GhRHObv5Ywpoe9KVMwvIcVvRokqP2/wEfF+cg36MMBq9mPHdrLJegfmZKNWRp9PPUpE3S1q7ZZPcyZTpkSa69OfEg4KCF+p9hszGsRsE5toPGRrarnZ5Ieii1/DOvQUiJhNRhtWS4viuWwoVk3LvI14k6q2DOzykyjzHrz12IEilhOfdkKf4cyNLPPkcP2WW8+beFtc6q1bt6scd9IocIKlb3Dtfk4WKIpcdKaDmwY5rzShFNTHty17mci2wIyjFxFm1brwSa5XVGZMEcJ0I8C1fOVqirNHm//ByWprDbq+Zrf3AvJB91qwE1G/2Zlcu8yv2+rthlqchtxTAM2y/Ee6c8Kv0IdqoXOyOxCS2KXMFHXGAjBP1bcOJGi8A0+AAAAAElFTkSuQmCC",
    refresh:
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAYAAABXAvmHAAAACXBIWXMAAAsTAAALEwEAmpwYAAAB60lEQVR4nO2ZTStEURyHHyV5yQxX3kY29srGwiew8AEo2VtIWd9YKqnZSD6ALSMlG2VhQ4yZiCxEPoSXlUYnf3U6Xdypc7rn1nnqNrez+J/fU3PPKwQCXtACDAFjKZ8SnjADHABvQKOJ5yzr4P3AiRboHbgDTqX9v6ecZfgR4FmCPwLzQCc5oQ2oSvhDoIucsSThL4F2cjjSvIjAJDlkQsLXHPYRATtA0UXxORHYclEc6APq0seFC4llKb7qKHzNmCusS6xI4dhh+E/j16qEC4Ee4Erq1mWCU+/rwK28XwO9PgqY4fukdkP66tckqjYkbAokhccQwLaETYF9bUiOtHZTQDEg6yzVvuuLwKhIREZ7ksCPRAUY9nEUSiNghSCQgjgI/EEQSEEcBP4gCKQgDgJ8T9cVmb7TCESyLFDLAy8EdqXInSGRJBBpmxEl4YVAATiXQg/aAsoU+G1J7MU3UEiQ0AVchLf+EZsSG/K+6Si8k1GoKBvrpA13zXJ4Z8OoLtFwGF6xJvXVEQ6uJGz/bXS2pY9ZHFCUYz9zG2iTGxEYJ4dMSfgnckiHHGApgUVyRjdwpB0ltpIT1O3OgnZd9ZT17WU55QWfugi8Bz60YfnY4ciWmrMmr1pfgT1gGk8oNXHRPZh12ECAb74AJ37z5IA6pfEAAAAASUVORK5CYII=",
    sun:
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAYAAABXAvmHAAAACXBIWXMAAAsTAAALEwEAmpwYAAACUUlEQVR4nO2YTWsUQRCGHwXNKTtrQNFo9OLFXKPi12/QkydJPPlBVIhGDIgaEOMp8W+oP0N03TiYi0E9KF5cPShqLrlGKXgHhrA7u9N0pmdwHigYZrqrq7prqqsbampKTQTsosK8Bz5RYdYllWW9diAwpXHgEHBPWWWrHYiAOeAgHrkL/AVioJmj3x/JoDQ1ho11B49EKcV5nDgryWt87LDafTGFyxpgBRipiO4tn6XIcXWdGSROjwAXgIfAIz2P92g7V6TxCQ0ZP5p6tw2YAlZlUDd5B0yqbcKodJnOYOwBXsrIDeAVcF8OTeq5pW/W5gWwm5KwD/giw14DExltjwJv1PYzsJfA7ATaMugpMDRAH2vzXH1awA4Cck2GtAc0PmEotRJXCcR24JviOitsssJpA/gqXYVzRjNoP68rLek4QQBua3DLMK48kI5bvow6DHSA313k56a6ZkmDW6p05aJ0LKbezfQY3+RDv/1iTDHZrfOPghy4kuGAnbGH8cSshxCa9x1CeTitwW3XdaUd8ie21PddqdBSYl6Oq28nVBo1bmgGlx02sqSinSZwKbEiQ545lBJx6FLCOKAwSFbiWJ+wSWbest1+SoI58TZVTreUYaYk86pUk3I6Dm18A7i8aVOxULiu+qjXgaajmE+HzYj6FXagSR8pL3X5bhnlFHATeKINz55P9sg206HOw7GnWWsUdaiv9LVK5DhL54DzZbjYeuy4xL+AtRztmyknFvDIuBQWdbm7kHGP9H9er7tSOxCayjvwUVJZhn2eYWtq8M8/fELVGXu3JKMAAAAASUVORK5CYII="
  };

  function iconImg(name, alt) {
    var img = document.createElement("img");
    var key = String(name || "").replace(/\.png$/i, "");
    img.src = ICONS[key] || "";
    img.alt = alt || "";
    img.width = 22;
    img.height = 22;
    img.decoding = "async";
    return img;
  }

  function resolveTheme(pref) {
    if (pref === "light" || pref === "dark") return pref;
    return window.matchMedia("(prefers-color-scheme: light)").matches
      ? "light"
      : "dark";
  }

  function getPref() {
    try {
      var v = localStorage.getItem(THEME_KEY);
      if (v === "light" || v === "dark" || v === "system") return v;
    } catch (e) {}
    return "system";
  }

  function setPref(pref) {
    try {
      localStorage.setItem(THEME_KEY, pref);
    } catch (e) {}
  }

  function notebookTitle() {
    return (
      document.documentElement.getAttribute("data-nb-title") ||
      (document.querySelector("header h1") &&
        document.querySelector("header h1").textContent) ||
      document.title ||
      "Тетрадь"
    );
  }

  function applyTheme(pref) {
    var resolved = resolveTheme(pref);
    document.documentElement.setAttribute("data-theme", resolved);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute("content", resolved === "light" ? "#f7f7f5" : "#0d1117");
    }
    document.querySelectorAll(".nb-theme-row button").forEach(function (btn) {
      btn.setAttribute(
        "aria-pressed",
        btn.getAttribute("data-theme-pref") === pref ? "true" : "false"
      );
    });
    var themeBtn = document.getElementById("nb-btn-theme");
    if (themeBtn) {
      themeBtn.innerHTML = "";
      themeBtn.appendChild(
        iconImg(resolved === "light" ? "moon" : "sun", "Тема")
      );
      themeBtn.title =
        resolved === "light" ? "Тёмная тема" : "Светлая тема";
    }
  }

  function cycleTheme() {
    var resolved = resolveTheme(getPref());
    var next = resolved === "light" ? "dark" : "light";
    setPref(next);
    applyTheme(next);
  }

  function refreshNotebook() {
    try {
      if (navigator.serviceWorker && navigator.serviceWorker.controller) {
        navigator.serviceWorker.controller.postMessage({ type: "NB_REFRESH" });
      }
    } catch (e) {}
    location.reload();
  }

  /* ——— Chrome + меню ——— */
  var menuApi = { open: function () {}, close: function () {} };

  function buildChrome() {
    if (document.querySelector(".nb-chrome")) return;

    var bar = document.createElement("div");
    bar.className = "nb-chrome";
    bar.setAttribute("role", "banner");

    var home = document.createElement("a");
    home.className = "nb-icon-btn";
    home.href = resolveHomeHref();
    home.title = "Все тетради";
    home.setAttribute("aria-label", "Все тетради");
    home.appendChild(iconImg("home", ""));

    var title = document.createElement("span");
    title.className = "nb-chrome-title";
    title.textContent = notebookTitle();

    var actions = document.createElement("div");
    actions.className = "nb-chrome-actions";

    var themeBtn = document.createElement("button");
    themeBtn.type = "button";
    themeBtn.className = "nb-icon-btn";
    themeBtn.id = "nb-btn-theme";
    themeBtn.setAttribute("aria-label", "Переключить тему");
    themeBtn.addEventListener("click", cycleTheme);

    var refreshBtn = document.createElement("button");
    refreshBtn.type = "button";
    refreshBtn.className = "nb-icon-btn";
    refreshBtn.id = "nb-btn-refresh";
    refreshBtn.title = "Обновить";
    refreshBtn.setAttribute("aria-label", "Обновить тетрадь");
    refreshBtn.appendChild(iconImg("refresh", ""));
    refreshBtn.addEventListener("click", refreshNotebook);

    var menuBtn = document.createElement("button");
    menuBtn.type = "button";
    menuBtn.className = "nb-icon-btn nb-menu-btn";
    menuBtn.id = "nb-btn-menu";
    menuBtn.title = "Оглавление";
    menuBtn.setAttribute("aria-label", "Оглавление и меню");
    menuBtn.appendChild(iconImg("menu", ""));
    menuBtn.addEventListener("click", function () {
      menuApi.open();
    });

    actions.appendChild(themeBtn);
    actions.appendChild(refreshBtn);
    actions.appendChild(menuBtn);

    bar.appendChild(home);
    bar.appendChild(title);
    bar.appendChild(actions);
    document.body.prepend(bar);
  }

  function buildMenu() {
    if (document.querySelector(".nb-menu-panel")) return;

    var backdrop = document.createElement("div");
    backdrop.className = "nb-menu-backdrop";

    var panel = document.createElement("div");
    panel.className = "nb-menu-panel";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "Меню");

    var head = document.createElement("div");
    head.className = "nb-menu-head";
    var headTitle = document.createElement("h2");
    headTitle.textContent = "Меню";
    headTitle.style.margin = "0";
    var close = document.createElement("button");
    close.type = "button";
    close.className = "nb-menu-close";
    close.setAttribute("aria-label", "Закрыть");
    close.appendChild(iconImg("close", ""));
    head.appendChild(headTitle);
    head.appendChild(close);

    var hTheme = document.createElement("h2");
    hTheme.textContent = "Тема";

    var themeRow = document.createElement("div");
    themeRow.className = "nb-theme-row";
    [
      ["light", "Светлая"],
      ["dark", "Тёмная"],
      ["system", "Как в системе"],
    ].forEach(function (pair) {
      var b = document.createElement("button");
      b.type = "button";
      b.setAttribute("data-theme-pref", pair[0]);
      b.textContent = pair[1];
      b.addEventListener("click", function () {
        setPref(pair[0]);
        applyTheme(pair[0]);
      });
      themeRow.appendChild(b);
    });

    var hToc = document.createElement("h2");
    hToc.textContent = "Оглавление";

    var tocList = document.createElement("ul");
    tocList.className = "nb-menu-toc";

    function tocItem(item) {
      var li = document.createElement("li");
      var a = document.createElement("a");
      a.href = item.href;
      a.textContent = item.text;
      a.addEventListener("click", function () {
        closeMenu();
      });
      li.appendChild(a);
      return li;
    }

    var groups = collectTocGroups();
    var groupEls = [];
    if (groups.length) {
      tocList.classList.add("nb-menu-toc-grouped");
      groups.forEach(function (g) {
        var li = document.createElement("li");
        li.className = "nb-toc-group";
        var det = document.createElement("details");
        var sum = document.createElement("summary");
        sum.textContent = g.title;
        var ul = document.createElement("ul");
        g.links.forEach(function (item) {
          ul.appendChild(tocItem(item));
        });
        det.appendChild(sum);
        det.appendChild(ul);
        li.appendChild(det);
        tocList.appendChild(li);
        groupEls.push({
          det: det,
          ids: g.links.map(function (l) {
            return l.href.slice(1);
          }),
        });
      });
    } else {
      collectTocLinks().forEach(function (item) {
        tocList.appendChild(tocItem(item));
      });
    }

    function openCurrentGroup() {
      if (!groupEls.length) return;
      var cur = currentSectionId();
      var hit = null;
      groupEls.forEach(function (g) {
        if (cur && g.ids.indexOf(cur) >= 0) hit = g;
      });
      if (!hit) hit = groupEls[0];
      groupEls.forEach(function (g) {
        g.det.open = g === hit;
      });
    }

    var extra = document.createElement("div");
    extra.className = "nb-menu-links";

    var home = document.createElement("a");
    home.href = resolveHomeHref();
    home.textContent = "Все тетради";
    extra.appendChild(home);

    var refresh = document.createElement("button");
    refresh.type = "button";
    refresh.textContent = "Обновить";
    refresh.addEventListener("click", refreshNotebook);
    extra.appendChild(refresh);

    panel.appendChild(head);
    panel.appendChild(hTheme);
    panel.appendChild(themeRow);
    panel.appendChild(hToc);
    panel.appendChild(tocList);
    panel.appendChild(extra);

    document.body.appendChild(backdrop);
    document.body.appendChild(panel);

    function openMenu() {
      openCurrentGroup();
      panel.classList.add("open");
      backdrop.classList.add("open");
    }
    function closeMenu() {
      panel.classList.remove("open");
      backdrop.classList.remove("open");
    }

    menuApi.open = openMenu;
    menuApi.close = closeMenu;

    close.addEventListener("click", closeMenu);
    backdrop.addEventListener("click", closeMenu);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") closeMenu();
    });
  }

  function resolveHomeHref() {
    var a = document.querySelector(".nb-brand");
    if (a && a.getAttribute("href")) return a.getAttribute("href");
    /* локальный staging: тетради-app/notebooks/*.html → список рядом */
    if (location.pathname.indexOf("/тетради-app/notebooks/") !== -1) {
      return "../notebooks.html";
    }
    /* GitHub Pages: /notebooks/algebra-theory.html → /notebooks/ (index) */
    if (location.hostname.indexOf("github.io") !== -1) {
      return "./index.html";
    }
    if (location.pathname.indexOf("/notebooks/") !== -1) {
      return "../notebooks.html";
    }
    return "../";
  }

  function collectTocGroups() {
    var out = [];
    document.querySelectorAll("nav.toc .toc-group").forEach(function (g) {
      var links = [];
      g.querySelectorAll("a[href^='#']").forEach(function (a) {
        links.push({
          href: a.getAttribute("href"),
          text: (a.textContent || "").trim(),
        });
      });
      if (links.length) {
        out.push({
          title: g.getAttribute("data-title") || links[0].text,
          links: links,
        });
      }
    });
    return out;
  }

  function currentSectionId() {
    var sections = findSections(),
      id = null;
    for (var i = 0; i < sections.length; i++) {
      if (sections[i].el.getBoundingClientRect().top <= 120) id = sections[i].id;
    }
    return id || (sections[0] && sections[0].id);
  }

  function collectTocLinks() {
    var out = [];
    var seen = {};
    document.querySelectorAll("nav.toc a[href^='#']").forEach(function (a) {
      var href = a.getAttribute("href");
      if (!href || seen[href]) return;
      seen[href] = true;
      out.push({ href: href, text: (a.textContent || "").trim() || href });
    });
    if (out.length) return out;

    findSections().forEach(function (s) {
      if (!s.id || seen["#" + s.id]) return;
      seen["#" + s.id] = true;
      out.push({ href: "#" + s.id, text: s.title });
    });
    return out;
  }

  /* ——— Разделы (только для TOC) ——— */
  function findSections() {
    var sections = [];
    var nodes = document.querySelectorAll(
      "main > section[id], main > .card[id], main section.card[id]"
    );
    if (nodes.length >= 2) {
      nodes.forEach(function (el) {
        var h = el.querySelector("h2, h1");
        sections.push({
          el: el,
          id: el.id,
          title: cleanTitle(h ? h.textContent : el.id),
        });
      });
      return sections;
    }

    var proseHs = document.querySelectorAll(".prose > h2[id], main .prose h2[id]");
    if (proseHs.length >= 2) {
      proseHs.forEach(function (h) {
        if ((h.id || "").toLowerCase() === "оглавление") return;
        sections.push({
          el: h,
          id: h.id,
          title: cleanTitle(h.textContent),
        });
      });
      return sections;
    }

    var anyH2 = document.querySelectorAll("main h2[id]");
    anyH2.forEach(function (h) {
      if ((h.id || "").toLowerCase() === "оглавление") return;
      sections.push({
        el: h,
        id: h.id,
        title: cleanTitle(h.textContent),
      });
    });
    return sections;
  }

  function cleanTitle(t) {
    return String(t || "")
      .replace(/\s+/g, " ")
      .replace(/⚡.*$/, "")
      .trim()
      .slice(0, 72);
  }

  /* ——— Таблицы ——— */
  function wrapTables() {
    document.querySelectorAll("table").forEach(function (table) {
      if (table.closest(".nb-table-scroll")) return;
      if (table.closest(".nb-lightbox")) return;
      var wrap = document.createElement("div");
      wrap.className = "nb-table-scroll";
      table.parentNode.insertBefore(wrap, table);
      wrap.appendChild(table);
    });
  }

  /* ——— Лайтбокс ——— */
  var lb = {
    el: null,
    stage: null,
    inner: null,
    scale: 1,
    tx: 0,
    ty: 0,
    source: null,
    clone: null,
  };

  function ensureLightbox() {
    if (lb.el) return;
    var root = document.createElement("div");
    root.className = "nb-lightbox";
    root.innerHTML =
      '<div class="nb-lightbox-bar"><button type="button" class="nb-lightbox-close" aria-label="Закрыть">×</button></div>' +
      '<div class="nb-lightbox-stage"><div class="nb-lightbox-inner"></div></div>';
    document.body.appendChild(root);
    lb.el = root;
    lb.stage = root.querySelector(".nb-lightbox-stage");
    lb.inner = root.querySelector(".nb-lightbox-inner");
    root.querySelector(".nb-lightbox-close").addEventListener("click", closeLightbox);
    root.addEventListener("click", function (e) {
      if (e.target === root || e.target === lb.stage) closeLightbox();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && root.classList.contains("open")) closeLightbox();
    });
    bindPinch(lb.stage);
  }

  function openLightbox(source) {
    ensureLightbox();
    lb.source = source;
    lb.inner.innerHTML = "";
    lb.scale = 1;
    lb.tx = 0;
    lb.ty = 0;
    applyTransform();

    var isWidget =
      source.classList.contains("sort-anim") || source.classList.contains("lab");

    if (isWidget) {
      var placeholder = document.createComment("nb-lb-ph");
      source.parentNode.insertBefore(placeholder, source);
      lb.placeholder = placeholder;
      lb.inner.appendChild(source);
      source.classList.add("nb-lb-live");
    } else {
      var node = source.cloneNode(true);
      lb.inner.appendChild(node);
      lb.clone = node;
    }

    lb.el.classList.add("open");
    document.body.style.overflow = "hidden";
  }

  function closeLightbox() {
    if (!lb.el) return;
    if (lb.source && lb.source.classList.contains("nb-lb-live") && lb.placeholder) {
      lb.placeholder.parentNode.insertBefore(lb.source, lb.placeholder);
      lb.placeholder.remove();
      lb.source.classList.remove("nb-lb-live");
      lb.placeholder = null;
    }
    lb.inner.innerHTML = "";
    lb.el.classList.remove("open");
    document.body.style.overflow = "";
    lb.source = null;
    lb.clone = null;
  }

  function applyTransform() {
    if (!lb.inner) return;
    lb.inner.style.transform =
      "translate(" + lb.tx + "px," + lb.ty + "px) scale(" + lb.scale + ")";
  }

  function bindPinch(stage) {
    var pointers = new Map();
    var startDist = 0;
    var startScale = 1;
    var startTx = 0;
    var startTy = 0;
    var lastTap = 0;
    var dragOrigin = null;

    stage.addEventListener(
      "pointerdown",
      function (e) {
        if (e.target.closest("button, select, input, a, .sa-controls, .lab")) {
          return;
        }
        stage.setPointerCapture(e.pointerId);
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pointers.size === 1) {
          var now = Date.now();
          if (now - lastTap < 280) {
            lb.scale = lb.scale > 1.2 ? 1 : 2.2;
            lb.tx = 0;
            lb.ty = 0;
            applyTransform();
            lastTap = 0;
          } else {
            lastTap = now;
            dragOrigin = {
              x: e.clientX,
              y: e.clientY,
              tx: lb.tx,
              ty: lb.ty,
            };
          }
        } else if (pointers.size === 2) {
          var pts = Array.from(pointers.values());
          startDist = dist(pts[0], pts[1]);
          startScale = lb.scale;
          startTx = lb.tx;
          startTy = lb.ty;
          dragOrigin = null;
        }
      },
      { passive: true }
    );

    stage.addEventListener(
      "pointermove",
      function (e) {
        if (!pointers.has(e.pointerId)) return;
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pointers.size === 2) {
          var pts = Array.from(pointers.values());
          var d = dist(pts[0], pts[1]);
          if (startDist > 0) {
            lb.scale = Math.min(5, Math.max(0.5, startScale * (d / startDist)));
            applyTransform();
          }
        } else if (pointers.size === 1 && dragOrigin && lb.scale > 1.01) {
          lb.tx = dragOrigin.tx + (e.clientX - dragOrigin.x);
          lb.ty = dragOrigin.ty + (e.clientY - dragOrigin.y);
          applyTransform();
        }
      },
      { passive: true }
    );

    function endPtr(e) {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) startDist = 0;
      if (pointers.size === 0) dragOrigin = null;
    }
    stage.addEventListener("pointerup", endPtr);
    stage.addEventListener("pointercancel", endPtr);

    var swipeY0 = null;
    stage.addEventListener(
      "touchstart",
      function (e) {
        if (e.touches.length === 1 && lb.scale <= 1.05) {
          swipeY0 = e.touches[0].clientY;
        } else swipeY0 = null;
      },
      { passive: true }
    );
    stage.addEventListener(
      "touchend",
      function (e) {
        if (swipeY0 == null) return;
        var y = (e.changedTouches[0] && e.changedTouches[0].clientY) || 0;
        if (y - swipeY0 > 90) closeLightbox();
        swipeY0 = null;
      },
      { passive: true }
    );
  }

  function dist(a, b) {
    var dx = a.x - b.x;
    var dy = a.y - b.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function wireZoomables() {
    var sels = [
      ".fig",
      "figure",
      "main img",
      "main svg",
      "main canvas",
      ".sort-anim",
      ".lab",
    ];
    document.querySelectorAll(sels.join(",")).forEach(function (el) {
      if (el.closest(".nb-lightbox, .nb-menu-panel, nav, header, .nb-chrome")) return;
      if (el.tagName === "SVG" && el.closest(".fig, .lab, .sort-anim, figure")) {
        return;
      }
      if (el.tagName === "IMG" && el.closest(".fig, figure")) return;
      el.classList.add("nb-zoomable");
      el.addEventListener("click", function (e) {
        if (e.target.closest("a, button, select, input, .sa-controls")) return;
        e.preventDefault();
        openLightbox(el);
      });
    });

    document.querySelectorAll(".fig svg, .fig img").forEach(function (el) {
      var wide = el.getAttribute("viewBox") || "";
      var parts = wide.split(/[\s,]+/).map(Number);
      if (parts.length === 4 && parts[2] > 700) {
        el.closest(".fig")?.classList.add("nb-wide-scheme");
      }
    });
  }

  /* ——— Маркер ключевых слов ——— */
  /* Несколько слов → один цвет. Список можно расширять. */
  var KW_GROUPS = [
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
      words: [
        "Определение",
        "Критерий",
        "Аксиома",
        "Definition",
        "Axiom",
      ],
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
      words: [
        "Доказательство",
        "Своими словами",
        "Идея",
        "Proof",
      ],
    },
  ];

  var KW_SKIP =
    "SCRIPT,STYLE,NOSCRIPT,TEXTAREA,CODE,PRE,KBD,SAMP,.katex,.katex-display,.nb-chrome,.nb-menu-panel,.nb-lightbox,mark.nb-kw,.sa-controls,.lab button";

  function kwEscape(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function buildKwMatcher() {
    var items = [];
    KW_GROUPS.forEach(function (g) {
      g.words.forEach(function (w) {
        items.push({ word: w, cls: g.cls });
      });
    });
    items.sort(function (a, b) {
      return b.word.length - a.word.length;
    });
    var clsByLower = {};
    items.forEach(function (it) {
      var k = it.word.toLowerCase();
      if (!clsByLower[k]) clsByLower[k] = it.cls;
    });
    var alt = items
      .map(function (it) {
        return kwEscape(it.word);
      })
      .join("|");
    /* границы «слова» для кириллицы/латиницы */
    var re = new RegExp(
      "(?<![\\p{L}\\p{N}_])(" + alt + ")(?![\\p{L}\\p{N}_])",
      "giu"
    );
    return { re: re, clsByLower: clsByLower };
  }

  function shouldSkipKwNode(node) {
    if (!node || node.nodeType !== 1) return false;
    if (node.matches && node.matches(KW_SKIP)) return true;
    if (node.closest && node.closest(KW_SKIP)) return true;
    return false;
  }

  function highlightKeywords(root) {
    if (!root) return;
    var m = buildKwMatcher();
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (node) {
        if (!node.nodeValue || !node.nodeValue.trim()) {
          return NodeFilter.FILTER_REJECT;
        }
        var p = node.parentElement;
        if (shouldSkipKwNode(p)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    var nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);

    nodes.forEach(function (textNode) {
      var text = textNode.nodeValue;
      m.re.lastIndex = 0;
      if (!m.re.test(text)) return;
      m.re.lastIndex = 0;
      var frag = document.createDocumentFragment();
      var last = 0;
      var match;
      while ((match = m.re.exec(text))) {
        if (match.index > last) {
          frag.appendChild(document.createTextNode(text.slice(last, match.index)));
        }
        var mark = document.createElement("mark");
        var cls = m.clsByLower[match[1].toLowerCase()] || "nb-kw-thm";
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

  ready(function () {
    var pref = getPref();
    buildChrome();
    buildMenu();
    applyTheme(pref);
    window
      .matchMedia("(prefers-color-scheme: dark)")
      .addEventListener("change", function () {
        if (getPref() === "system") applyTheme("system");
      });

    wrapTables();
    wireZoomables();
    highlightKeywords(document.querySelector("main") || document.body);
  });
})();
