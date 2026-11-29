export type CasePattern = 'upper' | 'capitalized' | 'lower';

const LETTER_REGEX = /\p{L}/gu;
const SINGLE_LETTER_REGEX = /\p{L}/u;
const PLACEHOLDER_SPLIT_REGEX = /(\{\{[^{}]+\}\})/g;

function isUppercaseLetter(ch: string): boolean {
  return ch === ch.toUpperCase() && ch !== ch.toLowerCase();
}

export function detectCasePattern(typedTrigger: string): CasePattern {
  const letters = typedTrigger.match(LETTER_REGEX);
  if (!letters || letters.length === 0) {
    return 'lower';
  }

  // Require at least 2 letters for ALL-CAPS escalation (so single-letter triggers like "I" don't shout)
  if (
    letters.length >= 2 &&
    letters.every((ch) => ch === ch.toUpperCase()) &&
    letters.some((ch) => ch !== ch.toLowerCase())
  ) {
    return 'upper';
  }

  if (isUppercaseLetter(letters[0])) {
    return 'capitalized';
  }

  return 'lower';
}

/**
 * Applies macOS/AutoHotkey-style Smart Case while leaving `{{...}}` placeholders intact.
 * - ALLCAPS trigger ("MFG") -> uppercase replacement ("MIT FREUNDLICHEN GRÜSSEN")
 * - Capitalized trigger ("Btw") -> ensures first letter of replacement is uppercase ("By the way")
 * - Lowercase trigger ("mfg") -> preserves exact casing configured in the rule ("Mit freundlichen Grüßen")
 */
export function applySmartCase(typedTrigger: string, replacement: string): string {
  const pattern = detectCasePattern(typedTrigger);
  if (pattern === 'lower') {
    return replacement;
  }

  const parts = replacement.split(PLACEHOLDER_SPLIT_REGEX);

  if (pattern === 'upper') {
    return parts
      .map((part) => (part.startsWith('{{') && part.endsWith('}}') ? part : part.toUpperCase()))
      .join('');
  }

  // pattern === 'capitalized': uppercase the very first letter outside placeholders
  let capitalizedFirst = false;
  return parts
    .map((part) => {
      if (capitalizedFirst || (part.startsWith('{{') && part.endsWith('}}'))) {
        return part;
      }
      const match = SINGLE_LETTER_REGEX.exec(part);
      if (!match || match.index === undefined) {
        return part;
      }
      capitalizedFirst = true;
      const idx = match.index;
      const firstChar = match[0];
      return part.slice(0, idx) + firstChar.toUpperCase() + part.slice(idx + firstChar.length);
    })
    .join('');
}
