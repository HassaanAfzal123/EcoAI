(() => {
  "use strict";

  const DEFAULT_SETTINGS = {
    lowImpactMode: true,
    hideAiPrompts: true
  };

  const PILL_WRAP_ID = "ecoai-search-pill-wrap";
  const PILL_ID = "ecoai-search-pill";
  const HIDDEN_AI_ATTR = "data-eco-ai-hidden";
  const HIDDEN_PROMPT_ATTR = "data-eco-prompt-hidden";
  const SVG_NS = "http://www.w3.org/2000/svg";

  const AI_OVERVIEW_LABELS = new Set(["ai overview", "ai overviews"]);
  const AI_MODE_LABELS = new Set(["ai mode", "ask ai mode", "try ai mode"]);
  const AI_DISCLAIMER_PATTERNS = [
    /generative ai is experimental/i,
    /ai responses may include mistakes/i,
    /learn more about ai overviews/i
  ];

  let settings = { ...DEFAULT_SETTINGS };
  let observer = null;
  let scheduledScan = null;
  let lastUrl = window.location.href;

  function parseSearchContext() {
    const url = new URL(window.location.href);
    const isSearchPage = url.pathname === "/search";
    const query = (url.searchParams.get("q") || "").trim();
    const udm = url.searchParams.get("udm");
    const tbm = url.searchParams.get("tbm");
    const bypassed = url.searchParams.get("eco_bypass") === "1";

    // Only treat standard/Web searches (not Images, Videos, Shopping, News, explicit AI Mode, etc.)
    const isSpecializedTab =
      (udm !== null && udm !== "14") || (tbm !== null && tbm !== "");

    return {
      url,
      isSearchPage,
      hasQuery: query.length > 0,
      udm,
      tbm,
      bypassed,
      isSpecializedTab
    };
  }

  function applyRootFlags(ctx) {
    const root = document.documentElement;
    if (!root) return;

    const ecoActive = settings.lowImpactMode && !ctx.bypassed && !ctx.isSpecializedTab;
    const hidePrompts = settings.hideAiPrompts;

    if (ecoActive) {
      root.setAttribute("data-eco-ai-active", "true");
    } else {
      root.removeAttribute("data-eco-ai-active");
    }

    if (hidePrompts) {
      root.setAttribute("data-eco-hide-prompts", "true");
    } else {
      root.removeAttribute("data-eco-hide-prompts");
    }
  }

  function clearHiddenMarkers(attr) {
    const els = document.querySelectorAll(`[${attr}]`);
    for (const el of els) {
      el.removeAttribute(attr);
    }
  }

  function detectDarkTheme() {
    const candidates = [document.body, document.documentElement];
    for (const el of candidates) {
      if (!el) continue;
      const bg = window.getComputedStyle(el).backgroundColor;
      const match = bg && bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
      if (!match) continue;
      const alpha = match[4] === undefined ? 1 : parseFloat(match[4]);
      if (alpha < 0.2) continue;
      const r = Number(match[1]);
      const g = Number(match[2]);
      const b = Number(match[3]);
      const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      return luminance < 0.5 ? "dark" : "light";
    }
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  function createSvgIcon(kind) {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", "14");
    svg.setAttribute("height", "14");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");

    if (kind === "leaf") {
      const blade = document.createElementNS(SVG_NS, "path");
      blade.setAttribute("d", "M6 18C6 10 11 5 19 5c0 8-5 13-13 13Z");
      const vein = document.createElementNS(SVG_NS, "path");
      vein.setAttribute("d", "M5 19l8-8");
      svg.appendChild(blade);
      svg.appendChild(vein);
    } else {
      // Calm compass icon for temporary Full Search state
      const circle = document.createElementNS(SVG_NS, "circle");
      circle.setAttribute("cx", "12");
      circle.setAttribute("cy", "12");
      circle.setAttribute("r", "9");
      const needle = document.createElementNS(SVG_NS, "polygon");
      needle.setAttribute("points", "15.5,8.5 13.5,13.5 8.5,15.5 10.5,10.5");
      svg.appendChild(circle);
      svg.appendChild(needle);
    }

    return svg;
  }

  function navigateWithSearchMode(mode) {
    const target = new URL(window.location.href);
    if (mode === "bypass") {
      if (target.searchParams.get("udm") === "14") {
        target.searchParams.delete("udm");
      }
      target.searchParams.set("eco_bypass", "1");
    } else {
      target.searchParams.delete("eco_bypass");
      target.searchParams.set("udm", "14");
    }
    window.location.assign(target.toString());
  }

  function removePill() {
    const existing = document.getElementById(PILL_WRAP_ID);
    if (existing) {
      existing.remove();
    }
  }

  function detectLeftSidebarRightEdge() {
    let maxRight = 0;
    const candidates = document.querySelectorAll("aside, nav, header, div");
    const limit = Math.min(candidates.length, 400);

    for (let i = 0; i < limit; i++) {
      const el = candidates[i];
      if (el.id === PILL_WRAP_ID || el.closest(`#${PILL_WRAP_ID}`)) continue;
      const style = window.getComputedStyle(el);
      if (style.position !== "fixed" && style.position !== "sticky") continue;
      const rect = el.getBoundingClientRect();
      if (rect.left > 4 || rect.width < 36 || rect.width > 140 || rect.height < 200) continue;
      if (rect.right > maxRight) {
        maxRight = rect.right;
      }
    }

    return maxRight;
  }

  function measureContentLeftEdge() {
    const anchors = [
      document.querySelector('[role="navigation"] [aria-current="page"]'),
      document.querySelector('[role="navigation"] [aria-selected="true"]'),
      document.querySelector('[role="tablist"] [aria-selected="true"]'),
      document.getElementById("center_col"),
      document.getElementById("rso"),
      document.querySelector('#top_nav [role="navigation"] a, #hdtb [role="navigation"] a')
    ];

    let anchorLeft = null;
    for (const el of anchors) {
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.left >= 0) {
        anchorLeft = rect.left;
        break;
      }
    }

    const sidebarRight = detectLeftSidebarRightEdge();
    const minSafeLeft = sidebarRight > 0 ? sidebarRight + 16 : 16;

    if (anchorLeft === null) {
      return minSafeLeft;
    }

    return Math.max(anchorLeft, minSafeLeft);
  }

  function syncPillAlignment(wrap) {
    if (!wrap || wrap.dataset.placement === "center_col") return;
    const wrapRect = wrap.getBoundingClientRect();
    const targetLeft = measureContentLeftEdge();
    const localOffset = Math.max(16, Math.round(targetLeft - wrapRect.left));
    wrap.style.setProperty("--ecoai-offset-left", `${localOffset}px`);
  }

  function findPillMountTarget() {
    // 1. Place cleanly between the tab bar and #rcnt when #rcnt's parent flows vertically.
    //    Keeps the pill above full-width AI Overview blocks and avoids clipping inside #appbar.
    const rcnt = document.getElementById("rcnt");
    if (rcnt && rcnt.parentElement) {
      const parentStyle = window.getComputedStyle(rcnt.parentElement);
      const isVerticalFlow =
        parentStyle.display === "block" ||
        parentStyle.display === "flow-root" ||
        (parentStyle.display === "flex" && parentStyle.flexDirection.startsWith("column"));

      if (isVerticalFlow) {
        return { parent: rcnt, placement: "before_rcnt", position: "before" };
      }
    }

    // 2. Fallback inside #center_col (natively flush with search results & clear of the left rail).
    const centerCol = document.getElementById("center_col");
    if (centerCol) {
      return { parent: centerCol, placement: "center_col", position: "prepend" };
    }

    // 3. Fallback directly after #top_nav.
    const topNav = document.getElementById("top_nav");
    if (topNav && topNav.parentElement) {
      return { parent: topNav, placement: "top_nav", position: "after" };
    }

    // 4. Last resort inside #appbar (still dynamically offset past the left rail).
    const appbar = document.getElementById("appbar");
    if (appbar && appbar.offsetParent !== null) {
      return { parent: appbar, placement: "appbar", position: "prepend" };
    }

    return null;
  }

  function renderPill(ctx) {
    const shouldShow =
      settings.lowImpactMode &&
      ctx.isSearchPage &&
      ctx.hasQuery &&
      !ctx.isSpecializedTab;

    if (!shouldShow) {
      removePill();
      return;
    }

    if (!document.body) return;

    const state = ctx.bypassed ? "bypassed" : "active";
    const theme = detectDarkTheme();
    const existingWrap = document.getElementById(PILL_WRAP_ID);

    if (existingWrap && existingWrap.dataset.state === state) {
      existingWrap.dataset.theme = theme;
      syncPillAlignment(existingWrap);
      return;
    }

    if (existingWrap) {
      existingWrap.remove();
    }

    const target = findPillMountTarget();
    if (!target) return;

    const wrap = document.createElement("div");
    wrap.id = PILL_WRAP_ID;
    wrap.dataset.state = state;
    wrap.dataset.placement = target.placement;
    wrap.dataset.theme = theme;

    const pill = document.createElement("div");
    pill.id = PILL_ID;
    pill.dataset.state = state;
    pill.setAttribute("role", "status");
    pill.setAttribute("aria-live", "polite");

    const meta = document.createElement("span");
    meta.className = "ecoai-pill-meta";

    const icon = document.createElement("span");
    icon.className = "ecoai-pill-icon";
    icon.appendChild(createSvgIcon(state === "bypassed" ? "compass" : "leaf"));

    const label = document.createElement("span");
    label.className = "ecoai-pill-label";
    label.textContent = state === "bypassed" ? "Full Search" : "Low-Impact";

    meta.appendChild(icon);
    meta.appendChild(label);

    if (state === "bypassed") {
      const sub = document.createElement("span");
      sub.className = "ecoai-pill-sub";
      sub.textContent = "temporary";
      meta.appendChild(sub);
    }

    const action = document.createElement("button");
    action.type = "button";
    action.className = "ecoai-pill-action";
    action.title =
      state === "bypassed"
        ? "Return to classic Web search without AI Overviews"
        : "Temporarily enable AI Overviews, Maps, Weather, and Calculator for this query";
    action.textContent =
      state === "bypassed"
        ? "Return to Low-Impact"
        : "Need AI or Maps? Full Search";
    action.addEventListener("click", () => {
      navigateWithSearchMode(state === "bypassed" ? "eco" : "bypass");
    });

    pill.appendChild(meta);
    pill.appendChild(action);
    wrap.appendChild(pill);

    if (target.position === "before") {
      target.parent.insertAdjacentElement("beforebegin", wrap);
    } else if (target.position === "after") {
      target.parent.insertAdjacentElement("afterend", wrap);
    } else {
      target.parent.prepend(wrap);
    }

    syncPillAlignment(wrap);
  }

  function isSafeToHideContainer(el) {
    if (!el || el === document.body || el === document.documentElement) return false;
    const blockedIds = new Set(["rcnt", "center_col", "rso", "search", "main", "cnt", "botstuff", "taw"]);
    if (blockedIds.has(el.id)) return false;

    // Never hide a container holding multiple organic search result headings.
    if (el.querySelector("#rso")) return false;
    const organicLinks = el.querySelectorAll("a > h3");
    if (organicLinks.length > 1) return false;

    return true;
  }

  function normalizeText(text) {
    return (text || "").replace(/\s+/g, " ").trim().toLowerCase();
  }

  function hideAiModePrompts(ctx) {
    // 1. Links targeting udm=50 (AI Mode tab / CTA)
    const aiLinks = document.querySelectorAll('a[href*="udm=50"]');
    for (const link of aiLinks) {
      if (link.closest(`#${PILL_WRAP_ID}`)) continue;
      // Avoid hiding unrelated organic results whose snippet mentions udm=50.
      try {
        const href = new URL(link.getAttribute("href"), window.location.origin);
        if (href.searchParams.get("udm") !== "50") continue;
      } catch {
        continue;
      }
      const tabWrapper = link.closest('[role="listitem"]');
      const target = tabWrapper && tabWrapper.querySelectorAll("a").length === 1 ? tabWrapper : link;
      if (isSafeToHideContainer(target)) {
        target.setAttribute(HIDDEN_PROMPT_ATTR, "true");
      }
    }

    // 2. Buttons, tabs, and chips explicitly labeled "AI Mode"
    const candidates = document.querySelectorAll(
      'button, [role="button"], [role="tab"]'
    );
    for (const el of candidates) {
      if (el.closest(`#${PILL_WRAP_ID}`)) continue;
      if (el.hasAttribute(HIDDEN_PROMPT_ATTR)) continue;

      const text = normalizeText(el.textContent);
      const aria = normalizeText(el.getAttribute("aria-label"));
      const isAiModeControl =
        AI_MODE_LABELS.has(text) ||
        AI_MODE_LABELS.has(aria) ||
        aria.startsWith("ai mode ") ||
        aria.includes("ask ai mode");

      if (!isAiModeControl) continue;

      const inUiChrome =
        !ctx.isSearchPage ||
        Boolean(el.closest('[role="navigation"], [role="tablist"], form, header, #hdtb, #top_nav, #searchform'));

      if (!inUiChrome) continue;

      const tabWrapper = el.closest('[role="listitem"]');
      const target =
        tabWrapper && tabWrapper.querySelectorAll("a, button").length === 1
          ? tabWrapper
          : el;

      if (isSafeToHideContainer(target)) {
        target.setAttribute(HIDDEN_PROMPT_ATTR, "true");
      }
    }
  }

  function findAiOverviewModule(heading) {
    // Ignore headings that belong to ordinary organic web results (clickable <a><h3>).
    if (heading.closest("a")) return null;

    let curr = heading.parentElement;
    let candidate = null;
    for (let depth = 0; depth < 6 && curr; depth++) {
      if (!isSafeToHideContainer(curr)) break;
      if (
        curr.hasAttribute("data-hveid") ||
        curr.hasAttribute("data-ved") ||
        curr.hasAttribute("data-initq") ||
        curr.hasAttribute("jsname")
      ) {
        candidate = curr;
        // Stop once we reach a block that has a clear top-level module marker inside #rcnt/#taw/#center_col.
        if (
          curr.parentElement &&
          (curr.parentElement.id === "rcnt" ||
            curr.parentElement.id === "center_col" ||
            curr.parentElement.id === "taw" ||
            curr.parentElement.id === "topstuff")
        ) {
          return curr;
        }
      }
      curr = curr.parentElement;
    }

    return candidate;
  }

  function hideAiOverviewBlocks() {
    const scope = document.getElementById("rcnt") || document.getElementById("main") || document.body;
    if (!scope) return;

    // 1. Headings explicitly announcing "AI Overview"
    const headings = scope.querySelectorAll('h1, h2, h3, [role="heading"]');
    for (const heading of headings) {
      if (heading.closest(`#${PILL_WRAP_ID}`)) continue;
      if (heading.closest(`[${HIDDEN_AI_ATTR}]`)) continue;

      const text = normalizeText(heading.textContent);
      if (!AI_OVERVIEW_LABELS.has(text)) continue;

      const mod = findAiOverviewModule(heading);
      if (mod && isSafeToHideContainer(mod)) {
        mod.setAttribute(HIDDEN_AI_ATTR, "true");
      }
    }

    // 2. "People also ask" / inline generative cards containing AI Overview disclaimer text
    const panels = scope.querySelectorAll('[data-initq], [aria-expanded], [role="region"]');
    for (const panel of panels) {
      if (panel.closest(`#${PILL_WRAP_ID}`)) continue;
      if (panel.closest(`[${HIDDEN_AI_ATTR}]`)) continue;

      const text = (panel.textContent || "").slice(0, 1200);
      if (!AI_DISCLAIMER_PATTERNS.some((re) => re.test(text))) continue;

      // Avoid hiding an entire People Also Ask list containing multiple questions.
      const candidate = panel.closest("[data-hveid]") || panel;
      const target =
        candidate.querySelectorAll("[aria-expanded]").length <= 2 ? candidate : panel;

      if (target.querySelectorAll("[aria-expanded]").length <= 2 && isSafeToHideContainer(target)) {
        target.setAttribute(HIDDEN_AI_ATTR, "true");
      }
    }
  }

  function runCleanup() {
    const ctx = parseSearchContext();
    applyRootFlags(ctx);

    if (!document.body) return;

    if (settings.hideAiPrompts) {
      hideAiModePrompts(ctx);
    } else {
      clearHiddenMarkers(HIDDEN_PROMPT_ATTR);
    }

    if (settings.lowImpactMode && !ctx.bypassed && !ctx.isSpecializedTab && ctx.isSearchPage) {
      hideAiOverviewBlocks();
    } else {
      clearHiddenMarkers(HIDDEN_AI_ATTR);
    }

    renderPill(ctx);
  }

  function scheduleScan() {
    if (scheduledScan !== null) return;
    scheduledScan = window.requestAnimationFrame(() => {
      scheduledScan = null;
      if (window.location.href !== lastUrl) {
        lastUrl = window.location.href;
      }
      runCleanup();
    });
  }

  function startObserver() {
    if (observer) return;
    const target = document.documentElement;
    if (!target) return;

    observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === "childList" && m.addedNodes.length > 0) {
          scheduleScan();
          return;
        }
      }
    });

    observer.observe(target, { childList: true, subtree: true });
  }

  // Synchronously set initial bypass-aware flag to minimize flash before storage resolves.
  const initialCtx = parseSearchContext();
  if (initialCtx.bypassed || initialCtx.isSpecializedTab) {
    document.documentElement.removeAttribute("data-eco-ai-active");
  }

  chrome.storage.local.get(["lowImpactMode", "hideAiPrompts"], (stored) => {
    settings = {
      lowImpactMode:
        typeof stored.lowImpactMode === "boolean"
          ? stored.lowImpactMode
          : DEFAULT_SETTINGS.lowImpactMode,
      hideAiPrompts:
        typeof stored.hideAiPrompts === "boolean"
          ? stored.hideAiPrompts
          : DEFAULT_SETTINGS.hideAiPrompts
    };

    runCleanup();
    startObserver();
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "local") return;

    let changed = false;
    if ("lowImpactMode" in changes && typeof changes.lowImpactMode.newValue === "boolean") {
      settings.lowImpactMode = changes.lowImpactMode.newValue;
      changed = true;
    }
    if ("hideAiPrompts" in changes && typeof changes.hideAiPrompts.newValue === "boolean") {
      settings.hideAiPrompts = changes.hideAiPrompts.newValue;
      changed = true;
    }

    if (changed) {
      runCleanup();
    }
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      runCleanup();
    }, { once: true });
  }

  window.addEventListener("load", () => {
    const wrap = document.getElementById(PILL_WRAP_ID);
    if (wrap) syncPillAlignment(wrap);
  }, { once: true });

  window.addEventListener("resize", () => {
    scheduleScan();
  }, { passive: true });
})();
