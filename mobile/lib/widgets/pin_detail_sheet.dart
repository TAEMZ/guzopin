import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:share_plus/share_plus.dart';

import '../l10n/app_strings.dart';
import '../models/guzopin_models.dart';
import '../services/api_client.dart';
import '../storage/local_cache.dart';
import '../theme/guzopin_theme.dart';
import '../utils/ethiopian_calendar.dart';
import 'pill_back_button.dart';
import 'route_connector.dart';
import 'user_avatar.dart';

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
  final VoidCallback? onViewRouteOnMap;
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
    this.onViewRouteOnMap,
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
    final routeDistanceLabel = pin.routeDistanceMeters != null
        ? (pin.routeDistanceMeters! >= 1000
            ? '${(pin.routeDistanceMeters! / 1000).toStringAsFixed(1)} km'
            : '${pin.routeDistanceMeters!.round()} m')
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

    final modeColor = alert?.color ??
        pin.transportType.adaptiveBadgeColor(Theme.of(context).brightness);
    final softBg = isDark
        ? const Color(0xFF1F2937)
        : const Color(0xFFF7F7F7);

    return SafeArea(
      top: true,
      bottom: false,
      child: Container(
        decoration: BoxDecoration(
          color: sheetBg,
          borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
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
              const SizedBox(height: 12),
              // Top back + pill actions row
              Row(
                crossAxisAlignment: CrossAxisAlignment.center,
                children: [
                  PillBackButton(
                    onPressed: () => Navigator.of(context).pop(),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Wrap(
                      alignment: WrapAlignment.end,
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                  OutlinedButton.icon(
                    onPressed: _copyPinLink,
                    icon: const Icon(Icons.link_rounded, size: 15),
                    label: Text(
                      strings.copyLink,
                      style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
                    ),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: textColor,
                      side: BorderSide(color: borderColor),
                      shape: const StadiumBorder(),
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                      minimumSize: Size.zero,
                      tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                    ),
                  ),
                  if (widget.onShareInChat != null)
                    OutlinedButton.icon(
                      onPressed: () {
                        Navigator.of(context).pop();
                        widget.onShareInChat!();
                      },
                      icon: const Icon(Icons.forum_outlined, size: 15),
                      label: Text(
                        strings.shareInChat,
                        style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
                      ),
                      style: OutlinedButton.styleFrom(
                        foregroundColor: const Color(0xFF2563EB),
                        backgroundColor: const Color(0xFF3B82F6).withOpacity(0.08),
                        side: BorderSide(color: const Color(0xFF3B82F6).withOpacity(0.3)),
                        shape: const StadiumBorder(),
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                        minimumSize: Size.zero,
                        tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                      ),
                    ),
                  OutlinedButton.icon(
                    onPressed: _shareSnippet,
                    icon: const Icon(Icons.share_outlined, size: 15),
                    label: Text(
                      strings.shareSpot,
                      style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
                    ),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: textColor,
                      side: BorderSide(color: borderColor),
                      shape: const StadiumBorder(),
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                      minimumSize: Size.zero,
                      tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                    ),
                  ),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 14),
              // 1. Sculptural Transit Boarding Pass Hero
              Container(
                decoration: BoxDecoration(
                  color: cardBg,
                  borderRadius: BorderRadius.circular(22),
                  border: Border.all(color: borderColor),
                  boxShadow: [
                    BoxShadow(
                      color: Colors.black.withOpacity(isDark ? 0.35 : 0.06),
                      blurRadius: 20,
                      offset: const Offset(0, 8),
                    ),
                  ],
                ),
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(21),
                  child: Stack(
                    children: [
                      Positioned.fill(
                        child: Opacity(
                          opacity: isDark ? 0.16 : 0.06,
                          child: Image.asset(
                            'assets/transport/highway_bg.jpg',
                            fit: BoxFit.cover,
                            errorBuilder: (_, __, ___) =>
                                const SizedBox.shrink(),
                          ),
                        ),
                      ),
                      Positioned.fill(
                        child: DecoratedBox(
                          decoration: BoxDecoration(
                            gradient: LinearGradient(
                              begin: const Alignment(-0.8, -0.9),
                              end: const Alignment(0.9, 0.9),
                              colors: isDark
                                  ? [
                                      Colors.white.withOpacity(0.03),
                                      Colors.white.withOpacity(0.11),
                                      const Color(0xFF94A3B8).withOpacity(0.04),
                                    ]
                                  : [
                                      Colors.white.withOpacity(0.78),
                                      const Color(0xFFEFF6FF).withOpacity(0.55),
                                      Colors.white.withOpacity(0.88),
                                    ],
                            ),
                          ),
                        ),
                      ),
                      Positioned.fill(
                        child: DecoratedBox(
                          decoration: BoxDecoration(
                            gradient: RadialGradient(
                              center: const Alignment(0.72, -0.25),
                              radius: 0.80,
                              colors: [
                                modeColor.withOpacity(isDark ? 0.18 : 0.11),
                                Colors.transparent,
                              ],
                            ),
                          ),
                        ),
                      ),
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Padding(
                            padding: const EdgeInsets.fromLTRB(16, 14, 16, 12),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: [
                                    Expanded(
                                      child: Wrap(
                                        spacing: 6,
                                        runSpacing: 6,
                                        children: [
                                          _Badge(
                                            label: strings.transportLabel(pin.transportType),
                                            color: pin.transportType.adaptiveBadgeColor(
                                              Theme.of(context).brightness,
                                            ),
                                          ),
                                          if (alert != null)
                                            _Badge(
                                              label: strings.alertLabel(alert),
                                              color: alert.color,
                                            ),
                                          if (pin.wellLitNight)
                                            _Badge(
                                              label: strings.wellLitAtNight,
                                              color: GuzoPinColors.confirmPine,
                                            ),
                                        ],
                                      ),
                                    ),
                                    Text(
                                      confirmedLabel,
                                      style: TextStyle(
                                        fontSize: 11,
                                        fontWeight: FontWeight.w500,
                                        color: mutedColor,
                                        fontFeatures: GuzoPinTheme.tabularNums,
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 14),
                                Row(
                                  crossAxisAlignment: CrossAxisAlignment.center,
                                  children: [
                                    // Vertical Transit Route Spine + Separate Text widgets
                                    Column(
                                      children: [
                                        Container(
                                          width: 10,
                                          height: 10,
                                          decoration: BoxDecoration(
                                            shape: BoxShape.circle,
                                            color: cardBg,
                                            border: Border.all(color: modeColor, width: 2),
                                          ),
                                        ),
                                        Container(
                                          width: 2,
                                          height: 20,
                                          margin: const EdgeInsets.symmetric(vertical: 3),
                                          decoration: BoxDecoration(
                                            color: modeColor.withOpacity(0.55),
                                            borderRadius: BorderRadius.circular(2),
                                          ),
                                        ),
                                        Container(
                                          width: 10,
                                          height: 10,
                                          decoration: BoxDecoration(
                                            shape: BoxShape.circle,
                                            color: modeColor,
                                          ),
                                        ),
                                      ],
                                    ),
                                    const SizedBox(width: 12),
                                    Expanded(
                                      child: Column(
                                        crossAxisAlignment: CrossAxisAlignment.start,
                                        children: [
                                          Text(
                                            pin.fromPlace,
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                            style: TextStyle(
                                              fontSize: 17,
                                              fontWeight: FontWeight.w600,
                                              height: 1.2,
                                              color: textColor,
                                            ),
                                          ),
                                          const SizedBox(height: 12),
                                          Text(
                                            pin.toPlace,
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                            style: TextStyle(
                                              fontSize: 17,
                                              fontWeight: FontWeight.w600,
                                              height: 1.2,
                                              color: textColor,
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                    const SizedBox(width: 10),
                                    SizedBox(
                                      width: 76,
                                      height: 56,
                                      child: Image.asset(
                                        'assets/transport/${pin.transportType.apiValue}.png',
                                        width: 76,
                                        height: 56,
                                        fit: BoxFit.contain,
                                        errorBuilder: (_, __, ___) => Icon(
                                          transportModeIcon(pin.transportType),
                                          size: 36,
                                          color: modeColor,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ],
                            ),
                          ),
                          // True Perforated Ticket Divider
                          _PerforatedTicketDivider(
                            notchColor: sheetBg,
                            lineColor: borderColor,
                          ),
                          // Ticket Stub Footer: Hero Fare + Distance
                          Padding(
                            padding: const EdgeInsets.fromLTRB(16, 10, 16, 14),
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.end,
                              children: [
                                Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      widget.lang == AppLang.am ? 'ታሪፍ' : 'Fare',
                                      style: TextStyle(
                                        fontSize: 11,
                                        fontWeight: FontWeight.w500,
                                        color: mutedColor,
                                      ),
                                    ),
                                    const SizedBox(height: 2),
                                    Text(
                                      pin.fareLabel,
                                      style: const TextStyle(
                                        fontSize: 20,
                                        fontWeight: FontWeight.w700,
                                        color: GuzoPinColors.anbessaAmber,
                                        fontFeatures: GuzoPinTheme.tabularNums,
                                      ),
                                    ),
                                  ],
                                ),
                                const Spacer(),
                                Column(
                                  crossAxisAlignment: CrossAxisAlignment.end,
                                  children: [
                                    Text(
                                      widget.lang == AppLang.am
                                          ? 'የመንገድ ርቀት'
                                          : 'Route distance',
                                      style: TextStyle(
                                        fontSize: 11,
                                        fontWeight: FontWeight.w500,
                                        color: mutedColor,
                                      ),
                                    ),
                                    const SizedBox(height: 2),
                                    Text(
                                      routeDistanceLabel ??
                                          (widget.lang == AppLang.am
                                              ? 'በካርታ ላይ'
                                              : 'On map'),
                                      style: TextStyle(
                                        fontSize: 15,
                                        fontWeight: FontWeight.w700,
                                        color: textColor,
                                        fontFeatures: GuzoPinTheme.tabularNums,
                                      ),
                                    ),
                                    if (pin.queueStatus != null) ...[
                                      const SizedBox(height: 2),
                                      Text(
                                        strings.queueStatusLabel(pin.queueStatus!),
                                        style: TextStyle(
                                          fontSize: 11,
                                          fontWeight: FontWeight.w700,
                                          color: pin.queueStatus!.color,
                                        ),
                                      ),
                                    ],
                                  ],
                                ),
                              ],
                            ),
                          ),
                          if (distanceLabel != null) ...[
                            Divider(color: borderColor, height: 1),
                            Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 16,
                                vertical: 9,
                              ),
                              decoration: BoxDecoration(
                                color: softBg.withOpacity(isDark ? 0.85 : 0.90),
                                borderRadius: const BorderRadius.vertical(
                                  bottom: Radius.circular(21),
                                ),
                              ),
                              child: Row(
                                children: [
                                  const Icon(
                                    Icons.directions_walk_rounded,
                                    size: 15,
                                    color: Color(0xFF3B82F6),
                                  ),
                                  const SizedBox(width: 8),
                                  Expanded(
                                    child: Text(
                                      widget.lang == AppLang.am
                                          ? 'ተርሚናሉ ከእርስዎ $distanceLabel ይርቃል'
                                          : 'Terminal is $distanceLabel away from your location',
                                      style: TextStyle(
                                        fontSize: 12,
                                        fontWeight: FontWeight.w500,
                                        color: textColor,
                                        fontFeatures: GuzoPinTheme.tabularNums,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ],
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 12),
              if (widget.onViewRouteOnMap != null) ...[
                Material(
                  color: Colors.transparent,
                  child: InkWell(
                    onTap: widget.onViewRouteOnMap,
                    borderRadius: BorderRadius.circular(16),
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 14,
                        vertical: 11,
                      ),
                      decoration: BoxDecoration(
                        color: GuzoPinColors.minibusCobalt.withOpacity(
                          isDark ? 0.16 : 0.08,
                        ),
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(
                          color: GuzoPinColors.minibusCobalt.withOpacity(
                            isDark ? 0.38 : 0.24,
                          ),
                        ),
                      ),
                      child: Row(
                        children: [
                          Container(
                            width: 34,
                            height: 34,
                            decoration: BoxDecoration(
                              color: GuzoPinColors.minibusCobalt.withOpacity(
                                isDark ? 0.26 : 0.14,
                              ),
                              borderRadius: BorderRadius.circular(10),
                            ),
                            child: const Icon(
                              Icons.alt_route_rounded,
                              size: 18,
                              color: GuzoPinColors.minibusCobalt,
                            ),
                          ),
                          const SizedBox(width: 11),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  widget.lang == AppLang.am
                                      ? 'መንገዱን በካርታ ላይ ይመልከቱ'
                                      : 'View Route on Map',
                                  style: TextStyle(
                                    fontSize: 13.5,
                                    fontWeight: FontWeight.w700,
                                    color: isDark
                                        ? const Color(0xFF93C5FD)
                                        : GuzoPinColors.minibusCobalt,
                                  ),
                                ),
                                const SizedBox(height: 1),
                                Text(
                                  '${pin.fromPlace} → ${pin.toPlace}',
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(
                                    fontSize: 11.5,
                                    color: mutedColor,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(width: 8),
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 10,
                              vertical: 5,
                            ),
                            decoration: BoxDecoration(
                              color: GuzoPinColors.minibusCobalt,
                              borderRadius: BorderRadius.circular(999),
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Text(
                                  widget.lang == AppLang.am
                                      ? 'መንገድ እይ'
                                      : 'Check route',
                                  style: const TextStyle(
                                    fontSize: 11.5,
                                    fontWeight: FontWeight.w700,
                                    color: Colors.white,
                                  ),
                                ),
                                const SizedBox(width: 4),
                                const Icon(
                                  Icons.arrow_forward_rounded,
                                  size: 13,
                                  color: Colors.white,
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: 12),
              ],
              // 2. Landmark & Corridor Fare Bento
              Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: softBg,
                  borderRadius: BorderRadius.circular(16),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Container(
                          width: 34,
                          height: 34,
                          decoration: BoxDecoration(
                            color: cardBg,
                            shape: BoxShape.circle,
                          ),
                          child: const Icon(
                            Icons.place_outlined,
                            size: 18,
                            color: Color(0xFF3B82F6),
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Padding(
                            padding: const EdgeInsets.only(top: 4),
                            child: Text(
                              pin.landmark.isEmpty
                                  ? 'No landmark note provided'
                                  : pin.landmark,
                              style: TextStyle(
                                fontSize: 14,
                                height: 1.4,
                                color: textColor,
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                    if (_fareEstimate != null || widget.apiClient != null) ...[
                      const SizedBox(height: 12),
                      Divider(color: borderColor, height: 1),
                      const SizedBox(height: 10),
                      _fareEstimate != null
                          ? Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  mainAxisAlignment:
                                      MainAxisAlignment.spaceBetween,
                                  children: [
                                    Expanded(
                                      child: Text(
                                        '${strings.estimatedFare} (${_fareEstimate!.sampleCount}): ${_fareEstimate!.rangeLabel}',
                                        style: TextStyle(
                                          fontSize: 12,
                                          fontWeight: FontWeight.w600,
                                          color: textColor,
                                          fontFeatures:
                                              GuzoPinTheme.tabularNums,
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
                              ],
                            )
                          : InkWell(
                              onTap: _loadingFare ? null : _loadFareEstimate,
                              child: Row(
                                mainAxisAlignment:
                                    MainAxisAlignment.spaceBetween,
                                children: [
                                  Text(
                                    strings.checkCorridorFare,
                                    style: const TextStyle(
                                      fontSize: 12.5,
                                      fontWeight: FontWeight.w600,
                                      color: GuzoPinColors.minibusCobalt,
                                    ),
                                  ),
                                  Text(
                                    _loadingFare ? '...' : '→',
                                    style: const TextStyle(
                                      fontSize: 13,
                                      fontWeight: FontWeight.w700,
                                      color: GuzoPinColors.minibusCobalt,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                    ],
                  ],
                ),
              ),
              const SizedBox(height: 14),
              // 3. Live Pulse Instrument: Queue Segmented Track + Fare Consensus Bar
              Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: cardBg,
                  borderRadius: BorderRadius.circular(18),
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
                            fontSize: 12.5,
                            fontWeight: FontWeight.w700,
                            color: textColor,
                          ),
                        ),
                        const Spacer(),
                        if (pin.queueStatus != null)
                          Text(
                            strings.queueStatusLabel(pin.queueStatus!),
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                              color: pin.queueStatus!.color,
                            ),
                          ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Container(
                      padding: const EdgeInsets.all(4),
                      decoration: BoxDecoration(
                        color: softBg,
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Row(
                        children: QueueStatus.values.map((status) {
                          final active = pin.queueStatus == status;
                          return Expanded(
                            child: GestureDetector(
                              onTap: () => _triggerReact(
                                ReactionType.stillHere,
                                queueStatus: status,
                              ),
                              child: Container(
                                padding:
                                    const EdgeInsets.symmetric(vertical: 7),
                                decoration: BoxDecoration(
                                  color: active
                                      ? status.color
                                      : Colors.transparent,
                                  borderRadius: BorderRadius.circular(999),
                                ),
                                child: Center(
                                  child: Text(
                                    strings.queueStatusLabel(status),
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: TextStyle(
                                      fontSize: 11,
                                      fontWeight: FontWeight.w600,
                                      color: active ? Colors.white : mutedColor,
                                    ),
                                  ),
                                ),
                              ),
                            ),
                          );
                        }).toList(),
                      ),
                    ),
                    const SizedBox(height: 14),
                    Divider(color: borderColor, height: 1),
                    const SizedBox(height: 12),
                    Row(
                      children: [
                        Text(
                          strings.realFareCheck,
                          style: TextStyle(
                            fontSize: 12.5,
                            fontWeight: FontWeight.w700,
                            color: textColor,
                          ),
                        ),
                        const Spacer(),
                        OutlinedButton.icon(
                          onPressed: () => _triggerReact(
                            ReactionType.stillHere,
                            fareVerdict: FareVerdict.fair,
                          ),
                          icon: const Icon(Icons.check_outlined, size: 14),
                          label: Text(
                            '${strings.fareVerdictLabel(FareVerdict.fair)} (${pin.fairCount})',
                            style: const TextStyle(
                              fontSize: 11.5,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                          style: OutlinedButton.styleFrom(
                            foregroundColor: GuzoPinColors.confirmPine,
                            backgroundColor:
                                GuzoPinColors.confirmPine.withOpacity(0.08),
                            side: BorderSide(
                              color: GuzoPinColors.confirmPine.withOpacity(0.3),
                            ),
                            shape: const StadiumBorder(),
                            padding: const EdgeInsets.symmetric(
                              horizontal: 10,
                              vertical: 6,
                            ),
                            minimumSize: Size.zero,
                            tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                          ),
                        ),
                        const SizedBox(width: 6),
                        OutlinedButton.icon(
                          onPressed: () => _triggerReact(
                            ReactionType.stillHere,
                            fareVerdict: FareVerdict.overpriced,
                          ),
                          icon:
                              const Icon(Icons.trending_up_outlined, size: 14),
                          label: Text(
                            '${strings.fareVerdictLabel(FareVerdict.overpriced)} (${pin.overpricedCount})',
                            style: const TextStyle(
                              fontSize: 11.5,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                          style: OutlinedButton.styleFrom(
                            foregroundColor: GuzoPinColors.signalCrimson,
                            backgroundColor:
                                GuzoPinColors.signalCrimson.withOpacity(0.08),
                            side: BorderSide(
                              color:
                                  GuzoPinColors.signalCrimson.withOpacity(0.3),
                            ),
                            shape: const StadiumBorder(),
                            padding: const EdgeInsets.symmetric(
                              horizontal: 10,
                              vertical: 6,
                            ),
                            minimumSize: Size.zero,
                            tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                          ),
                        ),
                      ],
                    ),
                    if (pin.fairCount + pin.overpricedCount > 0) ...[
                      const SizedBox(height: 10),
                      ClipRRect(
                        borderRadius: BorderRadius.circular(999),
                        child: LinearProgressIndicator(
                          value: pin.fairCount /
                              (pin.fairCount + pin.overpricedCount),
                          minHeight: 5,
                          backgroundColor:
                              GuzoPinColors.signalCrimson.withOpacity(0.25),
                          valueColor: const AlwaysStoppedAnimation<Color>(
                            GuzoPinColors.confirmPine,
                          ),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
              const SizedBox(height: 14),
              // Verification Dock: Prominent Still Here pine-glaze pill + Like & Wrong pills
              Container(
                padding: const EdgeInsets.all(6),
                decoration: BoxDecoration(
                  color: softBg,
                  borderRadius: BorderRadius.circular(999),
                  border: Border.all(color: borderColor),
                ),
                child: Row(
                  children: [
                    Expanded(
                      flex: 5,
                      child: _ReactionButton(
                        icon: Icons.check_circle_rounded,
                        label: strings.reactionLabel(ReactionType.stillHere),
                        active: pin.myReaction == ReactionType.stillHere,
                        prominent: true,
                        activeColor: GuzoPinColors.confirmPine,
                        onTap: () {
                          HapticFeedback.selectionClick();
                          widget.onReact(ReactionType.stillHere);
                        },
                      ),
                    ),
                    const SizedBox(width: 6),
                    Expanded(
                      flex: 4,
                      child: _ReactionButton(
                        icon: Icons.thumb_up_rounded,
                        label:
                            '${strings.reactionLabel(ReactionType.like)} (${pin.likesCount})',
                        active: pin.myReaction == ReactionType.like,
                        activeColor: GuzoPinColors.minibusCobalt,
                        onTap: () {
                          HapticFeedback.selectionClick();
                          widget.onReact(ReactionType.like);
                        },
                      ),
                    ),
                    const SizedBox(width: 6),
                    Expanded(
                      flex: 4,
                      child: _ReactionButton(
                        icon: Icons.thumb_down_rounded,
                        label:
                            '${widget.lang == AppLang.am ? strings.reactionLabel(ReactionType.dislike) : 'Wrong'} (${pin.dislikesCount})',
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
              ),
              const SizedBox(height: 16),
              // Pinner Bento Card
              Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: softBg,
                  borderRadius: BorderRadius.circular(18),
                  border: Border.all(color: borderColor),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      children: [
                        InkWell(
                          onTap: widget.onInspectUser == null
                              ? null
                              : () {
                                  Navigator.of(context).pop();
                                  widget.onInspectUser!(pin.authorUsername);
                                },
                          borderRadius: BorderRadius.circular(999),
                          child: UserAvatar(
                            username: pin.authorUsername,
                            size: 42,
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: InkWell(
                            onTap: widget.onInspectUser == null
                                ? null
                                : () {
                                    Navigator.of(context).pop();
                                    widget.onInspectUser!(pin.authorUsername);
                                  },
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  '@${pin.authorUsername}',
                                  style: TextStyle(
                                    fontSize: 14,
                                    fontWeight: FontWeight.w700,
                                    color: textColor,
                                  ),
                                ),
                                const SizedBox(height: 2),
                                Text(
                                  '${pin.authorTier.label} · ${pin.authorTrustScore} trust',
                                  style: TextStyle(
                                    fontSize: 12,
                                    color: mutedColor,
                                    fontFeatures: GuzoPinTheme.tabularNums,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                        OutlinedButton.icon(
                          onPressed: widget.onFollowUser,
                          icon: Icon(
                            widget.isFollowingUser
                                ? Icons.person_remove_outlined
                                : Icons.person_add_outlined,
                            size: 15,
                          ),
                          label: Text(
                            widget.isFollowingUser
                                ? strings.followingUser
                                : strings.followUser,
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                          style: OutlinedButton.styleFrom(
                            foregroundColor: widget.isFollowingUser
                                ? Colors.white
                                : textColor,
                            backgroundColor: widget.isFollowingUser
                                ? GuzoPinColors.asphaltInk
                                : cardBg,
                            side: BorderSide(color: borderColor),
                            shape: const StadiumBorder(),
                            padding: const EdgeInsets.symmetric(
                              horizontal: 12,
                              vertical: 7,
                            ),
                            minimumSize: Size.zero,
                            tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    OutlinedButton.icon(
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
                        style: const TextStyle(fontWeight: FontWeight.w600),
                      ),
                      style: OutlinedButton.styleFrom(
                        foregroundColor: widget.isFollowingRoute
                            ? Colors.white
                            : GuzoPinColors.minibusCobalt,
                        backgroundColor: widget.isFollowingRoute
                            ? GuzoPinColors.minibusCobalt
                            : cardBg,
                        side: BorderSide(
                          color: widget.isFollowingRoute
                              ? GuzoPinColors.minibusCobalt
                              : borderColor,
                        ),
                        shape: const StadiumBorder(),
                        padding: const EdgeInsets.symmetric(vertical: 10),
                      ),
                    ),
                  ],
                ),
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

class _PerforatedTicketDivider extends StatelessWidget {
  final Color notchColor;
  final Color lineColor;

  const _PerforatedTicketDivider({
    required this.notchColor,
    required this.lineColor,
  });

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: 18,
      width: double.infinity,
      child: CustomPaint(
        painter: _PerforatedDividerPainter(
          notchColor: notchColor,
          lineColor: lineColor,
        ),
      ),
    );
  }
}

class _PerforatedDividerPainter extends CustomPainter {
  final Color notchColor;
  final Color lineColor;

  const _PerforatedDividerPainter({
    required this.notchColor,
    required this.lineColor,
  });

  @override
  void paint(Canvas canvas, Size size) {
    final cy = size.height / 2;
    const notchRadius = 8.0;

    final dashPaint = Paint()
      ..color = lineColor
      ..strokeWidth = 1.2
      ..style = PaintingStyle.stroke;

    const dashWidth = 5.0;
    const dashSpace = 4.0;
    double x = notchRadius + 6;
    final maxX = size.width - notchRadius - 6;
    while (x < maxX) {
      final endX = (x + dashWidth).clamp(0.0, maxX);
      canvas.drawLine(Offset(x, cy), Offset(endX, cy), dashPaint);
      x += dashWidth + dashSpace;
    }

    final notchFill = Paint()
      ..color = notchColor
      ..style = PaintingStyle.fill;
    final notchStroke = Paint()
      ..color = lineColor
      ..strokeWidth = 1.0
      ..style = PaintingStyle.stroke;

    final leftRect = Rect.fromCircle(center: Offset(0, cy), radius: notchRadius);
    canvas.drawArc(leftRect, -1.5708, 3.1416, true, notchFill);
    canvas.drawArc(leftRect, -1.5708, 3.1416, false, notchStroke);

    final rightRect =
        Rect.fromCircle(center: Offset(size.width, cy), radius: notchRadius);
    canvas.drawArc(rightRect, 1.5708, 3.1416, true, notchFill);
    canvas.drawArc(rightRect, 1.5708, 3.1416, false, notchStroke);
  }

  @override
  bool shouldRepaint(covariant _PerforatedDividerPainter oldDelegate) {
    return oldDelegate.notchColor != notchColor ||
        oldDelegate.lineColor != lineColor;
  }
}

class _ReactionButton extends StatelessWidget {
  final IconData icon;
  final String label;
  final bool active;
  final bool prominent;
  final Color activeColor;
  final VoidCallback onTap;

  const _ReactionButton({
    required this.icon,
    required this.label,
    required this.active,
    this.prominent = false,
    required this.activeColor,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final cardBg = isDark ? GuzoPinColors.nightSurface : GuzoPinColors.pureWhite;
    final borderColor =
        isDark ? GuzoPinColors.nightBorder : GuzoPinColors.borderSlate;
    final textColor =
        isDark ? GuzoPinColors.nightText : GuzoPinColors.asphaltInk;

    final Color bg;
    final Color fg;
    final Color border;
    if (active) {
      bg = activeColor;
      fg = Colors.white;
      border = activeColor;
    } else if (prominent) {
      bg = activeColor.withOpacity(isDark ? 0.22 : 0.14);
      fg = isDark ? const Color(0xFF6EE7B7) : activeColor;
      border = activeColor.withOpacity(0.45);
    } else {
      bg = cardBg;
      fg = textColor;
      border = borderColor;
    }

    return Material(
      color: bg,
      shape: StadiumBorder(
        side: BorderSide(color: border, width: active ? 1.5 : 1),
      ),
      child: InkWell(
        onTap: onTap,
        customBorder: const StadiumBorder(),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 11),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(icon, size: 15, color: fg),
              const SizedBox(width: 5),
              Flexible(
                child: Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 11.5,
                    fontWeight: prominent || active
                        ? FontWeight.w700
                        : FontWeight.w600,
                    color: fg,
                    fontFeatures: GuzoPinTheme.tabularNums,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
