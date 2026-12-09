/**
 * Generates public/og-image.png (1200x630) for social sharing cards.
 * Composes the favicon mark on a dark panel with the site name and tagline.
 * Usage: node scripts/make-og-image.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const icon = path.join(root, 'public/favicon-512x512.png');
const out = path.join(root, 'public/og-image.png');

const W = 1200;
const H = 630;
const iconSize = 200;

const iconBuf = await sharp(icon).resize(iconSize, iconSize).png().toBuffer();

const svg = `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
	<defs>
		<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
			<stop offset="0" stop-color="#0b1020"/>
			<stop offset="1" stop-color="#1b2a5b"/>
		</linearGradient>
	</defs>
	<rect width="${W}" height="${H}" fill="url(#bg)"/>
	<text x="440" y="300" font-family="Helvetica, Arial, sans-serif" font-size="86" font-weight="700" fill="#ffffff">Easy-Vibe</text>
	<text x="442" y="370" font-family="Helvetica, Arial, sans-serif" font-size="38" fill="#c7d2fe">Learn AI coding, ship real products.</text>
	<text x="442" y="430" font-family="Helvetica, Arial, sans-serif" font-size="30" fill="#8ea0d6">Datawhale's Easy-Vibe guide, English edition</text>
</svg>`;

await sharp(Buffer.from(svg))
	.composite([{ input: iconBuf, left: 180, top: (H - iconSize) / 2 }])
	.png()
	.toFile(out);

console.log(`Wrote ${path.relative(root, out)} (${fs.statSync(out).size} bytes)`);
