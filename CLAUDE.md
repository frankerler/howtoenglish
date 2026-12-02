# English Quest – rules for changes

A child uses this app daily. Her learning progress lives only in the browser's
localStorage on her iPhone (key `englishQuest_v1`). Losing it is the worst
possible bug. Every change must keep existing progress intact.

## Never
- Never rename or delete IDs that a save refers to: word ids (`w_…`, `c_…`),
  grammar ids, sticker ids, rescue-phrase ids, unit ids, story chapter order.
  Add new items instead; old ids may stay unused.
- Never change the storage key `englishQuest_v1` or the backup prefixes.
- Never write code that overwrites the main save with a fresh/empty state
  without first writing a backup (see `applyState`, reset button).
- Never remove fields from the state; only add new ones.

## Always
- New state fields: add a default in `fresh()` – `migrate()` fills it for old saves.
  If a field's meaning changes, bump `SCHEMA` and convert it in `migrate()`.
- Bump `APP_VERSION` on every release (triggers a pre-update backup).
- Before pushing, run both:
  - `node tests/state-safety.test.js` (progress survives old/damaged saves)
  - a full quest playthrough without JavaScript errors
