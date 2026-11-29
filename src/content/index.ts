import { DEFAULT_SETTINGS } from '../shared/constants';
import { getRules, getSettings, subscribeToStorageChanges } from '../shared/storage';
import type { Settings } from '../shared/types';
import { isUrlAllowed } from '../shared/urlFilter';
import { EngineController } from './engineController';

function getEffectivePageUrl(): string {
  const href = window.location.href;
  if (href && !href.startsWith('about:')) {
    return href;
  }
  // Same-origin about:blank iframe inside a rich-text editor inherits top/parent URL
  try {
    if (window.top && window.top.location.href) {
      return window.top.location.href;
    }
  } catch {
    // Cross-origin frame: fall back to referrer
  }
  return document.referrer || href;
}

async function initContentScript(): Promise<void> {
  let currentSettings: Settings = { ...DEFAULT_SETTINGS };

  const controller = new EngineController([], currentSettings, {
    root: document,
    isSiteAllowed: () => isUrlAllowed(getEffectivePageUrl(), currentSettings),
  });

  controller.attach();

  const refreshFromStorage = async () => {
    try {
      const [rules, settings] = await Promise.all([getRules(), getSettings()]);
      currentSettings = settings;
      controller.updateState(rules, settings);
    } catch {
      // Extension context may be invalidated during extension reload
    }
  };

  await refreshFromStorage();
  subscribeToStorageChanges(() => {
    void refreshFromStorage();
  });
}

void initContentScript();
