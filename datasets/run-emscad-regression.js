const { ScannerService } = require('../server/src/modules/scanner/scanner.service');
const fs = require('fs');
const path = require('path');

const scanner = new ScannerService();

// Robust CSV parser for EMSCAD dataset
function parseCSVRobust(filepath) {
  const content = fs.readFileSync(filepath, 'utf-8');
  const results = [];
  let pos = 0;

  function parseField() {
    if (pos >= content.length) return '';

    if (content[pos] === '"') {
      // Quoted field
      pos++; // skip opening quote
      let field = '';
      while (pos < content.length) {
        if (content[pos] === '"') {
          if (pos + 1 < content.length && content[pos + 1] === '"') {
            field += '"';
            pos += 2;
          } else {
            pos++; // skip closing quote
            break;
          }
        } else {
          field += content[pos];
          pos++;
        }
      }
      return field;
    } else {
      // Unquoted field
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
      pos++; // skip comma
      fields.push(parseField());
    }
    // Skip newline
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
const { headers, rows } = parseCSVRobust(csvPath);

console.log('Total rows:', rows.length);
console.log('Headers:', headers.join(', '));

// Count fraudulent
const scamRows = rows.filter(r => r.fraudulent && r.fraudulent.trim() === '1');
const legitRows = rows.filter(r => !r.fraudulent || r.fraudulent.trim() !== '1');
console.log('Scam:', scamRows.length, 'Legit:', legitRows.length);

// Stats
let scamCaught = 0, scamMissed = 0;
let legitCorrectSafe = 0, legitFP = 0, legitAsScam = 0;
let legitScores = [], scamScores = [];
let newFPs = []; // track new critical FPs
// The inconclusive verdict also carries trustScore 0, so counting it by score alone would
// report "legit rated as scam" for postings the scanner explicitly declined to judge.
let legitInconclusive = 0, scamInconclusive = 0;
let errored = 0;

for (const row of rows) {
  const isFraud = row.fraudulent && row.fraudulent.trim() === '1';

  const parts = [];
  if (row.title) parts.push(row.title);
  if (row.company_profile) parts.push(row.company_profile);
  if (row.description) parts.push(row.description);
  if (row.requirements) parts.push(row.requirements);
  if (row.benefits) parts.push(row.benefits);
  const text = parts.join('\n\n');

  if (!text.trim()) continue;

  try {
    // Must match MAX_TEXT_LENGTH in scanner.service.js, or long rows throw and are silently
    // dropped by the catch below — quietly shrinking the corpus this test reports on.
    const result = scanner.analyzeText(text.slice(0, 15000));

    // Declining to judge is neither a catch nor a false positive. Bucket it separately so it
    // cannot flatter the FP rate or masquerade as a detection.
    if (result.verdict === 'inconclusive') {
      if (isFraud) scamInconclusive++; else legitInconclusive++;
      continue;
    }

    if (isFraud) {
      scamScores.push(result.trustScore);
      if (result.verdict === 'scam' || result.verdict === 'likely_scam') {
        scamCaught++;
      } else {
        scamMissed++;
      }
    } else {
      legitScores.push(result.trustScore);
      if (result.trustScore >= 80) {
        legitCorrectSafe++;
      } else {
        legitFP++;
        if (result.trustScore < 40) {
          legitAsScam++;
          if (newFPs.length < 20) {
            newFPs.push({
              title: row.title,
              score: result.trustScore,
              flags: result.flags.map(f => f.rule + '(' + f.severity + ')').join(', '),
              evidence: result.flags.filter(f => f.severity === 'critical').map(f => f.rule + ': ' + f.description).join('; ')
            });
          }
        }
      }
    }
  } catch {
    // Surfaced in the summary rather than swallowed, so a corpus-shrinking bug is visible.
    errored++;
  }
}

const avgLegit = legitScores.length ? (legitScores.reduce((a,b) => a+b, 0) / legitScores.length).toFixed(1) : 'N/A';
const avgScam = scamScores.length ? (scamScores.reduce((a,b) => a+b, 0) / scamScores.length).toFixed(1) : 'N/A';
const scamTotal = scamScores.length;
const legitTotal = legitScores.length;

console.log('\n=== REGRESSION TEST RESULTS (Run 7) ===');
console.log('Scam detection rate:', (scamCaught/scamTotal*100).toFixed(1) + '% (' + scamCaught + '/' + scamTotal + ')');
console.log('False positive rate:', (legitFP/legitTotal*100).toFixed(1) + '% (' + legitFP + '/' + legitTotal + ')');
console.log('Legit rated as SCAM (0-39):', legitAsScam);
console.log('Legit correctly safe (80+):', (legitCorrectSafe/legitTotal*100).toFixed(1) + '%');
console.log('Avg legit score:', avgLegit);
console.log('Avg scam score:', avgScam);
console.log('Inconclusive (not judged): ' + legitInconclusive + ' legit, ' + scamInconclusive + ' scam');
console.log('Errored rows:', errored);

console.log('\n=== COMPARISON ===');
console.log('                     Run 6       →  Run 7');
console.log('Scam detection:     16.7% (143)  → ' + (scamCaught/scamTotal*100).toFixed(1) + '% (' + scamCaught + ')');
console.log('False positive:     3.1% (519)   → ' + (legitFP/legitTotal*100).toFixed(1) + '% (' + legitFP + ')');
console.log('Legit as SCAM:      9            → ' + legitAsScam);
console.log('Legit safe (80+):   96.9%        → ' + (legitCorrectSafe/legitTotal*100).toFixed(1) + '%');

if (newFPs.length > 0) {
  console.log('\n=== NEW FALSE POSITIVES (legit scored 0-39) ===');
  for (const fp of newFPs) {
    console.log('  ' + fp.title + ' → Score: ' + fp.score);
    console.log('    Flags: ' + fp.flags);
    if (fp.evidence) console.log('    Critical: ' + fp.evidence);
  }
}
