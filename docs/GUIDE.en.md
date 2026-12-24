[← README](../README.en.md) · [한국어](GUIDE.ko.md) · **English**

# Exile Guide 0.12.0 · Player guide

Pick a skill, find out what makes it stronger, then test one change at a time. You can do the entire walkthrough offline without an AI account. Use the globe menu at the top right to switch to **English**.

[Build finder](#finder) · [First build](#build) · [Passive tree](#tree) · [Gear](#gear) · [Unique items](#uniques) · [Stat efficiency](#efficiency) · [DPS](#dps) · [Test sheet](#worksheet) · [Progression](#planner) · [AI](#ai) · [Privacy](#privacy) · [Data](#data)

<a id="finder"></a>

## Find a build

On the **Build Guide** home screen, choose **Find builds by unique item**, **Find builds by skill gem** or **Find builds by tag**. Lock one unique to narrow results to skills that can work with that item.

1. Open the **Warrior + Bleeding example** and add **Melee**. Each result matches every selected tag. Your class gives certain weapon groups priority while keeping other groups available.
2. Check whether the gem inflicts Bleeding itself. Conditional picks may need Physical hit damage and a separate source of chance to inflict Bleeding. If there are no matches, remove a tag or unlock the item.
3. Pick a skill and class. You can also select an Ascendancy. Preview support gems, passive candidates, modifiers by slot and unique items.
4. **Apply build** sets the selected class and main gem and returns supports to automatic selection. **Mapping** and **Boss fights** share the locked item and tags. Enter actual item rolls separately in [DPS check](#dps). Your in-game gear and passives stay unchanged.

**When combining Impale and Armour Break**, select a result to check its requirements. For example, use another skill to fully break the enemy’s Armour before firing **High Velocity Rounds** to gain its additional effect. To Impale on hit, manually socket **Impale** support. The planner leaves this support out of automatic picks because it prevents the supported attack from extracting Impales.

### Read the tag results

Expand or collapse any of the eight categories. **Search tags** checks all 79 filters in English and Korean. For example, “Armour Break” and “방어구파괴” find the same tag. Select × next to a chosen tag to remove just that filter.

| Label | Example |
| --- | --- |
| Gem tag | **Buff** includes **Emergency Reload**. The label comes from the gem itself. |
| Direct effect | **Incinerate** uses stored Fuel to Ignite enemies. Check the skill description for its resource requirements. |
| Conditional effect | **Spiral Volley** chains to other targets when it consumes a Frenzy Charge. |
| Uses an existing effect | **Fragmentation Rounds** consumes Freeze to cause a shrapnel explosion. Freeze the target first. |
| From gear | Pin **Sculpted Suffering** and select **Armour Break**. **Earthquake** qualifies because hits with that weapon break Armour. |
| From a support gem | Read which support enables the effect. Check warnings about sockets, tiers and manual selection. |

Results match every selected tag. The effects may require different setups. For instance, the **Pin** support prevents Stun buildup on **Flash Grenade**. Look for conflict warnings before applying a build. Selecting a tag alone does not change DPS.

The app checks skill gem tags at startup and after applying new catalog data. Select **Check tags** to see missing labels and affected gems. Select an unlisted tag to look it up in the Database. New mechanics mentioned only in descriptions and numerical balance changes still need separate review.

<a id="build"></a>

## 1. Start with a skill

**For a guided trial**, open **Spiral Volley example** in **Build Guide** or **Passive Tree**. You can also open it from Spiral Volley's entry in **Database**. This exercise leaves your own build and saved analyses intact, even if automatic AI analysis is enabled.

1. Read how to gain and spend a Frenzy Charge. In the bundled example, cast Sniper's Mark and land a critical hit to gain a charge. Then use Spiral Volley.
2. Select **Apply to level 90 tree**. Switch between **Main tree** and **Deadeye** to see which passives help you gain charges, hold more of them or benefit when you spend them.
3. In **Plan all passive points**, change the budget and choose **Calculate allocation**. Select **Exit example** to return to your build. If a patch changes any required effect, the guide may suspend the example.

**For your own build**, open **Build Guide → Choose skill → Bow → Spiral Volley**. Set **Class** to Ranger, **Ascendancy** to Deadeye, **Character level** to 90 and **Total Spirit** to 60 for a practice setup. Use your real values when planning upgrades.

| Tab | What to do |
| --- | --- |
| **Triggers & combos** | Read the extra effect and how to activate it. Expand **Source text** to check the wording. |
| **Support gems** | Set **Main gem level** and **Support sockets**. Untick a suggestion to try another gem. Check family conflicts, penalties and resource costs. |
| **Spirit gems** | Enter Spirit reserved by other skills only. Link supports to see any extra reservation or shortfall. Try Combat Frenzy and Wind Dancer. In this snapshot, Combat Frenzy needs a Freeze, Electrocute or Pin and has a cooldown. Check that your build can supply charges against a boss. |
| **Passive allocation** | Enter the extra points and Ascendancy points you actually earned. Choose **Apply to tree**. |
| **Gear advice & review** | Pick a slot and armour type. Compare the available modifiers with the stats your character needs. |
| **Stat efficiency** | [Compare the DPS gains from two modifiers](#efficiency) and check the top choices for a slot. |
| **DPS check** | Use one set of assumptions for both options, then change one input and compare the result. |

**Finding gems.** The picker and **Database → Skill gems** organise gems by their [engraving categories](https://poe2db.tw/us/Skill_Gems). Your main category comes first. A shared gem appears once in the full list and in each relevant category. Check the gem text for actual weapon restrictions. The guide supplies its own category icons.

<a id="tree"></a>

## 2. Plan a passive tree

Open **Passive Tree**, choose your class, then select an Ascendancy. Click a node to inspect its effect, path, choices and unlock requirements. The guide starts at your class's starting point and accounts for class-specific effects. It shows one short path by number of connections, avoiding other class starts and keystones as intermediate steps. It cannot see your existing in-game allocations or special jewels.

**Use level 90 budget** assumes 89 points from levels, 24 extra [campaign points](https://mgn.gg/poe2/passive-points-calculator) and 8 Ascendancy points if you chose an Ascendancy. Adjust these for your character. The guide plans one weapon set at a time.

> [!IMPORTANT]
> **Level 90 Deadeye · Bow · Toxic Domain example** in **Plan all passive points** changes your current class, skill and level. Use the separate Spiral Volley exercise above if you want to preserve your current setup.

### Read the recommendation

- On the main tree, check Fervour for maximum Frenzy Charges and Viridi’s Will for extra lightning damage. Look for the bonus to attacks after spending a charge by its effect text, since the English display name can differ from the original node name. In Deadeye, Avidity helps when you gain charges and Thrilling Chase can double the benefits of spending them.
- The **hit index** compares expected damage per hit before and after allocation. It uses recognised increases and reductions, a fixed critical hit chance and a starting critical damage bonus of 100%. Check conditional multipliers, uptime, conversion, accuracy, resistances, chains, timing, equipment requirements and survival separately.
- For Toxic Domain, the index compares pustule explosions as area attacks with the same poison buildup. Projectile damage does not directly scale that explosion in the model. For indirect skills such as minions and warcries, the planner uses relevant nodes, resources and defence.
- Choose **Compare DPS by passive** after applying a route. Check whether a modest damage gain justifies the connecting points and any lost defences.

<details>
<summary>How the planner searches</summary>

The planner searches outwards from all allocated nodes. It compares 33 main-tree searches with different starting targets, distance weights and priorities, then tries replacing end nodes. The Ascendancy search uses a separate budget and considers relevant secondary effects to break damage ties. Special unlock paths and keystones are excluded from automatic allocation.

The guide checks connectivity, duplicates and point budgets. It keeps up to 16 results in this window and clears them when new data loads. The search can miss a stronger route. Use the DPS calculator to compare the candidates under the same conditions.

The bundled [GGG export](https://github.com/grindinggear/poe2-skilltree-export) includes 27 named Ascendancies with 525 nodes including starts. Abyssal Lich uses Lich connections and 13 replacement effects from the export. Korean class labels draw on the [Ascendancy list](https://poe2db.tw/kr/Ascendancy_class).

</details>

<a id="gear"></a>

## 3. Decide whether to keep an item

| Your question | Where to look |
| --- | --- |
| Which stats should I seek? | **Build Guide → Gear advice & review**. Enter the slot, armour type and item level to see examples of eligible prefixes and suffixes. |
| What would I lose? | Enter your current stats, targets and item requirements. Try **Boots comparison example** to see how an upgrade can create a shortfall. For a suggested unique, expand **Compare roll ranges with equipped item**. |
| How do these two items differ? | In **Compare Gear**, paste the equipped item and the candidate for the same slot. Check the excluded lines below the totals. |
| Does one item fit my build? | Open **Quick check** using the lightning icon. Paste the complete item text and select **Check this item**. |

Use Korean or English item text including class, rarity, name and modifiers. **Compare Gear** reads nine types of fixed, single-stat modifiers and all-elemental resistance. Physical weapon DPS equals average listed physical damage multiplied by attacks per second. Review conditional effects, modifier ranges and equip restrictions in game. The guide does not price items.

For **Quick check**, first set your level, Ascendancy, weapon category and skill. Paste your current item and choose **Pin as equipped**. For rings, choose the one you plan to replace. Without a pinned item, the guide first checks **Gear advice & review**, then **Compare Gear**. If it can read both attack weapons' damage, speed and critical stats for a supported skill, it can also estimate skill DPS with your gems, passives and trigger settings.

### Optional shortcut

1. In **Quick check**, choose **Shortcut after copying**, then **Enable shortcut**. It starts off. Choose the platform default, F9 or F10. Only one check shortcut can be active.
2. Open **Test the shortcut without the game**. Select the practice bow text, copy it yourself and press your check shortcut.
3. For an actual item, use the steps for your system.

| System | How to check |
| --- | --- |
| **Windows** | With PoE 2 in front, hover over the item and press **Ctrl+C** yourself. If the check is missed, copy again, then press **Alt+Shift+G** or your chosen key. Switching windows too quickly or pressing Ctrl and C almost simultaneously can prevent detection. |
| **macOS** | Copy the description, then press **Option+Shift+G** or your chosen key. Depending on your keyboard, F9 and F10 may require **Fn**. |

The shortcut only checks a fresh copy. It skips anything copied before activation or already read. Results stay visible for about 7.5 seconds. Exclusive full-screen mode can hide the result, so you can also review it in **Quick check**.

> [!TIP]
> The selected shortcut works across apps. Disable it before changing keys or when finished. Closing or reloading the window disables it.

<a id="uniques"></a>

### Unique item encyclopedia

1. Open **Database → Unique items** and choose **Bow** under weapons. Search by name, base type or modifier in Korean or English.
2. Search for `Quill Rain` and select **Compare**. Change the search to `Widowhail`, select **Compare** again and choose **Compare items**. With Lightning Arrow, weigh Quill Rain’s faster attacks against its 40% less Attack Damage. Widowhail boosts bonuses from your equipped quiver, so check its modifiers too.
3. Star items to save them in **Favourites** on this device. **Reset** clears the search, filters and sort order. The comparison stays in this window until you select **Clear**.

**Build picks** shows up to three candidates per slot from **Gear advice & review**. **Level met** checks only your character level. Select an item to check attribute requirements and verify any missing modifiers or actual rolls in game.

Use **Main skill** to show items with modifiers that may affect your current skill. This includes drawbacks, so the list can differ from **Build picks**.

Select an item and expand a line under **Related skill gems by modifier**. For example, expand **40% less Attack Damage** on Quill Rain to find Lightning Arrow and Spiral Volley. Select a gem to read its description, then choose **Back to unique items** to return to the same place. Browsing gems keeps your current build intact.

Local rules identify active gems with **Direct** or **Conditional** links. Actual DPS changes depend on your build. **General** includes character stats and skills granted by the item itself. **Check source** marks a modifier the app cannot classify. A gem may still be affected even if it is missing from the list.

<a id="efficiency"></a>

### How much is one modifier worth?

In **Build Guide → Stat efficiency**, try two options with the same main skill and combat conditions. The guide applies A and B separately to the same DPS baseline.

For example, a practice weapon with 10–20 physical damage averages 15. With no existing local physical damage increase, **10% increased physical damage** adds 1.5 on average, while **1–3 added physical damage** adds 2. These are weapon damage gains before skill multipliers and enemy defences.

1. Select **Enter item A** and paste your weapon text in **DPS check → Gear swap → Current gear A**. Return to **Stat efficiency** and check **Local increases already included in weapon stats**. Leave unknown values blank. Enter 0 only when you know there is no increase. Adding a modifier already included in the displayed damage would count it twice.
2. Open **Stat weights and equivalents** to check the effect of one extra unit and see how much of another stat would match modifier A. Move the slider in **Scaling and breakpoints** to see when the preferred option changes.
3. Under **Top modifiers by gear slot**, set the slot, maximum item level and roll. Choose **Use as B** to compare a suggested value. Check the life and resistance targets you entered in **Gear advice & review** separately.

Quick check, Compare Gear and unique item details also show estimates for supported modifiers. Check which bonuses you would lose when swapping items. Effects skipped because of unknown values or conditions may still matter in game. The calculations run locally without AI.

<a id="dps"></a>

## 4. Compare damage per second

Start from your own main skill in **Build Guide → DPS check**. Set the actual gem level. For Spiral Volley, choose the gem through **Choose skill** so you can use your own weapons and measurements.

1. **Base stats**. For attacks, select **Load sample weapons A and B** or paste actual weapon descriptions under **Gear swap**. Each pasted weapon's listed stats take precedence on that side. For spells, start with gem damage. Check accuracy, conversion, increases and speed. Avoid entering bonuses twice.
2. **Trigger conditions**. Enable only effects you can sustain. Spiral Volley has separate bonuses for spending at least one charge and for each charge spent. Enable both if both apply. If charge gain per second is blank, the calculator uses your uptime estimate. For Toxic Domain, enter the actual number of pustule explosions per second.
3. **Mapping** and **Boss fights** each keep their own gem choices and goal. The first switch copies your current selection. Class, skill and level are shared. Both scenarios use one target. For bosses, check effects that depend on kills.
4. **Enemy & ailments**. Enter enemy armour and resistances, then review effective chance and duration for poison, ignite and bleed.
5. **Passive effects**. Compare individual changes at a fixed connection cost, then compare connected paths. Travel and defensive nodes can have value beyond damage.
6. **Measurements**. Compare like quantities from the same conditions. You can also enter total damage and elapsed time. Keep up to ten individual comparisons per scenario in the current window.

### What the calculator can estimate

The bundled version checks synergy for all 231 skills. It estimates base hits for 163, including 11 that need extra inputs such as shield values or trigger frequency. It withholds direct-hit estimates for 68 skills where the available evidence is insufficient. The model offers 22 selectable conditional effects across 20 skills. Verify the base values of secondary hits before including them.

**Confidence describes input and model coverage.** It cannot tell you how closely the result matches the game. Review included and excluded effects before relying on a difference.

<details>
<summary>Damage model, assumptions and reference links</summary>

- After [conversion](https://poe2db.tw/us/Damage_conversion), the model adds applicable increases and applies each more multiplier separately. The starting [critical damage bonus](https://poe2db.tw/us/Critical_Damage_Bonus) is 100%. By default [penetration](https://poe2db.tw/us/Resistance_penetration) lowers positive resistance as far as zero and applies only to hits.
- The physical damage model samples 12 values in the damage range and evaluates normal and critical hits separately, assuming a 90% cap on armour reduction. The [armour constants](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/dev/src/Modules/Data.lua) and [defence calculation](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/dev/src/Modules/CalcDefence.lua) informed this estimate.
- The [ailment magnitude](https://poe2db.tw/us/Buff_Debuff_Magnitude) and [ignite](https://poe2db.tw/us/Ignite) models estimate average stacks from evenly spaced hits, independent rolls and finite stack limits. Short fights, attack preparation, extra hits and effects where only the strongest instance applies can produce large differences.
- The optional [Spiral Volley](https://poe2db.tw/kr/Spiral_Volley) model applies the [Thrilling Chase](https://poe2db.tw/Thrilling_Chase) doubling chance to the per-charge component only. Its interaction with the one-time bonus is uncertain. The model multiplies both bonuses for the same hit. This option starts off.
- [Toxic Domain](https://poe2db.tw/kr/Toxic_Domain) uses the pustule explosion component alone. The domain's displayed multiplier is excluded. Data updates can change level values and effect text. Changes to formulas may require a new app version.

</details>

<a id="worksheet"></a>

## 5. Test Spiral Volley against your own results

Open **DPS check → Measurements → Spiral Volley test sheet**. Select **Use current A** to copy the estimate or enter your own. Sample weapons contain invented values. Use only observations from the game in the measurement fields.

### Test the charge effect

Keep the weapon, target, supports and buffs fixed. Record successful, non-critical single hits for **0**, **1** and **3** Frenzy Charges spent. Separate multiple values with spaces. Exclude other damage sources and doubled charge effects. The bundled gem can hit each target once even though it fires 25 arrows.

| Charges spent | Model using the bundled gem text | Expected ratio before defences |
| --- | --- | --- |
| 0 | Baseline | 1× |
| 1 | 2 × (1 + 0.60) | 3.2× |
| 3 | 2 × (1 + 3 × 0.60) | 5.6× |

These are **hypotheses** from the snapshot's 100% more damage on consumption and 60% more per charge. The sheet divides each measured mean by the zero-charge mean. If either modifier is missing from the current gem data, it withholds the theoretical ratios. Armour and damage variation can affect the observed ratios.

### Test sustained DPS

Enter total damage and elapsed seconds for each fight under the same conditions. Longer runs carry proportionally more weight.

- **Measured DPS** = total damage across all valid fights ÷ total seconds across those fights.
- **Signed error** = (estimated DPS − measured DPS) ÷ measured DPS × 100%. A positive value means the estimate was high. The percentage is undefined at zero measured DPS.

Sheets are separate for each scenario and gem level. **Reset sheet** preserves the individual comparisons. **Print or save as PDF** before reloading or closing the window.

<a id="planner"></a>

## 6. Plan your next upgrade

**Progression** includes five tools. Gear comparison and update checks are available separately.

| Tool | First step |
| --- | --- |
| **Leveling** | Choose class, skill, level, points and a priority such as damage, survival or mana. Without a budget the guide uses level minus one. Shared nodes count once. |
| **Build check** | Enter life and resistance targets, available mana, uses per second and supports. An actual cost per use overrides the gem's base value. |
| **Act rewards** | Track 26 major rewards across Acts 1–6. Confirm each reward in the game before marking it complete. |
| **Crafting guide** | Choose rarity and a spending limit. The basic sequence stops at uniques and special item states. |
| **Simulation** | Compare two routes with different gear and point limits. Expand the list of conditional effects excluded from totals. |
| **Compare Gear** | Review the changes and possible losses for two items in one slot. |
| **Check for updates** | See what changed for the selected skill and current suggestions. |

<a id="ai"></a>

## 7. Ask AI about a gem or passive allocation

AI is optional. Automatic analysis starts off. Requests can incur charges. Keep game credentials out of questions and check which data will be sent.

1. In **Build Guide → Set up AI analysis**, choose a provider and model ID. Cloud providers require a key. For Ollama enter the installed local model name. An Ollama cloud model can send data off-device.
2. Choose **Save settings only** and use **Analyse now** when needed. Alternatively enable automatic requests for a selected gem or class without a matching saved analysis.
3. Check the recommendation against the gem text and its detailed effects. For Spiral Volley, separate gaining charges, spending at least one and scaling with the number spent. The bundled data has extra effect lines for 224 skills. The other seven rely mainly on descriptions and tags. Level 20 values are examples.
4. Choose **Prioritise these passives**, confirm your level, points and Ascendancy, then **Calculate allocation**. Check how many recommendations fit each budget. To compare without AI priorities, clear that option and recalculate.
5. **Analyse again** requests a new result. Invalid results leave the last valid report intact. **Delete saved analysis** removes the matching report for the current language, skill, class, provider and model.

Gem analysis receives a shortlist of up to 36 main-tree notables, up to five notables per eligible Ascendancy, and selected related skills, supports and uniques. Text matching and distance can miss synergies. The guide checks IDs, branch membership and reachability. A valid ID does not guarantee sound advice.

**Ask AI about this allocation** sends the notable nodes and metrics for up to five candidate routes. The app accepts a candidate number, checks the route and budget, and displays it in the guide. An invalid selection leaves the existing route intact.

Supported integrations include [OpenAI Responses](https://developers.openai.com/api/docs/guides/text/), [Gemini's compatible API](https://ai.google.dev/gemini-api/docs/openai), [Claude Messages](https://platform.claude.com/docs/en/api/overview) and [Ollama Chat](https://docs.ollama.com/api/chat).

<a id="privacy"></a>

## 8. Understand what stays on your device

The guide runs independently of PoE 2. It does not open the game process, read game files, logs, network packets or the screen, send input to the game, or call game servers or account APIs. Review [GGG's developer policy](https://www.pathofexile.com/developer/docs) before use. This product isn't affiliated with or endorsed by Grinding Gear Games in any way.

**When shortcuts are enabled**, the guide reads clipboard text at most once per manual trigger. It does not subscribe to clipboard changes. Windows checks the foreground window title for the game's copy shortcut, then compares the window, clipboard owner process ID and copy sequence. It uses no keyboard hook or keystroke log. The separate check key is system-wide.

| Location | Contents |
| --- | --- |
| Current window | Pasted gear, pinned comparison items, latest verdict, diagnostic inputs, calculated paths, DPS values, test sheets, measurement history and API keys. Save measurements before closing. |
| `profile.json` | Language, class, skill, level, favourites, progression, build settings, gem choices for the current skill's scenarios and AI preferences. Changing class or skill clears the previous alternate scenario. |
| `gem-analysis-v1` | Validated reports, timestamps and hashes of evidence and instructions, separated by language, gem, class, provider and model. |
| `updates-v1` | Public data, the previous copy, hashes and update status. |

Storage is under `~/Library/Application Support/ExileGuide` on macOS and `%APPDATA%\ExileGuide` on Windows.

- **Ask AI** lets you preview the guide data sent with your question. Gem analysis sends the selected gem's evidence, class and related candidates. Quick-check gear stays local. The app shares the provider key across AI features in this window and does not write keys or raw AI requests and responses to the profile.
- You can reopen matching saved analyses without a key. Startup, language changes and patch updates only check local analyses. A level change or unrelated patch can reuse a report. Changed evidence invalidates it. Reports from 0.5.0 remain on disk but are ignored.
- The interface is served only on a random port at `127.0.0.1`. Local requests check the host, API session header and origin for changes. Windows opens Edge or the default browser. On Mac, closing the native WebKit window stops the bundled service.

<a id="data"></a>

## 9. Check data versions and updates

The initial snapshot was collected on **22 December 2026**. Open **Sources** for the versions actually loaded. Public sources can lag behind a patch. Check the game text and [official patch notes](https://www.pathofexile.com/forum/view-forum/2212) before relying on a recommendation.

| Bundled source | Coverage |
| --- | --- |
| [GGG tree](https://www.pathofexile.com/developer/docs/data) · 1.0.0 preview | 4,267 main nodes and 10 classes, plus 27 Ascendancies. English stats are preserved. Matching names and values help align Korean descriptions. |
| [RePoE](https://repoe-fork.github.io/poe2/) · 1.0.0.5.3 and [PoE2DB](https://poe2db.tw/kr/Skill_Gems) | 231 skill gems matched by English names and engraving categories. 195 have primary resource values for levels 1–20 before supports or passives. |
| Supports | 484 gems. 228 main skills have listed candidates. Tame Beast, Bind Spectre and Detonate have none in this snapshot. |
| [Spirit gems](https://poe2db.tw/kr/Spirit_Gems) | 60 gems. The guide accounts for minion and curse counts and extra support reservation where supported. In-game modifiers can change the total. |
| [Equipment modifiers](https://poe2db.tw/kr/Modifiers) | 7,219 slot and tier rows. A modifier can occur in several rows. |
| [Bases](https://poe2db.tw/kr/Items) and [uniques](https://poe2db.tw/kr/Unique_item) | 1,695 bases and 462 uniques, matched by English name and available requirements. Values come from Korean listings. Individual drops and rolls remain unverified. |

**Update schedule.** Use **Check for updates** to turn automatic checks on or off. When enabled, the app checks the [tree revision](https://github.com/grindinggear/poe2-skilltree-export) and RePoE version on first launch and every six hours while open. Overdue checks run at next launch. A new version or a 72-hour interval triggers a full comparison, including Korean listings. Manual full checks are available every ten minutes.

**If an update fails**, the guide keeps its previous data. It checks versions before and after collection, patch compatibility, data shape, gem references, level costs and class paths. Ordinary failures retry after an hour. Rate limits delay retries for at least six hours. After an interrupted update, the next launch verifies the saved files.

**After an update**, finish editing or close the active dialog to see new data. Review changes since the last applied snapshot and recheck selected supports, Spirit reservation and passives. Changed effects can suspend hand-written tips and suggestions. Some new equipment lines may remain in Korean. Updates download data only. Campaign notes, crafting advice, bundled translations and calculation rules may require an app update.

[Back to README](../README.en.md) · [Data and licence notices](../THIRD_PARTY_LICENSES.md) · [한국어](GUIDE.ko.md)
