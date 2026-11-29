import { EngineController } from '../content/engineController';
import {
  detectFormat,
  mergeImportedRules,
  parseRulesByFormat,
  serializeRules,
} from '../importers';
import { applyI18nToDom, t } from '../shared/i18n';
import {
  clearPendingDraft,
  deleteRule,
  getPendingDraft,
  getRules,
  getSettings,
  getStorageStatus,
  normalizeTrigger,
  saveRules,
  saveSettings,
  setRuleEnabled,
  subscribeToStorageChanges,
  upsertRule,
  validateRuleInput,
} from '../shared/storage';
import type {
  ImportMode,
  Rule,
  Settings,
  StorageStatus,
  SupportedFormat,
} from '../shared/types';
import { isUrlAllowed, normalizeSitePattern } from '../shared/urlFilter';

// Header & Tabs
const optGlobalToggle = document.getElementById('opt-global-toggle') as HTMLInputElement;
const headerRulesSummary = document.getElementById('header-rules-summary') as HTMLElement;
const tabButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.tab-btn'));
const panels: Record<string, HTMLElement> = {
  rules: document.getElementById('panel-rules') as HTMLElement,
  playground: document.getElementById('panel-playground') as HTMLElement,
  sites: document.getElementById('panel-sites') as HTMLElement,
  data: document.getElementById('panel-data') as HTMLElement,
};

// Rules Editor & Table
const editorHeading = document.getElementById('editor-heading') as HTMLElement;
const draftBanner = document.getElementById('draft-banner') as HTMLElement;
const ruleForm = document.getElementById('rule-editor-form') as HTMLFormElement;
const ruleTriggerInput = document.getElementById('rule-trigger') as HTMLInputElement;
const ruleGroupInput = document.getElementById('rule-group') as HTMLInputElement;
const ruleReplacementInput = document.getElementById('rule-replacement') as HTMLTextAreaElement;
const groupsDatalist = document.getElementById('options-groups-list') as HTMLDataListElement;
const editorFeedback = document.getElementById('editor-feedback') as HTMLElement;
const ruleSubmitBtn = document.getElementById('rule-submit-btn') as HTMLButtonElement;
const ruleCancelBtn = document.getElementById('rule-cancel-btn') as HTMLButtonElement;
const rulesSearchInput = document.getElementById('rules-search') as HTMLInputElement;
const groupFilterBar = document.getElementById('group-filter-bar') as HTMLElement;
const rulesTbody = document.getElementById('rules-tbody') as HTMLTableSectionElement;
const rulesEmptyMsg = document.getElementById('rules-empty-msg') as HTMLElement;

// Playground
const playgroundScope = document.getElementById('playground-scope') as HTMLElement;
const playgroundTextarea = document.getElementById('playground-textarea') as HTMLTextAreaElement;
const playgroundRich = document.getElementById('playground-rich') as HTMLDivElement;
const playgroundResetBtn = document.getElementById('playground-reset-btn') as HTMLButtonElement;

// Behavior & Sites
const optBackspaceUndo = document.getElementById('opt-backspace-undo') as HTMLInputElement;
const optAutoCap = document.getElementById('opt-auto-cap') as HTMLInputElement;
const siteFilterModeSelect = document.getElementById('site-filter-mode') as HTMLSelectElement;
const siteModeDesc = document.getElementById('site-mode-desc') as HTMLElement;
const addPatternForm = document.getElementById('add-pattern-form') as HTMLFormElement;
const sitePatternInput = document.getElementById('site-pattern-input') as HTMLInputElement;
const sitePatternsList = document.getElementById('site-patterns-list') as HTMLElement;
const siteTestInput = document.getElementById('site-test-input') as HTMLInputElement;
const siteTestResult = document.getElementById('site-test-result') as HTMLElement;

// Storage & Import/Export
const storageBackendBadge = document.getElementById('storage-backend-badge') as HTMLElement;
const storageBackendDesc = document.getElementById('storage-backend-desc') as HTMLElement;
const quotaBarFill = document.getElementById('quota-bar-fill') as HTMLElement;
const storageUsageText = document.getElementById('storage-usage-text') as HTMLElement;
const importFileInput = document.getElementById('import-file-input') as HTMLInputElement;
const importTriggerBtn = document.getElementById('import-trigger-btn') as HTMLButtonElement;
const clearAllRulesBtn = document.getElementById('clear-all-rules-btn') as HTMLButtonElement;
const importFeedback = document.getElementById('import-feedback') as HTMLElement;

let rules: Rule[] = [];
let settings: Settings;
let storageStatus: StorageStatus;
let editingRuleId: string | undefined;
let selectedGroupFilter = '__ALL__';
let playgroundController: EngineController;

function switchTab(tabId: string): void {
  tabButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tabId);
  });
  Object.entries(panels).forEach(([key, panel]) => {
    panel.classList.toggle('hidden', key !== tabId);
  });
}

function showAlert(
  el: HTMLElement,
  msg: string,
  kind: 'info' | 'warning' | 'success' | 'danger',
): void {
  el.textContent = msg;
  el.className = `alert alert-${kind}`;
}

function hideAlert(el: HTMLElement): void {
  el.textContent = '';
  el.className = 'alert hidden';
}

function startEditRule(rule: Rule): void {
  editingRuleId = rule.id;
  editorHeading.textContent = t('rulesEditorEditTitle');
  ruleSubmitBtn.textContent = t('rulesBtnUpdate');
  ruleCancelBtn.classList.remove('hidden');
  ruleTriggerInput.value = rule.trigger;
  ruleGroupInput.value = rule.group;
  ruleReplacementInput.value = rule.replacement;
  hideAlert(editorFeedback);
  switchTab('rules');
  ruleTriggerInput.focus();
}

function resetEditorForm(): void {
  editingRuleId = undefined;
  editorHeading.textContent = t('rulesEditorNewTitle');
  ruleSubmitBtn.textContent = t('rulesBtnSave');
  ruleCancelBtn.classList.add('hidden');
  ruleTriggerInput.value = '';
  ruleReplacementInput.value = '';
  draftBanner.classList.add('hidden');
  hideAlert(editorFeedback);
}

function checkEditorDuplicateWarning(): void {
  const trigger = normalizeTrigger(ruleTriggerInput.value).toLowerCase();
  if (!trigger) {
    hideAlert(editorFeedback);
    return;
  }
  const collision = rules.find(
    (r) => r.trigger.toLowerCase() === trigger && r.id !== editingRuleId,
  );
  if (collision) {
    showAlert(editorFeedback, t('popupDuplicateWarning'), 'warning');
  } else {
    hideAlert(editorFeedback);
  }
}

function renderHeader(): void {
  optGlobalToggle.checked = settings.enabled;
  const activeCount = rules.filter((r) => r.enabled).length;
  headerRulesSummary.textContent = t('rulesStatsSummary', [activeCount, rules.length]);
}

function renderGroupControls(): void {
  const groups = Array.from(new Set(rules.map((r) => r.group).filter(Boolean))).sort();

  groupsDatalist.innerHTML = '';
  for (const g of groups) {
    const opt = document.createElement('option');
    opt.value = g;
    groupsDatalist.appendChild(opt);
  }

  groupFilterBar.innerHTML = '';

  const allPill = document.createElement('button');
  allPill.type = 'button';
  allPill.className = `group-pill ${selectedGroupFilter === '__ALL__' ? 'active' : ''}`;
  allPill.textContent = t('rulesFilterAllGroups', [rules.length]);
  allPill.addEventListener('click', () => {
    selectedGroupFilter = '__ALL__';
    renderGroupControls();
    renderRulesTable();
  });
  groupFilterBar.appendChild(allPill);

  const hasUngrouped = rules.some((r) => !r.group);
  if (hasUngrouped && groups.length > 0) {
    const ungroupedPill = document.createElement('button');
    ungroupedPill.type = 'button';
    ungroupedPill.className = `group-pill ${selectedGroupFilter === '' ? 'active' : ''}`;
    ungroupedPill.textContent = t('rulesUngrouped');
    ungroupedPill.addEventListener('click', () => {
      selectedGroupFilter = '';
      renderGroupControls();
      renderRulesTable();
    });
    groupFilterBar.appendChild(ungroupedPill);
  }

  for (const grp of groups) {
    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = `group-pill ${selectedGroupFilter === grp ? 'active' : ''}`;
    pill.textContent = grp;
    pill.addEventListener('click', () => {
      selectedGroupFilter = grp;
      renderGroupControls();
      renderRulesTable();
    });
    groupFilterBar.appendChild(pill);
  }
}

function renderRulesTable(): void {
  const query = rulesSearchInput.value.trim().toLowerCase();
  const filtered = rules.filter((rule) => {
    if (selectedGroupFilter !== '__ALL__' && rule.group !== selectedGroupFilter) {
      return false;
    }
    if (!query) return true;
    return (
      rule.trigger.toLowerCase().includes(query) ||
      rule.replacement.toLowerCase().includes(query) ||
      rule.group.toLowerCase().includes(query)
    );
  });

  rulesTbody.innerHTML = '';

  if (rules.length === 0) {
    rulesEmptyMsg.textContent = t('rulesEmptyState');
    rulesEmptyMsg.classList.remove('hidden');
    return;
  }

  if (filtered.length === 0) {
    rulesEmptyMsg.textContent = t('rulesNoSearchMatch');
    rulesEmptyMsg.classList.remove('hidden');
    return;
  }

  rulesEmptyMsg.classList.add('hidden');

  for (const rule of filtered) {
    const tr = document.createElement('tr');

    // 1. Active Toggle
    const tdActive = document.createElement('td');
    const switchLabel = document.createElement('label');
    switchLabel.className = 'switch';
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = rule.enabled;
    checkbox.addEventListener('change', async () => {
      rules = await setRuleEnabled(rule.id, checkbox.checked);
      await refreshStorageStatusOnly();
      renderAll();
    });
    const slider = document.createElement('span');
    slider.className = 'switch-slider';
    switchLabel.append(checkbox, slider);
    tdActive.appendChild(switchLabel);

    // 2. Trigger
    const tdTrigger = document.createElement('td');
    const code = document.createElement('code');
    code.className = 'trigger-code';
    code.textContent = rule.trigger;
    tdTrigger.appendChild(code);

    // 3. Replacement
    const tdReplacement = document.createElement('td');
    const preview = document.createElement('div');
    preview.className = 'replacement-preview';
    preview.textContent = rule.replacement;
    tdReplacement.appendChild(preview);

    // 4. Group
    const tdGroup = document.createElement('td');
    const groupSpan = document.createElement('span');
    groupSpan.className = 'group-tag';
    groupSpan.textContent = rule.group || t('rulesUngrouped');
    tdGroup.appendChild(groupSpan);

    // 5. Actions
    const tdActions = document.createElement('td');
    tdActions.className = 'col-actions';
    const actionsWrap = document.createElement('div');
    actionsWrap.className = 'row-actions';

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'btn btn-secondary btn-sm';
    editBtn.textContent = t('rulesBtnEdit');
    editBtn.addEventListener('click', () => startEditRule(rule));

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'btn btn-danger btn-sm';
    deleteBtn.textContent = t('rulesBtnDelete');
    deleteBtn.addEventListener('click', async () => {
      if (!window.confirm(t('rulesConfirmDelete', [rule.trigger]))) return;
      rules = await deleteRule(rule.id);
      if (editingRuleId === rule.id) {
        resetEditorForm();
      }
      await refreshStorageStatusOnly();
      renderAll();
    });

    actionsWrap.append(editBtn, deleteBtn);
    tdActions.appendChild(actionsWrap);

    tr.append(tdActive, tdTrigger, tdReplacement, tdGroup, tdActions);
    rulesTbody.appendChild(tr);
  }
}

function renderSitesAndBehavior(): void {
  optBackspaceUndo.checked = settings.backspaceUndo;
  optAutoCap.checked = settings.autoCapitalize;
  siteFilterModeSelect.value = settings.siteFilterMode;
  siteModeDesc.textContent =
    settings.siteFilterMode === 'blacklist'
      ? t('sitesModeBlacklistDesc')
      : t('sitesModeWhitelistDesc');

  sitePatternsList.innerHTML = '';
  if (settings.sitePatterns.length === 0) {
    const empty = document.createElement('span');
    empty.className = 'muted-desc';
    empty.textContent = t('sitesEmptyPatterns');
    sitePatternsList.appendChild(empty);
  } else {
    for (const pattern of settings.sitePatterns) {
      const chip = document.createElement('span');
      chip.className = 'pattern-chip';
      const txt = document.createElement('span');
      txt.textContent = pattern;
      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'pattern-remove';
      removeBtn.textContent = '×';
      removeBtn.addEventListener('click', async () => {
        const next = settings.sitePatterns.filter((p) => p !== pattern);
        settings = await saveSettings({ sitePatterns: next });
        renderSitesAndBehavior();
        evaluateTestUrl();
      });
      chip.append(txt, removeBtn);
      sitePatternsList.appendChild(chip);
    }
  }

  evaluateTestUrl();
}

function evaluateTestUrl(): void {
  const raw = siteTestInput.value.trim();
  if (!raw) {
    hideAlert(siteTestResult);
    return;
  }
  const normalizedUrl = /^[a-zA-Z]+:\/\//.test(raw) ? raw : `https://${raw}`;
  const allowed = isUrlAllowed(normalizedUrl, settings);
  if (allowed) {
    showAlert(siteTestResult, t('sitesTestAllowed'), 'success');
  } else {
    showAlert(siteTestResult, t('sitesTestBlocked'), 'warning');
  }
}

function renderStorageStatus(): void {
  if (storageStatus.backend === 'sync') {
    storageBackendBadge.textContent = t('statusBackendSync');
    storageBackendBadge.className = 'badge badge-active';
    storageBackendDesc.textContent = t('storageSyncDesc');
  } else {
    storageBackendBadge.textContent = t('statusBackendLocal');
    storageBackendBadge.className = 'badge badge-muted';
    storageBackendDesc.textContent = t('storageLocalDesc');
  }

  const usedKb = (storageStatus.byteSize / 1024).toFixed(1);
  const maxKb = (storageStatus.maxSyncBytes / 1024).toFixed(0);
  storageUsageText.textContent = t('storageUsageLabel', [usedKb, maxKb]);

  const pct = Math.min(100, (storageStatus.byteSize / storageStatus.maxSyncBytes) * 100);
  quotaBarFill.style.width = `${pct}%`;
}

function renderAll(): void {
  renderHeader();
  renderGroupControls();
  renderRulesTable();
  renderSitesAndBehavior();
  renderStorageStatus();
  // Playground always stays usable regardless of global site filter
  playgroundController.updateState(rules, { ...settings, enabled: true });
}

async function refreshStorageStatusOnly(): Promise<void> {
  storageStatus = await getStorageStatus();
}

async function loadAllData(): Promise<void> {
  const [loadedRules, loadedSettings, loadedStatus] = await Promise.all([
    getRules(),
    getSettings(),
    getStorageStatus(),
  ]);
  rules = loadedRules;
  settings = loadedSettings;
  storageStatus = loadedStatus;
  renderAll();
}

async function checkPendingContextDraft(): Promise<void> {
  const draft = await getPendingDraft();
  if (!draft) return;
  await clearPendingDraft();
  resetEditorForm();
  ruleReplacementInput.value = draft.replacement;
  draftBanner.classList.remove('hidden');
  switchTab('rules');
  ruleTriggerInput.focus();
}

function insertAtTextareaCursor(textarea: HTMLTextAreaElement, snippet: string): void {
  const start = textarea.selectionStart ?? textarea.value.length;
  const end = textarea.selectionEnd ?? textarea.value.length;
  textarea.value = textarea.value.slice(0, start) + snippet + textarea.value.slice(end);
  const nextCaret = start + snippet.length;
  textarea.focus();
  textarea.setSelectionRange(nextCaret, nextCaret);
}

function triggerFileDownload(content: string, mimeType: string, extension: string): void {
  const datePart = new Date().toISOString().slice(0, 10);
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `replacio-rules-${datePart}.${extension}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

async function init(): Promise<void> {
  applyI18nToDom();

  playgroundController = new EngineController([], {
    enabled: true,
    backspaceUndo: true,
    autoCapitalize: false,
    siteFilterMode: 'blacklist',
    sitePatterns: [],
  }, {
    root: playgroundScope,
    isSiteAllowed: () => true,
  });
  playgroundController.attach();

  await loadAllData();
  await checkPendingContextDraft();

  // Tab navigation
  tabButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.tab) switchTab(btn.dataset.tab);
    });
  });

  // Global Toggle
  optGlobalToggle.addEventListener('change', async () => {
    settings = await saveSettings({ enabled: optGlobalToggle.checked });
    renderHeader();
  });

  // Placeholder chips
  document.querySelectorAll<HTMLButtonElement>('[data-insert]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const token = chip.dataset.insert;
      if (token) insertAtTextareaCursor(ruleReplacementInput, token);
    });
  });

  ruleTriggerInput.addEventListener('input', checkEditorDuplicateWarning);

  ruleCancelBtn.addEventListener('click', () => {
    resetEditorForm();
  });

  ruleForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = {
      trigger: ruleTriggerInput.value,
      replacement: ruleReplacementInput.value,
      group: ruleGroupInput.value,
    };

    const err = validateRuleInput(input);
    if (err === 'empty') {
      showAlert(editorFeedback, t('popupEmptyError'), 'danger');
      return;
    }
    if (err === 'whitespace') {
      showAlert(editorFeedback, t('popupTriggerWhitespaceError'), 'danger');
      return;
    }

    const result = await upsertRule(input, editingRuleId);
    rules = result.rules;
    await refreshStorageStatusOnly();
    resetEditorForm();
    renderAll();
    showAlert(
      editorFeedback,
      result.updatedExisting ? t('popupUpdatedFeedback') : t('popupAddedFeedback'),
      'success',
    );
  });

  rulesSearchInput.addEventListener('input', () => {
    renderRulesTable();
  });

  // Playground reset
  playgroundResetBtn.addEventListener('click', () => {
    playgroundTextarea.value = '';
    playgroundRich.textContent = '';
    playgroundTextarea.focus();
  });

  // Behavior toggles
  optBackspaceUndo.addEventListener('change', async () => {
    settings = await saveSettings({ backspaceUndo: optBackspaceUndo.checked });
    renderAll();
  });

  optAutoCap.addEventListener('change', async () => {
    settings = await saveSettings({ autoCapitalize: optAutoCap.checked });
    renderAll();
  });

  // Site filter
  siteFilterModeSelect.addEventListener('change', async () => {
    const mode = siteFilterModeSelect.value === 'whitelist' ? 'whitelist' : 'blacklist';
    settings = await saveSettings({ siteFilterMode: mode });
    renderSitesAndBehavior();
  });

  addPatternForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const normalized = normalizeSitePattern(sitePatternInput.value);
    if (!normalized) return;
    if (!settings.sitePatterns.includes(normalized)) {
      settings = await saveSettings({
        sitePatterns: [...settings.sitePatterns, normalized],
      });
    }
    sitePatternInput.value = '';
    renderSitesAndBehavior();
  });

  siteTestInput.addEventListener('input', evaluateTestUrl);

  // Export buttons
  document.querySelectorAll<HTMLButtonElement>('[data-export]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const fmt = btn.dataset.export as SupportedFormat;
      const { content, mimeType, extension } = serializeRules(rules, fmt);
      triggerFileDownload(content, mimeType, extension);
    });
  });

  // Import handling
  importTriggerBtn.addEventListener('click', () => {
    importFileInput.value = '';
    importFileInput.click();
  });

  importFileInput.addEventListener('change', async () => {
    const file = importFileInput.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const format = detectFormat(file.name, text);
      const parsed = parseRulesByFormat(text, format);
      const selectedRadio = document.querySelector<HTMLInputElement>(
        'input[name="import-mode"]:checked',
      );
      const mode: ImportMode = selectedRadio?.value === 'replace' ? 'replace' : 'merge';

      const summary = mergeImportedRules(rules, parsed, mode);
      storageStatus = await saveRules(summary.rules);
      rules = summary.rules;
      renderAll();
      showAlert(
        importFeedback,
        t('importResultSuccess', [summary.added, summary.updated, summary.skipped]),
        'success',
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      showAlert(importFeedback, t('importResultError', [msg]), 'danger');
    }
  });

  clearAllRulesBtn.addEventListener('click', async () => {
    if (!window.confirm(t('importConfirmClearAll'))) return;
    storageStatus = await saveRules([]);
    rules = [];
    resetEditorForm();
    renderAll();
  });

  subscribeToStorageChanges(() => {
    void loadAllData();
    void checkPendingContextDraft();
  });
}

void init();
