#!/usr/bin/env node
/**
 * CSS lint — catches Obsidian review warnings before release.
 *
 * Current rules:
 *   1. No `!important` (Obsidian review bot flags it; use chained selector instead)
 *   2. No `:has(` (Obsidian review bot warns — :has causes broad selector
 *      invalidation, perf cost when content changes inside the matched subtree)
 *   3. Every rule selector (top-level and inside `@media`/`@supports`/etc.) must
 *      carry a plugin prefix (`llm-wiki`, `wiki-`, `karpathy`) or be standalone
 *      `:root`, so styles never leak onto unrelated Obsidian UI (#1133 / #1178).
 *
 * Exit code:
 *   0 — no violations
 *   1 — at least one violation (CI fails the build)
 *
 * Usage:
 *   node scripts/css-lint.mjs              # check styles.css
 *   node scripts/css-lint.mjs path/to.css  # check a custom file
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const target = process.argv[2] || 'styles.css';
const file = resolve(target);

let src;
try {
  src = readFileSync(file, 'utf8');
} catch (err) {
  console.error(`✗ css-lint: cannot read ${file}: ${err.message}`);
  process.exit(1);
}

const violations = [];
const lines = src.split('\n');

/** Replace CSS block comments with spaces while keeping newlines for line numbers. */
function stripCommentsPreserveLines(input) {
  return input.replace(/\/\*[\s\S]*?\*\//g, (match) => match.replace(/[^\n]/g, ' '));
}

/** Split a selector list on commas outside `(...)` and `[...]`. */
function splitSelectorsTopLevel(selectorList) {
  const parts = [];
  let parenDepth = 0;
  let bracketDepth = 0;
  let quote = '';
  let start = 0;
  for (let i = 0; i < selectorList.length; i++) {
    const ch = selectorList[i];
    if (quote) {
      if (ch === '\\') {
        i++;
      } else if (ch === quote) {
        quote = '';
      }
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '(') parenDepth++;
    else if (ch === ')') parenDepth = Math.max(0, parenDepth - 1);
    else if (ch === '[') bracketDepth++;
    else if (ch === ']') bracketDepth = Math.max(0, bracketDepth - 1);
    else if (ch === ',' && parenDepth === 0 && bracketDepth === 0) {
      const part = selectorList.slice(start, i).trim();
      if (part) parts.push(part);
      start = i + 1;
    }
  }
  const tail = selectorList.slice(start).trim();
  if (tail) parts.push(tail);
  return parts;
}

const commentFree = stripCommentsPreserveLines(src);
const commentFreeLines = commentFree.split('\n');

// Rule 1: !important
for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  if (line.includes('!important')) {
    violations.push({
      rule: 'no-important',
      line: i + 1,
      detail: line.trim(),
      message: 'Avoid !important — Obsidian review bot flags it. Use a chained selector for higher specificity instead.',
    });
  }
}

// Rule 2: :has() selector — scan comment-stripped text so comments never trigger.
for (let i = 0; i < commentFreeLines.length; i++) {
  const line = commentFreeLines[i];
  if (line.includes(':has(')) {
    violations.push({
      rule: 'no-has-selector',
      line: i + 1,
      detail: line.trim(),
      message: 'Avoid :has() — Obsidian review warns it causes significant perf issues via broad selector invalidation. Use a direct class selector on the parent element instead.',
    });
  }
}

// Rule 3: Plugin-prefix scoping guard (#1133 / #1178).
// Reads complete preludes up to `{` (handling multi-line lists and next-line `{`),
// descends into conditional/grouping at-rules (`@media`, `@supports`, etc.),
// rejects host-only scopes (`.theme-dark`, `.is-mobile`, `:root .modal-content`),
// and splits selector lists only at commas outside parentheses/brackets.
const PLUGIN_PREFIX_RE = /llm-wiki|wiki-|karpathy/;
const GROUPING_AT_RULE_RE = /^@(?:media|supports|container|layer|scope|document)\b/i;

const blockStack = [];
let prelude = '';
let preludeLine = 0;
let lineNo = 1;
let quote = '';

for (let i = 0; i < commentFree.length; i++) {
  const ch = commentFree[i];
  if (ch === '\n') lineNo++;

  if (quote) {
    prelude += ch;
    if (ch === '\\') {
      if (i + 1 < commentFree.length) {
        if (commentFree[i + 1] === '\n') lineNo++;
        prelude += commentFree[++i];
      }
    } else if (ch === quote) {
      quote = '';
    }
    continue;
  }

  if (ch === '"' || ch === "'") {
    quote = ch;
    if (!prelude.trim()) preludeLine = lineNo;
    prelude += ch;
    continue;
  }

  if (ch === '{') {
    const insideAtGroup = blockStack.every((kind) => kind === 'at-group');
    const selector = prelude.trim();
    if (insideAtGroup && selector) {
      if (selector.startsWith('@')) {
        blockStack.push(GROUPING_AT_RULE_RE.test(selector) ? 'at-group' : 'at-leaf');
      } else {
        blockStack.push('rule');
        const parts = splitSelectorsTopLevel(selector);
        for (const part of parts) {
          if (part === ':root') continue;
          if (!PLUGIN_PREFIX_RE.test(part)) {
            violations.push({
              rule: 'plugin-prefix-scoping',
              line: preludeLine || lineNo,
              detail: part.replace(/\s+/g, ' '),
              message: 'Selector must include a plugin prefix (e.g. .llm-wiki-*, .wiki-*, .karpathy*) or be standalone :root.',
            });
          }
        }
      }
    } else {
      blockStack.push('rule');
    }
    prelude = '';
    preludeLine = 0;
    continue;
  }

  if (ch === '}') {
    blockStack.pop();
    prelude = '';
    preludeLine = 0;
    continue;
  }

  if (ch === ';' && blockStack.every((kind) => kind === 'at-group')) {
    prelude = '';
    preludeLine = 0;
    continue;
  }

  if (!prelude.trim() && ch.trim()) {
    preludeLine = lineNo;
  }
  prelude += ch;
}

if (violations.length === 0) {
  console.log(`✓ css-lint: ${file} passed (0 violations)`);
  process.exit(0);
}

console.error(`✗ css-lint: ${file} — ${violations.length} violation(s)\n`);
for (const v of violations) {
  console.error(`  ${file}:${v.line}  [${v.rule}]  ${v.detail}`);
  console.error(`    → ${v.message}\n`);
}
process.exit(1);
