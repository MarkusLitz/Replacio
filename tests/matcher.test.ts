import { describe, expect, it } from 'vitest';
import { buildRuleIndex, matchWordEnd } from '../src/core/matcher';
import type { Rule } from '../src/shared/types';

const sampleRules: Rule[] = [
  {
    id: '1',
    trigger: 'mfg',
    replacement: 'Mit freundlichen Grüßen',
    group: 'Mail',
    enabled: true,
    updatedAt: 1,
  },
  {
    id: '2',
    trigger: 'in',
    replacement: 'innerhalb',
    group: '',
    enabled: true,
    updatedAt: 1,
  },
  {
    id: '3',
    trigger: '(c)',
    replacement: '©',
    group: 'Symbols',
    enabled: true,
    updatedAt: 1,
  },
  {
    id: '4',
    trigger: 'href',
    replacement: 'href="{{cursor}}"',
    group: 'Code',
    enabled: true,
    updatedAt: 1,
  },
  {
    id: '5',
    trigger: 'off',
    replacement: 'should not trigger',
    group: '',
    enabled: false,
    updatedAt: 1,
  },
];

describe('matcher', () => {
  const index = buildRuleIndex(sampleRules);

  it('matches standalone triggers on space and punctuation delimiters', () => {
    const m1 = matchWordEnd('Hallo, mfg', ' ', index);
    expect(m1).not.toBeNull();
    expect(m1?.insertedText).toBe('Mit freundlichen Grüßen ');
    expect(m1?.replaceStartOffset).toBe(7);

    const m2 = matchWordEnd('MFG', '!', index);
    expect(m2?.insertedText).toBe('MIT FREUNDLICHEN GRÜSSEN!');
  });

  it('never matches mid-word suffixes or URL segments', () => {
    expect(matchWordEnd('Termin', ' ', index)).toBeNull();
    expect(matchWordEnd('https://mfg', '.', index)).toBeNull();
    expect(matchWordEnd('off', ' ', index)).toBeNull();
  });

  it('matches triggers inside opening brackets/quotes and explicit symbol triggers', () => {
    const bracketed = matchWordEnd('(mfg', ')', index);
    expect(bracketed).not.toBeNull();
    expect(bracketed?.replaceStartOffset).toBe(1);
    expect(bracketed?.insertedText).toBe('Mit freundlichen Grüßen)');

    const copyright = matchWordEnd('2026 (c)', ' ', index);
    expect(copyright).not.toBeNull();
    expect(copyright?.insertedText).toBe('© ');
  });

  it('consumes space delimiter when {{cursor}} is present, but preserves punctuation', () => {
    const spaceMatch = matchWordEnd('<a href', ' ', index);
    expect(spaceMatch?.insertedText).toBe('href=""');
    expect(spaceMatch?.cursorRelativeOffset).toBe(6);

    const punctMatch = matchWordEnd('href', ';', index);
    expect(punctMatch?.insertedText).toBe('href="";');
    expect(punctMatch?.cursorRelativeOffset).toBe(6);
  });
});
