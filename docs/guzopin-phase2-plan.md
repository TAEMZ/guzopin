# GuzoPin — Phase 2 Expansion Plan (4-Agent Swarm Consensus)

> **Goal:** Evolve GuzoPin from an Addis-focused MVP into a nationwide, multilingual Ethiopian transit network with GPS-first onboarding, 21 Ethiopian cities, automatic Ethiopian Calendar & 12-hour clock timestamps, proactive browser/app permissions, Web Push, Android APK distribution, and crowd-verified fare & share features.

---

## 1. Verified 21-City Ethiopian Registry (`cities`)

Selecting a city (or auto-detecting `nearestCity` via GPS) shifts the map focus (`flyTo`), swaps the horizontal local hub chips, and scopes route suggestions:

| Slug | City (EN) | አማርኛ | Region | Center (Lat, Lng) |
| :--- | :--- | :--- | :--- | :--- |
| `addis-ababa` | Addis Ababa | አዲስ አበባ | Addis Ababa | `9.0250, 38.7469` |
| `adama` | Adama | አዳማ | Oromia | `8.5410, 39.2705` |
| `hawassa` | Hawassa | ሀዋሳ | Sidama | `7.0621, 38.4763` |
| `bahir-dar` | Bahir Dar | ባሕር ዳር | Amhara | `11.5936, 37.3908` |
| `gondar` | Gondar | ጎንደር | Amhara | `12.6000, 37.4667` |
| `mekelle` | Mekelle | መቐለ | Tigray | `13.4967, 39.4753` |
| `dire-dawa` | Dire Dawa | ድሬዳዋ | Dire Dawa | `9.5931, 41.8661` |
| `jimma` | Jimma | ጅማ | Oromia | `7.6785, 36.8384` |
| `dessie` | Dessie | ደሴ | Amhara | `11.1333, 39.6333` |
| `bishoftu` | Bishoftu | ቢሾፍቱ | Oromia | `8.7523, 38.9785` |
| `shashamane` | Shashamane | ሻሸመኔ | Oromia | `7.1973, 38.6005` |
| `arba-minch` | Arba Minch | አርባ ምንጭ | South Ethiopia | `6.0333, 37.5500` |
| `harar` | Harar | ሐረር | Harari | `9.3139, 42.1182` |
| `jigjiga` | Jigjiga | ጅግጅጋ | Somali | `9.3500, 42.8000` |
| `debre-birhan` | Debre Birhan | ደብረ ብርሃን | Amhara | `9.6830, 39.5330` |
| `nekemte` | Nekemte | ነቀምት | Oromia | `9.0830, 36.5500` |
| `wolaita-sodo` | Wolaita Sodo | ወላይታ ሶዶ | South Ethiopia | `6.9000, 37.7500` |
| `hosaena` | Hosaena | ሆሳዕና | Central Ethiopia | `7.5500, 37.8500` |
| `semera` | Semera | ሰመራ | Afar | `11.7920, 41.0090` |
| `gambela` | Gambela | ጋምቤላ | Gambela | `8.2500, 34.5830` |
| `assosa` | Assosa | አሶሳ | Benishangul-Gumuz | `10.0670, 34.5170` |

*(Plus inter-city hubs & `intercity_bus` transport type for terminals like Autobus Tera, Lamberet, Kaliti, and regional stations.)*

---

## 2. What to ADD & Refine

### Backend & Data (`web/src/lib/*`, `web/src/app/api/*`, `web/public/sw.js`)
- **`GET /api/cities?lat=&lng=`:** Serves all 21 cities with localized `name` / `nameAm` / `nameOm`, coordinates, `defaultZoom`, `defaultRadiusMeters`, and `hubs[]`, plus `nearestCity` when GPS is supplied.
- **City-Scoped Pins & Seed Data:** Add `citySlug` + compound index `{ citySlug: 1, status: 1, score: -1 }`, extend `TransportType` with `"intercity_bus"`, and seed starter pins in regional cities so switching cities never lands on an empty map.
- **APK Distribution Endpoints:**
  - `GET /api/app/latest` → `{ version, versionCode, buildDate, sizeBytes, sha256, downloadUrl, releaseNotes, available }`
  - `GET /api/app/apk` → streams local release APK (`Content-Type: application/vnd.android.package-archive`, `Cache-Control: no-cache`) or `302` redirects to GitHub Releases `latest/download`.
  - Update `.github/workflows/build-apk.yml` to publish GitHub Release assets automatically.
  - Explicitly bypass `/api/app/apk`, `/downloads/`, and `*.apk` in `web/public/sw.js` CacheStorage.
- **Web Push (VAPID) Hybrid:** `push_subscriptions` collection (`endpoint` unique index, `username` index) + `GET /api/push/vapid-public-key`, `POST/DELETE /api/push/subscribe`, pruning `404`/`410 Gone` endpoints on fan-out, and `push` + `notificationclick` handlers in `sw.js`.

### Web UI & Flutter Mobile
- **GPS-First Onboarding & *"Want to pin a taxi spot right here?"*:**
  - Request GPS cleanly on first launch; center on user's live coordinates (two-stage lock in Flutter: `getLastKnownPosition()` → `getCurrentPosition()`).
  - Show a slim, dismissible bottom-docked *"Want to pin a taxi spot right here?"* card **only** when coordinates fall inside Ethiopia (`lat ∈ [3.4, 14.9]`, `lng ∈ [32.9, 48.0]`) and `accuracy <= 250m`. Tap **Yes** → opens Quick Post pre-filled at exact GPS; tap **X** → persists dismissal and continues normally.
- **Deferred Proactive Permissions:**
  - Never stack Location + Notifications + PWA Install modals simultaneously on first paint.
  - Guard `typeof Notification !== "undefined" && "PushManager" in window` (for iOS Safari), and surface `beforeinstallprompt` cleanly inside the profile/utility menu.
  - In Flutter, request `POST_NOTIFICATIONS` on Android 13+ contextually after first pin/follow, and allow inline `@username` claim inside `QuickPostSheet`.
- **Unified `[ City v ]` Switcher & Quiet `[ Android APK ]` Download:**
  - Single searchable City Sheet sorted nearest-first by Haversine, calling `map.flyTo` and swapping local hub chips.
  - Outlined `[ Android APK ]` pill in desktop top-right bar + single row in mobile menu; Flutter adds a 24h-throttled update check against `GET /api/app/latest`.

---

## 3. What to REMOVE / SIMPLIFY
- **Remove Addis-Only Hardcoding:** Remove static Addis-only `TRANSFER_HUBS`, `ETHIOPIAN_HUBS`, silent Addis fallback in `/api/pins/nearby` (require `lat`/`lng` or `?city=<slug>`), `"Addis Ababa"` fallback in `auth.ts`, and hardcoded `_addisCenter` in Flutter.
- **Fix `suggestRoutes()` N+1 Queries:** Scope transfer-hub lookup to the active `citySlug` (5–8 hubs max) or collapse into `$in` / aggregation.
- **No Bloated MongoDB Collections:** Do not store i18n dictionaries, calendar tables, or APK binaries (GridFS) in MongoDB.
- **Cut UI Clutter:** No 21-city card grids, no simultaneous permission popups on cold start, no floating mobile APK banners overlapping sheets, and zero anti-slop regressions (`animate-pulse`, middot chains, `→` arrows).

---

## 4. Ethiopian Calendar, 12-Hour Clock & Language Picker

### Ethiopian Calendar (`ethiopian-calendar.ts` & `ethiopian_calendar.dart`)
- Store canonical UTC `Date`s in MongoDB; convert via zero-dependency JDN math (`1 Meskerem 1` = JDN `1724221`) normalized explicitly to **`Africa/Addis_Ababa` (`UTC+3`)** to avoid SSR hydration mismatches.
- **Leap Year Rule:** `ethYear % 4 === 3` has 6 days in Pagumen (e.g., `2019 ዓ.ም.` ends `2027-09-11`), otherwise 5 days (`2018 ዓ.ም.` ends `2026-09-10`).
- **12-Hour Ethiopian Clock (6h Offset):** `ethHour = ((eatHour - 6) % 12 + 12) % 12` (`0 → 12`) with period labels (`ጠዋት` / `ቀን` / `ማታ` / `ሌሊት`).
- **Default ON** on all Pin Cards, Detail Sheets, and Notifications (`tabular-nums`), with a toggle in Settings.

### Language Picker (`EN` | `አማርኛ` | `Afaan Oromoo`)
- Single segmented pill (`EN | አማ | ORO`) in User/Settings translating UI chrome, transport/alert enums, hub names, Ethiopian months, and error states.
- Flutter uses an `OmMaterialLocalizationsDelegate` fallback for Material/Cupertino widgets (`om` → `en` Material chrome, `AppLocalizations` for app strings).
- `Noto Sans Ethiopic` with `line-height >= 1.35` and `min-h` wrapping pills for `360px` safety.

---

## 5. Top 3 New Standout Phase 2 Features
1. **Crowd-Verified Corridor Fare Estimator & Surge Watch (`GET /api/fares/estimate`):** Aggregates active pins per corridor/mode to show typical ETB ranges, flags `>1.5×` fare surges, and adds a 2-tap *"Fare changed"* log action.
2. **Offline City Corridor Packs ("Pack & Go") + Stale Spot Re-Verification (`GET /api/pins/stale`):** Per-city offline snapshots for inter-city travel, plus `+3` bonus `trustScore` for re-confirming >14-day aging spots.
3. **1-Tap Localized Shareable Stop Card (`/pin/[id]` + Telegram/WhatsApp/SMS Snippet):** Generates a compact localized card with route, fare, landmark, Ethiopian date+time, and deep link.

---

## 6. Phase 2 Acceptance Gates
1. `cd /root/guzopin/web && npx tsc --noEmit && npm run build` exits `0`; `flutter analyze && flutter test` exits `0`.
2. Automated Ethiopian Calendar & Clock tests pass (`2026-12-12T01:24+03:00` → `Tahsas 3, 2019 ዓ.ም.` / `ታኅሣሥ 3 ቀን 2019 ዓ.ም.` / `7:24 ሌሊት`, plus Pagumen 5/6 leap-year boundary tests).
3. `/api/app/latest` & `/api/app/apk` return `200`/`302` (`application/vnd.android.package-archive`, `Cache-Control: no-cache`) and `sw.js` bypasses APK URLs.
4. Out-of-Ethiopia GPS or `accuracy > 250m` suppresses the *"Pin right here?"* prompt; all 21 cities match across Backend, Web, and Flutter.
5. Zero `ReferenceError` on browsers without `Notification` / `PushManager`; `404`/`410 Gone` push subscriptions pruned automatically.
6. `EN`/`AM`/`OM` switch cleanly with zero `360px` horizontal overflow and zero anti-slop violations.
