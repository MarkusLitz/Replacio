import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const rootDir = resolve(__dirname, '..');

describe('Chrome Web Store manifest & locale limits', () => {
  it('has a valid Manifest V3 file', () => {
    const manifest = JSON.parse(
      readFileSync(resolve(rootDir, 'public/manifest.json'), 'utf8'),
    ) as { manifest_version: number; name: string; description: string };

    expect(manifest.manifest_version).toBe(3);
    expect(manifest.name).toBe('__MSG_extName__');
    expect(manifest.description).toBe('__MSG_extDescription__');
  });

  it('keeps extName <= 45 chars and extDescription <= 132 chars in every locale', () => {
    const localesDir = resolve(rootDir, 'public/_locales');
    const locales = readdirSync(localesDir);
    expect(locales.length).toBeGreaterThanOrEqual(2);

    for (const locale of locales) {
      const messages = JSON.parse(
        readFileSync(resolve(localesDir, locale, 'messages.json'), 'utf8'),
      ) as Record<string, { message: string }>;

      expect(messages.extName.message.length, `${locale} extName`).toBeLessThanOrEqual(45);
      expect(messages.extDescription.message.length, `${locale} extDescription`).toBeLessThanOrEqual(
        132,
      );
    }
  });
});
