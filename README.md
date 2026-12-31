# EcoAI — Low-Impact Google Search

A calm, zero-nuisance Manifest V3 Chrome extension that stops unnecessary Google AI Overviews before they run on Google's servers—saving server compute, cooling water, and device battery while giving you faster, cleaner web results.

> *"You don't need a power-hungry AI data center just to find a website's login page."*

## Key Features

1. **Request-level compute prevention (`declarativeNetRequest`)**
   Standard Google Search navigations (`/search?q=...`) automatically gain `udm=14` (Google's classic Web results view) **before** the request hits Google's servers, so AI Overviews never fire in the background.
2. **Smart Utility Exceptions (zero nuisance)**
   Built-in local exceptions keep Full Search active automatically for interactive Google widgets—weather, forecast, calculator, timers, unit/currency conversions (e.g. `50 usd to pkr`), and `time in ...` queries. Edit or add your own phrases anytime in **Settings**.
3. **One-click escape hatch & shortcut**
   - Click the subtle capsule pill on Google Search (**Need AI or Maps? Full Search**) for a single-query bypass (`eco_bypass=1`) without touching your global setting.
   - Toggle Low-Impact Mode anytime with **`Alt+Shift+E`** (customizable at `chrome://extensions/shortcuts`).
   - Prefer an even cleaner results page? Turn off the on-page pill in **Settings**.
4. **Loop-free, tab-safe allow rules**
   Priority-20 allow rules always respect explicit user choices and specialized tabs: Images, Videos, Shopping, News, Books, Forums, explicit AI Mode (`udm=50`), legacy `tbm=` tabs, and "I'm Feeling Lucky" (`btnI=`).
5. **Resilient DOM & CSS fallback cleanup**
   A lightweight `document_start` stylesheet and throttled `MutationObserver` tuck away AI Mode tabs, search bar prompts, and any lingering AI Overview / disclaimer cards using structural attributes and ARIA labels—no `innerHTML`, fully compatible with Google's Trusted Types CSP.
6. **Calm onboarding & optional quiet stats**
   - Opens a single-screen welcome guide **once** on fresh install (never on updates).
   - Optional local-only counter in the popup (*"120 searches kept AI-free on this device"*, off by default—no fake carbon math or guilt dashboards).

## Privacy & Permissions

See [PRIVACY.md](PRIVACY.md) for the full policy.

- **Zero analytics, zero tracking, zero external requests, zero dependencies.**
- `declarativeNetRequest` — rewrites `/search` navigations locally to append `udm=14`.
- `storage` — saves local preferences, custom keywords, and optional local search count in `chrome.storage.local`.
- `host_permissions` — scoped strictly to `google.<tld>` and `www.google.<tld>` across 30 regions (excludes `mail.google.com`, `docs.google.com`, `drive.google.com`, Maps, Flights, Travel, Finance, and Accounts).

## File Structure

```text
EcoAI/
├── manifest.json       # Manifest V3 config (v0.2.0, minimal permissions, shortcut)
├── shared.js           # Shared settings, URL inspection, and RE2 auto-bypass builder
├── background.js       # Service worker (DNR rules, shortcut, welcome tab, local count)
├── content.js          # MutationObserver fallback cleanup & 3-state search pill
├── styles.css          # Attribute-scoped document_start CSS + dark-mode capsule styles
├── popup.{html,css,js} # Serene popup UI (active / bypassed / widget / paused)
├── options.{html,css,js} # Settings page (pill visibility, keywords, shortcut, count)
├── welcome.{html,css,js} # One-time install welcome guide
├── icons/              # SVG source + crisp PNG icons (16, 32, 48, 128)
├── PRIVACY.md          # Chrome Web Store privacy policy
├── STORE_LISTING.md    # Ready-to-paste CWS copy & review justifications
└── LICENSE             # MIT License
```

## Local Installation (Chrome / Edge / Brave)

1. Clone this repository:
   ```bash
   git clone https://github.com/HassaanAfzal123/EcoAI.git
   ```
2. Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select the `EcoAI` folder.
3. To update later: run `git pull` inside the folder and click **↻ Reload** on EcoAI in `chrome://extensions`.

## Publishing

Ready-to-paste store description, reviewer permission justifications, and screenshot checklist live in [STORE_LISTING.md](STORE_LISTING.md).

## License

MIT — see [LICENSE](LICENSE).
