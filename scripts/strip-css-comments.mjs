import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/**
 * Strip CSS block comments outside quoted strings while keeping selectors,
 * declarations, formatting, and custom properties intact (#1231).
 */
export function stripCssComments(css) {
  let out = '';
  let i = 0;
  let quote = '';
  while (i < css.length) {
    const ch = css[i];
    const next = css[i + 1];
    if (quote) {
      out += ch;
      if (ch === '\\' && i + 1 < css.length) {
        out += next;
        i += 2;
        continue;
      }
      if (ch === quote) quote = '';
      i += 1;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      out += ch;
      i += 1;
      continue;
    }
    if (ch === '/' && next === '*') {
      const end = css.indexOf('*/', i + 2);
      if (end === -1) break;
      i = end + 2;
      continue;
    }
    out += ch;
    i += 1;
  }
  return out.replace(/\n{3,}/g, '\n\n');
}

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isDirectRun) {
  const filePath = process.argv[2] ?? 'styles.css';
  const before = readFileSync(filePath, 'utf8');
  const after = stripCssComments(before);
  writeFileSync(filePath, after, 'utf8');
  const saved = Buffer.byteLength(before, 'utf8') - Buffer.byteLength(after, 'utf8');
  console.log(`strip-css-comments: ${filePath} ${Buffer.byteLength(before, 'utf8')} -> ${Buffer.byteLength(after, 'utf8')} bytes (saved ${saved})`);
}
