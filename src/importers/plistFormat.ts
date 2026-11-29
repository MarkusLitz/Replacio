import type { Rule, RuleInput } from '../shared/types';

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function unescapeXml(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number.parseInt(dec, 10)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&amp;/g, '&');
}

export function exportToPlist(rules: Rule[]): string {
  const dictEntries = rules
    .filter((r) => r.enabled)
    .map(
      (rule) => `  <dict>
    <key>phrase</key>
    <string>${escapeXml(rule.replacement)}</string>
    <key>shortcut</key>
    <string>${escapeXml(rule.trigger)}</string>
  </dict>`,
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<array>
${dictEntries}
</array>
</plist>
`;
}

export function parsePlistRules(content: string): RuleInput[] {
  const cleaned = content.replace(/^\uFEFF/, '').trim();
  if (!cleaned) return [];

  if (!cleaned.includes('<plist') && !cleaned.includes('<dict>')) {
    throw new Error('Ungültige macOS .plist-Datei / Invalid .plist XML');
  }

  const results: RuleInput[] = [];
  const dictRegex = /<dict\b[^>]*>([\s\S]*?)<\/dict>/gi;
  let dictMatch: RegExpExecArray | null;

  while ((dictMatch = dictRegex.exec(cleaned)) !== null) {
    const body = dictMatch[1];
    const kvMap = new Map<string, string>();

    const pairRegex = /<key\b[^>]*>([\s\S]*?)<\/key>\s*<(string|integer|true|false)\b[^>]*>([\s\S]*?)<\/\2>|<key\b[^>]*>([\s\S]*?)<\/key>\s*<(true|false)\s*\/>/gi;
    let pairMatch: RegExpExecArray | null;

    while ((pairMatch = pairRegex.exec(body)) !== null) {
      if (pairMatch[1] !== undefined) {
        const key = unescapeXml(pairMatch[1].trim());
        const val = unescapeXml(pairMatch[3]);
        kvMap.set(key, val);
      } else if (pairMatch[4] !== undefined) {
        const key = unescapeXml(pairMatch[4].trim());
        kvMap.set(key, pairMatch[5].toLowerCase());
      }
    }

    // Standard macOS Text Replacements export uses `shortcut` + `phrase`
    // Legacy NSUserDictionaryReplacementItems uses `replace` + `with`
    const trigger = kvMap.get('shortcut') ?? kvMap.get('replace') ?? '';
    const replacement = kvMap.get('phrase') ?? kvMap.get('with') ?? '';
    const onFlag = kvMap.get('on');
    const enabled = onFlag === undefined ? true : onFlag !== '0' && onFlag !== 'false';

    if (trigger || replacement) {
      results.push({
        trigger,
        replacement,
        group: 'macOS',
        enabled,
      });
    }
  }

  return results;
}
