import type { Rule, RuleInput } from '../shared/types';

function escapeAhkInline(text: string): string {
  return text
    .replace(/`/g, '``')
    .replace(/\t/g, '`t');
}

function unescapeAhkString(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '`' && i + 1 < text.length) {
      const next = text[i + 1];
      if (next === 'n') out += '\n';
      else if (next === 'r') out += '';
      else if (next === 't') out += '\t';
      else if (next === '`') out += '`';
      else out += next;
      i++;
    } else {
      out += text[i];
    }
  }
  return out
    .replace(/\{Enter\}/gi, '\n')
    .replace(/\{Tab\}/gi, '\t');
}

export function exportToAhk(rules: Rule[]): string {
  const lines: string[] = [
    '; Replacio AutoHotkey Export',
    '#SingleInstance Force',
    '',
  ];

  for (const rule of rules) {
    if (!rule.enabled) continue;

    if (rule.replacement.includes('\n')) {
      lines.push(`::${rule.trigger}::`);
      lines.push('(');
      lines.push(rule.replacement.replace(/\r\n/g, '\n'));
      lines.push(')');
      lines.push('');
    } else {
      lines.push(`::${rule.trigger}::${escapeAhkInline(rule.replacement)}`);
    }
  }

  return lines.join('\n') + '\n';
}

const HOTSTRING_LINE_REGEX = /^:([^:]*):(.+?)::(.*)$/;

export function parseAhkRules(content: string): RuleInput[] {
  const normalized = content.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const results: RuleInput[] = [];

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    const trimmedStart = rawLine.trimStart();
    if (!trimmed || trimmed.startsWith(';')) {
      continue;
    }

    const match = HOTSTRING_LINE_REGEX.exec(trimmedStart);
    if (!match) {
      continue;
    }

    const trigger = unescapeAhkString(match[2].trim());
    const inlineTail = match[3];

    // Check for multi-line continuation block `(\n ... \n)`
    if (inlineTail.trim() === '') {
      let nextIdx = i + 1;
      while (nextIdx < lines.length && lines[nextIdx].trim() === '') {
        nextIdx++;
      }

      if (nextIdx < lines.length && /^\(\s*/.test(lines[nextIdx].trim())) {
        const blockLines: string[] = [];
        let cursor = nextIdx + 1;
        while (cursor < lines.length && !/^\)\s*$/.test(lines[cursor].trim())) {
          blockLines.push(lines[cursor]);
          cursor++;
        }
        i = cursor;
        results.push({
          trigger,
          replacement: unescapeAhkString(blockLines.join('\n')),
          group: 'AutoHotkey',
          enabled: true,
        });
      }
      continue;
    }

    // Strip trailing inline comment (` ; comment`) unless escaped with backtick
    const cleanedInline = stripAhkInlineComment(inlineTail);
    results.push({
      trigger,
      replacement: unescapeAhkString(cleanedInline),
      group: 'AutoHotkey',
      enabled: true,
    });
  }

  return results;
}

function stripAhkInlineComment(value: string): string {
  for (let i = 1; i < value.length; i++) {
    if (value[i] === ';' && /\s/.test(value[i - 1]) && value[i - 1] !== '`') {
      return value.slice(0, i).trimEnd();
    }
  }
  return value;
}
