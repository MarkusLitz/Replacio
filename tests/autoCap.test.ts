import { describe, expect, it } from 'vitest';
import { matchAutoCapitalize } from '../src/core/autoCap';

describe('autoCap', () => {
  it('capitalizes lowercase letters after sentence-ending . ! ? and whitespace', () => {
    expect(matchAutoCapitalize('Das klappt. ', 'd')).toBe('D');
    expect(matchAutoCapitalize('Wirklich? ', 'j')).toBe('J');
    expect(matchAutoCapitalize('Super!\n', 'ü')).toBe('Ü');
    expect(matchAutoCapitalize('Er sagte. "', 'h')).toBe('H');
  });

  it('ignores dots without trailing whitespace (e.g. domains/decimals) and non-lowercase inputs', () => {
    expect(matchAutoCapitalize('example.', 'c')).toBeNull();
    expect(matchAutoCapitalize('Hallo ', 'w')).toBeNull();
    expect(matchAutoCapitalize('Satz. ', 'W')).toBeNull();
    expect(matchAutoCapitalize('Satz. ', '5')).toBeNull();
    expect(matchAutoCapitalize('Satz. ', 'ß')).toBeNull();
  });
});
