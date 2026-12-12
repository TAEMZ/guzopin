import assert from "node:assert/strict";
import { MongoClient, ObjectId } from "mongodb";

const BASE_URL = process.env.TEST_BASE_URL || "http://127.0.0.1:3001";
const MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/guzopin";
const MONGODB_DB = process.env.MONGODB_DB || "guzopin";

async function api<T = unknown>(
  path: string,
  options: RequestInit & { token?: string } = {}
): Promise<{ status: number; data: T }> {
  const headers = new Headers(options.headers);
  if (options.token) {
    headers.set("Authorization", `Bearer ${options.token}`);
  }
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers,
  });
  const text = await res.text();
  const data = text ? (JSON.parse(text) as T) : ({} as T);
  return { status: res.status, data };
}

async function run() {
  const runId = Date.now().toString(36);
  const authorName = `test_auth_${runId}`;
  const voterName = `test_vote_${runId}`;

  console.log("1. Checking /api/health...");
  const health = await api<{ ok: boolean; totalIndexes: number }>("/api/health");
  assert.equal(health.status, 200);
  assert.equal(health.data.ok, true);
  assert.ok(health.data.totalIndexes >= 10, "Expected all MongoDB indexes created");

  console.log("2. Checking 401 auth guards on mutating/private routes...");
  const unauthPin = await api("/api/pins", {
    method: "POST",
    body: JSON.stringify({
      lat: 9.02,
      lng: 38.8,
      fromPlace: "Megenagna",
      toPlace: "Bole",
      landmark: "Test",
      transportType: "minibus",
    }),
  });
  assert.equal(unauthPin.status, 401);

  const unauthFollow = await api("/api/follow", {
    method: "POST",
    body: JSON.stringify({ targetType: "user", targetValue: "abiy_bole" }),
  });
  assert.equal(unauthFollow.status, 401);

  const unauthNotifs = await api("/api/notifications");
  assert.equal(unauthNotifs.status, 401);

  console.log("3. Testing quickAuth & 409 username conflict...");
  const regAuthor = await api<{
    user: { username: string; trustScore: number; tier: string };
    deviceToken: string;
  }>("/api/auth/quick", {
    method: "POST",
    body: JSON.stringify({ username: authorName, city: "Addis Ababa" }),
  });
  assert.equal(regAuthor.status, 200);
  assert.equal(regAuthor.data.user.username, authorName);
  assert.equal(regAuthor.data.user.trustScore, 50);
  assert.ok(regAuthor.data.deviceToken.length >= 32);
  const authorToken = regAuthor.data.deviceToken;

  // Claiming existing username without token -> 409
  const conflictNoToken = await api("/api/auth/quick", {
    method: "POST",
    body: JSON.stringify({ username: authorName }),
  });
  assert.equal(conflictNoToken.status, 409);

  // Claiming existing username with wrong token -> 409
  const conflictWrongToken = await api("/api/auth/quick", {
    method: "POST",
    body: JSON.stringify({ username: authorName, deviceToken: "wrong-token" }),
  });
  assert.equal(conflictWrongToken.status, 409);

  // Re-auth with valid token -> 200
  const reauth = await api("/api/auth/quick", {
    method: "POST",
    body: JSON.stringify({ username: authorName, deviceToken: authorToken }),
  });
  assert.equal(reauth.status, 200);

  // Public profile must never expose token or hash
  const profile = await api<{ user: Record<string, unknown> }>(
    `/api/users/${authorName}`
  );
  assert.equal(profile.status, 200);
  assert.equal(profile.data.user.deviceToken, undefined);
  assert.equal(profile.data.user.deviceTokenHash, undefined);

  // Register voter
  const regVoter = await api<{
    user: { username: string };
    deviceToken: string;
  }>("/api/auth/quick", {
    method: "POST",
    body: JSON.stringify({ username: voterName, city: "Addis Ababa" }),
  });
  assert.equal(regVoter.status, 200);
  const voterToken = regVoter.data.deviceToken;

  console.log("4. Creating permanent pin & testing clientRequestId idempotency...");
  const clientRequestId = `req-${runId}`;
  const pinPayload = {
    kind: "permanent",
    lat: 9.0207,
    lng: 38.8025,
    fromPlace: "Megenagna",
    toPlace: "Bole",
    landmark: `Test Stop ${runId}`,
    transportType: "minibus",
    fareMinEtb: 15,
    fareMaxEtb: 20,
    wellLitNight: true,
    clientRequestId,
  };

  const createRes1 = await api<{ pin: { id: string; expireAt: string | null } }>(
    "/api/pins",
    {
      method: "POST",
      token: authorToken,
      body: JSON.stringify(pinPayload),
    }
  );
  assert.equal(createRes1.status, 201);
  assert.equal(createRes1.data.pin.expireAt, null);
  const pinId = createRes1.data.pin.id;

  const createRes2 = await api<{ pin: { id: string } }>("/api/pins", {
    method: "POST",
    token: authorToken,
    body: JSON.stringify(pinPayload),
  });
  assert.equal(createRes2.status, 201);
  assert.equal(createRes2.data.pin.id, pinId);

  console.log("5. Testing 403 self-vote rejection...");
  const selfVote = await api(`/api/pins/${pinId}/react`, {
    method: "POST",
    token: authorToken,
    body: JSON.stringify({ type: "like" }),
  });
  assert.equal(selfVote.status, 403);

  console.log("6. Testing 10x concurrent reaction idempotency...");
  const concurrentResults = await Promise.all(
    Array.from({ length: 10 }, (_, idx) =>
      api<{ pin: { likesCount: number; dislikesCount: number; score: number } }>(
        `/api/pins/${pinId}/react`,
        {
          method: "POST",
          token: voterToken,
          body: JSON.stringify({ type: "like", clientRequestId: `c-${idx}` }),
        }
      )
    )
  );
  for (const r of concurrentResults) {
    assert.equal(r.status, 200);
  }

  const afterConcurrent = await api<{
    pin: { likesCount: number; dislikesCount: number; score: number };
  }>(`/api/pins/${pinId}`);
  assert.equal(afterConcurrent.data.pin.likesCount, 1);
  assert.equal(afterConcurrent.data.pin.dislikesCount, 0);
  assert.equal(afterConcurrent.data.pin.score, 1);

  const authorAfterLike = await api<{ user: { trustScore: number } }>(
    `/api/users/${authorName}`
  );
  assert.equal(authorAfterLike.data.user.trustScore, 52);

  console.log("7. Testing reaction switching zero-drift...");
  // Switch like -> dislike
  const switchDislike = await api<{
    pin: { likesCount: number; dislikesCount: number; score: number; myReaction: string };
  }>(`/api/pins/${pinId}/react`, {
    method: "POST",
    token: voterToken,
    body: JSON.stringify({ type: "dislike" }),
  });
  assert.equal(switchDislike.status, 200);
  assert.equal(switchDislike.data.pin.likesCount, 0);
  assert.equal(switchDislike.data.pin.dislikesCount, 1);
  assert.equal(switchDislike.data.pin.score, -1);
  assert.equal(switchDislike.data.pin.myReaction, "dislike");

  const authorAfterDislike = await api<{ user: { trustScore: number } }>(
    `/api/users/${authorName}`
  );
  assert.equal(authorAfterDislike.data.user.trustScore, 47); // 50 - 3

  // Switch dislike -> still_here
  const switchStillHere = await api<{
    pin: { likesCount: number; dislikesCount: number; score: number; myReaction: string };
  }>(`/api/pins/${pinId}/react`, {
    method: "POST",
    token: voterToken,
    body: JSON.stringify({ type: "still_here" }),
  });
  assert.equal(switchStillHere.status, 200);
  assert.equal(switchStillHere.data.pin.likesCount, 1);
  assert.equal(switchStillHere.data.pin.dislikesCount, 0);
  assert.equal(switchStillHere.data.pin.score, 1);
  assert.equal(switchStillHere.data.pin.myReaction, "still_here");

  const authorAfterStillHere = await api<{ user: { trustScore: number } }>(
    `/api/users/${authorName}`
  );
  assert.equal(authorAfterStillHere.data.user.trustScore, 52); // 50 + 2

  console.log("8. Testing TTL expired live_alert exclusion...");
  const liveRes = await api<{ pin: { id: string; expireAt: string | null } }>(
    "/api/pins",
    {
      method: "POST",
      token: authorToken,
      body: JSON.stringify({
        kind: "live_alert",
        alertType: "long_queue",
        lat: 9.0205,
        lng: 38.8024,
        fromPlace: "Megenagna",
        toPlace: "CMC",
        landmark: `Expired Alert ${runId}`,
        transportType: "minibus",
      }),
    }
  );
  assert.equal(liveRes.status, 201);
  assert.ok(liveRes.data.pin.expireAt !== null);
  const livePinId = liveRes.data.pin.id;

  // Expire the live_alert in MongoDB to verify query-level exclusion
  const mongo = new MongoClient(MONGODB_URI);
  await mongo.connect();
  try {
    await mongo
      .db(MONGODB_DB)
      .collection("pins")
      .updateOne(
        { _id: new ObjectId(livePinId) },
        { $set: { expireAt: new Date(Date.now() - 60_000) } }
      );
  } finally {
    await mongo.close();
  }

  const expiredGet = await api(`/api/pins/${livePinId}`);
  assert.equal(expiredGet.status, 404);

  console.log("9. Testing $geoNear nearby search...");
  const nearby = await api<{
    pins: Array<{ id: string; distanceMeters?: number }>;
  }>("/api/pins/nearby?lat=9.0205&lng=38.8024&radiusMeters=5000");
  assert.equal(nearby.status, 200);
  assert.ok(nearby.data.pins.length > 0);
  assert.ok(typeof nearby.data.pins[0].distanceMeters === "number");
  assert.ok(
    !nearby.data.pins.some((p) => p.id === livePinId),
    "Expired live_alert must be excluded from nearby search"
  );

  console.log("10. Testing route suggestions...");
  const routes = await api<{
    directPins: unknown[];
    transferHubs: Array<{ hubName: string; firstLegPins: unknown[]; secondLegPins: unknown[] }>;
  }>("/api/routes/suggest?from=Piassa&to=Megenagna");
  assert.equal(routes.status, 200);
  assert.ok(
    routes.data.directPins.length > 0 || routes.data.transferHubs.length > 0,
    "Expected at least one direct or 1-hop transfer route"
  );

  console.log("11. Testing follow & notification fan-out...");
  const followRes = await api("/api/follow", {
    method: "POST",
    token: voterToken,
    body: JSON.stringify({ targetType: "user", targetValue: authorName }),
  });
  assert.equal(followRes.status, 200);

  const followList = await api<{ follows: Array<{ targetValue: string }> }>(
    "/api/follow",
    { token: voterToken }
  );
  assert.equal(followList.status, 200);
  assert.ok(followList.data.follows.some((f) => f.targetValue === authorName));

  const fanoutPin = await api<{ pin: { id: string } }>("/api/pins", {
    method: "POST",
    token: authorToken,
    body: JSON.stringify({
      kind: "permanent",
      lat: 8.9975,
      lng: 38.7869,
      fromPlace: "Bole",
      toPlace: "Piassa",
      landmark: `Fanout Spot ${runId}`,
      transportType: "sheger_bus",
    }),
  });
  assert.equal(fanoutPin.status, 201);

  const notifs = await api<{
    notifications: Array<{ id: string; pinId: string; read: boolean }>;
    unreadCount: number;
  }>("/api/notifications", { token: voterToken });
  assert.equal(notifs.status, 200);
  assert.ok(notifs.data.unreadCount >= 1);
  assert.ok(
    notifs.data.notifications.some((n) => n.pinId === fanoutPin.data.pin.id)
  );

  const markRead = await api<{ modifiedCount: number }>("/api/notifications", {
    method: "PATCH",
    token: voterToken,
    body: JSON.stringify({}),
  });
  assert.equal(markRead.status, 200);

  const notifsAfter = await api<{ unreadCount: number }>("/api/notifications", {
    token: voterToken,
  });
  assert.equal(notifsAfter.data.unreadCount, 0);

  console.log("12. Testing geocode endpoint...");
  const geo = await api<{
    results: Array<{ name: string; lat: number; lng: number }>;
  }>("/api/geocode?q=Megenagna");
  assert.equal(geo.status, 200);
  assert.ok(geo.data.results.length > 0);
  assert.ok(typeof geo.data.results[0].lat === "number");

  console.log("13. Testing nearby ?type= filters and invalid lat/lng 400...");
  const nearbyMinibus = await api<{
    pins: Array<{ transportType: string }>;
  }>("/api/pins/nearby?lat=9.0205&lng=38.8024&radiusMeters=10000&type=minibus");
  assert.equal(nearbyMinibus.status, 200);
  assert.ok(nearbyMinibus.data.pins.length > 0);
  assert.ok(nearbyMinibus.data.pins.every((p) => p.transportType === "minibus"));

  const nearbyBus = await api<{
    pins: Array<{ transportType: string }>;
  }>("/api/pins/nearby?lat=9.0192&lng=38.7525&radiusMeters=15000&type=bus");
  assert.equal(nearbyBus.status, 200);
  assert.ok(nearbyBus.data.pins.length > 0);
  assert.ok(
    nearbyBus.data.pins.every(
      (p) => p.transportType === "anbessa_bus" || p.transportType === "sheger_bus"
    )
  );

  await api("/api/pins", {
    method: "POST",
    token: authorToken,
    body: JSON.stringify({
      kind: "live_alert",
      alertType: "long_queue",
      lat: 9.0192,
      lng: 38.7525,
      fromPlace: "Mexico Square",
      toPlace: "Bole",
      landmark: "Test queue alert",
      transportType: "minibus",
    }),
  });

  const nearbyLiveAlert = await api<{
    pins: Array<{ kind: string }>;
  }>("/api/pins/nearby?lat=9.0192&lng=38.7525&radiusMeters=15000&type=live_alert");
  assert.equal(nearbyLiveAlert.status, 200);
  assert.ok(nearbyLiveAlert.data.pins.length > 0);
  assert.ok(nearbyLiveAlert.data.pins.every((p) => p.kind === "live_alert"));

  const badLat = await api("/api/pins/nearby?lat=abc&lng=38.7525");
  assert.equal(badLat.status, 400);
  const badLng = await api("/api/pins/nearby?lat=9.0192&lng=999");
  assert.equal(badLng.status, 400);

  console.log("14. Testing invalid fare range 400 & malformed JSON 400...");
  const invalidFareRes = await api("/api/pins", {
    method: "POST",
    token: authorToken,
    body: JSON.stringify({
      kind: "permanent",
      lat: 9.02,
      lng: 38.8,
      fromPlace: "Megenagna",
      toPlace: "Bole",
      landmark: "Bad Fare Test",
      transportType: "minibus",
      fareMinEtb: 30,
      fareMaxEtb: 10,
    }),
  });
  assert.equal(invalidFareRes.status, 400);

  const badJsonRes = await api("/api/pins", {
    method: "POST",
    token: authorToken,
    body: "{not-valid-json",
  });
  assert.equal(badJsonRes.status, 400);

  console.log("15. Testing DELETE /api/follow & route follow notification fan-out...");
  const unfollowUser = await api<{ following: boolean }>(
    `/api/follow?targetType=user&targetValue=${encodeURIComponent(authorName)}`,
    {
      method: "DELETE",
      token: voterToken,
    }
  );
  assert.equal(unfollowUser.status, 200);
  assert.equal(unfollowUser.data.following, false);

  const followRoute = await api("/api/follow", {
    method: "POST",
    token: voterToken,
    body: JSON.stringify({ targetType: "route", targetValue: "Sarbet->Kazanchis" }),
  });
  assert.equal(followRoute.status, 200);

  const routeFanoutPin = await api<{ pin: { id: string } }>("/api/pins", {
    method: "POST",
    token: authorToken,
    body: JSON.stringify({
      kind: "permanent",
      lat: 8.9956,
      lng: 38.7385,
      fromPlace: "Sarbet",
      toPlace: "Kazanchis",
      landmark: `Route Fanout ${runId}`,
      transportType: "minibus",
    }),
  });
  assert.equal(routeFanoutPin.status, 201);

  const routeNotifs = await api<{
    notifications: Array<{ pinId: string; type: string }>;
    unreadCount: number;
  }>("/api/notifications?markRead=true", { token: voterToken });
  assert.equal(routeNotifs.status, 200);
  assert.ok(
    routeNotifs.data.notifications.some(
      (n) => n.pinId === routeFanoutPin.data.pin.id && n.type === "followed_route_pin"
    )
  );

  const routeNotifsAfter = await api<{ unreadCount: number }>("/api/notifications", {
    token: voterToken,
  });
  assert.equal(routeNotifsAfter.data.unreadCount, 0);

  console.log("16. Testing auto-hide when score <= -5...");
  const hideTargetPin = await api<{ pin: { id: string } }>("/api/pins", {
    method: "POST",
    token: authorToken,
    body: JSON.stringify({
      kind: "permanent",
      lat: 9.0205,
      lng: 38.8024,
      fromPlace: "Megenagna",
      toPlace: "Bole",
      landmark: `AutoHide Spot ${runId}`,
      transportType: "minibus",
    }),
  });
  assert.equal(hideTargetPin.status, 201);
  const hidePinId = hideTargetPin.data.pin.id;

  // Create 5 distinct voters and have each dislike the pin -> score reaches -5
  for (let i = 0; i < 5; i++) {
    const haterReg = await api<{ deviceToken: string }>("/api/auth/quick", {
      method: "POST",
      body: JSON.stringify({ username: `hater_${i}_${runId}`, city: "Addis Ababa" }),
    });
    assert.equal(haterReg.status, 200);
    const dislikeRes = await api<{ pin: { score: number } }>(
      `/api/pins/${hidePinId}/react`,
      {
        method: "POST",
        token: haterReg.data.deviceToken,
        body: JSON.stringify({ type: "dislike" }),
      }
    );
    assert.equal(dislikeRes.status, 200);
  }

  const hiddenGet = await api(`/api/pins/${hidePinId}`);
  assert.equal(hiddenGet.status, 404);

  const hiddenReact = await api(`/api/pins/${hidePinId}/react`, {
    method: "POST",
    token: voterToken,
    body: JSON.stringify({ type: "like" }),
  });
  assert.equal(hiddenReact.status, 404);

  console.log("17. Testing /api/cities & GPS nearestCity...");
  const citiesRes = await api<{
    cities: Array<{ slug: string; name: string }>;
    count: number;
    nearestCity: { slug: string; name: string } | null;
    insideEthiopia: boolean | null;
  }>("/api/cities?lat=8.541&lng=39.2705");
  assert.equal(citiesRes.status, 200);
  assert.equal(citiesRes.data.count, 21);
  assert.equal(citiesRes.data.nearestCity?.slug, "adama");
  assert.equal(citiesRes.data.insideEthiopia, true);

  const outsideEt = await api<{ insideEthiopia: boolean | null }>(
    "/api/cities?lat=51.5074&lng=-0.1278"
  );
  assert.equal(outsideEt.status, 200);
  assert.equal(outsideEt.data.insideEthiopia, false);

  console.log("18. Testing quickAuth GPS auto-city & preferredLang...");
  const gpsUser = await api<{
    user: { username: string; city: string; preferredLang?: string };
    deviceToken: string;
  }>("/api/auth/quick", {
    method: "POST",
    body: JSON.stringify({
      username: `gps_${runId}`,
      lat: 7.0621,
      lng: 38.4763,
      preferredLang: "am",
    }),
  });
  assert.equal(gpsUser.status, 200);
  assert.equal(gpsUser.data.user.city, "Hawassa");
  assert.equal(gpsUser.data.user.preferredLang, "am");

  console.log("19. Testing /api/pins/nearby?city= for all 21 cities and missing params 400...");
  const missingNearby = await api("/api/pins/nearby");
  assert.equal(missingNearby.status, 400);

  for (const city of citiesRes.data.cities) {
    const cityNearby = await api<{ pins: Array<{ citySlug?: string }>; count: number }>(
      `/api/pins/nearby?city=${encodeURIComponent(city.slug)}`
    );
    assert.equal(cityNearby.status, 200, `Expected 200 for city=${city.slug}`);
    assert.ok(
      cityNearby.data.count >= 1,
      `Expected at least 1 active pin for city ${city.slug}, got ${cityNearby.data.count}`
    );
  }

  console.log("20. Testing /api/fares/estimate baseline vs fare_surge separation...");
  const fareEst = await api<{
    citySlug: string;
    sampleCount: number;
    typicalMinEtb: number | null;
    typicalMaxEtb: number | null;
  }>("/api/fares/estimate?city=addis-ababa&from=Megenagna&to=Bole");
  assert.equal(fareEst.status, 200);
  assert.equal(fareEst.data.citySlug, "addis-ababa");
  assert.ok(fareEst.data.sampleCount >= 1);
  assert.ok(fareEst.data.typicalMinEtb !== null);

  const surgeFrom = `SurgeFrom_${runId}`;
  const surgeTo = `SurgeTo_${runId}`;
  const permFarePin = await api<{ pin: { id: string } }>("/api/pins", {
    method: "POST",
    token: authorToken,
    body: JSON.stringify({
      kind: "permanent",
      citySlug: "adama",
      lat: 8.541,
      lng: 39.2705,
      fromPlace: surgeFrom,
      toPlace: surgeTo,
      landmark: "Fare Baseline Stop",
      transportType: "bajaj",
      fareMinEtb: 10,
      fareMaxEtb: 20,
    }),
  });
  assert.equal(permFarePin.status, 201);

  const surgeAlertPin = await api<{ pin: { id: string } }>("/api/pins", {
    method: "POST",
    token: authorToken,
    body: JSON.stringify({
      kind: "live_alert",
      citySlug: "adama",
      lat: 8.5412,
      lng: 39.2707,
      fromPlace: surgeFrom,
      toPlace: surgeTo,
      landmark: "Fare Surge Stop",
      transportType: "bajaj",
      fareMinEtb: 40,
      fareMaxEtb: 50,
      alertType: "fare_surge",
    }),
  });
  assert.equal(surgeAlertPin.status, 201);

  const surgeEst = await api<{
    sampleCount: number;
    typicalMinEtb: number | null;
    typicalMaxEtb: number | null;
    avgFareEtb: number | null;
    surgeDetected: boolean;
  }>(
    `/api/fares/estimate?city=adama&from=${encodeURIComponent(surgeFrom)}&to=${encodeURIComponent(surgeTo)}`
  );
  assert.equal(surgeEst.status, 200);
  assert.equal(surgeEst.data.sampleCount, 2);
  assert.equal(surgeEst.data.typicalMinEtb, 10);
  assert.equal(surgeEst.data.typicalMaxEtb, 20);
  assert.equal(surgeEst.data.avgFareEtb, 15);
  assert.equal(surgeEst.data.surgeDetected, true);

  console.log("21. Testing /api/chat GET, POST & 3s cooldown...");
  const chatList = await api<{ messages: Array<{ citySlug: string }> }>(
    "/api/chat?city=adama"
  );
  assert.equal(chatList.status, 200);
  assert.ok(chatList.data.messages.length >= 1);

  const chatPost = await api<{ message: { id: string; citySlug: string } }>(
    "/api/chat",
    {
      method: "POST",
      token: authorToken,
      body: JSON.stringify({
        citySlug: "adama",
        message: `Test chat update ${runId}`,
      }),
    }
  );
  assert.equal(chatPost.status, 201);
  assert.equal(chatPost.data.message.citySlug, "adama");

  const chatCooldown = await api("/api/chat", {
    method: "POST",
    token: authorToken,
    body: JSON.stringify({
      citySlug: "adama",
      message: `Too fast ${runId}`,
    }),
  });
  assert.equal(chatCooldown.status, 429);

  console.log("22. Testing /api/app/latest & /api/app/apk...");
  const appLatest = await api<{ version: string; downloadUrl: string }>(
    "/api/app/latest"
  );
  assert.equal(appLatest.status, 200);
  assert.equal(appLatest.data.downloadUrl, "/api/app/apk");

  const apkRes = await fetch(`${BASE_URL}/api/app/apk`, { redirect: "manual" });
  assert.ok([200, 302, 404].includes(apkRes.status));

  console.log("23. Testing /api/push/vapid-public-key & /api/push/subscribe...");
  const vapidRes = await api<{ configured: boolean }>("/api/push/vapid-public-key");
  assert.equal(vapidRes.status, 200);
  assert.equal(typeof vapidRes.data.configured, "boolean");

  const subEndpoint = `https://push.example.com/sub/${runId}`;
  const subPost = await api<{ ok: boolean }>("/api/push/subscribe", {
    method: "POST",
    token: authorToken,
    body: JSON.stringify({
      endpoint: subEndpoint,
      keys: { p256dh: "test-p256dh", auth: "test-auth" },
    }),
  });
  assert.equal(subPost.status, 200);
  assert.equal(subPost.data.ok, true);

  const subDel = await api<{ ok: boolean; deletedCount: number }>(
    "/api/push/subscribe",
    {
      method: "DELETE",
      token: authorToken,
      body: JSON.stringify({ endpoint: subEndpoint }),
    }
  );
  assert.equal(subDel.status, 200);
  assert.equal(subDel.data.deletedCount, 1);

  console.log("24. Testing passphrase register, sign-out, wrong passphrase 401, and re-login...");
  const passUsername = `pass_${runId}`;
  const passSecret = "bole2026";

  const shortPassRes = await api("/api/auth/quick", {
    method: "POST",
    body: JSON.stringify({
      username: passUsername,
      city: "Addis Ababa",
      passphrase: "abc",
    }),
  });
  assert.equal(shortPassRes.status, 400);

  const passReg = await api<{
    user: { username: string };
    deviceToken: string;
  }>("/api/auth/quick", {
    method: "POST",
    body: JSON.stringify({
      username: passUsername,
      city: "Addis Ababa",
      passphrase: passSecret,
    }),
  });
  assert.equal(passReg.status, 200);
  assert.equal(passReg.data.user.username, passUsername);
  const firstToken = passReg.data.deviceToken;
  assert.ok(firstToken.length >= 32);

  // Sign out / clear token: attempting login without passphrase -> 409
  const noPassConflict = await api("/api/auth/quick", {
    method: "POST",
    body: JSON.stringify({ username: passUsername }),
  });
  assert.equal(noPassConflict.status, 409);

  // Wrong passphrase -> 401
  const wrongPass = await api("/api/auth/quick", {
    method: "POST",
    body: JSON.stringify({
      username: passUsername,
      passphrase: "wrong-passphrase",
    }),
  });
  assert.equal(wrongPass.status, 401);

  // Correct passphrase -> 200 with fresh deviceToken
  const passLogin = await api<{
    user: { username: string };
    deviceToken: string;
  }>("/api/auth/quick", {
    method: "POST",
    body: JSON.stringify({
      username: passUsername,
      passphrase: passSecret,
    }),
  });
  assert.equal(passLogin.status, 200);
  assert.equal(passLogin.data.user.username, passUsername);
  const freshToken = passLogin.data.deviceToken;
  assert.ok(freshToken.length >= 32);
  assert.notEqual(freshToken, firstToken);

  // Verify fresh token works on GET /api/follow and POST /api/pins
  const followCheck = await api<{ follows: unknown[] }>("/api/follow", {
    token: freshToken,
  });
  assert.equal(followCheck.status, 200);

  const passPinRes = await api<{ pin: { id: string } }>("/api/pins", {
    method: "POST",
    token: freshToken,
    body: JSON.stringify({
      kind: "permanent",
      lat: 9.0207,
      lng: 38.8025,
      fromPlace: "Megenagna",
      toPlace: "Bole",
      landmark: `Passphrase Stop ${runId}`,
      transportType: "minibus",
    }),
  });
  assert.equal(passPinRes.status, 201);

  console.log("ALL API INTEGRATION TESTS PASSED!");
}

run().catch((err) => {
  console.error("TEST FAILED:", err);
  process.exit(1);
});
