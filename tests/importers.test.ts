import { describe, expect, it } from 'vitest';
import {
  detectFormat,
  mergeImportedRules,
  parseRulesByFormat,
  serializeRules,
} from '../src/importers';
import type { Rule } from '../src/shared/types';

const sampleRules: Rule[] = [
  {
    id: 'r1',
    trigger: 'mfg',
    replacement: 'Mit freundlichen Grüßen',
    group: 'Mail',
    enabled: true,
    updatedAt: 100,
  },
  {
    id: 'r2',
    trigger: 'sig',
    replacement: 'Viele Grüße,\nMarkus & Team',
    group: 'Mail',
    enabled: true,
    updatedAt: 100,
  },
];

describe('importers & exporters', () => {
  it('roundtrips JSON and parses flat key-value JSON dictionaries', () => {
    const { content } = serializeRules(sampleRules, 'json');
    expect(detectFormat('backup.json', content)).toBe('json');
    const parsed = parseRulesByFormat(content, 'json');
    expect(parsed).toHaveLength(2);
    expect(parsed[1].replacement).toBe('Viele Grüße,\nMarkus & Team');

    const flat = parseRulesByFormat('{"teh": "the", "adn": "and"}', 'json');
    expect(flat).toEqual([
      { trigger: 'teh', replacement: 'the' },
      { trigger: 'adn', replacement: 'and' },
    ]);
  });

  it('roundtrips RFC-4180 CSV with multiline values, quotes, and semicolon CSVs', () => {
    const rulesWithQuotes: Rule[] = [
      ...sampleRules,
      {
        id: 'r3',
        trigger: 'q',
        replacement: 'Er sagte: "Hallo, Welt!"',
        group: 'Quotes',
        enabled: false,
        updatedAt: 100,
      },
    ];
    const { content } = serializeRules(rulesWithQuotes, 'csv');
    const parsed = parseRulesByFormat(content, 'csv');
    expect(parsed).toHaveLength(3);
    expect(parsed[1].replacement).toBe('Viele Grüße,\nMarkus & Team');
    expect(parsed[2].replacement).toBe('Er sagte: "Hallo, Welt!"');
    expect(parsed[2].enabled).toBe(false);

    const semicolonCsv = 'trigger;replacement\nlg;Liebe Grüße';
    expect(parseRulesByFormat(semicolonCsv, 'csv')).toEqual([
      { trigger: 'lg', replacement: 'Liebe Grüße', group: '', enabled: true },
    ]);
  });

  it('roundtrips macOS .plist XML including entities and legacy replace/with keys', () => {
    const { content } = serializeRules(sampleRules, 'plist');
    expect(detectFormat('Text Substitutions.plist', content)).toBe('plist');
    const parsed = parseRulesByFormat(content, 'plist');
    expect(parsed).toHaveLength(2);
    expect(parsed[1].replacement).toBe('Viele Grüße,\nMarkus & Team');

    const legacyPlist = `<?xml version="1.0" encoding="UTF-8"?>
      <plist version="1.0"><array><dict>
        <key>replace</key><string>omw</string>
        <key>with</key><string>On my way!</string>
      </dict></array></plist>`;
    expect(parseRulesByFormat(legacyPlist, 'plist')[0]).toMatchObject({
      trigger: 'omw',
      replacement: 'On my way!',
    });
  });

  it('roundtrips AutoHotkey .ahk single-line and multiline hotstrings', () => {
    const { content } = serializeRules(sampleRules, 'ahk');
    expect(detectFormat('hotstrings.ahk', content)).toBe('ahk');
    const parsed = parseRulesByFormat(content, 'ahk');
    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toMatchObject({ trigger: 'mfg', replacement: 'Mit freundlichen Grüßen' });
    expect(parsed[1]).toMatchObject({ trigger: 'sig', replacement: 'Viele Grüße,\nMarkus & Team' });

    const customAhk = `
      ; Comment line
      :O:btw::by the way ; inline comment
      ::nl::Zeile 1\`nZeile 2
    `;
    const parsedCustom = parseRulesByFormat(customAhk, 'ahk');
    expect(parsedCustom).toHaveLength(2);
    expect(parsedCustom[0].replacement).toBe('by the way');
    expect(parsedCustom[1].replacement).toBe('Zeile 1\nZeile 2');
  });

  it('merges and replaces rules while skipping invalid whitespace triggers', () => {
    const incoming = [
      { trigger: 'mfg', replacement: 'Mit freundlichen Grüßen!' },
      { trigger: 'neu', replacement: 'Neuer Text' },
      { trigger: 'bad trigger', replacement: 'Invalid' },
    ];

    const merged = mergeImportedRules(sampleRules, incoming, 'merge');
    expect(merged.added).toBe(1);
    expect(merged.updated).toBe(1);
    expect(merged.skipped).toBe(1);
    expect(merged.rules).toHaveLength(3);

    const replaced = mergeImportedRules(sampleRules, incoming, 'replace');
    expect(replaced.added).toBe(2);
    expect(replaced.skipped).toBe(1);
    expect(replaced.rules).toHaveLength(2);
  });
});
