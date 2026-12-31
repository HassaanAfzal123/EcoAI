"use strict";

const {
  REPO_URL,
  REPORT_ISSUE_URL,
  PRIVACY_URL,
  DEFAULT_AUTO_BYPASS_KEYWORDS,
  SETTINGS_KEYS,
  normalizeKeywords,
  normalizeSettings
} = globalThis.EcoAI;

const optLowImpact = document.getElementById("opt-low-impact");
const optHidePrompts = document.getElementById("opt-hide-prompts");
const optShowPill = document.getElementById("opt-show-pill");
const optSmartBypass = document.getElementById("opt-smart-bypass");
const optShowCount = document.getElementById("opt-show-count");

const keywordsPanel = document.getElementById("keywords-panel");
const keywordList = document.getElementById("keyword-list");
const addKeywordForm = document.getElementById("add-keyword-form");
const addKeywordInput = document.getElementById("add-keyword-input");
const resetKeywordsBtn = document.getElementById("reset-keywords-btn");

const shortcutBadge = document.getElementById("shortcut-badge");
const customizeShortcutBtn = document.getElementById("customize-shortcut-btn");
const localCountText = document.getElementById("local-count-text");
const resetCountBtn = document.getElementById("reset-count-btn");
const saveToast = document.getElementById("save-toast");

let state = null;
let toastTimer = null;

function showSaved() {
  saveToast.classList.add("is-visible");
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    saveToast.classList.remove("is-visible");
  }, 1400);
}

async function savePatch(patch, syncRules = false) {
  await chrome.storage.local.set(patch);
  if (syncRules) {
    try {
      await chrome.runtime.sendMessage({ type: "SYNC_RULES" });
    } catch {
      // Background worker listens to storage.onChanged as fallback.
    }
  }
  state = normalizeSettings({ ...state, ...patch });
  render();
  showSaved();
}

function formatCountText(count) {
  return count === 1
    ? "1 search kept AI-free on this device."
    : `${count.toLocaleString()} searches kept AI-free on this device.`;
}

function renderKeywords() {
  keywordList.textContent = "";

  for (const kw of state.autoBypassKeywords) {
    const chip = document.createElement("span");
    chip.className = "keyword-chip";

    const label = document.createElement("span");
    label.textContent = kw;

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "chip-remove";
    removeBtn.setAttribute("aria-label", `Remove ${kw}`);
    removeBtn.textContent = "×";
    removeBtn.addEventListener("click", () => {
      const next = state.autoBypassKeywords.filter((item) => item !== kw);
      savePatch({ autoBypassKeywords: next }, true);
    });

    chip.appendChild(label);
    chip.appendChild(removeBtn);
    keywordList.appendChild(chip);
  }
}

function render() {
  optLowImpact.checked = state.lowImpactMode;
  optHidePrompts.checked = state.hideAiPrompts;
  optShowPill.checked = state.showSearchPill;
  optSmartBypass.checked = state.smartAutoBypass;
  optShowCount.checked = state.showSearchCount;

  keywordsPanel.classList.toggle("is-disabled", !state.smartAutoBypass);
  localCountText.textContent = formatCountText(state.cleanSearchCount);
  resetCountBtn.disabled = state.cleanSearchCount === 0;
  renderKeywords();
}

async function loadShortcutLabel() {
  try {
    const commands = await chrome.commands.getAll();
    const toggle = commands.find((cmd) => cmd.name === "toggle-low-impact");
    shortcutBadge.textContent = toggle && toggle.shortcut ? toggle.shortcut : "Not set";
  } catch {
    shortcutBadge.textContent = "Alt+Shift+E";
  }
}

async function init() {
  document.getElementById("link-repo").href = REPO_URL;
  document.getElementById("link-privacy").href = PRIVACY_URL;
  document.getElementById("link-report").href = REPORT_ISSUE_URL;

  const stored = await chrome.storage.local.get(SETTINGS_KEYS);
  state = normalizeSettings(stored);
  render();
  loadShortcutLabel();

  optLowImpact.addEventListener("change", () => {
    savePatch({ lowImpactMode: optLowImpact.checked }, true);
  });

  optHidePrompts.addEventListener("change", () => {
    savePatch({ hideAiPrompts: optHidePrompts.checked });
  });

  optShowPill.addEventListener("change", () => {
    savePatch({ showSearchPill: optShowPill.checked });
  });

  optSmartBypass.addEventListener("change", () => {
    savePatch({ smartAutoBypass: optSmartBypass.checked }, true);
  });

  optShowCount.addEventListener("change", () => {
    savePatch({ showSearchCount: optShowCount.checked });
  });

  addKeywordForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const value = addKeywordInput.value.replace(/\s+/g, " ").trim().toLowerCase();
    if (!value) return;

    const next = normalizeKeywords([...state.autoBypassKeywords, value]);
    addKeywordInput.value = "";
    savePatch({ autoBypassKeywords: next }, true);
  });

  resetKeywordsBtn.addEventListener("click", () => {
    savePatch({ autoBypassKeywords: DEFAULT_AUTO_BYPASS_KEYWORDS.slice() }, true);
  });

  resetCountBtn.addEventListener("click", () => {
    savePatch({ cleanSearchCount: 0 });
  });

  customizeShortcutBtn.addEventListener("click", () => {
    chrome.tabs.create({ url: "chrome://extensions/shortcuts" });
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "local") return;
    if ("cleanSearchCount" in changes && typeof changes.cleanSearchCount.newValue === "number") {
      state.cleanSearchCount = changes.cleanSearchCount.newValue;
      localCountText.textContent = formatCountText(state.cleanSearchCount);
      resetCountBtn.disabled = state.cleanSearchCount === 0;
    }
  });
}

init();
