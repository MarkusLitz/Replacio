import type { Rule, RuleInput } from '../shared/types';

export interface ReplacioJsonBundle {
  format: 'replacio';
  version: 1;
  exportedAt: string;
  rules: Array<{
    trigger: string;
    replacement: string;
    group: string;
    enabled: boolean;
  }>;
}

export function exportToJson(rules: Rule[]): string {
  const bundle: ReplacioJsonBundle = {
    format: 'replacio',
    version: 1,
    exportedAt: new Date().toISOString(),
    rules: rules.map((r) => ({
      trigger: r.trigger,
      replacement: r.replacement,
      group: r.group,
      enabled: r.enabled,
    })),
  };
  return JSON.stringify(bundle, null, 2);
}

export function parseJsonRules(content: string): RuleInput[] {
  const trimmed = content.replace(/^\uFEFF/, '').trim();
  if (!trimmed) return [];

  const parsed: unknown = JSON.parse(trimmed);

  // 1. Replacio bundle or object containing `rules` array
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.rules)) {
      return extractRuleArray(obj.rules);
    }

    // 2. Flat key-value map: { "teh": "the", "mfg": "Mit freundlichen Grüßen" }
    const entries: RuleInput[] = [];
    for (const [key, val] of Object.entries(obj)) {
      if (typeof val === 'string') {
        entries.push({ trigger: key, replacement: val });
      }
    }
    return entries;
  }

  // 3. Direct array of rule objects
  if (Array.isArray(parsed)) {
    return extractRuleArray(parsed);
  }

  throw new Error('Unbekannte JSON-Struktur / Unsupported JSON structure');
}

function extractRuleArray(arr: unknown[]): RuleInput[] {
  const result: RuleInput[] = [];
  for (const item of arr) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const trigger =
      typeof rec.trigger === 'string'
        ? rec.trigger
        : typeof rec.shortcut === 'string'
          ? rec.shortcut
          : '';
    const replacement =
      typeof rec.replacement === 'string'
        ? rec.replacement
        : typeof rec.phrase === 'string'
          ? rec.phrase
          : '';
    if (!trigger && !replacement) continue;

    result.push({
      trigger,
      replacement,
      group: typeof rec.group === 'string' ? rec.group : '',
      enabled: typeof rec.enabled === 'boolean' ? rec.enabled : true,
    });
  }
  return result;
}
