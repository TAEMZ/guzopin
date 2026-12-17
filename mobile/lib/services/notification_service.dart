import 'dart:async';
import 'dart:typed_data';
import 'dart:ui' show Color;

import 'package:flutter_local_notifications/flutter_local_notifications.dart';

import '../models/guzopin_models.dart';
import 'api_client.dart';

class NotificationPollingService {
  final GuzoPinApiClient apiClient;
  final FlutterLocalNotificationsPlugin _plugin;
  final Set<String> _seenIds = <String>{};
  Timer? _timer;
  bool _initialized = false;

  void Function(List<NotificationModel> notifications)? onNotificationsUpdated;
  void Function(NotificationModel item)? onNewNotificationArrived;

  NotificationPollingService({
    required this.apiClient,
    FlutterLocalNotificationsPlugin? plugin,
  }) : _plugin = plugin ?? FlutterLocalNotificationsPlugin();

  Future<void> init() async {
    if (_initialized) return;
    try {
      const androidSettings = AndroidInitializationSettings('@mipmap/ic_launcher');
      const initSettings = InitializationSettings(android: androidSettings);
      await _plugin.initialize(initSettings);
      final androidPlugin = _plugin.resolvePlatformSpecificImplementation<
          AndroidFlutterLocalNotificationsPlugin>();
      await androidPlugin?.requestNotificationsPermission();
      await androidPlugin?.createNotificationChannel(
        const AndroidNotificationChannel(
          'guzopin_alerts',
          'GuzoPin Transit Alerts',
          description: 'Followed commuter and route notifications',
          importance: Importance.max,
          playSound: true,
          enableVibration: true,
        ),
      );
      _initialized = true;
    } catch (_) {
      // Safe no-op in headless test environments without Android platform channels.
    }
  }

  void startPolling({Duration interval = const Duration(seconds: 20)}) {
    _timer?.cancel();
    _timer = Timer.periodic(interval, (_) => pollNow());
  }

  void stopPolling() {
    _timer?.cancel();
    _timer = null;
  }

  Future<List<NotificationModel>> pollNow({bool showLocalAlerts = true}) async {
    final creds = apiClient.cache.getAuthCredentials();
    if (creds.deviceToken == null || creds.deviceToken!.isEmpty) {
      return const [];
    }

    try {
      final items = await apiClient.getNotifications();
      onNotificationsUpdated?.call(items);

      if (showLocalAlerts) {
        for (final item in items) {
          if (!item.read && !_seenIds.contains(item.id)) {
            _seenIds.add(item.id);
            onNewNotificationArrived?.call(item);
            if (_initialized) {
              await _showLocalNotification(item);
            }
          }
        }
      } else {
        for (final item in items) {
          _seenIds.add(item.id);
        }
      }
      return items;
    } catch (_) {
      return const [];
    }
  }

  Future<void> _showLocalNotification(NotificationModel item) async {
    try {
      final androidDetails = AndroidNotificationDetails(
        'guzopin_alerts',
        'GuzoPin Transit Alerts',
        channelDescription: 'Followed commuter and route notifications',
        importance: Importance.max,
        priority: Priority.max,
        playSound: true,
        enableVibration: true,
        vibrationPattern: Int64List.fromList([0, 120, 80, 160]),
        color: const Color(0xFF1B4965),
        styleInformation: BigTextStyleInformation(
          item.body,
          contentTitle: item.title,
          summaryText: item.fromUsername.isNotEmpty
              ? 'From @${item.fromUsername}'
              : 'GuzoPin Transit',
        ),
        category: AndroidNotificationCategory.message,
      );
      final details = NotificationDetails(android: androidDetails);
      await _plugin.show(
        item.id.hashCode & 0x7fffffff,
        item.title,
        item.body,
        details,
      );
    } catch (_) {
      // Ignore platform channel errors in non-Android test contexts.
    }
  }

  void dispose() {
    stopPolling();
  }
}
