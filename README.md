# Easy-Vibe (English Edition)

An English edition of [Easy-Vibe](https://github.com/datawhalechina/easy-vibe), a hands-on guide to AI coding ("vibe coding") originally written in Chinese by [Datawhale](https://github.com/datawhalechina).

The English prose comes from the project's own English translation. Code blocks, commands, and reference citations stay as they appear upstream.

## Contents

| Section | Directory | Topic |
|---|---|---|
| Vibe Stories | [`src/content/docs/vibe-stories/`](src/content/docs/vibe-stories/) | Real learner stories |
| Stage 1 | [`src/content/docs/stage-1/`](src/content/docs/stage-1/) | AI product manager: workflow and a web prototype |
| Stage 2 | [`src/content/docs/stage-2/`](src/content/docs/stage-2/) | Full-stack development and deployment |
| Stage 3 | [`src/content/docs/stage-3/`](src/content/docs/stage-3/) | Advanced, cross-platform, and AI-native apps |
| Appendix | [`src/content/docs/appendix/`](src/content/docs/appendix/) | Computer science and engineering reference |

## Website

The site uses [Astro](https://astro.build) + [Starlight](https://starlight.astro.build). It deploys to Cloudflare Workers as static assets.

```bash
npm install
npm run dev      # local dev server
npm run build    # build to dist/
npm run deploy   # build and deploy with wrangler
```

### Build pipeline

`npm run build` runs `astro build`, then `node scripts/build-sw.mjs`, which writes a Workbox service worker into `dist/`.

### Content porting

The `scripts/` directory holds the one-off tools that ported the upstream VitePress docs:

- `port-en.mjs` — converts `docs/en/**` Markdown into Starlight content, converting VitePress containers to Starlight asides and copying image assets.
- `gen-sidebar.mjs` — generates `src/sidebar.mjs` from the ported docs tree.

## Deployment

The site builds to static files and ships on Cloudflare Workers:

```bash
npx wrangler deploy
```

`wrangler.jsonc` sets the worker name (`easy-vibe-en`) and serves `./dist` as static assets.

## License

The original Easy-Vibe guide is licensed under CC BY-NC-SA 4.0 by Datawhale. This edition follows the same license.
