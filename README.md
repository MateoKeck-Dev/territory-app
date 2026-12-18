# Territory

A walking game for dog owners. Press **Start**, put the phone in your pocket, walk your dog, and press **End** when you get home. Your dog leaves scent marks on the hexagon tiles you walk through. Walking past your own marks again earns bones. Detours into tiles you haven't visited for about a month earn more bones, plus rare items.

This is the Expo (React Native) app. The server, [territory-api](https://github.com/MateoKeck-Dev/territory-api), is not used yet: in phase 1 everything stays on the phone.

## Phase 1 status

### What works

Everything below is covered by automated tests, the typecheck, and a successful JS bundle and native project generation. **None of it has been run on a real phone yet.** See *Not verified yet* below.

- **Walk tracking with the screen off.** Start a walk, lock the phone, and press End at home. Tracking uses iOS "Always" location and an Android foreground service (`lib/walk/tracker.ts`). Each batch of GPS fixes is scored inside the background task, even when no screen is open. If the app is closed mid-walk, it reopens on the walk when you launch it again.
- **Hexagon tiles.** H3 resolution 11, about 50 m across, roughly half a block.
- **Scent marks.** One is placed in every tile you walk through, and it fades out over 7 days.
- **Bones for passing your own marks again**, once per tile per walk. A mark only pays again once it is at least an hour old, so lots of tiny walks can't farm it.
- **New-tile bonus.** A tile you have never visited, or not for 30 days, pays more and counts toward a rare item. One rare item per 8 new tiles, at most 2 per walk.
- **Every walk earns.** Any walk of 5 minutes or 300 m earns 10 bones. The first walk of the day adds 15 more, whatever its length.
- **Privacy zones.** No marks are placed within 200 m of where a walk starts or ends, or of any walk start or end from the last 90 days.
- **Speed limit.** Stretches faster than 15 km/h count for nothing: no distance, no tiles, no bones. The live screen says so quietly. Inaccurate GPS fixes and the jitter of standing still are ignored.
- **The buzz.** You feel a tap when you pass a mark or a new tile. With the app open it uses haptics. With the screen off it sends a vibrating notification; each one replaces the last, and there is at most one every 20 s.
- **Recap screen.** Shows the map with your route, with too-fast stretches greyed out. The tiles you passed are coloured: gold for your marks, green with a star for new tiles. Below the map: time, distance, marks passed, new tiles, the bones earned line by line, any rare items with their art, and progress toward the next rare item.
- **Game-styled map** (Mapbox Standard, restyled). Warm flat colours, no 3D, no shop or transit labels, and a faint hex grid when zoomed in. It appears as a card on Home and as a full-screen map.
- **Forgotten walks end themselves.** If nothing has moved for 45 minutes (End never pressed), the walk ends as of the last time the dog moved, and a quiet notification says so. iOS stops sending locations while the phone sits still, so on iPhone this check also runs when the app opens.
- **Private walk history** on the dog's profile, marked "Only you can see this", alongside the dog's rare finds.
- **Saved on the phone (SQLite).** Bones, rare items, marks, walks and routes. Nothing is spent yet.
- **Placeholder art drawn in code.** Each item is its own PNG in `assets/items/` and `assets/map/`, named in lowercase with dashes. To use real art, replace a file with one of the same name; no code changes are needed. To redraw the placeholders, run `npm run art`.

All game numbers are in **`lib/game/config.ts`**.

### Not verified yet

These need a real phone:
- that tracking keeps going for a whole walk with the screen locked, on both iOS and Android
- that the buzz notification vibrates in a pocket. iOS only vibrates for notifications that make a sound, so the iOS buzz also plays the default sound.
- how the restyled map looks, and how smooth the hex grid is when panning

### Not built yet (later phases, as planned)

- The den, the store, and spending bones or rare items. The **Shop**, **Inventory**, **Decorate**, **Play** and **Challenges** screens are mock UI from before phase 1. The shop still uses mock "coins", not bones.
- Friends, sniffs (passing a friend's mark), and friend codes. The **Social** tab is mock.
- Quests and achievements.
- Accounts and syncing to territory-api. Routes and tiles never leave the phone.
- App Store payments.
- **A privacy policy.** The app stores location, so it needs one before release.

### Decisions to confirm

- **First walk of the day bonus (+15 bones)** is on. The brief lists it as *suggested, not yet confirmed*. To turn it off, set `BONES_FIRST_WALK_OF_DAY = 0` in `lib/game/config.ts`.
- **The mock Challenges tab has a Leaderboards screen.** This goes against the brief's rule of no public display of how much anyone walks. It's left in place for the quests phase to replace, but it should not ship.
- **Today's challenge on Home** is a mock "Walk 2 km". The brief suggests daily quests about variety rather than distance.
- **The privacy zone also covers where walks end** and recent walks' starts, not only the current start. Ending at home would otherwise mark your street.

## Run it on your phone

Territory needs a **development build**: background location and Mapbox don't work in Expo Go.

1. **Get a Mapbox token.** Create a free account at mapbox.com, open *Access tokens*, and copy the *Default public token* (it starts with `pk.`).
2. **Set up the project:**
   ```bash
   git clone https://github.com/MateoKeck-Dev/territory-app.git
   ```
   ```bash
   cd territory-app && npm install
   ```
   ```bash
   cp .env.example .env
   ```
   Then put your token in `.env`: `EXPO_PUBLIC_MAPBOX_TOKEN=pk.…`
3. **Install it on the phone over USB.**
   - **iPhone** (needs a Mac with Xcode): turn on Developer Mode on the phone (Settings → Privacy & Security), plug it in, then run the command below. A free Apple ID can sign it, but the app expires after 7 days.
     ```bash
     npx expo run:ios --device
     ```
   - **Android** (needs Android Studio): turn on USB debugging, plug it in, then run:
     ```bash
     npx expo run:android --device
     ```
   - **Without a cable**, EAS Build can make an installable dev build in the cloud. This needs an Expo account and, for iPhone, a paid Apple Developer account.
     ```bash
     npx eas build --profile development --platform ios
     ```
4. **After the first install**, JavaScript changes only need the dev server. Open the Territory app on the phone and it connects.
   ```bash
   npx expo start --dev-client
   ```
5. **On the phone:** when asked, allow location **Always**. iOS asks for "While using" first, so pick *Change to Always Allow*, or set it in Settings → Territory → Location. Also allow notifications, which are how the buzz works with the screen off.

**Testing at a desk:** development builds show a **Simulate 400 m (dev)** button on the walk screen. It feeds fake walking into the real tracker, turning 90° each tap, so you can see buzzes, marks, the recap and bones without going outside. It never appears in release builds.

**Trying it out:** remember the privacy zone. Nothing is marked in the first ~200 m from home. Walk a few blocks: on your first walk every tile is new, so you'll feel buzzes once you're past the zone. Walk the same route a few hours later to see your marks pay.

## Development

```bash
npm test
```
```bash
npm run typecheck
```
```bash
npm run art
```

`npm test` runs the game rules, the map data, and an end-to-end tracker test that uses Node's built-in SQLite in place of expo-sqlite. `npm run typecheck` runs `tsc`. `npm run art` regenerates the placeholder art (it needs Playwright's Chromium).

| Where | What |
| --- | --- |
| `lib/game/` | The game rules: tiles, marks, the walk engine, rewards, rare items. Pure TypeScript, unit tested. |
| `lib/game/config.ts` | Every tunable number. |
| `lib/walk/tracker.ts` | Background location task, starting and ending walks. |
| `lib/walk/buzz.ts` | Haptics and the screen-off notification buzz. |
| `lib/storage/saveData.ts` | SQLite save data on the phone. |
| `lib/map/`, `components/map/TerritoryMap.tsx` | The Mapbox map and its layers. |
| `screens/walk/` | Start, live and recap screens. |
| `screens/map/` | Full-screen territory map. |
| `assets/items/`, `assets/map/` | Art, one file per item. |
