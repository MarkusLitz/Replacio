import {
  COMMAND_TOGGLE_GLOBAL_PAUSE,
  CONTEXT_MENU_ADD_SELECTION_ID,
} from '../shared/constants';
import { t } from '../shared/i18n';
import {
  getSettings,
  saveSettings,
  setPendingDraft,
  subscribeToStorageChanges,
} from '../shared/storage';
import { isSupportedWebUrl, isUrlAllowed } from '../shared/urlFilter';

function setupContextMenu(): void {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: CONTEXT_MENU_ADD_SELECTION_ID,
      title: t('ctxAddSelection'),
      contexts: ['selection'],
    });
  });
}

async function refreshBadges(): Promise<void> {
  const settings = await getSettings();

  if (!settings.enabled) {
    await chrome.action.setBadgeText({ text: 'OFF' });
    await chrome.action.setBadgeBackgroundColor({ color: '#6b7280' });
    const tabs = await chrome.tabs.query({});
    await Promise.all(
      tabs
        .filter((tab): tab is chrome.tabs.Tab & { id: number } => typeof tab.id === 'number')
        .map((tab) => chrome.action.setBadgeText({ tabId: tab.id, text: 'OFF' })),
    );
    return;
  }

  await chrome.action.setBadgeText({ text: '' });

  const tabs = await chrome.tabs.query({});
  await Promise.all(
    tabs.map(async (tab) => {
      if (typeof tab.id !== 'number') return;
      await updateTabBadge(tab.id, tab.url, settings);
    }),
  );
}

async function updateTabBadge(
  tabId: number,
  url: string | undefined,
  preloadedSettings?: Awaited<ReturnType<typeof getSettings>>,
): Promise<void> {
  const settings = preloadedSettings ?? (await getSettings());

  if (!settings.enabled) {
    await chrome.action.setBadgeText({ tabId, text: 'OFF' });
    await chrome.action.setBadgeBackgroundColor({ tabId, color: '#6b7280' });
    return;
  }

  if (url && isSupportedWebUrl(url) && !isUrlAllowed(url, settings)) {
    await chrome.action.setBadgeText({ tabId, text: '–' });
    await chrome.action.setBadgeBackgroundColor({ tabId, color: '#9ca3af' });
  } else {
    await chrome.action.setBadgeText({ tabId, text: '' });
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  const current = await getSettings();
  await saveSettings(current);
  setupContextMenu();
  await refreshBadges();
});

chrome.runtime.onStartup.addListener(() => {
  setupContextMenu();
  void refreshBadges();
});

chrome.contextMenus.onClicked.addListener(async (info) => {
  if (info.menuItemId === CONTEXT_MENU_ADD_SELECTION_ID && info.selectionText) {
    await setPendingDraft(info.selectionText);
    await chrome.runtime.openOptionsPage();
  }
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command === COMMAND_TOGGLE_GLOBAL_PAUSE) {
    const current = await getSettings();
    await saveSettings({ enabled: !current.enabled });
    await refreshBadges();
  }
});

chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  try {
    const tab = await chrome.tabs.get(tabId);
    await updateTabBadge(tabId, tab.url);
  } catch {
    // Tab may have closed
  }
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.url || changeInfo.status === 'complete') {
    void updateTabBadge(tabId, tab.url);
  }
});

subscribeToStorageChanges(() => {
  void refreshBadges();
});
