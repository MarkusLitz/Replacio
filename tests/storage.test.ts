import { beforeEach, describe, expect, it } from 'vitest';
import {
  deleteRule,
  getRules,
  getStorageStatus,
  saveRules,
  upsertRule,
} from '../src/shared/storage';
import type { Rule } from '../src/shared/types';

function installChromeStorageMock() {
  const syncStore: Record<string, unknown> = {};
  const localStore: Record<string, unknown> = {};

  const makeArea = (backing: Record<string, unknown>) => ({
    get: async (keys: string | string[] | null) => {
      if (keys === null) return { ...backing };
      if (typeof keys === 'string') {
        return keys in backing ? { [keys]: backing[keys] } : {};
      }
      const out: Record<string, unknown> = {};
      for (const k of keys) {
        if (k in backing) out[k] = backing[k];
      }
      return out;
    },
    set: async (items: Record<string, unknown>) => {
      Object.assign(backing, items);
    },
    remove: async (keys: string | string[]) => {
      const list = Array.isArray(keys) ? keys : [keys];
      for (const k of list) delete backing[k];
    },
  });

  (globalThis as unknown as { chrome: unknown }).chrome = {
    storage: {
      sync: makeArea(syncStore),
      local: makeArea(localStore),
      onChanged: {
        addListener: () => {},
        removeListener: () => {},
      },
    },
  };

  return { syncStore, localStore };
}

describe('hybrid storage', () => {
  let stores: ReturnType<typeof installChromeStorageMock>;

  beforeEach(() => {
    stores = installChromeStorageMock();
  });

  it('chunks medium rule lists across multiple sync keys without corrupting UTF-8', async () => {
    const mediumRules: Rule[] = Array.from({ length: 120 }, (_, i) => ({
      id: `id_${i}`,
      trigger: `k${i}`,
      replacement: `Größe & Ähnliches 🚀 Nummer ${i} – `.repeat(3),
      group: 'Test',
      enabled: true,
      updatedAt: 1,
    }));

    const status = await saveRules(mediumRules);
    expect(status.backend).toBe('sync');
    expect(Object.keys(stores.syncStore).filter((k) => k.startsWith('replacio_rules_chunk_')).length).toBeGreaterThan(1);

    const loaded = await getRules();
    expect(loaded).toHaveLength(120);
    expect(loaded[42].replacement).toContain('Größe & Ähnliches 🚀');
  });

  it('automatically falls back to chrome.storage.local when exceeding 88 KB and switches back when shrunk', async () => {
    const hugeRules: Rule[] = Array.from({ length: 900 }, (_, i) => ({
      id: `huge_${i}`,
      trigger: `t${i}`,
      replacement: `Sehr langer Textbaustein mit Umlauten äöüß für Eintrag ${i} `.repeat(3),
      group: 'Bulk',
      enabled: true,
      updatedAt: 1,
    }));

    const fallbackStatus = await saveRules(hugeRules);
    expect(fallbackStatus.backend).toBe('local');
    expect(Object.keys(stores.syncStore).filter((k) => k.startsWith('replacio_rules_chunk_'))).toHaveLength(0);

    const loadedHuge = await getRules();
    expect(loadedHuge).toHaveLength(900);

    // Shrink back below sync quota
    const smallStatus = await saveRules(hugeRules.slice(0, 5));
    expect(smallStatus.backend).toBe('sync');
    expect((await getStorageStatus()).backend).toBe('sync');
    expect(await getRules()).toHaveLength(5);
  });

  it('upserts and deletes rules cleanly', async () => {
    const r1 = await upsertRule({ trigger: 'mfg', replacement: 'Mit freundlichen Grüßen' });
    expect(r1.updatedExisting).toBe(false);

    const r2 = await upsertRule({ trigger: 'MFG', replacement: 'Mit besten Grüßen' });
    expect(r2.updatedExisting).toBe(true);
    expect(r2.rules).toHaveLength(1);
    expect(r2.rules[0].replacement).toBe('Mit besten Grüßen');

    const remaining = await deleteRule(r2.rule.id);
    expect(remaining).toHaveLength(0);
  });
});
