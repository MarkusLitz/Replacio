import {
  DEFAULT_SETTINGS,
  PENDING_DRAFT_KEY,
  RULES_LOCAL_KEY,
  RULES_META_KEY,
  RULES_SYNC_PREFIX,
  SETTINGS_KEY,
  SYNC_CHUNK_MAX_BYTES,
  SYNC_TOTAL_MAX_BYTES,
} from './constants';
import type {
  PendingDraft,
  Rule,
  RuleInput,
  RulesMeta,
  Settings,
  StorageStatus,
} from './types';

const encoder = new TextEncoder();

export function utf8ByteLength(str: string): number {
  return encoder.encode(str).byteLength;
}

export function splitStringByUtf8Bytes(input: string, maxBytes: number): string[] {
  if (!input) return [];
  const chunks: string[] = [];
  let current = '';
  let currentBytes = 0;

  for (const codePointChar of input) {
    const charBytes = utf8ByteLength(codePointChar);
    if (currentBytes + charBytes > maxBytes && current.length > 0) {
      chunks.push(current);
      current = codePointChar;
      currentBytes = charBytes;
    } else {
      current += codePointChar;
      currentBytes += charBytes;
    }
  }

  if (current.length > 0) {
    chunks.push(current);
  }
  return chunks;
}

export function createRuleId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `rule_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function normalizeTrigger(trigger: string): string {
  return trigger.trim();
}

export function validateRuleInput(input: RuleInput): string | null {
  const trigger = normalizeTrigger(input.trigger);
  if (!trigger || input.replacement.length === 0) {
    return 'empty';
  }
  if (/\s/.test(trigger)) {
    return 'whitespace';
  }
  return null;
}

export async function getSettings(): Promise<Settings> {
  const data = await chrome.storage.sync.get(SETTINGS_KEY);
  const stored = data[SETTINGS_KEY] as Partial<Settings> | undefined;
  if (!stored) {
    return { ...DEFAULT_SETTINGS, sitePatterns: [] };
  }
  return {
    enabled: typeof stored.enabled === 'boolean' ? stored.enabled : DEFAULT_SETTINGS.enabled,
    backspaceUndo:
      typeof stored.backspaceUndo === 'boolean'
        ? stored.backspaceUndo
        : DEFAULT_SETTINGS.backspaceUndo,
    autoCapitalize:
      typeof stored.autoCapitalize === 'boolean'
        ? stored.autoCapitalize
        : DEFAULT_SETTINGS.autoCapitalize,
    siteFilterMode:
      stored.siteFilterMode === 'whitelist' ? 'whitelist' : 'blacklist',
    sitePatterns: Array.isArray(stored.sitePatterns)
      ? stored.sitePatterns.filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
      : [],
  };
}

export async function saveSettings(partial: Partial<Settings>): Promise<Settings> {
  const current = await getSettings();
  const merged: Settings = {
    ...current,
    ...partial,
  };
  await chrome.storage.sync.set({ [SETTINGS_KEY]: merged });
  return merged;
}

async function getRulesMeta(): Promise<RulesMeta | null> {
  const data = await chrome.storage.sync.get(RULES_META_KEY);
  const meta = data[RULES_META_KEY] as RulesMeta | undefined;
  if (!meta || (meta.backend !== 'sync' && meta.backend !== 'local')) {
    return null;
  }
  return meta;
}

export async function getRules(): Promise<Rule[]> {
  const meta = await getRulesMeta();

  if (!meta) {
    // Check if local fallback already holds rules (e.g. if sync was cleared)
    const localData = await chrome.storage.local.get(RULES_LOCAL_KEY);
    if (Array.isArray(localData[RULES_LOCAL_KEY])) {
      return sanitizeRules(localData[RULES_LOCAL_KEY]);
    }
    return [];
  }

  if (meta.backend === 'local') {
    const localData = await chrome.storage.local.get(RULES_LOCAL_KEY);
    return Array.isArray(localData[RULES_LOCAL_KEY]) ? sanitizeRules(localData[RULES_LOCAL_KEY]) : [];
  }

  if (meta.chunkCount <= 0) {
    return [];
  }

  const chunkKeys = Array.from({ length: meta.chunkCount }, (_, i) => `${RULES_SYNC_PREFIX}${i}`);
  const chunkObj = await chrome.storage.sync.get(chunkKeys);
  let combined = '';
  for (const key of chunkKeys) {
    const part = chunkObj[key];
    if (typeof part !== 'string') {
      // Missing chunk -> attempt graceful fallback from local backup if available
      const localBackup = await chrome.storage.local.get(RULES_LOCAL_KEY);
      return Array.isArray(localBackup[RULES_LOCAL_KEY])
        ? sanitizeRules(localBackup[RULES_LOCAL_KEY])
        : [];
    }
    combined += part;
  }

  try {
    const parsed = JSON.parse(combined);
    return Array.isArray(parsed) ? sanitizeRules(parsed) : [];
  } catch {
    return [];
  }
}

function sanitizeRules(raw: unknown[]): Rule[] {
  const valid: Rule[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<Rule>;
    const trigger = typeof obj.trigger === 'string' ? normalizeTrigger(obj.trigger) : '';
    const replacement = typeof obj.replacement === 'string' ? obj.replacement : '';
    if (!trigger || /\s/.test(trigger) || replacement.length === 0) continue;

    valid.push({
      id: typeof obj.id === 'string' && obj.id ? obj.id : createRuleId(),
      trigger,
      replacement,
      group: typeof obj.group === 'string' ? obj.group.trim() : '',
      enabled: typeof obj.enabled === 'boolean' ? obj.enabled : true,
      updatedAt: typeof obj.updatedAt === 'number' ? obj.updatedAt : Date.now(),
    });
  }
  return valid;
}

async function removeOldSyncChunks(fromIndex: number): Promise<void> {
  const allSync = await chrome.storage.sync.get(null);
  const staleKeys = Object.keys(allSync).filter((key) => {
    if (!key.startsWith(RULES_SYNC_PREFIX)) return false;
    const idx = Number.parseInt(key.slice(RULES_SYNC_PREFIX.length), 10);
    return Number.isNaN(idx) || idx >= fromIndex;
  });
  if (staleKeys.length > 0) {
    await chrome.storage.sync.remove(staleKeys);
  }
}

export async function saveRules(rules: Rule[]): Promise<StorageStatus> {
  const cleaned = sanitizeRules(rules);
  const serialized = JSON.stringify(cleaned);
  const byteSize = utf8ByteLength(serialized);
  const now = Date.now();

  if (byteSize <= SYNC_TOTAL_MAX_BYTES) {
    try {
      const chunks = splitStringByUtf8Bytes(serialized, SYNC_CHUNK_MAX_BYTES);
      const payload: Record<string, unknown> = {
        [RULES_META_KEY]: {
          backend: 'sync',
          chunkCount: chunks.length,
          byteSize,
          updatedAt: now,
        } satisfies RulesMeta,
      };
      chunks.forEach((chunk, index) => {
        payload[`${RULES_SYNC_PREFIX}${index}`] = chunk;
      });

      await chrome.storage.sync.set(payload);
      await removeOldSyncChunks(chunks.length);
      // Mirror a local copy for resilience and fast recovery
      await chrome.storage.local.set({ [RULES_LOCAL_KEY]: cleaned });

      return {
        backend: 'sync',
        byteSize,
        maxSyncBytes: SYNC_TOTAL_MAX_BYTES,
      };
    } catch {
      // Quota or sync error -> seamlessly fall through to chrome.storage.local
    }
  }

  // Fallback to chrome.storage.local
  await chrome.storage.local.set({ [RULES_LOCAL_KEY]: cleaned });
  const localMeta: RulesMeta = {
    backend: 'local',
    chunkCount: 0,
    byteSize,
    updatedAt: now,
  };
  await chrome.storage.sync.set({ [RULES_META_KEY]: localMeta });
  await removeOldSyncChunks(0);

  return {
    backend: 'local',
    byteSize,
    maxSyncBytes: SYNC_TOTAL_MAX_BYTES,
  };
}

export async function getStorageStatus(): Promise<StorageStatus> {
  const meta = await getRulesMeta();
  if (meta) {
    return {
      backend: meta.backend,
      byteSize: meta.byteSize,
      maxSyncBytes: SYNC_TOTAL_MAX_BYTES,
    };
  }
  const rules = await getRules();
  const byteSize = utf8ByteLength(JSON.stringify(rules));
  return {
    backend: byteSize <= SYNC_TOTAL_MAX_BYTES ? 'sync' : 'local',
    byteSize,
    maxSyncBytes: SYNC_TOTAL_MAX_BYTES,
  };
}

export async function upsertRule(
  input: RuleInput,
  editingId?: string,
): Promise<{ rule: Rule; updatedExisting: boolean; rules: Rule[] }> {
  const trigger = normalizeTrigger(input.trigger);
  const rules = await getRules();
  const now = Date.now();
  const lowerTrigger = trigger.toLowerCase();

  let targetIndex = -1;
  if (editingId) {
    targetIndex = rules.findIndex((r) => r.id === editingId);
  }
  if (targetIndex === -1) {
    targetIndex = rules.findIndex((r) => r.trigger.toLowerCase() === lowerTrigger);
  }

  let savedRule: Rule;
  let updatedExisting = false;

  if (targetIndex !== -1) {
    updatedExisting = true;
    const prev = rules[targetIndex];
    savedRule = {
      ...prev,
      trigger,
      replacement: input.replacement,
      group: input.group !== undefined ? input.group.trim() : prev.group,
      enabled: input.enabled !== undefined ? input.enabled : prev.enabled,
      updatedAt: now,
    };
    rules[targetIndex] = savedRule;

    // If editingId changed its trigger to collide with another rule, deduplicate the other
    const duplicateIdx = rules.findIndex(
      (r, idx) => idx !== targetIndex && r.trigger.toLowerCase() === lowerTrigger,
    );
    if (duplicateIdx !== -1) {
      rules.splice(duplicateIdx, 1);
    }
  } else {
    savedRule = {
      id: createRuleId(),
      trigger,
      replacement: input.replacement,
      group: (input.group ?? '').trim(),
      enabled: input.enabled ?? true,
      updatedAt: now,
    };
    rules.unshift(savedRule);
  }

  await saveRules(rules);
  return { rule: savedRule, updatedExisting, rules };
}

export async function deleteRule(id: string): Promise<Rule[]> {
  const rules = await getRules();
  const filtered = rules.filter((r) => r.id !== id);
  await saveRules(filtered);
  return filtered;
}

export async function setRuleEnabled(id: string, enabled: boolean): Promise<Rule[]> {
  const rules = await getRules();
  const target = rules.find((r) => r.id === id);
  if (target) {
    target.enabled = enabled;
    target.updatedAt = Date.now();
    await saveRules(rules);
  }
  return rules;
}

export async function getPendingDraft(): Promise<PendingDraft | null> {
  const data = await chrome.storage.local.get(PENDING_DRAFT_KEY);
  const draft = data[PENDING_DRAFT_KEY] as PendingDraft | undefined;
  if (!draft || typeof draft.replacement !== 'string' || !draft.replacement) {
    return null;
  }
  return draft;
}

export async function setPendingDraft(replacement: string): Promise<void> {
  const draft: PendingDraft = {
    replacement,
    createdAt: Date.now(),
  };
  await chrome.storage.local.set({ [PENDING_DRAFT_KEY]: draft });
}

export async function clearPendingDraft(): Promise<void> {
  await chrome.storage.local.remove(PENDING_DRAFT_KEY);
}

export function subscribeToStorageChanges(onChange: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const listener = (
    changes: Record<string, chrome.storage.StorageChange>,
    areaName: string,
  ) => {
    if (areaName !== 'sync' && areaName !== 'local') return;
    const keys = Object.keys(changes);
    if (keys.length === 1 && keys[0] === PENDING_DRAFT_KEY) return;

    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      onChange();
    }, 25);
  };

  chrome.storage.onChanged.addListener(listener);
  return () => {
    if (timer) clearTimeout(timer);
    chrome.storage.onChanged.removeListener(listener);
  };
}
