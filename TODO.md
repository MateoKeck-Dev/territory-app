# TODO

## Cleanup

- **Sync a walk summary to territory-api.** Phase 1 keeps everything on the
  phone (SQLite: `lib/storage/saveData.ts`). Routes and tiles should stay
  local; only a summary and (for friends, phase 3) mark tiles should ever
  reach the server. `lib/api.ts`'s `uploadWalkPoints` is now unused.

## Onboarding

- **Dog-first onboarding will need Supabase anonymous sign-in.** Creating a
  dog currently requires an authenticated Bearer token (`POST /dogs`), but
  the new onboarding order creates the dog before any account exists. For
  this UI shell, dog creation during onboarding is local mock state only —
  wiring it to the real API later means signing in anonymously first (or
  deferring the real `POST /dogs` call until after sign-up and reconciling).

