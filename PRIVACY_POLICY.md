# Privacy Policy for Replacio

**Last updated:** November 29, 2026

Replacio ("the Extension") is a 100% local Chrome extension for user-defined text replacement and snippet expansion. Your privacy is a core design principle: **Replacio does not collect, transmit, sell, or share any personal data.**

---

## 1. Data Processing & Storage

- **100% Local Execution:** All text matching, smart-case formatting, date/time placeholder expansion, and DOM replacement run exclusively inside your browser.
- **No Cloud or External Servers:** Replacio makes zero network requests and contains no analytics, telemetry, tracking pixels, or third-party SDKs.
- **Storage Only for Your Configuration:** Your custom replacement rules and preferences (global pause state, site blacklist/whitelist patterns, Backspace-undo, and auto-capitalization toggles) are stored solely in Chrome's built-in extension storage (`chrome.storage.sync` for synced profiles up to Chrome's quota, with automatic fallback to `chrome.storage.local` for larger rule lists).

---

## 2. Sensitive Input Protection

Replacio automatically skips and never reads or modifies text inside:
- Password fields (`type="password"`, `autocomplete="current-password"`, `autocomplete="new-password"`)
- One-time passcode / 2FA fields (`autocomplete="one-time-code"`)
- Credit card fields (`autocomplete="cc-*"`)
- Read-only and disabled fields

In addition, you can exclude any website or URL pattern via the built-in Blacklist/Whitelist controls or pause the extension at any time.

---

## 3. Extension Permissions Explained

Replacio requests only the minimum permissions required for its functionality:

- **`storage`:** Saves your custom rules and settings locally and (if within quota) syncs them across your signed-in Chrome browsers via Chrome Sync.
- **`tabs`:** Reads the active tab's URL/hostname only when you open the toolbar popup or switch tabs so it can display the per-domain status badge and enable the 1-click domain toggle.
- **`contextMenus`:** Adds a right-click menu item (*"Save selected text as Replacio rule…"*) that pre-fills text you explicitly select into the local rule editor.
- **Site access (`<all_urls>`):** Allows the local content script to detect your configured shortcuts while you type in text fields on websites you have not excluded. No page content or keystrokes ever leave your browser.

---

## 4. Data Retention & Deletion

- You can export, edit, or delete individual rules or clear all rules at any time from the Replacio Options page.
- Uninstalling the extension from `chrome://extensions` removes all locally stored extension data.

---

## 5. Contact

If you have questions about this Privacy Policy, please open an issue in the project repository:
https://github.com/MarkusLitz/Replacio/issues
