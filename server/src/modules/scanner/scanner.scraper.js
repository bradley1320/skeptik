const axios = require('axios');
const cheerio = require('cheerio');
const dns = require('dns');
const { URL } = require('url');

/**
 * Check if an IP address falls within a blocked range (private, loopback, link-local).
 */
function isBlockedIP(ip) {
  // IPv6 checks
  if (ip === '::1') return true;
  if (ip.startsWith('fc') || ip.startsWith('fd')) return true; // fc00::/7
  if (ip.toLowerCase().startsWith('fe80')) return true; // fe80::/10

  // IPv4 checks
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4) return false;

  const [a, b] = parts;

  if (a === 127) return true;                          // 127.0.0.0/8
  if (a === 10) return true;                           // 10.0.0.0/8
  if (a === 172 && b >= 16 && b <= 31) return true;   // 172.16.0.0/12
  if (a === 192 && b === 168) return true;             // 192.168.0.0/16
  if (a === 169 && b === 254) return true;             // 169.254.0.0/16
  if (a === 0 && parts[1] === 0 && parts[2] === 0 && parts[3] === 0) return true; // 0.0.0.0

  return false;
}

/**
 * Extract meaningful text content from HTML using cheerio.
 */
function extractText(html) {
  const $ = cheerio.load(html);

  // Remove non-content elements
  $('script, style, nav, footer, header, aside, noscript, iframe').remove();

  // Try to find main content via specific selectors
  const contentSelectors = [
    'main',
    'article',
    '[role="main"]',
    '.job-description',
    '#job-description',
    '.posting-description',
    '.job-posting',
    '.job-details',
    '.job-content',
  ];

  let text = '';

  for (const selector of contentSelectors) {
    const el = $(selector);
    if (el.length) {
      text = el.text();
      break;
    }
  }

  // Fall back to body text
  if (!text) {
    text = $('body').text();
  }

  // Clean whitespace: collapse runs of whitespace into single spaces, trim
  text = text.replace(/\s+/g, ' ').trim();

  return text;
}

/**
 * Scrape a URL with SSRF protection and return extracted text.
 *
 * @param {string} url - The URL to scrape
 * @returns {Promise<{success: boolean, text?: string, error?: string, message?: string}>}
 */
async function scrapeUrl(url) {
  // 1. Parse and validate URL
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return { success: false, error: 'INVALID_URL', message: 'Invalid URL provided' };
  }

  // 2. Only allow http and https schemes
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { success: false, error: 'BLOCKED_URL', message: 'This URL is not allowed' };
  }

  // 3. Block known dangerous hostnames
  const hostname = parsed.hostname.toLowerCase();
  if (hostname === 'localhost' || hostname === '0.0.0.0') {
    return { success: false, error: 'BLOCKED_URL', message: 'This URL is not allowed' };
  }

  // 4. Resolve hostname to IP and check against blocklist
  let resolved;
  try {
    resolved = await dns.promises.lookup(hostname);
  } catch {
    return { success: false, error: 'TIMEOUT', message: 'Could not reach this URL' };
  }

  if (isBlockedIP(resolved.address)) {
    return { success: false, error: 'BLOCKED_URL', message: 'This URL is not allowed' };
  }

  // 5. Make the HTTP request — follow redirects manually to validate each hop
  let response;
  let currentUrl = url;
  const maxRedirects = 5;

  try {
    for (let i = 0; i <= maxRedirects; i++) {
      response = await axios.get(currentUrl, {
        timeout: 10000,
        maxContentLength: 2 * 1024 * 1024,
        maxBodyLength: 2 * 1024 * 1024,
        maxRedirects: 0,
        headers: {
          'User-Agent': 'ScamShield/1.0 (Job Posting Analyzer)',
          'Accept': 'text/html',
        },
        responseType: 'text',
        validateStatus: (status) => status < 400 || (status >= 300 && status < 400),
      });

      // If not a redirect, we're done
      if (response.status < 300 || response.status >= 400) break;

      // Handle redirect — validate the new URL before following
      const redirectUrl = response.headers.location;
      if (!redirectUrl) break;

      let redirectParsed;
      try {
        redirectParsed = new URL(redirectUrl, currentUrl);
      } catch {
        return { success: false, error: 'BLOCKED', message: 'Invalid redirect URL' };
      }

      if (redirectParsed.protocol !== 'http:' && redirectParsed.protocol !== 'https:') {
        return { success: false, error: 'BLOCKED_URL', message: 'This URL is not allowed' };
      }

      const redirectHostname = redirectParsed.hostname.toLowerCase();
      if (redirectHostname === 'localhost' || redirectHostname === '0.0.0.0') {
        return { success: false, error: 'BLOCKED_URL', message: 'This URL is not allowed' };
      }

      // Resolve redirect hostname and check IP
      let redirectResolved;
      try {
        redirectResolved = await dns.promises.lookup(redirectHostname);
      } catch {
        return { success: false, error: 'TIMEOUT', message: 'Could not reach this URL' };
      }

      if (isBlockedIP(redirectResolved.address)) {
        return { success: false, error: 'BLOCKED_URL', message: 'This URL is not allowed' };
      }

      currentUrl = redirectParsed.href;
    }
  } catch (err) {
    if (err.code === 'ECONNABORTED' || err.code === 'ETIMEDOUT' || err.message?.includes('timeout')) {
      return { success: false, error: 'TIMEOUT', message: 'Could not reach this URL' };
    }
    if (err.response) {
      const status = err.response.status;
      if (status === 403 || status === 404) {
        return { success: false, error: 'BLOCKED', message: 'Page blocked or not found — try pasting the text instead' };
      }
    }
    return { success: false, error: 'BLOCKED', message: 'Page blocked or not found — try pasting the text instead' };
  }

  // 6. Verify content type is HTML
  const contentType = response.headers['content-type'] || '';
  if (!contentType.includes('text/html')) {
    return { success: false, error: 'EMPTY', message: 'Could not extract job posting content' };
  }

  // 7. Extract text from HTML
  const text = extractText(response.data);

  if (!text || text.length < 20) {
    return { success: false, error: 'EMPTY', message: 'Could not extract job posting content' };
  }

  return { success: true, text };
}

module.exports = { scrapeUrl };
