(() => {
  "use strict";

  const REPO_URL = "https://github.com/HassaanAfzal123/EcoAI";
  const REPORT_ISSUE_URL =
    "https://github.com/HassaanAfzal123/EcoAI/issues/new?title=Missed%20AI%20prompt%20on%20Google%20Search&body=**Google%20domain%20(e.g.%20google.com):**%0A%0A**What%20appeared%20(AI%20Overview%2C%20AI%20Mode%20tab%2C%20search%20bar%20prompt):**%0A%0A**EcoAI%20mode%20(Low-Impact%20%2F%20Bypassed):**%0A";
  const PRIVACY_URL = `${REPO_URL}/blob/main/PRIVACY.md`;

  const DEFAULT_AUTO_BYPASS_KEYWORDS = [
    "weather",
    "forecast",
    "calculator",
    "timer",
    "stopwatch",
    "translate",
    "convert",
    "converter",
    "currency",
    "flight",
    "flights",
    "sunrise",
    "sunset",
    "directions",
    "near me",
    "coin flip",
    "roll a die",
    "metronome",
    "color picker",
    "speed test",
    "stock price",
    "share price"
  ];

  const DEFAULT_SETTINGS = {
    lowImpactMode: true,
    hideAiPrompts: true,
    showSearchPill: true,
    smartAutoBypass: true,
    autoBypassKeywords: DEFAULT_AUTO_BYPASS_KEYWORDS.slice(),
    showSearchCount: false,
    cleanSearchCount: 0
  };

  const SETTINGS_KEYS = Object.keys(DEFAULT_SETTINGS);

  const SEARCH_BASE_REGEX = "^https?://(www\\.)?google\\.[a-z.]+/search\\?";
  const Q_PARAM_PREFIX = `${SEARCH_BASE_REGEX}([^#]*&)?q=`;

  // Structural utility patterns that reliably trigger interactive Google widgets.
  const BUILTIN_UTILITY_DNR_SUFFIXES = [
    // Unit & currency conversions (e.g. "50 usd to pkr", "10km in miles", "72 f to c")
    "[0-9]+(\\.[0-9]+)?(\\+|%20)?[a-z]{1,6}(\\+|%20)(to|in)(\\+|%20)[a-z]{1,8}(\\+|%20|&|#|$)",
    // Local time lookups (e.g. "time in tokyo")
    "time(\\+|%20)in(\\+|%20)[^&#]+",
    // Direct calculator expressions (literal '+' is encoded as %2B)
    "[0-9]+(\\.[0-9]+)?(\\+|%20)?(%2B|-|\\*|%2A|/|%2F)(\\+|%20)?[0-9]+(\\.[0-9]+)?(&|#|$)"
  ];

  function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function encodeKeywordForUrlRegex(keyword) {
    return keyword
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .map((part) => {
        // Match plain ASCII words cleanly, and URL-encoded forms for punctuation/symbols.
        const encoded = encodeURIComponent(part);
        const plain = escapeRegex(part);
        const enc = escapeRegex(encoded);
        return plain === enc ? plain : `(?:${plain}|${enc})`;
      })
      .join("(?:\\+|%20)");
  }

  function normalizeKeywords(rawList) {
    if (!Array.isArray(rawList)) {
      return DEFAULT_AUTO_BYPASS_KEYWORDS.slice();
    }

    const seen = new Set();
    const cleaned = [];

    for (const item of rawList) {
      if (typeof item !== "string") continue;
      const normalized = item.replace(/\s+/g, " ").trim().toLowerCase();
      if (!normalized || normalized.length > 40) continue;
      if (seen.has(normalized)) continue;
      seen.add(normalized);
      cleaned.push(normalized);
      if (cleaned.length >= 60) break;
    }

    return cleaned;
  }

  function normalizeSettings(stored) {
    const src = stored && typeof stored === "object" ? stored : {};
    return {
      lowImpactMode:
        typeof src.lowImpactMode === "boolean"
          ? src.lowImpactMode
          : DEFAULT_SETTINGS.lowImpactMode,
      hideAiPrompts:
        typeof src.hideAiPrompts === "boolean"
          ? src.hideAiPrompts
          : DEFAULT_SETTINGS.hideAiPrompts,
      showSearchPill:
        typeof src.showSearchPill === "boolean"
          ? src.showSearchPill
          : DEFAULT_SETTINGS.showSearchPill,
      smartAutoBypass:
        typeof src.smartAutoBypass === "boolean"
          ? src.smartAutoBypass
          : DEFAULT_SETTINGS.smartAutoBypass,
      autoBypassKeywords: Array.isArray(src.autoBypassKeywords)
        ? normalizeKeywords(src.autoBypassKeywords)
        : DEFAULT_AUTO_BYPASS_KEYWORDS.slice(),
      showSearchCount:
        typeof src.showSearchCount === "boolean"
          ? src.showSearchCount
          : DEFAULT_SETTINGS.showSearchCount,
      cleanSearchCount:
        typeof src.cleanSearchCount === "number" &&
        Number.isFinite(src.cleanSearchCount) &&
        src.cleanSearchCount >= 0
          ? Math.floor(src.cleanSearchCount)
          : 0
    };
  }

  function shouldAutoBypassQuery(rawQuery, keywords) {
    const q = (rawQuery || "").replace(/\s+/g, " ").trim().toLowerCase();
    if (!q) return false;

    // Built-in structural widget checks matching DNR rules.
    if (/^[0-9]+(?:\.[0-9]+)?\s*[a-z]{1,6}\s+(?:to|in)\s+[a-z]{1,8}(?:\s|$)/i.test(q)) return true;
    if (/^time\s+in\s+.+/i.test(q)) return true;
    if (/^[0-9]+(?:\.[0-9]+)?\s*[+\-*/]\s*[0-9]+(?:\.[0-9]+)?$/i.test(q)) return true;

    const list = normalizeKeywords(keywords);
    for (const kw of list) {
      const pattern = new RegExp(`(?:^|\\s)${escapeRegex(kw)}(?:$|\\s|[?.!,;:])`, "i");
      if (pattern.test(q)) return true;
    }

    return false;
  }

  function buildAutoBypassRegexes(keywords) {
    const regexes = BUILTIN_UTILITY_DNR_SUFFIXES.map((suffix) => `${Q_PARAM_PREFIX}${suffix}`);
    const list = normalizeKeywords(keywords);

    if (list.length === 0) return regexes;

    // Chunk keyword patterns so each RE2 regex stays compact and well below Chrome's 2KB limit.
    const maxChunkLength = 420;
    let chunk = [];
    let chunkLen = 0;

    const flush = () => {
      if (chunk.length === 0) return;
      regexes.push(
        `${Q_PARAM_PREFIX}([^&#]*(\\+|%20))?(${chunk.join("|")})(\\+|%20|&|#|$)`
      );
      chunk = [];
      chunkLen = 0;
    };

    for (const kw of list) {
      const encoded = encodeKeywordForUrlRegex(kw);
      if (chunk.length > 0 && chunkLen + encoded.length + 1 > maxChunkLength) {
        flush();
      }
      chunk.push(encoded);
      chunkLen += encoded.length + 1;
    }

    flush();
    return regexes;
  }

  function inspectGoogleSearchUrl(rawUrl, settings) {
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

    const smartBypassEnabled = settings ? Boolean(settings.smartAutoBypass) : true;
    const keywords = settings ? settings.autoBypassKeywords : DEFAULT_AUTO_BYPASS_KEYWORDS;
    const smartBypassed =
      smartBypassEnabled &&
      !bypassed &&
      !isSpecializedTab &&
      udm !== "14" &&
      shouldAutoBypassQuery(query, keywords);

    return {
      url,
      query,
      udm,
      tbm,
      bypassed,
      smartBypassed,
      isSpecializedTab
    };
  }

  globalThis.EcoAI = {
    REPO_URL,
    REPORT_ISSUE_URL,
    PRIVACY_URL,
    DEFAULT_AUTO_BYPASS_KEYWORDS,
    DEFAULT_SETTINGS,
    SETTINGS_KEYS,
    SEARCH_BASE_REGEX,
    escapeRegex,
    normalizeKeywords,
    normalizeSettings,
    shouldAutoBypassQuery,
    buildAutoBypassRegexes,
    inspectGoogleSearchUrl
  };
})();
