# Privacy Policy — EcoAI

**Last updated:** December 31, 2026

EcoAI is built around a simple promise: **your searches are your business.**

## What EcoAI Collects
**Nothing.**

- No analytics or telemetry
- No external network requests or remote servers
- No ads, tracking pixels, cookies, or fingerprinting
- No collection, sale, or transfer of search queries, browsing history, or personal data

## Local Storage Only
EcoAI uses `chrome.storage.local` solely on your own device to store:
- Your toggle preferences (`lowImpactMode`, `hideAiPrompts`, `showSearchPill`, `smartAutoBypass`, `showSearchCount`)
- Your editable smart auto-bypass keyword list
- An optional local count of searches routed through `udm=14` (`cleanSearchCount`), which you can reset or hide anytime in **Settings**

None of this data ever leaves your browser.

## Permissions Explained
- **`declarativeNetRequest`**: Rewrites standard Google Search `GET` navigations locally to append `udm=14` before requests reach Google, preventing unnecessary AI Overviews from firing on the server.
- **`storage`**: Saves your local preferences and optional local search count inside `chrome.storage.local`.
- **Host permissions (`google.<tld>` and `www.google.<tld>`)**: Strictly scoped to Google Search domains across 30 regions. EcoAI **cannot** access Gmail, Docs, Drive, Calendar, Maps, Flights, Travel, Finance, Accounts, or any other website.

## External Links
Links you intentionally click—such as **Report issue** or **GitHub** in Settings—open standard web pages in a new tab. EcoAI never attaches your search history or queries to those links.

## Contact
If you have questions or spot a privacy issue, please open an issue at:
https://github.com/HassaanAfzal123/EcoAI/issues
