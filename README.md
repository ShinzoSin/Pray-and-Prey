# Pray and Prey

A browser strategy game for two to five players on a shared spherical world. Choose a race, protect your city, hunt neutral creatures with your champion, and spend their souls on units. Destroy every opposing city to win.

## Run the game

Use Node.js 22 or newer. Open a terminal in the `game` directory and run:

```sh
node server.mjs
```

Open [the local game](http://localhost:8080) in a desktop browser. The Node process serves the client and runs the authoritative simulation. Keep the terminal open while playing. To use a different port in PowerShell:

```powershell
$env:PORT = '8081'
node server.mjs
```

For a LAN match, each player opens the host computer’s reachable LAN address and port. Create a private lobby and share its code, or use the invite link when the lobby is opened through an address reachable by the other players. An invite containing `localhost` points each recipient back to their own machine. Everyone chooses a faction and readies up. The final ready player starts the match.

For internet play on the standalone server, serve the client and API from one reachable HTTPS address through a reverse proxy. Keep one Node process running for the duration of a match. Active rooms are in memory and restarting the standalone server ends them.

## Play

Choose a race to see its city and biome on the menu planet. Press **E** in battle to activate its commander skill. Practice starts a match with a computer opponent. In multiplayer, the last city standing wins.

Each planet starts with 20 total mana sources and 40 neutral animals. Wildlife stays gone after a kill. Neutral creatures drop one soul. A summoned unit drops a bundle worth its paid summon price. Select your commander or troops and click a bundle to assign a courier. Neutral and friendly bundles credit your treasury on pickup. Enemy bundles count as cargo until delivered to your surviving city. Damage from a rival player dislodges cargo. You can also drop it voluntarily or resume an interrupted delivery. Cargo keeps its original owner across drops and transfers. Your city supplies 4 mana/s. Each conduit adds 3 mana/s. Select a visible empty fountain, choose **Build conduit**, and your commander approaches and channels for four seconds. Each city has a dedicated construction allowance of 1 mana/s. A conduit reserves it for the four-second channel. Completion, interruption or defeat releases the reservation. You can build with zero souls and fully allocated army mana. Destroying a conduit releases the fountain for another player. Its biome fades over four seconds.

Each summon spends souls and reserves 1, 2, or 3 mana/s according to its tier. Reinforcements arrive beside the living commander and follow them. A completed summon waits through commander respawn. A supply deficit blocks purchases. After ten seconds it also slows army movement and attacks until supply recovers. The commander remains at full strength.

| Input | Action |
| --- | --- |
| Left-click / left-drag | Select a friendly unit or execute a contextual order / box-select visible friendly units |
| Shift + click or drag | Add units to the selection |
| Right-drag / scroll | Orbit / zoom. A short right-click issues no order. |
| Ctrl + 1–9 / 1–9 / double-tap a number | Save a group / select it / focus a surviving member |
| C / H / Space | Select and focus commander / focus city / focus latest city alert |
| E / Q | Racial skill / recall commander and nearby mobile troops |
| F / G | Follow commander / select a city or conduit and confirm permanent guard duty |
| A, then click / S | Attack-move / hold position |

Recall channels for two seconds. Damage or a commander movement order interrupts it. The camera follows the commander on arrival. A successful recall has a 60-second cooldown. A commander carrying souls must drop the bundle or deliver it before recalling. Loaded troops stay behind. Guards patrol within their post’s radius and automatically intercept attackers. Select a post to inspect its guards, or select a guard to see its post. Local move, hold and attack orders preserve the assignment. To replace a guard while the post stands, select it and confirm Sacrifice. Its soul bundle drops on the ground. Stationed city guards take 45% less damage and deal 50% more. Conduit guards take 28% less and deal 25% more. Losing a conduit releases surviving guards into field control.

Left-click land to move, a creature or enemy to attack, a soul to harvest, or an empty fountain to send the commander to build a conduit. Explicit skill and guard targeting takes priority. Water is impassable to every race, including Dragons. A shared 1,280-triangle globe mesh keeps every land tile connected. Units take land routes around bays. Cities, workshops, conduits, camps and reinforcements require dry sites. Recall can cross water to bring the field army home.

At victory every connected player can inspect the standings until choosing to return or play again. Each row records living units and sources at elimination or victory, peaks, starting souls, neutral harvests, friendly recoveries, enemy deliveries, spending, balance, and accepted gameplay actions per active minute. The destroyed capital is excluded from the eliminated player's final source count. Surviving guards and conduits are counted before cleanup. A squad order counts once. Camera actions, control-group changes, rejected commands, duplicated requests and autonomous behavior add no actions.

Refresh the same tab to reconnect. The match menu includes sound, graphics, and surrender controls. Numerical settings for mana, construction, recall and territorial effects live in the **balance** export in **dist/sim.mjs**. Each **dist/champion-<race>.js** module defines an original mesh. The battlefield loads the champion renderer and visible faction meshes on demand.

## Sound and combat effects

The first click or keypress enables audio. Music and Effects sliders and mute are available in the field guide and match options. Hearth and Map plays in the menu and during production. Mana at Dawn accompanies exploration, and local battles crossfade into Warning Call. The browser streams these MP3s on demand. Alt-click a visible creature to inspect it and hear its acknowledgement.

The sound bank contains 58 trimmed Suno one-shots. To rebuild it, run `python generate-audio.py "audio-sources/Pray and Prey - Complete Suno Effects.zip" "audio-sources/Pray and Prey - Conduit Soul and UI Effects.zip" "audio-sources/Pray and Prey - Capitals and Outcomes.zip"` from this directory. Use `--lame PATH` if Python cannot locate a LAME library with HIP decoding. Combat sounds and ink-style effects use the same numbered, visibility-filtered hit events.

## Build and verification

Run these commands in the directory containing **server.mjs**.

~~~sh
node build.mjs
node test.mjs
node test-terrain.mjs
node test-controls.mjs
node test-champions.mjs
node test-souls.mjs
node test-garrisons.mjs
node test-sieges.mjs
node test-world-audio.mjs
~~~

The Node server directly serves the browser assets. The build also packages the self-contained Worker in **dist/server/index.js**. The HTTP test suite starts and stops its own temporary loopback server.

| Check | Result |
| --- | --- |
| Multiplayer | Simulated HTTP clients completed 2-, 3-, 4- and 5-player matches. Duplicate races, concurrent summons, reconnect during city combat and victory reporting passed. |
| Territory and armies | Simulation tests passed for equal-distance expansion access, rival construction, construction reservation release, recapture, upkeep reservations, strain and recovery, commander-side spawning, guard combat buffs and release, interrupted recall, group ownership, and restoring a match mid-channel. |
| Controls | The client event-handler fixture passed near-side box selection, Shift-add, group recall and focus, right-drag orbit, guard confirmation, follow, mana construction, skill/recall keys, typing exclusion and camera alert focus. |
| Commander art | Mesh structure, finite geometry, distinct ability poses and return to idle passed for all five races. An observer in vision received the cast timestamp. A distant rival did not receive the commander entity. |
| Five-player simulation | On Windows with Node 24.22.3, 100 server ticks in the full-cap fixture took 249 ms in a sample run. |

### Verification of this update

Twenty-four seeded planets across all four lobby sizes passed land connectivity, starting-area fairness and coastal clearance checks. Of 336 sampled ground routes, 221 went around water. Integration checks covered a coastal recall with four troops, workshop footprint rejection, Wingbeat rejection, retained orders on invalid destinations, zero-soul construction at full army upkeep, interruptions, and rebuilding after a lost conduit.

The scripted report test checked exact action counts, APM, soul totals, final and peak holdings, and surviving garrisons for an eliminated player. Client checks covered left-click targeting, selection, right-click isolation, order retry deduplication, spectating, and replay.

The browser smoke test covered the planet menu, entering practice and summoning a Warden. Automated tests cover courier recovery and delivery, guard patrols and the report.

### Browser performance

The lobby uses the planet renderer. Champion models load on demand during gameplay.

In a previous build at 1280 × 720 in the Codex desktop browser on the Intel Core i9-13900H host, the five-player benchmark averaged **26.7 FPS standard** and **26.8 FPS low**, with **50.1 ms p95** frame time in both settings. The scene includes 60 units, five commanders, conduits, moving followers, terrain navigation, camera rotation, recall and skill effects. It falls short of the 30 FPS low and 60 FPS standard targets. GPU selection was not independently verified. The earlier, lighter benchmark recorded 46.3 FPS standard and 46.4 FPS low; its workload omitted the new land navigation and models.

Run **/benchmark.html** to repeat the siege benchmark. Open **/?timings=1** to display local lobby-ready time.
