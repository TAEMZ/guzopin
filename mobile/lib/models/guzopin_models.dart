import 'dart:ui';

import '../l10n/app_strings.dart';
import '../theme/guzopin_theme.dart';

enum UserTier {
  newCommuter('New Commuter'),
  regular('Regular'),
  trustedGuide('Trusted Guide'),
  cityNavigator('City Navigator');

  const UserTier(this.label);
  final String label;

  static UserTier fromJson(String? value) {
    return UserTier.values.firstWhere(
      (e) => e.label == value,
      orElse: () => UserTier.newCommuter,
    );
  }
}

UserTier computeUserTier(int trustScore) {
  if (trustScore >= 250) return UserTier.cityNavigator;
  if (trustScore >= 100) return UserTier.trustedGuide;
  if (trustScore >= 60) return UserTier.regular;
  return UserTier.newCommuter;
}

enum PinKind {
  permanent('permanent', 'Standing Spot'),
  liveAlert('live_alert', 'Live Alert');

  const PinKind(this.apiValue, this.label);
  final String apiValue;
  final String label;

  static PinKind fromJson(String? value) {
    return PinKind.values.firstWhere(
      (e) => e.apiValue == value,
      orElse: () => PinKind.permanent,
    );
  }
}

enum TransportType {
  minibus('minibus', 'Minibus', GuzoPinColors.minibusCobalt),
  anbessaBus('anbessa_bus', 'Anbessa Bus', GuzoPinColors.anbessaAmber),
  shegerBus('sheger_bus', 'Sheger Bus', GuzoPinColors.minibusCobalt),
  bajaj('bajaj', 'Bajaj', GuzoPinColors.confirmPine),
  lada('lada', 'Lada', GuzoPinColors.asphaltInk),
  lightRail('light_rail', 'Light Rail', GuzoPinColors.minibusCobalt),
  rideSpot('ride_spot', 'Motors', GuzoPinColors.mutedInk),
  intercityBus('intercity_bus', 'Intercity Bus', GuzoPinColors.anbessaAmber),
  ride('ride', 'RIDE', Color(0xFF16A34A)),
  feres('feres', 'Feres', Color(0xFF059669)),
  yango('yango', 'Yango', Color(0xFFEF4444));

  const TransportType(this.apiValue, this.label, this.badgeColor);
  final String apiValue;
  final String label;
  final Color badgeColor;

  /// Returns a legibility-safe badge color for the given [brightness].
  Color adaptiveBadgeColor(Brightness brightness) {
    if (brightness == Brightness.dark && this == TransportType.lada) {
      return GuzoPinColors.nightText;
    }
    return badgeColor;
  }

  static TransportType fromJson(String? value) {
    return TransportType.values.firstWhere(
      (e) => e.apiValue == value,
      orElse: () => TransportType.minibus,
    );
  }
}

enum TimeWindow {
  morning('morning', 'Morning'),
  daytime('daytime', 'Daytime'),
  evening('evening', 'Evening'),
  lateNight('late_night', 'Late Night');

  const TimeWindow(this.apiValue, this.label);
  final String apiValue;
  final String label;

  static TimeWindow fromJson(String? value) {
    return TimeWindow.values.firstWhere(
      (e) => e.apiValue == value,
      orElse: () => TimeWindow.daytime,
    );
  }
}

enum LiveAlertType {
  longQueue('long_queue', 'Long Queue', GuzoPinColors.anbessaAmber),
  noTaxis('no_taxis', 'No Taxis', GuzoPinColors.signalCrimson),
  fastMoving('fast_moving', 'Fast Moving', GuzoPinColors.confirmPine),
  roadblockDetour('roadblock_detour', 'Detour / Roadblock', GuzoPinColors.signalCrimson),
  fareSurge('fare_surge', 'Fare Surge', GuzoPinColors.anbessaAmber);

  const LiveAlertType(this.apiValue, this.label, this.color);
  final String apiValue;
  final String label;
  final Color color;

  static LiveAlertType? fromJson(String? value) {
    if (value == null) return null;
    for (final v in LiveAlertType.values) {
      if (v.apiValue == value) return v;
    }
    return null;
  }
}

enum ReactionType {
  like('like', 'Like'),
  dislike('dislike', 'Outdated'),
  stillHere('still_here', 'Still Here');

  const ReactionType(this.apiValue, this.label);
  final String apiValue;
  final String label;

  static ReactionType? fromJson(String? value) {
    if (value == null) return null;
    for (final v in ReactionType.values) {
      if (v.apiValue == value) return v;
    }
    return null;
  }
}

enum QueueStatus {
  noLine('no_line', 'No Line', GuzoPinColors.confirmPine),
  moving('moving', 'Moving', GuzoPinColors.minibusCobalt),
  longQueue('long_queue', 'Long Queue', GuzoPinColors.anbessaAmber),
  noTaxis('no_taxis', 'No Taxis', GuzoPinColors.signalCrimson);

  const QueueStatus(this.apiValue, this.label, this.color);
  final String apiValue;
  final String label;
  final Color color;

  static QueueStatus? fromJson(String? value) {
    if (value == null) return null;
    for (final v in QueueStatus.values) {
      if (v.apiValue == value) return v;
    }
    return null;
  }
}

enum FareVerdict {
  fair('fair', 'Fair'),
  overpriced('overpriced', 'Overpriced');

  const FareVerdict(this.apiValue, this.label);
  final String apiValue;
  final String label;

  static FareVerdict? fromJson(String? value) {
    if (value == null) return null;
    for (final v in FareVerdict.values) {
      if (v.apiValue == value) return v;
    }
    return null;
  }
}

enum WeatherTag {
  normal('normal', 'Normal'),
  night('night', 'Night'),
  rain('rain', 'Rain');

  const WeatherTag(this.apiValue, this.label);
  final String apiValue;
  final String label;

  static WeatherTag? fromJson(String? value) {
    if (value == null) return null;
    for (final v in WeatherTag.values) {
      if (v.apiValue == value) return v;
    }
    return null;
  }
}

enum NotificationType {
  followedUserPin('followed_user_pin'),
  followedRoutePin('followed_route_pin'),
  pinConfirmed('pin_confirmed'),
  updateRequest('update_request');

  const NotificationType(this.apiValue);
  final String apiValue;

  static NotificationType fromJson(String? value) {
    return NotificationType.values.firstWhere(
      (e) => e.apiValue == value,
      orElse: () => NotificationType.followedRoutePin,
    );
  }
}

enum UserPlan {
  free('free', 'Free 14d Trial'),
  pro('pro', '1-Year Pro');

  const UserPlan(this.apiValue, this.label);
  final String apiValue;
  final String label;

  static UserPlan fromJson(String? value) {
    return value == 'pro' ? UserPlan.pro : UserPlan.free;
  }
}

class UserStats {
  final int pinsCreated;
  final int likesReceived;
  final int dislikesReceived;

  const UserStats({
    required this.pinsCreated,
    required this.likesReceived,
    required this.dislikesReceived,
  });

  factory UserStats.fromJson(Map<String, dynamic> json) {
    return UserStats(
      pinsCreated: (json['pinsCreated'] as num?)?.toInt() ?? 0,
      likesReceived: (json['likesReceived'] as num?)?.toInt() ?? 0,
      dislikesReceived: (json['dislikesReceived'] as num?)?.toInt() ?? 0,
    );
  }

  Map<String, dynamic> toJson() => {
        'pinsCreated': pinsCreated,
        'likesReceived': likesReceived,
        'dislikesReceived': dislikesReceived,
      };
}

class PublicUser {
  final String username;
  final String displayName;
  final String city;
  final AppLang? preferredLang;
  final int trustScore;
  final UserTier tier;
  final UserPlan plan;
  final DateTime? trialEndsAt;
  final DateTime? proExpiresAt;
  final bool chatUnlocked;
  final int points;
  final UserStats stats;
  final int? followersCount;
  final DateTime createdAt;

  const PublicUser({
    required this.username,
    required this.displayName,
    required this.city,
    this.preferredLang,
    required this.trustScore,
    required this.tier,
    this.plan = UserPlan.free,
    this.trialEndsAt,
    this.proExpiresAt,
    this.chatUnlocked = false,
    this.points = 0,
    required this.stats,
    this.followersCount,
    required this.createdAt,
  });

  factory PublicUser.fromJson(Map<String, dynamic> json) {
    final score = (json['trustScore'] as num?)?.toInt() ?? 50;
    return PublicUser(
      username: json['username'] as String? ?? '',
      displayName: json['displayName'] as String? ?? (json['username'] as String? ?? ''),
      city: json['city'] as String? ?? 'Addis Ababa',
      preferredLang: json['preferredLang'] != null
          ? AppLang.fromCode(json['preferredLang'] as String?)
          : null,
      trustScore: score,
      tier: json['tier'] != null
          ? UserTier.fromJson(json['tier'] as String?)
          : computeUserTier(score),
      plan: UserPlan.fromJson(json['plan'] as String?),
      trialEndsAt: _parseDate(json['trialEndsAt']),
      proExpiresAt: _parseDate(json['proExpiresAt']),
      chatUnlocked: json['chatUnlocked'] as bool? ?? false,
      points: (json['points'] as num?)?.toInt() ?? 0,
      stats: UserStats.fromJson(
        (json['stats'] as Map<String, dynamic>?) ?? const {},
      ),
      followersCount: (json['followersCount'] as num?)?.toInt(),
      createdAt: _parseDate(json['createdAt']) ?? DateTime.now().toUtc(),
    );
  }

  Map<String, dynamic> toJson() => {
        'username': username,
        'displayName': displayName,
        'city': city,
        if (preferredLang != null) 'preferredLang': preferredLang!.code,
        'trustScore': trustScore,
        'tier': tier.label,
        'plan': plan.apiValue,
        if (trialEndsAt != null) 'trialEndsAt': trialEndsAt!.toUtc().toIso8601String(),
        if (proExpiresAt != null) 'proExpiresAt': proExpiresAt!.toUtc().toIso8601String(),
        'chatUnlocked': chatUnlocked,
        'points': points,
        'stats': stats.toJson(),
        if (followersCount != null) 'followersCount': followersCount,
        'createdAt': createdAt.toUtc().toIso8601String(),
      };
}

class GeoPoint {
  final String type;
  final List<double> coordinates; // [lng, lat]

  const GeoPoint({
    this.type = 'Point',
    required this.coordinates,
  });

  double get lng => coordinates.isNotEmpty ? coordinates[0] : 38.7525;
  double get lat => coordinates.length > 1 ? coordinates[1] : 9.0192;

  factory GeoPoint.fromJson(Map<String, dynamic> json) {
    final rawCoords = (json['coordinates'] as List<dynamic>?) ?? const [38.7525, 9.0192];
    return GeoPoint(
      type: json['type'] as String? ?? 'Point',
      coordinates: rawCoords.map((e) => (e as num).toDouble()).toList(),
    );
  }

  Map<String, dynamic> toJson() => {
        'type': type,
        'coordinates': coordinates,
      };
}

class PinModel {
  final String id;
  final PinKind kind;
  final String? citySlug;
  final String? routeScope; // 'intracity' | 'intercity'
  final String? parentPinId;
  final String authorUsername;
  final int authorTrustScore;
  final UserTier authorTier;
  final GeoPoint location;
  final double? distanceMeters;
  final double? routeDistanceMeters;
  final String fromPlace;
  final String toPlace;
  final String landmark;
  final TransportType transportType;
  final int? fareMinEtb;
  final int? fareMaxEtb;
  final List<TimeWindow> timeWindows;
  final String? lastTaxiTime;
  final bool wellLitNight;
  final LiveAlertType? alertType;
  final QueueStatus? queueStatus;
  final DateTime? queueUpdatedAt;
  final WeatherTag? weatherTag;
  final int fairCount;
  final int overpricedCount;
  final String? photoDataUrl;
  final List<String> landmarkTags;
  final int likesCount;
  final int dislikesCount;
  final int score;
  final DateTime lastConfirmedAt;
  final DateTime? expireAt;
  final ReactionType? myReaction;
  final bool isReverse;
  final DateTime createdAt;
  final DateTime updatedAt;

  const PinModel({
    required this.id,
    required this.kind,
    this.citySlug,
    this.routeScope,
    this.parentPinId,
    required this.authorUsername,
    required this.authorTrustScore,
    required this.authorTier,
    required this.location,
    this.distanceMeters,
    this.routeDistanceMeters,
    required this.fromPlace,
    required this.toPlace,
    required this.landmark,
    required this.transportType,
    this.fareMinEtb,
    this.fareMaxEtb,
    required this.timeWindows,
    this.lastTaxiTime,
    required this.wellLitNight,
    this.alertType,
    this.queueStatus,
    this.queueUpdatedAt,
    this.weatherTag,
    this.fairCount = 0,
    this.overpricedCount = 0,
    this.photoDataUrl,
    this.landmarkTags = const [],
    required this.likesCount,
    required this.dislikesCount,
    required this.score,
    required this.lastConfirmedAt,
    this.expireAt,
    this.myReaction,
    this.isReverse = false,
    required this.createdAt,
    required this.updatedAt,
  });

  bool isExpiredAt(DateTime now) {
    if (kind != PinKind.liveAlert || expireAt == null) return false;
    return now.isAfter(expireAt!);
  }

  String get fareLabel {
    if (fareMinEtb == null && fareMaxEtb == null) return 'Fare N/A';
    if (fareMinEtb != null && fareMaxEtb != null && fareMinEtb != fareMaxEtb) {
      return '$fareMinEtb–$fareMaxEtb ETB';
    }
    final single = fareMinEtb ?? fareMaxEtb;
    return '$single ETB';
  }

  String get routeKey => '$fromPlace -> $toPlace';

  factory PinModel.fromJson(Map<String, dynamic> json) {
    final authorScore = (json['authorTrustScore'] as num?)?.toInt() ?? 50;
    final rawWindows = (json['timeWindows'] as List<dynamic>?) ?? const [];
    return PinModel(
      id: (json['id'] ?? json['_id'] ?? '') as String,
      kind: PinKind.fromJson(json['kind'] as String?),
      citySlug: json['citySlug'] as String?,
      routeScope: json['routeScope'] as String?,
      parentPinId: json['parentPinId'] as String?,
      authorUsername: json['authorUsername'] as String? ?? 'commuter',
      authorTrustScore: authorScore,
      authorTier: json['authorTier'] != null
          ? UserTier.fromJson(json['authorTier'] as String?)
          : computeUserTier(authorScore),
      location: GeoPoint.fromJson(
        (json['location'] as Map<String, dynamic>?) ?? const {},
      ),
      distanceMeters: (json['distanceMeters'] as num?)?.toDouble(),
      routeDistanceMeters: (json['routeDistanceMeters'] as num?)?.toDouble(),
      fromPlace: json['fromPlace'] as String? ?? '',
      toPlace: json['toPlace'] as String? ?? '',
      landmark: json['landmark'] as String? ?? '',
      transportType: TransportType.fromJson(json['transportType'] as String?),
      fareMinEtb: (json['fareMinEtb'] as num?)?.toInt(),
      fareMaxEtb: (json['fareMaxEtb'] as num?)?.toInt(),
      timeWindows: rawWindows
          .map((e) => TimeWindow.fromJson(e as String?))
          .toList(),
      lastTaxiTime: json['lastTaxiTime'] as String?,
      wellLitNight: json['wellLitNight'] as bool? ?? false,
      alertType: LiveAlertType.fromJson(json['alertType'] as String?),
      queueStatus: QueueStatus.fromJson(json['queueStatus'] as String?),
      queueUpdatedAt: _parseDate(json['queueUpdatedAt']),
      weatherTag: WeatherTag.fromJson(json['weatherTag'] as String?),
      fairCount: (json['fairCount'] as num?)?.toInt() ?? 0,
      overpricedCount: (json['overpricedCount'] as num?)?.toInt() ?? 0,
      photoDataUrl: json['photoDataUrl'] as String?,
      landmarkTags: ((json['landmarkTags'] as List<dynamic>?) ?? const [])
          .map((e) => e.toString())
          .where((e) => e.isNotEmpty)
          .toList(),
      likesCount: (json['likesCount'] as num?)?.toInt() ?? 0,
      dislikesCount: (json['dislikesCount'] as num?)?.toInt() ?? 0,
      score: (json['score'] as num?)?.toInt() ?? 0,
      lastConfirmedAt:
          _parseDate(json['lastConfirmedAt']) ?? DateTime.now().toUtc(),
      expireAt: _parseDate(json['expireAt']),
      myReaction: ReactionType.fromJson(json['myReaction'] as String?),
      isReverse: json['isReverse'] as bool? ?? false,
      createdAt: _parseDate(json['createdAt']) ?? DateTime.now().toUtc(),
      updatedAt: _parseDate(json['updatedAt']) ?? DateTime.now().toUtc(),
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'kind': kind.apiValue,
        if (citySlug != null) 'citySlug': citySlug,
        if (routeScope != null) 'routeScope': routeScope,
        'parentPinId': parentPinId,
        'authorUsername': authorUsername,
        'authorTrustScore': authorTrustScore,
        'authorTier': authorTier.label,
        'location': location.toJson(),
        if (distanceMeters != null) 'distanceMeters': distanceMeters,
        if (routeDistanceMeters != null)
          'routeDistanceMeters': routeDistanceMeters,
        'fromPlace': fromPlace,
        'toPlace': toPlace,
        'landmark': landmark,
        'transportType': transportType.apiValue,
        'fareMinEtb': fareMinEtb,
        'fareMaxEtb': fareMaxEtb,
        'timeWindows': timeWindows.map((e) => e.apiValue).toList(),
        'lastTaxiTime': lastTaxiTime,
        'wellLitNight': wellLitNight,
        'alertType': alertType?.apiValue,
        if (queueStatus != null) 'queueStatus': queueStatus!.apiValue,
        if (queueUpdatedAt != null)
          'queueUpdatedAt': queueUpdatedAt!.toUtc().toIso8601String(),
        if (weatherTag != null) 'weatherTag': weatherTag!.apiValue,
        'fairCount': fairCount,
        'overpricedCount': overpricedCount,
        if (photoDataUrl != null) 'photoDataUrl': photoDataUrl,
        if (landmarkTags.isNotEmpty) 'landmarkTags': landmarkTags,
        'likesCount': likesCount,
        'dislikesCount': dislikesCount,
        'score': score,
        'lastConfirmedAt': lastConfirmedAt.toUtc().toIso8601String(),
        'expireAt': expireAt?.toUtc().toIso8601String(),
        'myReaction': myReaction?.apiValue,
        if (isReverse) 'isReverse': true,
        'createdAt': createdAt.toUtc().toIso8601String(),
        'updatedAt': updatedAt.toUtc().toIso8601String(),
      };
}

class NotificationModel {
  final String id;
  final String recipientUsername;
  final NotificationType type;
  final String title;
  final String body;
  final String pinId;
  final String fromUsername;
  final String? note;
  final String? requestStatus;
  final bool read;
  final DateTime createdAt;

  const NotificationModel({
    required this.id,
    required this.recipientUsername,
    required this.type,
    required this.title,
    required this.body,
    required this.pinId,
    required this.fromUsername,
    this.note,
    this.requestStatus,
    required this.read,
    required this.createdAt,
  });

  factory NotificationModel.fromJson(Map<String, dynamic> json) {
    return NotificationModel(
      id: (json['id'] ?? json['_id'] ?? '') as String,
      recipientUsername: json['recipientUsername'] as String? ?? '',
      type: NotificationType.fromJson(json['type'] as String?),
      title: json['title'] as String? ?? '',
      body: json['body'] as String? ?? '',
      pinId: json['pinId'] as String? ?? '',
      fromUsername: json['fromUsername'] as String? ?? '',
      note: json['note'] as String?,
      requestStatus: json['requestStatus'] as String?,
      read: json['read'] as bool? ?? false,
      createdAt: _parseDate(json['createdAt']) ?? DateTime.now().toUtc(),
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'recipientUsername': recipientUsername,
        'type': type.apiValue,
        'title': title,
        'body': body,
        'pinId': pinId,
        'fromUsername': fromUsername,
        if (note != null) 'note': note,
        if (requestStatus != null) 'requestStatus': requestStatus,
        'read': read,
        'createdAt': createdAt.toUtc().toIso8601String(),
      };
}

class GeocodeResult {
  final String name;
  final String displayName;
  final double lat;
  final double lng;
  final String provider;

  const GeocodeResult({
    required this.name,
    required this.displayName,
    required this.lat,
    required this.lng,
    required this.provider,
  });

  factory GeocodeResult.fromJson(Map<String, dynamic> json) {
    return GeocodeResult(
      name: json['name'] as String? ?? '',
      displayName: json['displayName'] as String? ?? '',
      lat: (json['lat'] as num?)?.toDouble() ?? 9.0192,
      lng: (json['lng'] as num?)?.toDouble() ?? 38.7525,
      provider: json['provider'] as String? ?? 'local',
    );
  }

  Map<String, dynamic> toJson() => {
        'name': name,
        'displayName': displayName,
        'lat': lat,
        'lng': lng,
        'provider': provider,
      };
}

class TransferHub {
  final String hubName;
  final List<PinModel> firstLegPins;
  final List<PinModel> secondLegPins;

  const TransferHub({
    required this.hubName,
    required this.firstLegPins,
    required this.secondLegPins,
  });

  factory TransferHub.fromJson(Map<String, dynamic> json) {
    return TransferHub(
      hubName: json['hubName'] as String? ?? '',
      firstLegPins: ((json['firstLegPins'] as List<dynamic>?) ?? const [])
          .map((e) => PinModel.fromJson(e as Map<String, dynamic>))
          .toList(),
      secondLegPins: ((json['secondLegPins'] as List<dynamic>?) ?? const [])
          .map((e) => PinModel.fromJson(e as Map<String, dynamic>))
          .toList(),
    );
  }
}

class TransferRouteModel {
  final String transferHub;
  final PinModel leg1;
  final PinModel leg2;
  final int? combinedFareMinEtb;
  final int? combinedFareMaxEtb;

  const TransferRouteModel({
    required this.transferHub,
    required this.leg1,
    required this.leg2,
    this.combinedFareMinEtb,
    this.combinedFareMaxEtb,
  });

  String get combinedFareLabel {
    if (combinedFareMinEtb == null && combinedFareMaxEtb == null) {
      return 'Fare N/A';
    }
    if (combinedFareMinEtb != null &&
        combinedFareMaxEtb != null &&
        combinedFareMinEtb != combinedFareMaxEtb) {
      return '$combinedFareMinEtb–$combinedFareMaxEtb ETB';
    }
    return '${combinedFareMinEtb ?? combinedFareMaxEtb} ETB';
  }

  factory TransferRouteModel.fromJson(Map<String, dynamic> json) {
    return TransferRouteModel(
      transferHub: json['transferHub'] as String? ?? '',
      leg1: PinModel.fromJson((json['leg1'] as Map<String, dynamic>?) ?? const {}),
      leg2: PinModel.fromJson((json['leg2'] as Map<String, dynamic>?) ?? const {}),
      combinedFareMinEtb: (json['combinedFareMinEtb'] as num?)?.toInt(),
      combinedFareMaxEtb: (json['combinedFareMaxEtb'] as num?)?.toInt(),
    );
  }

  Map<String, dynamic> toJson() => {
        'transferHub': transferHub,
        'leg1': leg1.toJson(),
        'leg2': leg2.toJson(),
        'combinedFareMinEtb': combinedFareMinEtb,
        'combinedFareMaxEtb': combinedFareMaxEtb,
      };
}

class MultiLegRouteModel {
  final List<PinModel> legs;
  final List<String> hubs;
  final int totalHops;
  final double? totalDistanceKm;
  final int? combinedFareMinEtb;
  final int? combinedFareMaxEtb;

  const MultiLegRouteModel({
    required this.legs,
    required this.hubs,
    required this.totalHops,
    this.totalDistanceKm,
    this.combinedFareMinEtb,
    this.combinedFareMaxEtb,
  });

  String get combinedFareLabel {
    if (combinedFareMinEtb == null && combinedFareMaxEtb == null) {
      return 'Fare N/A';
    }
    if (combinedFareMinEtb != null &&
        combinedFareMaxEtb != null &&
        combinedFareMinEtb != combinedFareMaxEtb) {
      return '$combinedFareMinEtb–$combinedFareMaxEtb ETB';
    }
    return '${combinedFareMinEtb ?? combinedFareMaxEtb} ETB';
  }

  factory MultiLegRouteModel.fromJson(Map<String, dynamic> json) {
    final legs = ((json['legs'] as List<dynamic>?) ?? const [])
        .map((e) => PinModel.fromJson(e as Map<String, dynamic>))
        .toList();
    return MultiLegRouteModel(
      legs: legs,
      hubs: ((json['hubs'] as List<dynamic>?) ?? const [])
          .map((e) => e.toString())
          .toList(),
      totalHops: (json['totalHops'] as num?)?.toInt() ?? legs.length,
      totalDistanceKm: (json['totalDistanceKm'] as num?)?.toDouble(),
      combinedFareMinEtb: (json['combinedFareMinEtb'] as num?)?.toInt(),
      combinedFareMaxEtb: (json['combinedFareMaxEtb'] as num?)?.toInt(),
    );
  }
}

class RouteLegGeometry {
  final List<({double lat, double lng})> points;
  final int distanceMeters;
  final int? durationSeconds;
  final String provider;

  const RouteLegGeometry({
    required this.points,
    required this.distanceMeters,
    this.durationSeconds,
    required this.provider,
  });

  factory RouteLegGeometry.fromJson(Map<String, dynamic> json) {
    final coords = ((json['coordinates'] as List<dynamic>?) ?? const [])
        .whereType<List<dynamic>>()
        .where((c) => c.length >= 2)
        .map((c) => (
              lat: (c[1] as num).toDouble(),
              lng: (c[0] as num).toDouble(),
            ))
        .toList();
    return RouteLegGeometry(
      points: coords,
      distanceMeters: (json['distanceMeters'] as num?)?.toInt() ?? 0,
      durationSeconds: (json['durationSeconds'] as num?)?.toInt(),
      provider: json['provider'] as String? ?? 'straight',
    );
  }
}

class RouteGeometryResult {
  final List<RouteLegGeometry> legs;
  final int totalDistanceMeters;
  final int? totalDurationSeconds;

  const RouteGeometryResult({
    required this.legs,
    required this.totalDistanceMeters,
    this.totalDurationSeconds,
  });

  factory RouteGeometryResult.fromJson(Map<String, dynamic> json) {
    return RouteGeometryResult(
      legs: ((json['legs'] as List<dynamic>?) ?? const [])
          .map((e) => RouteLegGeometry.fromJson(e as Map<String, dynamic>))
          .toList(),
      totalDistanceMeters: (json['totalDistanceMeters'] as num?)?.toInt() ?? 0,
      totalDurationSeconds: (json['totalDurationSeconds'] as num?)?.toInt(),
    );
  }
}

class RouteSuggestionResult {
  final String from;
  final String to;
  final List<PinModel> directPins;
  final List<TransferHub> transferHubs;
  final List<TransferRouteModel> transferRoutes;
  final List<MultiLegRouteModel> multiLegRoutes;

  const RouteSuggestionResult({
    required this.from,
    required this.to,
    required this.directPins,
    required this.transferHubs,
    this.transferRoutes = const [],
    this.multiLegRoutes = const [],
  });

  factory RouteSuggestionResult.fromJson(Map<String, dynamic> json) {
    return RouteSuggestionResult(
      from: json['from'] as String? ?? '',
      to: json['to'] as String? ?? '',
      directPins: ((json['directPins'] as List<dynamic>?) ?? const [])
          .map((e) => PinModel.fromJson(e as Map<String, dynamic>))
          .toList(),
      transferHubs: ((json['transferHubs'] as List<dynamic>?) ?? const [])
          .map((e) => TransferHub.fromJson(e as Map<String, dynamic>))
          .toList(),
      transferRoutes: ((json['transferRoutes'] as List<dynamic>?) ?? const [])
          .map((e) => TransferRouteModel.fromJson(e as Map<String, dynamic>))
          .toList(),
      multiLegRoutes: ((json['multiLegRoutes'] as List<dynamic>?) ?? const [])
          .map((e) => MultiLegRouteModel.fromJson(e as Map<String, dynamic>))
          .toList(),
    );
  }
}

class SavedCommuteModel {
  final String id;
  final String username;
  final String label;
  final String fromPlace;
  final String toPlace;
  final String city;
  final DateTime createdAt;

  const SavedCommuteModel({
    required this.id,
    required this.username,
    required this.label,
    required this.fromPlace,
    required this.toPlace,
    required this.city,
    required this.createdAt,
  });

  factory SavedCommuteModel.fromJson(Map<String, dynamic> json) {
    return SavedCommuteModel(
      id: (json['id'] ?? json['_id'] ?? '') as String,
      username: json['username'] as String? ?? '',
      label: json['label'] as String? ?? '',
      fromPlace: json['fromPlace'] as String? ?? '',
      toPlace: json['toPlace'] as String? ?? '',
      city: json['city'] as String? ?? 'Addis Ababa',
      createdAt: _parseDate(json['createdAt']) ?? DateTime.now().toUtc(),
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'username': username,
        'label': label,
        'fromPlace': fromPlace,
        'toPlace': toPlace,
        'city': city,
        'createdAt': createdAt.toUtc().toIso8601String(),
      };
}

class UserProfileResponse {
  final PublicUser user;
  final List<PinModel> recentPins;

  const UserProfileResponse({
    required this.user,
    required this.recentPins,
  });

  factory UserProfileResponse.fromJson(Map<String, dynamic> json) {
    final userJson = (json['user'] as Map<String, dynamic>?) ?? json;
    final rawPins = (json['recentPins'] as List<dynamic>?) ??
        (json['pins'] as List<dynamic>?) ??
        const [];
    return UserProfileResponse(
      user: PublicUser.fromJson(userJson),
      recentPins: rawPins
          .map((e) => PinModel.fromJson(e as Map<String, dynamic>))
          .toList(),
    );
  }
}

class QueuedAction {
  final String clientRequestId;
  final String actionType; // 'create_pin' | 'react'
  final Map<String, dynamic> payload;
  final DateTime createdAt;

  const QueuedAction({
    required this.clientRequestId,
    required this.actionType,
    required this.payload,
    required this.createdAt,
  });

  factory QueuedAction.fromJson(Map<String, dynamic> json) {
    return QueuedAction(
      clientRequestId: json['clientRequestId'] as String? ?? '',
      actionType: json['actionType'] as String? ?? '',
      payload: Map<String, dynamic>.from(
        (json['payload'] as Map<String, dynamic>?) ?? const {},
      ),
      createdAt: _parseDate(json['createdAt']) ?? DateTime.now().toUtc(),
    );
  }

  Map<String, dynamic> toJson() => {
        'clientRequestId': clientRequestId,
        'actionType': actionType,
        'payload': payload,
        'createdAt': createdAt.toUtc().toIso8601String(),
      };
}

class ChatAccessInfo {
  final bool unlocked;
  final String reason; // 'trial' | 'pro' | 'trial_expired' | 'unauthenticated'
  final DateTime? trialEndsAt;
  final DateTime? proExpiresAt;
  final UserPlan plan;

  const ChatAccessInfo({
    required this.unlocked,
    required this.reason,
    this.trialEndsAt,
    this.proExpiresAt,
    this.plan = UserPlan.free,
  });

  factory ChatAccessInfo.fromJson(Map<String, dynamic> json) {
    return ChatAccessInfo(
      unlocked: json['unlocked'] as bool? ?? false,
      reason: json['reason'] as String? ?? 'unauthenticated',
      trialEndsAt: _parseDate(json['trialEndsAt']),
      proExpiresAt: _parseDate(json['proExpiresAt']),
      plan: UserPlan.fromJson(json['plan'] as String?),
    );
  }

  Map<String, dynamic> toJson() => {
        'unlocked': unlocked,
        'reason': reason,
        'trialEndsAt': trialEndsAt?.toUtc().toIso8601String(),
        'proExpiresAt': proExpiresAt?.toUtc().toIso8601String(),
        'plan': plan.apiValue,
      };
}

class ChatReplySnippet {
  final String id;
  final String username;
  final String text;

  const ChatReplySnippet({
    required this.id,
    required this.username,
    required this.text,
  });

  factory ChatReplySnippet.fromJson(Map<String, dynamic> json) {
    return ChatReplySnippet(
      id: json['id'] as String? ?? '',
      username: json['username'] as String? ?? '',
      text: json['text'] as String? ?? '',
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'username': username,
        'text': text,
      };
}

class ChatSharedLocation {
  final double lat;
  final double lng;
  final String label;

  const ChatSharedLocation({
    required this.lat,
    required this.lng,
    required this.label,
  });

  factory ChatSharedLocation.fromJson(Map<String, dynamic> json) {
    return ChatSharedLocation(
      lat: (json['lat'] as num?)?.toDouble() ?? 9.0204,
      lng: (json['lng'] as num?)?.toDouble() ?? 38.7525,
      label: json['label'] as String? ?? 'Shared Location',
    );
  }

  Map<String, dynamic> toJson() => {
        'lat': lat,
        'lng': lng,
        'label': label,
      };
}

class ChatSharedPin {
  final String id;
  final String fromPlace;
  final String toPlace;
  final TransportType transportType;
  final String? fareLabel;

  const ChatSharedPin({
    required this.id,
    required this.fromPlace,
    required this.toPlace,
    required this.transportType,
    this.fareLabel,
  });

  factory ChatSharedPin.fromJson(Map<String, dynamic> json) {
    return ChatSharedPin(
      id: json['id'] as String? ?? '',
      fromPlace: json['fromPlace'] as String? ?? '',
      toPlace: json['toPlace'] as String? ?? '',
      transportType: TransportType.fromJson(json['transportType'] as String?),
      fareLabel: json['fareLabel'] as String?,
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'fromPlace': fromPlace,
        'toPlace': toPlace,
        'transportType': transportType.apiValue,
        if (fareLabel != null) 'fareLabel': fareLabel,
      };
}

class ChatMessageModel {
  final String id;
  final String citySlug;
  final String authorUsername;
  final UserTier authorTier;
  final String message;
  final String? pinId;
  final String? pinSummary;
  final String? imageDataUrl;
  final List<String> mentions;
  final ChatReplySnippet? replyTo;
  final ChatSharedLocation? sharedLocation;
  final ChatSharedPin? sharedPin;
  final DateTime createdAt;
  final DateTime expireAt;

  const ChatMessageModel({
    required this.id,
    required this.citySlug,
    required this.authorUsername,
    required this.authorTier,
    required this.message,
    this.pinId,
    this.pinSummary,
    this.imageDataUrl,
    this.mentions = const [],
    this.replyTo,
    this.sharedLocation,
    this.sharedPin,
    required this.createdAt,
    required this.expireAt,
  });

  factory ChatMessageModel.fromJson(Map<String, dynamic> json) {
    final rawMentions = (json['mentions'] as List<dynamic>?) ?? const [];
    return ChatMessageModel(
      id: (json['id'] ?? json['_id'] ?? '') as String,
      citySlug: json['citySlug'] as String? ?? 'addis-ababa',
      authorUsername: json['authorUsername'] as String? ?? 'commuter',
      authorTier: UserTier.fromJson(json['authorTier'] as String?),
      message: json['message'] as String? ?? '',
      pinId: json['pinId'] as String?,
      pinSummary: json['pinSummary'] as String?,
      imageDataUrl: json['imageDataUrl'] as String?,
      mentions: rawMentions.map((e) => e.toString()).toList(),
      replyTo: json['replyTo'] is Map<String, dynamic>
          ? ChatReplySnippet.fromJson(json['replyTo'] as Map<String, dynamic>)
          : null,
      sharedLocation: json['sharedLocation'] is Map<String, dynamic>
          ? ChatSharedLocation.fromJson(
              json['sharedLocation'] as Map<String, dynamic>,
            )
          : null,
      sharedPin: json['sharedPin'] is Map<String, dynamic>
          ? ChatSharedPin.fromJson(json['sharedPin'] as Map<String, dynamic>)
          : null,
      createdAt: _parseDate(json['createdAt']) ?? DateTime.now().toUtc(),
      expireAt: _parseDate(json['expireAt']) ??
          DateTime.now().toUtc().add(const Duration(hours: 24)),
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'citySlug': citySlug,
        'authorUsername': authorUsername,
        'authorTier': authorTier.label,
        'message': message,
        if (pinId != null) 'pinId': pinId,
        if (pinSummary != null) 'pinSummary': pinSummary,
        if (imageDataUrl != null) 'imageDataUrl': imageDataUrl,
        if (mentions.isNotEmpty) 'mentions': mentions,
        if (replyTo != null) 'replyTo': replyTo!.toJson(),
        if (sharedLocation != null) 'sharedLocation': sharedLocation!.toJson(),
        if (sharedPin != null) 'sharedPin': sharedPin!.toJson(),
        'createdAt': createdAt.toUtc().toIso8601String(),
        'expireAt': expireAt.toUtc().toIso8601String(),
      };
}

class ChatMessagesResponse {
  final List<ChatMessageModel> messages;
  final ChatAccessInfo chatAccess;
  final int count;
  final String citySlug;

  const ChatMessagesResponse({
    required this.messages,
    required this.chatAccess,
    required this.count,
    required this.citySlug,
  });

  factory ChatMessagesResponse.fromJson(Map<String, dynamic> json) {
    final rawList = (json['messages'] as List<dynamic>?) ?? const [];
    final messages = rawList
        .map((e) => ChatMessageModel.fromJson(e as Map<String, dynamic>))
        .toList();
    final accessJson = json['chatAccess'] as Map<String, dynamic>?;
    return ChatMessagesResponse(
      messages: messages,
      chatAccess: accessJson != null
          ? ChatAccessInfo.fromJson(accessJson)
          : const ChatAccessInfo(
              unlocked: true,
              reason: 'trial',
              plan: UserPlan.free,
            ),
      count: (json['count'] as num?)?.toInt() ?? messages.length,
      citySlug: json['citySlug'] as String? ?? 'addis-ababa',
    );
  }
}

class SubscriptionCheckoutResult {
  final String checkoutUrl;
  final String txRef;
  final String mode; // 'chapa_testnet' | 'sandbox_sim'
  final int amountEtb;

  const SubscriptionCheckoutResult({
    required this.checkoutUrl,
    required this.txRef,
    required this.mode,
    required this.amountEtb,
  });

  factory SubscriptionCheckoutResult.fromJson(Map<String, dynamic> json) {
    return SubscriptionCheckoutResult(
      checkoutUrl: json['checkoutUrl'] as String? ?? '',
      txRef: json['txRef'] as String? ?? '',
      mode: json['mode'] as String? ?? 'sandbox_sim',
      amountEtb: (json['amountEtb'] as num?)?.toInt() ?? 199,
    );
  }
}

class SubscriptionVerifyResult {
  final bool verified;
  final bool alreadyVerified;
  final String txRef;
  final UserPlan plan;
  final PublicUser user;

  const SubscriptionVerifyResult({
    required this.verified,
    this.alreadyVerified = false,
    required this.txRef,
    required this.plan,
    required this.user,
  });

  factory SubscriptionVerifyResult.fromJson(Map<String, dynamic> json) {
    return SubscriptionVerifyResult(
      verified: json['verified'] as bool? ?? false,
      alreadyVerified: json['alreadyVerified'] as bool? ?? false,
      txRef: json['txRef'] as String? ?? '',
      plan: UserPlan.fromJson(json['plan'] as String?),
      user: PublicUser.fromJson(
        (json['user'] as Map<String, dynamic>?) ?? const {},
      ),
    );
  }
}

class FareEstimateModel {
  final String citySlug;
  final String fromPlace;
  final String toPlace;
  final String transportType; // TransportType.apiValue or 'all'
  final int sampleCount;
  final int? typicalMinEtb;
  final int? typicalMaxEtb;
  final int? medianMinEtb;
  final int? medianMaxEtb;
  final double? avgFareEtb;
  final bool surgeDetected;

  const FareEstimateModel({
    required this.citySlug,
    required this.fromPlace,
    required this.toPlace,
    required this.transportType,
    required this.sampleCount,
    this.typicalMinEtb,
    this.typicalMaxEtb,
    this.medianMinEtb,
    this.medianMaxEtb,
    this.avgFareEtb,
    required this.surgeDetected,
  });

  String get rangeLabel {
    if (typicalMinEtb == null && typicalMaxEtb == null) return 'Fare N/A';
    if (typicalMinEtb != null &&
        typicalMaxEtb != null &&
        typicalMinEtb != typicalMaxEtb) {
      return '$typicalMinEtb–$typicalMaxEtb ETB';
    }
    return '${typicalMinEtb ?? typicalMaxEtb} ETB';
  }

  String? get medianRangeLabel {
    if (medianMinEtb == null && medianMaxEtb == null) return null;
    if (medianMinEtb != null &&
        medianMaxEtb != null &&
        medianMinEtb != medianMaxEtb) {
      return '$medianMinEtb–$medianMaxEtb ETB';
    }
    return '${medianMinEtb ?? medianMaxEtb} ETB';
  }

  factory FareEstimateModel.fromJson(Map<String, dynamic> json) {
    return FareEstimateModel(
      citySlug: json['citySlug'] as String? ?? 'addis-ababa',
      fromPlace: json['fromPlace'] as String? ?? '',
      toPlace: json['toPlace'] as String? ?? '',
      transportType: json['transportType'] as String? ?? 'all',
      sampleCount: (json['sampleCount'] as num?)?.toInt() ?? 0,
      typicalMinEtb: (json['typicalMinEtb'] as num?)?.toInt(),
      typicalMaxEtb: (json['typicalMaxEtb'] as num?)?.toInt(),
      medianMinEtb: (json['medianMinEtb'] as num?)?.toInt(),
      medianMaxEtb: (json['medianMaxEtb'] as num?)?.toInt(),
      avgFareEtb: (json['avgFareEtb'] as num?)?.toDouble(),
      surgeDetected: json['surgeDetected'] as bool? ?? false,
    );
  }

  Map<String, dynamic> toJson() => {
        'citySlug': citySlug,
        'fromPlace': fromPlace,
        'toPlace': toPlace,
        'transportType': transportType,
        'sampleCount': sampleCount,
        'typicalMinEtb': typicalMinEtb,
        'typicalMaxEtb': typicalMaxEtb,
        'medianMinEtb': medianMinEtb,
        'medianMaxEtb': medianMaxEtb,
        'avgFareEtb': avgFareEtb,
        'surgeDetected': surgeDetected,
      };
}

class AppReleaseInfo {
  final String version;
  final int versionCode;
  final String buildDate;
  final int? sizeBytes;
  final String downloadUrl;
  final String githubReleaseUrl;
  final String releaseNotes;
  final bool available;

  const AppReleaseInfo({
    required this.version,
    required this.versionCode,
    required this.buildDate,
    this.sizeBytes,
    required this.downloadUrl,
    required this.githubReleaseUrl,
    required this.releaseNotes,
    required this.available,
  });

  factory AppReleaseInfo.fromJson(Map<String, dynamic> json) {
    return AppReleaseInfo(
      version: json['version'] as String? ?? '1.0.0',
      versionCode: (json['versionCode'] as num?)?.toInt() ?? 1,
      buildDate: json['buildDate'] as String? ?? '',
      sizeBytes: (json['sizeBytes'] as num?)?.toInt(),
      downloadUrl: json['downloadUrl'] as String? ?? '',
      githubReleaseUrl: json['githubReleaseUrl'] as String? ?? '',
      releaseNotes: json['releaseNotes'] as String? ?? '',
      available: json['available'] as bool? ?? false,
    );
  }

  Map<String, dynamic> toJson() => {
        'version': version,
        'versionCode': versionCode,
        'buildDate': buildDate,
        'sizeBytes': sizeBytes,
        'downloadUrl': downloadUrl,
        'githubReleaseUrl': githubReleaseUrl,
        'releaseNotes': releaseNotes,
        'available': available,
      };
}

DateTime? _parseDate(dynamic value) {
  if (value == null) return null;
  if (value is DateTime) return value;
  if (value is String && value.isNotEmpty) {
    return DateTime.tryParse(value);
  }
  return null;
}
