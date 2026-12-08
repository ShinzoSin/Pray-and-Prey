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

Select a friendly unit, then right-click a creature to hunt it. Right-click its soul to send your champion to harvest it. Summon a unit from the bottom panel and set a rally point to change where new units assemble. Use Practice to play against a computer opponent.

| Input | Action |
| --- | --- |
| Drag terrain / scroll | Rotate / zoom the globe |
| Shift-drag | Select a group |
| Right-click ground / enemy | Move / attack |
| 1 / 2 | Focus champion / select army |
| H / Space | Focus city / latest city alert |
| A, then click / S | Attack-move / hold position |
| Q | Activate the champion ability. Dragons then select a landing point. |

Refresh the same tab to reconnect using its session. Use **Menu → Leave match** to surrender. The menu also contains the low graphics setting.

## Automated checks

From the same directory run:

```sh
node test.mjs
```

The checks run deterministic simulation scenarios, then start a fresh HTTP server on an available loopback port. The test server stops when the checks finish.

## Verification

The automated checks passed on Windows with Node.js 24.22.3 and an Intel Core i9-13900H.

| Scenario | Result |
| --- | --- |
| Two, three, four and five players | Independent loopback HTTP clients joined, readied up, issued orders and received the winner. Two players chose Humans in every match. |
| Hunting and summoning | Every race completed its opening hunt and summoned its three unit types. Two champions harvesting one drop received one soul between them. |
| Abilities and survival | All five abilities activated and enforced cooldowns. A defeated champion respawned while its city survived. Eliminated cities produced a winner at every supported player count. |
| Public lobby and practice | Two public clients matched. Practice started with a computer opponent. |
| Reconnection | A simulated client resumed its authenticated state request after four seconds of active city combat. City damage and the attack alert arrived in the resumed state. |
| Five-player siege | Five armies filled their population caps. Six rams attacked an undefended capital after its army marched away. The defender received an attack alert and was eliminated. |

A sample of 100 server simulation ticks representing ten seconds of five-player play took **88.5 ms**. This measures simulation CPU time only. The automated suite uses simulated clients. Throttled cold-load time, rendered frame rates on a confirmed integrated GPU, memory across repeated matches, internet latency, cross-browser compatibility and match length with human players require separate measurements. The simulated siege verifies the alert data. Its visibility with the camera facing away requires a browser check.

At 1280 × 720 the Codex desktop browser displayed the race selector and spherical battlefield. A browser practice match successfully queued a Warden, spent a soul, updated the army count, and returned to the race selector.
The repeatable renderer benchmark at /benchmark.html draws 60 units from five armies, simultaneous attack traces and a camera orbit. At 1280 × 720 in the Codex desktop browser it averaged 46.3 FPS on standard (95th percentile frame time 33.5 ms) and 46.4 FPS on low (33.6 ms). The 60 FPS standard target remains open. GPU selection was not verified on this machine.
