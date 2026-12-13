# ESP3D screen UI

Touch-screen web UI for a phone, built from the TS35 mobile design in
[`design/ts35-mobile`](design/ts35-mobile/DESIGN.md). Same layout and
outputs as [`../embedded`](../embedded) (one gzipped page plus a C header), built
with [Vite](https://vite.dev) instead of webpack, in TypeScript with
[Preact](https://preactjs.com) (TSX components, hooks).

**UI only for now.** Printer state is simulated in `src/core/printer.ts`
(heaters warm up, prints progress, endstops follow the position). Every action
already calls `printer.send()` with the Marlin G-code from DESIGN.md; that is
where the ESP3D transport plugs in later.

```sh
npm install
npm run front      # Vite dev server on http://localhost:8088 (opens the browser)
npm run dev        # same + mock ESP3D backend on :8080 (config/server.js)
npm run typecheck  # tsc --noEmit
npm test           # Vitest unit + component tests (test:watch, coverage)
npm run pack       # vite build -> dist/index.html.gz (the only page file)
npm run build      # typecheck + test + pack + dist/screen.h
```

The production build (`config/vite.config.mts`) inlines JS and CSS into
index.html (`vite-plugin-singlefile`), minifies the HTML and compresses it with
zopfli (standard gzip format), leaving only `dist/index.html.gz`: about 26 KB,
of which Preact is roughly 5–7 KB. JSX is compiled by Vite from tsconfig.json
(`jsxImportSource: "preact"`), so the dev server does full reloads, not hot swaps.

The build does not touch the firmware sources yet: `config/buildheader.js`
writes `dist/screen.h` only (set `FIRMWARE_HEADER_PATH` there to copy it into
`esp3d/src/modules/http/`). Format with `python tools/format_sources.py`.

## Layout

| Path | What |
|---|---|
| `src/index.tsx` | App start |
| `src/routes.ts` | Routes (DESIGN.md §7 navigation map), job-end redirect |
| `src/core/app.tsx` | App shell: hash router, `toast()`, `confirm()` sheet |
| `src/core/printer.ts` | Mock printer model + the G-code each action sends |
| `src/core/ui.tsx`, `icons.tsx` | Shared components (Header, Toggle, Seg, Stat, …) and icons |
| `src/screens/*.tsx` | One component per screen |
| `src/style.css` | Design tokens and component styles |

Screens are addressed by hash: `#/main`, `#/preheat`, `#/keypad?h=e0`, `#/files`,
`#/printing`, … Each screen gets the query string as `params`; an optional `back=<route>` parameter sets where the header's
back button goes. On first load with a saved job the app opens `#/recovery`
(DESIGN.md §7); tap **Not now** to reach Home.

## Tests

`test/` holds [Vitest](https://vitest.dev) tests, run in happy-dom with
[Testing Library](https://testing-library.com/docs/preact-testing-library/intro):

| File | Covers |
|---|---|
| `html.test.ts` | Formatting helpers |
| `printer.test.ts` | Mock printer model: state, the G-code each action sends, the 1 s simulation |
| `app.test.tsx` | Router, `toast()`, `confirm()` sheet, job-end redirect |
| `screens/*.test.tsx` | Every screen, rendered inside the real app and driven by clicks |

`test/setup.ts` fakes timers before the printer is created, so tests move the
printer clock explicitly (`tick()` in `test/helpers.tsx`) and each test starts
from a fresh printer. `npm run coverage` writes an HTML report to `coverage/`.
