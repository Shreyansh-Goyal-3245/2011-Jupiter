# Handover Prompt for Next Session

## Project Overview
- **Project**: 2011 Jupiter (survival horror game)
- **Location**: `C:\Projects\Kilo\Workspaces\2011 Jupiter\2011-Jupiter`
- **GitHub**: `https://github.com/Shreyansh-Goyal-3245/2011-Jupiter.git`
- **Live site**: `https://2011-jupiter.pages.dev`
- **LAN server**: `https://jupiter-lan.shreyansh-goyal-3245.workers.dev`
- **Tech stack**: React 19, TypeScript, Three.js r0.187, Vite 8, Tailwind CSS 4, Express, ws, Cloudflare Workers + Durable Objects

## What Was Done So Far

### Completed
1. **LAN server Durable Object persistence fix** (`src/lan-server.ts`)
   - Added `await this.persistState()` after ALL room mutations so DO state survives restarts/evictions
   - Affected handlers: `create_room`, `join_room` (both paths), `leave_room`, `transfer_host`, `kick_player`, `start_match`, `return_room_to_lobby`, `open_saved_session`
   - Previously only `onlineSaves` was persisted; room records were lost on DO restart

2. **Environmental details re-added** (`src/game/worldBuilder.ts`)
   - Server racks (13), fuse boxes (12), control panels (17), wall pipes (11), ceiling sprinklers, floor cable trays (8) — all with colliders and subtle animations

3. **LAN socket source of truth fixed** (`src/lan-server.ts`)
   - Removed write-only `ClientRecord.socket` field; unified on `clientToWs` map
   - Fixed reconnect race: stale `webSocketClose` ignored when `clientToWs` points at new socket
   - Added `persistState()` in `webSocketClose`, disconnect timer callback, `kick_saved_member`, `delete_saved_session`

4. **Build & Deploy**
   - `npm run lint` (tsc --noEmit) passes clean
   - `npm run build` succeeds
   - LAN server deployed at `https://jupiter-lan.shreyansh-goyal-3245.workers.dev`
   - All changes committed and pushed to GitHub (latest commit `5cd6c6c`)

5. **Wrangler updated to v4** (4.173.1)
   - `package.json` `lan:deploy` script fixed to use `--config wrangler.toml`
   - `npm run lan:deploy` works without errors

6. **Auto-deploy from GitHub** (`.github/workflows/deploy.yml`)
   - GitHub Actions workflow auto-deploys Worker + Pages on push to `main`
   - Uses `cloudflare/wrangler-action@v3` with `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` secrets
   - Skips deploy with warning (not fail) when secrets absent
   - **Required**: Add both secrets to GitHub repo settings for auto-deploy to work

## Remaining Work

### 1. End-to-end two-player LAN test
Create room, join room, verify both players see each other, test reconnect persistence.

### 2. Add GitHub repository secrets (manual step)
Add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` to GitHub repo Settings > Secrets and variables > Actions so the auto-deploy workflow works.

### 3. Verify auto-deploy works
Push a change to main and confirm the GitHub Action deploys the Worker and Pages automatically.

## Key Files

| File | Purpose |
|------|---------|
| `src/lan-server.ts` | Cloudflare Durable Objects LAN server |
| `src/index.ts` | Worker entry, CORS, WebSocket upgrade routing |
| `src/game/lanClient.ts` | LAN client, `getLanBaseUrl()` |
| `src/game/worldBuilder.ts` | World building, props, colliders, environmental details |
| `src/game/engine.ts` | Game loop, `radarInfo` minimap data |
| `src/components/GameHUD.tsx` | Minimap per-viewport, MissionPuzzleModal overlay |
| `src/App.tsx` | Puzzle callbacks, `subscribeNav` passed to GameHUD |
| `src/cloudflare-types.d.ts` | Global `ExecutionContext`/`DurableObjectState` TS declarations |
| `wrangler.toml` | Workers config, Durable Object binding `LAN_SERVER` |
| `package.json` | Scripts: `dev`, `build`, `lint`, `lan:deploy`, `lan:dev` |
| `.github/workflows/deploy.yml` | Auto-deploy Worker + Pages on push to main |
| `.gitignore` | Includes `.wrangler/` |

## Commands

| Command | Purpose |
|---------|---------|
| `npm run dev` | Start local dev server at `http://localhost:3000` |
| `npm run build` | Production build to `dist/` |
| `npm run lint` | TypeScript typecheck (`tsc --noEmit`) |
| `npm run lan:deploy` | Deploy LAN server to Cloudflare Workers (uses wrangler.toml) |
| `npm run lan:dev` | Run LAN server locally with `wrangler dev` |

## Important Notes

- **TypeScript 7.0 blocks typescript-eslint** — ESLint not usable until upstream supports TS >=7.1
- **Git push working** — latest commit pushed to origin/main
- **Do NOT run `git checkout .`** — this reverts uncommitted changes
- **Always commit and push after changes** — so work isn't lost and auto-deploy triggers
- **LAN server auto-deploys** on push to main via GitHub Actions (needs both secrets configured)
- **Manual deploy**: `npm run lan:deploy` (wrangler v4)

## Handover for Google AI Studio User

If you're continuing from Google AI Studio:
1. Pull latest: `git pull`
2. Test two-player LAN end-to-end (create room, join room, reconnect test)
3. Add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` GitHub secrets for auto-deploy
4. Commit and push all changes
5. Auto-deploy will trigger on push to main
