import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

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

  Uint8List? _decodePhotoBytes(String? dataUrl) {
    if (dataUrl == null || dataUrl.isEmpty) return null;
    try {
      final commaIdx = dataUrl.indexOf(',');
      final b64 = commaIdx >= 0 ? dataUrl.substring(commaIdx + 1) : dataUrl;
      return base64Decode(b64.trim());
    } catch (_) {
      return null;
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

    await Clipboard.setData(ClipboardData(text: snippet.toString()));
    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(strings.copiedShareCard)),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final pin = widget.pin;
    final strings = AppStrings.of(widget.lang);
    final alert = pin.alertType;
    final distanceLabel = pin.distanceMeters != null
        ? '${pin.distanceMeters!.round()} m'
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
                  if (pin.landmarkTags.isNotEmpty) ...[
                    const SizedBox(height: 8),
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Icon(
                          Icons.label_outline,
                          size: 15,
                          color: mutedColor,
                        ),
                        const SizedBox(width: 6),
                        Expanded(
                          child: Text(
                            pin.landmarkTags.join('  |  '),
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w600,
                              color: textColor,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                  if (pin.weatherTag != null &&
                      pin.weatherTag != WeatherTag.normal) ...[
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        Icon(
                          pin.weatherTag == WeatherTag.rain
                              ? Icons.water_drop_outlined
                              : Icons.nightlight_outlined,
                          size: 15,
                          color: const Color(0xFF3B82F6),
                        ),
                        const SizedBox(width: 6),
                        Text(
                          strings.weatherTagLabel(pin.weatherTag!),
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: Color(0xFF3B82F6),
                          ),
                        ),
                      ],
                    ),
                  ],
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
            // Pickup Spot Photo (if uploaded via Web/API)
            if (_decodePhotoBytes(pin.photoDataUrl) case final photoBytes?) ...[
              const SizedBox(height: 10),
              ClipRRect(
                borderRadius: BorderRadius.circular(12),
                child: Container(
                  decoration: BoxDecoration(
                    border: Border.all(color: borderColor),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Image.memory(
                    photoBytes,
                    height: 160,
                    width: double.infinity,
                    fit: BoxFit.cover,
                    errorBuilder: (_, __, ___) => const SizedBox.shrink(),
                  ),
                ),
              ),
            ],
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
