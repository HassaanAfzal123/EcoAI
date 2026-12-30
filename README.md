# EcoAI — Low-Impact Google Search

A calm, lightweight Manifest V3 Chrome extension that stops unnecessary Google AI Overviews before they run on Google's servers—saving server compute, cooling water, and device battery while giving you faster, cleaner web results.

> *"You don't need a power-hungry AI data center just to find a website's login page."*

## How It Works

1. **Request-level compute prevention (`declarativeNetRequest`)**
   Standard Google Search navigations (`/search?q=...`) automatically gain `udm=14` (Google's classic Web results view) **before** the request hits Google's servers, so AI Overviews never generate in the background.
2. **Loop-free, tab-safe allow rules**
   Higher-priority `allow` rules leave specialized tabs untouched—including Images, Videos, Shopping, News, Books, Local, explicit AI Mode (`udm=50`), legacy `tbm=` tabs, and "I'm Feeling Lucky" (`btnI=`).
3. **One-click escape hatch**
   - Click the subtle pill on any Google Search results page (**"Need AI or Maps? Switch to Full Search"**) to set `eco_bypass=1` for that query only—no global toggle needed.
   - Or toggle **Low-Impact Search** in the popup to switch globally between Eco Mode (sage green) and Full Search (warm amber).
4. **Resilient DOM & CSS fallback cleanup**
   A lightweight `document_start` stylesheet and throttled `MutationObserver` tuck away AI Mode tabs, search bar prompts, and any lingering AI Overview / AI disclaimer cards using structural attributes, ARIA labels, and safe text heuristics—without fragile class-only targeting or `innerHTML`.

## Privacy & Permissions

- **Zero analytics, zero tracking, zero external requests, zero dependencies.**
- `declarativeNetRequest` — rewrites `/search` navigations locally to append `udm=14`.
- `storage` — stores two boolean preferences in `chrome.storage.local` (`lowImpactMode`, `hideAiPrompts`).
- `host_permissions` — scoped strictly to `google.<tld>` and `www.google.<tld>` (excludes `mail.google.com`, `docs.google.com`, `drive.google.com`, Maps, Flights, Travel, Finance, and Accounts).

## File Structure

```text
EcoAI/
├── manifest.json       # Manifest V3 configuration (minimal permissions)
├── background.js       # Service worker managing dynamic DNR rules & toolbar icon
├── content.js          # MutationObserver fallback cleanup & escape-hatch pill
├── styles.css          # Attribute-scoped document_start CSS + dark-mode pill styles
├── popup.html          # Minimalist popup markup
├── popup.css           # Brand palette & calm organic popup styling
├── popup.js            # Popup state controller & active-tab sync
└── icons/
    ├── leaf-active.svg
    ├── leaf-paused.svg
    ├── icon-active-{16,32,48,128}.png
    └── icon-paused-{16,32,48,128}.png
```

## Local Installation (Chrome / Edge / Brave)

1. Open `chrome://extensions`.
2. Enable **Developer mode** (top-right).
3. Click **Load unpacked** and select this repository folder (`EcoAI`).
4. Search on Google—the active sage leaf icon indicates Low-Impact Mode is on.

## Verification

Run the built-in Node checks (validates `manifest.json`, JS syntax, icon assets, and DNR rule matching/loop prevention) from the repo root—no external packages needed.
