"use strict";

const DEFAULT_SETTINGS = {
  lowImpactMode: true,
  hideAiPrompts: true
};

const brandIcon = document.getElementById("brand-icon");
const statusBadge = document.getElementById("status-badge");
const statusMessage = document.getElementById("status-message");
const restoreTabBtn = document.getElementById("restore-tab-btn");
const toggleLowImpact = document.getElementById("toggle-low-impact");
const toggleHidePrompts = document.getElementById("toggle-hide-prompts");

let activeSearchTab = null;

function inspectGoogleSearchUrl(rawUrl) {
  if (!rawUrl) return null;

  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }

  if (!/^(www\.)?google\.[a-z.]+$/i.test(url.hostname)) return null;
  if (url.pathname !== "/search") return null;

  const query = (url.searchParams.get("q") || "").trim();
  if (!query) return null;

  const udm = url.searchParams.get("udm");
  const tbm = url.searchParams.get("tbm");
  const bypassed = url.searchParams.get("eco_bypass") === "1";
  const isSpecializedTab =
    (udm !== null && udm !== "14") || (tbm !== null && tbm !== "");

  return { url, udm, tbm, bypassed, isSpecializedTab };
}

function renderState(settings) {
  toggleLowImpact.checked = settings.lowImpactMode;
  toggleHidePrompts.checked = settings.hideAiPrompts;

  const tabInfo = activeSearchTab ? inspectGoogleSearchUrl(activeSearchTab.url) : null;
  const isTabBypassed =
    settings.lowImpactMode && Boolean(tabInfo && tabInfo.bypassed && !tabInfo.isSpecializedTab);

  if (!settings.lowImpactMode) {
    document.body.dataset.state = "paused";
    brandIcon.src = "icons/leaf-paused.svg";
    statusBadge.textContent = "Full Search";
    statusMessage.textContent =
      "Full Search Enabled — AI Overviews, Maps, and widgets are temporarily on.";
    restoreTabBtn.hidden = true;
    return;
  }

  if (isTabBypassed) {
    document.body.dataset.state = "bypassed";
    brandIcon.src = "icons/leaf-paused.svg";
    statusBadge.textContent = "Bypassed";
    statusMessage.textContent =
      "Full Search is active for this tab — AI and Maps are available for this query.";
    restoreTabBtn.hidden = false;
    return;
  }

  document.body.dataset.state = "active";
  brandIcon.src = "icons/leaf-active.svg";
  statusBadge.textContent = "Active";
  statusMessage.textContent =
    "Eco Mode Active — Searching cleanly without unnecessary AI compute.";
  restoreTabBtn.hidden = true;
}

async function readSettings() {
  const stored = await chrome.storage.local.get(["lowImpactMode", "hideAiPrompts"]);
  return {
    lowImpactMode:
      typeof stored.lowImpactMode === "boolean"
        ? stored.lowImpactMode
        : DEFAULT_SETTINGS.lowImpactMode,
    hideAiPrompts:
      typeof stored.hideAiPrompts === "boolean"
        ? stored.hideAiPrompts
        : DEFAULT_SETTINGS.hideAiPrompts
  };
}

async function refreshActiveTab() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    activeSearchTab = tab || null;
  } catch {
    activeSearchTab = null;
  }
}

async function syncActiveSearchTab(mode) {
  if (!activeSearchTab || typeof activeSearchTab.id !== "number") return;
  const info = inspectGoogleSearchUrl(activeSearchTab.url);
  if (!info || info.isSpecializedTab) return;

  const target = new URL(info.url.toString());

  if (mode === "eco") {
    target.searchParams.delete("eco_bypass");
    target.searchParams.set("udm", "14");
  } else {
    if (target.searchParams.get("udm") === "14") {
      target.searchParams.delete("udm");
    }
    target.searchParams.delete("eco_bypass");
  }

  if (target.toString() === info.url.toString()) return;

  await chrome.tabs.update(activeSearchTab.id, { url: target.toString() });
  activeSearchTab = { ...activeSearchTab, url: target.toString() };
}

async function init() {
  const [settings] = await Promise.all([readSettings(), refreshActiveTab()]);
  renderState(settings);

  toggleLowImpact.addEventListener("change", async () => {
    const enabled = toggleLowImpact.checked;
    try {
      await chrome.runtime.sendMessage({ type: "SET_LOW_IMPACT_MODE", enabled });
    } catch {
      await chrome.storage.local.set({ lowImpactMode: enabled });
    }
    await syncActiveSearchTab(enabled ? "eco" : "full");
    renderState(await readSettings());
  });

  toggleHidePrompts.addEventListener("change", async () => {
    const enabled = toggleHidePrompts.checked;
    await chrome.storage.local.set({ hideAiPrompts: enabled });
    renderState(await readSettings());
  });

  restoreTabBtn.addEventListener("click", async () => {
    await syncActiveSearchTab("eco");
    renderState(await readSettings());
  });
}

init();
