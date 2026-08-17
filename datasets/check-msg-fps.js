const { ScannerService } = require('../server/src/modules/scanner/scanner.service');
const fs = require('fs');
const path = require('path');

const scanner = new ScannerService();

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
          if (pos + 1 < content.length && content[pos + 1] === '"') { field += '"'; pos += 2; }
          else { pos++; break; }
        } else { field += content[pos]; pos++; }
      }
      return field;
    } else {
      let field = '';
      while (pos < content.length && content[pos] !== ',' && content[pos] !== '\n' && content[pos] !== '\r') { field += content[pos]; pos++; }
      return field;
    }
  }
  function parseRow() {
    const fields = [];
    fields.push(parseField());
    while (pos < content.length && content[pos] === ',') { pos++; fields.push(parseField()); }
    if (pos < content.length && content[pos] === '\r') pos++;
    if (pos < content.length && content[pos] === '\n') pos++;
    return fields;
  }
  const headers = parseRow();
  while (pos < content.length) {
    const row = parseRow();
    if (row.length >= 2) {
      const obj = {};
      for (let i = 0; i < headers.length; i++) obj[headers[i]] = row[i] || '';
      results.push(obj);
    }
  }
  return { headers, rows: results };
}

const { rows } = parseCSVRobust(path.join(__dirname, 'fake_job_postings.csv'));
let count = 0;

for (const row of rows) {
  if (row.fraudulent && row.fraudulent.trim() === '1') continue;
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
    const msgFlag = result.flags.find(f => f.rule === 'messaging_app_redirect');
    if (msgFlag && result.trustScore < 80) {
      count++;
      if (count <= 10) {
        console.log('Title: ' + row.title);
        console.log('Score: ' + result.trustScore);
        console.log('Match: ' + msgFlag.description);
        console.log('Evidence: ' + msgFlag.evidence);
        console.log('');
      }
    }
  } catch (e) {}
}
console.log('Total messaging_app_redirect FPs: ' + count);
