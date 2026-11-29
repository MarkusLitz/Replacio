import type { Rule, RuleInput } from '../shared/types';

function escapeCsvField(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function exportToCsv(rules: Rule[]): string {
  const lines = ['trigger,replacement,group,enabled'];
  for (const rule of rules) {
    lines.push(
      [
        escapeCsvField(rule.trigger),
        escapeCsvField(rule.replacement),
        escapeCsvField(rule.group),
        rule.enabled ? 'true' : 'false',
      ].join(','),
    );
  }
  return lines.join('\n');
}

function detectDelimiter(text: string): string {
  const firstLineEnd = text.indexOf('\n');
  const firstLine = firstLineEnd === -1 ? text : text.slice(0, firstLineEnd);
  if (!firstLine.includes(',') && firstLine.includes(';')) {
    return ';';
  }
  return ',';
}

export function parseCsvRows(rawContent: string, delimiter = ','): string[][] {
  const content = rawContent.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < content.length; i++) {
    const ch = content[i];

    if (inQuotes) {
      if (ch === '"') {
        if (content[i + 1] === '"') {
          currentField += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"' && currentField.length === 0) {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentField);
      currentField = '';
    } else if (ch === '\r') {
      if (content[i + 1] === '\n') {
        i++;
      }
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else if (ch === '\n') {
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }

  return rows;
}

export function parseCsvRules(content: string): RuleInput[] {
  const trimmed = content.replace(/^\uFEFF/, '').trim();
  if (!trimmed) return [];

  const delimiter = detectDelimiter(trimmed);
  const rows = parseCsvRows(trimmed, delimiter);
  if (rows.length === 0) return [];

  let startIndex = 0;
  const header = rows[0].map((col) => col.trim().toLowerCase());
  if (
    header.length >= 2 &&
    (header[0] === 'trigger' || header[0] === 'shortcut' || header[0] === 'kürzel') &&
    (header[1] === 'replacement' || header[1] === 'phrase' || header[1] === 'ersetzung')
  ) {
    startIndex = 1;
  }

  const results: RuleInput[] = [];
  for (let i = startIndex; i < rows.length; i++) {
    const row = rows[i];
    if (row.length < 2) continue;
    const trigger = row[0].trim();
    const replacement = row[1];
    if (!trigger && !replacement) continue;

    const group = row[2] ? row[2].trim() : '';
    const enabledRaw = row[3] ? row[3].trim().toLowerCase() : 'true';
    const enabled = enabledRaw !== 'false' && enabledRaw !== '0' && enabledRaw !== 'no';

    results.push({ trigger, replacement, group, enabled });
  }

  return results;
}
