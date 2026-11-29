const MAX_LOOKBACK_CHARS = 300;

const BLOCK_TAG_NAMES = new Set([
  'DIV',
  'P',
  'LI',
  'UL',
  'OL',
  'BLOCKQUOTE',
  'PRE',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'TD',
  'TH',
  'SECTION',
  'ARTICLE',
]);

export interface CaretSnapshot {
  textBefore: string;
  textAfter: string;
}

function getSelectionForElement(el: HTMLElement): Selection | null {
  const root = el.getRootNode();
  if (root && 'getSelection' in root && typeof (root as Document).getSelection === 'function') {
    const sel = (root as Document).getSelection();
    if (sel) return sel;
  }
  return window.getSelection();
}

function findBlockScope(caretNode: Node, editableRoot: HTMLElement): HTMLElement {
  let curr: Node | null = caretNode;
  while (curr && curr !== editableRoot) {
    if (curr instanceof HTMLElement && BLOCK_TAG_NAMES.has(curr.tagName)) {
      return curr;
    }
    curr = curr.parentNode;
  }
  return editableRoot;
}

interface LinearSegment {
  kind: 'text' | 'br';
  node: Node;
  start: number;
  end: number;
  text: string;
}

function linearizeEditableScope(scope: HTMLElement): LinearSegment[] {
  const segments: LinearSegment[] = [];
  let offset = 0;

  const walker = document.createTreeWalker(
    scope,
    NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT,
  );

  let current: Node | null = walker.nextNode();
  while (current) {
    if (current.nodeType === Node.TEXT_NODE) {
      const value = current.nodeValue ?? '';
      if (value.length > 0) {
        segments.push({
          kind: 'text',
          node: current,
          start: offset,
          end: offset + value.length,
          text: value,
        });
        offset += value.length;
      }
    } else if (current instanceof HTMLElement && current.tagName === 'BR') {
      segments.push({
        kind: 'br',
        node: current,
        start: offset,
        end: offset + 1,
        text: '\n',
      });
      offset += 1;
    }
    current = walker.nextNode();
  }

  return segments;
}

function resolveCaretLinearOffset(
  scope: HTMLElement,
  segments: LinearSegment[],
  focusNode: Node,
  focusOffset: number,
): number | null {
  if (focusNode.nodeType === Node.TEXT_NODE) {
    for (const seg of segments) {
      if (seg.kind === 'text' && seg.node === focusNode) {
        return seg.start + Math.min(focusOffset, seg.text.length);
      }
    }
    // Empty text node fallback
    const probe = document.createRange();
    probe.selectNodeContents(scope);
    probe.setEnd(focusNode, focusOffset);
    return probe.toString().length;
  }

  // Element node: focusOffset is child index inside focusNode
  if (focusOffset === 0 && focusNode === scope) {
    return 0;
  }

  const probe = document.createRange();
  try {
    probe.setStart(scope, 0);
    probe.setEnd(focusNode, focusOffset);
  } catch {
    return null;
  }

  let count = 0;
  for (const seg of segments) {
    const cmp = probe.comparePoint(seg.node, seg.kind === 'text' ? seg.text.length : 0);
    if (cmp >= 0) {
      count = seg.end;
    } else if (seg.kind === 'text' && probe.comparePoint(seg.node, 0) >= 0) {
      // Partial overlap unlikely for element focusNode, handled gracefully
      break;
    } else {
      break;
    }
  }
  return count;
}

function domBoundaryAtLinearOffset(
  scope: HTMLElement,
  segments: LinearSegment[],
  targetOffset: number,
): { node: Node; offset: number } {
  if (segments.length === 0) {
    return { node: scope, offset: 0 };
  }

  if (targetOffset <= 0) {
    const first = segments[0];
    if (first.kind === 'text') {
      return { node: first.node, offset: 0 };
    }
    const parent = first.node.parentNode ?? scope;
    const idx = Array.from(parent.childNodes).indexOf(first.node as ChildNode);
    return { node: parent, offset: Math.max(0, idx) };
  }

  for (const seg of segments) {
    if (targetOffset >= seg.start && targetOffset <= seg.end) {
      if (seg.kind === 'text') {
        return { node: seg.node, offset: targetOffset - seg.start };
      }
      const parent = seg.node.parentNode ?? scope;
      const idx = Array.from(parent.childNodes).indexOf(seg.node as ChildNode);
      return {
        node: parent,
        offset: targetOffset === seg.start ? Math.max(0, idx) : Math.max(0, idx + 1),
      };
    }
  }

  const last = segments[segments.length - 1];
  if (last.kind === 'text') {
    return { node: last.node, offset: last.text.length };
  }
  const parent = last.node.parentNode ?? scope;
  const idx = Array.from(parent.childNodes).indexOf(last.node as ChildNode);
  return { node: parent, offset: Math.max(0, idx + 1) };
}

export function readCaretSnapshot(target: HTMLElement): CaretSnapshot | null {
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
    const start = target.selectionStart;
    const end = target.selectionEnd;
    if (start === null || end === null || start !== end) {
      return null;
    }
    const lookbackStart = Math.max(0, start - MAX_LOOKBACK_CHARS);
    return {
      textBefore: target.value.slice(lookbackStart, start),
      textAfter: target.value.slice(start, start + MAX_LOOKBACK_CHARS),
    };
  }

  const sel = getSelectionForElement(target);
  if (!sel || sel.rangeCount === 0 || !sel.isCollapsed || !sel.focusNode) {
    return null;
  }
  if (!target.contains(sel.focusNode)) {
    return null;
  }

  const scope = findBlockScope(sel.focusNode, target);
  const segments = linearizeEditableScope(scope);
  const linearCaret = resolveCaretLinearOffset(scope, segments, sel.focusNode, sel.focusOffset);
  if (linearCaret === null) {
    return null;
  }

  const fullText = segments.map((s) => s.text).join('');
  const lookbackStart = Math.max(0, linearCaret - MAX_LOOKBACK_CHARS);
  return {
    textBefore: fullText.slice(lookbackStart, linearCaret),
    textAfter: fullText.slice(linearCaret, linearCaret + MAX_LOOKBACK_CHARS),
  };
}

function setNativeControlValue(
  el: HTMLInputElement | HTMLTextAreaElement,
  nextValue: string,
): void {
  const proto =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
  if (descriptor && typeof descriptor.set === 'function') {
    descriptor.set.call(el, nextValue);
  } else {
    el.value = nextValue;
  }
}

/**
 * Replaces `beforeCount` characters before the caret and `afterCount` characters after the caret
 * with `insertedText`, preserving browser Ctrl+Z undo history where supported and positioning
 * the caret at `cursorRelativeOffset` from the replacement start.
 */
export function replaceAroundCaret(
  target: HTMLElement,
  beforeCount: number,
  afterCount: number,
  insertedText: string,
  cursorRelativeOffset: number,
): boolean {
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
    const caret = target.selectionStart;
    if (caret === null || target.selectionEnd !== caret) {
      return false;
    }

    const start = Math.max(0, caret - beforeCount);
    const end = Math.min(target.value.length, caret + afterCount);
    const expectedValue = target.value.slice(0, start) + insertedText + target.value.slice(end);

    target.focus();
    target.setSelectionRange(start, end);

    let appliedViaExec = false;
    if (typeof document.execCommand === 'function') {
      try {
        appliedViaExec =
          document.execCommand('insertText', false, insertedText) &&
          target.value === expectedValue;
      } catch {
        appliedViaExec = false;
      }
    }

    if (!appliedViaExec) {
      setNativeControlValue(target, expectedValue);
      target.dispatchEvent(
        new InputEvent('input', {
          bubbles: true,
          cancelable: false,
          inputType: 'insertReplacementText',
          data: insertedText,
        }),
      );
    }

    const finalCaret = Math.max(0, Math.min(expectedValue.length, start + cursorRelativeOffset));
    target.setSelectionRange(finalCaret, finalCaret);
    return true;
  }

  // contenteditable handling
  const sel = getSelectionForElement(target);
  if (!sel || sel.rangeCount === 0 || !sel.isCollapsed || !sel.focusNode) {
    return false;
  }
  if (!target.contains(sel.focusNode)) {
    return false;
  }

  const scope = findBlockScope(sel.focusNode, target);
  const segments = linearizeEditableScope(scope);
  const linearCaret = resolveCaretLinearOffset(scope, segments, sel.focusNode, sel.focusOffset);
  if (linearCaret === null) {
    return false;
  }

  const totalLength = segments.reduce((acc, s) => acc + s.text.length, 0);
  const startLinear = Math.max(0, linearCaret - beforeCount);
  const endLinear = Math.min(totalLength, linearCaret + afterCount);

  const startBound = domBoundaryAtLinearOffset(scope, segments, startLinear);
  const endBound = domBoundaryAtLinearOffset(scope, segments, endLinear);

  const range = document.createRange();
  range.setStart(startBound.node, startBound.offset);
  range.setEnd(endBound.node, endBound.offset);

  target.focus();
  sel.removeAllRanges();
  sel.addRange(range);

  const beforeFull = segments.map((s) => s.text).join('');
  const expectedFull =
    beforeFull.slice(0, startLinear) + insertedText + beforeFull.slice(endLinear);

  let appliedViaExec = false;
  if (typeof document.execCommand === 'function') {
    try {
      const ok = document.execCommand('insertText', false, insertedText);
      const afterSegments = linearizeEditableScope(scope);
      const actualFull = afterSegments.map((s) => s.text).join('');
      appliedViaExec = ok && actualFull === expectedFull;
    } catch {
      appliedViaExec = false;
    }
  }

  if (!appliedViaExec) {
    range.deleteContents();
    const textNode = document.createTextNode(insertedText);
    range.insertNode(textNode);

    const caretPos = Math.max(0, Math.min(insertedText.length, cursorRelativeOffset));
    const caretRange = document.createRange();
    caretRange.setStart(textNode, caretPos);
    caretRange.collapse(true);
    sel.removeAllRanges();
    sel.addRange(caretRange);

    target.dispatchEvent(
      new InputEvent('input', {
        bubbles: true,
        cancelable: false,
        inputType: 'insertReplacementText',
        data: insertedText,
      }),
    );
    return true;
  }

  // Adjust caret if {{cursor}} placed it before the end of insertedText
  if (cursorRelativeOffset !== insertedText.length) {
    const updatedSegments = linearizeEditableScope(scope);
    const desiredBound = domBoundaryAtLinearOffset(
      scope,
      updatedSegments,
      startLinear + cursorRelativeOffset,
    );
    const caretRange = document.createRange();
    caretRange.setStart(desiredBound.node, desiredBound.offset);
    caretRange.collapse(true);
    sel.removeAllRanges();
    sel.addRange(caretRange);
  }

  return true;
}
