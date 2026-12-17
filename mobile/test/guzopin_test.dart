import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:guzopin_mobile/l10n/app_strings.dart';
import 'package:guzopin_mobile/models/ethiopian_cities.dart';
import 'package:guzopin_mobile/models/guzopin_models.dart';
import 'package:guzopin_mobile/screens/notifications_screen.dart';
import 'package:guzopin_mobile/screens/onboarding_screen.dart';
import 'package:guzopin_mobile/screens/splash_screen.dart';
import 'package:guzopin_mobile/services/api_client.dart';
import 'package:guzopin_mobile/services/apk_updater.dart';
import 'package:guzopin_mobile/storage/local_cache.dart';
import 'package:guzopin_mobile/theme/guzopin_theme.dart';
import 'package:guzopin_mobile/utils/ethiopian_calendar.dart';
import 'package:guzopin_mobile/widgets/animated_top_notice.dart';
import 'package:guzopin_mobile/widgets/pill_back_button.dart';
import 'package:guzopin_mobile/widgets/pin_detail_sheet.dart';
import 'package:guzopin_mobile/widgets/profile_onboarding_dialog.dart';
import 'package:guzopin_mobile/widgets/user_avatar.dart';

void main() {
  group('JSON Contract Parity', () {
    test('PinModel.fromJson parses permanent and live_alert payloads', () {
      final json = <String, dynamic>{
        'id': 'pin-101',
        'kind': 'live_alert',
        'parentPinId': null,
        'authorUsername': 'abebe_k',
        'authorTrustScore': 140,
        'authorTier': 'Trusted Guide',
        'location': {
          'type': 'Point',
          'coordinates': [38.7995, 9.0204],
        },
        'distanceMeters': 185.4,
        'fromPlace': 'Megenagna',
        'toPlace': 'Bole',
        'landmark': 'Behind Total gas station, next to CBE',
        'transportType': 'minibus',
        'fareMinEtb': 15,
        'fareMaxEtb': 25,
        'timeWindows': ['morning', 'evening'],
        'lastTaxiTime': '21:30',
        'wellLitNight': true,
        'alertType': 'long_queue',
        'likesCount': 12,
        'dislikesCount': 1,
        'score': 15,
        'lastConfirmedAt': '2026-12-11T10:00:00.000Z',
        'expireAt': '2026-12-11T11:30:00.000Z',
        'myReaction': 'still_here',
        'createdAt': '2026-12-11T10:00:00.000Z',
        'updatedAt': '2026-12-11T10:05:00.000Z',
      };

      final pin = PinModel.fromJson(json);
      expect(pin.id, 'pin-101');
      expect(pin.kind, PinKind.liveAlert);
      expect(pin.authorUsername, 'abebe_k');
      expect(pin.authorTrustScore, 140);
      expect(pin.authorTier, UserTier.trustedGuide);
      expect(pin.location.lng, 38.7995);
      expect(pin.location.lat, 9.0204);
      expect(pin.distanceMeters, 185.4);
      expect(pin.fromPlace, 'Megenagna');
      expect(pin.toPlace, 'Bole');
      expect(pin.transportType, TransportType.minibus);
      expect(pin.fareLabel, '15–25 ETB');
      expect(pin.timeWindows, [TimeWindow.morning, TimeWindow.evening]);
      expect(pin.wellLitNight, true);
      expect(pin.alertType, LiveAlertType.longQueue);
      expect(pin.myReaction, ReactionType.stillHere);

      final roundTrip = PinModel.fromJson(pin.toJson());
      expect(roundTrip.id, pin.id);
      expect(roundTrip.alertType, pin.alertType);
      expect(roundTrip.fareLabel, '15–25 ETB');
    });

    test('PublicUser.fromJson parses stats and tier', () {
      final user = PublicUser.fromJson({
        'username': 'selam_addis',
        'displayName': 'Selam T.',
        'city': 'Addis Ababa',
        'trustScore': 260,
        'tier': 'City Navigator',
        'stats': {
          'pinsCreated': 24,
          'likesReceived': 98,
          'dislikesReceived': 2,
        },
        'followersCount': 41,
        'createdAt': '2026-12-01T08:00:00.000Z',
      });

      expect(user.username, 'selam_addis');
      expect(user.tier, UserTier.cityNavigator);
      expect(user.stats.pinsCreated, 24);
      expect(user.stats.likesReceived, 98);
      expect(user.followersCount, 41);
    });

    test('NotificationModel.fromJson parses notification fields', () {
      final notif = NotificationModel.fromJson({
        'id': 'notif-1',
        'recipientUsername': 'dawit',
        'type': 'followed_route_pin',
        'title': 'New spot on Megenagna -> Bole',
        'body': 'Minibus boarding behind Total gas station',
        'pinId': 'pin-101',
        'fromUsername': 'abebe_k',
        'read': false,
        'createdAt': '2026-12-11T10:15:00.000Z',
      });

      expect(notif.id, 'notif-1');
      expect(notif.type, NotificationType.followedRoutePin);
      expect(notif.fromUsername, 'abebe_k');
      expect(notif.read, false);
    });
  });

  group('Offline LocalCache & Queue Deduplication', () {
    setUp(() {
      SharedPreferences.setMockInitialValues({});
    });

    test('defaults API base URL and purges expired live_alert pins on read',
        () async {
      final cache = await LocalCache.create();
      expect(
        cache.getApiBaseUrl(),
        'https://homedroid.tail2eb6c3.ts.net:8443',
      );

      final now = DateTime.utc(2026, 12, 11, 12, 0);
      final permanentPin = PinModel.fromJson({
        'id': 'perm-1',
        'kind': 'permanent',
        'authorUsername': 'abebe',
        'authorTrustScore': 60,
        'location': {
          'type': 'Point',
          'coordinates': [38.75, 9.02],
        },
        'fromPlace': 'Piassa',
        'toPlace': 'Mexico',
        'landmark': 'Outside St. George',
        'transportType': 'minibus',
        'fareMinEtb': 10,
        'fareMaxEtb': 15,
        'timeWindows': ['daytime'],
        'wellLitNight': true,
        'likesCount': 4,
        'dislikesCount': 0,
        'score': 4,
        'lastConfirmedAt': now.toIso8601String(),
        'createdAt': now.toIso8601String(),
        'updatedAt': now.toIso8601String(),
      });

      final expiredAlert = PinModel.fromJson({
        'id': 'alert-expired',
        'kind': 'live_alert',
        'authorUsername': 'abebe',
        'authorTrustScore': 60,
        'location': {
          'type': 'Point',
          'coordinates': [38.76, 9.03],
        },
        'fromPlace': '4 Kilo',
        'toPlace': 'Megenagna',
        'landmark': 'Roundabout',
        'transportType': 'anbessa_bus',
        'fareMinEtb': 10,
        'fareMaxEtb': 10,
        'timeWindows': ['morning'],
        'wellLitNight': false,
        'alertType': 'no_taxis',
        'likesCount': 1,
        'dislikesCount': 0,
        'score': 1,
        'lastConfirmedAt': now.subtract(const Duration(hours: 2)).toIso8601String(),
        'expireAt': now.subtract(const Duration(minutes: 5)).toIso8601String(),
        'createdAt': now.subtract(const Duration(hours: 2)).toIso8601String(),
        'updatedAt': now.subtract(const Duration(hours: 2)).toIso8601String(),
      });

      final activeAlert = PinModel.fromJson({
        'id': 'alert-active',
        'kind': 'live_alert',
        'authorUsername': 'selam',
        'authorTrustScore': 110,
        'location': {
          'type': 'Point',
          'coordinates': [38.77, 9.01],
        },
        'fromPlace': 'Bole',
        'toPlace': 'CMC',
        'landmark': 'Medhanialem',
        'transportType': 'sheger_bus',
        'fareMinEtb': 15,
        'fareMaxEtb': 15,
        'timeWindows': ['daytime'],
        'wellLitNight': true,
        'alertType': 'fast_moving',
        'likesCount': 3,
        'dislikesCount': 0,
        'score': 3,
        'lastConfirmedAt': now.toIso8601String(),
        'expireAt': now.add(const Duration(minutes: 45)).toIso8601String(),
        'createdAt': now.toIso8601String(),
        'updatedAt': now.toIso8601String(),
      });

      // Save at an earlier time when expiredAlert was still valid
      await cache.savePinsSnapshot(
        [permanentPin, expiredAlert, activeAlert],
        now: now.subtract(const Duration(minutes: 20)),
      );

      // Read at `now`: expiredAlert must be purged, permanent + activeAlert kept
      final snapshot = await cache.readPinsSnapshot(now: now);
      expect(snapshot.pins.map((p) => p.id).toList(), ['perm-1', 'alert-active']);
    });

    test('deduplicates queued actions by clientRequestId and replays online',
        () async {
      final cache = await LocalCache.create();
      await cache.saveAuthCredentials(
        username: 'abebe',
        deviceToken: 'tok-123',
        city: 'Addis Ababa',
      );

      const reqId = '11111111-2222-4333-8444-555555555555';
      final action = QueuedAction(
        clientRequestId: reqId,
        actionType: 'react',
        payload: {'pinId': 'pin-101', 'type': 'still_here'},
        createdAt: DateTime.utc(2026, 12, 11, 12, 0),
      );

      final addedFirst = await cache.enqueueAction(action);
      final addedDuplicate = await cache.enqueueAction(action);

      expect(addedFirst, isTrue);
      expect(addedDuplicate, isFalse);
      expect(cache.getPendingQueue().length, 1);

      final mockHttp = MockClient((request) async {
        expect(request.url.path, '/api/pins/pin-101/react');
        expect(request.headers['Authorization'], 'Bearer tok-123');
        final body = jsonDecode(request.body) as Map<String, dynamic>;
        expect(body['clientRequestId'], reqId);
        expect(body['type'], 'still_here');

        return http.Response(
          jsonEncode({
            'id': 'pin-101',
            'kind': 'permanent',
            'authorUsername': 'selam',
            'authorTrustScore': 100,
            'location': {
              'type': 'Point',
              'coordinates': [38.75, 9.02],
            },
            'fromPlace': 'Megenagna',
            'toPlace': 'Bole',
            'landmark': 'Near CBE',
            'transportType': 'minibus',
            'fareMinEtb': 15,
            'fareMaxEtb': 20,
            'timeWindows': ['morning'],
            'wellLitNight': true,
            'likesCount': 2,
            'dislikesCount': 0,
            'score': 2,
            'lastConfirmedAt': '2026-12-11T12:00:00.000Z',
            'createdAt': '2026-12-11T10:00:00.000Z',
            'updatedAt': '2026-12-11T12:00:00.000Z',
          }),
          200,
        );
      });

      final api = GuzoPinApiClient(cache: cache, httpClient: mockHttp);
      final syncedCount = await api.replayPendingQueue();

      expect(syncedCount, 1);
      expect(cache.getPendingQueue(), isEmpty);
    });

    test('markNotificationsRead sends PATCH /api/notifications and returns modifiedCount',
        () async {
      final cache = await LocalCache.create();
      await cache.saveAuthCredentials(
        username: 'abebe',
        deviceToken: 'tok-123',
        city: 'Addis Ababa',
      );

      final requests = <http.Request>[];
      final mockHttp = MockClient((request) async {
        requests.add(request);
        expect(request.method, 'PATCH');
        expect(request.url.path, '/api/notifications');
        expect(request.headers['Authorization'], 'Bearer tok-123');
        final body = jsonDecode(request.body) as Map<String, dynamic>;
        if (body.containsKey('ids')) {
          return http.Response(jsonEncode({'modifiedCount': 1}), 200);
        }
        return http.Response(jsonEncode({'modifiedCount': 3}), 200);
      });

      final api = GuzoPinApiClient(cache: cache, httpClient: mockHttp);

      final allCount = await api.markNotificationsRead();
      expect(allCount, 3);
      expect(jsonDecode(requests[0].body), <String, dynamic>{});

      final partialCount = await api.markNotificationsRead(ids: ['notif-1']);
      expect(partialCount, 1);
      expect(jsonDecode(requests[1].body), {'ids': ['notif-1']});
    });

    test('followTarget and unfollowTarget return following boolean', () async {
      final cache = await LocalCache.create();
      await cache.saveAuthCredentials(
        username: 'abebe',
        deviceToken: 'tok-123',
        city: 'Addis Ababa',
      );

      final mockHttp = MockClient((request) async {
        expect(request.url.path, '/api/follow');
        expect(request.headers['Authorization'], 'Bearer tok-123');
        final body = jsonDecode(request.body) as Map<String, dynamic>;
        expect(body['targetType'], 'route');
        expect(body['targetValue'], 'Megenagna->Bole');
        return http.Response(
          jsonEncode({
            'followerUsername': 'abebe',
            'targetType': 'route',
            'targetValue': 'megenagna->bole',
            'following': request.method == 'POST',
          }),
          200,
        );
      });

      final api = GuzoPinApiClient(cache: cache, httpClient: mockHttp);
      expect(
        await api.followTarget(
          targetType: 'route',
          targetValue: 'Megenagna->Bole',
        ),
        isTrue,
      );
      expect(
        await api.unfollowTarget(
          targetType: 'route',
          targetValue: 'Megenagna->Bole',
        ),
        isFalse,
      );
    });
  });

  group('Widget Tests', () {
    testWidgets('PinDetailSheet renders route, ETB fare, and triggers reaction',
        (tester) async {
      final pin = PinModel.fromJson({
        'id': 'pin-widget-1',
        'kind': 'permanent',
        'authorUsername': 'abebe_k',
        'authorTrustScore': 120,
        'authorTier': 'Trusted Guide',
        'location': {
          'type': 'Point',
          'coordinates': [38.7995, 9.0204],
        },
        'distanceMeters': 120,
        'fromPlace': 'Megenagna',
        'toPlace': 'Bole',
        'landmark': 'Behind Total gas station',
        'transportType': 'minibus',
        'fareMinEtb': 15,
        'fareMaxEtb': 25,
        'timeWindows': ['morning'],
        'wellLitNight': true,
        'likesCount': 5,
        'dislikesCount': 0,
        'score': 5,
        'lastConfirmedAt': '2026-12-11T10:00:00.000Z',
        'createdAt': '2026-12-11T10:00:00.000Z',
        'updatedAt': '2026-12-11T10:00:00.000Z',
      });

      ReactionType? triggeredReaction;

      await tester.pumpWidget(
        MaterialApp(
          theme: GuzoPinTheme.light(),
          home: Scaffold(
            body: PinDetailSheet(
              pin: pin,
              onReact: (r) => triggeredReaction = r,
            ),
          ),
        ),
      );

      expect(find.text('Megenagna'), findsOneWidget);
      expect(find.text('Bole'), findsOneWidget);
      expect(find.text('15–25 ETB'), findsOneWidget);
      expect(find.textContaining('@abebe_k'), findsOneWidget);
      expect(find.textContaining('Trusted Guide'), findsOneWidget);

      await tester.ensureVisible(find.text('Still Here'));
      await tester.tap(find.text('Still Here'));
      await tester.pump();
      expect(triggeredReaction, ReactionType.stillHere);

      await tester.ensureVisible(find.text('Like (5)'));
      await tester.tap(find.text('Like (5)'));
      await tester.pump();
      expect(triggeredReaction, ReactionType.like);
    });
  });

  group('Phase 2: Ethiopian Calendar & 12h Clock', () {
    test('converts 2026-12-12T01:24+03:00 to Tahsas 3, 2019 ዓ.ም. and 7:24 ሌሊት',
        () {
      final dt = DateTime.parse('2026-12-12T01:24:00+03:00');
      final eth = EthiopianDateTime.fromDateTime(dt);

      expect(eth.year, 2019);
      expect(eth.month, 4); // Tahsas
      expect(eth.day, 3);
      expect(eth.ethHour, 7);
      expect(eth.minute, 24);
      expect(eth.periodAm, 'ሌሊት');
      expect(eth.formatDate(lang: AppLang.en), 'Tahsas 3, 2019 ዓ.ም.');
      expect(eth.formatDate(lang: AppLang.am), 'ታኅሣሥ 3 ቀን 2019 ዓ.ም.');
      expect(eth.formatTime(lang: AppLang.am), '7:24 ሌሊት');
    });

    test('handles Pagumen 5/6 leap year boundaries (2026-09-10 and 2027-09-11)',
        () {
      // 2018 E.C. is not a leap year (2018 % 4 == 2) -> Pagumen 5 on 2026-09-10
      final end2018 = EthiopianDateTime.fromDateTime(
        DateTime.parse('2026-09-10T12:00:00+03:00'),
      );
      expect(EthiopianDateTime.isLeapYear(2018), isFalse);
      expect(EthiopianDateTime.daysInMonth(2018, 13), 5);
      expect(end2018.year, 2018);
      expect(end2018.month, 13);
      expect(end2018.day, 5);
      expect(end2018.formatDate(lang: AppLang.en), 'Pagumen 5, 2018 ዓ.ም.');

      // 2019 E.C. is a leap year (2019 % 4 == 3) -> Pagumen 6 on 2027-09-11
      final end2019 = EthiopianDateTime.fromDateTime(
        DateTime.parse('2027-09-11T12:00:00+03:00'),
      );
      expect(EthiopianDateTime.isLeapYear(2019), isTrue);
      expect(EthiopianDateTime.daysInMonth(2019, 13), 6);
      expect(end2019.year, 2019);
      expect(end2019.month, 13);
      expect(end2019.day, 6);
      expect(end2019.formatDate(lang: AppLang.en), 'Pagumen 6, 2019 ዓ.ም.');
    });
  });

  group('Phase 2: 21 Ethiopian Cities & Bounds', () {
    test('registry has all 21 cities and findNearestCity resolves accurately',
        () {
      expect(ethiopianCities.length, 21);
      expect(findNearestCity(9.025, 38.747).slug, 'addis-ababa');
      expect(findNearestCity(7.062, 38.476).slug, 'hawassa');
      expect(findNearestCity(13.496, 39.475).slug, 'mekelle');
      expect(findNearestCity(9.593, 41.866).slug, 'dire-dawa');
      expect(findNearestCity(11.594, 37.391).slug, 'bahir-dar');
    });

    test('isInsideEthiopia filters out coordinates outside Ethiopia', () {
      expect(isInsideEthiopia(9.025, 38.747), isTrue); // Addis Ababa
      expect(isInsideEthiopia(13.496, 39.475), isTrue); // Mekelle
      expect(isInsideEthiopia(-1.286, 36.817), isFalse); // Nairobi
      expect(isInsideEthiopia(51.507, -0.127), isFalse); // London
    });
  });

  group('Phase 2: EN / AM Localization', () {
    test('translates transport types, alerts, and Ethiopian months cleanly', () {
      final en = AppStrings.of(AppLang.en);
      final am = AppStrings.of(AppLang.am);

      expect(en.transportLabel(TransportType.intercityBus), 'Intercity Bus');
      expect(am.transportLabel(TransportType.intercityBus), 'የክልል አውቶቡስ');
      expect(TransportType.fromJson('ride'), TransportType.ride);
      expect(TransportType.fromJson('feres'), TransportType.feres);
      expect(TransportType.fromJson('yango'), TransportType.yango);
      expect(en.transportLabel(TransportType.ride), 'RIDE');
      expect(am.transportLabel(TransportType.ride), 'ራይድ');
      expect(en.transportLabel(TransportType.feres), 'Feres');
      expect(am.transportLabel(TransportType.feres), 'ፈረስ');
      expect(en.transportLabel(TransportType.yango), 'Yango');
      expect(am.transportLabel(TransportType.yango), 'ያንጎ');
      expect(en.alertLabel(LiveAlertType.longQueue), 'Long Queue');
      expect(am.alertLabel(LiveAlertType.longQueue), 'ረጅም ሰልፍ');
      expect(en.ethiopianMonth(1), 'Meskerem');
      expect(am.ethiopianMonth(1), 'መስከረም');
      expect(en.ethiopianMonth(13), 'Pagumen');
      expect(am.ethiopianMonth(13), 'ጳጉሜን');
    });
  });

  group('Phase 2: Models, API & City Offline Packs', () {
    setUp(() {
      SharedPreferences.setMockInitialValues({});
    });

    test('parses ChatMessageModel, FareEstimateModel, and AppReleaseInfo', () {
      final msg = ChatMessageModel.fromJson({
        'id': 'msg-1',
        'citySlug': 'adama',
        'authorUsername': 'dawit',
        'authorTier': 'Regular',
        'message': 'Minibuses moving fast at Mebrat Hayl',
        'createdAt': '2026-12-11T10:00:00.000Z',
        'expireAt': '2026-12-12T10:00:00.000Z',
      });
      expect(msg.citySlug, 'adama');
      expect(msg.authorTier, UserTier.regular);

      final est = FareEstimateModel.fromJson({
        'citySlug': 'addis-ababa',
        'fromPlace': 'Megenagna',
        'toPlace': 'Bole',
        'transportType': 'minibus',
        'sampleCount': 8,
        'typicalMinEtb': 15,
        'typicalMaxEtb': 25,
        'avgFareEtb': 20.5,
        'surgeDetected': true,
      });
      expect(est.rangeLabel, '15–25 ETB');
      expect(est.surgeDetected, isTrue);

      final rel = AppReleaseInfo.fromJson({
        'version': '2.0.0',
        'versionCode': 2,
        'buildDate': '2026-12-12',
        'sizeBytes': 24500000,
        'downloadUrl': '/api/app/apk',
        'githubReleaseUrl': 'https://github.com/example/releases/latest',
        'releaseNotes': 'Phase 2 release',
        'available': true,
      });
      expect(rel.version, '2.0.0');
      expect(rel.available, isTrue);
    });

    test('quickAuth sends lat and lng when provided', () async {
      final cache = await LocalCache.create();
      final mockHttp = MockClient((request) async {
        expect(request.url.path, '/api/auth/quick');
        final body = jsonDecode(request.body) as Map<String, dynamic>;
        expect(body['lat'], 7.0621);
        expect(body['lng'], 38.4763);
        return http.Response(
          jsonEncode({
            'user': {
              'username': 'hawassa_rider',
              'displayName': 'hawassa_rider',
              'city': 'Hawassa',
              'trustScore': 50,
              'tier': 'New Commuter',
              'stats': {
                'pinsCreated': 0,
                'likesReceived': 0,
                'dislikesReceived': 0,
              },
              'createdAt': '2026-12-12T00:00:00.000Z',
            },
            'deviceToken': 'tok-hawassa',
          }),
          200,
        );
      });

      final api = GuzoPinApiClient(cache: cache, httpClient: mockHttp);
      final res = await api.quickAuth(
        username: 'hawassa_rider',
        city: 'Hawassa',
        lat: 7.0621,
        lng: 38.4763,
      );
      expect(res.user.city, 'Hawassa');
    });

    test('quickAuth sends passphrase when provided', () async {
      final cache = await LocalCache.create();
      final mockHttp = MockClient((request) async {
        expect(request.url.path, '/api/auth/quick');
        final body = jsonDecode(request.body) as Map<String, dynamic>;
        expect(body['username'], 'abebe_commuter');
        expect(body['passphrase'], 'taxi1234');
        return http.Response(
          jsonEncode({
            'user': {
              'username': 'abebe_commuter',
              'displayName': 'abebe_commuter',
              'city': 'Addis Ababa',
              'trustScore': 50,
              'tier': 'New Commuter',
              'stats': {
                'pinsCreated': 0,
                'likesReceived': 0,
                'dislikesReceived': 0,
              },
              'createdAt': '2026-12-12T00:00:00.000Z',
            },
            'deviceToken': 'tok-abebe',
          }),
          200,
        );
      });

      final api = GuzoPinApiClient(cache: cache, httpClient: mockHttp);
      final res = await api.quickAuth(
        username: 'abebe_commuter',
        city: 'Addis Ababa',
        passphrase: 'taxi1234',
      );
      expect(res.user.username, 'abebe_commuter');
    });

    test('stores Phase 2 preferences and purges expired alerts in city packs',
        () async {
      final cache = await LocalCache.create();
      await cache.setPreferredLang(AppLang.am);
      await cache.setThemeMode(ThemeMode.dark);
      await cache.setEthCalendarEnabled(false);
      await cache.setPinHerePromptDismissed(true);

      expect(cache.getPreferredLang(), AppLang.am);
      expect(cache.getThemeMode(), ThemeMode.dark);
      expect(cache.getEthCalendarEnabled(), isFalse);
      expect(cache.getPinHerePromptDismissed(), isTrue);

      final now = DateTime.utc(2026, 12, 12, 10, 0);
      final activePin = PinModel.fromJson({
        'id': 'hawassa-1',
        'kind': 'permanent',
        'citySlug': 'hawassa',
        'authorUsername': 'selam',
        'authorTrustScore': 80,
        'location': {
          'type': 'Point',
          'coordinates': [38.4763, 7.0621],
        },
        'fromPlace': 'Piassa',
        'toPlace': 'Atote',
        'landmark': 'Main square',
        'transportType': 'bajaj',
        'fareMinEtb': 10,
        'fareMaxEtb': 15,
        'timeWindows': ['daytime'],
        'wellLitNight': true,
        'likesCount': 2,
        'dislikesCount': 0,
        'score': 2,
        'lastConfirmedAt': now.toIso8601String(),
        'createdAt': now.toIso8601String(),
        'updatedAt': now.toIso8601String(),
      });

      await cache.saveCityPack('hawassa', [activePin], now: now);
      final pack = await cache.readCityPack('hawassa', now: now);
      expect(pack.pins.length, 1);
      expect(pack.pins.first.citySlug, 'hawassa');
    });

    testWidgets(
        'ProfileOnboardingDialog shows Download & Install Update when versionCode > 66 and runs in-app updater',
        (tester) async {
      final cache = await LocalCache.create();

      final mockHttp = MockClient((request) async {
        if (request.url.path == '/api/app/latest') {
          return http.Response(
            jsonEncode({
              'version': '2.2.0',
              'versionCode': 67,
              'buildDate': '2026-12-13',
              'sizeBytes': 25000000,
              'downloadUrl': '/api/app/apk',
              'githubReleaseUrl': 'https://github.com/example/releases/latest',
              'releaseNotes': 'Bug fixes',
              'available': true,
            }),
            200,
          );
        }
        fail('Unexpected request path: ${request.url.path}');
      });

      String? launchedDownloadUrl;
      final mockUpdater = _MockApkUpdater(
        onDownload: (baseUrl, downloadUrl, onProgress) async {
          launchedDownloadUrl = '$baseUrl$downloadUrl';
          onProgress?.call(32, 64);
          onProgress?.call(64, 64);
          return File('/tmp/guzopin-update.apk');
        },
      );

      final api = GuzoPinApiClient(cache: cache, httpClient: mockHttp);

      await tester.pumpWidget(
        MaterialApp(
          theme: GuzoPinTheme.light(),
          home: Scaffold(
            body: ProfileOnboardingDialog(
              apiClient: api,
              onAuthChanged: (_) {},
              apkUpdater: mockUpdater,
            ),
          ),
        ),
      );

      expect(find.text('v2.1.36'), findsOneWidget);

      await tester.ensureVisible(find.text('Check'));
      await tester.tap(find.text('Check'));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 50));

      expect(find.text('Download & Install Update'), findsOneWidget);
      expect(find.textContaining('Update available: v2.2.0'), findsOneWidget);

      await tester.ensureVisible(find.text('Download & Install Update'));
      await tester.tap(find.text('Download & Install Update'));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 50));

      expect(launchedDownloadUrl, '${LocalCache.defaultApiBaseUrl}/api/app/apk');
      expect(
        find.text('Installer opened. Tap Install to finish.'),
        findsOneWidget,
      );
    });

    testWidgets(
        'ProfileOnboardingDialog shows Latest up to date (v2.1.36) and hides Download button when versionCode <= 66',
        (tester) async {
      final cache = await LocalCache.create();

      final mockHttp = MockClient((request) async {
        if (request.url.path == '/api/app/latest') {
          return http.Response(
            jsonEncode({
              'version': '2.1.36',
              'versionCode': 66,
              'buildDate': '2026-12-13',
              'sizeBytes': 25000000,
              'downloadUrl': '/api/app/apk',
              'githubReleaseUrl': 'https://github.com/example/releases/latest',
              'releaseNotes': 'Current release',
              'available': true,
            }),
            200,
          );
        }
        fail('Unexpected request path: ${request.url.path}');
      });

      final api = GuzoPinApiClient(cache: cache, httpClient: mockHttp);

      await tester.pumpWidget(
        MaterialApp(
          theme: GuzoPinTheme.light(),
          home: Scaffold(
            body: ProfileOnboardingDialog(
              apiClient: api,
              onAuthChanged: (_) {},
            ),
          ),
        ),
      );

      expect(find.text('v2.1.36'), findsOneWidget);

      await tester.ensureVisible(find.text('Check'));
      await tester.tap(find.text('Check'));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 50));

      expect(find.text('Latest up to date (v2.1.36)'), findsOneWidget);
      expect(find.text('Download & Install Update'), findsNothing);
    });

    testWidgets(
        'ProfileOnboardingDialog surfaces HTTP and timeout errors on update check',
        (tester) async {
      final cache = await LocalCache.create();

      var callCount = 0;
      final mockHttp = MockClient((request) async {
        callCount++;
        if (callCount == 1) {
          return http.Response(
            jsonEncode({'error': 'Release metadata unavailable'}),
            502,
          );
        }
        throw TimeoutException('Request timed out');
      });

      final api = GuzoPinApiClient(cache: cache, httpClient: mockHttp);

      await tester.pumpWidget(
        MaterialApp(
          theme: GuzoPinTheme.light(),
          home: Scaffold(
            body: ProfileOnboardingDialog(
              apiClient: api,
              onAuthChanged: (_) {},
            ),
          ),
        ),
      );

      await tester.ensureVisible(find.text('Check'));
      await tester.tap(find.text('Check'));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 50));

      expect(
        find.text('HTTP 502: Release metadata unavailable'),
        findsOneWidget,
      );

      await tester.tap(find.text('Check'));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 50));

      expect(find.text('Update check timed out.'), findsOneWidget);
    });

    test('ApkUpdater streams APK, reports progress, and surfaces permission errors',
        () async {
      final tempDir = await Directory.systemTemp.createTemp('guzopin_apk_test_');
      addTearDown(() async {
        if (await tempDir.exists()) {
          await tempDir.delete(recursive: true);
        }
      });

      final progressEvents = <(int, int?)>[];
      final updater = ApkUpdater(
        clientFactory: () => MockClient.streaming((request, bodyStream) async {
          return http.StreamedResponse(
            Stream.fromIterable([
              [1, 2, 3],
              [4, 5, 6, 7],
            ]),
            200,
            contentLength: 7,
          );
        }),
        tempDirProvider: () async => tempDir,
        installerLauncher: (path) async => const ApkInstallResult(
          launched: false,
          message: 'Install permission denied.',
        ),
      );

      await expectLater(
        () => updater.downloadAndInstall(
          apiBaseUrl: 'https://guzopin.example.com',
          downloadUrl: '/api/app/apk',
          onProgress: (received, total) {
            progressEvents.add((received, total));
          },
        ),
        throwsA(
          isA<ApkUpdateException>().having(
            (e) => e.message,
            'message',
            'Install permission denied.',
          ),
        ),
      );

      expect(progressEvents, [(3, 7), (7, 7)]);
      final downloaded = File('${tempDir.path}/guzopin-update.apk');
      expect(await downloaded.exists(), isTrue);
      expect(await downloaded.readAsBytes(), [1, 2, 3, 4, 5, 6, 7]);
    });
  });

  group('Phase 3 Models, API Client & Splash Screen', () {
    setUp(() {
      SharedPreferences.setMockInitialValues({});
    });

    test('parses Phase 3 PinModel, FareEstimateModel, TransferRouteModel, SavedCommuteModel & UserProfileResponse', () {
      final pin = PinModel.fromJson({
        'id': 'pin-p3',
        'kind': 'permanent',
        'authorUsername': 'abebe',
        'authorTrustScore': 110,
        'location': {'type': 'Point', 'coordinates': [38.79, 9.02]},
        'fromPlace': 'Megenagna',
        'toPlace': 'Bole',
        'landmark': 'Behind Total',
        'transportType': 'minibus',
        'fareMinEtb': 15,
        'fareMaxEtb': 25,
        'timeWindows': ['morning'],
        'wellLitNight': true,
        'queueStatus': 'long_queue',
        'queueUpdatedAt': '2026-12-12T10:00:00.000Z',
        'weatherTag': 'rain',
        'fairCount': 7,
        'overpricedCount': 2,
        'photoDataUrl': 'data:image/png;base64,iVBORw0KGgo=',
        'landmarkTags': ['Gas Station', 'CBE Bank'],
        'likesCount': 5,
        'dislikesCount': 0,
        'score': 5,
        'lastConfirmedAt': '2026-12-12T10:00:00.000Z',
        'createdAt': '2026-12-12T09:00:00.000Z',
        'updatedAt': '2026-12-12T10:00:00.000Z',
      });

      expect(pin.queueStatus, QueueStatus.longQueue);
      expect(pin.weatherTag, WeatherTag.rain);
      expect(pin.fairCount, 7);
      expect(pin.overpricedCount, 2);
      expect(pin.photoDataUrl, 'data:image/png;base64,iVBORw0KGgo=');
      expect(pin.landmarkTags, ['Gas Station', 'CBE Bank']);

      final roundTrip = PinModel.fromJson(pin.toJson());
      expect(roundTrip.queueStatus, QueueStatus.longQueue);
      expect(roundTrip.weatherTag, WeatherTag.rain);
      expect(roundTrip.fairCount, 7);
      expect(roundTrip.landmarkTags, ['Gas Station', 'CBE Bank']);

      final fare = FareEstimateModel.fromJson({
        'citySlug': 'addis-ababa',
        'fromPlace': 'Megenagna',
        'toPlace': 'Bole',
        'transportType': 'minibus',
        'sampleCount': 12,
        'typicalMinEtb': 15,
        'typicalMaxEtb': 25,
        'medianMinEtb': 18,
        'medianMaxEtb': 22,
        'avgFareEtb': 20.0,
        'surgeDetected': false,
      });
      expect(fare.medianMinEtb, 18);
      expect(fare.medianMaxEtb, 22);
      expect(fare.medianRangeLabel, '18–22 ETB');

      final routeSuggestion = RouteSuggestionResult.fromJson({
        'from': 'Piassa',
        'to': 'Bole',
        'directPins': [],
        'transferHubs': [],
        'transferRoutes': [
          {
            'transferHub': 'Mexico',
            'leg1': pin.toJson(),
            'leg2': pin.toJson(),
            'combinedFareMinEtb': 30,
            'combinedFareMaxEtb': 45,
          },
        ],
      });
      expect(routeSuggestion.transferRoutes.length, 1);
      expect(routeSuggestion.transferRoutes.first.transferHub, 'Mexico');
      expect(routeSuggestion.transferRoutes.first.combinedFareLabel, '30–45 ETB');

      final commute = SavedCommuteModel.fromJson({
        'id': 'commute-1',
        'username': 'abebe',
        'label': 'Home ↔ Work',
        'fromPlace': 'Megenagna',
        'toPlace': 'Bole',
        'city': 'Addis Ababa',
        'createdAt': '2026-12-12T08:00:00.000Z',
      });
      expect(commute.label, 'Home ↔ Work');

      final profileResp = UserProfileResponse.fromJson({
        'user': {
          'username': 'abebe',
          'displayName': 'Abebe',
          'city': 'Addis Ababa',
          'trustScore': 110,
          'tier': 'Trusted Guide',
          'stats': {'pinsCreated': 1, 'likesReceived': 5, 'dislikesReceived': 0},
          'createdAt': '2026-12-12T08:00:00.000Z',
        },
        'recentPins': [pin.toJson()],
      });
      expect(profileResp.user.username, 'abebe');
      expect(profileResp.recentPins.length, 1);
      expect(profileResp.recentPins.first.id, 'pin-p3');
    });

    test('GuzoPinApiClient supports commutes, fetchUserProfile, and reactToPin Phase 3 options', () async {
      final cache = await LocalCache.create();
      await cache.saveAuthCredentials(
        username: 'abebe',
        deviceToken: 'tok-abc',
        city: 'Addis Ababa',
      );

      final client = GuzoPinApiClient(
        cache: cache,
        httpClient: MockClient((req) async {
          if (req.url.path == '/api/commutes' && req.method == 'GET') {
            return http.Response(
              jsonEncode({
                'commutes': [
                  {
                    'id': 'c1',
                    'username': 'abebe',
                    'label': 'Morning',
                    'fromPlace': 'Piassa',
                    'toPlace': 'Bole',
                    'city': 'Addis Ababa',
                    'createdAt': '2026-12-12T08:00:00.000Z',
                  },
                ],
              }),
              200,
            );
          }
          if (req.url.path == '/api/commutes' && req.method == 'POST') {
            final body = jsonDecode(req.body) as Map<String, dynamic>;
            expect(body['label'], 'Work');
            return http.Response(
              jsonEncode({
                'commute': {
                  'id': 'c2',
                  'username': 'abebe',
                  'label': body['label'],
                  'fromPlace': body['fromPlace'],
                  'toPlace': body['toPlace'],
                  'city': 'Addis Ababa',
                  'createdAt': '2026-12-12T08:00:00.000Z',
                },
              }),
              201,
            );
          }
          if (req.url.path == '/api/commutes' && req.method == 'DELETE') {
            return http.Response(jsonEncode({'deleted': true}), 200);
          }
          if (req.url.path == '/api/pins/p1/react' && req.method == 'POST') {
            final body = jsonDecode(req.body) as Map<String, dynamic>;
            expect(body['queueStatus'], 'moving');
            expect(body['fareVerdict'], 'fair');
            return http.Response(
              jsonEncode({
                'pin': {
                  'id': 'p1',
                  'kind': 'permanent',
                  'authorUsername': 'selam',
                  'authorTrustScore': 80,
                  'location': {'type': 'Point', 'coordinates': [38.75, 9.02]},
                  'fromPlace': 'Piassa',
                  'toPlace': 'Bole',
                  'landmark': 'Main square',
                  'transportType': 'minibus',
                  'timeWindows': ['morning'],
                  'wellLitNight': true,
                  'queueStatus': 'moving',
                  'fairCount': 1,
                  'overpricedCount': 0,
                  'likesCount': 1,
                  'dislikesCount': 0,
                  'score': 1,
                  'lastConfirmedAt': '2026-12-12T10:00:00.000Z',
                  'createdAt': '2026-12-12T09:00:00.000Z',
                  'updatedAt': '2026-12-12T10:00:00.000Z',
                },
              }),
              200,
            );
          }
          return http.Response('Not found', 404);
        }),
      );

      final list = await client.fetchCommutes('abebe');
      expect(list.length, 1);
      expect(list.first.label, 'Morning');

      final created = await client.saveCommute(
        label: 'Work',
        fromPlace: 'Megenagna',
        toPlace: 'Bole',
      );
      expect(created.id, 'c2');

      final deleted = await client.deleteCommute('c2');
      expect(deleted, isTrue);

      final updatedPin = await client.reactToPin(
        pinId: 'p1',
        type: ReactionType.stillHere,
        clientRequestId: 'req-123',
        queueStatus: QueueStatus.moving,
        fareVerdict: FareVerdict.fair,
      );
      expect(updatedPin.queueStatus, QueueStatus.moving);
      expect(updatedPin.fairCount, 1);
    });

    testWidgets('SplashScreen renders GuzoPin wordmark and transitions to nextScreen', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          home: SplashScreen(
            displayDuration: const Duration(milliseconds: 200),
            nextScreenBuilder: (_) => const Scaffold(
              body: Text('HOME_SCREEN'),
            ),
          ),
        ),
      );

      expect(find.byType(Image), findsOneWidget);
      await tester.pump(const Duration(milliseconds: 250));
      await tester.pumpAndSettle();
      expect(find.text('HOME_SCREEN'), findsOneWidget);
    });
  });

  group('Phase 4 Models, Subscription API & OnboardingScreen', () {
    setUp(() {
      SharedPreferences.setMockInitialValues({});
    });

    test('PublicUser.fromJson & toJson handle trial, pro, chatUnlocked & points',
        () {
      final user = PublicUser.fromJson({
        'username': 'dawit_addis',
        'displayName': 'Dawit',
        'city': 'Addis Ababa',
        'trustScore': 125,
        'tier': 'Trusted Guide',
        'plan': 'pro',
        'trialEndsAt': '2026-12-27T00:00:00.000Z',
        'proExpiresAt': '2027-12-13T00:00:00.000Z',
        'chatUnlocked': true,
        'points': 25,
        'stats': {
          'pinsCreated': 5,
          'likesReceived': 10,
          'dislikesReceived': 0,
        },
        'createdAt': '2026-12-13T00:00:00.000Z',
      });

      expect(user.plan, UserPlan.pro);
      expect(user.chatUnlocked, isTrue);
      expect(user.points, 25);
      expect(user.trialEndsAt, isNotNull);
      expect(user.proExpiresAt, isNotNull);

      final roundTrip = PublicUser.fromJson(user.toJson());
      expect(roundTrip.plan, UserPlan.pro);
      expect(roundTrip.chatUnlocked, isTrue);
      expect(roundTrip.points, 25);
    });

    test('ChatMessageModel parses imageDataUrl, mentions, replyTo, sharedLocation & sharedPin',
        () {
      final msg = ChatMessageModel.fromJson({
        'id': 'msg-42',
        'citySlug': 'addis-ababa',
        'authorUsername': 'selam',
        'authorTier': 'Regular',
        'message': '@abebe check this spot',
        'imageDataUrl': 'data:image/jpeg;base64,/9j/4AAQ',
        'mentions': ['abebe'],
        'replyTo': {
          'id': 'msg-41',
          'username': 'abebe',
          'text': 'Any taxis at Bole?',
        },
        'sharedLocation': {
          'lat': 8.995,
          'lng': 38.789,
          'label': 'Bole Medhanialem',
        },
        'sharedPin': {
          'id': 'pin-9',
          'fromPlace': 'Bole',
          'toPlace': 'Megenagna',
          'transportType': 'minibus',
          'fareLabel': '15–20 ETB',
        },
        'createdAt': '2026-12-13T12:00:00.000Z',
        'expireAt': '2026-12-14T12:00:00.000Z',
      });

      expect(msg.imageDataUrl, 'data:image/jpeg;base64,/9j/4AAQ');
      expect(msg.mentions, ['abebe']);
      expect(msg.replyTo?.id, 'msg-41');
      expect(msg.replyTo?.username, 'abebe');
      expect(msg.sharedLocation?.label, 'Bole Medhanialem');
      expect(msg.sharedPin?.id, 'pin-9');
      expect(msg.sharedPin?.transportType, TransportType.minibus);

      final roundTrip = ChatMessageModel.fromJson(msg.toJson());
      expect(roundTrip.replyTo?.text, 'Any taxis at Bole?');
      expect(roundTrip.sharedPin?.fareLabel, '15–20 ETB');
      expect(roundTrip.mentions, ['abebe']);
    });

    test('API client handles fetchChatMessages, postChatMessage, startProCheckout & verifyProSubscription',
        () async {
      final cache = await LocalCache.create();
      await cache.saveAuthCredentials(
        username: 'dawit',
        deviceToken: 'tok-999',
        city: 'Addis Ababa',
      );

      final mockHttp = MockClient((request) async {
        if (request.url.path == '/api/chat' && request.method == 'GET') {
          return http.Response(
            jsonEncode({
              'messages': [],
              'count': 0,
              'citySlug': 'addis-ababa',
              'chatAccess': {
                'unlocked': false,
                'reason': 'trial_expired',
                'plan': 'free',
              },
            }),
            200,
          );
        }
        if (request.url.path == '/api/chat' && request.method == 'POST') {
          final body = jsonDecode(request.body) as Map<String, dynamic>;
          expect(body['replyToId'], 'msg-1');
          expect(body['mentions'], ['abebe']);
          expect(body['sharedPinId'], 'pin-9');
          return http.Response(
            jsonEncode({
              'message': {
                'id': 'msg-2',
                'citySlug': 'addis-ababa',
                'authorUsername': 'dawit',
                'authorTier': 'New Commuter',
                'message': body['message'],
                'mentions': body['mentions'],
                'createdAt': '2026-12-13T12:05:00.000Z',
                'expireAt': '2026-12-14T12:05:00.000Z',
              },
            }),
            201,
          );
        }
        if (request.url.path == '/api/subscription/checkout') {
          final body = jsonDecode(request.body) as Map<String, dynamic>;
          expect(body['phoneNumber'], '0900123456');
          return http.Response(
            jsonEncode({
              'checkoutUrl': 'https://checkout.chapa.co/test/123',
              'txRef': 'guzopin-pro-123',
              'mode': 'sandbox_sim',
              'amountEtb': 199,
            }),
            200,
          );
        }
        if (request.url.path == '/api/subscription/verify') {
          return http.Response(
            jsonEncode({
              'verified': true,
              'txRef': 'guzopin-pro-123',
              'plan': 'pro',
              'user': {
                'username': 'dawit',
                'displayName': 'Dawit',
                'city': 'Addis Ababa',
                'trustScore': 75,
                'tier': 'Regular',
                'plan': 'pro',
                'chatUnlocked': true,
                'points': 25,
                'stats': {
                  'pinsCreated': 0,
                  'likesReceived': 0,
                  'dislikesReceived': 0,
                },
                'createdAt': '2026-12-13T00:00:00.000Z',
              },
            }),
            200,
          );
        }
        fail('Unexpected ${request.method} ${request.url.path}');
      });

      final client = GuzoPinApiClient(cache: cache, httpClient: mockHttp);

      final chatResp = await client.fetchChatMessages(citySlug: 'addis-ababa');
      expect(chatResp.chatAccess.unlocked, isFalse);
      expect(chatResp.chatAccess.reason, 'trial_expired');

      final posted = await client.postChatMessage(
        citySlug: 'addis-ababa',
        message: '@abebe here',
        replyToId: 'msg-1',
        mentions: ['abebe'],
        sharedPinId: 'pin-9',
      );
      expect(posted.id, 'msg-2');

      final checkout =
          await client.startProCheckout(phoneNumber: '0900123456');
      expect(checkout.txRef, 'guzopin-pro-123');
      expect(checkout.amountEtb, 199);

      final verified = await client.verifyProSubscription(checkout.txRef);
      expect(verified.verified, isTrue);
      expect(verified.plan, UserPlan.pro);
      expect(verified.user.points, 25);

      final cachedUser = cache.getCachedUser();
      expect(cachedUser, isNotNull);
      expect(cachedUser!.plan, UserPlan.pro);
      expect(cachedUser.chatUnlocked, isTrue);
    });

    testWidgets(
        'OnboardingScreen swipes 4 pages with clickable Free & Pro cards, Pro Benefits modal, and navigates',
        (tester) async {
      final cache = await LocalCache.create();
      expect(cache.isOnboardingSeen(), isFalse);

      await tester.pumpWidget(
        MaterialApp(
          theme: GuzoPinTheme.light(),
          home: OnboardingScreen(
            cache: cache,
            nextScreenBuilder: (_) => const Scaffold(
              body: Text('HOME_AFTER_ONBOARDING'),
            ),
          ),
        ),
      );

      // Page 1
      expect(find.textContaining('Get Around with'), findsOneWidget);
      expect(find.text('Ease'), findsOneWidget);
      await tester.tap(find.text('Next'));
      await tester.pumpAndSettle();

      // Page 2
      expect(find.text('Live Routes & Trust'), findsOneWidget);
      await tester.tap(find.text('Next'));
      await tester.pumpAndSettle();

      // Page 3: Both Free & Pro cards clickable
      expect(find.text('Free (14-Day Chat Trial)'), findsOneWidget);
      expect(find.text('1-Year Pro'), findsOneWidget);

      await tester.tap(find.byKey(const Key('onboarding_plan_free')));
      await tester.pump();

      await tester.tap(find.byKey(const Key('onboarding_plan_pro')));
      await tester.pumpAndSettle();

      // Pro Benefits modal opens
      expect(find.text('1-Year Pro Benefits'), findsOneWidget);
      expect(find.text('Continue with 1-Year Pro'), findsOneWidget);

      await tester.tap(find.text('Continue with 1-Year Pro'));
      await tester.pumpAndSettle();

      // Page 4: Account setup for Pro
      expect(find.text('Set Up Your Pro Account'), findsOneWidget);
      expect(find.byKey(const Key('onboarding_phone_field')), findsOneWidget);

      await tester.tap(find.text('Skip for now'));
      await tester.pumpAndSettle();

      expect(cache.isOnboardingSeen(), isTrue);
      expect(find.text('HOME_AFTER_ONBOARDING'), findsOneWidget);
    });

    testWidgets(
        'ProfileOnboardingDialog displays 1-Year Pro • Premium and hides Upgrade button for Pro users',
        (tester) async {
      final cache = await LocalCache.create();
      await cache.saveAuthCredentials(
        username: 'dawit',
        deviceToken: 'tok-pro',
        city: 'Addis Ababa',
      );
      final proUser = PublicUser.fromJson({
        'username': 'dawit',
        'displayName': 'Dawit',
        'city': 'Addis Ababa',
        'trustScore': 75,
        'tier': 'Regular',
        'plan': 'pro',
        'proExpiresAt':
            DateTime.now().toUtc().add(const Duration(days: 365)).toIso8601String(),
        'chatUnlocked': true,
        'points': 25,
        'stats': {
          'pinsCreated': 2,
          'likesReceived': 5,
          'dislikesReceived': 0,
        },
        'createdAt': '2026-12-13T00:00:00.000Z',
      });
      await cache.saveCachedUser(proUser);

      final api = GuzoPinApiClient(
        cache: cache,
        httpClient: MockClient((request) async {
          if (request.url.path == '/api/users/dawit') {
            return http.Response(
              jsonEncode({
                'user': proUser.toJson(),
                'recentPins': [],
              }),
              200,
            );
          }
          fail('Unexpected ${request.url.path}');
        }),
      );

      await tester.pumpWidget(
        MaterialApp(
          theme: GuzoPinTheme.light(),
          home: Scaffold(
            body: ProfileOnboardingDialog(
              apiClient: api,
              onAuthChanged: (_) {},
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('1-Year Pro • Premium'), findsOneWidget);
      expect(find.text('+25 Trust Boost'), findsOneWidget);
      expect(find.text('Upgrade to 1-Year Pro (Chapa)'), findsNothing);
    });
  });

  group('Mobile UI Upgrades (Avatar, Top Notice, Pill Back, Notifications)', () {
    setUp(() {
      SharedPreferences.setMockInitialValues({});
    });

    testWidgets('UserAvatar renders illustrated face and settles cleanly',
        (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: GuzoPinTheme.light(),
          home: const Scaffold(
            body: Center(
              child: UserAvatar(username: 'abebe_k', size: 48),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.byType(UserAvatar), findsOneWidget);
      expect(find.byType(CustomPaint), findsWidgets);
    });

    testWidgets('AnimatedTopNotice displays notice and handles tap',
        (tester) async {
      var tapped = false;
      var dismissed = false;

      await tester.pumpWidget(
        MaterialApp(
          theme: GuzoPinTheme.light(),
          home: Scaffold(
            body: AnimatedTopNotice(
              notice: TopNoticeData(
                id: 'n-1',
                title: 'New spot on Megenagna -> Bole',
                body: 'Minibus boarding behind Total',
                username: 'abebe_k',
                onTap: () => tapped = true,
              ),
              onDismiss: () => dismissed = true,
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('New spot on Megenagna -> Bole'), findsOneWidget);
      expect(find.text('Minibus boarding behind Total'), findsOneWidget);
      expect(find.byType(UserAvatar), findsOneWidget);

      await tester.tap(find.text('New spot on Megenagna -> Bole'));
      await tester.pumpAndSettle();

      expect(tapped, isTrue);
      expect(dismissed, isTrue);
    });

    testWidgets('PillBackButton renders arrow_back_rounded and fires onPressed',
        (tester) async {
      var popped = false;
      await tester.pumpWidget(
        MaterialApp(
          theme: GuzoPinTheme.light(),
          home: Scaffold(
            body: PillBackButton(
              onPressed: () => popped = true,
            ),
          ),
        ),
      );

      expect(find.byIcon(Icons.arrow_back_rounded), findsOneWidget);
      await tester.tap(find.byType(PillBackButton));
      await tester.pump();
      expect(popped, isTrue);
    });

    testWidgets('NotificationsScreen renders PillBackButton and UserAvatar cards',
        (tester) async {
      final cache = await LocalCache.create();
      final api = GuzoPinApiClient(
        cache: cache,
        httpClient: MockClient((_) async => http.Response('[]', 200)),
      );
      final notif = NotificationModel.fromJson({
        'id': 'notif-ui-1',
        'recipientUsername': 'dawit',
        'type': 'followed_route_pin',
        'title': 'Route alert: Bole -> Piassa',
        'body': 'Fast moving minibus',
        'pinId': 'pin-99',
        'fromUsername': 'selam_addis',
        'read': false,
        'createdAt': '2026-12-11T10:15:00.000Z',
      });

      await tester.pumpWidget(
        MaterialApp(
          theme: GuzoPinTheme.light(),
          home: NotificationsScreen(
            apiClient: api,
            initialNotifications: [notif],
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.byType(PillBackButton), findsOneWidget);
      expect(find.byType(UserAvatar), findsOneWidget);
      expect(find.text('Route alert: Bole -> Piassa'), findsOneWidget);
      expect(find.text('@selam_addis'), findsOneWidget);
    });
  });
}

class _MockApkUpdater extends ApkUpdater {
  _MockApkUpdater({required this.onDownload});

  final Future<File> Function(
    String baseUrl,
    String downloadUrl,
    void Function(int received, int? total)? onProgress,
  ) onDownload;

  @override
  Future<File> downloadAndInstall({
    required String apiBaseUrl,
    required String downloadUrl,
    void Function(int received, int? total)? onProgress,
  }) {
    return onDownload(apiBaseUrl, downloadUrl, onProgress);
  }
}
