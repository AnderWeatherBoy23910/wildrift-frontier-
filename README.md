# WILDRIFT — Frontier Foundation

A compact, actively deployable browser-game foundation. The project intentionally keeps a small root-level layout so GitHub uploads and Render deployments stay simple.

## Included right now

- Six large island regions: North America, African savanna, European Alps, South America, Australian outback and the Arctic.
- A 23-species model-backed wildlife catalogue. The game spawns multiple individuals from those model sources (about 50 animals when all available sources load); failed URLs are skipped rather than replaced with incorrect animals.
- Wildlife wandering, turning and fleeing behavior. Models with animation clips play them; rigged models without clips get a basic leg cycle. Static unrigged models still move as whole models and do not have true skeletal gait.
- A speedboat for ocean travel, plus a drivable ATV and pickup near camp.
- Custom in-game rifle mesh, center-screen crosshair, hold-to-aim scope zoom and an animal rangefinder.
- 40 progressive weapon-shop variants and field gear. The variants share a procedural rifle base mesh in this build; they are not 40 individually sourced gun models.
- Ranger camp, campers, trader, two daytime hunter NPCs, typed NPC chat, expedition board and eight objectives.
- Shelter/campfire/blind/trail-camera/trophy-pedestal placement. Placed items are saved in local browser storage.
- Harvesting and 3D animal-model trophy displays.
- Health, hunger and stamina; first/third-person view; keyboard/mouse, controller and touch controls.
- A title screen with Solo, Host Co-op and Join Co-op. The small WebSocket server supports up to four players, syncing names, positions and party chat.

## Run locally

Node.js 20 or newer:
```sh
npm run check
npm start
```
Then open http://localhost:3000.

## Render

- Root directory: blank
- Build: `npm run check`
- Start: `npm start`
- Health endpoint: `/health`

No package-install step or external Node dependency is required.

## Important limitations

- Animal GLBs are loaded from external hosts, not bundled. An unreachable URL, CORS restriction or host change means that model will be skipped.
- Only the species in `public/animals.js` are included. More correctly matched animal sources can be added as they are verified.
- Several included animal models are static, so their movement is not the same as fully rigged, professionally animated wildlife.
- Online rooms sync player positions and chat only in this stage. Animal harvests, structures, mission progress and inventories are not yet authoritative shared multiplayer state.
- Room state is held in server memory and resets if the service restarts. This is a playable prototype foundation, not a finished AAA game.
