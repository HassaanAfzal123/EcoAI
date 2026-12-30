"use strict";

const DEFAULT_SETTINGS = {
  lowImpactMode: true,
  hideAiPrompts: true
};

const STORAGE_KEYS = Object.keys(DEFAULT_SETTINGS);

const RULE_IDS = {
  REDIRECT_TO_WEB: 1,
  ALLOW_EXISTING_UDM: 2,
  ALLOW_LEGACY_TBM: 3,
  ALLOW_ECO_BYPASS: 4,
  ALLOW_LUCKY: 5
};

const ALL_RULE_IDS = Object.values(RULE_IDS);

const SEARCH_BASE_REGEX = "^https?://(www\\.)?google\\.[a-z.]+/search\\?";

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

function buildDnrRules(requestDomains) {
  const commonCondition = {
    requestDomains,
    resourceTypes: ["main_frame"],
    requestMethods: ["get"],
    isUrlFilterCaseSensitive: false
  };

  return [
    {
      id: RULE_IDS.ALLOW_EXISTING_UDM,
      priority: 10,
      action: { type: "allow" },
      condition: {
        ...commonCondition,
        regexFilter: `${SEARCH_BASE_REGEX}([^#]*&)?udm=`
      }
    },
    {
      id: RULE_IDS.ALLOW_LEGACY_TBM,
      priority: 10,
      action: { type: "allow" },
      condition: {
        ...commonCondition,
        regexFilter: `${SEARCH_BASE_REGEX}([^#]*&)?tbm=`
      }
    },
    {
      id: RULE_IDS.ALLOW_ECO_BYPASS,
      priority: 10,
      action: { type: "allow" },
      condition: {
        ...commonCondition,
        regexFilter: `${SEARCH_BASE_REGEX}([^#]*&)?eco_bypass=1(&|#|$)`
      }
    },
    {
      id: RULE_IDS.ALLOW_LUCKY,
      priority: 10,
      action: { type: "allow" },
      condition: {
        ...commonCondition,
        regexFilter: `${SEARCH_BASE_REGEX}([^#]*&)?btni=`
      }
    },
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
}

async function readSettings() {
  const stored = await chrome.storage.local.get(STORAGE_KEYS);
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

function syncExtensionState(settingsOverride) {
  syncQueue = syncQueue
    .catch(() => {})
    .then(async () => {
      const settings = settingsOverride || (await readSettings());
      const requestDomains = getGoogleDomains();
      const addRules = settings.lowImpactMode ? buildDnrRules(requestDomains) : [];

      await chrome.declarativeNetRequest.updateDynamicRules({
        removeRuleIds: ALL_RULE_IDS,
        addRules
      });

      await updateToolbarState(settings.lowImpactMode);
    })
    .catch((err) => {
      console.error("[EcoAI] Failed to sync extension state:", err);
    });

  return syncQueue;
}

chrome.runtime.onInstalled.addListener(async () => {
  const existing = await chrome.storage.local.get(STORAGE_KEYS);
  const initialPatch = {};

  for (const key of STORAGE_KEYS) {
    if (typeof existing[key] !== "boolean") {
      initialPatch[key] = DEFAULT_SETTINGS[key];
    }
  }

  if (Object.keys(initialPatch).length > 0) {
    await chrome.storage.local.set(initialPatch);
  }

  await syncExtensionState();
});

chrome.runtime.onStartup.addListener(() => {
  syncExtensionState();
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local") return;
  if ("lowImpactMode" in changes) {
    syncExtensionState();
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || message.type !== "SET_LOW_IMPACT_MODE") return false;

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
});

// Keep dynamic rules aligned whenever the service worker wakes up.
syncExtensionState();
