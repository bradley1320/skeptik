const axios = require('axios');
const cheerio = require('cheerio');
const dns = require('dns');
const http = require('http');
const https = require('https');
const { URL } = require('url');

/**
 * Check if an IP address falls within a blocked range (private, loopback, link-local).
 */
function isBlockedIP(ip) {
  // IPv6 checks
  if (ip === '::1') return true;
  if (ip === '::') return true;
  if (ip.startsWith('fc') || ip.startsWith('fd')) return true; // fc00::/7
  if (ip.toLowerCase().startsWith('fe80')) return true; // fe80::/10

  // IPv4-mapped IPv6 (e.g. ::ffff:127.0.0.1 or ::ffff:10.0.0.1)
  const v4Mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (v4Mapped) {
    return isBlockedIP(v4Mapped[1]);
  }

  // IPv4 checks
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4) return false;

  const [a, b] = parts;

  if (a === 0) return true;                            // 0.0.0.0/8
  if (a === 127) return true;                          // 127.0.0.0/8
  if (a === 10) return true;                           // 10.0.0.0/8
  if (a === 172 && b >= 16 && b <= 31) return true;   // 172.16.0.0/12
  if (a === 192 && b === 168) return true;             // 192.168.0.0/16
  if (a === 169 && b === 254) return true;             // 169.254.0.0/16

  return false;
}

/**
 * Check if a hostname is blocked (localhost variants, metadata services, raw IPs).
 */
function isBlockedHostname(hostname) {
  const lower = hostname.toLowerCase();

  // Block localhost variants
  if (lower === 'localhost' || lower.endsWith('.localhost')) return true;
  if (lower === 'localhost.localdomain') return true;
  if (lower === '0.0.0.0') return true;

  // Block metadata service hostnames
  if (lower === 'metadata.google.internal') return true;
  if (lower === 'instance-data') return true;

  // Block direct IP addresses in hostname (various representations)
  if (/^(\d+\.){0,3}\d+$/.test(hostname)) return true;  // Dotted decimal / short form
  if (/^0x[0-9a-f]+$/i.test(hostname)) return true;      // Hex
  if (/^0[0-7]+$/.test(hostname)) return true;            // Octal
  if (/^\d+$/.test(hostname)) return true;                // Single decimal number

  // Block IPv6 in hostname
  if (hostname.includes(':')) return true;
  if (/^\[[\da-f:]+\]$/i.test(hostname)) return true;

  return false;
}

/**
 * Create an HTTP(S) agent that pins connections to a specific IP address.
 * This prevents DNS rebinding attacks by ensuring the resolved IP is used.
 */
function createPinnedAgent(ip, protocol) {
  const AgentClass = protocol === 'https:' ? https.Agent : http.Agent;
  return new AgentClass({
    lookup: (hostname, options, callback) => {
      callback(null, ip, ip.includes(':') ? 6 : 4);
    },
  });
}

/**
 * Extract meaningful text content from HTML using cheerio.
 */
function extractText(html) {
  const $ = cheerio.load(html);

  // Remove non-content elements
  $('script, style, nav, footer, header, aside, noscript, iframe').remove();

  // Try to find main content via specific selectors (site-specific first, then generic)
  const contentSelectors = [
    // LinkedIn
    '.show-more-less-html__markup',
    '.description__text',
    '.decorated-job-posting__details',
    // Indeed
    '#jobDescriptionText',
    '.jobsearch-jobDescriptionText',
    '#jobDescription',
    // Generic job boards
    '.job-description',
    '#job-description',
    '.posting-description',
    '.job-posting',
    '.job-details',
    '.job-content',
    // Fallback structural
    'main',
    'article',
    '[role="main"]',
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

  // 3. Block known dangerous hostnames (localhost variants, raw IPs, metadata services)
  const hostname = parsed.hostname.toLowerCase();
  if (isBlockedHostname(hostname)) {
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
  //    Pin resolved IP via custom agent to prevent DNS rebinding attacks
  let response;
  let currentUrl = url;
  let currentResolvedIP = resolved.address;
  let currentProtocol = parsed.protocol;
  const maxRedirects = 5;

  try {
    for (let i = 0; i <= maxRedirects; i++) {
      const agent = createPinnedAgent(currentResolvedIP, currentProtocol);
      const agentKey = currentProtocol === 'https:' ? 'httpsAgent' : 'httpAgent';

      response = await axios.get(currentUrl, {
        timeout: 10000,
        maxContentLength: 2 * 1024 * 1024,
        maxBodyLength: 2 * 1024 * 1024,
        maxRedirects: 0,
        [agentKey]: agent,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
        },
        responseType: 'text',
        validateStatus: (status) => status < 400 || (status >= 300 && status < 400),
      });

      // Clean up the agent
      agent.destroy();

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

      // Block HTTPS→HTTP protocol downgrade (attacker can redirect to http://169.254.169.254)
      if (parsed.protocol === 'https:' && redirectParsed.protocol === 'http:') {
        return { success: false, error: 'BLOCKED_URL', message: 'This URL is not allowed' };
      }

      const redirectHostname = redirectParsed.hostname.toLowerCase();
      if (isBlockedHostname(redirectHostname)) {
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
      currentResolvedIP = redirectResolved.address;
      currentProtocol = redirectParsed.protocol;
    }
  } catch (err) {
    if (err.code === 'ECONNABORTED' || err.code === 'ETIMEDOUT' || err.message?.includes('timeout')) {
      return { success: false, error: 'TIMEOUT', message: 'Could not reach this URL' };
    }
    if (err.response) {
      const status = err.response.status;
      if (status === 999 || status === 403 || status === 401) {
        return { success: false, error: 'BLOCKED', message: 'This site blocked the request — try copying and pasting the job posting text instead' };
      }
      if (status === 404) {
        return { success: false, error: 'BLOCKED', message: 'Page not found — check the URL and try again' };
      }
    }
    return { success: false, error: 'BLOCKED', message: 'Could not fetch this page — try pasting the job posting text instead' };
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

module.exports = { scrapeUrl, isBlockedIP, isBlockedHostname };
