export interface TemplateOptions {
  now?: Date;
  locale?: string;
}

export interface ExpandedTemplate {
  text: string;
  cursorOffset: number | null;
  hasCursorPlaceholder: boolean;
}

const PLACEHOLDER_REGEX = /\{\{\s*(cursor|date|time|datetime)(?::([^{}]+))?\s*\}\}/gi;

function pad2(num: number): string {
  return String(num).padStart(2, '0');
}

export function formatDatePattern(date: Date, pattern: string): string {
  const tokens: Record<string, string> = {
    YYYY: String(date.getFullYear()),
    YY: String(date.getFullYear()).slice(-2),
    MM: pad2(date.getMonth() + 1),
    DD: pad2(date.getDate()),
    HH: pad2(date.getHours()),
    mm: pad2(date.getMinutes()),
    ss: pad2(date.getSeconds()),
  };

  return pattern.replace(/YYYY|YY|MM|DD|HH|mm|ss/g, (token) => tokens[token] ?? token);
}

function defaultDatePattern(locale?: string): string {
  const lang = (locale ?? 'de').toLowerCase();
  return lang.startsWith('de') ? 'DD.MM.YYYY' : 'YYYY-MM-DD';
}

export function expandTemplate(rawText: string, options: TemplateOptions = {}): ExpandedTemplate {
  const now = options.now ?? new Date();
  const baseDateFmt = defaultDatePattern(options.locale);

  let output = '';
  let lastIndex = 0;
  let cursorOffset: number | null = null;

  PLACEHOLDER_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = PLACEHOLDER_REGEX.exec(rawText)) !== null) {
    output += rawText.slice(lastIndex, match.index);
    const kind = match[1].toLowerCase();
    const customFmt = match[2]?.trim();

    if (kind === 'cursor') {
      if (cursorOffset === null) {
        cursorOffset = output.length;
      }
    } else if (kind === 'date') {
      output += formatDatePattern(now, customFmt || baseDateFmt);
    } else if (kind === 'time') {
      output += formatDatePattern(now, customFmt || 'HH:mm');
    } else if (kind === 'datetime') {
      output += formatDatePattern(now, customFmt || `${baseDateFmt} HH:mm`);
    }

    lastIndex = match.index + match[0].length;
  }

  output += rawText.slice(lastIndex);

  return {
    text: output,
    cursorOffset,
    hasCursorPlaceholder: cursorOffset !== null,
  };
}
