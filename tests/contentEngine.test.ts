import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EngineController } from '../src/content/engineController';
import { DEFAULT_SETTINGS } from '../src/shared/constants';
import type { Rule, Settings } from '../src/shared/types';

const testRules: Rule[] = [
  {
    id: '1',
    trigger: 'mfg',
    replacement: 'Mit freundlichen Grüßen',
    group: '',
    enabled: true,
    updatedAt: 1,
  },
  {
    id: '2',
    trigger: 'tag',
    replacement: '<tag>{{cursor}}</tag>',
    group: '',
    enabled: true,
    updatedAt: 1,
  },
];

function typeStringInControl(el: HTMLInputElement | HTMLTextAreaElement, chars: string): void {
  el.focus();
  for (const ch of chars) {
    const key = ch === '\n' ? 'Enter' : ch;
    const kd = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    el.dispatchEvent(kd);
    if (kd.defaultPrevented) continue;

    const pos = el.selectionStart ?? el.value.length;
    el.value = el.value.slice(0, pos) + ch + el.value.slice(pos);
    el.setSelectionRange(pos + 1, pos + 1);
    el.dispatchEvent(
      new InputEvent('input', {
        bubbles: true,
        inputType: ch === '\n' ? 'insertLineBreak' : 'insertText',
        data: ch === '\n' ? null : ch,
      }),
    );
  }
}

function pressBackspace(el: HTMLElement): boolean {
  const kd = new KeyboardEvent('keydown', {
    key: 'Backspace',
    bubbles: true,
    cancelable: true,
  });
  el.dispatchEvent(kd);
  return kd.defaultPrevented;
}

describe('EngineController DOM integration', () => {
  let container: HTMLDivElement;
  let detach: () => void;
  let controller: EngineController;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    const settings: Settings = { ...DEFAULT_SETTINGS, autoCapitalize: true };
    controller = new EngineController(testRules, settings, {
      root: container,
      isSiteAllowed: () => true,
      locale: 'de-DE',
    });
    detach = controller.attach();
  });

  afterEach(() => {
    detach();
    container.remove();
  });

  it('expands triggers in <input> and reverts cleanly on immediate Backspace', () => {
    const input = document.createElement('input');
    input.type = 'text';
    container.appendChild(input);

    typeStringInControl(input, 'mfg ');
    expect(input.value).toBe('Mit freundlichen Grüßen ');

    const prevented = pressBackspace(input);
    expect(prevented).toBe(true);
    expect(input.value).toBe('mfg ');
  });

  it('positions caret at {{cursor}} in <textarea> and removes both prefix & suffix on Backspace undo', () => {
    const textarea = document.createElement('textarea');
    container.appendChild(textarea);

    typeStringInControl(textarea, 'tag ');
    expect(textarea.value).toBe('<tag></tag>');
    expect(textarea.selectionStart).toBe(5);

    const prevented = pressBackspace(textarea);
    expect(prevented).toBe(true);
    expect(textarea.value).toBe('tag ');
    expect(textarea.selectionStart).toBe(4);
  });

  it('auto-capitalizes after sentence end and supports Backspace undo', () => {
    const textarea = document.createElement('textarea');
    container.appendChild(textarea);

    typeStringInControl(textarea, 'Ok. d');
    expect(textarea.value).toBe('Ok. D');

    const prevented = pressBackspace(textarea);
    expect(prevented).toBe(true);
    expect(textarea.value).toBe('Ok. d');
  });

  it('expands and undoes inside contenteditable elements', () => {
    const editor = document.createElement('div');
    editor.setAttribute('contenteditable', 'true');
    container.appendChild(editor);

    const textNode = document.createTextNode('mfg ');
    editor.appendChild(textNode);
    editor.focus();

    const sel = window.getSelection()!;
    const range = document.createRange();
    range.setStart(textNode, textNode.nodeValue!.length);
    range.collapse(true);
    sel.removeAllRanges();
    sel.addRange(range);

    editor.dispatchEvent(
      new InputEvent('input', {
        bubbles: true,
        inputType: 'insertText',
        data: ' ',
      }),
    );

    expect(editor.textContent).toBe('Mit freundlichen Grüßen ');

    const prevented = pressBackspace(editor);
    expect(prevented).toBe(true);
    expect(editor.textContent).toBe('mfg ');
  });

  it('never touches password, OTP, credit-card, or readonly inputs', () => {
    const pwInput = document.createElement('input');
    pwInput.type = 'password';
    const otpInput = document.createElement('input');
    otpInput.type = 'text';
    otpInput.setAttribute('autocomplete', 'one-time-code');
    const ccInput = document.createElement('input');
    ccInput.type = 'text';
    ccInput.setAttribute('autocomplete', 'cc-number');
    const roInput = document.createElement('input');
    roInput.type = 'text';
    roInput.readOnly = true;

    container.append(pwInput, otpInput, ccInput, roInput);

    typeStringInControl(pwInput, 'mfg ');
    typeStringInControl(otpInput, 'mfg ');
    typeStringInControl(ccInput, 'mfg ');
    typeStringInControl(roInput, 'mfg ');

    expect(pwInput.value).toBe('mfg ');
    expect(otpInput.value).toBe('mfg ');
    expect(ccInput.value).toBe('mfg ');
    expect(roInput.value).toBe('mfg ');
  });
});
