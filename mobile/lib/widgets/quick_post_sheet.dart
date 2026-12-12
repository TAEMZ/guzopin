import 'dart:io';

import 'package:flutter/material.dart';

import '../l10n/app_strings.dart';
import '../models/ethiopian_cities.dart';
import '../models/guzopin_models.dart';
import '../services/api_client.dart';
import '../storage/local_cache.dart';
import '../theme/guzopin_theme.dart';

class QuickPostSheet extends StatefulWidget {
  final GuzoPinApiClient apiClient;
  final double lat;
  final double lng;
  final String? citySlug;
  final AppLang lang;
  final void Function(PinModel? createdPin, bool queuedOffline) onSubmitted;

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
  final _toCtrl = TextEditingController();
  final _landmarkCtrl = TextEditingController();
  final _customTagCtrl = TextEditingController();
  final _fareMinCtrl = TextEditingController();
  final _fareMaxCtrl = TextEditingController();

  static const List<String> _presetLandmarkTags = [
    'Gas Station',
    'CBE Bank',
    'Roundabout',
    'Traffic Light',
    'Overpass',
    'Market',
  ];

  late EthiopianCity _detectedCity;
  PinKind _kind = PinKind.permanent;
  TransportType _transportType = TransportType.minibus;
  LiveAlertType _alertType = LiveAlertType.longQueue;
  QueueStatus? _queueStatus;
  WeatherTag _weatherTag = WeatherTag.normal;
  final List<String> _selectedLandmarkTags = [];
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
    _toCtrl.dispose();
    _landmarkCtrl.dispose();
    _customTagCtrl.dispose();
    _fareMinCtrl.dispose();
    _fareMaxCtrl.dispose();
    super.dispose();
  }

  void _addCustomTag() {
    final tag = _customTagCtrl.text.trim();
    if (tag.isEmpty) return;
    if (!_selectedLandmarkTags.contains(tag)) {
      setState(() {
        _selectedLandmarkTags.add(tag);
        _customTagCtrl.clear();
      });
    } else {
      _customTagCtrl.clear();
    }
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

    final fareMin = int.tryParse(_fareMinCtrl.text.trim());
    final fareMax = int.tryParse(_fareMaxCtrl.text.trim());
    final clientRequestId = LocalCache.generateUuidV4();

    final payload = <String, dynamic>{
      'kind': _kind.apiValue,
      'citySlug': _detectedCity.slug,
      'routeScope': _transportType == TransportType.intercityBus
          ? 'intercity'
          : 'intracity',
      'lat': widget.lat,
      'lng': widget.lng,
      'location': {
        'type': 'Point',
        'coordinates': [widget.lng, widget.lat],
      },
      'fromPlace': from,
      'toPlace': to,
      'landmark': landmark,
      'transportType': _transportType.apiValue,
      'fareMinEtb': fareMin,
      'fareMaxEtb': fareMax ?? fareMin,
      'timeWindows': ['morning', 'daytime', 'evening'],
      'wellLitNight': _wellLitNight,
      'weatherTag': _weatherTag.apiValue,
      if (_queueStatus != null) 'queueStatus': _queueStatus!.apiValue,
      if (_selectedLandmarkTags.isNotEmpty)
        'landmarkTags': List<String>.from(_selectedLandmarkTags),
      if (_kind == PinKind.liveAlert) 'alertType': _alertType.apiValue,
      'clientRequestId': clientRequestId,
    };

    setState(() {
      _submitting = true;
      _error = null;
    });

    try {
      final pin = await widget.apiClient.createPin(payload);
      widget.onSubmitted(pin, false);
      if (mounted) Navigator.of(context).pop();
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } on SocketException {
      await _queueOffline(clientRequestId, payload);
    } catch (_) {
      await _queueOffline(clientRequestId, payload);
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
              children: [
                Expanded(
                  child: TextField(
                    controller: _fromCtrl,
                    decoration: InputDecoration(
                      labelText: strings.fromLabel,
                      hintText: 'Megenagna',
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: TextField(
                    controller: _toCtrl,
                    decoration: InputDecoration(
                      labelText: strings.toLabel,
                      hintText: 'Bole',
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            TextField(
              controller: _landmarkCtrl,
              decoration: InputDecoration(
                labelText: strings.landmarkHint,
                hintText: 'Behind Total gas station, next to CBE',
              ),
            ),
            const SizedBox(height: 10),
            SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(
                children: TransportType.values.map((type) {
                  final selected = _transportType == type;
                  return Padding(
                    padding: const EdgeInsets.only(right: 6),
                    child: ChoiceChip(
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
                      onSelected: (_) => setState(() => _transportType = type),
                    ),
                  );
                }).toList(),
              ),
            ),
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
            const SizedBox(height: 10),
            Text(
              strings.weatherConditionLabel,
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
              children: WeatherTag.values.map((tag) {
                final selected = _weatherTag == tag;
                return ChoiceChip(
                  label: Text(strings.weatherTagLabel(tag)),
                  selected: selected,
                  selectedColor: const Color(0xFF3B82F6).withOpacity(0.15),
                  labelStyle: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    color: selected ? const Color(0xFF2563EB) : textColor,
                  ),
                  side: BorderSide(
                    color: selected ? const Color(0xFF3B82F6) : borderColor,
                  ),
                  onSelected: (_) => setState(() => _weatherTag = tag),
                );
              }).toList(),
            ),
            const SizedBox(height: 10),
            Text(
              strings.landmarkTagsLabel,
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
              children: {
                ..._presetLandmarkTags,
                ..._selectedLandmarkTags,
              }.map((tag) {
                final selected = _selectedLandmarkTags.contains(tag);
                return FilterChip(
                  label: Text(tag),
                  selected: selected,
                  selectedColor: const Color(0xFF60A5FA).withOpacity(0.18),
                  labelStyle: TextStyle(
                    fontSize: 11.5,
                    fontWeight: FontWeight.w600,
                    color: selected ? const Color(0xFF2563EB) : textColor,
                  ),
                  side: BorderSide(
                    color: selected ? const Color(0xFF3B82F6) : borderColor,
                  ),
                  onSelected: (on) {
                    setState(() {
                      if (on) {
                        if (!_selectedLandmarkTags.contains(tag)) {
                          _selectedLandmarkTags.add(tag);
                        }
                      } else {
                        _selectedLandmarkTags.remove(tag);
                      }
                    });
                  },
                );
              }).toList(),
            ),
            const SizedBox(height: 6),
            Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _customTagCtrl,
                    textInputAction: TextInputAction.done,
                    onSubmitted: (_) => _addCustomTag(),
                    decoration: InputDecoration(
                      hintText: strings.landmarkTagHint,
                      isDense: true,
                    ),
                  ),
                ),
                const SizedBox(width: 6),
                IconButton(
                  onPressed: _addCustomTag,
                  icon: const Icon(Icons.add_circle_outline),
                  color: const Color(0xFF2563EB),
                ),
              ],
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
