"use strict";

importScripts("shared.js");

const {
  DEFAULT_SETTINGS,
  SETTINGS_KEYS,
  SEARCH_BASE_REGEX,
  normalizeSettings,
  buildAutoBypassRegexes,
  inspectGoogleSearchUrl
} = globalThis.EcoAI;

const RULE_IDS = {
  REDIRECT_TO_WEB: 1,
  ALLOW_EXISTING_UDM: 2,
  ALLOW_LEGACY_TBM: 3,
  ALLOW_ECO_BYPASS: 4,
  ALLOW_LUCKY: 5
};

// Dynamic smart-bypass rules occupy IDs 100..179 (3 built-in + up to 60 keywords).
const AUTO_BYPASS_RULE_START = 100;
const AUTO_BYPASS_RULE_MAX = 80;

const ACTIVE_ICONS = {
  16: "icons/icon-active-16.png",
  32: "icons/icon-active-32.png",
  48: "icons/icon-active-48.png",
  128: "icons/icon-active-128.png"
};

const PAUSED_ICONS = {
  16: "icons/icon-paused-16.png",
  32: "icons/icon-paused-32.png",
  48: "icons/icon-paused-48.png",
  128: "icons/icon-paused-128.png"
};

// Serialize DNR/icon updates so rapid toggles cannot collide on duplicate rule IDs.
let syncQueue = Promise.resolve();
let countQueue = Promise.resolve();

function getGoogleDomains() {
  const hostPermissions = chrome.runtime.getManifest().host_permissions || [];
  const domains = new Set();

  for (const pattern of hostPermissions) {
    const match = pattern.match(/^\*:\/\/(?:www\.)?([^/]+)\/\*$/);
    if (match && match[1]) {
      domains.add(match[1]);
    }
  }

  return Array.from(domains);
}

function buildDnrRules(requestDomains, settings) {
  const commonCondition = {
    requestDomains,
    resourceTypes: ["main_frame"],
    requestMethods: ["get"],
    isUrlFilterCaseSensitive: false
  };

  // Priority 20: Explicit user choice or existing Google tab ALWAYS wins.
  const rules = [
    {
      id: RULE_IDS.ALLOW_EXISTING_UDM,
      priority: 20,
      action: { type: "allow" },
      condition: {
        ...commonCondition,
        regexFilter: `${SEARCH_BASE_REGEX}([^#]*&)?udm=`
      }
    },
    {
      id: RULE_IDS.ALLOW_LEGACY_TBM,
      priority: 20,
      action: { type: "allow" },
      condition: {
        ...commonCondition,
        regexFilter: `${SEARCH_BASE_REGEX}([^#]*&)?tbm=`
      }
    },
    {
      id: RULE_IDS.ALLOW_ECO_BYPASS,
      priority: 20,
      action: { type: "allow" },
      condition: {
        ...commonCondition,
        regexFilter: `${SEARCH_BASE_REGEX}([^#]*&)?eco_bypass=1(&|#|$)`
      }
    },
    {
      id: RULE_IDS.ALLOW_LUCKY,
      priority: 20,
      action: { type: "allow" },
      condition: {
        ...commonCondition,
        regexFilter: `${SEARCH_BASE_REGEX}([^#]*&)?btni=`
      }
    },
    // Priority 1: Default Low-Impact redirect appending udm=14 before hitting Google's servers.
    {
      id: RULE_IDS.REDIRECT_TO_WEB,
      priority: 1,
      action: {
        type: "redirect",
        redirect: {
          transform: {
            queryTransform: {
              addOrReplaceParams: [{ key: "udm", value: "14" }]
            }
          }
        }
      },
      condition: {
        ...commonCondition,
        regexFilter: `${SEARCH_BASE_REGEX}([^#]*&)?q=[^&#]+`
      }
    }
  ];

  // Priority 10: Optional smart auto-bypass for utility queries (Weather, Calculator, etc.).
  if (settings.smartAutoBypass) {
    const bypassRegexes = buildAutoBypassRegexes(settings.autoBypassKeywords).slice(
      0,
      AUTO_BYPASS_RULE_MAX
    );

    bypassRegexes.forEach((regexFilter, index) => {
      rules.push({
        id: AUTO_BYPASS_RULE_START + index,
        priority: 10,
        action: { type: "allow" },
        condition: {
          ...commonCondition,
          regexFilter
        }
      });
    });
  }

  return rules;
}

async function readSettings() {
  const stored = await chrome.storage.local.get(SETTINGS_KEYS);
  return normalizeSettings(stored);
}

async function updateToolbarState(lowImpactMode) {
  await Promise.all([
    chrome.action.setIcon({ path: lowImpactMode ? ACTIVE_ICONS : PAUSED_ICONS }),
    chrome.action.setTitle({
      title: lowImpactMode
        ? "EcoAI — Low-Impact Mode Active"
        : "EcoAI — Full Search Enabled"
    })
  ]);
}

async function filterSupportedRules(rules) {
  const isRegexSupported = chrome.declarativeNetRequest.isRegexSupported;
  if (typeof isRegexSupported !== "function") return rules;

  const checks = await Promise.all(
    rules.map(async (rule) => {
      if (rule.id < AUTO_BYPASS_RULE_START || !rule.condition.regexFilter) {
        return rule;
      }
      const res = await isRegexSupported({
        regex: rule.condition.regexFilter,
        isCaseSensitive: Boolean(rule.condition.isUrlFilterCaseSensitive)
      });
      if (!res.isSupported) {
        console.warn(`[EcoAI] Skipping unsupported auto-bypass rule ${rule.id}:`, res.reason);
        return null;
      }
      return rule;
    })
  );

  return checks.filter(Boolean);
}

function syncExtensionState(settingsOverride) {
  syncQueue = syncQueue
    .catch(() => {})
    .then(async () => {
      const settings = settingsOverride
        ? normalizeSettings(settingsOverride)
        : await readSettings();
      const requestDomains = getGoogleDomains();
      const existingRules = await chrome.declarativeNetRequest.getDynamicRules();
      const removeRuleIds = existingRules.map((rule) => rule.id);
      const candidateRules = settings.lowImpactMode
        ? buildDnrRules(requestDomains, settings)
        : [];
      const addRules = await filterSupportedRules(candidateRules);

      await chrome.declarativeNetRequest.updateDynamicRules({
        removeRuleIds,
        addRules
      });

      await updateToolbarState(settings.lowImpactMode);
    })
    .catch((err) => {
      console.error("[EcoAI] Failed to sync extension state:", err);
    });

  return syncQueue;
}

async function syncActiveSearchTabMode(mode, settings) {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || typeof tab.id !== "number" || !tab.url) return;

    const info = inspectGoogleSearchUrl(tab.url, settings);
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

    if (target.toString() !== info.url.toString()) {
      await chrome.tabs.update(tab.id, { url: target.toString() });
    }
  } catch {
    // Active tab may not be a permitted Google Search host.
  }
}

function incrementCleanSearchCount() {
  countQueue = countQueue
    .catch(() => {})
    .then(async () => {
      const stored = await chrome.storage.local.get(["cleanSearchCount"]);
      const current =
        typeof stored.cleanSearchCount === "number" &&
        Number.isFinite(stored.cleanSearchCount) &&
        stored.cleanSearchCount >= 0
          ? Math.floor(stored.cleanSearchCount)
          : 0;
      await chrome.storage.local.set({ cleanSearchCount: current + 1 });
    })
    .catch((err) => {
      console.error("[EcoAI] Failed to update local search count:", err);
    });

  return countQueue;
}

chrome.runtime.onInstalled.addListener(async (details) => {
  const existing = await chrome.storage.local.get(SETTINGS_KEYS);
  const initialPatch = {};

  for (const key of SETTINGS_KEYS) {
    if (existing[key] === undefined) {
      initialPatch[key] = DEFAULT_SETTINGS[key];
    }
  }

  if (Object.keys(initialPatch).length > 0) {
    await chrome.storage.local.set(initialPatch);
  }

  await syncExtensionState();

  // Open the calm one-screen welcome guide strictly on fresh install (never on updates).
  if (details && details.reason === "install") {
    try {
      await chrome.tabs.create({ url: chrome.runtime.getURL("welcome.html") });
    } catch {
      // Ignore if tabs cannot be created in constrained environments.
    }
  }
});

chrome.runtime.onStartup.addListener(() => {
  syncExtensionState();
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local") return;
  if (
    "lowImpactMode" in changes ||
    "smartAutoBypass" in changes ||
    "autoBypassKeywords" in changes
  ) {
    syncExtensionState();
  }
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== "toggle-low-impact") return;

  const current = await readSettings();
  const nextEnabled = !current.lowImpactMode;
  const nextSettings = { ...current, lowImpactMode: nextEnabled };

  await chrome.storage.local.set({ lowImpactMode: nextEnabled });
  await syncExtensionState(nextSettings);
  await syncActiveSearchTabMode(nextEnabled ? "eco" : "full", nextSettings);
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message.type !== "string") return false;

  if (message.type === "SET_LOW_IMPACT_MODE") {
    const enabled = Boolean(message.enabled);
    (async () => {
      await chrome.storage.local.set({ lowImpactMode: enabled });
      const settings = await readSettings();
      await syncExtensionState({ ...settings, lowImpactMode: enabled });
      sendResponse({ ok: true, lowImpactMode: enabled });
    })().catch((err) => {
      console.error("[EcoAI] Failed to update mode:", err);
      sendResponse({ ok: false });
    });
    return true;
  }

  if (message.type === "SYNC_RULES") {
    (async () => {
      const settings = await readSettings();
      await syncExtensionState(settings);
      sendResponse({ ok: true });
    })().catch((err) => {
      console.error("[EcoAI] Failed to sync rules:", err);
      sendResponse({ ok: false });
    });
    return true;
  }

  if (message.type === "RECORD_CLEAN_SEARCH") {
    incrementCleanSearchCount().then(() => sendResponse({ ok: true }));
    return true;
  }

  return false;
});

// Keep dynamic rules aligned whenever the service worker wakes up.
syncExtensionState();
