import { describe, expect, it } from 'vitest';
import { expandTemplate } from '../src/core/template';

describe('template expansion', () => {
  const fixedDate = new Date(2026, 10, 29, 14, 5, 9); // 2026-11-29 14:05:09

  it('expands date, time, and datetime for German and English locales', () => {
    expect(expandTemplate('Heute: {{date}}', { now: fixedDate, locale: 'de-DE' }).text).toBe(
      'Heute: 29.11.2026',
    );
    expect(expandTemplate('Today: {{date}}', { now: fixedDate, locale: 'en-US' }).text).toBe(
      'Today: 2026-11-29',
    );
    expect(expandTemplate('Um {{time}} Uhr', { now: fixedDate, locale: 'de' }).text).toBe(
      'Um 14:05 Uhr',
    );
    expect(expandTemplate('{{datetime}}', { now: fixedDate, locale: 'de' }).text).toBe(
      '29.11.2026 14:05',
    );
  });

  it('supports custom date/time format tokens', () => {
    const res = expandTemplate('Ref-{{date:YYYYMM}}-{{time:HHmmss}}', {
      now: fixedDate,
    });
    expect(res.text).toBe('Ref-202611-140509');
  });

  it('calculates exact cursor offset and strips {{cursor}} marker', () => {
    const res = expandTemplate('<a href="{{cursor}}">Link</a>', { now: fixedDate });
    expect(res.text).toBe('<a href="">Link</a>');
    expect(res.hasCursorPlaceholder).toBe(true);
    expect(res.cursorOffset).toBe(9);
  });
});
