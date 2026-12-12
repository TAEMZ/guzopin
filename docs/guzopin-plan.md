# GuzoPin — Ethiopia Crowdsourced Transport Map & Commuter Network

> **Goal:** Help commuters across Ethiopia (Addis Ababa, Hawassa, Bahir Dar, Adama, etc.) find where to catch minibus taxis, buses, Bajaj, Lada, and ride spots **from A → B**, see live queue/road status, trust reliable posters, and get phone notifications when trusted commuters or followed routes post updates.

---

## 1. Core Stack
- **Web App + REST API:** Next.js 15 (App Router, TypeScript, Tailwind CSS)
- **Database:** MongoDB (`4.4.18` on HomeDroid `hd-docker`, `2dsphere` geospatial index + `TTL` auto-expiry + aggregation pipelines)
- **Mobile App:** Flutter (Android APK, offline route/pin cache, MapLibre GL, background/push notifications)
- **Maps & Geocoding:**
  - **Base Map Tiles:** OpenStreetMap / OpenFreeMap via **MapLibre** (unlimited free tiles, zero per-tile billing)
  - **Ethiopian Geocoding & Routing:** **Gebeta Maps (`gebeta.app`)** free Developer tier (1,500 daily calls for Geocoding, Directions, Matrix) with OSM Nominatim fallback when `GEBETA_API_KEY` is unset or rate-limited

---

## 2. Zero-Friction Identity & Trust Index
No email/password/OTP barrier when standing on the street in rush hour:
1. **Quick Onboarding:** Pick a unique `@username` + home city (e.g. `Addis Ababa`).
2. **Silent Device Token:** Auto-generated `deviceToken` stored in Flutter secure storage / Web `localStorage`, plus an optional 6-digit recovery code to restore on another phone.
3. **Trust Index (`trustScore` + `tier`):**
   - Starts at `50` (`New Commuter`)
   - `+2` per **Like / "Still Here"** confirmation on their pin
   - `-3` per **Dislike / "Wrong or Outdated"** report
   - `+1` when a live alert is confirmed by another user
   - Tiers: `New` (<60) · `Regular` (60–99) · `Trusted Guide` (100–249) · `City Navigator` (250+)
4. **Anti-Spam Ranking:** Pin visibility = `netVotes + authorTrustWeight + recencyDecay`. Pins dropping below threshold are auto-demoted/hidden.

---

## 3. Pin Types & Ethiopia-Specific Data Model

### A. Standing Spot Pin (`kind: "permanent"`)
- **Origin → Destination:** `fromPlace` → `toPlace` (supports English + Amharic + transliterated aliases, e.g., `Megenagna` / `መገናኛ`, `Bole` / `ቦሌ`, `4 Kilo` / `Arat Kilo`)
- **Location:** GeoJSON `Point` (`[lng, lat]`) indexed with MongoDB `2dsphere`
- **Landmark Hint:** *"Behind Total gas station, next to CBE"*
- **Transport Type:** `minibus` | `anbessa_bus` | `sheger_bus` | `bajaj` | `lada` | `light_rail` | `ride_spot`
- **Estimated Fare (ETB):** e.g., `15–25 ETB`
- **Time Windows:** `morning` | `daytime` | `evening` | `late_night` + optional `lastTaxiTime` (e.g. `"21:30"`)
- **Night Safety Flag:** `wellLit: boolean`

### B. Live Pulse Alert (`kind: "live_alert"`, MongoDB TTL auto-expiry)
- Expires automatically via MongoDB TTL index (`expireAt`, default 90 minutes) so stale rush-hour alerts vanish on their own:
  - `long_queue` ("30m+ line right now")
  - `no_taxis` ("No taxis available here")
  - `fast_moving` ("Empty taxis / instant boarding")
  - `roadblock_detour` ("Moved 100m due to police/construction")
  - `fare_surge` ("Evening double fare right now")

---

## 4. Social Graph & Phone Notifications
- **Follow `@username`:** Follow reliable commuters who share your daily route.
- **Follow Route (`from → to`):** Subscribe to a corridor (e.g. `Megenagna → Bole`).
- **Follow Area:** Subscribe to pins within `1 km` of a saved hub.
- **Notifications (`notifications` collection):**
  - Stored in MongoDB for both Web bell & Flutter inbox.
  - Delivered to Android phone via **FCM** (when configured) + lightweight background polling/SSE fallback for local/no-GMS phones.

---

## 5. MongoDB Collections & Indexes
1. `users`: `{ username, displayName, city, deviceTokenHash, trustScore, tier, stats: { pinsCreated, likesReceived, dislikesReceived }, fcmToken, createdAt }`
   - Unique index: `username`
2. `pins`: `{ kind, authorUsername, location: { type: "Point", coordinates: [lng, lat] }, fromPlace, toPlace, searchAliases, landmark, transportType, fareMinEtb, fareMaxEtb, timeWindows, wellLitNight, likesCount, dislikesCount, lastConfirmedAt, score, expireAt, createdAt, updatedAt }`
   - `2dsphere` index on `location`
   - `text` index on `fromPlace`, `toPlace`, `landmark`, `searchAliases`
   - `TTL` index on `expireAt` (`expireAfterSeconds: 0`)
3. `reactions`: `{ pinId, username, type: "like" | "dislike" | "still_here", createdAt }`
   - Unique compound index: `{ pinId: 1, username: 1 }` (one reaction per user per pin, switchable)
4. `pin_updates`: `{ pinId, authorUsername, message, createdAt }` (micro-updates like *"Moved 50m down"*)
5. `follows`: `{ followerUsername, targetType: "user" | "route" | "area", targetValue, createdAt }`
   - Unique compound index: `{ followerUsername: 1, targetType: 1, targetValue: 1 }`
6. `notifications`: `{ recipientUsername, type, title, body, pinId, fromUsername, read, createdAt, expireAt }`
   - `TTL` index on `expireAt` (30 days)

---

## 6. Next.js API Endpoints (Shared by Web & Flutter)
- `POST /api/auth/quick` — Claim/recover `@username` + device token
- `GET /api/users/[username]` — Profile, Trust Index, posted pins, follower count
- `GET /api/pins/nearby?lat=&lng=&radius=&from=&to=&type=` — `2dsphere` + route search
- `POST /api/pins` — Create permanent or live-pulse pin + fan-out notifications to followers
- `GET /api/pins/[id]` — Pin details + micro-updates
- `POST /api/pins/[id]/react` — Like / Dislike / "Still Here" + recalculate pin score & author `trustScore`
- `POST /api/pins/[id]/updates` — Post micro-update
- `POST /api/follow` / `DELETE /api/follow` — Follow user or route
- `GET /api/notifications` — Fetch & mark read
- `GET /api/routes/suggest?from=&to=` — Direct pins + 2-hop transfer hub suggestions
- `GET /api/geocode?q=` — Gebeta Maps + OSM fallback geocoder

---

## 7. Multi-Agent Build & Test Workflow (5-Hour Autonomous Plan)
1. **Phase 1 — Architecture & Debate:** Boss agent + Backend + Frontend + Mobile + Reviewer agents debate edge cases (spam prevention, TTL timing, offline Flutter cache, Gebeta quota protection) and lock contracts.
2. **Phase 2 — Backend & MongoDB:** Implement schemas, `2dsphere` + `TTL` + text indexes, trust scoring, route-hop matcher, notification fan-out, seed Ethiopian hubs (`Megenagna`, `Bole`, `Piassa`, `Mexico`, `4 Kilo`, `Tor Hailoch`, `CMC`, `Kaliti`), and automated API integration tests.
3. **Phase 3 — Next.js Web App:** Interactive MapLibre map, quick-pin drawer, `From → To` search + transfer suggestions, `@username` profile & follow UI, live notifications bell.
4. **Phase 4 — Flutter Android App & APK:** MapLibre + GPS nearby pins, 1-tap post, offline cache, profile/follow/notifications, build release/debug APK and install via `adb -s 127.0.0.1:5555 install` (if Android SDK/Flutter toolchain is viable on device, else build/test project + report exact blocker).
5. **Phase 5 — Cross-Review, Fix Loop & Deploy:** Reviewer agent audits security/UX/tests, team fixes all findings, deploys live via Tailscale Funnel, and emails progress summary after 5 hours to `abiykibru6@gmail.com`.
