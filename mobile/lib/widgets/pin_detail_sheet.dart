import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../l10n/app_strings.dart';
import '../models/guzopin_models.dart';
import '../services/api_client.dart';
import '../storage/local_cache.dart';
import '../theme/guzopin_theme.dart';
import '../utils/ethiopian_calendar.dart';

class PinDetailSheet extends StatefulWidget {
  final PinModel pin;
  final ValueChanged<ReactionType> onReact;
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
          border: Border(
            top: BorderSide(color: borderColor, width: 1),
          ),
        ),
        padding: EdgeInsets.fromLTRB(18, 12, 18, 24 + bottomSafe),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Center(
              child: Container(
                width: 36,
                height: 4,
                decoration: BoxDecoration(
                  color: borderColor,
                  borderRadius: BorderRadius.circular(2),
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
            Row(
              children: [
                Expanded(
                  child: Text(
                    pin.fromPlace,
                    style: TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w700,
                      color: textColor,
                    ),
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 6),
                  child: Icon(
                    Icons.arrow_forward,
                    size: 18,
                    color: textColor,
                  ),
                ),
                Expanded(
                  child: Text(
                    pin.toPlace,
                    textAlign: TextAlign.end,
                    style: TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w700,
                      color: textColor,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: cardBg,
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: borderColor),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        strings.estimatedFare,
                        style: TextStyle(
                          fontSize: 12,
                          color: mutedColor,
                        ),
                      ),
                      Text(
                        pin.fareLabel,
                        style: const TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w700,
                          color: GuzoPinColors.anbessaAmber,
                          fontFeatures: GuzoPinTheme.tabularNums,
                        ),
                      ),
                    ],
                  ),
                  if (_fareEstimate != null) ...[
                    const SizedBox(height: 6),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          'Corridor (${_fareEstimate!.sampleCount}): ${_fareEstimate!.rangeLabel}',
                          style: TextStyle(
                            fontSize: 12,
                            color: mutedColor,
                            fontFeatures: GuzoPinTheme.tabularNums,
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
                  ] else if (widget.apiClient != null) ...[
                    const SizedBox(height: 4),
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
                  ],
                  const SizedBox(height: 8),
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
            const SizedBox(height: 12),
            Row(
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
                      color: textColor,
                      fontFeatures: GuzoPinTheme.tabularNums,
                    ),
                  ),
                ),
              ],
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
                    onTap: () => widget.onReact(ReactionType.like),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: _ReactionButton(
                    icon: Icons.check_circle_outline,
                    label: strings.reactionLabel(ReactionType.stillHere),
                    active: pin.myReaction == ReactionType.stillHere,
                    activeColor: GuzoPinColors.confirmPine,
                    onTap: () => widget.onReact(ReactionType.stillHere),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: _ReactionButton(
                    icon: Icons.thumb_down_outlined,
                    label: '${widget.lang == AppLang.am ? strings.reactionLabel(ReactionType.dislike) : 'Dislike'} (${pin.dislikesCount})',
                    active: pin.myReaction == ReactionType.dislike,
                    activeColor: GuzoPinColors.signalCrimson,
                    onTap: () => widget.onReact(ReactionType.dislike),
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
