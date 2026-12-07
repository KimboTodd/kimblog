# Kim's Blog

Personal blog, a streaming AI chatbot, and a browser game.

**Live:** [kimbo.dev](https://www.kimbo.dev) · **Game:** [DropChain](https://www.kimbo.dev/dropchain-react)

## What's inside

- **Posts** — Markdown in `_posts/`, statically generated with Next.js (Pages Router). Frontmatter parsed by `gray-matter`, rendered with `markdown-to-jsx`.
- **Kimbot** — chatbot embeddable in any post via `<Chatbot />`, streaming from OpenAI through `pages/api/bot.ts`.
- **DropChain** — a falling-block puzzle game (React; desktop only for now).

## Stack

Next.js 16 · React 19 · TypeScript · Tailwind CSS 4 · Biome · Playwright · Bun · Vercel

## Develop

```bash
bun install
bun run dev        # http://localhost:3000
```

| Script | Does |
| --- | --- |
| `bun run build` / `start` | Production build / serve it |
| `bun run lint` / `format` | Biome check / fix |
| `bun run typecheck` | `tsc` |
| `bun run test` | Playwright E2E (build first) |

The chatbot needs `OPENAI_API_KEY` in `.env` (optional: `AI_TEMP`, `AI_MAX_TOKENS`).

## Deploy

Every push to `main` deploys to production on Vercel.

Started from Vercel's [blog-starter](https://github.com/vercel/next.js/tree/canary/examples/blog-starter).
