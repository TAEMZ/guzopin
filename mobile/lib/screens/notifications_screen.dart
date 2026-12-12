import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../models/guzopin_models.dart';
import '../services/api_client.dart';
import '../theme/guzopin_theme.dart';

class NotificationsScreen extends StatefulWidget {
  final GuzoPinApiClient apiClient;
  final List<NotificationModel> initialNotifications;

  const NotificationsScreen({
    super.key,
    required this.apiClient,
    this.initialNotifications = const [],
  });

  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> {
  late List<NotificationModel> _items;
  bool _loading = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _items = List<NotificationModel>.from(widget.initialNotifications);
    _fetch();
  }

  Future<void> _fetch() async {
    final creds = widget.apiClient.cache.getAuthCredentials();
    if (creds.deviceToken == null || creds.deviceToken!.isEmpty) {
      setState(() {
        _error = 'Claim a @username first to receive route & commuter alerts.';
      });
      return;
    }

    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final list = await widget.apiClient.getNotifications();
      if (mounted) {
        setState(() => _items = list);
      }
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } catch (_) {
      if (mounted) {
        setState(() => _error = 'Offline — showing last loaded notifications.');
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _markAllRead() async {
    final creds = widget.apiClient.cache.getAuthCredentials();
    if (creds.deviceToken == null || creds.deviceToken!.isEmpty) {
      setState(() {
        _error = 'Claim a @username first to receive route & commuter alerts.';
      });
      return;
    }

    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      await widget.apiClient.markNotificationsRead();
      final list = await widget.apiClient.getNotifications();
      if (mounted) {
        setState(() => _items = list);
      }
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } catch (_) {
      if (mounted) {
        setState(() => _error = 'Could not mark notifications read offline.');
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final fmt = DateFormat('MMM d, HH:mm');
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;
    final mutedColor = theme.brightness == Brightness.dark
        ? GuzoPinColors.nightMuted
        : GuzoPinColors.mutedInk;

    return Scaffold(
      appBar: AppBar(
        title: const Text(
          'Notifications',
          style: TextStyle(fontWeight: FontWeight.w700),
        ),
        bottom: const PreferredSize(
          preferredSize: Size.fromHeight(1),
          child: Divider(),
        ),
        actions: [
          TextButton(
            onPressed: _loading ? null : _markAllRead,
            child: const Text('Mark all read'),
          ),
        ],
      ),
      body: SafeArea(
        top: false,
        bottom: true,
        child: RefreshIndicator(
          onRefresh: _fetch,
        child: _items.isEmpty
            ? ListView(
                padding: const EdgeInsets.all(24),
                children: [
                  const SizedBox(height: 60),
                  Icon(
                    Icons.notifications_none_outlined,
                    size: 44,
                    color: mutedColor,
                  ),
                  const SizedBox(height: 12),
                  Text(
                    _error ?? 'No transit alerts yet. Follow a route or commuter.',
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      fontSize: 14,
                      color: mutedColor,
                    ),
                  ),
                ],
              )
            : ListView.separated(
                padding: const EdgeInsets.all(14),
                itemCount: _items.length,
                separatorBuilder: (_, __) => const SizedBox(height: 8),
                itemBuilder: (context, index) {
                  final n = _items[index];
                  return Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: n.read
                          ? colorScheme.surface
                          : colorScheme.primary.withOpacity(0.06),
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(
                        color: n.read
                            ? theme.dividerColor
                            : colorScheme.primary.withOpacity(0.4),
                      ),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Expanded(
                              child: Text(
                                n.title,
                                style: TextStyle(
                                  fontWeight: FontWeight.w700,
                                  fontSize: 14,
                                  color: colorScheme.onSurface,
                                ),
                              ),
                            ),
                            Text(
                              fmt.format(n.createdAt.toLocal()),
                              style: TextStyle(
                                fontSize: 11,
                                color: mutedColor,
                                fontFeatures: GuzoPinTheme.tabularNums,
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 4),
                        Text(
                          n.body,
                          style: TextStyle(
                            fontSize: 13,
                            color: colorScheme.onSurface,
                          ),
                        ),
                        const SizedBox(height: 6),
                        Text(
                          'from @${n.fromUsername}',
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: colorScheme.primary,
                          ),
                        ),
                      ],
                    ),
                  );
                },
              ),
        ),
      ),
    );
  }
}
