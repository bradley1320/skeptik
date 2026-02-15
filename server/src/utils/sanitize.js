const { JSDOM } = require('jsdom');
const DOMPurify = require('dompurify');

const window = new JSDOM('').window;
const purify = DOMPurify(window);

function sanitizeText(input) {
  if (typeof input !== 'string') return '';
  return purify.sanitize(input, { ALLOWED_TAGS: [] });
}

module.exports = { sanitizeText };
