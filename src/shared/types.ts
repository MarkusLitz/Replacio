export interface Rule {
  id: string;
  trigger: string;
  replacement: string;
  group: string;
  enabled: boolean;
  updatedAt: number;
}

export interface RuleInput {
  trigger: string;
  replacement: string;
  group?: string;
  enabled?: boolean;
}

export type SiteFilterMode = 'blacklist' | 'whitelist';

export interface Settings {
  enabled: boolean;
  backspaceUndo: boolean;
  autoCapitalize: boolean;
  siteFilterMode: SiteFilterMode;
  sitePatterns: string[];
}

export type StorageBackend = 'sync' | 'local';

export interface RulesMeta {
  backend: StorageBackend;
  chunkCount: number;
  byteSize: number;
  updatedAt: number;
}

export interface StorageStatus {
  backend: StorageBackend;
  byteSize: number;
  maxSyncBytes: number;
}

export interface PendingDraft {
  replacement: string;
  createdAt: number;
}

export type ImportMode = 'merge' | 'replace';

export type SupportedFormat = 'json' | 'csv' | 'plist' | 'ahk';

export interface ImportSummary {
  added: number;
  updated: number;
  skipped: number;
  rules: Rule[];
}
