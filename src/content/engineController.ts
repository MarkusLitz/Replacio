import { matchAutoCapitalize } from '../core/autoCap';
import { buildRuleIndex, isWordEndDelimiter, matchWordEnd, type RuleIndex } from '../core/matcher';
import { getUiLocale } from '../shared/i18n';
import type { Rule, Settings } from '../shared/types';
import { readCaretSnapshot, replaceAroundCaret } from './domAdapter';
import { resolveEditableElement } from './fieldGuard';
import { UndoManager } from './undoManager';

export interface EngineControllerOptions {
  root?: EventTarget;
  isSiteAllowed?: () => boolean;
  getNow?: () => Date;
  locale?: string;
}

const ALLOWED_INPUT_TYPES = new Set([
  'insertText',
  'insertLineBreak',
  'insertParagraph',
]);

export class EngineController {
  private ruleIndex: RuleIndex = new Map();
  private settings: Settings;
  private readonly undoManager = new UndoManager();
  private readonly root: EventTarget;
  private readonly isSiteAllowed: () => boolean;
  private readonly getNow?: () => Date;
  private readonly locale?: string;
  private isMutating = false;

  constructor(
    initialRules: Rule[],
    initialSettings: Settings,
    options: EngineControllerOptions = {},
  ) {
    this.ruleIndex = buildRuleIndex(initialRules);
    this.settings = initialSettings;
    this.root = options.root ?? document;
    this.isSiteAllowed = options.isSiteAllowed ?? (() => true);
    this.getNow = options.getNow;
    this.locale = options.locale;
  }

  public updateState(rules: Rule[], settings: Settings): void {
    this.ruleIndex = buildRuleIndex(rules);
    this.settings = settings;
    if (!settings.enabled) {
      this.undoManager.clear();
    }
  }

  public attach(): () => void {
    const onKeyDown = (e: Event) => this.handleKeyDown(e as KeyboardEvent);
    const onInput = (e: Event) => this.handleInput(e as InputEvent);
    const onPointerDown = () => this.undoManager.clear();
    const onFocusOut = () => this.undoManager.clear();

    this.root.addEventListener('keydown', onKeyDown, true);
    this.root.addEventListener('input', onInput, true);
    this.root.addEventListener('pointerdown', onPointerDown, true);
    this.root.addEventListener('focusout', onFocusOut, true);

    return () => {
      this.root.removeEventListener('keydown', onKeyDown, true);
      this.root.removeEventListener('input', onInput, true);
      this.root.removeEventListener('pointerdown', onPointerDown, true);
      this.root.removeEventListener('focusout', onFocusOut, true);
    };
  }

  private isActive(): boolean {
    return this.settings.enabled && this.isSiteAllowed();
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (this.isMutating || event.isComposing) return;

    // 1. Single-key Backspace Undo right after replacement
    if (
      event.key === 'Backspace' &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      !event.shiftKey &&
      this.settings.backspaceUndo
    ) {
      const pending = this.undoManager.peek();
      if (pending) {
        const target = resolveEditableElement(event);
        if (target === pending.element) {
          const snap = readCaretSnapshot(target);
          const beforePrefix = pending.insertedText.slice(0, pending.cursorRelativeOffset);
          const afterSuffix = pending.insertedText.slice(pending.cursorRelativeOffset);

          if (
            snap &&
            snap.textBefore.endsWith(beforePrefix) &&
            snap.textAfter.startsWith(afterSuffix)
          ) {
            event.preventDefault();
            event.stopPropagation();
            this.undoManager.consume();

            this.isMutating = true;
            try {
              replaceAroundCaret(
                target,
                beforePrefix.length,
                afterSuffix.length,
                pending.originalSegment,
                pending.originalSegment.length,
              );
            } finally {
              this.isMutating = false;
            }
            return;
          }
        }
      }
      this.undoManager.clear();
      return;
    }

    // Ignore pure modifier presses so Shift/CapsLock doesn't clear undo prematurely
    if (
      event.key === 'Shift' ||
      event.key === 'Control' ||
      event.key === 'Alt' ||
      event.key === 'Meta' ||
      event.key === 'CapsLock'
    ) {
      return;
    }

    // Clear Backspace-undo buffer on navigation keys
    if (
      event.key.startsWith('Arrow') ||
      event.key === 'Home' ||
      event.key === 'End' ||
      event.key === 'Escape' ||
      event.key === 'Delete'
    ) {
      this.undoManager.clear();
      return;
    }

    // 2. ContentEditable Enter pre-expansion (before paragraph split or chat submit)
    if (
      event.key === 'Enter' &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      this.isActive()
    ) {
      const target = resolveEditableElement(event);
      if (
        target &&
        !(target instanceof HTMLInputElement) &&
        !(target instanceof HTMLTextAreaElement)
      ) {
        const snap = readCaretSnapshot(target);
        if (snap && snap.textBefore.length > 0) {
          const match = matchWordEnd(snap.textBefore, '\n', this.ruleIndex, {
            now: this.getNow?.(),
            locale: this.locale ?? getUiLocale(),
          });
          if (match) {
            // Strip trailing '\n' because native Enter will handle newline/submit
            const textWithoutTrailingNewline = match.insertedText.endsWith('\n')
              ? match.insertedText.slice(0, -1)
              : match.insertedText;
            const caretOffset = Math.min(
              textWithoutTrailingNewline.length,
              match.cursorRelativeOffset,
            );

            this.isMutating = true;
            try {
              replaceAroundCaret(
                target,
                match.typedTrigger.length,
                0,
                textWithoutTrailingNewline,
                caretOffset,
              );
            } finally {
              this.isMutating = false;
            }
            this.undoManager.clear();
          }
        }
      }
    }
  }

  private handleInput(event: InputEvent): void {
    if (this.isMutating || event.isComposing) return;

    // Any new input invalidates the previous one-keystroke Backspace-undo window
    this.undoManager.clear();

    if (!this.isActive()) return;

    if (event.inputType && !ALLOWED_INPUT_TYPES.has(event.inputType)) {
      return;
    }

    // Multi-character paste / autocomplete insertion should not trigger typing rules
    if (typeof event.data === 'string' && event.data.length > 1) {
      return;
    }

    const target = resolveEditableElement(event);
    if (!target) return;

    const snap = readCaretSnapshot(target);
    if (!snap || snap.textBefore.length === 0) return;

    const lastChar = snap.textBefore.slice(-1);
    const textBeforeLastChar = snap.textBefore.slice(0, -1);

    // 1. Word-end rule matching
    if (isWordEndDelimiter(lastChar)) {
      const match = matchWordEnd(textBeforeLastChar, lastChar, this.ruleIndex, {
        now: this.getNow?.(),
        locale: this.locale ?? getUiLocale(),
      });

      if (match) {
        const replaceCount = match.typedTrigger.length + lastChar.length;
        this.isMutating = true;
        let ok = false;
        try {
          ok = replaceAroundCaret(
            target,
            replaceCount,
            0,
            match.insertedText,
            match.cursorRelativeOffset,
          );
        } finally {
          this.isMutating = false;
        }

        if (ok) {
          this.undoManager.record({
            element: target,
            insertedText: match.insertedText,
            cursorRelativeOffset: match.cursorRelativeOffset,
            originalSegment: match.originalSegment,
          });
        }
        return;
      }
    }

    // 2. Optional sentence-start auto-capitalization (after . ! ?)
    if (this.settings.autoCapitalize) {
      const capitalized = matchAutoCapitalize(textBeforeLastChar, lastChar);
      if (capitalized) {
        this.isMutating = true;
        let ok = false;
        try {
          ok = replaceAroundCaret(target, 1, 0, capitalized, 1);
        } finally {
          this.isMutating = false;
        }

        if (ok) {
          this.undoManager.record({
            element: target,
            insertedText: capitalized,
            cursorRelativeOffset: 1,
            originalSegment: lastChar,
          });
        }
      }
    }
  }
}
