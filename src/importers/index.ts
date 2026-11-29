import { createRuleId, normalizeTrigger, validateRuleInput } from '../shared/storage';
import type {
  ImportMode,
  ImportSummary,
  Rule,
  RuleInput,
  SupportedFormat,
} from '../shared/types';
import { exportToAhk, parseAhkRules } from './ahkFormat';
import { exportToCsv, parseCsvRules } from './csvFormat';
import { exportToJson, parseJsonRules } from './jsonFormat';
import { exportToPlist, parsePlistRules } from './plistFormat';

export function detectFormat(filename: string, content: string): SupportedFormat {
  const lowerName = filename.trim().toLowerCase();
  if (lowerName.endsWith('.json')) return 'json';
  if (lowerName.endsWith('.csv')) return 'csv';
  if (lowerName.endsWith('.plist') || lowerName.endsWith('.xml')) return 'plist';
  if (lowerName.endsWith('.ahk')) return 'ahk';

  const sample = content.replace(/^\uFEFF/, '').trimStart();
  if (sample.startsWith('{') || sample.startsWith('[')) return 'json';
  if (sample.startsWith('<?xml') || sample.includes('<plist')) return 'plist';
  if (/^\s*:[^:\r\n]*:[^:\r\n]+::/m.test(sample)) return 'ahk';
  return 'csv';
}

export function parseRulesByFormat(content: string, format: SupportedFormat): RuleInput[] {
  switch (format) {
    case 'json':
      return parseJsonRules(content);
    case 'csv':
      return parseCsvRules(content);
    case 'plist':
      return parsePlistRules(content);
    case 'ahk':
      return parseAhkRules(content);
  }
}

export function mergeImportedRules(
  existingRules: Rule[],
  incoming: RuleInput[],
  mode: ImportMode,
): ImportSummary {
  const now = Date.now();
  let added = 0;
  let updated = 0;
  let skipped = 0;

  const working: Rule[] = mode === 'replace' ? [] : existingRules.map((r) => ({ ...r }));
  const indexByTrigger = new Map<string, number>();
  working.forEach((rule, idx) => {
    indexByTrigger.set(rule.trigger.toLowerCase(), idx);
  });

  for (const raw of incoming) {
    if (validateRuleInput(raw) !== null) {
      skipped++;
      continue;
    }

    const trigger = normalizeTrigger(raw.trigger);
    const key = trigger.toLowerCase();
    const existingIdx = indexByTrigger.get(key);

    if (existingIdx !== undefined) {
      const prev = working[existingIdx];
      working[existingIdx] = {
        ...prev,
        trigger,
        replacement: raw.replacement,
        group: raw.group !== undefined && raw.group.trim() ? raw.group.trim() : prev.group,
        enabled: raw.enabled ?? prev.enabled,
        updatedAt: now,
      };
      if (mode === 'merge') {
        updated++;
      }
    } else {
      const created: Rule = {
        id: createRuleId(),
        trigger,
        replacement: raw.replacement,
        group: (raw.group ?? '').trim(),
        enabled: raw.enabled ?? true,
        updatedAt: now,
      };
      indexByTrigger.set(key, working.length);
      working.push(created);
      added++;
    }
  }

  return {
    added,
    updated,
    skipped,
    rules: working,
  };
}

export function serializeRules(
  rules: Rule[],
  format: SupportedFormat,
): { content: string; mimeType: string; extension: string } {
  switch (format) {
    case 'json':
      return {
        content: exportToJson(rules),
        mimeType: 'application/json;charset=utf-8',
        extension: 'json',
      };
    case 'csv':
      return {
        content: exportToCsv(rules),
        mimeType: 'text/csv;charset=utf-8',
        extension: 'csv',
      };
    case 'plist':
      return {
        content: exportToPlist(rules),
        mimeType: 'application/x-plist;charset=utf-8',
        extension: 'plist',
      };
    case 'ahk':
      return {
        content: exportToAhk(rules),
        mimeType: 'text/plain;charset=utf-8',
        extension: 'ahk',
      };
  }
}
