import type { Settings } from './types';

export const DEFAULT_SETTINGS: Settings = {
  enabled: true,
  backspaceUndo: true,
  autoCapitalize: false,
  siteFilterMode: 'blacklist',
  sitePatterns: [],
};

export const SETTINGS_KEY = 'replacio_settings';
export const RULES_META_KEY = 'replacio_rules_meta';
export const RULES_SYNC_PREFIX = 'replacio_rules_chunk_';
export const RULES_LOCAL_KEY = 'replacio_rules_local';
export const PENDING_DRAFT_KEY = 'replacio_pending_draft';

// Chrome sync limits: 8,192 bytes per item, 102,400 bytes total.
// Keep comfortable safety margins for JSON wrapper + key names + settings.
export const SYNC_CHUNK_MAX_BYTES = 7000;
export const SYNC_TOTAL_MAX_BYTES = 88000;

export const CONTEXT_MENU_ADD_SELECTION_ID = 'replacio-add-selection';
export const COMMAND_TOGGLE_GLOBAL_PAUSE = 'toggle-global-pause';

export const WORD_END_DELIMITERS = new Set<string>([
  ' ',
  '\u00A0',
  '\t',
  '\n',
  '.',
  ',',
  ';',
  ':',
  '!',
  '?',
  ')',
  ']',
  '}',
  '"',
  "'",
  '»',
  '›',
  '”',
  '’',
  '…',
]);

export const OPENING_BOUNDARY_CHARS = new Set<string>([
  '(',
  '[',
  '{',
  '"',
  "'",
  '«',
  '‹',
  '„',
  '“',
  '‘',
]);
