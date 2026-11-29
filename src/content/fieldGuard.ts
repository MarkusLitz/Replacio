const ALLOWED_INPUT_TYPES = new Set([
  'text',
  'search',
  'email',
  'url',
  'tel',
]);

const SENSITIVE_AUTOCOMPLETE_EXACT = new Set([
  'one-time-code',
  'current-password',
  'new-password',
]);

function hasSensitiveAutocomplete(el: HTMLElement): boolean {
  const attr = el.getAttribute('autocomplete');
  if (!attr) return false;
  const tokens = attr
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  return tokens.some(
    (tok) => SENSITIVE_AUTOCOMPLETE_EXACT.has(tok) || tok.startsWith('cc-'),
  );
}

function isDisabledOrReadOnly(el: HTMLElement): boolean {
  if (el.getAttribute('aria-readonly') === 'true' || el.getAttribute('aria-disabled') === 'true') {
    return true;
  }
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    return el.readOnly || el.disabled;
  }
  return false;
}

function findContentEditableRoot(el: HTMLElement): HTMLElement {
  let current: HTMLElement = el;
  while (current.parentElement && isElementContentEditable(current.parentElement)) {
    current = current.parentElement;
  }
  return current;
}

function isElementContentEditable(el: HTMLElement): boolean {
  if (el.isContentEditable) return true;
  const attr = el.getAttribute('contenteditable')?.toLowerCase();
  return attr === '' || attr === 'true' || attr === 'plaintext-only';
}

/**
 * Resolves the active editable element from an event (including open Shadow DOM via composedPath)
 * while strictly rejecting password, credit card, OTP/2FA, disabled, and readonly fields.
 */
export function resolveEditableElement(eventOrNode: Event | Node | null): HTMLElement | null {
  let candidate: EventTarget | null = null;

  if (eventOrNode instanceof Event) {
    const path = typeof eventOrNode.composedPath === 'function' ? eventOrNode.composedPath() : [];
    candidate = path.length > 0 ? path[0] : eventOrNode.target;
  } else {
    candidate = eventOrNode;
  }

  if (!candidate || !(candidate instanceof HTMLElement)) {
    return null;
  }

  if (isDisabledOrReadOnly(candidate) || hasSensitiveAutocomplete(candidate)) {
    return null;
  }

  if (candidate instanceof HTMLTextAreaElement) {
    return candidate;
  }

  if (candidate instanceof HTMLInputElement) {
    const rawType = (candidate.getAttribute('type') ?? 'text').toLowerCase().trim();
    if (!ALLOWED_INPUT_TYPES.has(rawType)) {
      return null;
    }
    return candidate;
  }

  if (isElementContentEditable(candidate)) {
    const root = findContentEditableRoot(candidate);
    if (isDisabledOrReadOnly(root) || hasSensitiveAutocomplete(root)) {
      return null;
    }
    return root;
  }

  return null;
}
