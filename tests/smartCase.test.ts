import { describe, expect, it } from 'vitest';
import { applySmartCase, detectCasePattern } from '../src/core/smartCase';

describe('smartCase', () => {
  it('detects lowercase, capitalized, and ALL-CAPS patterns including German umlauts', () => {
    expect(detectCasePattern('mfg')).toBe('lower');
    expect(detectCasePattern('Mfg')).toBe('capitalized');
    expect(detectCasePattern('MFG')).toBe('upper');
    expect(detectCasePattern('ÜB')).toBe('upper');
    expect(detectCasePattern('Üb')).toBe('capitalized');
    // Single-letter uppercase should be treated as capitalized, not ALL-CAPS
    expect(detectCasePattern('I')).toBe('capitalized');
    expect(detectCasePattern('@@')).toBe('lower');
  });

  it('preserves configured rule casing on lowercase triggers', () => {
    expect(applySmartCase('mfg', 'Mit freundlichen Grüßen')).toBe('Mit freundlichen Grüßen');
    expect(applySmartCase('btw', 'by the way')).toBe('by the way');
  });

  it('capitalizes first letter on capitalized triggers while preserving inner casing', () => {
    expect(applySmartCase('Btw', 'by the way')).toBe('By the way');
    expect(applySmartCase('Mfg', 'Mit freundlichen Grüßen')).toBe('Mit freundlichen Grüßen');
    expect(applySmartCase('Iphone', 'iPhone Pro')).toBe('IPhone Pro');
  });

  it('converts entire replacement to uppercase on ALL-CAPS triggers while keeping placeholders intact', () => {
    expect(applySmartCase('BTW', 'by the way')).toBe('BY THE WAY');
    expect(applySmartCase('SIG', 'Hallo {{cursor}} am {{date:YYYY-MM-DD}}')).toBe(
      'HALLO {{cursor}} AM {{date:YYYY-MM-DD}}',
    );
  });
});
