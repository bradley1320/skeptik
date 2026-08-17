const { ScannerService } = require('../server/src/modules/scanner/scanner.service');
const scanner = new ScannerService();
const scams = require('./modern-scams-2025.json');

const results = [];
for (const scam of scams) {
  const result = scanner.analyzeText(scam.text);
  results.push({
    id: scam.id,
    category: scam.category,
    title: scam.title,
    score: result.trustScore,
    verdict: result.verdict,
    flagCount: result.flags.length,
    flags: result.flags.map(f => f.rule + ' (' + f.severity + ')').join(', ')
  });
}

// Summary by category
const categories = {};
for (const r of results) {
  if (!categories[r.category]) categories[r.category] = { caught: 0, missed: 0, total: 0, scores: [] };
  categories[r.category].total++;
  categories[r.category].scores.push(r.score);
  if (r.verdict === 'scam' || r.verdict === 'likely_scam') {
    categories[r.category].caught++;
  } else {
    categories[r.category].missed++;
  }
}

console.log('=== INDIVIDUAL RESULTS ===');
for (const r of results) {
  const status = (r.verdict === 'scam' || r.verdict === 'likely_scam') ? 'CAUGHT' : 'MISSED';
  console.log('[#' + r.id + '] ' + status + ' | Score: ' + r.score + ' (' + r.verdict + ') | ' + r.category + ' | ' + r.title);
  if (r.flags) console.log('    Flags: ' + r.flags);
}

console.log('\n=== SUMMARY BY CATEGORY ===');
for (const [cat, data] of Object.entries(categories)) {
  const avgScore = (data.scores.reduce((a,b) => a+b, 0) / data.scores.length).toFixed(1);
  console.log(cat + ': ' + data.caught + '/' + data.total + ' caught (avg score: ' + avgScore + ')');
}

const totalCaught = results.filter(r => r.verdict === 'scam' || r.verdict === 'likely_scam').length;
console.log('\nOVERALL: ' + totalCaught + '/' + results.length + ' caught (' + (totalCaught/results.length*100).toFixed(1) + '%)');
