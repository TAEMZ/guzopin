# GuzoPin — Locked Architecture & Anti-Slop Contract (4-Agent Consensus)

## 1. Backend & Shared API Contracts
- **MongoDB (`guzopin` on `127.0.0.1:27017`):**
  - `users`: `{ username, displayName, city, deviceTokenHash, trustScore (default 50), tier, stats: { pinsCreated, likesReceived, dislikesReceived }, createdAt, updatedAt }` — unique index on `username`.
  - `pins`: `{ kind ("permanent" | "live_alert"), parentPinId?, authorUsername, location: { type: "Point", coordinates: [lng, lat] }, fromPlace, toPlace, fromKey, toKey, searchTokens, landmark, transportType, fareMinEtb, fareMaxEtb, timeWindows, wellLitNight, alertType?, likesCount, dislikesCount, lastConfirmedAt, score, clientRequestId?, expireAt? (BSON Date only for live_alert), createdAt, updatedAt }`
    - `2dsphere` index on `location`
    - `TTL` index on `expireAt` (`expireAfterSeconds: 0`)
    - `text` index on `fromPlace`, `toPlace`, `landmark`, `searchTokens`
    - unique sparse index on `{ authorUsername: 1, clientRequestId: 1 }`
  - `reactions`: `{ pinId, username, type ("like" | "dislike" | "still_here"), clientRequestId?, createdAt, updatedAt }` — unique compound index `{ pinId: 1, username: 1 }`.
  - `follows`: `{ followerUsername, targetType ("user" | "route"), targetValue, createdAt }` — unique compound `{ followerUsername: 1, targetType: 1, targetValue: 1 }`, index `{ targetType: 1, targetValue: 1 }`.
  - `notifications`: `{ recipientUsername, type, title, body, pinId, fromUsername, read, createdAt, expireAt }` — TTL index on `expireAt` (30 days), index `{ recipientUsername: 1, createdAt: -1 }`.
  - `geocode_cache`: `{ queryKey, provider ("gebeta" | "osm" | "local"), results, createdAt, expireAt }` — unique index `queryKey`, TTL index `expireAt` (14 days).
  - `api_quotas`: `{ _id ("gebeta:YYYY-MM-DD"), count, expireAt }` — TTL index `expireAt`.
- **Auth & Security:**
  - `POST /api/auth/quick` hashes `deviceToken` via SHA-256 (`deviceTokenHash`); never returns raw token or hash in `GET /api/users/[username]`. Returns `409 Conflict` if claiming an existing `@username` without valid token.
  - All mutating routes derive `username` strictly from `Authorization: Bearer <deviceToken>` (`401 Unauthorized` if missing/invalid).
- **Idempotent Reactions & Anti-Spam:**
  - `POST /api/pins/[id]/react` rejects self-reactions (`403 Forbidden`), atomically reads/updates prior reaction (`findOneAndUpdate`), applies exact net deltas to `likesCount`, `dislikesCount`, `score`, and author `trustScore` (clamped `>= 0`).
  - Auto-demote/hide pins where `score <= -5` (or `dislikesCount >= 5 && dislikesCount > likesCount * 2`).
- **Geospatial & Expiry:**
  - `GET /api/pins/nearby` uses `$geoNear` aggregation + `$match` for normalized `fromKey`/`toKey`/`searchTokens` + explicit `{ $or: [{ expireAt: { $exists: false } }, { expireAt: { $gt: new Date() } }] }`.

## 2. Anti-Slop UI Design Tokens
- **Palette:**
  - Asphalt Ink `#14191F` (primary text, route arrows, active borders)
  - Sunlit Chalk `#F8FAFC` (flat sheets & drawers)
  - Minibus Cobalt `#1D4ED8` (primary actions, `minibus` / `sheger_bus`)
  - Anbessa Amber `#D97706` (ETB fares, `long_queue` / `fare_surge`, hubs)
  - Signal Crimson `#DC2626` (`no_taxis` / `roadblock_detour`, negative/outdated)
  - Confirm Pine `#15803D` (`still_here` / `fast_moving`)
  - Borders: `1px solid #E2E8F0`; zero soft grey drop shadows.
- **Typography:** `Plus Jakarta Sans` + `Noto Sans Ethiopic`, `tabular-nums` on ETB fares, distances, and timestamps.
- **Layout:** Full-bleed MapLibre (`100vw × 100dvh`) + floating `From → To` search capsule + horizontal filter chips + `@username` pill + static notification badge + `+ Pin Spot` thumb-zone FAB + responsive bottom sheet (`<768px`) / `380px` left panel (`>=768px`).
- **Bans:** NO `animate-pulse`/`animate-ping`, NO 3-card SaaS grids, NO `→` on buttons, NO ALL-CAPS tracked eyebrows, NO `#F4F1EA` cream/terracotta.
