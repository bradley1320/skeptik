const { ScannerService } = require('../server/src/modules/scanner/scanner.service');
const fs = require('fs');
const path = require('path');

const scanner = new ScannerService();

// Same robust CSV parser
function parseCSVRobust(filepath) {
  const content = fs.readFileSync(filepath, 'utf-8');
  const results = [];
  let pos = 0;

  function parseField() {
    if (pos >= content.length) return '';
    if (content[pos] === '"') {
      pos++;
      let field = '';
      while (pos < content.length) {
        if (content[pos] === '"') {
          if (pos + 1 < content.length && content[pos + 1] === '"') {
            field += '"';
            pos += 2;
          } else {
            pos++;
            break;
          }
        } else {
          field += content[pos];
          pos++;
        }
      }
      return field;
    } else {
      let field = '';
      while (pos < content.length && content[pos] !== ',' && content[pos] !== '\n' && content[pos] !== '\r') {
        field += content[pos];
        pos++;
      }
      return field;
    }
  }

  function parseRow() {
    const fields = [];
    fields.push(parseField());
    while (pos < content.length && content[pos] === ',') {
      pos++;
      fields.push(parseField());
    }
    if (pos < content.length && content[pos] === '\r') pos++;
    if (pos < content.length && content[pos] === '\n') pos++;
    return fields;
  }

  const headers = parseRow();
  while (pos < content.length) {
    const row = parseRow();
    if (row.length >= 2) {
      const obj = {};
      for (let i = 0; i < headers.length; i++) {
        obj[headers[i]] = row[i] || '';
      }
      results.push(obj);
    }
  }
  return { headers, rows: results };
}

const csvPath = path.join(__dirname, 'fake_job_postings.csv');
const { rows } = parseCSVRobust(csvPath);

// Find legit listings that score below 80 and have new rules firing
const newRules = ['money_mule', 'reshipping_scam'];
const expandedRules = ['check_deposit_scam', 'upfront_payment'];
const allNewOrExpanded = [...newRules, ...expandedRules, 'messaging_app_redirect'];

let fpByRule = {};

for (const row of rows) {
  const isFraud = row.fraudulent && row.fraudulent.trim() === '1';
  if (isFraud) continue;

  const parts = [];
  if (row.title) parts.push(row.title);
  if (row.company_profile) parts.push(row.company_profile);
  if (row.description) parts.push(row.description);
  if (row.requirements) parts.push(row.requirements);
  if (row.benefits) parts.push(row.benefits);
  const text = parts.join('\n\n');
  if (!text.trim()) continue;

  try {
    const result = scanner.analyzeText(text.slice(0, 50000));
    if (result.trustScore < 80) {
      for (const flag of result.flags) {
        if (!fpByRule[flag.rule]) fpByRule[flag.rule] = 0;
        fpByRule[flag.rule]++;
      }
    }
  } catch (e) {}
}

console.log('=== RULES CONTRIBUTING TO FPs (legit score < 80) ===');
const sorted = Object.entries(fpByRule).sort((a,b) => b[1] - a[1]);
for (const [rule, count] of sorted) {
  const marker = allNewOrExpanded.includes(rule) ? ' *** NEW/MODIFIED ***' : '';
  console.log('  ' + rule + ': ' + count + marker);
}
