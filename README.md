# Territory

A walking game for dog owners. Press **Start**, put the phone in your pocket, walk your dog, and press **End** when you get home. Your dog leaves scent marks on the hexagon tiles you walk through. Walking past your own marks again earns bones. Detours into tiles you haven't visited for about a month earn more bones, plus rare items.

Bones and rare finds are spent on the dog's **den**, a flat 2D room you decorate, and on **outfits** the dog wears.

This is the Expo (React Native) app. The server, [territory-api](https://github.com/MateoKeck-Dev/territory-api), is not used yet: everything stays on the phone.

## Phase 2 status: the den, the store and outfits

### What works

Like phase 1, this is covered by tests, the typecheck and a web preview, but **has not been run on a real phone yet**.

- **The den** (Home → tap the den). It is drawn flat from the front, Club Penguin style: wallpaper with two shelves, floorboards, the doghouse on the left, and the dog standing on its spot in its outfits.
- **Snap grid.** The wall is 8×3 cells, the floor 8×4, and there are two shelves of 3 slots each. Items snap to whole cells. They can't overlap each other, hang off an edge, or cover the doghouse, the shelves or the dog's spot.
- **Decorating:**
  - **Drag** an item and it snaps to the nearest cell where it fits.
  - **Tap** an item to *Move* it or *Put it away*.
  - Tap one of your things below the den and every spot where it fits turns green. Tap one to place it there.
- **Starting den.** Every dog starts with a bed, a bowl and a window already placed. Onboarding's welcome gift is a blue bandana, which the dog wears from the start.
- **The store** (Home → Store), with a *Den* tab and an *Outfits* tab:
  - **Basic items** cost bones (10–150). A walk on your usual route earns roughly 10–60 bones, and detours earn more.
  - **Exclusive items**, marked *Rare*, cost rare finds. Rare finds are real items you own, so paying with them trades some in. The purchase sheet lists exactly which ones before you buy.
  - **Trade-in order:** spare copies go first. Anything placed in the den or being worn is never traded.
  - **If you can't afford something,** the store says how much is missing and how walks get it, never more than that.
- **Outfits and the wardrobe** (Home → Wardrobe):
  - There are 15 outfits plus the 2 rare-find neckwear items, across four slots: head, face, neck and body. The dog wears one per slot.
  - The store shows your own dog trying each outfit on.
- **No real money.** Three outfits also show a price in money ($1.99 to $4.99). Buying one that way is a **test purchase: nothing is charged**. Each of them can also be bought with bones or rare finds, so everything can be earned by walking.
- **Saved on the phone.** Purchases, what's placed where, and what's worn are all stored in SQLite, in schema version 2. Phones on version 1 are upgraded in place.
- **Placeholder art, one PNG per item:**
  - `assets/den/<id>.png` for den items, sized to their footprint at 128 px per cell
  - `assets/outfits/<id>.png` for outfits, each a 256×256 layer over the dog (frame described in `scripts/art/outfits.mjs`)
  - `assets/den/scene/` for the doghouse and the shelf plank
  
  The catalogue with every id and price is in **`lib/den/catalogue.ts`**.

### Phase 2 decisions to confirm

- **Paying with rare finds trades them in.** The brief says the store sells for "bones and rare items", and rare items are also the show-off items. So exclusive items cost rare finds, and the game picks which ones to trade, spares first, never anything placed or worn. Letting the player choose which finds to give up would be a later improvement.
- **"Exclusive" outfits can also be earned.** The brief says everyone can earn everything and that outfits can also be bought, including exclusive ones. So the three outfits with a money price can also be earned: the Holiday Sweater for 150 bones, and the Superhero Cape and Astronaut Suit for rare finds.
- **The welcome gift** is a blue bandana outfit, replacing the old mock random item.

## Phase 1 status: walks and marks

### What works

Everything below is covered by automated tests, the typecheck, and a successful JS bundle and native project generation. **None of it has been run on a real phone yet.** See *Not verified yet* below.

- **Walk tracking with the screen off.** Start a walk, lock the phone, and press End at home. Tracking uses iOS "Always" location and an Android foreground service (`lib/walk/tracker.ts`). Each batch of GPS fixes is scored inside the background task, even when no screen is open. If the app is closed mid-walk, it reopens on the walk when you launch it again.
- **Hexagon tiles.** H3 resolution 11, about 50 m across, roughly half a block.
- **Scent marks.** One is placed in every tile you walk through, and it fades out over 7 days.
- **Bones for passing your own marks again**, once per tile per walk. A mark only pays again once it is at least an hour old, so lots of tiny walks can't farm it.
- **New-tile bonus.** A tile you have never visited, or not for 30 days, pays more and counts toward a rare item. One rare item per 8 new tiles, at most 2 per walk.
- **Every walk earns.** Any walk of 5 minutes or 300 m earns 10 bones. The first of these each day adds 15 more.
- **Privacy zones.** No marks are placed within 200 m of where a walk starts or ends, or of any walk start or end from the last 90 days.
- **Speed limit.** Stretches faster than 15 km/h count for nothing: no distance, no tiles, no bones. The live screen says so quietly. Inaccurate GPS fixes and the jitter of standing still are ignored.
- **The buzz.** You feel a tap when you pass a mark or a new tile. With the app open it uses haptics. With the screen off it sends a vibrating notification; each one replaces the last, and there is at most one every 20 s.
- **Recap screen.** Shows the map with your route, with too-fast stretches greyed out. The tiles you passed are coloured: gold for your marks, green with a star for new tiles. Below the map: time, distance, marks passed, new tiles, the bones earned line by line, any rare items with their art, and progress toward the next rare item.
- **Game-styled map** (Mapbox Standard, restyled). Warm flat colours, no 3D, no shop or transit labels, and a faint hex grid when zoomed in. It appears as a card on Home and as a full-screen map.
- **Forgotten walks end themselves.** If nothing has moved for 45 minutes (End never pressed), the walk ends as of the last time the dog moved, and a quiet notification says so. iOS stops sending locations while the phone sits still, so on iPhone this check also runs when the app opens.
- **Private walk history** on the dog's profile, marked "Only you can see this", alongside the dog's rare finds.
- **Saved on the phone (SQLite).** Bones, rare items, marks, walks and routes.
- **Placeholder art drawn in code.** Each item is its own PNG in `assets/items/`, `assets/map/`, `assets/den/` and `assets/outfits/`, named in lowercase with dashes. To use real art, replace a file with one of the same name; no code changes are needed. To redraw the placeholders, run `npm run art`.

All game numbers are in **`lib/game/config.ts`**.

### Not verified yet

These need a real phone:
- that tracking keeps going for a whole walk with the screen locked, on both iOS and Android
- that the buzz notification vibrates in a pocket. iOS only vibrates for notifications that make a sound, so the iOS buzz also plays the default sound.
- how the restyled map looks, and how smooth the hex grid is when panning

### Not built yet (later phases, as planned)

- The **Play** and **Challenges** tabs, and today's challenge on Home, are still mock UI from before phase 1. The den, the store and outfits are built in phase 2.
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
     npx eas-cli build --profile development --platform ios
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

`npm test` runs the game rules, the map data, the den grid and store rules, and end-to-end tests of the tracker and the den/store save data. Those use Node's built-in SQLite in place of expo-sqlite (`lib/test/fakeSqlite.ts`). `npm run typecheck` runs `tsc`. `npm run art` regenerates the placeholder art and `lib/art/images.ts` (it needs Playwright's Chromium).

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
| `lib/den/` | Den and store rules: the catalogue, the snap grid, buying and trade-ins. Pure TypeScript, unit tested. |
| `components/den/DenScene.tsx`, `screens/den/` | The den scene and decorating. |
| `screens/store/`, `components/store/` | The store, the purchase sheet and the wardrobe. |
| `components/DogAvatar.tsx` | The dog, drawn from its colours and styles, wearing its outfits. |
| `assets/items/`, `assets/map/`, `assets/den/`, `assets/outfits/` | Art, one file per item. `lib/art/images.ts` lists them (generated). |
