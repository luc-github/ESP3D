# ESP3D screen UI

Touch-screen web UI for a phone, built from the TS35 mobile design in
[`design/ts35-mobile`](design/ts35-mobile/DESIGN.md). Same toolchain as
[`../embedded`](../embedded) (webpack, gzip, C header), in TypeScript.

**UI only for now.** Printer state is simulated in `src/core/printer.ts`
(heaters warm up, prints progress, endstops follow the position). Every action
already calls `printer.send()` with the Marlin G-code from DESIGN.md; that is
where the ESP3D transport plugs in later.

```sh
npm install
npm run front      # dev server on http://localhost:8088 (opens the browser)
npm run dev        # same + mock ESP3D backend on :8080 (config/server.js)
npm run typecheck  # tsc --noEmit
npm run build      # pack -> dist/index.html.gz -> dist/screen.h
```

The production build is a single page with JS and CSS inlined, compressed with
zopfli (standard gzip format): about 22.5 KB. `config/minify-templates.js`
strips the whitespace inside the screens' HTML templates, which terser leaves.

The build does not touch the firmware sources yet: `config/buildheader.js`
writes `dist/screen.h` only (set `FIRMWARE_HEADER_PATH` there to copy it into
`esp3d/src/modules/http/`). Format with `python tools/format_sources.py`.

## Layout

| Path | What |
|---|---|
| `src/index.ts` | Routes (DESIGN.md §7 navigation map) and app start |
| `src/core/app.ts` | Screen base class, hash router, toast and confirm sheet |
| `src/core/morph.ts` | DOM patching, so re-renders keep taps and focus |
| `src/core/printer.ts` | Mock printer model + the G-code each action sends |
| `src/core/ui.ts`, `icons.ts` | Shared components (header, switch, segmented, stat) and icons |
| `src/screens/*.ts` | One file per screen |
| `src/style.css` | Design tokens and component styles |

Screens are addressed by hash: `#/main`, `#/preheat`, `#/keypad?h=e0`, `#/files`,
`#/printing`, … An optional `back=<route>` parameter sets where the header's
back button goes. On first load with a saved job the app opens `#/recovery`
(DESIGN.md §7); tap **Not now** to reach Home.
