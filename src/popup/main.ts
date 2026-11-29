import { COMMAND_TOGGLE_GLOBAL_PAUSE } from '../shared/constants';
import { applyI18nToDom, t } from '../shared/i18n';
import {
  getRules,
  getSettings,
  normalizeTrigger,
  saveSettings,
  subscribeToStorageChanges,
  upsertRule,
  validateRuleInput,
} from '../shared/storage';
import type { Rule, Settings } from '../shared/types';
import {
  isSupportedWebUrl,
  isUrlAllowed,
  toggleHostnameInSettings,
} from '../shared/urlFilter';

const globalToggle = document.getElementById('global-toggle') as HTMLInputElement;
const statusBadge = document.getElementById('status-badge') as HTMLElement;
const domainLabel = document.getElementById('domain-label') as HTMLElement;
const domainToggleBtn = document.getElementById('domain-toggle-btn') as HTMLButtonElement;
const quickForm = document.getElementById('quick-add-form') as HTMLFormElement;
const quickTrigger = document.getElementById('quick-trigger') as HTMLInputElement;
const quickGroup = document.getElementById('quick-group') as HTMLInputElement;
const quickReplacement = document.getElementById('quick-replacement') as HTMLTextAreaElement;
const quickFeedback = document.getElementById('quick-feedback') as HTMLElement;
const groupsDatalist = document.getElementById('popup-groups-list') as HTMLDataListElement;
const activeRulesCount = document.getElementById('active-rules-count') as HTMLElement;
const shortcutHint = document.getElementById('shortcut-hint') as HTMLElement;
const openOptionsBtn = document.getElementById('open-options-btn') as HTMLButtonElement;

let currentSettings: Settings;
let currentRules: Rule[] = [];
let activeTabUrl = '';
let activeHostname = '';

function showFeedback(message: string, kind: 'warning' | 'success' | 'danger'): void {
  quickFeedback.textContent = message;
  quickFeedback.className = `alert alert-${kind}`;
}

function hideFeedback(): void {
  quickFeedback.className = 'alert hidden';
  quickFeedback.textContent = '';
}

async function detectActiveTab(): Promise<void> {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    activeTabUrl = tab?.url ?? '';
    if (isSupportedWebUrl(activeTabUrl)) {
      activeHostname = new URL(activeTabUrl).hostname.toLowerCase();
    } else {
      activeHostname = '';
    }
  } catch {
    activeTabUrl = '';
    activeHostname = '';
  }
}

async function loadShortcutHint(): Promise<void> {
  try {
    const commands = await chrome.commands.getAll();
    const toggleCmd = commands.find((c) => c.name === COMMAND_TOGGLE_GLOBAL_PAUSE);
    const shortcutText = toggleCmd?.shortcut || t('popupShortcutUnset');
    shortcutHint.textContent = t('popupShortcutLabel', [shortcutText]);
  } catch {
    shortcutHint.textContent = '';
  }
}

function renderPopup(): void {
  globalToggle.checked = currentSettings.enabled;

  const siteSupported = isSupportedWebUrl(activeTabUrl) && Boolean(activeHostname);
  const siteAllowed = siteSupported ? isUrlAllowed(activeTabUrl, currentSettings) : false;

  if (!currentSettings.enabled) {
    statusBadge.textContent = t('statusPaused');
    statusBadge.className = 'badge badge-paused';
  } else if (siteSupported && !siteAllowed) {
    statusBadge.textContent = t('statusSiteDisabled');
    statusBadge.className = 'badge badge-muted';
  } else {
    statusBadge.textContent = t('statusActive');
    statusBadge.className = 'badge badge-active';
  }

  if (!siteSupported) {
    domainLabel.textContent = t('popupSiteUnsupported');
    domainToggleBtn.classList.add('hidden');
  } else {
    domainToggleBtn.classList.remove('hidden');
    if (siteAllowed) {
      domainLabel.textContent = t('popupSiteActiveOn', [activeHostname]);
      domainToggleBtn.textContent = t('popupBtnDisableSite');
    } else {
      domainLabel.textContent = t('popupSiteBlockedOn', [activeHostname]);
      domainToggleBtn.textContent = t('popupBtnEnableSite');
    }
  }

  const enabledCount = currentRules.filter((r) => r.enabled).length;
  activeRulesCount.textContent = t('popupActiveRulesCount', [enabledCount]);

  const uniqueGroups = Array.from(
    new Set(currentRules.map((r) => r.group).filter(Boolean)),
  ).sort();
  groupsDatalist.innerHTML = '';
  for (const grp of uniqueGroups) {
    const opt = document.createElement('option');
    opt.value = grp;
    groupsDatalist.appendChild(opt);
  }
}

function checkTriggerCollision(): void {
  const val = normalizeTrigger(quickTrigger.value).toLowerCase();
  if (!val) {
    hideFeedback();
    return;
  }
  const exists = currentRules.some((r) => r.trigger.toLowerCase() === val);
  if (exists) {
    showFeedback(t('popupDuplicateWarning'), 'warning');
  } else {
    hideFeedback();
  }
}

async function refreshData(): Promise<void> {
  const [settings, rules] = await Promise.all([getSettings(), getRules()]);
  currentSettings = settings;
  currentRules = rules;
  renderPopup();
}

async function init(): Promise<void> {
  applyI18nToDom();
  await Promise.all([detectActiveTab(), loadShortcutHint(), refreshData()]);
  quickTrigger.focus();

  globalToggle.addEventListener('change', async () => {
    currentSettings = await saveSettings({ enabled: globalToggle.checked });
    renderPopup();
  });

  domainToggleBtn.addEventListener('click', async () => {
    if (!activeHostname) return;
    const updated = toggleHostnameInSettings(activeHostname, currentSettings);
    currentSettings = await saveSettings({
      siteFilterMode: updated.siteFilterMode,
      sitePatterns: updated.sitePatterns,
    });
    renderPopup();
  });

  quickTrigger.addEventListener('input', checkTriggerCollision);

  quickReplacement.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      quickForm.requestSubmit();
    }
  });

  quickForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = {
      trigger: quickTrigger.value,
      replacement: quickReplacement.value,
      group: quickGroup.value,
      enabled: true,
    };

    const err = validateRuleInput(input);
    if (err === 'empty') {
      showFeedback(t('popupEmptyError'), 'danger');
      return;
    }
    if (err === 'whitespace') {
      showFeedback(t('popupTriggerWhitespaceError'), 'danger');
      return;
    }

    const { updatedExisting, rules } = await upsertRule(input);
    currentRules = rules;
    quickTrigger.value = '';
    quickReplacement.value = '';
    renderPopup();
    showFeedback(
      updatedExisting ? t('popupUpdatedFeedback') : t('popupAddedFeedback'),
      'success',
    );
    quickTrigger.focus();
  });

  openOptionsBtn.addEventListener('click', () => {
    void chrome.runtime.openOptionsPage();
  });

  subscribeToStorageChanges(() => {
    void refreshData();
  });
}

void init();
