import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../l10n/app_strings.dart';
import '../models/guzopin_models.dart';
import '../services/api_client.dart';
import '../theme/guzopin_theme.dart';
import '../widgets/pill_back_button.dart';
import '../widgets/profile_onboarding_dialog.dart';
import '../widgets/user_avatar.dart';

class NotificationsScreen extends StatefulWidget {
  final GuzoPinApiClient apiClient;
  final List<NotificationModel> initialNotifications;
  final void Function(String pinId)? onOpenPin;
  final AppLang lang;

  const NotificationsScreen({
    super.key,
    required this.apiClient,
    this.initialNotifications = const [],
    this.onOpenPin,
    this.lang = AppLang.en,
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

  Future<void> _markOneRead(NotificationModel n) async {
    if (n.read) return;
    setState(() {
      _items = _items
          .map((item) => item.id == n.id
              ? NotificationModel(
                  id: item.id,
                  recipientUsername: item.recipientUsername,
                  type: item.type,
                  title: item.title,
                  body: item.body,
                  pinId: item.pinId,
                  fromUsername: item.fromUsername,
                  note: item.note,
                  requestStatus: item.requestStatus,
                  read: true,
                  createdAt: item.createdAt,
                )
              : item)
          .toList();
    });
    try {
      await widget.apiClient.markNotificationsRead(ids: [n.id]);
    } catch (_) {}
  }

  void _openUserProfile(String username) {
    if (username.isEmpty) return;
    showDialog<void>(
      context: context,
      builder: (_) => ProfileOnboardingDialog(
        apiClient: widget.apiClient,
        inspectUsername: username,
        onAuthChanged: (_) {},
      ),
    );
  }

  (String, IconData, Color) _typeMeta(NotificationType type) {
    final isAm = widget.lang == AppLang.am;
    switch (type) {
      case NotificationType.followedUserPin:
        return (
          isAm ? 'የተጠቃሚ ዝማኔ' : 'Commuter spot',
          Icons.person_pin_circle_rounded,
          GuzoPinColors.minibusCobalt,
        );
      case NotificationType.followedRoutePin:
        return (
          isAm ? 'የመስመር ማንቂያ' : 'Route alert',
          Icons.directions_bus_rounded,
          GuzoPinColors.anbessaAmber,
        );
      case NotificationType.pinConfirmed:
        return (
          isAm ? 'ተረጋግጧል' : 'Confirmed',
          Icons.verified_rounded,
          GuzoPinColors.confirmPine,
        );
      case NotificationType.updateRequest:
        return (
          isAm ? 'የዝማኔ ጥያቄ' : 'Update request',
          Icons.edit_location_alt_rounded,
          GuzoPinColors.minibusCobalt,
        );
    }
  }

  @override
  Widget build(BuildContext context) {
    final fmt = DateFormat('MMM d, HH:mm');
    final theme = Theme.of(context);
    final isDark = theme.brightness == Brightness.dark;
    final colorScheme = theme.colorScheme;
    final cardBg = isDark ? GuzoPinColors.nightSurface : GuzoPinColors.pureWhite;
    final mutedColor =
        isDark ? GuzoPinColors.nightMuted : GuzoPinColors.mutedInk;

    return Scaffold(
      appBar: AppBar(
        automaticallyImplyLeading: false,
        leadingWidth: 68,
        leading: const Center(
          child: PillBackButton(),
        ),
        titleSpacing: 4,
        title: Text(
          widget.lang == AppLang.am ? 'ማሳወቂያዎች' : 'Notifications',
          style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 18),
        ),
        bottom: const PreferredSize(
          preferredSize: Size.fromHeight(1),
          child: Divider(),
        ),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 10),
            child: TextButton(
              onPressed: _loading ? null : _markAllRead,
              style: TextButton.styleFrom(
                shape: const StadiumBorder(),
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
              ),
              child: const Text(
                'Mark all read',
                style: TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5),
              ),
            ),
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
                      _error ??
                          (widget.lang == AppLang.am
                              ? 'ገና ምንም ማሳወቂያ የለም። መንገድ ወይም ተጠቃሚ ይከተሉ።'
                              : 'No transit alerts yet. Follow a route or commuter.'),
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
                  separatorBuilder: (_, __) => const SizedBox(height: 10),
                  itemBuilder: (context, index) {
                    final n = _items[index];
                    final (typeLabel, typeIcon, typeColor) = _typeMeta(n.type);
                    final avatarUser =
                        n.fromUsername.isEmpty ? 'Guzo' : n.fromUsername;

                    return Container(
                      decoration: BoxDecoration(
                        color: cardBg,
                        borderRadius: BorderRadius.circular(18),
                        border: Border.all(
                          color: n.read
                              ? theme.dividerColor
                              : colorScheme.primary.withOpacity(0.45),
                          width: n.read ? 1 : 1.3,
                        ),
                        boxShadow: isDark
                            ? null
                            : [
                                BoxShadow(
                                  color: n.read
                                      ? const Color(0x0A0B1D3A)
                                      : colorScheme.primary.withOpacity(0.10),
                                  blurRadius: n.read ? 8 : 16,
                                  offset: const Offset(0, 4),
                                ),
                              ],
                      ),
                      clipBehavior: Clip.antiAlias,
                      child: Material(
                        color: Colors.transparent,
                        child: InkWell(
                          onTap: () {
                            _markOneRead(n);
                            if (n.pinId.isNotEmpty && widget.onOpenPin != null) {
                              Navigator.of(context).pop();
                              widget.onOpenPin!(n.pinId);
                            } else {
                              _openUserProfile(n.fromUsername);
                            }
                          },
                          child: IntrinsicHeight(
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                if (!n.read)
                                  Container(
                                    width: 4,
                                    color: colorScheme.primary,
                                  ),
                                Expanded(
                                  child: Padding(
                                    padding: const EdgeInsets.all(14),
                                    child: Row(
                                      crossAxisAlignment: CrossAxisAlignment.start,
                                      children: [
                                        GestureDetector(
                                          onTap: () {
                                            _markOneRead(n);
                                            _openUserProfile(n.fromUsername);
                                          },
                                          child: UserAvatar(
                                            username: avatarUser,
                                            size: 42,
                                          ),
                                        ),
                                        const SizedBox(width: 12),
                                        Expanded(
                                          child: Column(
                                            crossAxisAlignment: CrossAxisAlignment.start,
                                            children: [
                                              Row(
                                                children: [
                                                  Container(
                                                    padding: const EdgeInsets.symmetric(
                                                      horizontal: 8,
                                                      vertical: 3,
                                                    ),
                                                    decoration: BoxDecoration(
                                                      color: typeColor.withOpacity(0.12),
                                                      borderRadius:
                                                          BorderRadius.circular(999),
                                                    ),
                                                    child: Row(
                                                      mainAxisSize: MainAxisSize.min,
                                                      children: [
                                                        Icon(
                                                          typeIcon,
                                                          size: 12,
                                                          color: typeColor,
                                                        ),
                                                        const SizedBox(width: 4),
                                                        Text(
                                                          typeLabel,
                                                          style: TextStyle(
                                                            fontSize: 10.5,
                                                            fontWeight: FontWeight.w700,
                                                            color: typeColor,
                                                          ),
                                                        ),
                                                      ],
                                                    ),
                                                  ),
                                                  const Spacer(),
                                                  if (!n.read) ...[
                                                    Container(
                                                      padding: const EdgeInsets.symmetric(
                                                        horizontal: 7,
                                                        vertical: 2,
                                                      ),
                                                      decoration: BoxDecoration(
                                                        color: colorScheme.primary
                                                            .withOpacity(0.12),
                                                        borderRadius:
                                                            BorderRadius.circular(999),
                                                      ),
                                                      child: Text(
                                                        widget.lang == AppLang.am ? 'አዲስ' : 'New',
                                                        style: TextStyle(
                                                          fontSize: 10,
                                                          fontWeight: FontWeight.w800,
                                                          color: colorScheme.primary,
                                                        ),
                                                      ),
                                                    ),
                                                    const SizedBox(width: 6),
                                                  ],
                                                  Text(
                                                    fmt.format(n.createdAt.toLocal()),
                                                    style: TextStyle(
                                                      fontSize: 11,
                                                      color: mutedColor,
                                                      fontFeatures:
                                                          GuzoPinTheme.tabularNums,
                                                    ),
                                                  ),
                                                ],
                                              ),
                                              const SizedBox(height: 8),
                                              Text(
                                                n.title,
                                                style: TextStyle(
                                                  fontWeight: FontWeight.w800,
                                                  fontSize: 14,
                                                  color: colorScheme.onSurface,
                                                ),
                                              ),
                                              const SizedBox(height: 4),
                                              Text(
                                                n.body,
                                                style: TextStyle(
                                                  fontSize: 13,
                                                  color: colorScheme.onSurface
                                                      .withOpacity(0.82),
                                                  height: 1.35,
                                                ),
                                              ),
                                              if (n.fromUsername.isNotEmpty) ...[
                                                const SizedBox(height: 10),
                                                InkWell(
                                                  onTap: () {
                                                    _markOneRead(n);
                                                    _openUserProfile(n.fromUsername);
                                                  },
                                                  borderRadius:
                                                      BorderRadius.circular(999),
                                                  child: Container(
                                                    padding: const EdgeInsets.symmetric(
                                                      horizontal: 10,
                                                      vertical: 5,
                                                    ),
                                                    decoration: BoxDecoration(
                                                      color: colorScheme.primary
                                                          .withOpacity(0.08),
                                                      borderRadius:
                                                          BorderRadius.circular(999),
                                                      border: Border.all(
                                                        color: colorScheme.primary
                                                            .withOpacity(0.22),
                                                      ),
                                                    ),
                                                    child: Text(
                                                      '@${n.fromUsername}',
                                                      style: TextStyle(
                                                        fontSize: 11.5,
                                                        fontWeight: FontWeight.w700,
                                                        color: colorScheme.primary,
                                                      ),
                                                    ),
                                                  ),
                                                ),
                                              ],
                                    if (n.type ==
                                        NotificationType.updateRequest) ...[
                                      const SizedBox(height: 10),
                                      if (n.requestStatus == 'pending')
                                        Row(
                                          children: [
                                            ElevatedButton.icon(
                                              onPressed: _loading
                                                  ? null
                                                  : () async {
                                                      try {
                                                        final updated =
                                                            await widget
                                                                .apiClient
                                                                .resolveUpdateRequest(
                                                          n.id,
                                                          'approve',
                                                        );
                                                        if (!mounted) return;
                                                        setState(() {
                                                          _items[index] =
                                                              updated;
                                                        });
                                                        ScaffoldMessenger.of(
                                                                context)
                                                            .showSnackBar(
                                                          const SnackBar(
                                                            content: Text(
                                                              'Update request approved (+3 trust)',
                                                            ),
                                                          ),
                                                        );
                                                      } catch (e) {
                                                        if (!mounted) return;
                                                        ScaffoldMessenger.of(
                                                                context)
                                                            .showSnackBar(
                                                          SnackBar(
                                                              content:
                                                                  Text('$e')),
                                                        );
                                                      }
                                                    },
                                              icon: const Icon(Icons.check,
                                                  size: 15),
                                              label: const Text('Approve'),
                                              style: ElevatedButton.styleFrom(
                                                backgroundColor:
                                                    GuzoPinColors.confirmPine,
                                                foregroundColor: Colors.white,
                                                padding:
                                                    const EdgeInsets.symmetric(
                                                  horizontal: 12,
                                                  vertical: 6,
                                                ),
                                                textStyle: const TextStyle(
                                                  fontSize: 12,
                                                  fontWeight: FontWeight.w700,
                                                ),
                                              ),
                                            ),
                                            const SizedBox(width: 8),
                                            OutlinedButton(
                                              onPressed: _loading
                                                  ? null
                                                  : () async {
                                                      try {
                                                        final updated =
                                                            await widget
                                                                .apiClient
                                                                .resolveUpdateRequest(
                                                          n.id,
                                                          'dismiss',
                                                        );
                                                        if (!mounted) return;
                                                        setState(() {
                                                          _items[index] =
                                                              updated;
                                                        });
                                                      } catch (e) {
                                                        if (!mounted) return;
                                                        ScaffoldMessenger.of(
                                                                context)
                                                            .showSnackBar(
                                                          SnackBar(
                                                              content:
                                                                  Text('$e')),
                                                        );
                                                      }
                                                    },
                                              style: OutlinedButton.styleFrom(
                                                padding:
                                                    const EdgeInsets.symmetric(
                                                  horizontal: 12,
                                                  vertical: 6,
                                                ),
                                                textStyle: const TextStyle(
                                                  fontSize: 12,
                                                  fontWeight: FontWeight.w600,
                                                ),
                                              ),
                                              child: const Text('Dismiss'),
                                            ),
                                          ],
                                        )
                                      else if (n.requestStatus != null)
                                        Container(
                                          padding: const EdgeInsets.symmetric(
                                            horizontal: 8,
                                            vertical: 3,
                                          ),
                                          decoration: BoxDecoration(
                                            color: n.requestStatus == 'approved'
                                                ? GuzoPinColors.confirmPine
                                                    .withOpacity(0.15)
                                                : mutedColor.withOpacity(0.15),
                                            borderRadius:
                                                BorderRadius.circular(6),
                                          ),
                                          child: Text(
                                            n.requestStatus == 'approved'
                                                ? 'Approved'
                                                : 'Dismissed',
                                            style: TextStyle(
                                              fontSize: 11,
                                              fontWeight: FontWeight.w700,
                                              color:
                                                  n.requestStatus == 'approved'
                                                      ? GuzoPinColors
                                                          .confirmPine
                                                      : mutedColor,
                                            ),
                                          ),
                                        ),
                                    ],
                                  ],
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          );
                  },
                ),
        ),
      ),
    );
  }
}
