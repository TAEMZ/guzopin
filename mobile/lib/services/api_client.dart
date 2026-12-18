import 'dart:convert';
import 'dart:io';

import 'package:http/http.dart' as http;

import '../l10n/app_strings.dart';
import '../models/ethiopian_cities.dart';
import '../models/guzopin_models.dart';
import '../storage/local_cache.dart';

class ApiException implements Exception {
  final int statusCode;
  final String message;

  const ApiException(this.statusCode, this.message);

  @override
  String toString() => 'ApiException($statusCode): $message';
}

class GuzoPinApiClient {
  final LocalCache cache;
  final http.Client _http;
  final Duration timeout;

  GuzoPinApiClient({
    required this.cache,
    http.Client? httpClient,
    this.timeout = const Duration(seconds: 12),
  }) : _http = httpClient ?? http.Client();

  String get baseUrl => cache.getApiBaseUrl();

  Map<String, String> _headers({bool authenticated = false}) {
    final headers = <String, String>{
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    };
    if (authenticated) {
      final token = cache.getAuthCredentials().deviceToken;
      if (token != null && token.isNotEmpty) {
        headers['Authorization'] = 'Bearer $token';
      }
    }
    return headers;
  }

  dynamic _decodeResponse(http.Response response) {
    final dynamic body = response.body.isNotEmpty ? jsonDecode(response.body) : null;
    if (response.statusCode >= 200 && response.statusCode < 300) {
      return body;
    }
    final errorMsg = body is Map<String, dynamic>
        ? (body['error'] ?? body['message'] ?? 'Request failed').toString()
        : 'HTTP ${response.statusCode}';
    throw ApiException(response.statusCode, errorMsg);
  }

  /// POST /api/auth/quick
  Future<({PublicUser user, String deviceToken})> quickAuth({
    required String username,
    String? displayName,
    required String city,
    double? lat,
    double? lng,
    String? deviceToken,
    String? passphrase,
  }) async {
    final tokenToSend = deviceToken ?? LocalCache.generateUuidV4();
    final uri = Uri.parse('$baseUrl/api/auth/quick');
    final res = await _http
        .post(
          uri,
          headers: _headers(),
          body: jsonEncode({
            'username': username.trim().replaceFirst('@', ''),
            'displayName': (displayName ?? username).trim(),
            'city': city.trim(),
            if (lat != null) 'lat': lat,
            if (lng != null) 'lng': lng,
            'deviceToken': tokenToSend,
            if (passphrase != null && passphrase.isNotEmpty)
              'passphrase': passphrase,
          }),
        )
        .timeout(timeout);

    final data = _decodeResponse(res) as Map<String, dynamic>;
    final userJson = (data['user'] as Map<String, dynamic>?) ?? data;
    final returnedToken = (data['deviceToken'] as String?) ?? tokenToSend;
    final user = PublicUser.fromJson(userJson);

    await cache.saveAuthCredentials(
      username: user.username,
      deviceToken: returnedToken,
      city: user.city,
    );
    await cache.saveCachedUser(user);
    return (user: user, deviceToken: returnedToken);
  }

  /// GET /api/users/[username] (returns user + recentPins)
  Future<UserProfileResponse> fetchUserProfile(String username) async {
    final clean = Uri.encodeComponent(username.trim().replaceFirst('@', ''));
    final uri = Uri.parse('$baseUrl/api/users/$clean');
    final res = await _http.get(uri, headers: _headers()).timeout(timeout);
    final data = _decodeResponse(res) as Map<String, dynamic>;
    final profile = UserProfileResponse.fromJson(data);
    final currentUsername = cache.getAuthCredentials().username;
    if (currentUsername != null &&
        currentUsername.toLowerCase() == profile.user.username.toLowerCase()) {
      await cache.saveCachedUser(profile.user);
    }
    return profile;
  }

  /// GET /api/users/[username]
  Future<PublicUser> getUserProfile(String username) async {
    final profile = await fetchUserProfile(username);
    return profile.user;
  }

  /// GET /api/pins/nearby
  Future<List<PinModel>> getNearbyPins({
    required double lat,
    required double lng,
    int radius = 3000,
    String? city,
    String? from,
    String? to,
    TransportType? type,
  }) async {
    final params = <String, String>{
      'lat': lat.toString(),
      'lng': lng.toString(),
      'radius': radius.toString(),
      if (city != null && city.trim().isNotEmpty) 'city': city.trim(),
      if (from != null && from.trim().isNotEmpty) 'from': from.trim(),
      if (to != null && to.trim().isNotEmpty) 'to': to.trim(),
      if (type != null) 'type': type.apiValue,
    };
    final uri = Uri.parse('$baseUrl/api/pins/nearby').replace(queryParameters: params);
    final res = await _http
        .get(uri, headers: _headers(authenticated: true))
        .timeout(timeout);

    final data = _decodeResponse(res);
    final List<dynamic> rawList;
    if (data is List<dynamic>) {
      rawList = data;
    } else if (data is Map<String, dynamic>) {
      rawList = (data['pins'] as List<dynamic>?) ?? const [];
    } else {
      rawList = const [];
    }

    final now = DateTime.now().toUtc();
    final pins = rawList
        .map((e) => PinModel.fromJson(e as Map<String, dynamic>))
        .where((p) => !p.isExpiredAt(now))
        .toList();

    await cache.savePinsSnapshot(pins, now: now);
    return pins;
  }

  /// POST /api/pins
  Future<PinModel> createPin(Map<String, dynamic> payload) async {
    final uri = Uri.parse('$baseUrl/api/pins');
    final res = await _http
        .post(
          uri,
          headers: _headers(authenticated: true),
          body: jsonEncode(payload),
        )
        .timeout(timeout);
    final data = _decodeResponse(res) as Map<String, dynamic>;
    final pinJson = (data['pin'] as Map<String, dynamic>?) ?? data;
    return PinModel.fromJson(pinJson);
  }

  /// POST /api/pins/[id]/react
  Future<PinModel> reactToPin({
    required String pinId,
    required ReactionType type,
    required String clientRequestId,
    QueueStatus? queueStatus,
    FareVerdict? fareVerdict,
  }) async {
    final uri = Uri.parse('$baseUrl/api/pins/${Uri.encodeComponent(pinId)}/react');
    final res = await _http
        .post(
          uri,
          headers: _headers(authenticated: true),
          body: jsonEncode({
            'type': type.apiValue,
            'clientRequestId': clientRequestId,
            if (queueStatus != null) 'queueStatus': queueStatus.apiValue,
            if (fareVerdict != null) 'fareVerdict': fareVerdict.apiValue,
          }),
        )
        .timeout(timeout);
    final data = _decodeResponse(res) as Map<String, dynamic>;
    final pinJson = (data['pin'] as Map<String, dynamic>?) ?? data;
    return PinModel.fromJson(pinJson);
  }

  /// GET /api/follow
  Future<({Set<String> users, Set<String> routes})> getFollows() async {
    final uri = Uri.parse('$baseUrl/api/follow');
    final res = await _http
        .get(uri, headers: _headers(authenticated: true))
        .timeout(timeout);
    final data = _decodeResponse(res);
    final users = <String>{};
    final routes = <String>{};
    if (data is Map<String, dynamic> && data['follows'] is List<dynamic>) {
      for (final item in data['follows'] as List<dynamic>) {
        if (item is Map<String, dynamic>) {
          final type = item['targetType']?.toString() ?? '';
          final value = (item['targetValue']?.toString() ?? '').trim().toLowerCase();
          if (value.isEmpty) continue;
          if (type == 'user') {
            users.add(value);
          } else if (type == 'route') {
            routes.add(value);
          }
        }
      }
    }
    return (users: users, routes: routes);
  }

  /// POST /api/follow
  Future<bool> followTarget({
    required String targetType, // 'user' | 'route'
    required String targetValue,
  }) async {
    final uri = Uri.parse('$baseUrl/api/follow');
    final res = await _http
        .post(
          uri,
          headers: _headers(authenticated: true),
          body: jsonEncode({
            'targetType': targetType,
            'targetValue': targetValue,
          }),
        )
        .timeout(timeout);
    final data = _decodeResponse(res);
    if (data is Map<String, dynamic>) {
      return (data['following'] as bool?) ?? true;
    }
    return true;
  }

  /// DELETE /api/follow
  Future<bool> unfollowTarget({
    required String targetType, // 'user' | 'route'
    required String targetValue,
  }) async {
    final uri = Uri.parse('$baseUrl/api/follow');
    final res = await _http
        .delete(
          uri,
          headers: _headers(authenticated: true),
          body: jsonEncode({
            'targetType': targetType,
            'targetValue': targetValue,
          }),
        )
        .timeout(timeout);
    final data = _decodeResponse(res);
    if (data is Map<String, dynamic>) {
      return (data['following'] as bool?) ?? false;
    }
    return false;
  }

  /// GET /api/notifications
  Future<List<NotificationModel>> getNotifications() async {
    final uri = Uri.parse('$baseUrl/api/notifications');
    final res = await _http
        .get(uri, headers: _headers(authenticated: true))
        .timeout(timeout);
    final data = _decodeResponse(res);
    final List<dynamic> rawList;
    if (data is List<dynamic>) {
      rawList = data;
    } else if (data is Map<String, dynamic>) {
      rawList = (data['notifications'] as List<dynamic>?) ?? const [];
    } else {
      rawList = const [];
    }
    return rawList
        .map((e) => NotificationModel.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  /// PATCH /api/notifications
  Future<int> markNotificationsRead({List<String>? ids}) async {
    final uri = Uri.parse('$baseUrl/api/notifications');
    final payload = (ids != null && ids.isNotEmpty)
        ? <String, dynamic>{'ids': ids}
        : <String, dynamic>{};
    final res = await _http
        .patch(
          uri,
          headers: _headers(authenticated: true),
          body: jsonEncode(payload),
        )
        .timeout(timeout);
    final data = _decodeResponse(res);
    if (data is Map<String, dynamic>) {
      return (data['modifiedCount'] as num?)?.toInt() ?? 0;
    }
    return 0;
  }

  /// PATCH /api/pins/[id]
  Future<PinModel> updatePin(
    String pinId, {
    required String fromPlace,
    required String toPlace,
    required String landmark,
    int? fareMinEtb,
    int? fareMaxEtb,
    String? lastTaxiTime,
    required bool wellLitNight,
  }) async {
    final uri = Uri.parse('$baseUrl/api/pins/${Uri.encodeComponent(pinId)}');
    final res = await _http
        .patch(
          uri,
          headers: _headers(authenticated: true),
          body: jsonEncode({
            'fromPlace': fromPlace,
            'toPlace': toPlace,
            'landmark': landmark,
            'fareMinEtb': fareMinEtb,
            'fareMaxEtb': fareMaxEtb,
            'lastTaxiTime': lastTaxiTime,
            'wellLitNight': wellLitNight,
          }),
        )
        .timeout(timeout);
    final data = _decodeResponse(res) as Map<String, dynamic>;
    return PinModel.fromJson(data['pin'] as Map<String, dynamic>);
  }

  /// DELETE /api/pins/[id]
  Future<void> deletePin(String pinId) async {
    final uri = Uri.parse('$baseUrl/api/pins/${Uri.encodeComponent(pinId)}');
    final res = await _http
        .delete(uri, headers: _headers(authenticated: true))
        .timeout(timeout);
    _decodeResponse(res);
  }

  /// POST /api/pins/[id]/request-update
  Future<void> requestPinUpdate(String pinId, String note) async {
    final uri = Uri.parse(
      '$baseUrl/api/pins/${Uri.encodeComponent(pinId)}/request-update',
    );
    final res = await _http
        .post(
          uri,
          headers: _headers(authenticated: true),
          body: jsonEncode({'note': note}),
        )
        .timeout(timeout);
    _decodeResponse(res);
  }

  /// PATCH /api/notifications (approve / dismiss update request)
  Future<NotificationModel> resolveUpdateRequest(
    String notificationId,
    String action,
  ) async {
    final uri = Uri.parse('$baseUrl/api/notifications');
    final res = await _http
        .patch(
          uri,
          headers: _headers(authenticated: true),
          body: jsonEncode({'id': notificationId, 'action': action}),
        )
        .timeout(timeout);
    final data = _decodeResponse(res) as Map<String, dynamic>;
    return NotificationModel.fromJson(
      data['notification'] as Map<String, dynamic>,
    );
  }

  /// POST /api/ai/assistant
  Future<Map<String, dynamic>> askAiAssistant({
    required String message,
    required List<Map<String, String>> history,
    String? conversationId,
    required String citySlug,
    double? lat,
    double? lng,
    required AppLang lang,
  }) async {
    final uri = Uri.parse('$baseUrl/api/ai/assistant');
    final res = await _http
        .post(
          uri,
          headers: _headers(authenticated: true),
          body: jsonEncode({
            'message': message,
            'history': history,
            if (conversationId != null && conversationId.isNotEmpty)
              'conversationId': conversationId,
            'citySlug': citySlug,
            if (lat != null) 'lat': lat,
            if (lng != null) 'lng': lng,
            'lang': lang == AppLang.am ? 'am' : 'en',
          }),
        )
        .timeout(const Duration(seconds: 30));
    return _decodeResponse(res) as Map<String, dynamic>;
  }

  /// GET /api/ai/conversations
  Future<List<Map<String, dynamic>>> getAiConversations() async {
    final uri = Uri.parse('$baseUrl/api/ai/conversations');
    final res = await _http
        .get(uri, headers: _headers(authenticated: true))
        .timeout(timeout);
    final data = _decodeResponse(res) as Map<String, dynamic>;
    return ((data['conversations'] as List<dynamic>?) ?? const [])
        .whereType<Map<String, dynamic>>()
        .toList();
  }

  /// GET /api/ai/conversations/[id]
  Future<Map<String, dynamic>> getAiConversationMessages(
    String conversationId,
  ) async {
    final uri = Uri.parse(
      '$baseUrl/api/ai/conversations/${Uri.encodeComponent(conversationId)}',
    );
    final res = await _http
        .get(uri, headers: _headers(authenticated: true))
        .timeout(timeout);
    return _decodeResponse(res) as Map<String, dynamic>;
  }

  /// DELETE /api/ai/conversations/[id]
  Future<void> deleteAiConversation(String conversationId) async {
    final uri = Uri.parse(
      '$baseUrl/api/ai/conversations/${Uri.encodeComponent(conversationId)}',
    );
    final res = await _http
        .delete(uri, headers: _headers(authenticated: true))
        .timeout(timeout);
    _decodeResponse(res);
  }

  /// DELETE /api/chat/[id]
  Future<void> deleteChatMessage(String messageId) async {
    final uri = Uri.parse(
      '$baseUrl/api/chat/${Uri.encodeComponent(messageId)}',
    );
    final res = await _http
        .delete(uri, headers: _headers(authenticated: true))
        .timeout(timeout);
    _decodeResponse(res);
  }

  /// GET /api/routes/suggest?from=&to=
  Future<RouteSuggestionResult> suggestRoutes({
    required String from,
    required String to,
  }) async {
    final uri = Uri.parse('$baseUrl/api/routes/suggest').replace(
      queryParameters: {
        'from': from.trim(),
        'to': to.trim(),
      },
    );
    final res = await _http.get(uri, headers: _headers()).timeout(timeout);
    final data = _decodeResponse(res) as Map<String, dynamic>;
    return RouteSuggestionResult.fromJson(data);
  }

  /// GET /api/routes/geometry?waypoints=lat,lng;lat,lng...
  Future<RouteGeometryResult> fetchRouteGeometry(
    List<({double lat, double lng})> waypoints,
  ) async {
    final encoded =
        waypoints.map((w) => '${w.lat},${w.lng}').join(';');
    final uri = Uri.parse('$baseUrl/api/routes/geometry').replace(
      queryParameters: {'waypoints': encoded},
    );
    final res = await _http.get(uri, headers: _headers()).timeout(timeout);
    final data = _decodeResponse(res) as Map<String, dynamic>;
    return RouteGeometryResult.fromJson(data);
  }

  /// GET /api/geocode?q=&city=
  Future<List<GeocodeResult>> geocode(String query, {String? city}) async {
    final uri = Uri.parse('$baseUrl/api/geocode').replace(
      queryParameters: {
        'q': query.trim(),
        if (city != null && city.trim().isNotEmpty) 'city': city.trim(),
      },
    );
    final res = await _http.get(uri, headers: _headers()).timeout(timeout);
    final data = _decodeResponse(res);
    final List<dynamic> rawList;
    if (data is List<dynamic>) {
      rawList = data;
    } else if (data is Map<String, dynamic>) {
      rawList = (data['results'] as List<dynamic>?) ?? const [];
    } else {
      rawList = const [];
    }
    return rawList
        .map((e) => GeocodeResult.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  /// GET /api/cities?lat=&lng=
  Future<({List<EthiopianCity> cities, EthiopianCity? nearestCity})> getCities({
    double? lat,
    double? lng,
  }) async {
    final params = <String, String>{
      if (lat != null) 'lat': lat.toString(),
      if (lng != null) 'lng': lng.toString(),
    };
    final uri = Uri.parse('$baseUrl/api/cities')
        .replace(queryParameters: params.isEmpty ? null : params);
    final res = await _http.get(uri, headers: _headers()).timeout(timeout);
    final data = _decodeResponse(res);
    if (data is Map<String, dynamic>) {
      final rawCities = (data['cities'] as List<dynamic>?) ?? const [];
      final cities = rawCities
          .map((e) => EthiopianCity.fromJson(e as Map<String, dynamic>))
          .toList();
      final nearestRaw = data['nearestCity'] as Map<String, dynamic>?;
      final nearest = nearestRaw != null ? EthiopianCity.fromJson(nearestRaw) : null;
      return (cities: cities, nearestCity: nearest);
    }
    return (cities: ethiopianCities, nearestCity: null);
  }

  /// GET /api/chat?city=<slug>&limit=<limit>
  Future<ChatMessagesResponse> fetchChatMessages({
    required String citySlug,
    int limit = 40,
  }) async {
    final uri = Uri.parse('$baseUrl/api/chat').replace(
      queryParameters: {
        'city': citySlug.trim(),
        'limit': limit.toString(),
      },
    );
    final res = await _http
        .get(uri, headers: _headers(authenticated: true))
        .timeout(timeout);
    final data = _decodeResponse(res);
    if (data is List<dynamic>) {
      final messages = data
          .map((e) => ChatMessageModel.fromJson(e as Map<String, dynamic>))
          .toList();
      return ChatMessagesResponse(
        messages: messages,
        chatAccess: const ChatAccessInfo(
          unlocked: true,
          reason: 'trial',
          plan: UserPlan.free,
        ),
        count: messages.length,
        citySlug: citySlug.trim(),
      );
    }
    if (data is Map<String, dynamic>) {
      return ChatMessagesResponse.fromJson(data);
    }
    return ChatMessagesResponse(
      messages: const [],
      chatAccess: const ChatAccessInfo(
        unlocked: false,
        reason: 'unauthenticated',
        plan: UserPlan.free,
      ),
      count: 0,
      citySlug: citySlug.trim(),
    );
  }

  /// GET /api/chat?city=<slug>&limit=<limit>
  Future<List<ChatMessageModel>> getChatMessages({
    required String citySlug,
    int limit = 40,
  }) async {
    final resp = await fetchChatMessages(citySlug: citySlug, limit: limit);
    return resp.messages;
  }

  /// POST /api/chat
  Future<ChatMessageModel> postChatMessage({
    required String citySlug,
    required String message,
    String? pinId,
    String? sharedPinId,
    String? replyToId,
    String? imageDataUrl,
    List<String>? mentions,
    ChatSharedLocation? sharedLocation,
  }) async {
    final uri = Uri.parse('$baseUrl/api/chat');
    final res = await _http
        .post(
          uri,
          headers: _headers(authenticated: true),
          body: jsonEncode({
            'citySlug': citySlug.trim(),
            'message': message.trim(),
            if (pinId != null && pinId.isNotEmpty) 'pinId': pinId,
            if (sharedPinId != null && sharedPinId.isNotEmpty)
              'sharedPinId': sharedPinId,
            if (replyToId != null && replyToId.isNotEmpty)
              'replyToId': replyToId,
            if (imageDataUrl != null && imageDataUrl.isNotEmpty)
              'imageDataUrl': imageDataUrl,
            if (mentions != null && mentions.isNotEmpty) 'mentions': mentions,
            if (sharedLocation != null)
              'sharedLocation': sharedLocation.toJson(),
          }),
        )
        .timeout(timeout);
    final data = _decodeResponse(res) as Map<String, dynamic>;
    final msgJson = (data['message'] as Map<String, dynamic>?) ?? data;
    return ChatMessageModel.fromJson(msgJson);
  }

  /// POST /api/subscription/checkout
  Future<SubscriptionCheckoutResult> startProCheckout({
    String? phoneNumber,
  }) async {
    final cleanPhone = phoneNumber?.trim();
    final uri = Uri.parse('$baseUrl/api/subscription/checkout');
    final res = await _http
        .post(
          uri,
          headers: _headers(authenticated: true),
          body: jsonEncode({
            if (cleanPhone != null && cleanPhone.isNotEmpty)
              'phoneNumber': cleanPhone,
          }),
        )
        .timeout(timeout);
    final data = _decodeResponse(res) as Map<String, dynamic>;
    return SubscriptionCheckoutResult.fromJson(data);
  }

  /// POST /api/subscription/verify
  Future<SubscriptionVerifyResult> verifyProSubscription(String txRef) async {
    final uri = Uri.parse('$baseUrl/api/subscription/verify');
    final res = await _http
        .post(
          uri,
          headers: _headers(authenticated: true),
          body: jsonEncode({'txRef': txRef.trim()}),
        )
        .timeout(timeout);
    final data = _decodeResponse(res) as Map<String, dynamic>;
    final result = SubscriptionVerifyResult.fromJson(data);
    if (result.verified) {
      await cache.saveCachedUser(result.user);
    }
    return result;
  }

  /// GET /api/fares/estimate
  Future<FareEstimateModel> estimateFare({
    required String citySlug,
    required String fromPlace,
    required String toPlace,
    TransportType? transportType,
  }) async {
    final uri = Uri.parse('$baseUrl/api/fares/estimate').replace(
      queryParameters: {
        'city': citySlug.trim(),
        'from': fromPlace.trim(),
        'to': toPlace.trim(),
        if (transportType != null) 'type': transportType.apiValue,
      },
    );
    final res = await _http.get(uri, headers: _headers()).timeout(timeout);
    final data = _decodeResponse(res) as Map<String, dynamic>;
    final estJson = (data['estimate'] as Map<String, dynamic>?) ?? data;
    return FareEstimateModel.fromJson(estJson);
  }

  /// GET /api/commutes?username=
  Future<List<SavedCommuteModel>> fetchCommutes(String username) async {
    final clean = username.trim().replaceFirst('@', '');
    if (clean.isEmpty) return const [];
    final uri = Uri.parse('$baseUrl/api/commutes').replace(
      queryParameters: {'username': clean},
    );
    final res = await _http.get(uri, headers: _headers()).timeout(timeout);
    final data = _decodeResponse(res);
    final List<dynamic> rawList;
    if (data is List<dynamic>) {
      rawList = data;
    } else if (data is Map<String, dynamic>) {
      rawList = (data['commutes'] as List<dynamic>?) ?? const [];
    } else {
      rawList = const [];
    }
    return rawList
        .map((e) => SavedCommuteModel.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  /// POST /api/commutes
  Future<SavedCommuteModel> saveCommute({
    required String label,
    required String fromPlace,
    required String toPlace,
    String? city,
  }) async {
    final creds = cache.getAuthCredentials();
    final uri = Uri.parse('$baseUrl/api/commutes');
    final res = await _http
        .post(
          uri,
          headers: _headers(authenticated: true),
          body: jsonEncode({
            if (creds.username != null && creds.username!.isNotEmpty)
              'username': creds.username,
            if (creds.deviceToken != null && creds.deviceToken!.isNotEmpty)
              'deviceToken': creds.deviceToken,
            'label': label.trim(),
            'fromPlace': fromPlace.trim(),
            'toPlace': toPlace.trim(),
            if (city != null && city.trim().isNotEmpty) 'city': city.trim(),
          }),
        )
        .timeout(timeout);
    final data = _decodeResponse(res) as Map<String, dynamic>;
    final commuteJson = (data['commute'] as Map<String, dynamic>?) ?? data;
    return SavedCommuteModel.fromJson(commuteJson);
  }

  /// DELETE /api/commutes?id=...
  Future<bool> deleteCommute(String id) async {
    final creds = cache.getAuthCredentials();
    final uri = Uri.parse('$baseUrl/api/commutes').replace(
      queryParameters: {
        'id': id,
        if (creds.username != null && creds.username!.isNotEmpty)
          'username': creds.username!,
      },
    );
    final res = await _http
        .delete(uri, headers: _headers(authenticated: true))
        .timeout(timeout);
    final data = _decodeResponse(res);
    if (data is Map<String, dynamic>) {
      return (data['deleted'] as bool?) ?? true;
    }
    return true;
  }

  /// GET /api/app/latest
  Future<AppReleaseInfo> getLatestAppRelease() async {
    final uri = Uri.parse('$baseUrl/api/app/latest');
    final res = await _http.get(uri, headers: _headers()).timeout(timeout);
    final data = _decodeResponse(res) as Map<String, dynamic>;
    return AppReleaseInfo.fromJson(data);
  }

  /// Replays queued offline pins & reactions using their idempotent clientRequestId.
  Future<int> replayPendingQueue() async {
    final queue = cache.getPendingQueue();
    if (queue.isEmpty) return 0;

    int synced = 0;
    for (final action in queue) {
      try {
        if (action.actionType == 'create_pin') {
          await createPin({
            ...action.payload,
            'clientRequestId': action.clientRequestId,
          });
        } else if (action.actionType == 'react') {
          final pinId = action.payload['pinId'] as String? ?? '';
          final type = ReactionType.fromJson(action.payload['type'] as String?);
          final queueStatus =
              QueueStatus.fromJson(action.payload['queueStatus'] as String?);
          final fareVerdict =
              FareVerdict.fromJson(action.payload['fareVerdict'] as String?);
          if (pinId.isNotEmpty && type != null) {
            await reactToPin(
              pinId: pinId,
              type: type,
              clientRequestId: action.clientRequestId,
              queueStatus: queueStatus,
              fareVerdict: fareVerdict,
            );
          }
        }
        await cache.removeQueuedAction(action.clientRequestId);
        synced++;
      } on ApiException catch (e) {
        // Drop permanent client errors (e.g. duplicate/invalid/self-react) so queue doesn't jam.
        if (e.statusCode >= 400 && e.statusCode < 500 && e.statusCode != 429) {
          await cache.removeQueuedAction(action.clientRequestId);
        } else {
          break;
        }
      } on SocketException {
        break;
      } catch (_) {
        break;
      }
    }
    return synced;
  }
}
