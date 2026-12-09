/**
 * One-off port script: converts the English easy-vibe VitePress docs into
 * Astro Starlight content. Run: node scripts/port-en.mjs
 *
 * Inputs (downloaded upstream repo):
 *   SRC_DOCS  = <upstream>/docs/en
 *   SRC_ROOT  = <upstream>/docs        (for /images and zh-cn image assets)
 * Outputs:
 *   src/content/docs/**  (one .md per page)
 *   public/**            (copied image assets)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC_DOCS = process.env.SRC_DOCS || '/tmp/easy-vibe-dl/easy-vibe-main/docs/en';
const SRC_ROOT = process.env.SRC_ROOT || '/tmp/easy-vibe-dl/easy-vibe-main/docs';
const OUT_DOCS = path.join(root, 'src/content/docs');
const OUT_PUBLIC = path.join(root, 'public');

const usedImages = new Set();

function walk(dir) {
	const out = [];
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) out.push(...walk(full));
		else out.push(full);
	}
	return out;
}

// Upstream has both `foo.md` and `foo/index.md` for one topic
// (debugging-art). Starlight cannot have two pages at the same slug, so give
// the loose file a distinct slug.
const SLUG_OVERRIDES = {
	'appendix/2-development-tools/debugging-art': 'appendix/2-development-tools/debugging-art-principles',
};

function slugPath(absFile) {
	// <SRC_DOCS>/a/b/index.md  -> a/b
	// <SRC_DOCS>/a/b.md        -> a/b
	// <SRC_DOCS>/index.md      -> index
	let rel = path.relative(SRC_DOCS, absFile).replace(/\\/g, '/');
	if (rel.endsWith('/index.md')) rel = rel.slice(0, -'/index.md'.length);
	else if (rel === 'index.md') rel = 'index';
	else if (rel.endsWith('.md')) rel = rel.slice(0, -3);
	return SLUG_OVERRIDES[rel] || rel;
}

function toTitleCase(slug) {
	const base = slug.split('/').pop();
	return base
		.split('-')
		.map((w) => (w.length ? w[0].toUpperCase() + w.slice(1) : w))
		.join(' ');
}

function stripScriptBlocks(md) {
	return md.replace(/<script[\s\S]*?<\/script>\s*/g, '');
}

function stripRelatedArticles(md) {
	// Drop the trailing <RelatedArticlesSection ... /> component.
	return md.replace(/<RelatedArticlesSection[\s\S]*?\/>\s*$/m, '');
}

// VitePress containers -> Starlight asides.
function convertContainers(md) {
	const map = {
		info: 'note',
		tip: 'tip',
		warning: 'caution',
		danger: 'danger',
		details: 'note',
	};
	return md.replace(/^:::\s*(info|tip|warning|danger|details)\b[^\n]*\n([\s\S]*?)^:::\s*$/gm, (m, kind, body) => {
		const label = map[kind] || 'note';
		const cleaned = body.replace(/^\s+|\s+$/g, '');
		return `:::${label}\n${cleaned}\n:::`;
	});
}

function renderNavCard(attrs) {
	const get = (k) => {
		const m = attrs.match(new RegExp(`${k}="([^"]*)"`));
		return m ? m[1] : '';
	};
	const href = get('href');
	const title = get('title');
	const description = get('description');
	const icon = get('icon');
	const slug = href.replace(/^\/en\//, '').replace(/\/$/, '');
	const iconPart = icon ? `${icon} ` : '';
	return `- ${iconPart}[${title}](/${slug})${description ? ` — ${description}` : ''}`;
}

// <NavGrid> wrapped list of <NavCard/> -> markdown bullet list.
function convertNavGrid(md) {
	return md.replace(/<NavGrid>([\s\S]*?)<\/NavGrid>/g, (m, inner) => {
		const cards = [...inner.matchAll(/<NavCard\b([\s\S]*?)\/>/g)].map((c) => renderNavCard(c[1]));
		return `${cards.join('\n')}\n`;
	});
}

// <TabItem label="X">content</TabItem> -> "#### X\n\ncontent"; drop <Tabs> wrapper.
function convertTabs(md) {
	md = md.replace(/<TabItem\s+label="([^"]*)">([\s\S]*?)<\/TabItem>/g, (m, label, body) => `#### ${label}\n\n${body.replace(/^\s+|\s+$/g, '')}\n`);
	md = md.replace(/<\/?Tabs\s*>/g, '');
	return md;
}

// <ClientOnly><StepBar :items="[{ title: 'A', description: 'B' }, ...]" /></ClientOnly>
// becomes an ordered list of steps.
function convertStepBar(md) {
	return md.replace(/<ClientOnly>\s*<StepBar[\s\S]*?\/>\s*<\/ClientOnly>/g, (block) => {
		const items = [...block.matchAll(/title:\s*'([^']*)',\s*description:\s*'([^']*)'/g)];
		if (!items.length) return '';
		return `${items.map(([, t, d]) => `1. **${t}** — ${d}`).join('\n')}\n`;
	});
}

// Remove any leftover standalone JSX/Vue components that we cannot render.
function stripUnknownComponents(md) {
	return md
		.replace(/^\s*import\s[^\n]*\n/gm, '')
		// Self-closing custom components with a capitalized name -> drop.
		.replace(/<[A-Z][A-Za-z0-9]*\b[^>]*\/>\s*/g, '')
		// Paired custom components we cannot render -> keep inner content only.
		.replace(/<\/?ClientOnly\s*>/g, '')
		.replace(/<(ChapterIntroduction|ArticleGrid|ArticleCard|CategoryIndex|LearningPathCompact|StageAssignmentCard|ProductJourney|Tabs|TabItem)\b[^>]*>/g, '')
		.replace(/<\/(ChapterIntroduction|ArticleGrid|ArticleCard|CategoryIndex|LearningPathCompact|StageAssignmentCard|ProductJourney|Tabs|TabItem)\s*>/g, '');
}

// Rewrite image/link paths and record assets to copy.
function rewritePaths(md, slug) {
	const depth = slug.split('/').length; // path components under content root

	// 1) ../../../zh-cn/... or ../../../../zh-cn/... -> /zh-cn/... (copied into public)
	md = md.replace(/(?:\.\.\/)+zh-cn\//g, '/zh-cn/');

	// 2) root-absolute /images/... and /assets/... stay as-is (copied into public).
	// 3) bare relative image paths -> nothing to do here.
	usedImages.add(slug);
	return md;
}

function ensureFrontmatter(md, slug) {
	// Pull the existing frontmatter (VitePress title/description) if present.
	let fm = '';
	let body = md;
	if (md.startsWith('---')) {
		const end = md.indexOf('\n---', 3);
		if (end !== -1) {
			fm = md.slice(3, end).trim();
			body = md.slice(end + 4).replace(/^\s*\n/, '');
		}
	}

	const fmTitle = (fm.match(/^title:\s*(.+)$/m) || [])[1];
	const fmDesc = (fm.match(/^description:\s*(.+)$/m) || [])[1];

	// Use the first H1 as the page title, and drop it: Starlight renders the
	// frontmatter title as the page H1.
	const h1 = body.match(/^#\s+(.+?)\s*$/m);
	const title = fmTitle ? fmTitle.replace(/^["']|["']$/g, '') : h1 ? h1[1] : toTitleCase(slug);
	if (h1) body = body.replace(/^#\s+(.+?)\s*\n+/m, '');

	const lines = [`title: ${JSON.stringify(title)}`];
	if (fmDesc) lines.push(`description: ${fmDesc}`);
	return `---\n${lines.join('\n')}\n---\n\n${body.replace(/^\s*\n/, '')}`;
}

// Apply `fn` only to the prose parts of the document, leaving fenced code
// blocks untouched. Code blocks can legitimately contain JSX-like tags.
function mapProse(md, fn) {
	const parts = md.split(/(^```[\s\S]*?^```\s*$|^~~~[\s\S]*?^~~~\s*$)/m);
	return parts
		.map((part, i) => (i % 2 === 1 ? part : fn(part)))
		.join('');
}

function convert(srcAbs) {
	const slug = slugPath(srcAbs);
	let md = fs.readFileSync(srcAbs, 'utf8');
	md = stripScriptBlocks(md);
	md = stripRelatedArticles(md);
	// Component conversions run on prose only, so tags inside code samples stay.
	md = mapProse(md, (s) => convertNavGrid(s));
	md = mapProse(md, (s) => convertStepBar(s));
	md = mapProse(md, (s) => convertTabs(s));
	md = mapProse(md, (s) => stripUnknownComponents(s));
	md = convertContainers(md);
	md = rewritePaths(md, slug);
	md = ensureFrontmatter(md, slug);
	return { slug, md };
}

function main() {
	fs.rmSync(OUT_DOCS, { recursive: true, force: true });
	fs.mkdirSync(OUT_DOCS, { recursive: true });

	const files = walk(SRC_DOCS).filter((f) => f.endsWith('.md'));
	const slugs = [];
	for (const f of files) {
		const { slug, md } = convert(f);
		slugs.push(slug);
		const outFile = path.join(OUT_DOCS, `${slug}.md`);
		fs.mkdirSync(path.dirname(outFile), { recursive: true });
		fs.writeFileSync(outFile, md);

		// Copy the page-local `images/` directory that sits next to the source
		// markdown, so relative `./images/...` references keep working.
		const srcImages = path.join(path.dirname(f), 'images');
		if (fs.existsSync(srcImages)) {
			copyTree(srcImages, path.join(path.dirname(outFile), 'images'));
		}
	}

	// Copy image assets: root public (images and referenced files). Skip files
	// this repo owns itself, so a re-run does not clobber our robots.txt,
	// sitemap, or the favicons copied from the happy-llm template.
	const PUBLIC_SKIP = new Set([
		'robots.txt',
		'sitemap.xml',
		'llms.txt',
		'logo.png',
		'hero-logo.png',
		'style.css',
		'assets',
	]);
	copyTree(path.join(SRC_ROOT, 'public'), OUT_PUBLIC, PUBLIC_SKIP);

	const zhFiles = walk(path.join(SRC_ROOT, 'zh-cn')).filter((f) => !f.endsWith('.md'));
	let copied = 0;
	for (const f of zhFiles) {
		const rel = path.relative(SRC_ROOT, f);
		if (!rel.startsWith(`zh-cn${path.sep}`)) continue;
		const dest = path.join(OUT_PUBLIC, rel);
		fs.mkdirSync(path.dirname(dest), { recursive: true });
		fs.copyFileSync(f, dest);
		copied++;
	}

	console.log(`Pages: ${slugs.length}`);
	console.log(`zh-cn assets copied: ${copied}`);
	fs.writeFileSync(path.join(root, 'scripts/.slugs.json'), JSON.stringify(slugs.sort(), null, 2));
}

function copyTree(src, dest, skip = new Set()) {
	if (!fs.existsSync(src)) return;
	for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
		if (skip.has(entry.name)) continue;
		const s = path.join(src, entry.name);
		const d = path.join(dest, entry.name);
		if (entry.isDirectory()) copyTree(s, d);
		else {
			fs.mkdirSync(path.dirname(d), { recursive: true });
			fs.copyFileSync(s, d);
		}
	}
}

main();
