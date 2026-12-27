# Sanctuary redesign checklist

Official palette: charcoal `#171419`, violet surface `#28212F`, secondary surface `#211B20`, antique gold `#C9A66B`, champagne gold `#E8C78D`, ivory `#F5EDE0`. Tokens live on `:root` as `--sx-*`. Approved screens keep their existing Sanctuary variables so they are not restyled by later token work.

Status: **Approved** means visually signed off. **Review** means implemented and waiting for approval. **Started** means this pass touched the screen but the inner views still carry older styling. **Not started** means the route still uses the previous visual system.

## Routes

| Route | Surface | Status |
| --- | --- | --- |
| `/` | Home and Daily Encounter | Approved |
| `/read` | Bible Reader | Approved |
| `/prayer` | Prayer, guided prayer, Prayer Wall | Approved |
| `/journal` | Journal and editor | Review |
| `/fellowship` | Fellowship landing, room, chat, dialogs | Review |
| `/join/:invite_code` | Join a fellowship | Review |
| `/search` | Search, book overview | Review |
| `/faith-journey` | Faith Journey, trivia, flashcards, map, achievements | Review |
| `/community-prayer` | Community prayer | Review |
| `/testimony-wall` | Testimony Wall | Review |
| `/memorize` | Memorize | Review |
| `/devotional` | Devotional | Review |
| `/scripture-art` | Scripture Art, verse picker, gallery | Review |
| `/reading-plans` | Reading Plans and day list | Review |
| `/fasting` | Fasting reflection | Review |
| `/ai-companion` | AI Companion | Review |
| `/worship` | Worship Mode and floating player | Review |
| `/bible-videos` | Bible Videos and player | Review |
| `/audio` | Audio Bible (if linked from reader) | Out of scope — not mounted on any route; no code imports or links to this screen, ElevenLabs key is blank. Left untouched. |
| `/friends` | Friends | Review |
| `/profile/:userId` | Public profile | Review |
| `/support` | Support | Review |
| `/supporter-upgrade` | Supporter subscriptions and restore | Review |
| `/settings` | Settings, language, theme, offline Bible | Review |
| `/notifications-settings` | Notifications | Review |
| `/edit-profile` | Edit profile | Review |
| `/share-card` | Share card composer | Review |
| `/hall-of-faith` | Hall of Faith | Review |
| `/auth` | Sign-in and registration | Review |
| `/auth/callback` | Email verification callback | Review |
| `/reset-password` | Password recovery | Review |
| `/onboarding` | Guest and new-account onboarding | Review |
| `/about`, `/legal`, `/privacy`, `/terms` | Legal and about | Review |
| `/sermons` | Sermon Library | Review |

## Shared surfaces

| Surface | Status |
| --- | --- |
| Header and bottom navigation on Home, Read, Prayer, Journal, Fellowship, and the study tools below | Sanctuary chrome on those routes; Home, Read, and Prayer remain approved |
| More drawer | Review; Sanctuary drawer, destinations still mixed |
| Loading screen | Review |
| Guest signup prompt | Review |
| Dialogs, empty, offline, and error states outside redesigned pages | Not started |
| Day, morning, and afternoon theme preferences | Preserved; Sanctuary screens keep ivory on charcoal |

## This pass

Guided Prayers stays inside the approved Prayer screen and its existing Sanctuary player. It was not restyled.

Modified files:

- `src/pages/BibleVideos.jsx`, `src/pages/WorshipMode.jsx`, `src/components/WorshipPlayer.jsx`
- `src/pages/ReadingPlans.jsx`, `src/pages/FastingTracker.jsx`
- `src/pages/ScriptureArt.jsx`, `src/pages/ShareCard.jsx`, `src/pages/HallOfFaith.jsx`
- `src/styles/sanctuary-tools.css`
- `src/components/Header.jsx`, `src/components/BottomNav.jsx`
- `src/locales/en.json` navigation titles
- `src/styles/theme-overrides.css` dialog exclusion for the video and verse dialogs

Preserved: BibleProject embed address, worship audio engine and track files, reading-plan local progress, fasting stored history and durations, share-card generation, scripture canvas drawing, and the Hall of Faith Supabase query. Fasting copy now says the practice is voluntary and not medical advice. No supporter names are invented.

## Account pass

Welcome artwork is `public/images/sanctuary-welcome.webp`. Auth, password recovery, the guest prompt, onboarding, settings, notifications, profiles, support, subscriptions, legal pages, and the loading screen use Sanctuary colors. Product ids and the existing Stripe and RevenueCat prices were not changed. Restore purchases asks the store on Android and does not write profile rows from the browser.

Outstanding:

- Signed-in settings, profile editing, public profiles, notifications, and subscription purchase were not opened. No test account was available, and no existing user data was changed.
- Email verification depends on a live Supabase link and was not completed.
- Android purchase and restore were not run on a device.
- Offline Bible download was not started.
- Some settings and supporter controls still carry older inline type styles under the Sanctuary surfaces.

## Dec 26 pass

Closed out the three routes this doc had marked Not started, plus confirmed two were already done:

- `src/pages/CommunityPrayer.jsx` — hero and tab chips were already Sanctuary from an earlier pass; the prayer-card list items (both the wall and "mine" tabs) and the submit-prayer modal were still on old Tailwind/glass classes. Rewrote both onto `.sanctuary-tool-card` / `.sanctuary-tool-input` / `.sanctuary-tool button` patterns, preserved every handler and the existing pray/prayed/praying animation exactly.
- `src/pages/Devotional.jsx` — was fully on the old `glass-panel` system with hardcoded `#D4A843`. Rebuilt onto `.sanctuary-tool-hero` / `.sanctuary-tool-card` / `.sanctuary-tool-grid`, preserving all streak, favorites, topic-filter, and completion logic unchanged.
- `src/pages/Memorize.jsx` and `src/pages/Friends.jsx` — found already fully on the Sanctuary system from a prior session; no changes needed. This doc had both marked Not started, which was wrong.
- `src/pages/AudioBible.jsx` — confirmed via `grep` that nothing in the app imports or routes to this file, and its own code comment says it isn't routed (speech key intentionally blank, server-only). Left untouched and marked out of scope above rather than redesigned, per Drew's call.

Verification done tonight: `npx eslint` on both changed files (zero new errors — the one Devotional.jsx warning is in an untouched effect, same pattern as elsewhere in the codebase), both files parse clean under `esbuild`, and the full `npm run test:security` suite (54/54 passing, server-side only, unaffected by these two files). **Not done:** neither screen has been opened on a device or emulator. Marking them Review, not Approved, until that happens.

Broader audit while in there: grepped all of `src/pages` for old markers (`glass-panel`, hardcoded `#D4A843`, `btn-primary`/`btn-secondary`, `app-card`/`app-input`). Two "Approved" screens (`Home.jsx`, `PrayerWall.jsx`) each have one or two harmless hits (a canvas gradient color stop, two Tailwind arbitrary-value classes using the same gold by hex instead of the token) — cosmetically fine, not a regression, just not using the token syntax. Several "Review" screens still carry real amounts of old styling consistent with their status: `Journal.jsx` (16 hits), `EditProfile.jsx` (15), `ScriptureArt.jsx` (12), `JoinFellowship.jsx` (10), `PublicProfile.jsx` (9), `ShareCard.jsx` (7), `ScriptureGallery.jsx` (6). Settings pages are down to 1-2 incidental hits each. None of this was touched tonight — flagged for whenever the next design pass happens, not treated as a release blocker.

## Next groups

1. Authentication, onboarding, and the loading screen.
2. Settings, profile, friends, and notifications — plus the legacy-marker cleanup above (Journal, EditProfile, ScriptureArt, JoinFellowship, PublicProfile, ShareCard, ScriptureGallery).
