# Contributing

## Setup

1. Install dependencies with `bun install`.
2. Start the app with `bun run dev`.

## Before opening a PR

1. Run `bun run test`.
2. Run `bun run build`.
3. If needed, format with `bun run fmt`.

## Guidelines

- Keep changes focused and small.
- Use React function components and hooks.
- Use shadcn/ui components and Tailwind utilities. Add components with
  `bunx shadcn@latest add <name>`. Do not edit files in `src/components/ui/`;
  wrap them in `src/components/` instead, so `shadcn add` stays conflict-free.
- Change theme tokens through the
  [t128n design](https://github.com/t128n/design) registry, not in
  `src/index.css` by hand. Install or update the theme with
  `bunx shadcn@latest add t128n/design/t128n`; it resolves from GitHub, so
  `registries` in `components.json` stays `{}`. The formatter skips
  `src/index.css`, so shadcn can update it without duplicating rules. Do not
  add another component library or token system.
- Keep `src/lib/core/` free of React, DOM, network, and filesystem access.
- Add `bun:test` coverage for core behavior changes.
- Include a clear summary in the pull request template.
