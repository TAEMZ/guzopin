import 'dart:async';
import 'dart:io';
import 'dart:ui';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:geolocator/geolocator.dart';
import 'package:latlong2/latlong.dart' hide Path;

import '../l10n/app_strings.dart';
import '../models/ethiopian_cities.dart';
import '../models/guzopin_models.dart';
import '../services/api_client.dart';
import '../services/notification_service.dart';
import '../storage/local_cache.dart';
import '../theme/guzopin_theme.dart';
import '../utils/ethiopian_calendar.dart';
import '../widgets/ai_assistant_sheet.dart';
import '../widgets/animated_top_notice.dart';
import '../widgets/feature_tour_overlay.dart';
import '../widgets/pill_back_button.dart';
import '../widgets/pin_detail_sheet.dart';
import '../widgets/place_autocomplete_field.dart';
import '../widgets/profile_onboarding_dialog.dart';
import '../widgets/quick_post_sheet.dart';
import '../widgets/route_connector.dart';
import '../widgets/user_avatar.dart';
import 'chat_screen.dart';
import 'notifications_screen.dart';

class MapHomeScreen extends StatefulWidget {
  final GuzoPinApiClient apiClient;
  final NotificationPollingService notificationService;
  final AppLang lang;
  final ThemeMode themeMode;
  final bool ethCalendarEnabled;
  final ValueChanged<AppLang>? onLangChanged;
  final ValueChanged<ThemeMode>? onThemeModeChanged;
  final ValueChanged<bool>? onEthCalendarChanged;

  const MapHomeScreen({
    super.key,
    required this.apiClient,
    required this.notificationService,
    this.lang = AppLang.en,
    this.themeMode = ThemeMode.light,
    this.ethCalendarEnabled = true,
    this.onLangChanged,
    this.onThemeModeChanged,
    this.onEthCalendarChanged,
  });

  @override
  State<MapHomeScreen> createState() => _MapHomeScreenState();
}

class _MapHomeScreenState extends State<MapHomeScreen> {
  final MapController _mapController = MapController();
  final DraggableScrollableController _sheetController =
      DraggableScrollableController();
  final TextEditingController _fromCtrl = TextEditingController();
  final TextEditingController _toCtrl = TextEditingController();

  List<EthiopianCity> _cities = ethiopianCities;
  late EthiopianCity _activeCity;
  late LatLng _center;
  Position? _gpsPosition;
  bool _pinHereDismissed = false;

  TransportType? _selectedTransport;
  List<PinModel> _pins = const [];
  List<List<PinModel>> _cachedPinGroups = const [];
  List<PinModel>? _cachedPinGroupsSource;
  String? _cachedPinGroupsSelectedId;
  final Map<String, List<PinModel>> _areaPinsCache = {};
  List<TransferHub> _transferHubs = const [];
  List<TransferRouteModel> _transferRoutes = const [];
  List<MultiLegRouteModel> _multiLegRoutes = const [];
  List<RouteLegGeometry> _activeRouteLegs = const [];
  int _activeRouteDistanceMeters = 0;
  int _activeRouteDurationSeconds = 0;
  List<({String label, LatLng point})> _routeStops = const [];
  List<SavedCommuteModel> _savedCommutes = const [];
  List<NotificationModel> _notifications = const [];

  bool _isOffline = false;
  bool _loading = false;
  bool _useSatelliteLayer = false;
  bool _showTour = false;
  LatLng? _lastQueriedCenter;
  LatLng? _movedCenter;
  double _sheetFraction = 0.28;
  String? _selectedPinId;
  DateTime? _cachedAt;
  int _pendingQueueCount = 0;
  String? _username;
  Set<String> _followedUsers = {};
  Set<String> _followedRoutes = {};
  ({String name, double distanceMeters, LatLng point})?
      _nearestTerminalTooltip;
  TopNoticeData? _topNotice;
  Timer? _topNoticeTimer;

  @override
  void initState() {
    super.initState();
    final cache = widget.apiClient.cache;
    _username = cache.getAuthCredentials().username;
    _pendingQueueCount = cache.getPendingQueue().length;
    _pinHereDismissed = cache.getPinHerePromptDismissed();
    _showTour = !cache.isTourSeen();
    _activeCity = cityBySlug(cache.getSelectedCitySlug());
    _center = LatLng(_activeCity.lat, _activeCity.lng);

    widget.notificationService.onNotificationsUpdated = (items) {
      if (mounted) {
        setState(() => _notifications = items);
      }
    };
    widget.notificationService.onNewNotificationArrived = (item) {
      if (!mounted) return;
      _showTopNotice(
        title: item.title,
        body: item.body,
        username: item.fromUsername,
        icon: Icons.notifications_active_rounded,
        accentColor: GuzoPinColors.minibusCobalt,
        onTap: () {
          Navigator.of(context).push(
            MaterialPageRoute<void>(
              builder: (_) => NotificationsScreen(
                apiClient: widget.apiClient,
                initialNotifications: _notifications,
                lang: widget.lang,
              ),
            ),
          );
        },
      );
    };

    _sheetController.addListener(_onSheetChanged);
    _bootstrap();
  }

  void _showTopNotice({
    required String title,
    String? body,
    String? username,
    IconData icon = Icons.notifications_active_rounded,
    Color accentColor = GuzoPinColors.minibusCobalt,
    VoidCallback? onTap,
    Duration duration = const Duration(seconds: 4),
  }) {
    if (!mounted) return;
    _topNoticeTimer?.cancel();
    setState(() {
      _topNotice = TopNoticeData(
        id: '${DateTime.now().microsecondsSinceEpoch}',
        title: title,
        body: body,
        username: username,
        icon: icon,
        accentColor: accentColor,
        onTap: onTap,
      );
    });
    _topNoticeTimer = Timer(duration, _dismissTopNotice);
  }

  void _dismissTopNotice() {
    _topNoticeTimer?.cancel();
    if (mounted && _topNotice != null) {
      setState(() => _topNotice = null);
    }
  }

  void _onSheetChanged() {
    if (!_sheetController.isAttached || !mounted) return;
    final next = _sheetController.size.clamp(0.14, 0.72);
    if ((next - _sheetFraction).abs() > 0.01) {
      setState(() => _sheetFraction = next);
    }
  }

  @override
  void dispose() {
    _topNoticeTimer?.cancel();
    _sheetController.removeListener(_onSheetChanged);
    _sheetController.dispose();
    _fromCtrl.dispose();
    _toCtrl.dispose();
    super.dispose();
  }

  Future<void> _bootstrap() async {
    await _loadCachedSnapshot();
    final initialCenter = _center;

    // Run network fetches and GPS lock concurrently so startup is instant.
    final gpsFuture = _centerOnGps(
      moveMap: true,
      autoSelectCity: true,
      snapToClosestTerminal: true,
    ).then((_) {
      if (!mounted) return;
      final movedMeters = Geolocator.distanceBetween(
        initialCenter.latitude,
        initialCenter.longitude,
        _center.latitude,
        _center.longitude,
      );
      if (movedMeters > 400) {
        _refreshNearby();
      }
    });

    await Future.wait([
      _refreshNearby(),
      _loadCities(),
      _loadFollows(),
      _loadSavedCommutes(),
      widget.notificationService.pollNow(showLocalAlerts: false),
      gpsFuture,
    ]);
  }

  Future<void> _loadCities() async {
    try {
      final res = await widget.apiClient.getCities(
        lat: _gpsPosition?.latitude,
        lng: _gpsPosition?.longitude,
      );
      if (mounted && res.cities.isNotEmpty) {
        setState(() {
          _cities = res.cities;
          _activeCity = cityBySlug(_activeCity.slug, cities: _cities);
        });
      }
    } catch (_) {
      // Keep static 21-city fallback offline.
    }
  }

  Future<void> _loadCachedSnapshot() async {
    final cityPack =
        await widget.apiClient.cache.readCityPack(_activeCity.slug);
    if (cityPack.pins.isNotEmpty) {
      if (mounted) {
        setState(() {
          _pins = cityPack.pins;
          _cachedAt = cityPack.cachedAt;
        });
      }
      return;
    }

    final snap = await widget.apiClient.cache.readPinsSnapshot();
    if (mounted && snap.pins.isNotEmpty) {
      setState(() {
        _pins = snap.pins;
        _cachedAt = snap.cachedAt;
      });
    }
  }

  ({String name, double distanceMeters, LatLng point})?
      _findClosestTerminalInfo(double lat, double lng, EthiopianCity city) {
    ({String name, double distanceMeters, LatLng point})? best;
    double bestDist = double.infinity;

    for (final hub in city.hubs) {
      final d = Geolocator.distanceBetween(lat, lng, hub.lat, hub.lng);
      if (d < bestDist) {
        bestDist = d;
        best = (
          name: widget.lang == AppLang.am ? hub.nameAm : hub.name,
          distanceMeters: d,
          point: LatLng(hub.lat, hub.lng),
        );
      }
    }

    for (final pin in _pins) {
      final d = Geolocator.distanceBetween(
        lat,
        lng,
        pin.location.lat,
        pin.location.lng,
      );
      if (d < bestDist) {
        bestDist = d;
        best = (
          name: pin.fromPlace,
          distanceMeters: d,
          point: LatLng(pin.location.lat, pin.location.lng),
        );
      }
    }

    return best;
  }

  Future<void> _centerOnGps({
    bool moveMap = true,
    bool autoSelectCity = false,
    bool snapToClosestTerminal = false,
  }) async {
    try {
      final enabled = await Geolocator.isLocationServiceEnabled();
      if (!enabled) return;
      var perm = await Geolocator.checkPermission();
      if (perm == LocationPermission.denied) {
        perm = await Geolocator.requestPermission();
      }
      if (perm == LocationPermission.denied ||
          perm == LocationPermission.deniedForever) {
        return;
      }

      // Stage 1: Fast last-known position
      final lastKnown = await Geolocator.getLastKnownPosition();
      if (lastKnown != null && mounted) {
        _applyGpsPosition(
          lastKnown,
          moveMap: moveMap,
          autoSelectCity: autoSelectCity,
          snapToClosestTerminal: snapToClosestTerminal,
        );
      }

      // Stage 2: High-accuracy current GPS lock
      final pos = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.high,
        ),
      );
      if (mounted) {
        _applyGpsPosition(
          pos,
          moveMap: moveMap,
          autoSelectCity: autoSelectCity,
          snapToClosestTerminal: snapToClosestTerminal,
        );
      }
    } catch (_) {
      // Keep active city center if GPS is unavailable.
    }
  }

  void _applyGpsPosition(
    Position pos, {
    required bool moveMap,
    required bool autoSelectCity,
    bool snapToClosestTerminal = false,
  }) {
    var resolvedCity = _activeCity;
    if (autoSelectCity && isInsideEthiopia(pos.latitude, pos.longitude)) {
      resolvedCity = findNearestCity(
        pos.latitude,
        pos.longitude,
        cities: _cities,
      );
    }

    final closestTerminal = snapToClosestTerminal
        ? _findClosestTerminalInfo(pos.latitude, pos.longitude, resolvedCity)
        : null;
    final target = closestTerminal?.point ?? LatLng(pos.latitude, pos.longitude);

    final searching =
        _fromCtrl.text.trim().isNotEmpty || _toCtrl.text.trim().isNotEmpty;
    setState(() {
      _gpsPosition = pos;
      if (!searching) {
        _center = target;
      }
      if (snapToClosestTerminal) {
        _nearestTerminalTooltip = closestTerminal;
      }
      _activeCity = resolvedCity;
    });
    if (autoSelectCity && isInsideEthiopia(pos.latitude, pos.longitude)) {
      widget.apiClient.cache.setSelectedCitySlug(_activeCity.slug);
    }
    if (moveMap && !searching) {
      _mapController.move(target, snapToClosestTerminal ? 16.0 : 14.5);
    }
  }

  Future<void> _selectCity(EthiopianCity city) async {
    await widget.apiClient.cache.setSelectedCitySlug(city.slug);
    if (!mounted) return;
    setState(() {
      _activeCity = city;
      _center = LatLng(city.lat, city.lng);
      _transferHubs = const [];
    });
    _mapController.move(_center, city.defaultZoom);
    await _refreshNearby();
  }

  Future<void> _refreshNearby() async {
    setState(() {
      _loading = true;
      _lastQueriedCenter = _center;
      _movedCenter = null;
    });

    try {
      await widget.apiClient.replayPendingQueue();
      final from = _fromCtrl.text.trim();
      final to = _toCtrl.text.trim();
      final queryRadius = _activeCity.defaultRadiusMeters < 10000
          ? 10000
          : _activeCity.defaultRadiusMeters;

      final cacheKey =
          '${_center.latitude.toStringAsFixed(3)}|${_center.longitude.toStringAsFixed(3)}|$queryRadius|${_activeCity.slug}|${from.toLowerCase()}|${to.toLowerCase()}|${_selectedTransport?.name ?? ''}';
      final cachedPins = _areaPinsCache[cacheKey];
      final pins = cachedPins ??
          await widget.apiClient.getNearbyPins(
            lat: _center.latitude,
            lng: _center.longitude,
            radius: queryRadius,
            city: _activeCity.slug,
            from: from.isEmpty ? null : from,
            to: to.isEmpty ? null : to,
            type: _selectedTransport,
          );
      if (cachedPins == null) {
        if (_areaPinsCache.length >= 30) {
          _areaPinsCache.remove(_areaPinsCache.keys.first);
        }
        _areaPinsCache[cacheKey] = pins;
      }

      List<TransferHub> hubs = const [];
      List<TransferRouteModel> transferRoutes = const [];
      List<MultiLegRouteModel> multiLegRoutes = const [];
      if (from.isNotEmpty && to.isNotEmpty) {
        try {
          final suggestion = await widget.apiClient.suggestRoutes(
            from: from,
            to: to,
          );
          hubs = suggestion.transferHubs;
          transferRoutes = suggestion.transferRoutes;
          multiLegRoutes = suggestion.multiLegRoutes;
        } catch (_) {}
      }

      if (mounted) {
        LatLng? panTarget;
        if (from.isNotEmpty || to.isNotEmpty) {
          if (pins.isNotEmpty) {
            final fromLow = from.toLowerCase();
            final toLow = to.toLowerCase();
            PinModel? focusPin;
            if (fromLow.isNotEmpty) {
              for (final p in pins) {
                if (p.fromPlace.toLowerCase().contains(fromLow)) {
                  focusPin = p;
                  break;
                }
              }
            }
            if (focusPin == null && toLow.isNotEmpty) {
              for (final p in pins) {
                if (p.toPlace.toLowerCase().contains(toLow)) {
                  focusPin = p;
                  break;
                }
              }
            }
            focusPin ??= pins.first;
            panTarget = LatLng(focusPin.location.lat, focusPin.location.lng);
          } else if (from.isNotEmpty) {
            final fromLow = from.toLowerCase();
            for (final hub in _activeCity.hubs) {
              if (hub.name.toLowerCase().contains(fromLow) ||
                  hub.nameAm.contains(from)) {
                panTarget = LatLng(hub.lat, hub.lng);
                break;
              }
            }
          }
        }
        setState(() {
          if (panTarget != null) {
            _center = panTarget;
          }
          _pins = pins;
          _transferHubs = hubs;
          _transferRoutes = transferRoutes;
          _multiLegRoutes = multiLegRoutes;
          _isOffline = false;
          _cachedAt = DateTime.now().toUtc();
          _pendingQueueCount = widget.apiClient.cache.getPendingQueue().length;
        });
        if (panTarget != null) {
          _mapController.move(panTarget, 14.5);
        }
      }
    } catch (_) {
      final cityPack =
          await widget.apiClient.cache.readCityPack(_activeCity.slug);
      final snap = cityPack.pins.isNotEmpty
          ? cityPack
          : await widget.apiClient.cache.readPinsSnapshot();
      if (mounted) {
        setState(() {
          _pins = snap.pins;
          _cachedAt = snap.cachedAt;
          _isOffline = true;
          _pendingQueueCount = widget.apiClient.cache.getPendingQueue().length;
        });
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _saveCityPack() async {
    final strings = AppStrings.of(widget.lang);
    await widget.apiClient.cache.saveCityPack(_activeCity.slug, _pins);
    if (mounted) {
      _showTopNotice(
        title: '${_activeCity.localizedName(widget.lang)}: ${strings.packSaved}',
        body: '${_pins.length} spots cached for offline use.',
        icon: Icons.download_done_rounded,
        accentColor: GuzoPinColors.confirmPine,
      );
    }
  }

  Future<bool> _ensureAuthenticated() async {
    final creds = widget.apiClient.cache.getAuthCredentials();
    if (creds.deviceToken != null && creds.deviceToken!.isNotEmpty) {
      return true;
    }
    await _openOnboarding();
    final updated = widget.apiClient.cache.getAuthCredentials();
    return updated.deviceToken != null && updated.deviceToken!.isNotEmpty;
  }

  Future<void> _openOnboarding({String? inspectUsername}) async {
    await showDialog<void>(
      context: context,
      builder: (_) => ProfileOnboardingDialog(
        apiClient: widget.apiClient,
        gpsLat: _gpsPosition?.latitude,
        gpsLng: _gpsPosition?.longitude,
        lang: widget.lang,
        themeMode: Theme.of(context).brightness == Brightness.dark
            ? ThemeMode.dark
            : ThemeMode.light,
        ethCalendarEnabled: widget.ethCalendarEnabled,
        currentCityName: _activeCity.name,
        inspectUsername: inspectUsername,
        onSelectPin: _focusPinOnMap,
        onOpenChat: () => _openChat(),
        onCityChanged: (cityName) {
          final target = _cities.firstWhere(
            (c) => c.name.toLowerCase() == cityName.trim().toLowerCase(),
            orElse: () => _activeCity,
          );
          if (target.slug != _activeCity.slug) {
            _selectCity(target);
          }
        },
        onLangChanged: widget.onLangChanged,
        onThemeModeChanged: widget.onThemeModeChanged,
        onEthCalendarChanged: widget.onEthCalendarChanged,
        onAuthChanged: (user) {
          setState(() {
            _username = user?.username ??
                widget.apiClient.cache.getAuthCredentials().username;
          });
          _loadFollows();
          _loadSavedCommutes();
          _refreshNearby();
        },
      ),
    );
  }

  void _openChat({PinModel? initialSharedPin}) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => ChatScreen(
          apiClient: widget.apiClient,
          city: _activeCity,
          lang: widget.lang,
          ethCalendarEnabled: widget.ethCalendarEnabled,
          onRequireAuth: _ensureAuthenticated,
          followedUsers: _followedUsers,
          nearbyPins: _pins,
          gpsLat: _gpsPosition?.latitude,
          gpsLng: _gpsPosition?.longitude,
          initialSharedPin: initialSharedPin,
          onOpenPinById: _focusPinById,
        ),
      ),
    );
  }

  void _focusPinById(String pinId) {
    for (final p in _pins) {
      if (p.id == pinId) {
        _focusPinOnMap(p);
        return;
      }
    }
  }

  static const List<Color> _routeLegColors = [
    Color(0xFF2563EB),
    Color(0xFFD97706),
    Color(0xFF0F766E),
    Color(0xFF7C3AED),
  ];

  Future<void> _showRouteForLegs(List<PinModel> legs) async {
    if (legs.isEmpty) {
      if (mounted) {
        setState(() {
          _activeRouteLegs = const [];
          _activeRouteDistanceMeters = 0;
          _activeRouteDurationSeconds = 0;
          _routeStops = const [];
        });
      }
      return;
    }

    final stops = <({String label, LatLng point})>[
      for (final leg in legs)
        (
          label: '${leg.fromPlace} → ${leg.toPlace}',
          point: LatLng(leg.location.lat, leg.location.lng),
        ),
    ];

    final lastLeg = legs.last;
    final destQuery = lastLeg.toPlace.trim();
    final destLower = destQuery.toLowerCase();
    LatLng? destPoint;

    for (final hub in _activeCity.hubs) {
      if (hub.name.toLowerCase() == destLower ||
          hub.nameAm.toLowerCase() == destLower ||
          hub.name.toLowerCase().contains(destLower) ||
          destLower.contains(hub.name.toLowerCase())) {
        destPoint = LatLng(hub.lat, hub.lng);
        break;
      }
    }

    if (destPoint == null && destQuery.isNotEmpty) {
      try {
        final geo = await widget.apiClient.geocode(
          destQuery,
          city: _activeCity.name,
        );
        if (geo.isNotEmpty) {
          destPoint = LatLng(geo.first.lat, geo.first.lng);
        }
      } catch (_) {}
    }

    if (destPoint != null) {
      stops.add((label: lastLeg.toPlace, point: destPoint));
    }

    if (stops.length < 2) {
      if (mounted) {
        setState(() {
          _activeRouteLegs = const [];
          _activeRouteDistanceMeters = 0;
          _activeRouteDurationSeconds = 0;
          _routeStops = const [];
        });
      }
      return;
    }

    try {
      final geom = await widget.apiClient.fetchRouteGeometry(
        stops.map((s) => (lat: s.point.latitude, lng: s.point.longitude)).toList(),
      );
      if (!mounted) return;
      setState(() {
        _activeRouteLegs = geom.legs;
        _activeRouteDistanceMeters = geom.totalDistanceMeters;
        _activeRouteDurationSeconds = geom.totalDurationSeconds ?? 0;
        _routeStops = stops;
      });
      final allPts = <LatLng>[
        for (final leg in geom.legs)
          for (final p in leg.points) LatLng(p.lat, p.lng),
      ];
      if (allPts.length >= 2) {
        _mapController.fitCamera(
          CameraFit.bounds(
            bounds: LatLngBounds.fromPoints(allPts),
            padding: const EdgeInsets.fromLTRB(48, 120, 48, 180),
          ),
        );
      }
    } catch (_) {}
  }

  void _focusPinOnMap(PinModel pin) {
    final target = LatLng(pin.location.lat, pin.location.lng);
    _center = target;
    _mapController.move(target, 15.5);
    if (mounted) {
      setState(() => _selectedPinId = pin.id);
    }
    _showRouteForLegs([pin]);
    _openPinDetail(pin);
  }

  Future<void> _loadSavedCommutes() async {
    final user = _username?.trim() ?? '';
    if (user.isEmpty) {
      if (mounted) setState(() => _savedCommutes = const []);
      return;
    }
    try {
      final list = await widget.apiClient.fetchCommutes(user);
      if (mounted) {
        setState(() => _savedCommutes = list);
      }
    } catch (_) {
      // Ignore offline errors
    }
  }

  Future<void> _saveCurrentCommute() async {
    final authed = await _ensureAuthenticated();
    if (!authed || !mounted) return;
    final from = _fromCtrl.text.trim();
    final to = _toCtrl.text.trim();
    if (from.isEmpty || to.isEmpty) return;

    final strings = AppStrings.of(widget.lang);
    final labelCtrl = TextEditingController(text: '$from ↔ $to');
    final label = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(strings.saveCommuteAction),
        content: TextField(
          controller: labelCtrl,
          decoration: InputDecoration(hintText: strings.commuteLabelHint),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: const Text('Cancel'),
          ),
          ElevatedButton(
            onPressed: () => Navigator.of(ctx).pop(labelCtrl.text.trim()),
            child: Text(strings.saveCommuteAction),
          ),
        ],
      ),
    );
    labelCtrl.dispose();
    if (label == null || label.isEmpty) return;

    try {
      final saved = await widget.apiClient.saveCommute(
        label: label,
        fromPlace: from,
        toPlace: to,
        city: _activeCity.name,
      );
      if (mounted) {
        setState(() {
          _savedCommutes = [saved, ..._savedCommutes];
        });
      }
    } catch (e) {
      if (mounted) {
        _showTopNotice(
          title: 'Could not save commute',
          body: '$e',
          icon: Icons.error_outline_rounded,
          accentColor: GuzoPinColors.signalCrimson,
        );
      }
    }
  }

  Future<void> _deleteSavedCommute(String id) async {
    try {
      await widget.apiClient.deleteCommute(id);
      if (mounted) {
        setState(() {
          _savedCommutes = _savedCommutes.where((c) => c.id != id).toList();
        });
      }
    } catch (_) {}
  }

  Future<void> _openQuickPost({double? overrideLat, double? overrideLng}) async {
    final authed = await _ensureAuthenticated();
    if (!authed || !mounted) return;

    final postLat = overrideLat ?? _center.latitude;
    final postLng = overrideLng ?? _center.longitude;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => QuickPostSheet(
        apiClient: widget.apiClient,
        lat: postLat,
        lng: postLng,
        citySlug: _activeCity.slug,
        lang: widget.lang,
        onSubmitted: (createdPin, queuedOffline, {createdLegs}) async {
          final legs = createdLegs ??
              (createdPin != null ? [createdPin] : const <PinModel>[]);
          setState(() {
            _pinHereDismissed = true;
            if (legs.isNotEmpty) {
              _pins = [...legs, ..._pins];
            }
            _pendingQueueCount = widget.apiClient.cache.getPendingQueue().length;
          });
          if (legs.isNotEmpty) {
            _showRouteForLegs(legs);
          }
          await widget.apiClient.cache.setPinHerePromptDismissed(true);
          if (queuedOffline && mounted) {
            _showTopNotice(
              title: 'Offline — Pin queued',
              body: 'Will sync automatically when back online.',
              icon: Icons.cloud_upload_outlined,
              accentColor: GuzoPinColors.anbessaAmber,
            );
          }
        },
      ),
    );
  }

  Future<void> _openCitySwitcher() async {
    final sorted = List<EthiopianCity>.from(_cities);
    if (_gpsPosition != null) {
      sorted.sort((a, b) {
        final dA = haversineMeters(
          _gpsPosition!.latitude,
          _gpsPosition!.longitude,
          a.lat,
          a.lng,
        );
        final dB = haversineMeters(
          _gpsPosition!.latitude,
          _gpsPosition!.longitude,
          b.lat,
          b.lng,
        );
        return dA.compareTo(dB);
      });
    }

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (sheetCtx) => _CitySwitcherSheet(
        cities: sorted,
        activeSlug: _activeCity.slug,
        lang: widget.lang,
        onSelect: (city) {
          Navigator.of(sheetCtx).pop();
          _selectCity(city);
        },
        onPackAndGo: () {
          Navigator.of(sheetCtx).pop();
          _saveCityPack();
        },
      ),
    );
  }

  String _resolveTileUrl(bool isDark) {
    if (_useSatelliteLayer) {
      final base = widget.apiClient.baseUrl.replaceAll(RegExp(r'/+$'), '');
      return '$base/api/map/tiles/raster/{z}/{x}/{y}.png';
    }
    return 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
  }

  Future<void> _loadFollows() async {
    final creds = widget.apiClient.cache.getAuthCredentials();
    if (creds.deviceToken == null || creds.deviceToken!.isEmpty) {
      if (mounted) {
        setState(() {
          _followedUsers = {};
          _followedRoutes = {};
        });
      }
      return;
    }
    try {
      final result = await widget.apiClient.getFollows();
      if (mounted) {
        setState(() {
          _followedUsers = result.users;
          _followedRoutes = result.routes;
        });
      }
    } catch (_) {
      // Ignore offline follow load failures
    }
  }

  String _routeFollowKey(String fromPlace, String toPlace) =>
      '${fromPlace.trim().toLowerCase()}->${toPlace.trim().toLowerCase()}';

  List<List<PinModel>> _getGroupedPins() {
    if (identical(_cachedPinGroupsSource, _pins) &&
        _cachedPinGroupsSelectedId == _selectedPinId) {
      return _cachedPinGroups;
    }
    _cachedPinGroups = _groupCoLocatedPins(_pins);
    _cachedPinGroupsSource = _pins;
    _cachedPinGroupsSelectedId = _selectedPinId;
    return _cachedPinGroups;
  }

  List<List<PinModel>> _visiblePinGroups() {
    final all = _getGroupedPins();
    try {
      final bounds = _mapController.camera.visibleBounds;
      final latPad = (bounds.north - bounds.south).abs() * 0.35;
      final lngPad = (bounds.east - bounds.west).abs() * 0.35;
      final minLat = bounds.south - latPad;
      final maxLat = bounds.north + latPad;
      final minLng = bounds.west - lngPad;
      final maxLng = bounds.east + lngPad;
      return all.where((g) {
        final loc = g.first.location;
        return loc.lat >= minLat &&
            loc.lat <= maxLat &&
            loc.lng >= minLng &&
            loc.lng <= maxLng;
      }).toList();
    } catch (_) {
      return all;
    }
  }

  List<List<PinModel>> _groupCoLocatedPins(List<PinModel> pins) {
    final groups = <List<PinModel>>[];
    const thresholdDeg = 0.00035;
    for (final pin in pins) {
      List<PinModel>? match;
      for (final g in groups) {
        final head = g.first;
        if ((head.location.lat - pin.location.lat).abs() <= thresholdDeg &&
            (head.location.lng - pin.location.lng).abs() <= thresholdDeg) {
          match = g;
          break;
        }
      }
      if (match != null) {
        match.add(pin);
      } else {
        groups.add([pin]);
      }
    }
    if (_selectedPinId != null) {
      for (final g in groups) {
        if (g.length > 1) {
          g.sort((a, b) => a.id == _selectedPinId
              ? -1
              : (b.id == _selectedPinId ? 1 : 0));
        }
      }
    }
    return groups;
  }

  Future<void> _showStackedPinsSheet(List<PinModel> group) async {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final sheetBg =
        isDark ? GuzoPinColors.nightSurface : GuzoPinColors.pureWhite;
    final textColor =
        isDark ? GuzoPinColors.nightText : GuzoPinColors.asphaltInk;
    final mutedColor =
        isDark ? GuzoPinColors.nightMuted : GuzoPinColors.mutedInk;
    final borderColor =
        isDark ? GuzoPinColors.nightBorder : GuzoPinColors.borderSlate;

    await showModalBottomSheet<void>(
      context: context,
      backgroundColor: sheetBg,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => SafeArea(
        top: false,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(14, 12, 18, 10),
              child: Row(
                children: [
                  PillBackButton(
                    onPressed: () => Navigator.of(ctx).pop(),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      widget.lang == AppLang.am
                          ? 'በዚህ ማቆሚያ ${group.length} መስመሮች'
                          : '${group.length} routes at this stop',
                      style: TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w800,
                        color: textColor,
                      ),
                    ),
                  ),
                ],
              ),
            ),
            Divider(height: 1, color: borderColor),
            Flexible(
              child: ListView.separated(
                shrinkWrap: true,
                itemCount: group.length,
                separatorBuilder: (_, __) =>
                    Divider(height: 1, color: borderColor),
                itemBuilder: (_, i) {
                  final p = group[i];
                  final hasFare = p.fareMinEtb != null || p.fareMaxEtb != null;
                  return ListTile(
                    leading: Image.asset(
                      'assets/transport/${p.transportType.apiValue}.png',
                      width: 34,
                      height: 24,
                      fit: BoxFit.contain,
                      errorBuilder: (_, __, ___) => Icon(
                        transportModeIcon(p.transportType),
                        color: textColor,
                      ),
                    ),
                    title: Text(
                      '${p.fromPlace} → ${p.toPlace}',
                      style: TextStyle(
                        fontSize: 13.5,
                        fontWeight: FontWeight.w700,
                        color: textColor,
                      ),
                    ),
                    subtitle: Text(
                      '${transportShortLabel(p.transportType)}${hasFare ? ' · ${p.fareLabel}' : ''}${p.landmark.isNotEmpty ? ' · ${p.landmark}' : ''}',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(fontSize: 11.5, color: mutedColor),
                    ),
                    onTap: () {
                      Navigator.of(ctx).pop();
                      _openPinDetail(p);
                    },
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _openPinDetail(PinModel pin) async {
    if (mounted) {
      setState(() => _selectedPinId = pin.id);
    }
    final userKey = pin.authorUsername.trim().toLowerCase();
    final routeKey = _routeFollowKey(pin.fromPlace, pin.toPlace);
    PinModel currentPin = pin;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (sheetCtx) => StatefulBuilder(
        builder: (sheetCtx, setSheetState) => PinDetailSheet(
          pin: currentPin,
          lang: widget.lang,
          ethCalendarEnabled: widget.ethCalendarEnabled,
          apiClient: widget.apiClient,
          isFollowingUser: _followedUsers.contains(userKey),
          isFollowingRoute: _followedRoutes.contains(routeKey),
          onReact: (reaction) async {
            final updated = await _handleReaction(currentPin, reaction);
            if (updated != null && sheetCtx.mounted) {
              setSheetState(() => currentPin = updated);
            }
          },
          onReactWithOptions: (
            reaction, {
            QueueStatus? queueStatus,
            FareVerdict? fareVerdict,
          }) async {
            final updated = await _handleReaction(
              currentPin,
              reaction,
              queueStatus: queueStatus,
              fareVerdict: fareVerdict,
            );
            if (updated != null && sheetCtx.mounted) {
              setSheetState(() => currentPin = updated);
            }
          },
          onInspectUser: (username) =>
              _openOnboarding(inspectUsername: username),
          onShareInChat: () => _openChat(initialSharedPin: currentPin),
          onViewRouteOnMap: () {
            if (sheetCtx.mounted) Navigator.of(sheetCtx).pop();
            _showRouteForLegs([currentPin]);
          },
          onPinUpdated: (updated) {
            _areaPinsCache.clear();
            setState(() {
              _pins = _pins
                  .map((p) => p.id == updated.id ? updated : p)
                  .toList();
            });
            setSheetState(() => currentPin = updated);
          },
          onPinDeleted: (deletedId) {
            _areaPinsCache.clear();
            setState(() {
              _pins = _pins.where((p) => p.id != deletedId).toList();
            });
          },
          onFollowUser: () async {
            final authed = await _ensureAuthenticated();
            if (!authed) return;
            final wasFollowing = _followedUsers.contains(userKey);
            setState(() {
              if (wasFollowing) {
                _followedUsers.remove(userKey);
              } else {
                _followedUsers.add(userKey);
              }
            });
            setSheetState(() {});
            try {
              if (wasFollowing) {
                await widget.apiClient.unfollowTarget(
                  targetType: 'user',
                  targetValue: pin.authorUsername,
                );
              } else {
                await widget.apiClient.followTarget(
                  targetType: 'user',
                  targetValue: pin.authorUsername,
                );
              }
              if (mounted) {
                _showTopNotice(
                  title: wasFollowing
                      ? 'Unfollowed @${pin.authorUsername}'
                      : 'Following @${pin.authorUsername}',
                  body: wasFollowing
                      ? 'Alerts paused for this commuter.'
                      : 'You will get alerts for new pins.',
                  username: pin.authorUsername,
                  icon: Icons.person_add_alt_1_rounded,
                  accentColor: GuzoPinColors.confirmPine,
                );
              }
            } catch (e) {
              setState(() {
                if (wasFollowing) {
                  _followedUsers.add(userKey);
                } else {
                  _followedUsers.remove(userKey);
                }
              });
              setSheetState(() {});
              if (mounted) {
                _showTopNotice(
                  title: 'Could not update follow',
                  body: '$e',
                  icon: Icons.error_outline_rounded,
                  accentColor: GuzoPinColors.signalCrimson,
                );
              }
            }
          },
          onFollowRoute: () async {
            final authed = await _ensureAuthenticated();
            if (!authed) return;
            final wasFollowing = _followedRoutes.contains(routeKey);
            setState(() {
              if (wasFollowing) {
                _followedRoutes.remove(routeKey);
              } else {
                _followedRoutes.add(routeKey);
              }
            });
            setSheetState(() {});
            try {
              if (wasFollowing) {
                await widget.apiClient.unfollowTarget(
                  targetType: 'route',
                  targetValue: '${pin.fromPlace}->${pin.toPlace}',
                );
              } else {
                await widget.apiClient.followTarget(
                  targetType: 'route',
                  targetValue: '${pin.fromPlace}->${pin.toPlace}',
                );
              }
              if (mounted) {
                _showTopNotice(
                  title: wasFollowing
                      ? 'Unfollowed ${pin.fromPlace} → ${pin.toPlace}'
                      : 'Following ${pin.fromPlace} → ${pin.toPlace}',
                  body: wasFollowing
                      ? 'Route alerts paused.'
                      : 'Live transit alerts enabled for this corridor.',
                  icon: Icons.directions_bus_rounded,
                  accentColor: GuzoPinColors.minibusCobalt,
                );
              }
            } catch (e) {
              setState(() {
                if (wasFollowing) {
                  _followedRoutes.add(routeKey);
                } else {
                  _followedRoutes.remove(routeKey);
                }
              });
              setSheetState(() {});
              if (mounted) {
                _showTopNotice(
                  title: 'Could not update route follow',
                  body: '$e',
                  icon: Icons.error_outline_rounded,
                  accentColor: GuzoPinColors.signalCrimson,
                );
              }
            }
          },
        ),
      ),
    );
  }

  Future<PinModel?> _handleReaction(
    PinModel pin,
    ReactionType reaction, {
    QueueStatus? queueStatus,
    FareVerdict? fareVerdict,
  }) async {
    final authed = await _ensureAuthenticated();
    if (!authed) return null;

    final reqId = LocalCache.generateUuidV4();
    try {
      final updated = await widget.apiClient.reactToPin(
        pinId: pin.id,
        type: reaction,
        clientRequestId: reqId,
        queueStatus: queueStatus,
        fareVerdict: fareVerdict,
      );
      if (mounted) {
        _areaPinsCache.clear();
        setState(() {
          _pins = _pins.map((p) => p.id == updated.id ? updated : p).toList();
        });
      }
      return updated;
    } on SocketException {
      await _queueReactionOffline(
        pin.id,
        reaction,
        reqId,
        queueStatus: queueStatus,
        fareVerdict: fareVerdict,
      );
    } on ApiException catch (e) {
      if (mounted) {
        _showTopNotice(
          title: 'Action failed',
          body: e.message,
          icon: Icons.error_outline_rounded,
          accentColor: GuzoPinColors.signalCrimson,
        );
      }
    } catch (_) {
      await _queueReactionOffline(
        pin.id,
        reaction,
        reqId,
        queueStatus: queueStatus,
        fareVerdict: fareVerdict,
      );
    }
    return null;
  }

  Future<void> _queueReactionOffline(
    String pinId,
    ReactionType reaction,
    String reqId, {
    QueueStatus? queueStatus,
    FareVerdict? fareVerdict,
  }) async {
    await widget.apiClient.cache.enqueueAction(
      QueuedAction(
        clientRequestId: reqId,
        actionType: 'react',
        payload: {
          'pinId': pinId,
          'type': reaction.apiValue,
          if (queueStatus != null) 'queueStatus': queueStatus.apiValue,
          if (fareVerdict != null) 'fareVerdict': fareVerdict.apiValue,
        },
        createdAt: DateTime.now().toUtc(),
      ),
    );
    if (mounted) {
      setState(() {
        _pendingQueueCount = widget.apiClient.cache.getPendingQueue().length;
      });
      _showTopNotice(
        title: 'Offline — Reaction queued',
        body: 'Will sync automatically when back online.',
        icon: Icons.cloud_upload_outlined,
        accentColor: GuzoPinColors.anbessaAmber,
      );
    }
  }

  bool get _shouldShowPinHereCard {
    if (_pinHereDismissed ||
        _gpsPosition == null ||
        _fromCtrl.text.trim().isNotEmpty ||
        _toCtrl.text.trim().isNotEmpty) {
      return false;
    }
    return isInsideEthiopia(_gpsPosition!.latitude, _gpsPosition!.longitude) &&
        _gpsPosition!.accuracy <= 250;
  }

  @override
  Widget build(BuildContext context) {
    final strings = AppStrings.of(widget.lang);
    final unreadCount = _notifications.where((n) => !n.read).length;
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final tileUrl = _resolveTileUrl(isDark);
    final panelBg = isDark ? GuzoPinColors.nightAsphalt : GuzoPinColors.sunlitChalk;
    final glassBg = panelBg.withOpacity(isDark ? 0.62 : 0.72);
    final cardBg = isDark ? GuzoPinColors.nightSurface : GuzoPinColors.pureWhite;
    final borderColor = isDark
        ? Colors.white.withOpacity(0.15)
        : Colors.white.withOpacity(0.68);
    final textColor = isDark ? GuzoPinColors.nightText : GuzoPinColors.asphaltInk;
    final mutedColor = isDark ? GuzoPinColors.nightMuted : GuzoPinColors.mutedInk;

    return Scaffold(
      body: SafeArea(
        top: true,
        bottom: true,
        child: Stack(
          children: [
          FlutterMap(
            mapController: _mapController,
            options: MapOptions(
              initialCenter: _center,
              initialZoom: _activeCity.defaultZoom,
              minZoom: 3.0,
              maxZoom: 19.0,
              onTap: (_, latLng) {
                HapticFeedback.selectionClick();
                _openQuickPost(
                  overrideLat: latLng.latitude,
                  overrideLng: latLng.longitude,
                );
              },
              onPositionChanged: (camera, hasGesture) {
                if (hasGesture) {
                  _center = camera.center;
                  final prevShow = _movedCenter != null &&
                      _lastQueriedCenter != null &&
                      Geolocator.distanceBetween(
                            _movedCenter!.latitude,
                            _movedCenter!.longitude,
                            _lastQueriedCenter!.latitude,
                            _lastQueriedCenter!.longitude,
                          ) >
                          300;
                  _movedCenter = camera.center;
                  final nextShow = _lastQueriedCenter != null &&
                      Geolocator.distanceBetween(
                            camera.center.latitude,
                            camera.center.longitude,
                            _lastQueriedCenter!.latitude,
                            _lastQueriedCenter!.longitude,
                          ) >
                          300;
                  if (prevShow != nextShow && mounted) {
                    setState(() {});
                  }
                }
              },
            ),
            children: [
              if (_useSatelliteLayer)
                TileLayer(
                  key: ValueKey('sat-$tileUrl'),
                  urlTemplate: tileUrl,
                  userAgentPackageName: 'com.guzopin.app',
                  maxNativeZoom: 18,
                )
              else if (isDark)
                ColorFiltered(
                  colorFilter: const ColorFilter.matrix(<double>[
                    -0.9, 0, 0, 0, 235,
                    0, -0.9, 0, 0, 235,
                    0, 0, -0.85, 0, 235,
                    0, 0, 0, 1, 0,
                  ]),
                  child: TileLayer(
                    key: ValueKey(tileUrl),
                    urlTemplate: tileUrl,
                    userAgentPackageName: 'com.guzopin.app',
                    maxNativeZoom: 19,
                  ),
                )
              else
                TileLayer(
                  key: ValueKey(tileUrl),
                  urlTemplate: tileUrl,
                  userAgentPackageName: 'com.guzopin.app',
                  maxNativeZoom: 19,
                ),
              if (_activeRouteLegs.isNotEmpty)
                PolylineLayer(
                  polylines: [
                    for (var i = 0; i < _activeRouteLegs.length; i++) ...[
                      Polyline(
                        points: _activeRouteLegs[i]
                            .points
                            .map((p) => LatLng(p.lat, p.lng))
                            .toList(),
                        strokeWidth: 7,
                        color: Colors.white.withOpacity(0.9),
                        pattern: _activeRouteLegs[i].provider == 'straight'
                            ? StrokePattern.dashed(segments: const [8, 6])
                            : const StrokePattern.solid(),
                      ),
                      Polyline(
                        points: _activeRouteLegs[i]
                            .points
                            .map((p) => LatLng(p.lat, p.lng))
                            .toList(),
                        strokeWidth: 4.5,
                        color: _routeLegColors[i % _routeLegColors.length],
                        pattern: _activeRouteLegs[i].provider == 'straight'
                            ? StrokePattern.dashed(segments: const [8, 6])
                            : const StrokePattern.solid(),
                      ),
                    ],
                  ],
                ),
              if (_routeStops.isNotEmpty)
                MarkerLayer(
                  markers: [
                    for (var i = 0; i < _routeStops.length; i++)
                      Marker(
                        point: _routeStops[i].point,
                        width: 26,
                        height: 26,
                        child: Container(
                          alignment: Alignment.center,
                          decoration: BoxDecoration(
                            color: i == _routeStops.length - 1
                                ? const Color(0xFFDC2626)
                                : _routeLegColors[i % _routeLegColors.length],
                            shape: BoxShape.circle,
                            border: Border.all(color: Colors.white, width: 2),
                          ),
                          child: Text(
                            '${i + 1}',
                            style: const TextStyle(
                              color: Colors.white,
                              fontSize: 11,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                        ),
                      ),
                  ],
                ),
              MarkerLayer(
                markers: [
                  Marker(
                    point: _center,
                    width: 24,
                    height: 24,
                    child: Container(
                      decoration: BoxDecoration(
                        color: GuzoPinColors.minibusCobalt,
                        shape: BoxShape.circle,
                        border: Border.all(
                          color: GuzoPinColors.pureWhite,
                          width: 3,
                        ),
                      ),
                    ),
                  ),
                  ..._visiblePinGroups().map((group) {
                    final pin = group.first;
                    final isCluster = group.length > 1;
                    final isAlert = pin.kind == PinKind.liveAlert;
                    final isSelected = group.any((p) => _selectedPinId == p.id);
                    final hasFare =
                        pin.fareMinEtb != null || pin.fareMaxEtb != null;
                    final basePillText = hasFare
                        ? pin.fareLabel
                        : (isAlert && pin.alertType != null
                            ? strings.alertLabel(pin.alertType!)
                            : transportShortLabel(pin.transportType));
                    final pillText = isCluster
                        ? '$basePillText · ${group.length}'
                        : basePillText;

                    return Marker(
                      point: LatLng(pin.location.lat, pin.location.lng),
                      width: 136,
                      height: 82,
                      alignment: Alignment.bottomCenter,
                      child: GestureDetector(
                        onTap: () {
                          HapticFeedback.selectionClick();
                          if (isCluster) {
                            _showStackedPinsSheet(group);
                          } else {
                            _openPinDetail(pin);
                          }
                        },
                        child: AnimatedScale(
                          scale: isSelected ? 1.10 : 1.0,
                          duration: const Duration(milliseconds: 140),
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            mainAxisAlignment: MainAxisAlignment.end,
                            children: [
                              Container(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 7,
                                  vertical: 2.5,
                                ),
                                decoration: BoxDecoration(
                                  color: isSelected
                                      ? const Color(0xFFEA4335)
                                      : const Color(0xFF0F172A).withOpacity(0.88),
                                  borderRadius: BorderRadius.circular(999),
                                  border: Border.all(
                                    color: isSelected
                                        ? GuzoPinColors.pureWhite
                                        : GuzoPinColors.minibusCobalt.withOpacity(0.75),
                                    width: 1.2,
                                  ),
                                  boxShadow: [
                                    BoxShadow(
                                      color: Colors.black.withOpacity(0.28),
                                      blurRadius: 6,
                                      offset: const Offset(0, 2),
                                    ),
                                  ],
                                ),
                                child: Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    Image.asset(
                                      'assets/transport/${pin.transportType.apiValue}.png',
                                      width: 20,
                                      height: 15,
                                      fit: BoxFit.contain,
                                      errorBuilder: (_, __, ___) => Icon(
                                        transportModeIcon(pin.transportType),
                                        size: 12,
                                        color: GuzoPinColors.pureWhite,
                                      ),
                                    ),
                                    const SizedBox(width: 4),
                                    Flexible(
                                      child: Text(
                                        pillText,
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(
                                          color: GuzoPinColors.pureWhite,
                                          fontSize: 10,
                                          fontWeight: FontWeight.w800,
                                          fontFeatures: GuzoPinTheme.tabularNums,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              Image.asset(
                                'assets/transport/${pin.transportType.apiValue}.png',
                                width: isSelected ? 42 : 34,
                                height: isSelected ? 30 : 24,
                                fit: BoxFit.contain,
                                errorBuilder: (_, __, ___) => const SizedBox.shrink(),
                              ),
                              Icon(
                                Icons.location_on,
                                color: isAlert
                                    ? const Color(0xFFD93025)
                                    : const Color(0xFFEA4335),
                                size: isSelected ? 26 : 22,
                                shadows: [
                                  Shadow(
                                    color: Colors.black.withOpacity(0.45),
                                    blurRadius: 4,
                                    offset: const Offset(0, 2),
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ),
                      ),
                    );
                  }),
                  if (_nearestTerminalTooltip != null)
                    Marker(
                      point: _nearestTerminalTooltip!.point,
                      width: 280,
                      height: 92,
                      alignment: Alignment.bottomCenter,
                      child: Padding(
                        padding: const EdgeInsets.only(bottom: 34),
                        child: _NearestTerminalTooltipBadge(
                          name: _nearestTerminalTooltip!.name,
                          distanceMeters:
                              _nearestTerminalTooltip!.distanceMeters,
                          lang: widget.lang,
                          isDark: isDark,
                          onDismiss: () => setState(
                            () => _nearestTerminalTooltip = null,
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ],
          ),

          // Top frosted-glass floating bar + search capsule + filter chips + local hubs
          SafeArea(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(12, 10, 12, 0),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Row(
                          children: [
                            Expanded(
                              child: Row(
                                children: [
                                  Flexible(
                                    child: _GlassPill(
                                      glassBg: glassBg,
                                      borderColor: borderColor,
                                      onTap: _openCitySwitcher,
                                      child: Row(
                                        mainAxisSize: MainAxisSize.min,
                                        children: [
                                          Flexible(
                                            child: Text(
                                              _activeCity.localizedName(widget.lang),
                                              maxLines: 1,
                                              overflow: TextOverflow.ellipsis,
                                              style: TextStyle(
                                                fontSize: 12,
                                                fontWeight: FontWeight.w700,
                                                color: textColor,
                                              ),
                                            ),
                                          ),
                                          const SizedBox(width: 2),
                                          Icon(
                                            Icons.keyboard_arrow_down,
                                            size: 15,
                                            color: textColor,
                                          ),
                                        ],
                                      ),
                                    ),
                                  ),
                                  const SizedBox(width: 6),
                                  Flexible(
                                    child: Container(
                                      decoration: BoxDecoration(
                                        color: glassBg,
                                        borderRadius: BorderRadius.circular(999),
                                        border: Border.all(color: borderColor),
                                      ),
                                      child: Row(
                                        mainAxisSize: MainAxisSize.min,
                                        children: [
                                          Flexible(
                                            child: InkWell(
                                              borderRadius:
                                                  const BorderRadius.horizontal(
                                                left: Radius.circular(999),
                                              ),
                                              onTap: _openOnboarding,
                                              child: Padding(
                                                padding:
                                                    const EdgeInsets.fromLTRB(
                                                  8,
                                                  5,
                                                  8,
                                                  5,
                                                ),
                                                child: Row(
                                                  mainAxisSize:
                                                      MainAxisSize.min,
                                                  children: [
                                                    UserAvatar(
                                                      username:
                                                          _username ?? 'Guzo',
                                                      size: 20,
                                                    ),
                                                    const SizedBox(width: 6),
                                                    Flexible(
                                                      child: Text(
                                                        _username != null
                                                            ? '@$_username'
                                                            : strings.claimUser,
                                                        maxLines: 1,
                                                        overflow: TextOverflow
                                                            .ellipsis,
                                                        style: TextStyle(
                                                          fontSize: 12,
                                                          fontWeight:
                                                              FontWeight.w700,
                                                          color: textColor,
                                                        ),
                                                      ),
                                                    ),
                                                  ],
                                                ),
                                              ),
                                            ),
                                          ),
                                          Container(
                                            width: 1,
                                            height: 16,
                                            color: borderColor,
                                          ),
                                          InkWell(
                                            borderRadius:
                                                const BorderRadius.horizontal(
                                              right: Radius.circular(999),
                                            ),
                                            onTap: () {
                                              final next = isDark
                                                  ? ThemeMode.light
                                                  : ThemeMode.dark;
                                              widget.onThemeModeChanged
                                                  ?.call(next);
                                            },
                                            child: Padding(
                                              padding:
                                                  const EdgeInsets.symmetric(
                                                horizontal: 9,
                                                vertical: 6,
                                              ),
                                              child: Icon(
                                                isDark
                                                    ? Icons.light_mode_rounded
                                                    : Icons.dark_mode_rounded,
                                                size: 15,
                                                color: isDark
                                                    ? const Color(0xFFFBBF24)
                                                    : textColor,
                                              ),
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            const SizedBox(width: 5),
                            _GlassIconButton(
                              tooltip: widget.lang == AppLang.am
                                  ? 'የባህሪያት መመሪያ'
                                  : 'Feature guide',
                              glassBg: glassBg,
                              borderColor: borderColor,
                              onTap: () => setState(() => _showTour = true),
                              icon: Icon(
                                Icons.help_outline_rounded,
                                color: textColor,
                                size: 18,
                              ),
                            ),
                            const SizedBox(width: 5),
                            Stack(
                              clipBehavior: Clip.none,
                              children: [
                                _GlassIconButton(
                                  tooltip: strings.notificationsTitle,
                                  glassBg: glassBg,
                                  borderColor: borderColor,
                                  onTap: () {
                                    Navigator.of(context).push(
                                      MaterialPageRoute<void>(
                                        builder: (_) => NotificationsScreen(
                                          apiClient: widget.apiClient,
                                          initialNotifications: _notifications,
                                          lang: widget.lang,
                                        ),
                                      ),
                                    );
                                  },
                                  icon: Icon(
                                    Icons.notifications_outlined,
                                    color: textColor,
                                    size: 18,
                                  ),
                                ),
                                if (unreadCount > 0)
                                  Positioned(
                                    right: -2,
                                    top: -2,
                                    child: Container(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 5,
                                        vertical: 1,
                                      ),
                                      decoration: BoxDecoration(
                                        color: GuzoPinColors.signalCrimson,
                                        borderRadius: BorderRadius.circular(10),
                                      ),
                                      child: Text(
                                        '$unreadCount',
                                        style: const TextStyle(
                                          color: GuzoPinColors.pureWhite,
                                          fontSize: 10,
                                          fontWeight: FontWeight.w700,
                                          fontFeatures:
                                              GuzoPinTheme.tabularNums,
                                        ),
                                      ),
                                    ),
                                  ),
                              ],
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        ClipRRect(
                          borderRadius: BorderRadius.circular(14),
                          child: BackdropFilter(
                            filter: ImageFilter.blur(sigmaX: 16, sigmaY: 16),
                            child: Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 10,
                                vertical: 6,
                              ),
                              decoration: BoxDecoration(
                                color: glassBg,
                                borderRadius: BorderRadius.circular(14),
                                border: Border.all(color: borderColor),
                              ),
                              child: Row(
                            children: [
                              Container(
                                width: 8,
                                height: 8,
                                decoration: const BoxDecoration(
                                  color: GuzoPinColors.minibusCobalt,
                                  shape: BoxShape.circle,
                                ),
                              ),
                              const SizedBox(width: 6),
                              Expanded(
                                child: PlaceAutocompleteField(
                                  controller: _fromCtrl,
                                  apiClient: widget.apiClient,
                                  activeCity: _activeCity,
                                  lang: widget.lang,
                                  labelText: '',
                                  hintText: strings.fromHint,
                                  dropdownWidth: 240,
                                  textInputAction: TextInputAction.next,
                                  style: TextStyle(
                                    fontSize: 13,
                                    fontWeight: FontWeight.w600,
                                    color: textColor,
                                  ),
                                  decoration: InputDecoration(
                                    hintText: strings.fromHint,
                                    isDense: true,
                                    filled: false,
                                    border: InputBorder.none,
                                    enabledBorder: InputBorder.none,
                                    focusedBorder: InputBorder.none,
                                    contentPadding: const EdgeInsets.symmetric(
                                      vertical: 6,
                                    ),
                                  ),
                                ),
                              ),
                              Container(
                                width: 1,
                                height: 20,
                                margin: const EdgeInsets.symmetric(horizontal: 8),
                                color: borderColor,
                              ),
                              Container(
                                width: 9,
                                height: 9,
                                decoration: BoxDecoration(
                                  shape: BoxShape.circle,
                                  border: Border.all(
                                    color: GuzoPinColors.anbessaAmber,
                                    width: 2.2,
                                  ),
                                ),
                              ),
                              const SizedBox(width: 6),
                              Expanded(
                                child: PlaceAutocompleteField(
                                  controller: _toCtrl,
                                  apiClient: widget.apiClient,
                                  activeCity: _activeCity,
                                  lang: widget.lang,
                                  labelText: '',
                                  hintText: strings.whereToPill,
                                  dropdownWidth: 240,
                                  textInputAction: TextInputAction.search,
                                  onSubmitted: (_) => _refreshNearby(),
                                  onSelected: (_) => _refreshNearby(),
                                  style: TextStyle(
                                    fontSize: 13,
                                    fontWeight: FontWeight.w600,
                                    color: textColor,
                                  ),
                                  decoration: InputDecoration(
                                    hintText: strings.whereToPill,
                                    isDense: true,
                                    filled: false,
                                    border: InputBorder.none,
                                    enabledBorder: InputBorder.none,
                                    focusedBorder: InputBorder.none,
                                    contentPadding: const EdgeInsets.symmetric(
                                      vertical: 6,
                                    ),
                                  ),
                                ),
                              ),
                              const SizedBox(width: 6),
                              IconButton.filled(
                                onPressed: _loading ? null : _refreshNearby,
                                visualDensity: VisualDensity.compact,
                                style: IconButton.styleFrom(
                                  backgroundColor: GuzoPinColors.minibusCobalt,
                                  foregroundColor: GuzoPinColors.pureWhite,
                                ),
                                icon: _loading
                                    ? const SizedBox(
                                        width: 16,
                                        height: 16,
                                        child: CircularProgressIndicator(
                                          strokeWidth: 2,
                                          color: GuzoPinColors.pureWhite,
                                        ),
                                      )
                                    : const Icon(Icons.search, size: 18),
                              ),
                            ],
                          ),
                        ),
                          ),
                        ),
                  const SizedBox(height: 8),
                  ClipRRect(
                    borderRadius: BorderRadius.circular(18),
                    child: BackdropFilter(
                      filter: ImageFilter.blur(sigmaX: 16, sigmaY: 16),
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 7,
                          vertical: 7,
                        ),
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(18),
                          gradient: LinearGradient(
                            begin: Alignment.topLeft,
                            end: Alignment.bottomRight,
                            colors: isDark
                                ? [
                                    const Color(0xFF0F1B33).withOpacity(0.84),
                                    const Color(0xFF162447).withOpacity(0.76),
                                  ]
                                : [
                                    const Color(0xFFF0F7FF).withOpacity(0.88),
                                    const Color(0xFFE0EEFF).withOpacity(0.82),
                                  ],
                          ),
                          border: Border.all(
                            color: isDark
                                ? const Color(0xFF60A5FA).withOpacity(0.24)
                                : const Color(0xFF60A5FA).withOpacity(0.32),
                            width: 1,
                          ),
                          boxShadow: [
                            BoxShadow(
                              color: isDark
                                  ? Colors.black.withOpacity(0.28)
                                  : const Color(0xFF2563EB).withOpacity(0.10),
                              blurRadius: 14,
                              offset: const Offset(0, 6),
                            ),
                          ],
                        ),
                        child: SingleChildScrollView(
                          scrollDirection: Axis.horizontal,
                          child: Row(
                            children: [
                              _FilterChip(
                                label: strings.allFilter,
                                selected: _selectedTransport == null,
                                onTap: () {
                                  setState(() => _selectedTransport = null);
                                  _refreshNearby();
                                },
                              ),
                              ...TransportType.values.map((t) => _FilterChip(
                                    label: strings.transportLabel(t),
                                    transportType: t,
                                    selected: _selectedTransport == t,
                                    onTap: () {
                                      setState(() => _selectedTransport = t);
                                      _refreshNearby();
                                    },
                                  )),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
                  if (_activeCity.hubs.isNotEmpty) ...[
                    const SizedBox(height: 6),
                    SingleChildScrollView(
                      scrollDirection: Axis.horizontal,
                      child: Row(
                        children: _activeCity.hubs.map((hub) {
                          return Padding(
                            padding: const EdgeInsets.only(right: 6),
                            child: ActionChip(
                              label: Text(
                                hub.localizedName(widget.lang),
                                style: TextStyle(
                                  fontSize: 11,
                                  fontWeight: FontWeight.w600,
                                  color: textColor,
                                ),
                              ),
                              backgroundColor: cardBg,
                              side: BorderSide(color: borderColor),
                              onPressed: () {
                                final target = LatLng(hub.lat, hub.lng);
                                setState(() => _center = target);
                                _mapController.move(target, 14.8);
                                _refreshNearby();
                              },
                            ),
                          );
                        }).toList(),
                      ),
                    ),
                  ],
                  if (_isOffline || _pendingQueueCount > 0) ...[
                    const SizedBox(height: 6),
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 6,
                      ),
                      decoration: BoxDecoration(
                        color: GuzoPinColors.anbessaAmber.withOpacity(0.14),
                        borderRadius: BorderRadius.circular(10),
                        border: Border.all(color: GuzoPinColors.anbessaAmber),
                      ),
                      child: Row(
                        children: [
                          Icon(
                            Icons.cloud_off_outlined,
                            size: 16,
                            color: textColor,
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              _isOffline
                                  ? '${strings.offlineCache}${_cachedAt != null ? ' · ${EthiopianDateTime.formatTimestamp(_cachedAt!, lang: widget.lang, useEthiopianCalendar: widget.ethCalendarEnabled)}' : ''}'
                                  : '$_pendingQueueCount action(s) pending sync',
                              style: TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w600,
                                color: textColor,
                                fontFeatures: GuzoPinTheme.tabularNums,
                              ),
                            ),
                          ),
                          TextButton(
                            onPressed: _refreshNearby,
                            style: TextButton.styleFrom(
                              padding: const EdgeInsets.symmetric(horizontal: 8),
                              minimumSize: Size.zero,
                              tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                            ),
                            child: Text(strings.syncAction),
                          ),
                        ],
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),

          if (_activeRouteLegs.isNotEmpty)
            Positioned(
              left: 0,
              right: 0,
              bottom: MediaQuery.of(context).size.height * _sheetFraction + 14,
              child: Center(
                child: Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 14,
                    vertical: 8,
                  ),
                  decoration: BoxDecoration(
                    color: isDark
                        ? GuzoPinColors.nightSurface.withOpacity(0.95)
                        : GuzoPinColors.asphaltInk.withOpacity(0.94),
                    borderRadius: BorderRadius.circular(999),
                    border: Border.all(
                      color: isDark
                          ? GuzoPinColors.nightBorder
                          : Colors.white.withOpacity(0.16),
                    ),
                    boxShadow: const [
                      BoxShadow(
                        color: Color(0x280B1D3A),
                        blurRadius: 12,
                        offset: Offset(0, 4),
                      ),
                    ],
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Icon(
                        Icons.directions_car_rounded,
                        size: 15,
                        color: Colors.white,
                      ),
                      const SizedBox(width: 6),
                      Text(
                        () {
                          final km = (_activeRouteDistanceMeters / 1000)
                              .toStringAsFixed(1);
                          if (_activeRouteDurationSeconds > 0) {
                            final mins = (_activeRouteDurationSeconds / 60)
                                .round()
                                .clamp(1, 999);
                            return '~$mins min · $km km';
                          }
                          return '$km km';
                        }(),
                        style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                          color: Colors.white,
                          fontFeatures: [FontFeature.tabularFigures()],
                        ),
                      ),
                      const SizedBox(width: 8),
                      InkWell(
                        borderRadius: BorderRadius.circular(999),
                        onTap: () {
                          HapticFeedback.selectionClick();
                          setState(() {
                            _activeRouteLegs = const [];
                            _activeRouteDistanceMeters = 0;
                            _activeRouteDurationSeconds = 0;
                            _routeStops = const [];
                          });
                        },
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 8,
                            vertical: 3,
                          ),
                          decoration: BoxDecoration(
                            color: Colors.white.withOpacity(0.16),
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              const Icon(
                                Icons.close_rounded,
                                size: 13,
                                color: Colors.white,
                              ),
                              const SizedBox(width: 3),
                              Text(
                                widget.lang == AppLang.am ? 'አጽዳ' : 'Clear',
                                style: const TextStyle(
                                  fontSize: 11,
                                  fontWeight: FontWeight.w700,
                                  color: Colors.white,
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

          if (!_loading &&
              _movedCenter != null &&
              _lastQueriedCenter != null &&
              Geolocator.distanceBetween(
                    _movedCenter!.latitude,
                    _movedCenter!.longitude,
                    _lastQueriedCenter!.latitude,
                    _lastQueriedCenter!.longitude,
                  ) >
                  300)
            Positioned(
              left: 0,
              right: 0,
              bottom: MediaQuery.of(context).size.height * _sheetFraction + 14,
              child: Center(
                child: Material(
                  color: Colors.transparent,
                  child: InkWell(
                    borderRadius: BorderRadius.circular(999),
                    onTap: () {
                      HapticFeedback.selectionClick();
                      _refreshNearby();
                    },
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 14,
                        vertical: 9,
                      ),
                      decoration: BoxDecoration(
                        color: isDark
                            ? GuzoPinColors.nightSurface.withOpacity(0.94)
                            : GuzoPinColors.pureWhite.withOpacity(0.96),
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(
                          color: isDark
                              ? GuzoPinColors.nightBorder
                              : GuzoPinColors.borderSlate,
                        ),
                        boxShadow: const [
                          BoxShadow(
                            color: Color(0x220B1D3A),
                            blurRadius: 12,
                            offset: Offset(0, 4),
                          ),
                        ],
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(
                            Icons.refresh_rounded,
                            size: 16,
                            color: GuzoPinColors.minibusCobalt,
                          ),
                          const SizedBox(width: 6),
                          Text(
                            widget.lang == AppLang.am
                                ? 'እዚህ አካባቢ ፈልግ'
                                : 'Search this area',
                            style: TextStyle(
                              fontSize: 12.5,
                              fontWeight: FontWeight.w700,
                              color: isDark
                                  ? GuzoPinColors.nightText
                                  : GuzoPinColors.asphaltInk,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ),

          // Frosted-glass GPS + OSM / Satellite switcher (moves up with Nearby Spots)
          Positioned(
            right: 12,
            bottom: MediaQuery.of(context).size.height * _sheetFraction + 12,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.end,
              mainAxisSize: MainAxisSize.min,
              children: [
                Material(
                  color: Colors.transparent,
                  child: InkWell(
                    onTap: () {
                      HapticFeedback.selectionClick();
                      showModalBottomSheet<void>(
                        context: context,
                        isScrollControlled: true,
                        backgroundColor: Colors.transparent,
                        builder: (ctx) => AiAssistantSheet(
                          apiClient: widget.apiClient,
                          activeCity: _activeCity,
                          lang: widget.lang,
                          gpsLat: _gpsPosition?.latitude,
                          gpsLng: _gpsPosition?.longitude,
                          onOpenAuth: () => _openOnboarding(),
                          onExecuteActions: (actions) {
                            for (final act in actions) {
                              final type = act['type'] as String?;
                              if (type == 'show_route') {
                                final from = act['from'] as String? ?? '';
                                final to = act['to'] as String? ?? '';
                                _fromCtrl.text = from;
                                _toCtrl.text = to;
                                _refreshNearby();
                                final rawLegs =
                                    (act['legs'] as List<dynamic>?) ?? const [];
                                final legs = rawLegs
                                    .whereType<Map<String, dynamic>>()
                                    .map(PinModel.fromJson)
                                    .toList();
                                if (legs.isNotEmpty) {
                                  _showRouteForLegs(legs);
                                }
                                if (ctx.mounted) Navigator.of(ctx).pop();
                              } else if (type == 'focus_location') {
                                final lat = (act['lat'] as num?)?.toDouble();
                                final lng = (act['lng'] as num?)?.toDouble();
                                if (lat != null && lng != null) {
                                  final target = LatLng(lat, lng);
                                  setState(() => _center = target);
                                  _mapController.move(target, 14.5);
                                  _refreshNearby();
                                }
                                if (ctx.mounted) Navigator.of(ctx).pop();
                              } else if (type == 'pin_created') {
                                final rawPin = act['pin'];
                                if (rawPin is Map<String, dynamic>) {
                                  final created = PinModel.fromJson(rawPin);
                                  _areaPinsCache.clear();
                                  setState(() {
                                    _pins = [created, ..._pins];
                                    _center = LatLng(
                                      created.location.lat,
                                      created.location.lng,
                                    );
                                  });
                                  _mapController.move(_center, 14.5);
                                }
                                if (ctx.mounted) Navigator.of(ctx).pop();
                              } else if (type == 'switch_city') {
                                final slug = act['citySlug'] as String? ?? '';
                                final found = _cities
                                    .where((c) => c.slug == slug)
                                    .firstOrNull;
                                if (found != null) {
                                  _selectCity(found);
                                }
                              } else if (type == 'open_screen') {
                                if (ctx.mounted) Navigator.of(ctx).pop();
                                final screen = act['screen'] as String?;
                                if (screen == 'chat') {
                                  _openChat();
                                } else if (screen == 'notifications') {
                                  Navigator.of(context).push(
                                    MaterialPageRoute<void>(
                                      builder: (_) => NotificationsScreen(
                                        apiClient: widget.apiClient,
                                        initialNotifications: _notifications,
                                        lang: widget.lang,
                                      ),
                                    ),
                                  );
                                } else if (screen == 'profile' ||
                                    screen == 'auth' ||
                                    screen == 'cities') {
                                  _openOnboarding();
                                } else if (screen == 'pin_modal') {
                                  _openQuickPost(
                                    overrideLat: _center.latitude,
                                    overrideLng: _center.longitude,
                                  );
                                }
                              }
                            }
                          },
                        ),
                      );
                    },
                    borderRadius: BorderRadius.circular(14),
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 11,
                        vertical: 8,
                      ),
                      decoration: BoxDecoration(
                        gradient: const LinearGradient(
                          colors: [
                            Color(0xFF0F172A),
                            Color(0xFF1E3A8A),
                            Color(0xFF0F172A),
                          ],
                        ),
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(
                          color: const Color(0xFF38BDF8).withOpacity(0.55),
                        ),
                        boxShadow: [
                          BoxShadow(
                            color: const Color(0xFF0EA5E9).withOpacity(0.32),
                            blurRadius: 12,
                            offset: const Offset(0, 4),
                          ),
                        ],
                      ),
                      child: const Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(
                            Icons.auto_awesome,
                            size: 16,
                            color: Color(0xFF38BDF8),
                          ),
                          SizedBox(width: 5),
                          Text(
                            'AI',
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w800,
                              color: Colors.white,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: 8),
                Tooltip(
                  message: widget.lang == AppLang.am
                      ? 'በአቅራቢያዎ ያለውን ተርሚናል ያግኙ'
                      : 'Find nearest terminal to you',
                  child: _GlassIconButton(
                    tooltip: widget.lang == AppLang.am
                        ? 'በአቅራቢያዎ ያለውን ተርሚናል ያግኙ'
                        : 'Find nearest terminal to you',
                    glassBg: glassBg,
                    borderColor:
                        GuzoPinColors.minibusCobalt.withOpacity(0.45),
                    onTap: () async {
                      HapticFeedback.selectionClick();
                      await _centerOnGps(
                        moveMap: true,
                        snapToClosestTerminal: true,
                      );
                      await _refreshNearby();
                    },
                    icon: const Icon(
                      Icons.my_location,
                      size: 24,
                      color: GuzoPinColors.minibusCobalt,
                    ),
                  ),
                ),
                const SizedBox(height: 8),
                ClipRRect(
                  borderRadius: BorderRadius.circular(12),
                  child: BackdropFilter(
                    filter: ImageFilter.blur(sigmaX: 14, sigmaY: 14),
                    child: Container(
                      padding: const EdgeInsets.all(3),
                      decoration: BoxDecoration(
                        color: glassBg,
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: borderColor),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          _SegmentChip(
                            label: widget.lang == AppLang.am
                                ? 'ቬክተር'
                                : 'Vector',
                            selected: !_useSatelliteLayer,
                            textColor: textColor,
                            onTap: () {
                              HapticFeedback.selectionClick();
                              setState(() => _useSatelliteLayer = false);
                            },
                          ),
                          _SegmentChip(
                            label: widget.lang == AppLang.am
                                ? 'ሳተላይት'
                                : 'Satellite',
                            selected: _useSatelliteLayer,
                            textColor: textColor,
                            onTap: () {
                              HapticFeedback.selectionClick();
                              setState(() => _useSatelliteLayer = true);
                            },
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),

          // Bottom sheet list of nearby pins & transfer hubs
          DraggableScrollableSheet(
            controller: _sheetController,
            initialChildSize: 0.28,
            minChildSize: 0.14,
            maxChildSize: 0.72,
            builder: (context, scrollController) {
              return Container(
                decoration: BoxDecoration(
                  color: panelBg,
                  borderRadius: const BorderRadius.vertical(top: Radius.circular(18)),
                  border: Border.all(color: borderColor, width: 1),
                ),
                child: ListView(
                  controller: scrollController,
                  padding: const EdgeInsets.fromLTRB(14, 10, 14, 110),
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
                    const SizedBox(height: 10),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          '${strings.nearbySpots} (${_pins.length})',
                          style: TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.w700,
                            color: textColor,
                            fontFeatures: GuzoPinTheme.tabularNums,
                          ),
                        ),
                        if (_fromCtrl.text.isNotEmpty || _toCtrl.text.isNotEmpty)
                          Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              if (_fromCtrl.text.trim().isNotEmpty &&
                                  _toCtrl.text.trim().isNotEmpty)
                                TextButton.icon(
                                  onPressed: _saveCurrentCommute,
                                  icon: const Icon(
                                    Icons.bookmark_add_outlined,
                                    size: 16,
                                  ),
                                  label: Text(strings.saveCommuteAction),
                                ),
                              TextButton(
                                onPressed: () {
                                  _fromCtrl.clear();
                                  _toCtrl.clear();
                                  _transferRoutes = const [];
                                  _multiLegRoutes = const [];
                                  _activeRouteLegs = const [];
                                  _routeStops = const [];
                                  _refreshNearby();
                                },
                                child: Text(strings.clearRoute),
                              ),
                            ],
                          ),
                      ],
                    ),
                    if (_savedCommutes.isNotEmpty) ...[
                      const SizedBox(height: 8),
                      ..._savedCommutes.take(3).map((commute) {
                        return Padding(
                          padding: const EdgeInsets.only(bottom: 8),
                          child: Container(
                            decoration: BoxDecoration(
                              color: isDark
                                  ? const Color(0xFF11161E)
                                  : GuzoPinColors.pureWhite,
                              borderRadius: BorderRadius.circular(16),
                              border: Border.all(color: borderColor),
                            ),
                            child: ClipRRect(
                              borderRadius: BorderRadius.circular(16),
                              child: Stack(
                                children: [
                                  Positioned.fill(
                                    child: Opacity(
                                      opacity: isDark ? 0.22 : 0.10,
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
                                          begin: Alignment.centerLeft,
                                          end: Alignment.centerRight,
                                          colors: [
                                            (isDark
                                                    ? const Color(0xFF11161E)
                                                    : GuzoPinColors.pureWhite)
                                                .withOpacity(0.95),
                                            Colors.white.withOpacity(
                                                isDark ? 0.10 : 0.40),
                                            Colors.transparent,
                                          ],
                                        ),
                                      ),
                                    ),
                                  ),
                                  Material(
                                    color: Colors.transparent,
                                    child: InkWell(
                                      onTap: () {
                                        _fromCtrl.text = commute.fromPlace;
                                        _toCtrl.text = commute.toPlace;
                                        _refreshNearby();
                                      },
                                      child: Padding(
                                        padding: const EdgeInsets.symmetric(
                                          horizontal: 14,
                                          vertical: 11,
                                        ),
                                        child: Row(
                                          children: [
                                            const Icon(
                                              Icons.bookmark_rounded,
                                              size: 20,
                                              color: Color(0xFFF59E0B),
                                            ),
                                            const SizedBox(width: 12),
                                            Expanded(
                                              child: Column(
                                                crossAxisAlignment:
                                                    CrossAxisAlignment.start,
                                                children: [
                                                  Text(
                                                    commute.label.isNotEmpty
                                                        ? commute.label
                                                        : 'Saved commute',
                                                    maxLines: 1,
                                                    overflow:
                                                        TextOverflow.ellipsis,
                                                    style: TextStyle(
                                                      fontSize: 13,
                                                      fontWeight:
                                                          FontWeight.w700,
                                                      color: textColor,
                                                    ),
                                                  ),
                                                  const SizedBox(height: 1),
                                                  Text(
                                                    '${commute.fromPlace} → ${commute.toPlace}',
                                                    maxLines: 1,
                                                    overflow:
                                                        TextOverflow.ellipsis,
                                                    style: TextStyle(
                                                      fontSize: 11.5,
                                                      color: mutedColor,
                                                    ),
                                                  ),
                                                ],
                                              ),
                                            ),
                                            IconButton(
                                              visualDensity:
                                                  VisualDensity.compact,
                                              icon: Icon(
                                                Icons.delete_outline_rounded,
                                                size: 16,
                                                color: mutedColor,
                                              ),
                                              onPressed: () =>
                                                  _deleteSavedCommute(
                                                      commute.id),
                                            ),
                                            Icon(
                                              Icons.chevron_right_rounded,
                                              size: 18,
                                              color: mutedColor,
                                            ),
                                          ],
                                        ),
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        );
                      }),
                    ],
                    if (_multiLegRoutes.isNotEmpty) ...[
                      const SizedBox(height: 10),
                      Text(
                        strings.transferRoutesTitle,
                        style: TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w700,
                          color: textColor,
                        ),
                      ),
                      const SizedBox(height: 6),
                      ..._multiLegRoutes.take(4).map((mr) => Container(
                            margin: const EdgeInsets.only(bottom: 8),
                            padding: const EdgeInsets.all(10),
                            decoration: BoxDecoration(
                              color: cardBg,
                              borderRadius: BorderRadius.circular(12),
                              border: Border.all(
                                color: const Color(0xFF3B82F6).withOpacity(0.45),
                              ),
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: [
                                    Expanded(
                                      child: Text(
                                        '${mr.totalHops} legs: ${mr.hubs.join(' → ')}${mr.totalDistanceKm != null ? ' • ~${mr.totalDistanceKm!.toStringAsFixed(1)} km' : ''}',
                                        style: const TextStyle(
                                          fontSize: 13,
                                          fontWeight: FontWeight.w800,
                                          color: Color(0xFF2563EB),
                                        ),
                                      ),
                                    ),
                                    Text(
                                      mr.combinedFareLabel,
                                      style: const TextStyle(
                                        fontSize: 12.5,
                                        fontWeight: FontWeight.w900,
                                        color: Color(0xFF2563EB),
                                        fontFeatures: GuzoPinTheme.tabularNums,
                                      ),
                                    ),
                                    const SizedBox(width: 8),
                                    InkWell(
                                      onTap: () => _showRouteForLegs(mr.legs),
                                      child: Container(
                                        padding: const EdgeInsets.symmetric(
                                          horizontal: 8,
                                          vertical: 4,
                                        ),
                                        decoration: BoxDecoration(
                                          color: const Color(0xFF2563EB),
                                          borderRadius:
                                              BorderRadius.circular(8),
                                        ),
                                        child: Text(
                                          widget.lang == AppLang.am
                                              ? 'ካርታ'
                                              : 'Map',
                                          style: const TextStyle(
                                            fontSize: 11,
                                            fontWeight: FontWeight.w700,
                                            color: Colors.white,
                                          ),
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 6),
                                ...mr.legs.asMap().entries.map((entry) {
                                  final idx = entry.key;
                                  final leg = entry.value;
                                  return InkWell(
                                    onTap: () => _focusPinOnMap(leg),
                                    child: Padding(
                                      padding: const EdgeInsets.symmetric(
                                        vertical: 3,
                                      ),
                                      child: Text(
                                        '${idx + 1}. ${leg.fromPlace} → ${leg.toPlace}${leg.isReverse ? ' (Return unconfirmed)' : ''}  |  ${strings.transportLabel(leg.transportType)}  |  ${leg.fareLabel}',
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: TextStyle(
                                          fontSize: 12,
                                          fontWeight: FontWeight.w600,
                                          color: textColor,
                                        ),
                                      ),
                                    ),
                                  );
                                }),
                              ],
                            ),
                          )),
                    ] else if (_transferRoutes.isNotEmpty) ...[
                      const SizedBox(height: 10),
                      Text(
                        strings.transferRoutesTitle,
                        style: TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w700,
                          color: textColor,
                        ),
                      ),
                      const SizedBox(height: 6),
                      ..._transferRoutes.map((route) => Container(
                            margin: const EdgeInsets.only(bottom: 8),
                            padding: const EdgeInsets.all(10),
                            decoration: BoxDecoration(
                              color: cardBg,
                              borderRadius: BorderRadius.circular(12),
                              border: Border.all(
                                color: const Color(0xFF3B82F6).withOpacity(0.45),
                              ),
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: [
                                    Expanded(
                                      child: Text(
                                        '${strings.viaHub} ${route.transferHub}',
                                        style: const TextStyle(
                                          fontSize: 13,
                                          fontWeight: FontWeight.w800,
                                          color: Color(0xFF2563EB),
                                        ),
                                      ),
                                    ),
                                    ShaderMask(
                                      shaderCallback: (bounds) => LinearGradient(
                                        colors: Theme.of(context).brightness ==
                                                Brightness.dark
                                            ? const [
                                                Color(0xFF60A5FA),
                                                Color(0xFF94A3B8),
                                              ]
                                            : const [
                                                Color(0xFF2563EB),
                                                Color(0xFF64748B),
                                              ],
                                      ).createShader(bounds),
                                      child: Text(
                                        route.combinedFareLabel,
                                        style: const TextStyle(
                                          fontSize: 12.5,
                                          fontWeight: FontWeight.w900,
                                          color: Colors.white,
                                          fontFeatures: GuzoPinTheme.tabularNums,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 6),
                                InkWell(
                                  onTap: () => _focusPinOnMap(route.leg1),
                                  child: Padding(
                                    padding: const EdgeInsets.symmetric(vertical: 3),
                                    child: Text(
                                      '${strings.leg1Label}: ${route.leg1.fromPlace} → ${route.leg1.toPlace}  |  ${strings.transportLabel(route.leg1.transportType)}  |  ${route.leg1.fareLabel}',
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: TextStyle(
                                        fontSize: 12,
                                        fontWeight: FontWeight.w600,
                                        color: textColor,
                                      ),
                                    ),
                                  ),
                                ),
                                InkWell(
                                  onTap: () => _focusPinOnMap(route.leg2),
                                  child: Padding(
                                    padding: const EdgeInsets.symmetric(vertical: 3),
                                    child: Text(
                                      '${strings.leg2Label}: ${route.leg2.fromPlace} → ${route.leg2.toPlace}  |  ${strings.transportLabel(route.leg2.transportType)}  |  ${route.leg2.fareLabel}',
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: TextStyle(
                                        fontSize: 12,
                                        fontWeight: FontWeight.w600,
                                        color: textColor,
                                      ),
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          )),
                    ] else if (_transferHubs.isNotEmpty) ...[
                      const SizedBox(height: 6),
                      ..._transferHubs.map((hub) => Container(
                            margin: const EdgeInsets.only(bottom: 8),
                            padding: const EdgeInsets.all(10),
                            decoration: BoxDecoration(
                              color: GuzoPinColors.anbessaAmber
                                  .withOpacity(0.08),
                              borderRadius: BorderRadius.circular(10),
                              border: Border.all(
                                color: GuzoPinColors.anbessaAmber
                                    .withOpacity(0.4),
                              ),
                            ),
                            child: Text(
                              'Transfer via ${hub.hubName} (${hub.firstLegPins.length} + ${hub.secondLegPins.length} spots)',
                              style: TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w600,
                                color: textColor,
                              ),
                            ),
                          )),
                    ],
                    if (_pins.isEmpty)
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 24),
                        child: Text(
                          strings.noSpotsFound,
                          textAlign: TextAlign.center,
                          style: TextStyle(color: mutedColor),
                        ),
                      )
                    else
                      ..._pins.map((pin) => _PinListCard(
                            pin: pin,
                            lang: widget.lang,
                            ethCalendarEnabled: widget.ethCalendarEnabled,
                            onTap: () => _openPinDetail(pin),
                          )),
                  ],
                ),
              );
            },
          ),

          // Dismissible "Want to pin a taxi spot right here?" GPS prompt
          if (_shouldShowPinHereCard)
            Positioned(
              left: 12,
              right: 12,
              bottom: 78,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                decoration: BoxDecoration(
                  color: cardBg,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: GuzoPinColors.minibusCobalt),
                ),
                child: Row(
                  children: [
                    const Icon(
                      Icons.my_location,
                      size: 18,
                      color: GuzoPinColors.minibusCobalt,
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        strings.pinHereQuestion,
                        style: TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w600,
                          color: textColor,
                        ),
                      ),
                    ),
                    TextButton(
                      onPressed: () {
                        final pos = _gpsPosition!;
                        _openQuickPost(
                          overrideLat: pos.latitude,
                          overrideLng: pos.longitude,
                        );
                      },
                      child: Text(strings.yesPinHere),
                    ),
                    IconButton(
                      visualDensity: VisualDensity.compact,
                      onPressed: () async {
                        await widget.apiClient.cache
                            .setPinHerePromptDismissed(true);
                        if (mounted) setState(() => _pinHereDismissed = true);
                      },
                      icon: Icon(Icons.close, size: 18, color: mutedColor),
                    ),
                  ],
                ),
              ),
            ),

          Positioned(
            top: 0,
            left: 0,
            right: 0,
            child: AnimatedTopNotice(
              notice: _topNotice,
              onDismiss: _dismissTopNotice,
            ),
          ),

          if (_showTour)
            FeatureTourOverlay(
              lang: widget.lang,
              onDismiss: () async {
                await widget.apiClient.cache.setTourSeen(true);
                if (mounted) setState(() => _showTour = false);
              },
            ),
        ],
        ),
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => _openQuickPost(),
        backgroundColor: GuzoPinColors.minibusCobalt,
        foregroundColor: GuzoPinColors.pureWhite,
        elevation: 0,
        icon: const Icon(Icons.add_location_alt_outlined),
        label: Text(
          strings.pinSpot,
          style: const TextStyle(fontWeight: FontWeight.w700),
        ),
      ),
    );
  }
}

class _CitySwitcherSheet extends StatefulWidget {
  final List<EthiopianCity> cities;
  final String activeSlug;
  final AppLang lang;
  final ValueChanged<EthiopianCity> onSelect;
  final VoidCallback onPackAndGo;

  const _CitySwitcherSheet({
    required this.cities,
    required this.activeSlug,
    required this.lang,
    required this.onSelect,
    required this.onPackAndGo,
  });

  @override
  State<_CitySwitcherSheet> createState() => _CitySwitcherSheetState();
}

class _CitySwitcherSheetState extends State<_CitySwitcherSheet> {
  String _query = '';

  @override
  Widget build(BuildContext context) {
    final strings = AppStrings.of(widget.lang);
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final sheetBg = isDark ? GuzoPinColors.nightAsphalt : GuzoPinColors.sunlitChalk;
    final borderColor = isDark ? GuzoPinColors.nightBorder : GuzoPinColors.borderSlate;
    final textColor = isDark ? GuzoPinColors.nightText : GuzoPinColors.asphaltInk;
    final mutedColor = isDark ? GuzoPinColors.nightMuted : GuzoPinColors.mutedInk;

    final filtered = widget.cities.where((c) {
      if (_query.isEmpty) return true;
      final q = _query.toLowerCase();
      return c.name.toLowerCase().contains(q) ||
          c.nameAm.contains(_query) ||
          c.region.toLowerCase().contains(q);
    }).toList();

    return Container(
      height: MediaQuery.of(context).size.height * 0.7,
      decoration: BoxDecoration(
        color: sheetBg,
        borderRadius: const BorderRadius.vertical(top: Radius.circular(18)),
        border: Border.all(color: borderColor, width: 1),
      ),
      padding: EdgeInsets.fromLTRB(
        16,
        12,
        16,
        16 + MediaQuery.of(context).padding.bottom,
      ),
      child: Column(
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
            children: [
              PillBackButton(
                onPressed: () => Navigator.of(context).pop(),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  '${strings.selectCity} (${widget.cities.length})',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 17,
                    fontWeight: FontWeight.w700,
                    color: textColor,
                  ),
                ),
              ),
              OutlinedButton.icon(
                onPressed: widget.onPackAndGo,
                icon: const Icon(Icons.download_for_offline_outlined, size: 15),
                label: Text(
                  strings.packAndGo,
                  style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600),
                ),
                style: OutlinedButton.styleFrom(
                  shape: const StadiumBorder(),
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
                  minimumSize: Size.zero,
                  tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Container(
            decoration: BoxDecoration(
              color: isDark ? GuzoPinColors.nightSurface : GuzoPinColors.pureWhite,
              borderRadius: BorderRadius.circular(999),
              border: Border.all(color: borderColor),
            ),
            padding: const EdgeInsets.symmetric(horizontal: 14),
            child: TextField(
              onChanged: (v) => setState(() => _query = v.trim()),
              decoration: InputDecoration(
                border: InputBorder.none,
                enabledBorder: InputBorder.none,
                focusedBorder: InputBorder.none,
                filled: false,
                hintText: strings.searchCityHint,
                icon: Icon(Icons.search, size: 18, color: mutedColor),
                isDense: true,
              ),
            ),
          ),
          const SizedBox(height: 12),
          Expanded(
            child: ListView.separated(
              itemCount: filtered.length,
              separatorBuilder: (_, __) => const SizedBox(height: 8),
              itemBuilder: (context, idx) {
                final city = filtered[idx];
                final isActive = city.slug == widget.activeSlug;
                final cardColor = isDark
                    ? GuzoPinColors.nightSurface
                    : GuzoPinColors.pureWhite;
                return InkWell(
                  onTap: () => widget.onSelect(city),
                  borderRadius: BorderRadius.circular(16),
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 14,
                      vertical: 12,
                    ),
                    decoration: BoxDecoration(
                      color: isActive
                          ? GuzoPinColors.minibusCobalt.withOpacity(isDark ? 0.16 : 0.08)
                          : cardColor,
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(
                        color: isActive
                            ? GuzoPinColors.minibusCobalt
                            : borderColor,
                      ),
                    ),
                    child: Row(
                      children: [
                        Container(
                          width: 36,
                          height: 36,
                          decoration: BoxDecoration(
                            color: isActive
                                ? GuzoPinColors.minibusCobalt
                                : (isDark
                                    ? Colors.white.withOpacity(0.06)
                                    : Colors.black.withOpacity(0.04)),
                            shape: BoxShape.circle,
                          ),
                          child: Icon(
                            Icons.location_city_rounded,
                            size: 18,
                            color: isActive ? Colors.white : mutedColor,
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                city.localizedName(widget.lang),
                                style: TextStyle(
                                  fontSize: 14.5,
                                  fontWeight: FontWeight.w700,
                                  color: isActive
                                      ? GuzoPinColors.minibusCobalt
                                      : textColor,
                                ),
                              ),
                              const SizedBox(height: 2),
                              Text(
                                '${city.name} · ${city.region}',
                                style: TextStyle(fontSize: 11.5, color: mutedColor),
                              ),
                            ],
                          ),
                        ),
                        if (city.hubs.isNotEmpty)
                          Container(
                            margin: const EdgeInsets.only(right: 8),
                            padding: const EdgeInsets.symmetric(
                              horizontal: 8,
                              vertical: 3,
                            ),
                            decoration: BoxDecoration(
                              color: isDark
                                  ? Colors.white.withOpacity(0.07)
                                  : Colors.black.withOpacity(0.05),
                              borderRadius: BorderRadius.circular(999),
                            ),
                            child: Text(
                              '${city.hubs.length} hubs',
                              style: TextStyle(
                                fontSize: 10.5,
                                fontWeight: FontWeight.w600,
                                color: mutedColor,
                                fontFeatures: GuzoPinTheme.tabularNums,
                              ),
                            ),
                          ),
                        if (isActive)
                          const Icon(
                            Icons.check_circle_rounded,
                            color: GuzoPinColors.minibusCobalt,
                            size: 20,
                          ),
                      ],
                    ),
                  ),
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}

class _FilterChip extends StatelessWidget {
  final String label;
  final TransportType? transportType;
  final bool selected;
  final VoidCallback onTap;

  const _FilterChip({
    required this.label,
    this.transportType,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final cardBg = isDark
        ? const Color(0xFF0F172A).withOpacity(0.76)
        : Colors.white.withOpacity(0.84);
    final textColor = isDark ? GuzoPinColors.nightText : GuzoPinColors.asphaltInk;
    final borderColor = selected
        ? GuzoPinColors.minibusCobalt
        : (isDark
            ? Colors.white.withOpacity(0.14)
            : Colors.black.withOpacity(0.10));

    return Padding(
      padding: const EdgeInsets.only(right: 7),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(14),
        child: BackdropFilter(
          filter: ImageFilter.blur(sigmaX: 14, sigmaY: 14),
          child: Material(
            color: selected
                ? GuzoPinColors.minibusCobalt.withOpacity(isDark ? 0.34 : 0.16)
                : cardBg,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(14),
              side: BorderSide(
                color: borderColor,
                width: selected ? 1.8 : 1.0,
              ),
            ),
            child: InkWell(
              onTap: onTap,
              borderRadius: BorderRadius.circular(14),
              child: Container(
                height: 62,
                constraints: BoxConstraints(minWidth: transportType == null ? 54 : 70),
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    if (transportType != null) ...[
                      Image.asset(
                        'assets/transport/${transportType!.apiValue}.png',
                        width: 44,
                        height: 30,
                        fit: BoxFit.contain,
                        errorBuilder: (_, __, ___) => Icon(
                          transportModeIcon(transportType!),
                          size: 22,
                          color: selected ? GuzoPinColors.minibusCobalt : textColor,
                        ),
                      ),
                      const SizedBox(height: 3),
                    ] else ...[
                      Icon(
                        Icons.grid_view_rounded,
                        size: 20,
                        color: selected ? GuzoPinColors.minibusCobalt : textColor,
                      ),
                      const SizedBox(height: 5),
                    ],
                    Text(
                      label,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontSize: 10.5,
                        fontWeight: FontWeight.w700,
                        color: selected
                            ? (isDark
                                ? GuzoPinColors.pureWhite
                                : GuzoPinColors.minibusCobalt)
                            : textColor,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _PinListCard extends StatefulWidget {
  final PinModel pin;
  final AppLang lang;
  final bool ethCalendarEnabled;
  final VoidCallback onTap;

  const _PinListCard({
    required this.pin,
    required this.lang,
    required this.ethCalendarEnabled,
    required this.onTap,
  });

  @override
  State<_PinListCard> createState() => _PinListCardState();
}

class _PinListCardState extends State<_PinListCard> {
  double _tiltX = 0.0;
  double _tiltY = 0.0;
  bool _isInteracting = false;

  void _updateTilt(Offset localPosition) {
    final box = context.findRenderObject() as RenderBox?;
    if (box == null || !box.hasSize) return;
    final halfW = box.size.width / 2;
    final halfH = box.size.height / 2;
    if (halfW <= 0 || halfH <= 0) return;

    final nextX = ((localPosition.dx - halfW) / halfW).clamp(-1.0, 1.0);
    final nextY = ((localPosition.dy - halfH) / halfH).clamp(-1.0, 1.0);
    if ((nextX - _tiltX).abs() > 0.01 ||
        (nextY - _tiltY).abs() > 0.01 ||
        !_isInteracting) {
      setState(() {
        _tiltX = nextX;
        _tiltY = nextY;
        _isInteracting = true;
      });
    }
  }

  void _resetTilt() {
    if (_tiltX != 0.0 || _tiltY != 0.0 || _isInteracting) {
      setState(() {
        _tiltX = 0.0;
        _tiltY = 0.0;
        _isInteracting = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final pin = widget.pin;
    final lang = widget.lang;
    final strings = AppStrings.of(lang);
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final cardBg = isDark ? const Color(0xFF11161E) : GuzoPinColors.pureWhite;
    final borderColor = isDark
        ? Colors.white.withOpacity(0.09)
        : GuzoPinColors.borderSlate;
    final textColor = isDark ? GuzoPinColors.nightText : GuzoPinColors.asphaltInk;
    final mutedColor = isDark ? GuzoPinColors.nightMuted : GuzoPinColors.mutedInk;
    final modeColor = pin.alertType?.color ??
        pin.transportType.adaptiveBadgeColor(Theme.of(context).brightness);

    final double? terminalDistM = pin.distanceMeters;
    final String? terminalDistLabel = terminalDistM == null
        ? null
        : (terminalDistM >= 1000
            ? '${(terminalDistM / 1000).toStringAsFixed(1)} km'
            : '${terminalDistM.round()} m');
    final double? routeDistM = pin.routeDistanceMeters;
    final String? routeDistLabel = routeDistM == null
        ? null
        : (routeDistM >= 1000
            ? '${(routeDistM / 1000).toStringAsFixed(1)} km'
            : '${routeDistM.round()} m');
    final bool hasFare = pin.fareMinEtb != null || pin.fareMaxEtb != null;

    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Listener(
        behavior: HitTestBehavior.translucent,
        onPointerMove: (event) => _updateTilt(event.localPosition),
        onPointerUp: (_) => _resetTilt(),
        onPointerCancel: (_) => _resetTilt(),
        child: TweenAnimationBuilder<Offset>(
          tween: Tween<Offset>(
            begin: Offset.zero,
            end: Offset(_tiltX, _tiltY),
          ),
          duration: _isInteracting
              ? const Duration(milliseconds: 70)
              : const Duration(milliseconds: 380),
          curve: _isInteracting ? Curves.easeOut : Curves.easeOutBack,
          builder: (context, tilt, _) {
            final tx = tilt.dx;
            final ty = tilt.dy;

            return Transform(
              alignment: Alignment.center,
              transform: Matrix4.identity()
                ..setEntry(3, 2, 0.0014)
                ..rotateX(ty * 0.08)
                ..rotateY(-tx * 0.08),
              child: Container(
                decoration: BoxDecoration(
                  color: cardBg,
                  borderRadius: BorderRadius.circular(18),
                  border: Border.all(color: borderColor, width: 1.0),
                  boxShadow: [
                    BoxShadow(
                      color: Colors.black.withOpacity(isDark ? 0.30 : 0.06),
                      blurRadius: 14,
                      offset: const Offset(0, 4),
                    ),
                  ],
                ),
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(18),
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
                              begin: Alignment(-0.8, -0.9),
                              end: Alignment(0.9, 0.9),
                              colors: isDark
                                  ? [
                                      Colors.white.withOpacity(0.03),
                                      Colors.white.withOpacity(0.13),
                                      const Color(0xFF94A3B8).withOpacity(0.04),
                                    ]
                                  : [
                                      Colors.white.withOpacity(0.75),
                                      const Color(0xFFEFF6FF).withOpacity(0.55),
                                      Colors.white.withOpacity(0.85),
                                    ],
                            ),
                          ),
                        ),
                      ),
                      Positioned.fill(
                        child: DecoratedBox(
                          decoration: BoxDecoration(
                            gradient: RadialGradient(
                              center: const Alignment(-0.68, 0.0),
                              radius: 0.65,
                              colors: [
                                modeColor.withOpacity(isDark ? 0.14 : 0.08),
                                Colors.transparent,
                              ],
                            ),
                          ),
                        ),
                      ),
                      Material(
                        color: Colors.transparent,
                        child: InkWell(
                          onTap: () {
                            HapticFeedback.selectionClick();
                            widget.onTap();
                          },
                          borderRadius: BorderRadius.circular(18),
                          child: Padding(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 14,
                              vertical: 12,
                            ),
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.center,
                              children: [
                                SizedBox(
                                  width: 76,
                                  height: 54,
                                  child: Image.asset(
                                    'assets/transport/${pin.transportType.apiValue}.png',
                                    fit: BoxFit.contain,
                                    errorBuilder: (_, __, ___) => Icon(
                                      transportModeIcon(pin.transportType),
                                      color: modeColor,
                                      size: 36,
                                    ),
                                  ),
                                ),
                                const SizedBox(width: 12),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        strings
                                            .transportLabel(pin.transportType)
                                            .toUpperCase(),
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: TextStyle(
                                          fontSize: 10.5,
                                          fontWeight: FontWeight.w700,
                                          letterSpacing: 0.7,
                                          color: mutedColor,
                                        ),
                                      ),
                                      const SizedBox(height: 2),
                                      Text(
                                        '${pin.fromPlace} → ${pin.toPlace}',
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: TextStyle(
                                          fontSize: 15,
                                          fontWeight: FontWeight.w700,
                                          color: textColor,
                                          letterSpacing: -0.2,
                                        ),
                                      ),
                                      const SizedBox(height: 6),
                                      Row(
                                        children: [
                                          if (hasFare)
                                            Container(
                                              padding:
                                                  const EdgeInsets.symmetric(
                                                horizontal: 9,
                                                vertical: 3,
                                              ),
                                              decoration: BoxDecoration(
                                                color: const Color(0xFF14402E),
                                                borderRadius:
                                                    BorderRadius.circular(999),
                                                border: Border.all(
                                                  color: const Color(0xFF1F6F50)
                                                      .withOpacity(0.6),
                                                ),
                                              ),
                                              child: Row(
                                                mainAxisSize: MainAxisSize.min,
                                                children: [
                                                  const Icon(
                                                    Icons
                                                        .confirmation_number_outlined,
                                                    size: 12,
                                                    color: Color(0xFFE6F4EC),
                                                  ),
                                                  const SizedBox(width: 4),
                                                  Text(
                                                    pin.fareLabel,
                                                    style: const TextStyle(
                                                      fontSize: 11,
                                                      fontWeight:
                                                          FontWeight.w700,
                                                      color: Color(0xFFE6F4EC),
                                                      fontFeatures:
                                                          GuzoPinTheme
                                                              .tabularNums,
                                                    ),
                                                  ),
                                                ],
                                              ),
                                            )
                                          else if (pin.alertType != null)
                                            Container(
                                              padding:
                                                  const EdgeInsets.symmetric(
                                                horizontal: 9,
                                                vertical: 3,
                                              ),
                                              decoration: BoxDecoration(
                                                color: pin.alertType!.color
                                                    .withOpacity(0.14),
                                                borderRadius:
                                                    BorderRadius.circular(999),
                                              ),
                                              child: Text(
                                                strings
                                                    .alertLabel(pin.alertType!),
                                                style: TextStyle(
                                                  fontSize: 11,
                                                  fontWeight: FontWeight.w700,
                                                  color: pin.alertType!.color,
                                                ),
                                              ),
                                            ),
                                          if (terminalDistLabel != null) ...[
                                            if (hasFare || pin.alertType != null)
                                              const SizedBox(width: 8),
                                            Icon(
                                              Icons.directions_walk_rounded,
                                              size: 13,
                                              color: mutedColor,
                                            ),
                                            const SizedBox(width: 3),
                                            Flexible(
                                              child: Text(
                                                widget.lang == AppLang.am
                                                    ? 'ተርሚናል $terminalDistLabel'
                                                    : 'Terminal $terminalDistLabel away',
                                                maxLines: 1,
                                                overflow: TextOverflow.ellipsis,
                                                style: TextStyle(
                                                  fontSize: 11,
                                                  fontWeight: FontWeight.w500,
                                                  color: mutedColor,
                                                  fontFeatures:
                                                      GuzoPinTheme.tabularNums,
                                                ),
                                              ),
                                            ),
                                          ],
                                        ],
                                      ),
                                    ],
                                  ),
                                ),
                                const SizedBox(width: 8),
                                Column(
                                  crossAxisAlignment: CrossAxisAlignment.end,
                                  mainAxisAlignment:
                                      MainAxisAlignment.spaceBetween,
                                  children: [
                                    Text(
                                      routeDistLabel ?? '',
                                      style: TextStyle(
                                        fontSize: 12,
                                        fontWeight: FontWeight.w600,
                                        color: isDark
                                            ? Colors.white.withOpacity(0.78)
                                            : mutedColor,
                                        fontFeatures: GuzoPinTheme.tabularNums,
                                      ),
                                    ),
                                    const SizedBox(height: 12),
                                    Container(
                                      width: 28,
                                      height: 28,
                                      decoration: BoxDecoration(
                                        shape: BoxShape.circle,
                                        color: isDark
                                            ? Colors.white.withOpacity(0.08)
                                            : Colors.black.withOpacity(0.05),
                                      ),
                                      child: Icon(
                                        Icons.chevron_right_rounded,
                                        size: 18,
                                        color: isDark
                                            ? Colors.white.withOpacity(0.75)
                                            : mutedColor,
                                      ),
                                    ),
                                  ],
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            );
          },
        ),
      ),
    );
  }
}

class _GlassPill extends StatelessWidget {
  const _GlassPill({
    required this.glassBg,
    required this.borderColor,
    required this.onTap,
    required this.child,
    this.padding = const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
  });

  final Color glassBg;
  final Color borderColor;
  final VoidCallback onTap;
  final Widget child;
  final EdgeInsetsGeometry padding;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(12),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withOpacity(0.08),
            blurRadius: 10,
            offset: const Offset(0, 2),
          ),
        ],
      ),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(12),
        child: BackdropFilter(
          filter: ImageFilter.blur(sigmaX: 16, sigmaY: 16),
          child: Material(
            color: glassBg,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(12),
              side: BorderSide(color: borderColor),
            ),
            child: InkWell(
              onTap: onTap,
              borderRadius: BorderRadius.circular(12),
              child: Padding(
                padding: padding,
                child: child,
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _GlassIconButton extends StatelessWidget {
  const _GlassIconButton({
    required this.tooltip,
    required this.glassBg,
    required this.borderColor,
    required this.onTap,
    required this.icon,
  });

  final String tooltip;
  final Color glassBg;
  final Color borderColor;
  final VoidCallback onTap;
  final Widget icon;

  @override
  Widget build(BuildContext context) {
    return Tooltip(
      message: tooltip,
      child: Container(
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(12),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withOpacity(0.08),
              blurRadius: 10,
              offset: const Offset(0, 2),
            ),
          ],
        ),
        child: ClipRRect(
          borderRadius: BorderRadius.circular(12),
          child: BackdropFilter(
            filter: ImageFilter.blur(sigmaX: 16, sigmaY: 16),
            child: Material(
              color: glassBg,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(12),
                side: BorderSide(color: borderColor),
              ),
              child: InkWell(
                onTap: onTap,
                borderRadius: BorderRadius.circular(12),
                child: Padding(
                  padding: const EdgeInsets.all(7),
                  child: icon,
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _SegmentChip extends StatelessWidget {
  const _SegmentChip({
    required this.label,
    required this.selected,
    required this.textColor,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final Color textColor;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(9),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
        decoration: BoxDecoration(
          color: selected ? GuzoPinColors.minibusCobalt : Colors.transparent,
          borderRadius: BorderRadius.circular(9),
        ),
        child: Text(
          label,
          style: TextStyle(
            fontSize: 11.5,
            fontWeight: FontWeight.w700,
            color: selected ? GuzoPinColors.pureWhite : textColor,
          ),
        ),
      ),
    );
  }
}

class _NearestTerminalTooltipBadge extends StatelessWidget {
  final String name;
  final double distanceMeters;
  final AppLang lang;
  final bool isDark;
  final VoidCallback onDismiss;

  const _NearestTerminalTooltipBadge({
    required this.name,
    required this.distanceMeters,
    required this.lang,
    required this.isDark,
    required this.onDismiss,
  });

  @override
  Widget build(BuildContext context) {
    final distLabel = distanceMeters < 1000
        ? '${distanceMeters.round()} m'
        : '${(distanceMeters / 1000).toStringAsFixed(1)} km';
    final bg = isDark ? const Color(0xFF0F172A) : GuzoPinColors.pureWhite;
    const border = GuzoPinColors.minibusCobalt;
    final fg = isDark ? GuzoPinColors.nightText : GuzoPinColors.asphaltInk;
    final muted = isDark ? GuzoPinColors.nightMuted : GuzoPinColors.mutedInk;

    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
          decoration: BoxDecoration(
            color: bg,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: border, width: 2),
            boxShadow: [
              BoxShadow(
                color: isDark
                    ? Colors.black.withOpacity(0.55)
                    : GuzoPinColors.minibusCobalt.withOpacity(0.22),
                blurRadius: 16,
                offset: const Offset(0, 6),
              ),
            ],
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 24,
                height: 24,
                decoration: BoxDecoration(
                  color: GuzoPinColors.minibusCobalt,
                  borderRadius: BorderRadius.circular(8),
                ),
                child: const Icon(
                  Icons.near_me_rounded,
                  size: 13,
                  color: Colors.white,
                ),
              ),
              const SizedBox(width: 8),
              Flexible(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      lang == AppLang.am
                          ? 'ቅርብ ተርሚናል'
                          : 'NEAREST TERMINAL',
                      style: const TextStyle(
                        fontSize: 9,
                        fontWeight: FontWeight.w800,
                        letterSpacing: 0.4,
                        color: GuzoPinColors.minibusCobalt,
                      ),
                    ),
                    const SizedBox(height: 1),
                    Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Flexible(
                          child: Text(
                            name,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w800,
                              color: fg,
                            ),
                          ),
                        ),
                        const SizedBox(width: 6),
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 6,
                            vertical: 1,
                          ),
                          decoration: BoxDecoration(
                            color: GuzoPinColors.minibusCobalt.withOpacity(0.14),
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: Text(
                            distLabel,
                            style: TextStyle(
                              fontSize: 10.5,
                              fontWeight: FontWeight.w800,
                              color: isDark
                                  ? const Color(0xFF93C5FD)
                                  : GuzoPinColors.minibusCobalt,
                              fontFeatures: GuzoPinTheme.tabularNums,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 6),
              GestureDetector(
                onTap: onDismiss,
                behavior: HitTestBehavior.opaque,
                child: Padding(
                  padding: const EdgeInsets.all(2),
                  child: Icon(
                    Icons.close_rounded,
                    size: 15,
                    color: muted,
                  ),
                ),
              ),
            ],
          ),
        ),
        CustomPaint(
          size: const Size(14, 7),
          painter: _TooltipPointerPainter(
            fillColor: bg,
            borderColor: border,
          ),
        ),
      ],
    );
  }
}

class _TooltipPointerPainter extends CustomPainter {
  final Color fillColor;
  final Color borderColor;

  const _TooltipPointerPainter({
    required this.fillColor,
    required this.borderColor,
  });

  @override
  void paint(Canvas canvas, Size size) {
    final path = Path()
      ..moveTo(0, 0)
      ..lineTo(size.width / 2, size.height)
      ..lineTo(size.width, 0)
      ..close();

    canvas.drawPath(path, Paint()..color = fillColor);

    final borderPath = Path()
      ..moveTo(0, 0)
      ..lineTo(size.width / 2, size.height)
      ..lineTo(size.width, 0);
    canvas.drawPath(
      borderPath,
      Paint()
        ..color = borderColor
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.0,
    );
  }

  @override
  bool shouldRepaint(covariant _TooltipPointerPainter oldDelegate) {
    return oldDelegate.fillColor != fillColor ||
        oldDelegate.borderColor != borderColor;
  }
}
