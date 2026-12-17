import 'dart:io';

import 'package:flutter/material.dart';

import '../l10n/app_strings.dart';
import '../models/ethiopian_cities.dart';
import '../models/guzopin_models.dart';
import '../services/api_client.dart';
import '../storage/local_cache.dart';
import '../theme/guzopin_theme.dart';
import 'pill_back_button.dart';
import 'place_autocomplete_field.dart';
import 'route_connector.dart';

class QuickPostSheet extends StatefulWidget {
  final GuzoPinApiClient apiClient;
  final double lat;
  final double lng;
  final String? citySlug;
  final AppLang lang;
  final void Function(
    PinModel? createdPin,
    bool queuedOffline, {
    List<PinModel>? createdLegs,
  }) onSubmitted;

  const QuickPostSheet({
    super.key,
    required this.apiClient,
    required this.lat,
    required this.lng,
    this.citySlug,
    this.lang = AppLang.en,
    required this.onSubmitted,
  });

  @override
  State<QuickPostSheet> createState() => _QuickPostSheetState();
}

class _QuickPostSheetState extends State<QuickPostSheet> {
  final _fromCtrl = TextEditingController();
  final List<TextEditingController> _viaCtrls = [];
  final _toCtrl = TextEditingController();
  final _landmarkCtrl = TextEditingController();
  final _fareMinCtrl = TextEditingController();
  final _fareMaxCtrl = TextEditingController();

  late EthiopianCity _detectedCity;
  PinKind _kind = PinKind.permanent;
  TransportType _transportType = TransportType.minibus;
  LiveAlertType _alertType = LiveAlertType.longQueue;
  QueueStatus? _queueStatus;
  bool _wellLitNight = false;
  bool _submitting = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _detectedCity = widget.citySlug != null
        ? cityBySlug(widget.citySlug)
        : findNearestCity(widget.lat, widget.lng);
  }

  @override
  void dispose() {
    _fromCtrl.dispose();
    for (final c in _viaCtrls) {
      c.dispose();
    }
    _toCtrl.dispose();
    _landmarkCtrl.dispose();
    _fareMinCtrl.dispose();
    _fareMaxCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final strings = AppStrings.of(widget.lang);
    final from = _fromCtrl.text.trim();
    final to = _toCtrl.text.trim();
    final landmark = _landmarkCtrl.text.trim();

    if (from.isEmpty || to.isEmpty) {
      setState(() => _error = strings.enterFromAndToError);
      return;
    }

    final showTransport = _kind == PinKind.permanent ||
        _alertType != LiveAlertType.roadblockDetour;
    final showFare =
        _kind == PinKind.permanent || _alertType == LiveAlertType.fareSurge;
    final effectiveTransport =
        showTransport ? _transportType : TransportType.minibus;
    final fareMin = showFare ? int.tryParse(_fareMinCtrl.text.trim()) : null;
    final fareMax = showFare ? int.tryParse(_fareMaxCtrl.text.trim()) : null;
    final effectiveQueueStatus = _kind == PinKind.permanent
        ? _queueStatus
        : (_alertType == LiveAlertType.noTaxis
            ? QueueStatus.noTaxis
            : _alertType == LiveAlertType.longQueue
                ? QueueStatus.longQueue
                : _alertType == LiveAlertType.fastMoving
                    ? QueueStatus.moving
                    : null);
    final vias = _viaCtrls
        .map((c) => c.text.trim())
        .where((s) => s.isNotEmpty)
        .toList();
    final orderedStops = [from, ...vias, to];

    setState(() {
      _submitting = true;
      _error = null;
    });

    Future<({double lat, double lng})> resolveStopCoords(
      String place,
      double fallbackLat,
      double fallbackLng,
    ) async {
      final lower = place.toLowerCase();
      for (final hub in _detectedCity.hubs) {
        if (hub.name.toLowerCase() == lower ||
            hub.nameAm.toLowerCase() == lower ||
            hub.name.toLowerCase().contains(lower) ||
            lower.contains(hub.name.toLowerCase())) {
          return (lat: hub.lat, lng: hub.lng);
        }
      }
      try {
        final geo = await widget.apiClient.geocode(place);
        if (geo.isNotEmpty) {
          return (lat: geo.first.lat, lng: geo.first.lng);
        }
      } catch (_) {}
      return (lat: fallbackLat, lng: fallbackLng);
    }

    final firstRequestId = LocalCache.generateUuidV4();
    final firstPayload = <String, dynamic>{
      'kind': _kind.apiValue,
      'citySlug': _detectedCity.slug,
      'routeScope': effectiveTransport == TransportType.intercityBus
          ? 'intercity'
          : 'intracity',
      'lat': widget.lat,
      'lng': widget.lng,
      'location': {
        'type': 'Point',
        'coordinates': [widget.lng, widget.lat],
      },
      'fromPlace': orderedStops[0],
      'toPlace': orderedStops[1],
      'landmark': landmark,
      'transportType': effectiveTransport.apiValue,
      'fareMinEtb': fareMin,
      'fareMaxEtb': fareMax ?? fareMin,
      'timeWindows': ['morning', 'daytime', 'evening'],
      'wellLitNight': _kind == PinKind.permanent ? _wellLitNight : false,
      if (effectiveQueueStatus != null)
        'queueStatus': effectiveQueueStatus.apiValue,
      if (_kind == PinKind.liveAlert) 'alertType': _alertType.apiValue,
      'clientRequestId': firstRequestId,
    };

    try {
      final createdLegs = <PinModel>[];
      var currLat = widget.lat;
      var currLng = widget.lng;

      for (var i = 0; i < orderedStops.length - 1; i++) {
        if (i == 0) {
          final pin = await widget.apiClient.createPin(firstPayload);
          createdLegs.add(pin);
        } else {
          final nextCoords =
              await resolveStopCoords(orderedStops[i], currLat, currLng);
          currLat = nextCoords.lat;
          currLng = nextCoords.lng;
          final legPayload = <String, dynamic>{
            ...firstPayload,
            'lat': currLat,
            'lng': currLng,
            'location': {
              'type': 'Point',
              'coordinates': [currLng, currLat],
            },
            'fromPlace': orderedStops[i],
            'toPlace': orderedStops[i + 1],
            'clientRequestId': LocalCache.generateUuidV4(),
          };
          final pin = await widget.apiClient.createPin(legPayload);
          createdLegs.add(pin);
        }
      }

      widget.onSubmitted(
        createdLegs.first,
        false,
        createdLegs: createdLegs,
      );
      if (mounted) Navigator.of(context).pop();
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } on SocketException {
      await _queueOffline(firstRequestId, firstPayload);
    } catch (_) {
      await _queueOffline(firstRequestId, firstPayload);
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  Future<void> _queueOffline(
    String clientRequestId,
    Map<String, dynamic> payload,
  ) async {
    await widget.apiClient.cache.enqueueAction(
      QueuedAction(
        clientRequestId: clientRequestId,
        actionType: 'create_pin',
        payload: payload,
        createdAt: DateTime.now().toUtc(),
      ),
    );
    widget.onSubmitted(null, true);
    if (mounted) Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    final strings = AppStrings.of(widget.lang);
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final sheetBg = isDark ? GuzoPinColors.nightAsphalt : GuzoPinColors.sunlitChalk;
    final cardBg = isDark ? GuzoPinColors.nightSurface : GuzoPinColors.pureWhite;
    final borderColor = isDark ? GuzoPinColors.nightBorder : GuzoPinColors.borderSlate;
    final textColor = isDark ? GuzoPinColors.nightText : GuzoPinColors.asphaltInk;
    final mutedColor = isDark ? GuzoPinColors.nightMuted : GuzoPinColors.mutedInk;
    final mediaQuery = MediaQuery.of(context);
    final bottomInset = mediaQuery.viewInsets.bottom;
    final bottomSafe = mediaQuery.padding.bottom;
    final bottomPadding = bottomInset > 0 ? bottomInset : bottomSafe;

    final softCardBg = isDark
        ? const Color(0xFF1F2937).withOpacity(0.75)
        : const Color(0xFFF3F5F8);
    final primary = GuzoPinColors.minibusCobalt;

    return SafeArea(
      top: true,
      bottom: false,
      child: Container(
        decoration: BoxDecoration(
          color: sheetBg,
          borderRadius: const BorderRadius.vertical(top: Radius.circular(26)),
          border: Border.all(color: borderColor, width: 1),
        ),
        padding: EdgeInsets.fromLTRB(18, 10, 18, 18 + bottomPadding),
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Center(
                child: Container(
                  width: 40,
                  height: 4,
                  decoration: BoxDecoration(
                    color: mutedColor.withOpacity(0.4),
                    borderRadius: BorderRadius.circular(999),
                  ),
                ),
              ),
              const SizedBox(height: 14),
              // Row 1: Back button + City/Coords Pill (never squishes the title!)
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  PillBackButton(
                    onPressed: () => Navigator.of(context).pop(),
                  ),
                  Flexible(
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 10, vertical: 6),
                      decoration: BoxDecoration(
                        color: cardBg,
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(color: borderColor),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(Icons.map_outlined, size: 13, color: primary),
                          const SizedBox(width: 5),
                          Flexible(
                            child: Text(
                              '${_detectedCity.localizedName(widget.lang)} · ${widget.lat.toStringAsFixed(4)}, ${widget.lng.toStringAsFixed(4)}',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(
                                fontSize: 10.5,
                                fontWeight: FontWeight.w600,
                                color: mutedColor,
                                fontFeatures: GuzoPinTheme.tabularNums,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 14),
              // Row 2: Raised 3D-lit square pin icon tile + Title/Subtitle
              Row(
                crossAxisAlignment: CrossAxisAlignment.center,
                children: [
                  Container(
                    width: 46,
                    height: 46,
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        begin: Alignment.topLeft,
                        end: Alignment.bottomRight,
                        colors: isDark
                            ? [
                                const Color(0xFF1E293B),
                                const Color(0xFF0F172A),
                              ]
                            : [
                                Colors.white,
                                const Color(0xFFEFF6FF),
                              ],
                      ),
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(
                        color: isDark
                            ? Colors.white.withOpacity(0.14)
                            : primary.withOpacity(0.22),
                      ),
                      boxShadow: [
                        BoxShadow(
                          color: isDark
                              ? Colors.black.withOpacity(0.45)
                              : primary.withOpacity(0.12),
                          blurRadius: 12,
                          offset: const Offset(0, 4),
                        ),
                      ],
                    ),
                    child: Stack(
                      children: [
                        Positioned(
                          top: 1,
                          left: 6,
                          right: 6,
                          child: Container(
                            height: 1.5,
                            decoration: BoxDecoration(
                              color: Colors.white.withOpacity(isDark ? 0.22 : 0.9),
                              borderRadius: BorderRadius.circular(999),
                            ),
                          ),
                        ),
                        Center(
                          child: Icon(
                            Icons.location_on_rounded,
                            color: primary,
                            size: 24,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          strings.pinTransportSpot,
                          style: TextStyle(
                            fontSize: 18,
                            fontWeight: FontWeight.w700,
                            color: textColor,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          widget.lang == AppLang.am
                              ? 'ሌሎች ትራንስፖርት የት እንደሚያገኙ ያሳውቁ'
                              : 'Let others know where you find transportation',
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 12,
                            color: mutedColor,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 14),
              // Luminous Segmented Pill Mode Toggle: Standing Spot vs 90m Live Alert
              Container(
                padding: const EdgeInsets.all(4),
                decoration: BoxDecoration(
                  color: softCardBg,
                  borderRadius: BorderRadius.circular(999),
                  border: Border.all(color: borderColor),
                ),
                child: Row(
                  children: [
                    Expanded(
                      child: GestureDetector(
                        onTap: () => setState(() => _kind = PinKind.permanent),
                        child: AnimatedContainer(
                          duration: const Duration(milliseconds: 180),
                          padding: const EdgeInsets.symmetric(vertical: 10),
                          decoration: BoxDecoration(
                            gradient: _kind == PinKind.permanent
                                ? const LinearGradient(
                                    begin: Alignment.topCenter,
                                    end: Alignment.bottomCenter,
                                    colors: [
                                      Color(0xFF60A5FA),
                                      Color(0xFF2563EB),
                                    ],
                                  )
                                : null,
                            borderRadius: BorderRadius.circular(999),
                            boxShadow: _kind == PinKind.permanent
                                ? [
                                    BoxShadow(
                                      color: primary.withOpacity(isDark ? 0.42 : 0.28),
                                      blurRadius: 12,
                                      offset: const Offset(0, 3),
                                    ),
                                  ]
                                : null,
                          ),
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              Icon(
                                Icons.check_rounded,
                                size: 16,
                                color: _kind == PinKind.permanent
                                    ? Colors.white
                                    : mutedColor,
                              ),
                              const SizedBox(width: 6),
                              Text(
                                strings.standingSpot,
                                style: TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w700,
                                  color: _kind == PinKind.permanent
                                      ? Colors.white
                                      : textColor,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                    Expanded(
                      child: GestureDetector(
                        onTap: () => setState(() => _kind = PinKind.liveAlert),
                        child: AnimatedContainer(
                          duration: const Duration(milliseconds: 180),
                          padding: const EdgeInsets.symmetric(vertical: 10),
                          decoration: BoxDecoration(
                            gradient: _kind == PinKind.liveAlert
                                ? const LinearGradient(
                                    begin: Alignment.topCenter,
                                    end: Alignment.bottomCenter,
                                    colors: [
                                      Color(0xFFFBBF24),
                                      GuzoPinColors.anbessaAmber,
                                    ],
                                  )
                                : null,
                            borderRadius: BorderRadius.circular(999),
                            boxShadow: _kind == PinKind.liveAlert
                                ? [
                                    BoxShadow(
                                      color: GuzoPinColors.anbessaAmber
                                          .withOpacity(isDark ? 0.38 : 0.26),
                                      blurRadius: 12,
                                      offset: const Offset(0, 3),
                                    ),
                                  ]
                                : null,
                          ),
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              Icon(
                                Icons.bolt_rounded,
                                size: 16,
                                color: _kind == PinKind.liveAlert
                                    ? Colors.white
                                    : mutedColor,
                              ),
                              const SizedBox(width: 5),
                              Text(
                                strings.liveAlert90m,
                                style: TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w700,
                                  color: _kind == PinKind.liveAlert
                                      ? Colors.white
                                      : textColor,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              if (_kind == PinKind.liveAlert) ...[
                const SizedBox(height: 10),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: LiveAlertType.values.map((alert) {
                    final selected = _alertType == alert;
                    return ChoiceChip(
                      label: Text(strings.alertLabel(alert)),
                      selected: selected,
                      selectedColor: alert.color.withOpacity(0.16),
                      labelStyle: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        color: selected ? alert.color : textColor,
                      ),
                      side: BorderSide(
                        color: selected ? alert.color : borderColor,
                      ),
                      onSelected: (_) => setState(() => _alertType = alert),
                    );
                  }).toList(),
                ),
              ],
              const SizedBox(height: 12),
              // Compact 2-Column From & To Porcelain Cards (zero double borders)
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 12, vertical: 9),
                      decoration: BoxDecoration(
                        color: cardBg,
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(color: borderColor),
                      ),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.center,
                        children: [
                          Container(
                            width: 16,
                            height: 16,
                            decoration: BoxDecoration(
                              shape: BoxShape.circle,
                              border: Border.all(color: primary, width: 2.5),
                            ),
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Text(
                                  strings.fromLabel,
                                  style: TextStyle(
                                    fontSize: 11.5,
                                    fontWeight: FontWeight.w600,
                                    color: textColor,
                                  ),
                                ),
                                const SizedBox(height: 1),
                                PlaceAutocompleteField(
                                  controller: _fromCtrl,
                                  apiClient: widget.apiClient,
                                  activeCity: _detectedCity,
                                  lang: widget.lang,
                                  labelText: strings.fromLabel,
                                  hintText: 'e.g. Piassa',
                                  isDense: true,
                                  style: TextStyle(
                                    fontSize: 13,
                                    fontWeight: FontWeight.w500,
                                    color: textColor,
                                  ),
                                  decoration: InputDecoration(
                                    border: InputBorder.none,
                                    enabledBorder: InputBorder.none,
                                    focusedBorder: InputBorder.none,
                                    filled: false,
                                    isDense: true,
                                    contentPadding: EdgeInsets.zero,
                                    hintText: 'e.g. Piassa',
                                    hintStyle: TextStyle(
                                      fontSize: 12.5,
                                      color: mutedColor,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 12, vertical: 9),
                      decoration: BoxDecoration(
                        color: cardBg,
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(color: borderColor),
                      ),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.center,
                        children: [
                          Icon(
                            Icons.location_on_rounded,
                            size: 18,
                            color: primary,
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Text(
                                  strings.toLabel,
                                  style: TextStyle(
                                    fontSize: 11.5,
                                    fontWeight: FontWeight.w600,
                                    color: textColor,
                                  ),
                                ),
                                const SizedBox(height: 1),
                                PlaceAutocompleteField(
                                  controller: _toCtrl,
                                  apiClient: widget.apiClient,
                                  activeCity: _detectedCity,
                                  lang: widget.lang,
                                  labelText: strings.toLabel,
                                  hintText: 'e.g. Mexico',
                                  isDense: true,
                                  style: TextStyle(
                                    fontSize: 13,
                                    fontWeight: FontWeight.w500,
                                    color: textColor,
                                  ),
                                  decoration: InputDecoration(
                                    border: InputBorder.none,
                                    enabledBorder: InputBorder.none,
                                    focusedBorder: InputBorder.none,
                                    filled: false,
                                    isDense: true,
                                    contentPadding: EdgeInsets.zero,
                                    hintText: 'e.g. Mexico',
                                    hintStyle: TextStyle(
                                      fontSize: 12.5,
                                      color: mutedColor,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
              if (_viaCtrls.isNotEmpty) ...[
                const SizedBox(height: 8),
                ..._viaCtrls.asMap().entries.map((entry) {
                  final idx = entry.key;
                  final ctrl = entry.value;
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Expanded(
                          child: Container(
                            padding: const EdgeInsets.symmetric(
                                horizontal: 10, vertical: 6),
                            decoration: BoxDecoration(
                              color: cardBg,
                              borderRadius: BorderRadius.circular(14),
                              border: Border.all(color: borderColor),
                            ),
                            child: PlaceAutocompleteField(
                              controller: ctrl,
                              apiClient: widget.apiClient,
                              activeCity: _detectedCity,
                              lang: widget.lang,
                              labelText: widget.lang == AppLang.am
                                  ? 'መሸጋገሪያ ${idx + 1}'
                                  : 'Via stop ${idx + 1}',
                              hintText: 'Bole',
                              isDense: true,
                            ),
                          ),
                        ),
                        IconButton(
                          onPressed: () {
                            setState(() {
                              final removed = _viaCtrls.removeAt(idx);
                              removed.dispose();
                            });
                          },
                          icon: const Icon(Icons.close, size: 18),
                        ),
                      ],
                    ),
                  );
                }),
              ],
              if (_viaCtrls.length < 3)
                Align(
                  alignment: Alignment.centerLeft,
                  child: TextButton.icon(
                    onPressed: () => setState(
                      () => _viaCtrls.add(TextEditingController()),
                    ),
                    icon: Icon(Icons.swap_vert_rounded, size: 16, color: primary),
                    label: Text(
                      widget.lang == AppLang.am
                          ? 'መሸጋገሪያ ቦታ ጨምር (አማራጭ)'
                          : 'Add transfer stop (optional)',
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        color: primary,
                      ),
                    ),
                  ),
                ),
              // Landmark hint full-width rounded card (single clean border + trailing chevron)
              Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
                decoration: BoxDecoration(
                  color: cardBg,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: borderColor),
                ),
                child: Row(
                  children: [
                    Icon(
                      Icons.account_balance_outlined,
                      size: 18,
                      color: mutedColor,
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: TextField(
                        controller: _landmarkCtrl,
                        style: TextStyle(
                          fontSize: 13.5,
                          color: textColor,
                        ),
                        decoration: InputDecoration(
                          border: InputBorder.none,
                          enabledBorder: InputBorder.none,
                          focusedBorder: InputBorder.none,
                          filled: false,
                          isDense: true,
                          contentPadding:
                              const EdgeInsets.symmetric(vertical: 9),
                          hintText: strings.landmarkHint,
                          hintStyle: TextStyle(
                            fontSize: 13.5,
                            color: mutedColor,
                          ),
                        ),
                      ),
                    ),
                    Icon(
                      Icons.chevron_right_rounded,
                      size: 20,
                      color: mutedColor,
                    ),
                  ],
                ),
              ),
              if (_kind == PinKind.permanent ||
                  _alertType != LiveAlertType.roadblockDetour) ...[
                const SizedBox(height: 12),
                // Horizontal Vehicle Type Selector Cards with large 3D cutouts + Cobalt glow
                SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: Row(
                    children: TransportType.values.map((type) {
                      final selected = _transportType == type;
                      return Padding(
                        padding: const EdgeInsets.only(right: 8),
                        child: GestureDetector(
                          onTap: () => setState(() => _transportType = type),
                          child: AnimatedContainer(
                            duration: const Duration(milliseconds: 160),
                            padding: const EdgeInsets.symmetric(
                                horizontal: 12, vertical: 8),
                            decoration: BoxDecoration(
                              color: selected
                                  ? primary.withOpacity(isDark ? 0.18 : 0.10)
                                  : cardBg,
                              borderRadius: BorderRadius.circular(14),
                              border: Border.all(
                                color: selected ? primary : borderColor,
                                width: selected ? 1.5 : 1,
                              ),
                              boxShadow: selected
                                  ? [
                                      BoxShadow(
                                        color: primary.withOpacity(
                                            isDark ? 0.36 : 0.20),
                                        blurRadius: 12,
                                        offset: const Offset(0, 3),
                                      ),
                                    ]
                                  : null,
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Image.asset(
                                  'assets/transport/${type.apiValue}.png',
                                  width: 38,
                                  height: 28,
                                  fit: BoxFit.contain,
                                  errorBuilder: (_, __, ___) => Icon(
                                    transportModeIcon(type),
                                    size: 22,
                                    color: selected ? primary : mutedColor,
                                  ),
                                ),
                                const SizedBox(width: 8),
                                Text(
                                  strings.transportLabel(type),
                                  style: TextStyle(
                                    fontSize: 12.5,
                                    fontWeight: selected
                                        ? FontWeight.w700
                                        : FontWeight.w600,
                                    color: selected ? primary : textColor,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                      );
                    }).toList(),
                  ),
                ),
              ],
              if (_kind == PinKind.permanent ||
                  _alertType == LiveAlertType.fareSurge) ...[
                const SizedBox(height: 12),
                // 2-Column Min Fare & Max Fare Cards with stacked gold coins CustomPainter
                Row(
                  children: [
                    Expanded(
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                            horizontal: 12, vertical: 9),
                        decoration: BoxDecoration(
                          color: cardBg,
                          borderRadius: BorderRadius.circular(16),
                          border: Border.all(color: borderColor),
                        ),
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.center,
                          children: [
                            const _StackedGoldCoinsIcon(size: 22),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Text(
                                    strings.minFareEtb,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: TextStyle(
                                      fontSize: 11.5,
                                      fontWeight: FontWeight.w600,
                                      color: textColor,
                                    ),
                                  ),
                                  const SizedBox(height: 1),
                                  TextField(
                                    controller: _fareMinCtrl,
                                    keyboardType: TextInputType.number,
                                    style: TextStyle(
                                      fontSize: 13,
                                      fontWeight: FontWeight.w600,
                                      color: textColor,
                                      fontFeatures: GuzoPinTheme.tabularNums,
                                    ),
                                    decoration: InputDecoration(
                                      border: InputBorder.none,
                                      enabledBorder: InputBorder.none,
                                      focusedBorder: InputBorder.none,
                                      filled: false,
                                      isDense: true,
                                      contentPadding: EdgeInsets.zero,
                                      hintText: 'e.g. 10',
                                      hintStyle: TextStyle(
                                        fontSize: 12.5,
                                        color: mutedColor,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                            horizontal: 12, vertical: 9),
                        decoration: BoxDecoration(
                          color: cardBg,
                          borderRadius: BorderRadius.circular(16),
                          border: Border.all(color: borderColor),
                        ),
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.center,
                          children: [
                            const _StackedGoldCoinsIcon(size: 22),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Text(
                                    strings.maxFareEtb,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: TextStyle(
                                      fontSize: 11.5,
                                      fontWeight: FontWeight.w600,
                                      color: textColor,
                                    ),
                                  ),
                                  const SizedBox(height: 1),
                                  TextField(
                                    controller: _fareMaxCtrl,
                                    keyboardType: TextInputType.number,
                                    style: TextStyle(
                                      fontSize: 13,
                                      fontWeight: FontWeight.w600,
                                      color: textColor,
                                      fontFeatures: GuzoPinTheme.tabularNums,
                                    ),
                                    decoration: InputDecoration(
                                      border: InputBorder.none,
                                      enabledBorder: InputBorder.none,
                                      focusedBorder: InputBorder.none,
                                      filled: false,
                                      isDense: true,
                                      contentPadding: EdgeInsets.zero,
                                      hintText: 'e.g. 50',
                                      hintStyle: TextStyle(
                                        fontSize: 12.5,
                                        color: mutedColor,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
              ],
              if (_kind == PinKind.permanent) ...[
                const SizedBox(height: 14),
                Row(
                  children: [
                    Icon(Icons.groups_outlined, size: 16, color: primary),
                    const SizedBox(width: 6),
                    Text(
                      strings.queueMeterTitle,
                      style: TextStyle(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w700,
                        color: textColor,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                // 2x2 Queue Status Grid
                GridView.count(
                  crossAxisCount: 2,
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  mainAxisSpacing: 8,
                  crossAxisSpacing: 8,
                  childAspectRatio: 3.4,
                  children: QueueStatus.values.map((status) {
                    final selected = _queueStatus == status;
                    final icon = switch (status) {
                      QueueStatus.noLine => Icons.not_interested_outlined,
                      QueueStatus.moving => Icons.directions_walk_rounded,
                      QueueStatus.longQueue => Icons.schedule_outlined,
                      QueueStatus.noTaxis => Icons.directions_car_outlined,
                    };
                    return GestureDetector(
                      onTap: () => setState(() {
                        _queueStatus = selected ? null : status;
                      }),
                      child: AnimatedContainer(
                        duration: const Duration(milliseconds: 160),
                        padding: const EdgeInsets.symmetric(horizontal: 12),
                        decoration: BoxDecoration(
                          color: selected
                              ? status.color.withOpacity(0.15)
                              : cardBg,
                          borderRadius: BorderRadius.circular(16),
                          border: Border.all(
                            color: selected ? status.color : borderColor,
                          ),
                        ),
                        child: Row(
                          children: [
                            Icon(
                              icon,
                              size: 16,
                              color: selected ? status.color : mutedColor,
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                strings.queueStatusLabel(status),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w600,
                                  color: selected ? status.color : textColor,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    );
                  }).toList(),
                ),
                const SizedBox(height: 12),
                // Well-lit at night rounded toggle card
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
                  decoration: BoxDecoration(
                    color: cardBg,
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(color: borderColor),
                  ),
                  child: Row(
                    children: [
                      Icon(Icons.nightlight_round, size: 20, color: mutedColor),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              strings.wellLitAtNight,
                              style: TextStyle(
                                fontSize: 13.5,
                                fontWeight: FontWeight.w600,
                                color: textColor,
                              ),
                            ),
                            Text(
                              widget.lang == AppLang.am
                                  ? 'ለተሳፋሪዎች የበለጠ ደህንነቱ የተጠበቀ'
                                  : 'Safer for passengers',
                              style: TextStyle(
                                fontSize: 11,
                                color: mutedColor,
                              ),
                            ),
                          ],
                        ),
                      ),
                      Switch.adaptive(
                        value: _wellLitNight,
                        activeColor: primary,
                        onChanged: (v) => setState(() => _wellLitNight = v),
                      ),
                    ],
                  ),
                ),
              ],
              if (_error != null) ...[
                const SizedBox(height: 8),
                Text(
                  _error!,
                  style: const TextStyle(
                    color: GuzoPinColors.signalCrimson,
                    fontSize: 13,
                    fontWeight: FontWeight.w500,
                  ),
                ),
              ],
              const SizedBox(height: 14),
              // Full-width Luminous Pill CTA
              Container(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                    colors: _kind == PinKind.liveAlert
                        ? const [
                            Color(0xFFFBBF24),
                            GuzoPinColors.anbessaAmber,
                          ]
                        : const [
                            Color(0xFF60A5FA),
                            Color(0xFF2563EB),
                          ],
                  ),
                  borderRadius: BorderRadius.circular(999),
                  boxShadow: [
                    BoxShadow(
                      color: (_kind == PinKind.liveAlert
                              ? GuzoPinColors.anbessaAmber
                              : primary)
                          .withOpacity(isDark ? 0.36 : 0.25),
                      blurRadius: 16,
                      offset: const Offset(0, 5),
                    ),
                  ],
                ),
                child: Material(
                  color: Colors.transparent,
                  child: InkWell(
                    onTap: _submitting ? null : _submit,
                    customBorder: const StadiumBorder(),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(vertical: 15),
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          if (_submitting)
                            const SizedBox(
                              width: 16,
                              height: 16,
                              child: CircularProgressIndicator(
                                strokeWidth: 2,
                                color: GuzoPinColors.pureWhite,
                              ),
                            )
                          else
                            const Icon(
                              Icons.location_on_rounded,
                              size: 18,
                              color: GuzoPinColors.pureWhite,
                            ),
                          const SizedBox(width: 8),
                          Text(
                            _kind == PinKind.liveAlert
                                ? strings.postLiveAlert
                                : strings.publishStandingSpot,
                            style: const TextStyle(
                              fontSize: 15,
                              fontWeight: FontWeight.w700,
                              color: GuzoPinColors.pureWhite,
                            ),
                          ),
                        ],
                      ),
                    ),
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

class _StackedGoldCoinsIcon extends StatelessWidget {
  final double size;

  const _StackedGoldCoinsIcon({this.size = 22});

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: size,
      height: size,
      child: CustomPaint(
        painter: _StackedGoldCoinsPainter(),
      ),
    );
  }
}

class _StackedGoldCoinsPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;
    final cx = w * 0.5;
    final rx = w * 0.40;
    final ry = h * 0.14;

    void drawCoin(double topY) {
      final rimRect = Rect.fromCenter(
        center: Offset(cx, topY + ry),
        width: rx * 2,
        height: ry * 2,
      );
      final bodyRect = Rect.fromLTWH(
        cx - rx,
        topY,
        rx * 2,
        ry * 1.4,
      );

      final sidePaint = Paint()
        ..shader = const LinearGradient(
          colors: [Color(0xFFB45309), Color(0xFFF59E0B), Color(0xFF92400E)],
        ).createShader(bodyRect);
      canvas.drawRRect(
        RRect.fromRectAndRadius(bodyRect, Radius.circular(ry)),
        sidePaint,
      );

      final topFace = Rect.fromCenter(
        center: Offset(cx, topY),
        width: rx * 2,
        height: ry * 1.85,
      );
      final topPaint = Paint()
        ..shader = const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Color(0xFFFEF08A), Color(0xFFF59E0B)],
        ).createShader(topFace);
      canvas.drawOval(topFace, topPaint);

      final strokePaint = Paint()
        ..color = const Color(0xFF92400E).withOpacity(0.55)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 0.8;
      canvas.drawOval(topFace, strokePaint);
      // Keep rimRect referenced cleanly for bottom arc highlight
      canvas.drawArc(rimRect, 0.2, 2.74, false, strokePaint);
    }

    drawCoin(h * 0.72);
    drawCoin(h * 0.49);
    drawCoin(h * 0.26);
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
