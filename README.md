# Territory

A walking game for dog owners. Press **Start**, put the phone in your pocket, walk your dog, and press **End** when you get home. Your dog leaves scent marks on the hexagon tiles you walk through. Walking past your own marks again earns bones. Detours into tiles you haven't visited for about a month earn more bones, plus rare items.

Bones and rare finds are spent on the dog's **den**, a flat 2D room you decorate, and on **outfits** the dog wears. Dogs become friends by sharing a code; walking past a friend's mark is a **sniff**, and both dogs get bones. Quests and achievements give everyone, short walks included, something to aim for.

This is the Expo (React Native) app. Walks, routes, bones and the den stay on the phone. Only friends use the server, [territory-api](https://github.com/MateoKeck-Dev/territory-api) on Supabase: see *Set up friends*.

## Phase 3 status: friends, quests and achievements

### What works

Like phases 1 and 2, this is covered by tests, the typecheck and a web preview, but **has not been run on a real phone yet**. The friends half also **has not been run against the real Supabase project**: see *Set up friends* below.

- **The dog's profile** (Home → Profile): a photo of the dog and the dog's name. Tap the name to change it. **There is no owner name anywhere.** The old code that read an owner's first name is deleted.
  - Photos are cropped square, shrunk to 512 px and re-encoded on the phone before upload. Re-encoding drops the photo's metadata, including where it was taken.
  - Photos are stored in a private bucket that only friends can read, and shown through links that expire after an hour.
- **Friends only by code or link** (the **Friends** tab, which replaces the mock Social tab):
  - Every dog has an 8-character friend code, like `BSCT-7KQ4`. It avoids letters that look alike.
  - *Share link* sends `territoryapp://friend/BSCT7KQ4`. Opening the link asks before adding anyone.
  - You can also type a code or paste the whole message.
  - *New code* stops the old code and links from working. Existing friends stay friends.
  - Passing a mark or being nearby never makes friends.
  - The server allows 20 wrong codes an hour, so codes can't be guessed.
- **Visiting a friend's den**: tap a friend to see their den and their dog in its outfit. It's read-only. Anything from the server that isn't a real item on a free spot is dropped. You can remove a friend from there.
- **Friends' marks on the map**, in purple, fading over a week like your own. The server only ever sends your friends' marks, never strangers'.
- **Sniffs.** Walking past a friend's fresh mark is a sniff:
  - The phone buzzes with its own pattern, and the recap lists who you sniffed.
  - After the walk, the app sends the sniffs. The server checks that the mark was really there and caps sniffs at 10 a day. **Both dogs get 3 bones per sniff.** You are paid once the server accepts; your friend collects theirs the next time their app syncs and sees "Pepper sniffed Biscuit's marks!" on Home.
  - Sniffs only count on a walk that counts, and never near where the walk started or ended.
- **No account needed.** The app signs in as a guest, so friends work straight away. Sign-up in onboarding is now optional. If you sign up later, the email is added to the guest account. Signing back in with it on a new phone isn't built yet, so for now an email doesn't let you recover the dog (see account recovery below).
- **Works offline and without a server.** Friends are cached on the phone. Sniffs wait up to 2 days to be sent. Both sides of a sniff are safe to retry: a lost reply never loses or doubles bones. With no Supabase config, the Friends tab says friends are off, and the rest of the game works as before.
- **What friends can see**: your dog's name, photo, look, den and fresh marks. Never your walks, distances, bones or streaks, and never your name.
- **Quests** (the **Quests** tab, which replaces the mock Challenges tab and its leaderboard):
  - **Daily:** "Go for a walk" every day (+10 bones), plus two of these: take a detour into a new tile, pass 5 of your own marks, sniff a friend's mark (only if you have friends), or two walks. Each pays +10 to +15 bones.
  - **Weekly:** "Find the star tile", a specific tile 300–600 m from where you usually walk, drawn as a star on the map (pays a rare find), or 10 new tiles (+40 bones). Plus "Walk on 3 different days" (+40).
  - **Monthly:** walk on 12 different days, and visit 30 new tiles. Each pays a rare find.
  - No quest asks for distance: that's left to lifetime badges, so short walks never miss out.
- **Achievements** (the second Quests tab): 17 lifetime badges, such as *Regular* (walk on 7 days), *Explorer* (250 tiles), *Hello, friend* (first sniff) and *Interior decorator* (10 things in the den). They pay bones or rare finds and are only ever shown to you.
- **Quests and achievements finished by a walk** show on its recap. Home shows today's quests.
- **Save data** is now schema version 5. Older phones are upgraded in place.

### Set up friends (one time)

Friends need the Supabase project and the server migration in [territory-api#1](https://github.com/MateoKeck-Dev/territory-api/pull/1):

1. Apply `supabase/migrations/005_friends_marks_sniffs.sql` to the project (the Supabase SQL editor, or `supabase db push`).
2. In the Supabase dashboard, turn on **anonymous sign-ins** (Authentication → Sign In / Providers).
3. Put the project's URL and anon key in `.env` as `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`. Leave them empty to run without friends.
4. Rebuild the app once (`npx expo run:ios --device` or `run:android`). This adds the photo picker and the friend-link scheme.

To try friend links on a phone without sharing:
```bash
npx uri-scheme open territoryapp://friend/ABCD2345 --ios
```

### Phase 3 decisions to confirm

- **Guest accounts.** Friends need the server to know which dog is which, but the brief doesn't mention accounts. The app makes an anonymous Supabase session so nobody has to sign up. Deleting the app loses the dog, even with an email added, until sign-in on a new phone is built.
- **Sniff bonus is 3 bones** to each dog, at most 10 sniffs a day per dog. See `BONES_PER_SNIFF` in `lib/game/config.ts` and `max_sniffs_per_day` in the migration.
- **Daily quests are about variety** and distance is left to badges, as the brief suggested.
- **Removing a friend** is quiet: the other dog isn't told, and their den just closes.

## What's left before release

- **App Store and Play Store payments.** The money prices are test purchases today: nothing is charged. They need StoreKit and Play Billing (for example through RevenueCat), with receipts checked on the server, and the catalogue's `cashPrice` items set up as products in both stores.
- **A privacy policy**, and the App Store privacy labels and Play data-safety form. It has to say:
  - Location is collected in the background during walks.
  - Routes stay on the phone.
  - Marks (hexagon tiles and times, never near start or end points) and the dog's name, photo, look and den are shared with friends only.
  - Mapbox draws the map, so it receives map-tile requests for the areas shown, including past walks' recaps (not the GPS points themselves).
  - Data can be deleted.
  
  The iOS location and photo permission texts should match it.
- **Delete my data.** An in-app way to delete the dog's card, marks, sniffs and photo from the server, and the account. Both stores require it.
- **Run it on real phones**, iOS and Android:
  - a whole walk with the screen locked;
  - that End really stops location (the location indicator goes away), and that reopening the app mid-walk resumes tracking;
  - that the top bar fits on a narrow phone (320 pt), even with big bone counts;
  - the buzz in a pocket;
  - the map style;
  - dragging in the den, and that the tray and Done stay reachable while decorating on a short phone (375×667);
  - selecting den items with VoiceOver and TalkBack (double tap) while decorating;
  - the store's purchase sheet at the largest text size (trade-ins and buttons reachable by scrolling);
  - photo picking;
  - opening friend links;
  - two phones becoming friends and sniffing each other, including a sync cut off mid-way (airplane mode) and retried, to check each dog is paid exactly once.
- **Apply migration 005 and turn on anonymous sign-ins** in the real Supabase project (above). Then retire the old public tables listed in territory-api's TODO. `territory_claims` is readable by everyone and the old schema stores full routes and `profiles.first_name`. That goes against the privacy rules.
- **Universal links** (`https://…/friend/CODE`), so a shared link opens the app or the store page for people who don't have the app yet. Today's `territoryapp://` links only work with the app installed.
- **Account recovery.** A guest can add an email during onboarding or later from the dog's profile ("Add an email for …"). Signing in with it on a new phone is still missing, so today everyone loses their dog with the phone, email or not.
- **Tidy unused photos on the server.** The app never deletes a just-uploaded photo when the card update fails (the server may have saved it anyway), and deleting an old photo can fail after the card has moved on. Either way a file can stay in the `dog-photos` bucket with no card pointing at it (nobody else can read it). A scheduled server job should delete files no card points at.
- **Refuse newer saves.** Once there is more than one released version, the app should refuse to open a save written by a newer version (a higher `user_version` than it knows), rather than misread it. Today it opens any save.
- **Real art.** Replace the placeholder PNGs (same file names) with the GPT Image art from the *Territory art prompt* doc.
- **The Play tab** is still mock mini-games from before phase 1. Remove it or build it.
- **Moderation.** Dog names and photos are seen by friends only, but there is no way to report one yet.
- **App icon, splash screen, store listing and screenshots.**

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

### Decisions to confirm

- **First walk of the day bonus (+15 bones)** is on. The brief lists it as *suggested, not yet confirmed*. To turn it off, set `BONES_FIRST_WALK_OF_DAY = 0` in `lib/game/config.ts`.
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
   Then put your token in `.env`: `EXPO_PUBLIC_MAPBOX_TOKEN=pk.…`. For friends, also fill in the two Supabase values (see *Set up friends*). Without them, everything but friends works.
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

`npm test` runs the game rules, the map data, the den grid and store rules, quests, friend codes and sniffs, and end-to-end tests of the tracker and the save data. The server calls are tested against a stand-in Supabase client. Those use Node's built-in SQLite in place of expo-sqlite (`lib/test/fakeSqlite.ts`). `npm run typecheck` runs `tsc`. `npm run art` regenerates the placeholder art and `lib/art/images.ts` (it needs Playwright's Chromium).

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
| `lib/quests/`, `screens/quests/` | Quests and achievements. |
| `lib/social/` | Friends: server calls (`cloud.ts`), checks on friends' data (`friendCards.ts`), the dog photo, and `SocialProvider`, which keeps the dog's card, friends, marks and sniffs in sync. |
| `screens/friends/` | The Friends tab, adding by link, and visiting a friend's den. |
| `assets/items/`, `assets/map/`, `assets/den/`, `assets/outfits/` | Art, one file per item. `lib/art/images.ts` lists them (generated). |
