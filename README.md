# Replacio

**Replacio** is a fast, 100% local Chrome extension (Manifest V3) for **text replacement and snippet expansion** – inspired by the classic *Spell Bee* extension, **macOS Text Replacement**, and **AutoHotkey hotstrings**.

> **Available on the Chrome Web Store:** [Install Replacio directly in Google Chrome](https://chromewebstore.google.com/detail/replacio-%E2%80%93-textersetzung/nlhnnkoiijdoeelgljpbnmflopkhljib) (also compatible with Chromium, Brave, and Edge).

---

## Screenshots

### Options Page (Rule Management, Groups & Placeholders)
![Replacio Options Page](docs/screenshot-options.png)

### Sites & Behavior
![Replacio Sites & Behavior](docs/screenshot-sites-behavior.jpg)

### Import, Export & Storage
![Replacio Import, Export & Storage](docs/screenshot-import-export.jpg)

### Toolbar Popup
<img src="docs/screenshot-popup.png" alt="Replacio Toolbar Popup" width="360" />

---

## Features

- **100% Custom & Private:** No cloud, no telemetry, and no forced built-in typo dictionaries. All typing stays strictly local inside your browser.
- **macOS-Style Matching & Smart Case:**
  - Triggers automatically at **word boundaries** (Space, Tab, Enter, or punctuation such as `. , ; : ! ? ) ] } " '`).
  - **Smart Case:**
    - `omw` → `On my way!` (preserves the exact casing defined in your rule)
    - `Btw` → `By the way` (capitalizes the first letter)
    - `OMW` → `ON MY WAY!` (`ALL CAPS`)
- **Single-Key `Backspace` Undo + `Ctrl+Z` / `Cmd+Z`:**
  - Pressing `Backspace` immediately after a replacement reverts straight back to your original shortcut (can be disabled in settings).
  - Compatible DOM insertion keeps the native undo stack of the browser and modern web apps (`<input>`, `<textarea>`, `contenteditable`, open Shadow DOMs) intact.
- **Multiline Snippets & Placeholders:**
  - `{{cursor}}` – places the caret at this exact position after expansion (consumes a trailing space trigger so no extra whitespace is left behind).
  - `{{date}}`, `{{time}}`, `{{datetime}}` – current date and time.
  - Custom formatting via `{{date:FORMAT}}`, e.g. `{{date:DD.MM.YYYY}}` or `{{date:YYYY-MM-DD_HH-mm}}` (`YYYY`, `YY`, `MM`, `DD`, `HH`, `mm`, `ss`).
- **Auto-Capitalization (Optional):** Automatically capitalizes the first letter of a new sentence after `.`, `!`, or `?`.
- **Site & Field Protection:**
  - Switch freely between **Blacklist** and **Whitelist** modes with domain, subdomain, and path wildcards (`github.com`, `*.bank.com`, `docs.google.com/spreadsheets/*`).
  - Automatic safety guard excluding password inputs (`type="password"`), credit card fields (`autocomplete="cc-*"`), and 2FA/OTP fields (`autocomplete="one-time-code"`).
- **Quick Controls:**
  - Toolbar popup with global pause toggle, 1-click domain toggle, and quick-add form.
  - Keyboard shortcut to pause/resume (`Alt+Shift+R`, customizable at `chrome://extensions/shortcuts`).
  - Right-click context menu: save selected text directly as a new rule.
- **Hybrid Storage & 4 Import/Export Formats:**
  - Syncs rules in chunks via `chrome.storage.sync` (up to ~88 KB) and seamlessly falls back to `chrome.storage.local` for larger rule sets.
  - Full import & export for **JSON**, **CSV**, **macOS Text Replacements (`.plist`)**, and **AutoHotkey hotstrings (`.ahk`)**.
- **Bilingual & Adaptive Theme:** English & German (`chrome.i18n`) with automatic light/dark mode.

---

## Installation

### Option A (Recommended): Install from the Chrome Web Store

Install the latest signed release directly with automatic updates via the **[Chrome Web Store listing](https://chromewebstore.google.com/detail/replacio-%E2%80%93-textersetzung/nlhnnkoiijdoeelgljpbnmflopkhljib)**.

### Option B: Download Ready-to-Use Build (No Node.js Required)

1. Download `replacio-dist.zip` from the [latest GitHub Release](https://github.com/MarkusLitz/Replacio/releases/latest) and extract it.
2. Open `chrome://extensions` in Google Chrome / Chromium / Brave.
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the extracted folder.

### Option C: Build from Source

```bash
npm install
npm test
npm run build
```

The production build is written to `dist/`, which you can then load via **Load unpacked** in `chrome://extensions`.

---

## Notes & Known Platform Limitations

- **Browser System Pages:** For security reasons, Chrome does not allow content scripts to run on internal pages such as `chrome://`, `edge://`, or the Chrome Web Store.
- **Canvas-Based Editors (e.g., Google Docs):** Applications that render text onto a custom `<canvas>` instead of standard DOM text fields (`<input>`, `<textarea>`, `contenteditable`) do not expose regular text selections to browser extensions. In those environments, only an OS-level text expander can intercept input.

---

## Privacy

Replacio works 100% locally in your browser with zero telemetry, zero external network requests, and automatic protection for password, credit card, and 2FA/OTP inputs. See the full [Privacy Policy](PRIVACY_POLICY.md).

---

## License

Licensed under the [MIT License](LICENSE).
