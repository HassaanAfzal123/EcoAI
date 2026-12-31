"use strict";

const {
  REPORT_ISSUE_URL,
  SETTINGS_KEYS,
  normalizeSettings,
  inspectGoogleSearchUrl
} = globalThis.EcoAI;

const brandIcon = document.getElementById("brand-icon");
const statusBadge = document.getElementById("status-badge");
const statusMessage = document.getElementById("status-message");
const restoreTabBtn = document.getElementById("restore-tab-btn");
const toggleLowImpact = document.getElementById("toggle-low-impact");
const toggleHidePrompts = document.getElementById("toggle-hide-prompts");
const quietCount = document.getElementById("quiet-count");
const openOptionsBtn = document.getElementById("open-options-btn");
const footerSettingsBtn = document.getElementById("footer-settings-btn");
const footerReportLink = document.getElementById("footer-report-link");

let activeSearchTab = null;

function renderState(settings) {
  toggleLowImpact.checked = settings.lowImpactMode;
  toggleHidePrompts.checked = settings.hideAiPrompts;

  if (settings.showSearchCount) {
    quietCount.hidden = false;
    quietCount.textContent =
      settings.cleanSearchCount === 1
        ? "1 search kept AI-free on this device"
        : `${settings.cleanSearchCount.toLocaleString()} searches kept AI-free on this device`;
  } else {
    quietCount.hidden = true;
  }

  const tabInfo = activeSearchTab
    ? inspectGoogleSearchUrl(activeSearchTab.url, settings)
    : null;
  const isManualBypass =
    settings.lowImpactMode && Boolean(tabInfo && tabInfo.bypassed && !tabInfo.isSpecializedTab);
  const isSmartBypass =
    settings.lowImpactMode && Boolean(tabInfo && tabInfo.smartBypassed && !tabInfo.isSpecializedTab);

  if (!settings.lowImpactMode) {
    document.body.dataset.state = "paused";
    brandIcon.src = "icons/leaf-paused.svg";
    statusBadge.textContent = "Full Search";
    statusMessage.textContent =
      "Full Search Enabled — AI Overviews, Maps, and widgets are temporarily on.";
    restoreTabBtn.hidden = true;
    return;
  }

  if (isSmartBypass) {
    document.body.dataset.state = "bypassed";
    brandIcon.src = "icons/leaf-paused.svg";
    statusBadge.textContent = "Widget";
    statusMessage.textContent =
      "Smart Exception — Full Search kept active so this Google widget works cleanly.";
    restoreTabBtn.textContent = "Use Low-Impact for this tab";
    restoreTabBtn.hidden = false;
    return;
  }

  if (isManualBypass) {
    document.body.dataset.state = "bypassed";
    brandIcon.src = "icons/leaf-paused.svg";
    statusBadge.textContent = "Bypassed";
    statusMessage.textContent =
      "Full Search is active for this tab — AI and Maps are available for this query.";
    restoreTabBtn.textContent = "Return this tab to Low-Impact";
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
  const stored = await chrome.storage.local.get(SETTINGS_KEYS);
  return normalizeSettings(stored);
}

async function refreshActiveTab() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    activeSearchTab = tab || null;
  } catch {
    activeSearchTab = null;
  }
}

async function syncActiveSearchTab(mode, settings) {
  if (!activeSearchTab || typeof activeSearchTab.id !== "number") return;
  const info = inspectGoogleSearchUrl(activeSearchTab.url, settings);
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

function openSettings() {
  chrome.runtime.openOptionsPage();
}

async function init() {
  footerReportLink.href = REPORT_ISSUE_URL;

  const [settings] = await Promise.all([readSettings(), refreshActiveTab()]);
  renderState(settings);

  toggleLowImpact.addEventListener("change", async () => {
    const enabled = toggleLowImpact.checked;
    try {
      await chrome.runtime.sendMessage({ type: "SET_LOW_IMPACT_MODE", enabled });
    } catch {
      await chrome.storage.local.set({ lowImpactMode: enabled });
    }
    const latest = await readSettings();
    await syncActiveSearchTab(enabled ? "eco" : "full", latest);
    renderState(latest);
  });

  toggleHidePrompts.addEventListener("change", async () => {
    const enabled = toggleHidePrompts.checked;
    await chrome.storage.local.set({ hideAiPrompts: enabled });
    renderState(await readSettings());
  });

  restoreTabBtn.addEventListener("click", async () => {
    const latest = await readSettings();
    await syncActiveSearchTab("eco", latest);
    renderState(latest);
  });

  openOptionsBtn.addEventListener("click", openSettings);
  footerSettingsBtn.addEventListener("click", openSettings);
}

init();
