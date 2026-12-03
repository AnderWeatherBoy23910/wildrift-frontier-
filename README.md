# WILDRIFT — Basic Base

A deliberately small, working foundation for WILDRIFT, not the finished game.

## Included
- A walkable forest/meadow valley with a dirt track and pond.
- A 23-species exact-model starter roster. A species is skipped when its model URL fails; there are no substitute animals or primitive animal proxies.
- A marksman rifle with an optic, zoom scope, firing ray and reload.
- WASD + mouse, sprint, jump, first/third-person toggle and gamepad controls.
- Six animal models load initially. Use **Add next species** or **Load all 23** to test more models.

## Run locally
Requires Node.js 20 or newer:
```sh
npm run check
npm start
```
Open http://localhost:3000.

## Render
Connect this repository as a Node Web Service. Leave Root Directory blank.
- Build command: `npm run check`
- Start command: `npm start`
- Health check: `/health`

There is no `scripts/check.mjs` dependency and no external npm package dependency. The checker is defined directly in `package.json`.

## Controls
- WASD: move; mouse: look
- Hold right mouse / LT: scope
- Left mouse / RT: fire
- R / X: reload
- Shift: sprint; Space / A: jump
- V: first/third-person

## Models
Animal and rifle models stream from external HTTPS model hosts and are not bundled in this repository. Internet access is required. Most animal models are static poses; four roster entries include animation clips. This baseline does not yet provide full wildlife AI or walking behavior.