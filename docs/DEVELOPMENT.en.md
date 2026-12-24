[← README](../README.en.md) · [한국어](DEVELOPMENT.ko.md) · **English**

# Build and test

Run these commands from the repository root. You can build and test the app without a game client or an AI account.

| Task | Requirements |
| --- | --- |
| Run the app | Go 1.24 or later. The executable embeds the web assets and the initial catalog. |
| Run the logic tests or build for Windows x64 | Go and Node.js 22.18 or later. Packaging also requires Python 3. |
| Build a universal Mac app | macOS, Go, Python 3 and Xcode command line tools with Swift and the WebKit SDK |
| Run browser integration tests | Chrome and a Node.js environment where `require('playwright')` works |

[Run locally](#run) · [Build packages](#package) · [Tests](#tests) · [Rebuild the catalog](#catalog) · [Source files](#source)

<a id="run"></a>

## Run with a temporary profile

```sh
go run . -temporary -no-open -offline
```

Open the `http://127.0.0.1:PORT/` address printed in the terminal. Select **Exit** to stop the temporary server. You can use each flag independently.

| Flag | Effect |
| --- | --- |
| `-temporary` | Stores the session in a temporary folder separate from your regular profile. |
| `-no-open` | Disables automatic browser launch and shutdown on idle. |
| `-offline` | Disables scheduled updates for this session. Links, manual update checks and AI requests can still access the network. |

For everyday use, run `go run .`. To test the global Quick check shortcut and app menus on macOS, build the native app below.

<a id="package"></a>

## Build packages

**Windows x64** — The following script runs Go tests, `go vet` and Node.js tests before cross-compiling the executable and creating the ZIP.

```sh
python3 scripts/package_windows.py
```

**macOS** — Run these commands on a Mac to bundle Apple Silicon and Intel executables in a single app and run the WebKit self-test with a temporary offline profile.

```sh
python3 scripts/package_mac.py
dist/ExileGuide.app/Contents/MacOS/ExileGuide --self-test
```

Once both packages are ready, create the source ZIP and checksum file. On macOS, use the second command to verify the checksums.

```sh
python3 scripts/release.py
(cd dist && shasum -a 256 -c SHA256SUMS.txt)
```

| Output in `dist/` | Contents |
| --- | --- |
| `ExileGuide.exe`, `ExileGuide-Windows-x64.zip` | Windows executable and a ZIP containing the executable and user guides |
| `ExileGuide.app`, `ExileGuide-macOS-universal.zip` | Mac app and its ZIP archive |
| `ExileGuide-Source.zip` | Source code, Korean and English READMEs and guides, screenshots and bundled game data |
| `SHA256SUMS.txt` | Checksums for the three ZIPs and the Windows executable |

The Windows executable is unsigned. The Mac app has a local ad hoc signature and has not been notarized by Apple. Checksums let you verify that files match. The packaging scripts compare each copy of `LICENSE`, `NOTICE.txt` and `THIRD_PARTY_LICENSES.md` with the original. Review the [third-party terms](../THIRD_PARTY_LICENSES.md) before public distribution.

<a id="tests"></a>

## Tests

```sh
go test ./...
go vet ./...
node --test scripts/*.test.mjs
node scripts/check-builds.mjs
node scripts/check-damage.mjs
node scripts/check-tags.mjs
```

`check-tags.mjs` checks raw skill gem tags, including unreviewed gems, against searchable filters. Pass a catalog JSON path to check another snapshot. Unlisted tags and their gems are reported with exit code 1. Support-only and Spirit-only tags are outside this check. Run `finder-smoke.cjs` and `tag-audit-smoke.cjs` on separate temporary servers to test the filters and a simulated catalog update.

`check-builds.mjs` varies the class, Ascendancy and goal across 231 skill gems and checks paths with 113 regular passive points and 8 Ascendancy points. `check-damage.mjs` uses simulated weapons and enemies to test damage values, support gems and conditional effects. Use the [test sheet](GUIDE.en.md#worksheet) to compare estimates with your character’s in-game DPS.

### Browser tests

Start a [fresh temporary server](#run) for each test. Each script shuts down its server when it finishes. Replace the example address with the one printed in your terminal.

```sh
node scripts/english-smoke.cjs http://127.0.0.1:12345/
```

| File in `scripts/` | Coverage |
| --- | --- |
| `smoke.cjs` | Home screen, Database, Passive Tree and Progression |
| `english-smoke.cjs` | Language switching, restarts, input retention, narrow screens and fallback text for partial translations |
| `build-smoke.cjs` | Restoring builds, insufficient Spirit, gear comparisons and passive allocation |
| `dps-smoke.cjs` | Switching between Mapping and Boss fights, weapon comparisons and measured values |
| `volley-sheet-smoke.cjs` | Multipliers by charge count, estimation error, independent inputs, reset and print layout |
| `quick-gear-smoke.cjs` | Enabling and disabling the shortcut and assessing items with simulated operating system events |

Run `GEM_BROWSER_TEST=1 go test -count=1 -run TestGemBrowser` to test gem analysis with a mock AI provider. It covers fresh analyses, reuse of saved results and deletion.

The main workflows were tested on an Apple Silicon Mac with Chrome. These tests do not cover Windows or Intel Mac hardware, live AI accounts, in-game hotkeys or exclusive fullscreen mode. They cannot establish whether using the app could lead to account penalties.

<a id="catalog"></a>

## Rebuild the catalog

Skip this step for a regular build. The following commands access external sources or overwrite data in the repository. Review the data providers’ terms first.

1. Run `python3 scripts/sources.py --refresh` to download the public lists into `.cache/`. This requires Python 3 and curl.
2. Run `python3 scripts/catalog.py` to regenerate `web/data/catalog.json` and `scripts/snapshot.json` from the pinned versions. The snapshot records source URLs and SHA-256 hashes. The script stops if the versions differ.
3. Run `python3 scripts/english_items.py --download` to cross-check English item text. Omit `--download` to use only the cache.
4. For a new patch, review name-to-ID mappings, values, exclusions and manually curated recommendations. Update the pinned versions and rerun the tests.

Run `EXILE_LIVE_TEST=1 go test -run '^TestLiveUpdate$' -v -count=1` only when you need a full comparison with public sources. This test uses a temporary directory and accesses the network.

<a id="source"></a>

## Source files

| Area | Key files |
| --- | --- |
| Local server and Mac app | [main.go](../main.go), [macos/main.swift](../macos/main.swift) |
| Localization | [Adding a language pack (Korean)](../LOCALIZATION.md), [language list](../web/locales/index.json), [web/i18n.js](../web/i18n.js) |
| Patches and data validation | `update.go`, `catalog.go`, `validation.go`, `ascendancy.go`, `spirit.go`, `gear_affixes.go` |
| Gems and passives | `web/build-guide.js`, `web/skill-rules.js`, `web/gem-planner.js`, `web/gems.js`, `web/ascendancy.js`, `web/tree-ui.js`, `web/optimizer.js` |
| Gear and progression | `web/gear-plan.js`, `web/quick-assess.js`, `quick_gear*.go`, `web/planner.js`, `web/planner-ui.js` |
| Damage and synergies | `damage_data.go`, `web/damage-data.js`, `web/dps.js`, `web/dps-mods.js`, `web/charge-mods.js`, `web/synergy.js`, `web/dps-ui.js` |
| AI requests and saved results | `ai.go`, `gem_context.go`, `gem_analysis.go`, `web/gem-ai.js` |

[English README](../README.en.md) · [Player guide](GUIDE.en.md) · [한국어](DEVELOPMENT.ko.md)
