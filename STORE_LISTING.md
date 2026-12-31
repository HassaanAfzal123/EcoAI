# Chrome Web Store Listing Kit — EcoAI

Ready-to-paste copy and review notes for publishing **EcoAI** on the Chrome Web Store.

---

## Listing Copy

**Name** *(max 45 chars)*
`EcoAI — Low-Impact Google Search`

**Short Description / Summary** *(max 132 chars)*
`Skip unnecessary Google AI Overviews before they fire with classic Web search (udm=14), smart widget exceptions, and zero tracking.`

**Category**
`Productivity` → `Search Tools` (or `Workflow & Planning`)

**Full Description**
```text
You don't need a power-hungry AI data center just to find a website's login page.

EcoAI is a calm, lightweight Chrome extension that routes standard Google searches straight to classic Web results (udm=14) BEFORE Google's servers generate an AI Overview—saving server energy, device battery, and your time.

WHY ECOAI FEELS DIFFERENT
• True compute prevention: Uses Chrome's native declarativeNetRequest API so AI Overviews never fire in the background (not just hidden with CSS after loading).
• Smart widget exceptions (zero nuisance): Weather, calculator, timers, unit & currency conversions (like "50 usd to pkr"), and "time in..." queries automatically stay in Full Search so helpful widgets keep working.
• One-click escape hatch: Need AI or Maps for a single search? Click the subtle pill on the results page, or press Alt+Shift+E to toggle Low-Impact Search on the fly.
• Customizable & quiet: Hide the on-page pill anytime, edit your own smart exception keywords, or enable an optional local count of AI-free searches (no fake carbon math or guilt dashboards).
• Calm fallback cleanup: Tucks away "AI Mode" tabs and search bar nudges so your search page stays quiet and fast.

PRIVACY BY DESIGN
• Zero analytics, zero tracking, zero external requests, zero ads.
• Strictly scoped to Google Search domains (google.<tld> and www.google.<tld>). Cannot access Gmail, Docs, Drive, Maps, Flights, Finance, Accounts, or any other website.
• 100% open source on GitHub: https://github.com/HassaanAfzal123/EcoAI
```

---

## Permission Justifications (for Chrome Web Store Developer Dashboard)

- **Single Purpose Description:**
  `Redirects standard Google Search queries to classic Web results (udm=14) to skip unnecessary AI Overviews, with smart utility-query exceptions and optional hiding of Google AI Mode prompts.`
- **`declarativeNetRequest`:**
  `Used locally to append udm=14 to main-frame GET Google Search requests before they hit Google's servers, while respecting higher-priority allow rules for specialized tabs (Images, Videos, Shopping, News, Books, explicit AI Mode), user bypasses, and utility-query exceptions.`
- **`storage`:**
  `Used to persist the user's local preferences (Low-Impact Mode, Hide AI Mode prompts, Show quick-switch pill, Smart Auto-Bypass settings, custom exception keywords, and optional local search count) inside chrome.storage.local.`
- **Host Permissions (`google.<tld>` / `www.google.<tld>`):**
  `Strictly scoped to regional Google Search domains so the extension can rewrite /search navigations, apply lightweight document_start CSS, hide AI Mode prompts, and display the optional quick-switch pill. Excludes mail, docs, drive, maps, flights, travel, finance, and accounts.`
- **Remote Code:** `No, I am not using remote code.`

---

## Privacy Policy URL
`https://github.com/HassaanAfzal123/EcoAI/blob/main/PRIVACY.md`
*(Once GitHub Pages is enabled, you can also host a clean HTML page.)*

---

## Required Visual Assets Checklist

- [ ] **Store Icon:** `128×128` PNG — already ready at `icons/icon-active-128.png`
- [ ] **Screenshot 1 (`1280×800`):** Split **Before vs. After** comparing a cluttered AI Overview search vs. calm, fast EcoAI classic Web results (`"how to run faster"` or `"netflix login"`)
- [ ] **Screenshot 2 (`1280×800`):** Close-up of the **Smart Exception** and **One-Click Escape Hatch** pill below the Google Search tabs (showing both sage active & amber utility-widget states)
- [ ] **Screenshot 3 (`1280×800`):** The **Minimalist Popup** showing active sage green vs. paused warm amber
- [ ] **Screenshot 4 (`1280×800`):** **Settings page** highlighting Smart Utility Exceptions, custom keywords, keyboard shortcut (`Alt+Shift+E`), and zero-tracking privacy note
- [ ] **Small Promo Tile (`440×280`):** Warm off-white (`#F8F9F6`) background, leaf logo, headline: *"Calm, low-impact Google Search."*
- [ ] **Marquee Promo Tile (`1400×560`, optional):** Same brand palette with short before/after illustration
