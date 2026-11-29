const SENTENCE_END_BEFORE_WORD_REGEX = /[.!?][ \u00A0\t\n]+["'„“‚‘(\[]?$/;
const LOWERCASE_LETTER_REGEX = /^\p{Ll}$/u;

export function matchAutoCapitalize(
  textBeforeChar: string,
  typedChar: string,
): string | null {
  if (
    !typedChar ||
    typedChar.length !== 1 ||
    !LOWERCASE_LETTER_REGEX.test(typedChar)
  ) {
    return null;
  }

  const upper = typedChar.toUpperCase();
  if (upper === typedChar) {
    return null;
  }

  // Only capitalize single characters (avoid German 'ß' -> 'SS' at sentence start)
  if (upper.length !== 1) {
    return null;
  }

  if (!SENTENCE_END_BEFORE_WORD_REGEX.test(textBeforeChar)) {
    return null;
  }

  return upper;
}
