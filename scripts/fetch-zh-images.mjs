/**
 * Downloads the zh-cn image assets referenced by the ported English docs.
 * The upstream repo is too large to clone reliably for this, so fetch each
 * file from raw.githubusercontent.com with retries.
 *
 * Run: node scripts/fetch-zh-images.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DOCS = path.join(root, 'src/content/docs');
const OUT = path.join(root, 'public');
const RAW = 'https://raw.githubusercontent.com/datawhalechina/easy-vibe/main/docs';
const CONCURRENCY = 8;

function walk(dir) {
	const out = [];
	for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
		const f = path.join(dir, e.name);
		if (e.isDirectory()) out.push(...walk(f));
		else out.push(f);
	}
	return out;
}

// Collect every distinct /zh-cn/... asset referenced by the ported docs.
function collect() {
	const set = new Set();
	const re = /\/zh-cn\/[^")> ]+\.(?:webp|png|jpe?g|gif|svg)/g;
	for (const f of walk(DOCS).filter((f) => f.endsWith('.md'))) {
		const text = fs.readFileSync(f, 'utf8');
		for (const m of text.matchAll(re)) set.add(m[0]);
	}
	return [...set].sort();
}

async function fetchWithRetry(url, dest, tries = 4) {
	for (let i = 1; i <= tries; i++) {
		try {
			const res = await fetch(url, { headers: { 'User-Agent': 'easy-vibe-port' } });
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			const buf = Buffer.from(await res.arrayBuffer());
			if (buf.length === 0) throw new Error('empty body');
			fs.mkdirSync(path.dirname(dest), { recursive: true });
			fs.writeFileSync(dest, buf);
			return true;
		} catch (err) {
			if (i === tries) {
				console.warn(`FAIL ${url}: ${err.message}`);
				return false;
			}
			await new Promise((r) => setTimeout(r, 500 * i));
		}
	}
}

async function main() {
	const refs = collect();
	console.log(`Referenced zh-cn assets: ${refs.length}`);

	let ok = 0;
	let fail = 0;
	const queue = [...refs];
	async function worker() {
		while (queue.length) {
			const ref = queue.shift();
			const dest = path.join(OUT, ref.replace(/^\//, ''));
			if (fs.existsSync(dest)) {
				ok++;
				continue;
			}
			const url = RAW + ref; // ref starts with /zh-cn/...
			const res = await fetchWithRetry(url, dest);
			if (res) ok++;
			else fail++;
		}
	}
	await Promise.all(Array.from({ length: CONCURRENCY }, worker));
	console.log(`Downloaded: ${ok}, failed: ${fail}`);
}

main();
