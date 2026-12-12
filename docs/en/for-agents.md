# For agents

[README](../../README.md) · [Niltavi Rules](https://github.com/niltavi/niltavi-rules#readme) · [Niltavi UI](https://github.com/niltavi/niltavi-ui#readme)

This repository is a DeepSeek Harness plugin bundle. It has no runtime code of its own beyond a generated client module that hands a token table to the client's theme service.

## Start here

1. Read `AGENTS.md` and the Niltavi project Skill it links.
2. Read `scripts/generate.mjs`. It is the only place colours are decided; `lib/client.js` and `lib/tokens.json` are generated from it and must not be edited by hand.
3. Check the installed client version with `dsh --version`. `engines.dsh` in `package.json` lists the versions the token names were taken from.

## Operation directory

| Task | Command or file |
| --- | --- |
| Rebuild the token layer | `npm run build` |
| Refresh the stock styles and the Niltavi palette, then rebuild | `npm run sync` (needs `/Applications/DeepSeek Harness.app` and a Niltavi UI checkout at `$NILTAVI_UI_DIR`, default `~/.cache/niltavi-ui/repo`) |
| Change how a colour is mapped | `scripts/generate.mjs`: `remapRgb()` for the general rule, `pins` for single tokens, the `darwin` object for the macOS sidebar |
| Install into the desktop app | `dsh plugin --profile desktop add <repo path>` for a working copy, or `niltavi-dsh-theme` for the npm release (`npm publish` needs the security key), then quit and reopen DeepSeek Harness |
| Change the Plugins page entry | `locale/en.json` and `locale/zh.json` for the title and description; `icon.svg` is written by `npm run icons` |
| Regenerate README screenshots | `npm install`, then `npm run screenshots` (needs Google Chrome; set `CHROME_PATH` otherwise) |
| Regenerate the app icon and favicons | `npm run icons` writes every file in `docs/assets/icon/` from the traced symbol in `scripts/icons.mjs`; the source print is `docs/assets/icon/source/print.png` |
| Regenerate the GitHub social preview | `npm run social-preview` renders `docs/assets/social/preview.html` to `docs/assets/social/social-preview.png` (1280×640); upload it under Settings → General → Social preview |
| Edit the sample data | `demo/trail-journal/` for files, `demo/mock-model.mjs` for the replies |

## How the theme applies

`package.json` declares the bundle (`dsh.bundle.patch`) and the client module (`dsh.client`). The client module injects the `theme` service and calls `ctx.theme.overrideTokens('niltavi', layer)` inside `ctx.effect`, so the override is removed when the plugin is disabled. Each token has a light and a dark value; the client switches them with the system appearance. On macOS (`data-platform="darwin"`) a second layer replaces the sidebar glass tokens with solid fills.

The desktop profile is managed by the app. `dsh` refuses `--dump-config` for it, and changes only load after a restart.

## Execute and report

Verify in an isolated home so the user's sessions are untouched. `demo/capture.mjs` shows the full setup: a temporary `DSH_HOME`, a web profile with this bundle added, and `dsh <profile> --no-open --port 0`, which prints a tokenised URL to open in a browser. Check both colour schemes, and report any rendered colour that is outside the Niltavi palette together with the token that produced it.

When a client update renames tokens, run `npm run sync`, compare the token count printed by the build with the previous one, and list new or missing tokens in the report.
