<a id="top"></a>

<p align="center"><a href="README.md">한국어</a>　·　<strong>English</strong></p>

<h1 align="center"><img src="web/mark.svg" width="32" height="32" alt=""> Exile Guide</h1>

<p align="center">
  See what makes a skill stronger in <strong>Path of Exile 2</strong> and what you might lose when you swap gear.<br>
  <code>v0.12.0</code>　Windows x64 · macOS 13 or later　|　English · 한국어
</p>

<p align="center">
  <a href="#video">Video guides</a>　·　<a href="#start">Get started</a>　·　<a href="#example">Spiral Volley</a>　·　<a href="#gear">Check gear</a>　·　<a href="docs/GUIDE.en.md">Player guide</a>　·　<a href="docs/DEVELOPMENT.en.md">Build and test</a>
</p>

![Build Guide with Spiral Volley selected for a level 90 Deadeye, showing the language menu in the upper right](docs/images/preview.en.png)

<a id="video"></a>

## Video guides

### Find your build

[**Download the English build finder video**](docs/videos/build-finder.en.mp4?raw=true) · 2 min 26 sec · 720p MP4 · 9.84 MB · English captions and background music

<details>
<summary><strong>▶ Watch the 59-second silent preview</strong> · Find a Bleeding Warrior build, pin a unique bow and compare Physical damage modifiers</summary>

![English walkthrough of combining the Bleeding and Melee tags for a Warrior, pairing Quill Rain with Spiral Volley, and comparing 10% increased Physical damage with 1–3 added Physical damage](docs/images/build-finder.en.webp)

Full video　·　`00:12` Combine tags　·　`00:45` Find a skill gem　·　`01:01` Pin a unique　·　`01:50` Compare modifiers

</details>

### Follow along with your first build

[**Download the English video**](docs/videos/first-build.en.mp4?raw=true) · 1 min 28 sec · 720p MP4 · 8.87 MB · English captions and background music

<details>
<summary><strong>▶ Watch the silent preview</strong> · Pick Spiral Volley, plan Deadeye passives and compare boots</summary>

![English walkthrough of choosing Spiral Volley from the bow skills, checking Frenzy Charge effects, planning a level 90 Deadeye tree and comparing boots](docs/images/first-build.en.webp)

`00:04` Pick a skill　·　`00:18` Frenzy Charges　·　`00:33` Passive allocation　·　`01:03` Gear check

</details>

> [!WARNING]
> Exile Guide is an unofficial fan tool. Account penalties remain possible. Review [GGG’s third-party tool policy](https://www.pathofexile.com/developer/docs) before use.
>
> Recommendations, DPS estimates and AI answers can differ from the game. You decide how to use them. To the extent permitted by law, the developers and contributors accept no liability for account restrictions, lost items or currency, AI charges or other losses arising from use.

<a id="start"></a>

## Get started

**Try the guide without running the game or signing in to an AI service.** This repository includes the source and a bundled dataset. There is no officially signed installer.

### Run from source

With Git and [Go 1.24 or later](https://go.dev/dl/) installed, run the following commands. If you already have the source, run just the last line from the project folder.

```sh
git clone https://github.com/Namgilu/PoE2-helper.git
cd PoE2-helper
go run . -offline
```

The guide opens in a browser or an Edge app window. The `-offline` flag skips automatic data checks for this session. Run `go run .` to allow scheduled checks. Select **Exit** at the bottom of the page to stop the local service.

**Switch to English** using the language menu labelled **한국어** at the top right. The app remembers your choice. The links at the top of this README switch the documentation language only.

### If you built a desktop package

| Platform | Launch |
| --- | --- |
| Windows x64 | Extract the ZIP and run `ExileGuide.exe`. It opens in an Edge app window or your default browser. |
| macOS 13 or later · Apple Silicon / Intel | Extract the ZIP and open `ExileGuide.app`. Use this native window for the Mac gear shortcut. |

[Build a desktop package](docs/DEVELOPMENT.en.md#package) · [Plain-text guide](USER-GUIDE.en.txt)

## Find a build

Start on the **Build Guide** home screen with what you already know.

| Your starting point | Where to begin |
| --- | --- |
| A piece of gear you want to keep | **Find builds by unique item** lets you lock one unique and choose a compatible skill. |
| A favourite skill | **Find builds by skill gem** shows suggested supports and passives for your main gem. |
| A playstyle | **Find builds by tag** offers 79 tags in 8 categories. Search in English or Korean and check which conditions, items and supports make each effect work. |

Try the **Warrior + Bleeding example**. Results match every selected tag. Check which skills need another source of chance to inflict Bleeding. [Preview and apply a build](docs/GUIDE.en.md#finder)

<a id="example"></a>

## Try your first build with Spiral Volley

**How do you gain Frenzy Charges, and what improves when you spend them?** Explore a separate example without changing your saved build.

1. Open **Build Guide → Spiral Volley example**. Check how to gain a charge and which effects scale with the number consumed.
2. Select **Apply to level 90 tree**. The example uses 89 points from levelling, 24 extra points (113 in total) and 8 Deadeye Ascendancy points.
3. Open **Deadeye** and compare **Avidity** with **Thrilling Chase**. Avidity can grant an extra charge when you gain one. Thrilling Chase can double the benefits of spending charges.
4. Select **Exit example** to return to your build. Allocations apply only inside the guide.

<details>
<summary><strong>View the suggested Deadeye path</strong></summary>

![Deadeye Ascendancy tree with the allocated path highlighted in mint and Thrilling Chase selected](docs/images/deadeye.en.png)

</details>

To test damage, leave the example and select **Choose skill → Bow → Spiral Volley**. Open **DPS check → Measurements**. The [Spiral Volley test sheet](docs/GUIDE.en.md#worksheet) lets you compare hits after consuming 0, 1 and 3 Frenzy Charges. Print it or save it as a PDF before closing the window.

<a id="gear"></a>

## Should you swap those boots?

Open **Quick check → Try a boots swap**. The replacement gives you more movement speed and maximum life. But removing your old boots leaves you **13 Dexterity short** of equipping the new pair. Your fire resistance would also fall 27 percentage points below your target.

![Boots comparison highlighting the Dexterity and fire resistance shortfalls before listing the gains](docs/images/boots.en.png)

To compare your own gear, paste its English or Korean description. Choose **Pin as equipped** to compare future candidates for that slot. The guide does not estimate trade prices.

<details>
<summary><strong>Use a shortcut after copying an item</strong> · Off by default</summary>

In **Quick check**, choose a key and select **Enable shortcut**. Copy the item description yourself, then press your chosen shortcut.

| Platform | Default shortcut | Notes |
| --- | --- | --- |
| Windows | <kbd>Alt</kbd> + <kbd>Shift</kbd> + <kbd>G</kbd> | With PoE 2 in front, pressing <kbd>Ctrl</kbd> + <kbd>C</kbd> over an item can also trigger the check. |
| Mac app | <kbd>⌥</kbd> + <kbd>⇧</kbd> + <kbd>G</kbd> | Depending on your keyboard settings, function keys may require <kbd>Fn</kbd>. |

You can choose <kbd>F9</kbd> or <kbd>F10</kbd> on either platform. The shortcut also works in other apps, so turn it off when you finish. The guide reads clipboard text at most once per manual shortcut press.

[Supported item text and shortcut troubleshooting](docs/GUIDE.en.md#gear)

</details>

## Find the right tool

| Question | Where to go |
| --- | --- |
| Which skills and gear could I use for a Bleeding Warrior? | [Build finder · Lock a unique and combine tags](docs/GUIDE.en.md#finder) |
| Which support and Spirit gems fit my skill? | [Build Guide · Triggers and gem combinations](docs/GUIDE.en.md#build) |
| Which nodes can I reach with my remaining points? | [Passive Tree · Main tree and Ascendancy](docs/GUIDE.en.md#tree) |
| Which campaign rewards did I miss? What should I upgrade next? | [Progression · Rewards, diagnostics, crafting and simulation](docs/GUIDE.en.md#planner) |
| How does a new weapon or passive affect clearing and boss fights? | [DPS check · Gear and passive comparisons](docs/GUIDE.en.md#dps) |
| Which skill gems can a unique item affect? | [Database · Find related gems and compare uniques](docs/GUIDE.en.md#uniques) |
| Should my weapon have 10% increased physical damage or 1–3 added physical damage? | [Stat efficiency · Compare gains and rank modifiers by slot](docs/GUIDE.en.md#efficiency) |
| Can I ask why a node was recommended and reuse the answer? | [AI analysis · Providers and saved results](docs/GUIDE.en.md#ai) |
| Has a patch changed my skill or equipment? | [Database and update checks](docs/GUIDE.en.md#data) |

## Data and privacy

- **Bundled data** includes 231 skill gems, 484 support gems, 60 Spirit gems, 10 classes and 27 Ascendancies. The initial tree is `1.0.0 preview` and the RePoE build is `1.0.0.5.3`. Select **Sources** to check your current versions.
- **Updates** check public versions every six hours while the app is open and automatic updates are enabled. Failed validation leaves your existing data in place. After a patch, check the in-game description first.
- **Game interaction** is manual. The guide sends no input to the game and reads no game memory, files, screen images or logs. Pasted gear and measurements stay in the current window.
- **Optional AI** supports OpenAI, Google Gemini, Anthropic Claude and Ollama. Automatic analysis is off by default. External providers may charge for requests. Closing the window clears API keys. Gem reports are saved locally by language.

[Storage and data sharing](docs/GUIDE.en.md#privacy) · [Adding a language pack (Korean)](LOCALIZATION.md) · [Development and tests](docs/DEVELOPMENT.en.md)

## License

Only this project's original source code is licensed under the [Apache License 2.0](LICENSE). Game data, source text and its translations or adaptations, third-party software, images, trademarks and documentation are excluded. External content embedded in code retains its own terms. Review the [third-party licenses](THIRD_PARTY_LICENSES.md) and [attribution notices](NOTICE.txt).

This product isn't affiliated with or endorsed by Grinding Gear Games in any way.

[Back to top](#top) · [한국어 README](README.md)
