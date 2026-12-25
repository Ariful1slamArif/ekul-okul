# Ekul Okul: notes for Claude Code

A turn-based river tactics game. TypeScript, Canvas 2D, Vite, Capacitor. Read `docs/GDD.md` before changing any rule.

## Commands
`npm run dev`, `npm run build`, `npm test`, `npm run test:e2e` (needs `npx playwright install chromium` once). Before every commit: build, unit tests and browser tests must pass.

## Rules
- `src/core` stays pure: no DOM, no Date, no Math.random. Same input, same river. The daily river depends on it.
- The preview must always equal what the flood does. Both call `flood()`. Never make a second version of the rules for the preview.
- If a rule changes, run `npm run levels` (about 15 minutes) and the tests. `tests/solutions.json` must give three stars on every level.
- Every text goes in both `src/i18n/en.ts` and `src/i18n/bn.ts`.
- Saves: never break old ones. If the shape changes, raise `SAVE_VERSION` and add a migration step in `unwrap()`, with a test that opens an old save.
- No ads, trackers, accounts or outside requests. The browser tests fail on any outside request.
- Never claim something works unless it was run. Update `docs/QA.md` with real results.

## Git
Ariful Islam is the only author. No co-author line, no "Generated with" line, no session link. Small commits, clear messages, never force-push. No signing keys in the repository.
