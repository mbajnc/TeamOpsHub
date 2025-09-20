
/**
 * Replace innerText in JSX with t('<ns>.<key>') using a mapping CSV.
 * Usage:
 *   node scripts/apply-text-keys.js scripts/hardcoded-text-map.csv <repoRoot>
 */
import fs from 'fs';
import path from 'path';

const [,, mapCsv, repoRoot] = process.argv;
if (!mapCsv || !repoRoot) {
  console.error('Usage: node apply-text-keys.js <csv> <repoRoot>');
  process.exit(1);
}
const csv = fs.readFileSync(mapCsv,'utf8').split(/\r?\n/).slice(1).filter(Boolean).map(line => {
  const parts = line.match(/("([^"]*)"|[^,]+)|/g).filter(Boolean).map(s=>s.replace(/^"|"$/g,''));
  const [file, text, key, ns] = parts;
  return { file, text, key, ns };
});

const byFile = {};
for (const row of csv) {
  byFile[row.file] = byFile[row.file] || [];
  byFile[row.file].push(row);
}

const escapeReg = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

for (const [rel, rows] of Object.entries(byFile)) {
  const p = path.join(repoRoot, rel);
  if (!fs.existsSync(p)) continue;
  let code = fs.readFileSync(p, 'utf8');
  let changed = false;

  // Ensure useTranslation is imported
  const needNs = rows[0]?.ns || 'translation';
  if (!/useTranslation\(/.test(code)) {
    if (!/from 'react-i18next'/.test(code)) {
      code = `import { useTranslation } from 'react-i18next';\n` + code;
    }
    code = code.replace(/(\n\s*function\s+[A-Z][A-Za-z0-9_]*\s*\(|\n\s*const\s+[A-Z][A-Za-z0-9_]*\s*=\s*\()/, match => {
      return match + `\n  const { t } = useTranslation('${needNs}');\n`;
    });
    changed = true;
  }

  for (const r of rows) {
    const bare = r.key.split('.').slice(1).join('.');
    const pattern = new RegExp(`>${escapeReg(r.text)}<\\/`, 'g');
    if (pattern.test(code)) {
      code = code.replace(pattern, `>{t('${bare}')}<\/`);
      changed = true;
    }
  }

  if (changed) {
    fs.writeFileSync(p, code);
    console.log('Updated', rel);
  }
}
