import 'dart:io';

import 'package:flutter/material.dart';

import '../l10n/app_strings.dart';
import '../models/ethiopian_cities.dart';
import '../models/guzopin_models.dart';
import '../services/api_client.dart';
import '../storage/local_cache.dart';
import '../theme/guzopin_theme.dart';
import 'place_autocomplete_field.dart';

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

    return SafeArea(
      top: true,
      bottom: false,
      child: Container(
        decoration: BoxDecoration(
          color: sheetBg,
          borderRadius: const BorderRadius.vertical(top: Radius.circular(18)),
          border: Border.all(color: borderColor, width: 1),
        ),
        padding: EdgeInsets.fromLTRB(18, 12, 18, 18 + bottomPadding),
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
            const SizedBox(height: 12),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  strings.pinTransportSpot,
                  style: TextStyle(
                    fontSize: 18,
                    fontWeight: FontWeight.w700,
                    color: textColor,
                  ),
                ),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                  decoration: BoxDecoration(
                    color: cardBg,
                    borderRadius: BorderRadius.circular(8),
                    border: Border.all(color: borderColor),
                  ),
                  child: Text(
                    '${_detectedCity.localizedName(widget.lang)} · ${widget.lat.toStringAsFixed(4)}, ${widget.lng.toStringAsFixed(4)}',
                    style: TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w600,
                      color: mutedColor,
                      fontFeatures: GuzoPinTheme.tabularNums,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            SegmentedButton<PinKind>(
              segments: [
                ButtonSegment(
                  value: PinKind.permanent,
                  label: Text(strings.standingSpot),
                  icon: const Icon(Icons.location_on_outlined, size: 16),
                ),
                ButtonSegment(
                  value: PinKind.liveAlert,
                  label: Text(strings.liveAlert90m),
                  icon: const Icon(Icons.bolt_outlined, size: 16),
                ),
              ],
              selected: {_kind},
              onSelectionChanged: (set) => setState(() => _kind = set.first),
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
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: PlaceAutocompleteField(
                    controller: _fromCtrl,
                    apiClient: widget.apiClient,
                    activeCity: _detectedCity,
                    lang: widget.lang,
                    labelText: strings.fromLabel,
                    hintText: 'Megenagna',
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: PlaceAutocompleteField(
                    controller: _toCtrl,
                    apiClient: widget.apiClient,
                    activeCity: _detectedCity,
                    lang: widget.lang,
                    labelText: strings.toLabel,
                    hintText: 'Bole',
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
                  icon: const Icon(Icons.add_road_rounded, size: 16),
                  label: Text(
                    widget.lang == AppLang.am
                        ? 'መሸጋገሪያ ቦታ ጨምር (>2 መስመር)'
                        : 'Add transfer stop (>2 route)',
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
              ),
            const SizedBox(height: 10),
            TextField(
              controller: _landmarkCtrl,
              decoration: InputDecoration(
                labelText: strings.landmarkHint,
                hintText: 'Behind Total gas station, next to CBE',
              ),
            ),
            if (_kind == PinKind.permanent ||
                _alertType != LiveAlertType.roadblockDetour) ...[
              const SizedBox(height: 10),
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  children: TransportType.values.map((type) {
                    final selected = _transportType == type;
                    return Padding(
                      padding: const EdgeInsets.only(right: 6),
                      child: ChoiceChip(
                        avatar: Image.asset(
                          'assets/transport/${type.apiValue}.png',
                          width: 20,
                          height: 20,
                          fit: BoxFit.contain,
                          errorBuilder: (_, __, ___) => Icon(
                            Icons.local_taxi_outlined,
                            size: 16,
                            color: selected
                                ? GuzoPinColors.minibusCobalt
                                : textColor,
                          ),
                        ),
                        label: Text(strings.transportLabel(type)),
                        selected: selected,
                        selectedColor:
                            GuzoPinColors.minibusCobalt.withOpacity(0.14),
                        labelStyle: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                          color: selected
                              ? GuzoPinColors.minibusCobalt
                              : textColor,
                        ),
                        side: BorderSide(
                          color: selected
                              ? GuzoPinColors.minibusCobalt
                              : borderColor,
                        ),
                        onSelected: (_) =>
                            setState(() => _transportType = type),
                      ),
                    );
                  }).toList(),
                ),
              ),
            ],
            if (_kind == PinKind.permanent ||
                _alertType == LiveAlertType.fareSurge) ...[
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _fareMinCtrl,
                      keyboardType: TextInputType.number,
                      decoration: InputDecoration(
                        labelText: strings.minFareEtb,
                        hintText: '15',
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: TextField(
                      controller: _fareMaxCtrl,
                      keyboardType: TextInputType.number,
                      decoration: InputDecoration(
                        labelText: strings.maxFareEtb,
                        hintText: '25',
                      ),
                    ),
                  ),
                ],
              ),
            ],
            if (_kind == PinKind.permanent) ...[
              const SizedBox(height: 10),
              Text(
                strings.queueMeterTitle,
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w700,
                  color: mutedColor,
                ),
              ),
              const SizedBox(height: 6),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: QueueStatus.values.map((status) {
                  final selected = _queueStatus == status;
                  return ChoiceChip(
                    label: Text(strings.queueStatusLabel(status)),
                    selected: selected,
                    selectedColor: status.color.withOpacity(0.15),
                    labelStyle: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                      color: selected ? status.color : textColor,
                    ),
                    side: BorderSide(
                      color: selected ? status.color : borderColor,
                    ),
                    onSelected: (_) => setState(() {
                      _queueStatus = selected ? null : status;
                    }),
                  );
                }).toList(),
              ),
              const SizedBox(height: 6),
              SwitchListTile.adaptive(
                contentPadding: EdgeInsets.zero,
                title: Text(
                  strings.wellLitAtNight,
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w600,
                    color: textColor,
                  ),
                ),
                value: _wellLitNight,
                onChanged: (v) => setState(() => _wellLitNight = v),
              ),
            ],
            if (_error != null) ...[
              const SizedBox(height: 6),
              Text(
                _error!,
                style: const TextStyle(
                  color: GuzoPinColors.signalCrimson,
                  fontSize: 13,
                  fontWeight: FontWeight.w500,
                ),
              ),
            ],
            const SizedBox(height: 10),
            ElevatedButton(
              onPressed: _submitting ? null : _submit,
              style: ElevatedButton.styleFrom(
                backgroundColor: GuzoPinColors.minibusCobalt,
                foregroundColor: GuzoPinColors.pureWhite,
                elevation: 0,
                padding: const EdgeInsets.symmetric(vertical: 14),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(10),
                ),
              ),
              child: _submitting
                  ? const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(
                        strokeWidth: 2,
                        color: GuzoPinColors.pureWhite,
                      ),
                    )
                  : Text(
                      _kind == PinKind.liveAlert
                          ? strings.postLiveAlert
                          : strings.publishStandingSpot,
                      style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w700,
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
