// Scan text is plain text. React escapes it wherever it is shown, and nothing renders it as HTML,
// so there is no markup to remove. It used to go through DOMPurify, which deleted anything in
// angle brackets (including "From: Hiring <hiring.dept@gmail.com>", the very address the scanner
// looks for) and HTML-escaped what was left, which could push a posting under the length limit
// over it and turn the scan into a 500.
//
// What is removed is only what Postgres or Prisma will not store: NUL and the other C0 control
// characters (tab, newline and carriage return are kept), and half of a UTF-16 surrogate pair.

const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

function stripLoneSurrogates(s) {
  return s.replace(LONE_SURROGATE, '');
}

function sanitizeText(input) {
  if (typeof input !== 'string') return '';
  return stripLoneSurrogates(input.replace(CONTROL_CHARS, ''));
}

module.exports = { sanitizeText, stripLoneSurrogates };
