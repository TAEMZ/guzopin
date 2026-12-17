import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:share_plus/share_plus.dart';

import '../l10n/app_strings.dart';
import '../models/guzopin_models.dart';
import '../services/api_client.dart';
import '../storage/local_cache.dart';
import '../theme/guzopin_theme.dart';
import '../utils/ethiopian_calendar.dart';
import 'route_connector.dart';

class PinDetailSheet extends StatefulWidget {
  final PinModel pin;
  final ValueChanged<ReactionType> onReact;
  final Future<void> Function(
    ReactionType type, {
    QueueStatus? queueStatus,
    FareVerdict? fareVerdict,
  })? onReactWithOptions;
  final ValueChanged<String>? onInspectUser;
  final VoidCallback? onFollowUser;
  final VoidCallback? onFollowRoute;
  final VoidCallback? onShareInChat;
  final ValueChanged<PinModel>? onPinUpdated;
  final ValueChanged<String>? onPinDeleted;
  final bool isFollowingUser;
  final bool isFollowingRoute;
  final AppLang lang;
  final bool ethCalendarEnabled;
  final GuzoPinApiClient? apiClient;

  const PinDetailSheet({
    super.key,
    required this.pin,
    required this.onReact,
    this.onReactWithOptions,
    this.onInspectUser,
    this.onFollowUser,
    this.onFollowRoute,
    this.onShareInChat,
    this.onPinUpdated,
    this.onPinDeleted,
    this.isFollowingUser = false,
    this.isFollowingRoute = false,
    this.lang = AppLang.en,
    this.ethCalendarEnabled = true,
    this.apiClient,
  });

  @override
  State<PinDetailSheet> createState() => _PinDetailSheetState();
}

class _PinDetailSheetState extends State<PinDetailSheet> {
  FareEstimateModel? _fareEstimate;
  bool _loadingFare = false;
  bool _editingPin = false;
  bool _busyAction = false;
  bool _showRequestForm = false;
  late TextEditingController _editFromCtrl;
  late TextEditingController _editToCtrl;
  late TextEditingController _editLandmarkCtrl;
  late TextEditingController _editFareMinCtrl;
  late TextEditingController _editFareMaxCtrl;
  late TextEditingController _editLastTaxiCtrl;
  late bool _editWellLit;
  final TextEditingController _requestNoteCtrl = TextEditingController();

  @override
  void initState() {
    super.initState();
    _editFromCtrl = TextEditingController(text: widget.pin.fromPlace);
    _editToCtrl = TextEditingController(text: widget.pin.toPlace);
    _editLandmarkCtrl = TextEditingController(text: widget.pin.landmark);
    _editFareMinCtrl = TextEditingController(
      text: widget.pin.fareMinEtb?.toString() ?? '',
    );
    _editFareMaxCtrl = TextEditingController(
      text: widget.pin.fareMaxEtb?.toString() ?? '',
    );
    _editLastTaxiCtrl = TextEditingController(
      text: widget.pin.lastTaxiTime ?? '',
    );
    _editWellLit = widget.pin.wellLitNight;
  }

  @override
  void dispose() {
    _editFromCtrl.dispose();
    _editToCtrl.dispose();
    _editLandmarkCtrl.dispose();
    _editFareMinCtrl.dispose();
    _editFareMaxCtrl.dispose();
    _editLastTaxiCtrl.dispose();
    _requestNoteCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadFareEstimate() async {
    if (widget.apiClient == null || _loadingFare) return;
    setState(() => _loadingFare = true);
    try {
      final est = await widget.apiClient!.estimateFare(
        citySlug: widget.pin.citySlug ?? 'addis-ababa',
        fromPlace: widget.pin.fromPlace,
        toPlace: widget.pin.toPlace,
        transportType: widget.pin.transportType,
      );
      if (mounted) setState(() => _fareEstimate = est);
    } catch (_) {
      // Ignore if offline
    } finally {
      if (mounted) setState(() => _loadingFare = false);
    }
  }

  void _triggerReact(
    ReactionType type, {
    QueueStatus? queueStatus,
    FareVerdict? fareVerdict,
  }) {
    HapticFeedback.selectionClick();
    if (widget.onReactWithOptions != null) {
      widget.onReactWithOptions!(
        type,
        queueStatus: queueStatus,
        fareVerdict: fareVerdict,
      );
    } else {
      widget.onReact(type);
    }
  }

  Future<void> _copyPinLink() async {
    final strings = AppStrings.of(widget.lang);
    final baseUrl =
        widget.apiClient?.baseUrl ?? LocalCache.defaultApiBaseUrl;
    final link = '$baseUrl/?pin=${Uri.encodeComponent(widget.pin.id)}';
    await Clipboard.setData(ClipboardData(text: link));
    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(strings.linkCopied)),
      );
    }
  }

  Future<void> _shareSnippet() async {
    final strings = AppStrings.of(widget.lang);
    final pin = widget.pin;
    final timestamp = EthiopianDateTime.formatTimestamp(
      pin.lastConfirmedAt,
      lang: widget.lang,
      useEthiopianCalendar: widget.ethCalendarEnabled,
    );
    final baseUrl =
        widget.apiClient?.baseUrl ?? LocalCache.defaultApiBaseUrl;
    final snippet = StringBuffer()
      ..writeln('GuzoPin · ${strings.transportLabel(pin.transportType)}')
      ..writeln('${pin.fromPlace} -> ${pin.toPlace} (${pin.fareLabel})');
    if (pin.landmark.isNotEmpty) {
      snippet.writeln(pin.landmark);
    }
    snippet
      ..writeln(timestamp)
      ..write('$baseUrl/?pin=${Uri.encodeComponent(pin.id)}');

    try {
      await Share.share(
        snippet.toString(),
        subject: '${pin.fromPlace} to ${pin.toPlace}',
      );
    } catch (_) {
      await Clipboard.setData(ClipboardData(text: snippet.toString()));
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(strings.copiedShareCard)),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final pin = widget.pin;
    final strings = AppStrings.of(widget.lang);
    final alert = pin.alertType;
    final distanceLabel = pin.distanceMeters != null
        ? (pin.distanceMeters! >= 1000
            ? '${(pin.distanceMeters! / 1000).toStringAsFixed(1)} km'
            : '${pin.distanceMeters!.round()} m')
        : null;
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final sheetBg = isDark ? GuzoPinColors.nightAsphalt : GuzoPinColors.sunlitChalk;
    final cardBg = isDark ? GuzoPinColors.nightSurface : GuzoPinColors.pureWhite;
    final borderColor = isDark ? GuzoPinColors.nightBorder : GuzoPinColors.borderSlate;
    final textColor = isDark ? GuzoPinColors.nightText : GuzoPinColors.asphaltInk;
    final mutedColor = isDark ? GuzoPinColors.nightMuted : GuzoPinColors.mutedInk;

    final confirmedLabel = EthiopianDateTime.formatTimestamp(
      pin.lastConfirmedAt,
      lang: widget.lang,
      useEthiopianCalendar: widget.ethCalendarEnabled,
    );

    final bottomSafe = MediaQuery.of(context).padding.bottom;

    return SafeArea(
      top: true,
      bottom: false,
      child: Container(
        decoration: BoxDecoration(
          color: sheetBg,
          borderRadius: const BorderRadius.vertical(top: Radius.circular(18)),
          border: Border.all(color: borderColor, width: 1),
        ),
        padding: EdgeInsets.fromLTRB(18, 12, 18, 24 + bottomSafe),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Center(
              child: Container(
                width: 44,
                height: 5,
                decoration: BoxDecoration(
                  color: mutedColor.withOpacity(0.45),
                  borderRadius: BorderRadius.circular(999),
                ),
              ),
            ),
            const SizedBox(height: 14),
            Row(
              children: [
                _Badge(
                  label: strings.transportLabel(pin.transportType),
                  color: pin.transportType.adaptiveBadgeColor(
                    Theme.of(context).brightness,
                  ),
                ),
                const SizedBox(width: 8),
                if (alert != null)
                  _Badge(
                    label: strings.alertLabel(alert),
                    color: alert.color,
                  ),
                const Spacer(),
                if (distanceLabel != null)
                  Text(
                    distanceLabel,
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                      color: mutedColor,
                      fontFeatures: GuzoPinTheme.tabularNums,
                    ),
                  ),
                const SizedBox(width: 6),
                IconButton(
                  tooltip: strings.shareSpot,
                  onPressed: _shareSnippet,
                  visualDensity: VisualDensity.compact,
                  icon: Icon(
                    Icons.share_outlined,
                    size: 18,
                    color: textColor,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: cardBg,
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: borderColor),
              ),
              child: RouteConnector(
                fromPlace: pin.fromPlace,
                toPlace: pin.toPlace,
                fareLabel: pin.fareLabel,
                modeColor: alert?.color ??
                    pin.transportType.adaptiveBadgeColor(
                      Theme.of(context).brightness,
                    ),
                modeIcon: transportModeIcon(pin.transportType),
                large: true,
              ),
            ),
            const SizedBox(height: 10),
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: cardBg,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: borderColor),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (_fareEstimate != null) ...[
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Expanded(
                          child: Text(
                            '${strings.estimatedFare} (${_fareEstimate!.sampleCount}): ${_fareEstimate!.rangeLabel}',
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w600,
                              color: mutedColor,
                              fontFeatures: GuzoPinTheme.tabularNums,
                            ),
                          ),
                        ),
                        if (_fareEstimate!.surgeDetected)
                          Text(
                            strings.fareSurgeDetected,
                            style: const TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w700,
                              color: GuzoPinColors.signalCrimson,
                            ),
                          ),
                      ],
                    ),
                    if (_fareEstimate!.medianRangeLabel != null) ...[
                      const SizedBox(height: 3),
                      Text(
                        '${strings.medianFareLabel}: ${_fareEstimate!.medianRangeLabel}',
                        style: const TextStyle(
                          fontSize: 11.5,
                          fontWeight: FontWeight.w700,
                          color: Color(0xFF2563EB),
                          fontFeatures: GuzoPinTheme.tabularNums,
                        ),
                      ),
                    ],
                    const SizedBox(height: 8),
                  ] else if (widget.apiClient != null) ...[
                    Align(
                      alignment: Alignment.centerRight,
                      child: InkWell(
                        onTap: _loadingFare ? null : _loadFareEstimate,
                        child: Text(
                          _loadingFare ? '...' : strings.checkCorridorFare,
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: GuzoPinColors.minibusCobalt,
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(height: 8),
                  ],
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Icon(
                        Icons.place_outlined,
                        size: 16,
                        color: mutedColor,
                      ),
                      const SizedBox(width: 6),
                      Expanded(
                        child: Text(
                          pin.landmark.isEmpty
                              ? 'No landmark note provided'
                              : pin.landmark,
                          style: TextStyle(
                            fontSize: 14,
                            color: textColor,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      Icon(
                        Icons.schedule_outlined,
                        size: 15,
                        color: mutedColor,
                      ),
                      const SizedBox(width: 6),
                      Expanded(
                        child: Text(
                          confirmedLabel,
                          style: TextStyle(
                            fontSize: 12,
                            color: mutedColor,
                            fontFeatures: GuzoPinTheme.tabularNums,
                          ),
                        ),
                      ),
                    ],
                  ),
                  if (pin.wellLitNight) ...[
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        const Icon(
                          Icons.wb_incandescent_outlined,
                          size: 15,
                          color: GuzoPinColors.confirmPine,
                        ),
                        const SizedBox(width: 6),
                        Text(
                          strings.wellLitAtNight,
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: GuzoPinColors.confirmPine,
                          ),
                        ),
                      ],
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(height: 10),
            // Live Queue & Wait-Time Meter + Real Fare Check
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: cardBg,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: borderColor),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Text(
                        strings.queueMeterTitle,
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                          color: mutedColor,
                        ),
                      ),
                      const SizedBox(width: 8),
                      if (pin.queueStatus != null) ...[
                        Text(
                          '|  ${strings.queueStatusLabel(pin.queueStatus!)}',
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w800,
                            color: pin.queueStatus!.color,
                          ),
                        ),
                      ],
                    ],
                  ),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: QueueStatus.values.map((status) {
                      final active = pin.queueStatus == status;
                      return OutlinedButton(
                        onPressed: () => _triggerReact(
                          ReactionType.stillHere,
                          queueStatus: status,
                        ),
                        style: OutlinedButton.styleFrom(
                          backgroundColor: active
                              ? status.color.withOpacity(0.14)
                              : Colors.transparent,
                          foregroundColor: active ? status.color : textColor,
                          side: BorderSide(
                            color: active ? status.color : borderColor,
                          ),
                          padding: const EdgeInsets.symmetric(
                            horizontal: 10,
                            vertical: 6,
                          ),
                          minimumSize: Size.zero,
                          tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(8),
                          ),
                        ),
                        child: Text(
                          strings.queueStatusLabel(status),
                          style: const TextStyle(
                            fontSize: 11.5,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      );
                    }).toList(),
                  ),
                  const SizedBox(height: 10),
                  Divider(color: borderColor, height: 1),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Text(
                        strings.realFareCheck,
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                          color: mutedColor,
                        ),
                      ),
                      const Spacer(),
                      Text(
                        '${strings.fareVerdictLabel(FareVerdict.fair)} ${pin.fairCount}  |  ${strings.fareVerdictLabel(FareVerdict.overpriced)} ${pin.overpricedCount}',
                        style: TextStyle(
                          fontSize: 11.5,
                          fontWeight: FontWeight.w700,
                          color: mutedColor,
                          fontFeatures: GuzoPinTheme.tabularNums,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      Expanded(
                        child: OutlinedButton.icon(
                          onPressed: () => _triggerReact(
                            ReactionType.stillHere,
                            fareVerdict: FareVerdict.fair,
                          ),
                          icon: const Icon(Icons.check_outlined, size: 15),
                          label: Text(
                            '${strings.fareVerdictLabel(FareVerdict.fair)} (${pin.fairCount})',
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                          style: OutlinedButton.styleFrom(
                            foregroundColor: GuzoPinColors.confirmPine,
                            side: BorderSide(color: borderColor),
                            padding: const EdgeInsets.symmetric(vertical: 8),
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: OutlinedButton.icon(
                          onPressed: () => _triggerReact(
                            ReactionType.stillHere,
                            fareVerdict: FareVerdict.overpriced,
                          ),
                          icon: const Icon(Icons.trending_up_outlined, size: 15),
                          label: Text(
                            '${strings.fareVerdictLabel(FareVerdict.overpriced)} (${pin.overpricedCount})',
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                          style: OutlinedButton.styleFrom(
                            foregroundColor: GuzoPinColors.anbessaAmber,
                            side: BorderSide(color: borderColor),
                            padding: const EdgeInsets.symmetric(vertical: 8),
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(height: 12),
            InkWell(
              onTap: widget.onInspectUser == null
                  ? null
                  : () {
                      Navigator.of(context).pop();
                      widget.onInspectUser!(pin.authorUsername);
                    },
              borderRadius: BorderRadius.circular(8),
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 4),
                child: Row(
                  children: [
                    const Icon(
                      Icons.verified_user_outlined,
                      size: 16,
                      color: GuzoPinColors.minibusCobalt,
                    ),
                    const SizedBox(width: 6),
                    Expanded(
                      child: Text(
                        '@${pin.authorUsername} · ${pin.authorTier.label} (${pin.authorTrustScore})',
                        style: TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w600,
                          color: widget.onInspectUser != null
                              ? const Color(0xFF2563EB)
                              : textColor,
                          fontFeatures: GuzoPinTheme.tabularNums,
                        ),
                      ),
                    ),
                    if (widget.onInspectUser != null)
                      Icon(
                        Icons.chevron_right,
                        size: 18,
                        color: mutedColor,
                      ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 14),
            Row(
              children: [
                Expanded(
                  child: _ReactionButton(
                    icon: Icons.thumb_up_outlined,
                    label: '${strings.reactionLabel(ReactionType.like)} (${pin.likesCount})',
                    active: pin.myReaction == ReactionType.like,
                    activeColor: GuzoPinColors.minibusCobalt,
                    onTap: () {
                      HapticFeedback.selectionClick();
                      widget.onReact(ReactionType.like);
                    },
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: _ReactionButton(
                    icon: Icons.check_circle_outline,
                    label: strings.reactionLabel(ReactionType.stillHere),
                    active: pin.myReaction == ReactionType.stillHere,
                    activeColor: GuzoPinColors.confirmPine,
                    onTap: () {
                      HapticFeedback.selectionClick();
                      widget.onReact(ReactionType.stillHere);
                    },
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: _ReactionButton(
                    icon: Icons.thumb_down_outlined,
                    label: '${widget.lang == AppLang.am ? strings.reactionLabel(ReactionType.dislike) : 'Dislike'} (${pin.dislikesCount})',
                    active: pin.myReaction == ReactionType.dislike,
                    activeColor: GuzoPinColors.signalCrimson,
                    onTap: () {
                      HapticFeedback.selectionClick();
                      widget.onReact(ReactionType.dislike);
                    },
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: widget.onFollowUser,
                    icon: Icon(
                      widget.isFollowingUser
                          ? Icons.person_remove_outlined
                          : Icons.person_add_outlined,
                      size: 16,
                    ),
                    label: Text(
                      widget.isFollowingUser
                          ? strings.followingUser
                          : strings.followUser,
                    ),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: textColor,
                      side: BorderSide(color: borderColor),
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: widget.onFollowRoute,
                    icon: Icon(
                      widget.isFollowingRoute
                          ? Icons.notifications_active_outlined
                          : Icons.add_alert_outlined,
                      size: 16,
                    ),
                    label: Text(
                      widget.isFollowingRoute
                          ? strings.followingRoute
                          : strings.followRoute,
                    ),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: GuzoPinColors.minibusCobalt,
                      side: BorderSide(color: borderColor),
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 8),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: _copyPinLink,
                    icon: const Icon(Icons.link_rounded, size: 16),
                    label: Text(strings.copyLink),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: textColor,
                      side: BorderSide(color: borderColor),
                    ),
                  ),
                ),
                if (widget.onShareInChat != null) ...[
                  const SizedBox(width: 8),
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: () {
                        Navigator.of(context).pop();
                        widget.onShareInChat!();
                      },
                      icon: const Icon(Icons.forum_outlined, size: 16),
                      label: Text(strings.shareInChat),
                      style: OutlinedButton.styleFrom(
                        foregroundColor: const Color(0xFF2563EB),
                        side: const BorderSide(color: Color(0xFF3B82F6)),
                      ),
                    ),
                  ),
                ],
              ],
            ),
            if (widget.apiClient != null) ...[
              const SizedBox(height: 12),
              if (widget.apiClient!.cache.getAuthCredentials().username ==
                  pin.authorUsername) ...[
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    OutlinedButton.icon(
                      onPressed: _busyAction
                          ? null
                          : () => setState(() => _editingPin = !_editingPin),
                      icon: const Icon(Icons.edit_outlined, size: 16),
                      label: Text(
                        widget.lang == AppLang.am ? 'አርትዕ' : 'Edit pin',
                      ),
                    ),
                    OutlinedButton.icon(
                      onPressed: _busyAction
                          ? null
                          : () async {
                              final confirmed = await showDialog<bool>(
                                context: context,
                                builder: (ctx) => AlertDialog(
                                  title: Text(
                                    widget.lang == AppLang.am
                                        ? 'ፒኑን ይሰረዝ?'
                                        : 'Delete pin?',
                                  ),
                                  content: Text(
                                    '${pin.fromPlace} → ${pin.toPlace}',
                                  ),
                                  actions: [
                                    TextButton(
                                      onPressed: () =>
                                          Navigator.of(ctx).pop(false),
                                      child: const Text('Cancel'),
                                    ),
                                    TextButton(
                                      onPressed: () =>
                                          Navigator.of(ctx).pop(true),
                                      style: TextButton.styleFrom(
                                        foregroundColor: Colors.red,
                                      ),
                                      child: const Text('Delete'),
                                    ),
                                  ],
                                ),
                              );
                              if (confirmed != true) return;
                              setState(() => _busyAction = true);
                              try {
                                await widget.apiClient!.deletePin(pin.id);
                                if (!mounted) return;
                                widget.onPinDeleted?.call(pin.id);
                                Navigator.of(context).pop();
                              } catch (e) {
                                if (!mounted) return;
                                ScaffoldMessenger.of(context).showSnackBar(
                                  SnackBar(content: Text('$e')),
                                );
                              } finally {
                                if (mounted) {
                                  setState(() => _busyAction = false);
                                }
                              }
                            },
                      icon: const Icon(Icons.delete_outline, size: 16),
                      label: Text(
                        widget.lang == AppLang.am ? 'ሰርዝ' : 'Delete',
                      ),
                      style: OutlinedButton.styleFrom(
                        foregroundColor: Colors.red,
                      ),
                    ),
                  ],
                ),
                if (_editingPin) ...[
                  const SizedBox(height: 10),
                  Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: Theme.of(context).colorScheme.surface,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: Theme.of(context).dividerColor),
                    ),
                    child: Column(
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: TextField(
                                controller: _editFromCtrl,
                                decoration: const InputDecoration(
                                  labelText: 'From',
                                  isDense: true,
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: TextField(
                                controller: _editToCtrl,
                                decoration: const InputDecoration(
                                  labelText: 'To',
                                  isDense: true,
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        TextField(
                          controller: _editLandmarkCtrl,
                          decoration: const InputDecoration(
                            labelText: 'Landmark',
                            isDense: true,
                          ),
                        ),
                        const SizedBox(height: 8),
                        Row(
                          children: [
                            Expanded(
                              child: TextField(
                                controller: _editFareMinCtrl,
                                keyboardType: TextInputType.number,
                                decoration: const InputDecoration(
                                  labelText: 'Min ETB',
                                  isDense: true,
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: TextField(
                                controller: _editFareMaxCtrl,
                                keyboardType: TextInputType.number,
                                decoration: const InputDecoration(
                                  labelText: 'Max ETB',
                                  isDense: true,
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: TextField(
                                controller: _editLastTaxiCtrl,
                                decoration: const InputDecoration(
                                  labelText: 'Last taxi',
                                  isDense: true,
                                ),
                              ),
                            ),
                          ],
                        ),
                        CheckboxListTile(
                          value: _editWellLit,
                          onChanged: (v) =>
                              setState(() => _editWellLit = v ?? false),
                          title: const Text(
                            'Well lit at night',
                            style: TextStyle(fontSize: 13),
                          ),
                          contentPadding: EdgeInsets.zero,
                          dense: true,
                        ),
                        Row(
                          mainAxisAlignment: MainAxisAlignment.end,
                          children: [
                            TextButton(
                              onPressed: () =>
                                  setState(() => _editingPin = false),
                              child: const Text('Cancel'),
                            ),
                            ElevatedButton(
                              onPressed: _busyAction
                                  ? null
                                  : () async {
                                      setState(() => _busyAction = true);
                                      try {
                                        final updated = await widget.apiClient!
                                            .updatePin(
                                          pin.id,
                                          fromPlace: _editFromCtrl.text.trim(),
                                          toPlace: _editToCtrl.text.trim(),
                                          landmark:
                                              _editLandmarkCtrl.text.trim(),
                                          fareMinEtb: int.tryParse(
                                            _editFareMinCtrl.text.trim(),
                                          ),
                                          fareMaxEtb: int.tryParse(
                                            _editFareMaxCtrl.text.trim(),
                                          ),
                                          lastTaxiTime:
                                              _editLastTaxiCtrl.text.trim(),
                                          wellLitNight: _editWellLit,
                                        );
                                        if (!mounted) return;
                                        setState(() => _editingPin = false);
                                        widget.onPinUpdated?.call(updated);
                                      } catch (e) {
                                        if (!mounted) return;
                                        ScaffoldMessenger.of(context)
                                            .showSnackBar(
                                          SnackBar(content: Text('$e')),
                                        );
                                      } finally {
                                        if (mounted) {
                                          setState(() => _busyAction = false);
                                        }
                                      }
                                    },
                              child: const Text('Save'),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ],
              ] else ...[
                OutlinedButton.icon(
                  onPressed: _busyAction
                      ? null
                      : () =>
                          setState(() => _showRequestForm = !_showRequestForm),
                  icon: const Icon(Icons.rate_review_outlined, size: 16),
                  label: Text(
                    widget.lang == AppLang.am ? 'ማሻሻያ ጠይቅ' : 'Request update',
                  ),
                ),
                if (_showRequestForm) ...[
                  const SizedBox(height: 8),
                  TextField(
                    controller: _requestNoteCtrl,
                    maxLines: 2,
                    maxLength: 280,
                    decoration: InputDecoration(
                      hintText: widget.lang == AppLang.am
                          ? 'ምን ተቀየረ? (ለምሳሌ፡ ታሪፍ 25 ብር)'
                          : 'What changed? (e.g. Fare is now 25 ETB)',
                      border: const OutlineInputBorder(),
                      isDense: true,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Align(
                    alignment: Alignment.centerRight,
                    child: ElevatedButton(
                      onPressed: _busyAction
                          ? null
                          : () async {
                              final note = _requestNoteCtrl.text.trim();
                              if (note.length < 3) return;
                              setState(() => _busyAction = true);
                              try {
                                await widget.apiClient!
                                    .requestPinUpdate(pin.id, note);
                                if (!mounted) return;
                                _requestNoteCtrl.clear();
                                setState(() => _showRequestForm = false);
                                ScaffoldMessenger.of(context).showSnackBar(
                                  const SnackBar(
                                    content: Text(
                                      'Update request sent to pin author',
                                    ),
                                  ),
                                );
                              } catch (e) {
                                if (!mounted) return;
                                ScaffoldMessenger.of(context).showSnackBar(
                                  SnackBar(content: Text('$e')),
                                );
                              } finally {
                                if (mounted) {
                                  setState(() => _busyAction = false);
                                }
                              }
                            },
                      child: const Text('Send request'),
                    ),
                  ),
                ],
              ],
            ],
          ],
        ),
      ),
      ),
    );
  }
}

class _Badge extends StatelessWidget {
  final String label;
  final Color color;

  const _Badge({required this.label, required this.color});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: color.withOpacity(0.1),
        borderRadius: BorderRadius.circular(6),
        border: Border.all(color: color.withOpacity(0.35)),
      ),
      child: Text(
        label,
        style: TextStyle(
          fontSize: 12,
          fontWeight: FontWeight.w700,
          color: color,
        ),
      ),
    );
  }
}

class _ReactionButton extends StatelessWidget {
  final IconData icon;
  final String label;
  final bool active;
  final Color activeColor;
  final VoidCallback onTap;

  const _ReactionButton({
    required this.icon,
    required this.label,
    required this.active,
    required this.activeColor,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final cardBg = isDark ? GuzoPinColors.nightSurface : GuzoPinColors.pureWhite;
    final borderColor = isDark ? GuzoPinColors.nightBorder : GuzoPinColors.borderSlate;
    final textColor = isDark ? GuzoPinColors.nightText : GuzoPinColors.asphaltInk;

    return OutlinedButton(
      onPressed: onTap,
      style: OutlinedButton.styleFrom(
        backgroundColor:
            active ? activeColor.withOpacity(0.12) : cardBg,
        foregroundColor: active ? activeColor : textColor,
        side: BorderSide(
          color: active ? activeColor : borderColor,
          width: active ? 1.5 : 1,
        ),
        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 10),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 17),
          const SizedBox(height: 3),
          Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w600,
              fontFeatures: GuzoPinTheme.tabularNums,
            ),
          ),
        ],
      ),
    );
  }
}
