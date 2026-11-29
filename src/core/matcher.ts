import { OPENING_BOUNDARY_CHARS, WORD_END_DELIMITERS } from '../shared/constants';
import type { Rule } from '../shared/types';
import { applySmartCase } from './smartCase';
import { expandTemplate, type TemplateOptions } from './template';

export type RuleIndex = Map<string, Rule>;

export interface MatchResult {
  rule: Rule;
  typedTrigger: string;
  replaceStartOffset: number;
  insertedText: string;
  cursorRelativeOffset: number;
  originalSegment: string;
}

export function buildRuleIndex(rules: Rule[]): RuleIndex {
  const index: RuleIndex = new Map();
  for (const rule of rules) {
    if (!rule.enabled) continue;
    const key = rule.trigger.trim().toLowerCase();
    if (!key) continue;
    if (!index.has(key)) {
      index.set(key, rule);
    }
  }
  return index;
}

export function isWordEndDelimiter(char: string): boolean {
  return WORD_END_DELIMITERS.has(char);
}

/**
 * Matches the word immediately preceding a typed delimiter (space, Enter, Tab, punctuation).
 * Respects left word boundaries so mid-word suffixes and URL paths never falsely expand.
 */
export function matchWordEnd(
  textBeforeDelimiter: string,
  delimiter: string,
  index: RuleIndex,
  templateOptions: TemplateOptions = {},
): MatchResult | null {
  if (index.size === 0 || !isWordEndDelimiter(delimiter) || !textBeforeDelimiter) {
    return null;
  }

  // Locate start of the token after the last whitespace character
  let tokenStart = textBeforeDelimiter.length;
  while (tokenStart > 0 && !/\s/.test(textBeforeDelimiter[tokenStart - 1])) {
    tokenStart--;
  }

  if (tokenStart >= textBeforeDelimiter.length) {
    return null;
  }

  let candidateStart = tokenStart;
  let matchedRule: Rule | undefined;
  let typedTrigger = '';

  // 1. Check full whitespace-bounded token first (supports triggers like "(c)" or ";mail")
  // 2. Otherwise strip leading opening brackets/quotes (supports typing "(mfg " -> "(Mit freundlichen Grüßen ")
  while (candidateStart < textBeforeDelimiter.length) {
    const candidate = textBeforeDelimiter.slice(candidateStart);
    const rule = index.get(candidate.toLowerCase());
    if (rule) {
      matchedRule = rule;
      typedTrigger = candidate;
      break;
    }

    if (OPENING_BOUNDARY_CHARS.has(textBeforeDelimiter[candidateStart])) {
      candidateStart++;
    } else {
      break;
    }
  }

  if (!matchedRule || !typedTrigger) {
    return null;
  }

  const smartCased = applySmartCase(typedTrigger, matchedRule.replacement);
  const expanded = expandTemplate(smartCased, templateOptions);

  let insertedText: string;
  let cursorRelativeOffset: number;

  if (expanded.hasCursorPlaceholder) {
    // Consume plain space delimiter when {{cursor}} positions the caret inside a snippet
    const consumeSpace = delimiter === ' ' || delimiter === '\u00A0';
    insertedText = consumeSpace ? expanded.text : expanded.text + delimiter;
    cursorRelativeOffset = expanded.cursorOffset ?? insertedText.length;
  } else {
    insertedText = expanded.text + delimiter;
    cursorRelativeOffset = insertedText.length;
  }

  return {
    rule: matchedRule,
    typedTrigger,
    replaceStartOffset: candidateStart,
    insertedText,
    cursorRelativeOffset,
    originalSegment: typedTrigger + delimiter,
  };
}
