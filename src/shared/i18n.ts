import deMessages from '../../public/_locales/de/messages.json';
import enMessages from '../../public/_locales/en/messages.json';

type MessageKey = keyof typeof deMessages;

function getFallbackMessage(key: string): string {
  const lang = typeof navigator !== 'undefined' ? navigator.language.toLowerCase() : 'de';
  const catalog = lang.startsWith('de') ? deMessages : enMessages;
  const entry = (catalog as Record<string, { message: string }>)[key]
    ?? (deMessages as Record<string, { message: string }>)[key];
  return entry ? entry.message : key;
}

export function t(key: MessageKey | string, substitutions?: Array<string | number>): string {
  let msg = '';
  try {
    if (typeof chrome !== 'undefined' && chrome.i18n && typeof chrome.i18n.getMessage === 'function') {
      msg = chrome.i18n.getMessage(key);
    }
  } catch {
    // Fallback outside extension runtime (e.g., tests)
  }

  if (!msg) {
    msg = getFallbackMessage(key);
  }

  if (substitutions && substitutions.length > 0) {
    substitutions.forEach((val, index) => {
      msg = msg.replaceAll(`{${index}}`, String(val));
    });
  }

  return msg;
}

export function getUiLocale(): string {
  try {
    if (typeof chrome !== 'undefined' && chrome.i18n && typeof chrome.i18n.getUILanguage === 'function') {
      const uiLang = chrome.i18n.getUILanguage();
      if (uiLang) return uiLang;
    }
  } catch {
    // Ignore
  }
  return typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'de-DE';
}

export function applyI18nToDom(root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    if (key) el.textContent = t(key);
  });

  root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[data-i18n-placeholder]').forEach((el) => {
    const key = el.dataset.i18nPlaceholder;
    if (key) el.placeholder = t(key);
  });

  root.querySelectorAll<HTMLElement>('[data-i18n-title]').forEach((el) => {
    const key = el.dataset.i18nTitle;
    if (key) el.title = t(key);
  });

  root.querySelectorAll<HTMLElement>('[data-i18n-aria-label]').forEach((el) => {
    const key = el.dataset.i18nAriaLabel;
    if (key) el.setAttribute('aria-label', t(key));
  });
}
