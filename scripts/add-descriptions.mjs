/**
 * One-off backfill: add a `description:` to Markdown docs that lack one.
 * The description is derived from the page's own intro text, so no prose is invented.
 * Usage: node scripts/add-descriptions.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DOCS = path.join(root, 'src/content/docs');
const MAX = 155;

function walk(dir, out = []) {
	for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
		const p = path.join(dir, e.name);
		if (e.isDirectory()) walk(p, out);
		else if (e.name.endsWith('.md')) out.push(p);
	}
	return out;
}

// Strip Markdown syntax so the text reads cleanly in a search result excerpt.
function clean(text) {
	return text
		.replace(/!\[[^\]]*\]\([^)]*\)/g, '') // images
		.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1') // links -> label
		.replace(/`([^`]+)`/g, '$1') // inline code
		.replace(/^\s{0,3}(>|#{1,6}\s|[-*+]\s|\d+\.\s)/gm, '') // block markers
		.replace(/[*_~]/g, '') // emphasis
		.replace(/<[^>]+>/g, '') // html tags
		.replace(/^\s*[\p{Extended_Pictographic}\uFE0F\u200D]+\s*/u, '') // leading emoji
		.replace(/^\s*(Learning|Study)\s+Guide\s*[:：]\s*/i, '') // "Learning Guide:" prefix
		.replace(/[ \t]+/g, ' ')
		.replace(/\s+([.,;:!?])/g, '$1') // no space before punctuation
		.replace(/\s+/g, ' ')
		.trim();
}

// Split body into blocks separated by blank lines, skipping aside containers (:tip etc).
// Prefer the bold "hook" line inside the first aside (it summarizes the page);
// fall back to the first plain prose paragraph.
function hookFromAside(text) {
	const m = text.match(/^\s*:::[a-z]+\s*\n([\s\S]*?)\n:::/m);
	if (!m) return '';
	const inner = m[1];
	const bold = inner.match(/\*\*([^*]+?)\*\*/);
	if (bold) {
		// A hook line alone can read as a question; if the aside has follow-on
		// prose, join it so the description actually summarizes the page.
		const after = clean(inner.slice(inner.indexOf(bold[0]) + bold[0].length));
		const hook = clean(bold[1]);
		if (after.length >= 12) {
			const joined = `${hook} ${after}`.replace(/\s+([.,;:!?])/g, '$1').replace(/\s+/g, ' ').trim();
			return joined;
		}
		if (hook.length >= 30) return hook;
	}
	const c = clean(inner);
	return c.length >= 40 ? c : '';
}

function firstProse(text) {
	const body = text.replace(/^---\n[\s\S]*?\n---\n?/, '');
	const blocks = body.split(/\n\s*\n/);
	for (const raw of blocks) {
		const b = raw.trim();
		if (!b) continue;
		if (/^:::|^```|^<[a-z]/i.test(b)) continue; // aside fences, code, html
		if (/^[-*+]\s|^\d+\.\s|^\|/.test(b)) continue; // lists, tables
		if (/^#{1,6}\s/.test(b)) continue; // headings
		const c = clean(b);
		if (c.length >= 40 && !isLeadIn(c)) return c;
	}
	return '';
}

// A lead-in like "After completing this chapter, you will gain" promises a list
// that the next block holds; on its own it is not a usable excerpt.
function isLeadIn(text) {
	const t = text.toLowerCase().replace(/[^a-z ]/g, '').trim();
	return (
		t.length < 70 &&
		/\b(you will|youll|we will|well|this (chapter|article|section))\s+(learn|gain|cover|explore|understand|see|discuss|master|walk)\b/.test(
			t,
		)
	);
}

// Fit to MAX chars: cut on the last sentence boundary that fills most of the
// budget; if sentences are very short, keep filling until MAX then ellipsis.
function trim(text) {
	if (text.length <= MAX) return text.replace(/[.,;:]+$/, '');
	const window = text.slice(0, MAX + 1);
	const breaks = [...window.matchAll(/[.?!。]["'”’)]?\s/g)].map((m) => m.index + m[0].length - 1);
	if (breaks.length) {
		const best = breaks[breaks.length - 1];
		if (best >= 60) return text.slice(0, best).trim();
	}
	const lastSpace = window.slice(0, MAX).lastIndexOf(' ');
	return text.slice(0, lastSpace > 40 ? lastSpace : MAX).replace(/[,;:]+$/, '') + '…';
}

const files = walk(DOCS);
let changed = 0;
let skipped = [];
for (const f of files) {
	const text = fs.readFileSync(f, 'utf8');
	const fm = text.match(/^---\n([\s\S]*?)\n---\n?/);
	if (!fm) continue;
	if (/^description:/m.test(fm[1])) continue;

	const desc = trim(hookFromAside(text) || firstProse(text));
	if (!desc || desc.length < 40) {
		skipped.push(path.relative(DOCS, f));
		continue;
	}
	const escaped = desc.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
	const newFm = fm[0].replace(/^(title:.*)$/m, `$1\ndescription: "${escaped}"`);
	const out = text.replace(fm[0], newFm);
	if (out === text) {
		skipped.push(path.relative(DOCS, f));
		continue;
	}
	fs.writeFileSync(f, out);
	changed++;
}

console.log(`Added descriptions: ${changed}`);
if (skipped.length) console.log(`Skipped (no prose found): ${skipped.length}\n  ${skipped.join('\n  ')}`);
