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
   - Previously only `onlineSaves` was persisted; room records (lobby state, player connections, ready status) were lost on DO restart

2. **Environmental details re-added** (`src/game/worldBuilder.ts`)
   - Server racks (13 locations in Engineering, Security, Reactor) with blinking LEDs, vents, conduits, colliders
   - Fuse boxes (12 locations) with indicator lights, fuse slots, conduits, colliders
   - Control panels (17 locations) with colored screens, buttons, conduits, colliders, pulsing animation
   - Wall pipe runs (11 locations) along walls with brackets and valves
   - Ceiling sprinkler heads (grid-based, spaced every 4 cells)
   - Floor cable trays (8 locations) in maintenance areas with cables
   - All have colliders added to the collision buckets

3. **Build & Deploy**
   - `npm run lint` (tsc --noEmit) passes clean
   - `npm run build` succeeds (output to `dist/`)
   - LAN server deployed to Cloudflare Workers at `https://jupiter-lan.shreyansh-goyal-3245.workers.dev`
   - All changes committed and pushed to GitHub (commit `99d02e2`)

4. **Other prior work** (from previous sessions, committed)
   - CORS headers, `OPTIONS` preflight handling in `src/index.ts`
   - LAN client `getLanBaseUrl()`: `http://localhost:3000` on localhost, Worker URL in production
   - `wrangler.toml` with Durable Object binding `LAN_SERVER`
   - `src/cloudflare-types.d.ts` for global TS types
   - `package.json` with `lan:deploy` and `lan:dev` scripts
   - GameHUD minimap per-viewport, MissionPuzzleModal as per-player overlay
   - `radarInfo` generated for all player counts (removed `playerCount === 3` restriction)
   - Tests: Vitest (60 tests passing previously)

## Remaining Bugs to Fix in `src/lan-server.ts`

### Bug 1: `ClientRecord.socket` is undefined
- Code sets `record.socket = ws as any` on `hello` but reads via `this.clientToWs.get(member.id)` elsewhere
- The `socket` field on `ClientRecord` is set but `clientToWs` map is the authoritative source
- **Fix needed**: Either remove `socket` field from `ClientRecord` interface and all references to `record.socket`, OR ensure `clientToWs` and `record.socket` stay in sync everywhere
- Search for `record.socket` and `targetClient.socket` in `src/lan-server.ts`

### Bug 2: `makeInviteCode.rooms` Map never populated
- `makeInviteCode(Array.from(this.rooms.values()).map((r) => r.inviteCode))` passes live room invite codes
- This works for active rooms but not for persisted rooms after DO restart
- After DO restart, `rooms` Map is empty until `loadState()` runs — but `loadState()` only loads `onlineSaves`, not `rooms`
- **Fix needed**: Add `this.rooms.set(room.id, room as RoomRecord)` loading in `loadState()` — this is ALREADY in the code (lines 244-251), so rooms ARE loaded from storage
- But `makeInviteCode` uses `this.rooms.values()` which should have rooms after `loadState()` completes
- Verify `loadState()` is called before any `create_room` — it is called in constructor via `this.state.blockConcurrencyWhile(this.loadState())`

### Bug 3: Durable Object state loss (PARTIALLY FIXED)
- Added `persistState()` calls after all room mutations — this addresses the core issue
- Need to verify: does `loadState()` properly restore `rooms` from storage? Yes, lines 244-251 load rooms
- **Test needed**: Two-player LAN end-to-end test to verify rooms persist across reconnects

## Immediate Next Steps

### 1. Verify the LAN persistence fix works
Run local dev server and test two-player LAN:
```bash
npm run dev          # starts http://localhost:3000
# Open two browser tabs, connect to LAN, create room, join room, verify both players see each other
```

### 2. Test LAN server health endpoint
```bash
curl https://jupiter-lan.shreyansh-goyal-3245.workers.dev/api/health
# Should return: {"ok":true,"onlinePlayers":0,"activeRooms":0,"savedSessions":0}
```

### 3. Fix remaining `src/lan-server.ts` issues
- Search for `record.socket` usage — ensure it's consistent with `clientToWs` map
- Add `persistState()` after `kick_saved_member`, `restore_saved_member`, `delete_saved_session` if they mutate rooms (they currently only mutate `onlineSaves` which is already persisted)
- Verify `webSocketClose` doesn't need persist (it calls `removeMemberFromRoom` which mutates rooms — add persist there too)

### 4. Re-add environmental details verification
- The `worldBuilder.ts` changes (server racks, fuse boxes, control panels, wall pipes, sprinklers, floor cable trays) are committed
- Verify they render without errors: `npm run build` should pass

### 5. Run full build and typecheck
```bash
npm run lint   # tsc --noEmit
npm run build  # vite build
```

## Key Files

| File | Purpose |
|------|---------|
| `src/lan-server.ts` | Cloudflare Durable Objects LAN server (main file with bugs) |
| `src/index.ts` | Worker entry, CORS, WebSocket upgrade routing |
| `src/game/lanClient.ts` | LAN client, `getLanBaseUrl()` |
| `src/game/worldBuilder.ts` | World building, props, colliders, environmental details |
| `src/game/engine.ts` | Game loop, `radarInfo` minimap data |
| `src/components/GameHUD.tsx` | Minimap per-viewport, MissionPuzzleModal overlay |
| `src/App.tsx` | Puzzle callbacks, `subscribeNav` passed to GameHUD |
| `src/cloudflare-types.d.ts` | Global `ExecutionContext`/`DurableObjectState` TS declarations |
| `wrangler.toml` | Workers config, Durable Object binding `LAN_SERVER` |
| `package.json` | Scripts: `dev`, `build`, `lint`, `lan:deploy`, `lan:dev` |
| `vitest.config.ts` | Test config (Vitest) |

## Commands

| Command | Purpose |
|---------|---------|
| `npm run dev` | Start local dev server at `http://localhost:3000` |
| `npm run build` | Production build to `dist/` |
| `npm run lint` | TypeScript typecheck (`tsc --noEmit`) |
| `npm run lan:deploy` | Deploy LAN server to Cloudflare Workers |
| `npm run lan:dev` | Run LAN server locally with `wrangler dev` |

## Important Notes

- **TypeScript 7.0 blocks typescript-eslint** — ESLint not usable until upstream supports TS >=7.1
- **Git push working** — latest commit `99d02e2` pushed to origin/main
- **Do NOT run `git checkout .`** — this reverts uncommitted changes (environmental details were lost this way before)
- **Always commit after making changes** — so work isn't lost
- **LAN server is deployed** at `https://jupiter-lan.shreyansh-goyal-3245.workers.dev` — changes to `src/lan-server.ts` need redeploy via `npm run lan:deploy`

## Handover for Google AI Studio User

If you're continuing from Google AI Studio:
1. Pull latest: `git pull`
2. Read `src/lan-server.ts` for remaining bugs (socket map, invite code, persistence)
3. Fix `webSocketClose` to call `await this.persistState()` after `removeMemberFromRoom`
4. Test two-player LAN end-to-end
5. Commit and push all changes
6. Redeploy LAN server: `npm run lan:deploy`
