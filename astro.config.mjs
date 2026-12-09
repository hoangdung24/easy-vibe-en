// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import sitemap from '@astrojs/sitemap';
import { unified } from '@astrojs/markdown-remark';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { sidebar } from './src/sidebar.mjs';

// https://astro.build/config
export default defineConfig({
	site: 'https://easy-vibe-en.hoangdung24.workers.dev',
	markdown: {
		// Sätteri, Astro 7's default processor, has no remark/rehype hooks, so switch
		// to unified to get remark-math + rehype-katex for KaTeX math blocks.
		processor: unified({
			remarkPlugins: [remarkMath],
			rehypePlugins: [rehypeKatex],
		}),
	},
	build: {
		// Inline all page CSS into the HTML. The stylesheet is a small
		// render-blocking CSS request on every page, so a request costs more
		// than the bytes.
		inlineStylesheets: 'always',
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
		sitemap(),
	],
});
