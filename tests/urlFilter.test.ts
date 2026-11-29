import { describe, expect, it } from 'vitest';
import {
  isUrlAllowed,
  matchesSitePattern,
  toggleHostnameInSettings,
} from '../src/shared/urlFilter';
import type { Settings } from '../src/shared/types';

describe('urlFilter', () => {
  it('matches domains, subdomains, wildcard hosts, and path wildcards', () => {
    expect(matchesSitePattern('https://github.com/user/repo', 'github.com')).toBe(true);
    expect(matchesSitePattern('https://gist.github.com/', 'github.com')).toBe(true);
    expect(matchesSitePattern('https://mygithub.com/', 'github.com')).toBe(false);

    expect(matchesSitePattern('https://online.bank.de/login', '*.bank.de')).toBe(true);
    expect(matchesSitePattern('https://bank.de/', '*.bank.de')).toBe(true);

    expect(
      matchesSitePattern(
        'https://docs.google.com/spreadsheets/d/123',
        'docs.google.com/spreadsheets/*',
      ),
    ).toBe(true);
    expect(
      matchesSitePattern(
        'https://docs.google.com/document/d/123',
        'docs.google.com/spreadsheets/*',
      ),
    ).toBe(false);
  });

  it('evaluates blacklist and whitelist modes and rejects chrome:// pages', () => {
    const blacklistSettings = {
      siteFilterMode: 'blacklist' as const,
      sitePatterns: ['github.com'],
    };
    expect(isUrlAllowed('https://example.org', blacklistSettings)).toBe(true);
    expect(isUrlAllowed('https://github.com/issues', blacklistSettings)).toBe(false);
    expect(isUrlAllowed('chrome://extensions', blacklistSettings)).toBe(false);

    const whitelistSettings = {
      siteFilterMode: 'whitelist' as const,
      sitePatterns: ['mail.google.com'],
    };
    expect(isUrlAllowed('https://mail.google.com/mail/u/0/', whitelistSettings)).toBe(true);
    expect(isUrlAllowed('https://example.org', whitelistSettings)).toBe(false);
  });

  it('toggles hostnames cleanly in both blacklist and whitelist modes', () => {
    const base: Settings = {
      enabled: true,
      backspaceUndo: true,
      autoCapitalize: false,
      siteFilterMode: 'blacklist',
      sitePatterns: [],
    };

    const muted = toggleHostnameInSettings('example.com', base);
    expect(isUrlAllowed('https://example.com/', muted)).toBe(false);

    const reenabled = toggleHostnameInSettings('example.com', muted);
    expect(isUrlAllowed('https://example.com/', reenabled)).toBe(true);

    const whiteBase: Settings = { ...base, siteFilterMode: 'whitelist' };
    const whiteEnabled = toggleHostnameInSettings('notion.so', whiteBase);
    expect(isUrlAllowed('https://notion.so/page', whiteEnabled)).toBe(true);
  });
});
