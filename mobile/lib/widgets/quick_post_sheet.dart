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
                              '${_detectedCity.localizedName(widget.lang)} · ${widget.lat.toStringAsFixed(3)}, ${widget.lng.toStringAsFixed(3)}',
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
              // Row 2: Pin icon badge + full-width Title/Subtitle
              Row(
                crossAxisAlignment: CrossAxisAlignment.center,
                children: [
                  Container(
                    width: 46,
                    height: 46,
                    decoration: BoxDecoration(
                      color: primary.withOpacity(0.14),
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(color: primary.withOpacity(0.3)),
                    ),
                    child: Icon(
                      Icons.location_on_rounded,
                      color: primary,
                      size: 24,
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
              // Segmented Pill Mode Toggle: Standing Spot vs 90m Live Alert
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
                            color: _kind == PinKind.permanent
                                ? primary
                                : Colors.transparent,
                            borderRadius: BorderRadius.circular(999),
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
                            color: _kind == PinKind.liveAlert
                                ? GuzoPinColors.anbessaAmber
                                : Colors.transparent,
                            borderRadius: BorderRadius.circular(999),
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
              // 2-Column From & To Rounded Cards (single clean border)
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 12, vertical: 4),
                      decoration: BoxDecoration(
                        color: cardBg,
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(color: borderColor),
                      ),
                      child: PlaceAutocompleteField(
                        controller: _fromCtrl,
                        apiClient: widget.apiClient,
                        activeCity: _detectedCity,
                        lang: widget.lang,
                        labelText: strings.fromLabel,
                        hintText: 'e.g. Piassa',
                        isDense: true,
                        decoration: InputDecoration(
                          border: InputBorder.none,
                          enabledBorder: InputBorder.none,
                          focusedBorder: InputBorder.none,
                          filled: false,
                          isDense: true,
                          contentPadding:
                              const EdgeInsets.symmetric(vertical: 4),
                          labelText: strings.fromLabel,
                          hintText: 'e.g. Piassa',
                          prefixIcon: Icon(
                            Icons.radio_button_checked,
                            size: 16,
                            color: primary,
                          ),
                          prefixIconConstraints: const BoxConstraints(
                            minWidth: 26,
                            minHeight: 26,
                          ),
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 12, vertical: 4),
                      decoration: BoxDecoration(
                        color: cardBg,
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(color: borderColor),
                      ),
                      child: PlaceAutocompleteField(
                        controller: _toCtrl,
                        apiClient: widget.apiClient,
                        activeCity: _detectedCity,
                        lang: widget.lang,
                        labelText: strings.toLabel,
                        hintText: 'e.g. Mexico',
                        isDense: true,
                        decoration: InputDecoration(
                          border: InputBorder.none,
                          enabledBorder: InputBorder.none,
                          focusedBorder: InputBorder.none,
                          filled: false,
                          isDense: true,
                          contentPadding:
                              const EdgeInsets.symmetric(vertical: 4),
                          labelText: strings.toLabel,
                          hintText: 'e.g. Mexico',
                          prefixIcon: Icon(
                            Icons.location_on_rounded,
                            size: 16,
                            color: primary,
                          ),
                          prefixIconConstraints: const BoxConstraints(
                            minWidth: 26,
                            minHeight: 26,
                          ),
                        ),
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
              // Landmark hint full-width rounded card (single clean border)
              Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
                decoration: BoxDecoration(
                  color: cardBg,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: borderColor),
                ),
                child: TextField(
                  controller: _landmarkCtrl,
                  decoration: InputDecoration(
                    border: InputBorder.none,
                    enabledBorder: InputBorder.none,
                    focusedBorder: InputBorder.none,
                    filled: false,
                    icon: Icon(
                      Icons.account_balance_outlined,
                      size: 18,
                      color: mutedColor,
                    ),
                    labelText: strings.landmarkHint,
                    hintText: 'Behind Total gas station, next to CBE',
                  ),
                ),
              ),
              if (_kind == PinKind.permanent ||
                  _alertType != LiveAlertType.roadblockDetour) ...[
                const SizedBox(height: 12),
                // Horizontal Vehicle Type Selector Pills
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
                                horizontal: 12, vertical: 9),
                            decoration: BoxDecoration(
                              color: selected
                                  ? primary.withOpacity(0.14)
                                  : cardBg,
                              borderRadius: BorderRadius.circular(14),
                              border: Border.all(
                                color: selected ? primary : borderColor,
                                width: selected ? 1.5 : 1,
                              ),
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Image.asset(
                                  'assets/transport/${type.apiValue}.png',
                                  width: 24,
                                  height: 24,
                                  fit: BoxFit.contain,
                                  errorBuilder: (_, __, ___) => Icon(
                                    transportModeIcon(type),
                                    size: 18,
                                    color: selected ? primary : mutedColor,
                                  ),
                                ),
                                const SizedBox(width: 8),
                                Text(
                                  strings.transportLabel(type),
                                  style: TextStyle(
                                    fontSize: 12.5,
                                    fontWeight: FontWeight.w600,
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
                // 2-Column Min Fare & Max Fare Rounded Cards
                Row(
                  children: [
                    Expanded(
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                            horizontal: 12, vertical: 4),
                        decoration: BoxDecoration(
                          color: cardBg,
                          borderRadius: BorderRadius.circular(16),
                          border: Border.all(color: borderColor),
                        ),
                        child: TextField(
                          controller: _fareMinCtrl,
                          keyboardType: TextInputType.number,
                          decoration: InputDecoration(
                            border: InputBorder.none,
                            enabledBorder: InputBorder.none,
                            focusedBorder: InputBorder.none,
                            filled: false,
                            icon: const Icon(
                              Icons.monetization_on_outlined,
                              size: 18,
                              color: GuzoPinColors.anbessaAmber,
                            ),
                            labelText: strings.minFareEtb,
                            hintText: '10',
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                            horizontal: 12, vertical: 4),
                        decoration: BoxDecoration(
                          color: cardBg,
                          borderRadius: BorderRadius.circular(16),
                          border: Border.all(color: borderColor),
                        ),
                        child: TextField(
                          controller: _fareMaxCtrl,
                          keyboardType: TextInputType.number,
                          decoration: InputDecoration(
                            border: InputBorder.none,
                            enabledBorder: InputBorder.none,
                            focusedBorder: InputBorder.none,
                            filled: false,
                            icon: const Icon(
                              Icons.monetization_on_outlined,
                              size: 18,
                              color: GuzoPinColors.anbessaAmber,
                            ),
                            labelText: strings.maxFareEtb,
                            hintText: '50',
                          ),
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
                          borderRadius: BorderRadius.circular(999),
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
              // Full-width Pill CTA
              ElevatedButton.icon(
                onPressed: _submitting ? null : _submit,
                icon: _submitting
                    ? const SizedBox(
                        width: 16,
                        height: 16,
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                          color: GuzoPinColors.pureWhite,
                        ),
                      )
                    : const Icon(Icons.location_on_rounded, size: 18),
                label: Text(
                  _kind == PinKind.liveAlert
                      ? strings.postLiveAlert
                      : strings.publishStandingSpot,
                  style: const TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                style: ElevatedButton.styleFrom(
                  backgroundColor: _kind == PinKind.liveAlert
                      ? GuzoPinColors.anbessaAmber
                      : primary,
                  foregroundColor: GuzoPinColors.pureWhite,
                  elevation: 0,
                  padding: const EdgeInsets.symmetric(vertical: 15),
                  shape: const StadiumBorder(),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
