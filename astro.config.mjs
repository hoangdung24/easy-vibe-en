// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import sitemap from '@astrojs/sitemap';
import { unified } from '@astrojs/markdown-remark';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { sidebar } from './src/sidebar.mjs';

const SITE = 'https://easy-vibe-en.hoangdung24.workers.dev';

// https://astro.build/config
export default defineConfig({
	site: SITE,
	markdown: {
		// Sätteri, Astro 7's default processor, has no remark/rehype hooks, so switch
		// to unified to get remark-math + rehype-katex for KaTeX math blocks.
		processor: unified({
			remarkPlugins: [remarkMath],
			rehypePlugins: [rehypeKatex],
		}),
	},
	build: {
		// Ship page CSS as one cacheable /_astro/*.css file, linked with a
		// single <link>. The combined sheet is ~95 KB (KaTeX alone is ~60 KB,
		// used by only 11 of 186 pages), so inlining it on every page would
		// repeat it across the whole site and inflate TTFB and LCP for no
		// benefit. Astro still inlines any sheet small enough to be worth it.
		inlineStylesheets: 'auto',
	},
	integrations: [
		starlight({
			title: 'Easy-Vibe',
			description: 'English edition of the Easy-Vibe AI coding guide (datawhalechina/easy-vibe)',
			customCss: ['./src/styles/custom.css'],
			favicon: '/favicon.ico',
			components: {
				// Injects the font preload <link> into every page's <head>.
				Head: './src/components/Head.astro',
			},
			social: [{ icon: 'github', label: 'GitHub', href: 'https://github.com/datawhalechina/easy-vibe' }],
			sidebar,
		}),
		sitemap({
			// Keep noindex pages out of the sitemap so the two signals agree.
			filter: (page) => page !== `${SITE}/stage-3/ai-advanced/langgraph-advanced-rag/`,
		}),
	],
});
