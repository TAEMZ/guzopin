import 'dart:convert';
import 'dart:math';

import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../l10n/app_strings.dart';
import '../models/guzopin_models.dart';

class LocalCache {
  static const String defaultApiBaseUrl = 'https://homedroid.tail2eb6c3.ts.net:8443';

  static const String _keyApiBaseUrl = 'guzopin_api_base_url';
  static const String _keyUsername = 'guzopin_username';
  static const String _keyDeviceToken = 'guzopin_device_token';
  static const String _keyCity = 'guzopin_city';
  static const String _keyPinsSnapshot = 'guzopin_pins_snapshot';
  static const String _keyPendingQueue = 'guzopin_pending_queue';
  static const String _keyPreferredLang = 'guzopin_preferred_lang';
  static const String _keyThemeMode = 'guzopin_theme_mode';
  static const String _keyEthCalendarEnabled = 'guzopin_eth_calendar_enabled';
  static const String _keyPinHereDismissed = 'guzopin_pin_here_dismissed';
  static const String _keySelectedCitySlug = 'guzopin_selected_city_slug';
  static const String _keyCityPackPrefix = 'guzopin_city_pack_';
  static const String _keyOnboardingSeen = 'guzopin_onboarding_seen';
  static const String _keyTourSeen = 'guzopin_tour_seen';
  static const String _keyCachedUser = 'guzopin_cached_user';

  final SharedPreferences _prefs;

  LocalCache(this._prefs);

  static Future<LocalCache> create() async {
    final prefs = await SharedPreferences.getInstance();
    return LocalCache(prefs);
  }

  /// Generates a RFC-4122 v4 UUID for idempotent clientRequestId.
  static String generateUuidV4() {
    final rng = Random.secure();
    final bytes = List<int>.generate(16, (_) => rng.nextInt(256));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    String hex(int b) => b.toRadixString(16).padLeft(2, '0');
    return '${hex(bytes[0])}${hex(bytes[1])}${hex(bytes[2])}${hex(bytes[3])}-'
        '${hex(bytes[4])}${hex(bytes[5])}-'
        '${hex(bytes[6])}${hex(bytes[7])}-'
        '${hex(bytes[8])}${hex(bytes[9])}-'
        '${hex(bytes[10])}${hex(bytes[11])}${hex(bytes[12])}${hex(bytes[13])}${hex(bytes[14])}${hex(bytes[15])}';
  }

  String getApiBaseUrl() {
    final stored = _prefs.getString(_keyApiBaseUrl)?.trim();
    if (stored == null || stored.isEmpty) return defaultApiBaseUrl;
    return stored.endsWith('/') ? stored.substring(0, stored.length - 1) : stored;
  }

  Future<void> setApiBaseUrl(String url) async {
    final normalized = url.trim();
    if (normalized.isEmpty) {
      await _prefs.setString(_keyApiBaseUrl, defaultApiBaseUrl);
      return;
    }
    final clean = normalized.endsWith('/')
        ? normalized.substring(0, normalized.length - 1)
        : normalized;
    await _prefs.setString(_keyApiBaseUrl, clean);
  }

  ({String? username, String? deviceToken, String city}) getAuthCredentials() {
    return (
      username: _prefs.getString(_keyUsername),
      deviceToken: _prefs.getString(_keyDeviceToken),
      city: _prefs.getString(_keyCity) ?? 'Addis Ababa',
    );
  }

  Future<void> saveAuthCredentials({
    required String username,
    required String deviceToken,
    required String city,
  }) async {
    await _prefs.setString(_keyUsername, username);
    await _prefs.setString(_keyDeviceToken, deviceToken);
    await _prefs.setString(_keyCity, city);
  }

  Future<void> clearAuth() async {
    await _prefs.remove(_keyUsername);
    await _prefs.remove(_keyDeviceToken);
    await _prefs.remove(_keyCachedUser);
  }

  Future<void> saveCachedUser(PublicUser user) async {
    await _prefs.setString(_keyCachedUser, jsonEncode(user.toJson()));
  }

  PublicUser? getCachedUser() {
    final raw = _prefs.getString(_keyCachedUser);
    if (raw == null || raw.isEmpty) return null;
    try {
      final decoded = jsonDecode(raw) as Map<String, dynamic>;
      return PublicUser.fromJson(decoded);
    } catch (_) {
      return null;
    }
  }

  AppLang getPreferredLang() {
    return AppLang.fromCode(_prefs.getString(_keyPreferredLang));
  }

  Future<void> setPreferredLang(AppLang lang) async {
    await _prefs.setString(_keyPreferredLang, lang.code);
  }

  ThemeMode getThemeMode() {
    final raw = _prefs.getString(_keyThemeMode);
    return raw == 'dark' ? ThemeMode.dark : ThemeMode.light;
  }

  Future<void> setThemeMode(ThemeMode mode) async {
    await _prefs.setString(
      _keyThemeMode,
      mode == ThemeMode.dark ? 'dark' : 'light',
    );
  }

  bool getEthCalendarEnabled() {
    return _prefs.getBool(_keyEthCalendarEnabled) ?? true;
  }

  Future<void> setEthCalendarEnabled(bool enabled) async {
    await _prefs.setBool(_keyEthCalendarEnabled, enabled);
  }

  bool getPinHerePromptDismissed() {
    return _prefs.getBool(_keyPinHereDismissed) ?? false;
  }

  Future<void> setPinHerePromptDismissed(bool dismissed) async {
    await _prefs.setBool(_keyPinHereDismissed, dismissed);
  }

  bool isOnboardingSeen() {
    return _prefs.getBool(_keyOnboardingSeen) ?? false;
  }

  Future<void> setOnboardingSeen(bool seen) async {
    await _prefs.setBool(_keyOnboardingSeen, seen);
  }

  String getSelectedCitySlug() {
    final slug = _prefs.getString(_keySelectedCitySlug)?.trim();
    return (slug == null || slug.isEmpty) ? 'addis-ababa' : slug;
  }

  Future<void> setSelectedCitySlug(String slug) async {
    await _prefs.setString(_keySelectedCitySlug, slug.trim());
  }

  /// Persists an offline corridor pack for [citySlug].
  Future<void> saveCityPack(
    String citySlug,
    List<PinModel> pins, {
    DateTime? now,
  }) async {
    final timestamp = (now ?? DateTime.now()).toUtc();
    final activePins = pins.where((p) => !p.isExpiredAt(timestamp)).toList();
    final payload = {
      'citySlug': citySlug,
      'cachedAt': timestamp.toIso8601String(),
      'pins': activePins.map((p) => p.toJson()).toList(),
    };
    await _prefs.setString('$_keyCityPackPrefix$citySlug', jsonEncode(payload));
  }

  /// Reads a per-city offline pack and purges expired `live_alert` pins.
  Future<({List<PinModel> pins, DateTime? cachedAt})> readCityPack(
    String citySlug, {
    DateTime? now,
  }) async {
    final key = '$_keyCityPackPrefix$citySlug';
    final raw = _prefs.getString(key);
    if (raw == null || raw.isEmpty) {
      return (pins: <PinModel>[], cachedAt: null);
    }
    try {
      final decoded = jsonDecode(raw) as Map<String, dynamic>;
      final cachedAt = DateTime.tryParse(decoded['cachedAt'] as String? ?? '');
      final rawList = (decoded['pins'] as List<dynamic>?) ?? const [];
      final checkTime = now ?? DateTime.now().toUtc();
      final parsed = rawList
          .map((e) => PinModel.fromJson(e as Map<String, dynamic>))
          .toList();
      final active = parsed.where((pin) => !pin.isExpiredAt(checkTime)).toList();
      if (active.length != parsed.length) {
        final updatedPayload = {
          'citySlug': citySlug,
          'cachedAt': (cachedAt ?? checkTime).toUtc().toIso8601String(),
          'pins': active.map((p) => p.toJson()).toList(),
        };
        await _prefs.setString(key, jsonEncode(updatedPayload));
      }
      return (pins: active, cachedAt: cachedAt);
    } catch (_) {
      return (pins: <PinModel>[], cachedAt: null);
    }
  }

  /// Persists the latest nearby pins snapshot along with [cachedAt].
  Future<void> savePinsSnapshot(List<PinModel> pins, {DateTime? now}) async {
    final timestamp = (now ?? DateTime.now()).toUtc();
    final activePins = pins.where((p) => !p.isExpiredAt(timestamp)).toList();
    final payload = {
      'cachedAt': timestamp.toIso8601String(),
      'pins': activePins.map((p) => p.toJson()).toList(),
    };
    await _prefs.setString(_keyPinsSnapshot, jsonEncode(payload));
  }

  /// Reads cached pins and purges any expired `live_alert` pins (`now.isAfter(expireAt)`).
  Future<({List<PinModel> pins, DateTime? cachedAt})> readPinsSnapshot({
    DateTime? now,
  }) async {
    final raw = _prefs.getString(_keyPinsSnapshot);
    if (raw == null || raw.isEmpty) {
      return (pins: <PinModel>[], cachedAt: null);
    }

    try {
      final decoded = jsonDecode(raw) as Map<String, dynamic>;
      final cachedAt = DateTime.tryParse(decoded['cachedAt'] as String? ?? '');
      final rawList = (decoded['pins'] as List<dynamic>?) ?? const [];
      final checkTime = now ?? DateTime.now().toUtc();

      final parsed = rawList
          .map((e) => PinModel.fromJson(e as Map<String, dynamic>))
          .toList();
      final active = parsed.where((pin) => !pin.isExpiredAt(checkTime)).toList();

      if (active.length != parsed.length) {
        final updatedPayload = {
          'cachedAt': (cachedAt ?? checkTime).toUtc().toIso8601String(),
          'pins': active.map((p) => p.toJson()).toList(),
        };
        await _prefs.setString(_keyPinsSnapshot, jsonEncode(updatedPayload));
      }

      return (pins: active, cachedAt: cachedAt);
    } catch (_) {
      return (pins: <PinModel>[], cachedAt: null);
    }
  }

  /// Enqueues an offline action, deduplicating by [QueuedAction.clientRequestId].
  Future<bool> enqueueAction(QueuedAction action) async {
    final queue = getPendingQueue();
    final exists = queue.any((q) => q.clientRequestId == action.clientRequestId);
    if (exists) return false;

    queue.add(action);
    await _saveQueue(queue);
    return true;
  }

  List<QueuedAction> getPendingQueue() {
    final raw = _prefs.getString(_keyPendingQueue);
    if (raw == null || raw.isEmpty) return [];
    try {
      final list = jsonDecode(raw) as List<dynamic>;
      return list
          .map((e) => QueuedAction.fromJson(e as Map<String, dynamic>))
          .toList();
    } catch (_) {
      return [];
    }
  }

  Future<void> removeQueuedAction(String clientRequestId) async {
    final queue = getPendingQueue()
      ..removeWhere((item) => item.clientRequestId == clientRequestId);
    await _saveQueue(queue);
  }

  Future<void> clearPendingQueue() async {
    await _prefs.remove(_keyPendingQueue);
  }

  bool isTourSeen() => _prefs.getBool(_keyTourSeen) ?? false;

  Future<void> setTourSeen(bool seen) async {
    await _prefs.setBool(_keyTourSeen, seen);
  }

  Future<void> _saveQueue(List<QueuedAction> queue) async {
    await _prefs.setString(
      _keyPendingQueue,
      jsonEncode(queue.map((e) => e.toJson()).toList()),
    );
  }
}
