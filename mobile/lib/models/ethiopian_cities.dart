import 'dart:math' as math;

import '../l10n/app_strings.dart';

class CityHubModel {
  final String name;
  final String nameAm;
  final double lat;
  final double lng;

  const CityHubModel({
    required this.name,
    required this.nameAm,
    required this.lat,
    required this.lng,
  });

  String localizedName(AppLang lang) => lang == AppLang.am ? nameAm : name;

  factory CityHubModel.fromJson(Map<String, dynamic> json) {
    return CityHubModel(
      name: json['name'] as String? ?? '',
      nameAm: json['nameAm'] as String? ?? (json['name'] as String? ?? ''),
      lat: (json['lat'] as num?)?.toDouble() ?? 9.0250,
      lng: (json['lng'] as num?)?.toDouble() ?? 38.7469,
    );
  }

  Map<String, dynamic> toJson() => {
        'name': name,
        'nameAm': nameAm,
        'lat': lat,
        'lng': lng,
      };
}

class EthiopianCity {
  final String slug;
  final String name;
  final String nameAm;
  final String region;
  final double lat;
  final double lng;
  final double defaultZoom;
  final int defaultRadiusMeters;
  final List<CityHubModel> hubs;

  const EthiopianCity({
    required this.slug,
    required this.name,
    required this.nameAm,
    required this.region,
    required this.lat,
    required this.lng,
    this.defaultZoom = 12.6,
    this.defaultRadiusMeters = 4000,
    this.hubs = const [],
  });

  String localizedName(AppLang lang) => lang == AppLang.am ? nameAm : name;

  factory EthiopianCity.fromJson(Map<String, dynamic> json) {
    final center = json['center'] as Map<String, dynamic>?;
    final rawHubs = (json['hubs'] as List<dynamic>?) ?? const [];
    return EthiopianCity(
      slug: json['slug'] as String? ?? 'addis-ababa',
      name: json['name'] as String? ?? 'Addis Ababa',
      nameAm: json['nameAm'] as String? ?? 'አዲስ አበባ',
      region: json['region'] as String? ?? 'Addis Ababa',
      lat: (center?['lat'] as num?)?.toDouble() ??
          (json['lat'] as num?)?.toDouble() ??
          9.0250,
      lng: (center?['lng'] as num?)?.toDouble() ??
          (json['lng'] as num?)?.toDouble() ??
          38.7469,
      defaultZoom: (json['defaultZoom'] as num?)?.toDouble() ?? 12.6,
      defaultRadiusMeters:
          (json['defaultRadiusMeters'] as num?)?.toInt() ?? 4000,
      hubs: rawHubs
          .map((e) => CityHubModel.fromJson(e as Map<String, dynamic>))
          .toList(),
    );
  }

  Map<String, dynamic> toJson() => {
        'slug': slug,
        'name': name,
        'nameAm': nameAm,
        'region': region,
        'center': {'lat': lat, 'lng': lng},
        'defaultZoom': defaultZoom,
        'defaultRadiusMeters': defaultRadiusMeters,
        'hubs': hubs.map((h) => h.toJson()).toList(),
      };
}

/// Verified 21-city Ethiopian registry matching `docs/guzopin-phase2-plan.md`.
const List<EthiopianCity> ethiopianCities = [
  EthiopianCity(
    slug: 'addis-ababa',
    name: 'Addis Ababa',
    nameAm: 'አዲስ አበባ',
    region: 'Addis Ababa',
    lat: 9.0250,
    lng: 38.7469,
    defaultZoom: 12.4,
    defaultRadiusMeters: 5000,
    hubs: [
      CityHubModel(name: 'Megenagna', nameAm: 'መገናኛ', lat: 9.0204, lng: 38.8015),
      CityHubModel(name: 'Piassa', nameAm: 'ፒያሳ', lat: 9.0349, lng: 38.7523),
      CityHubModel(name: 'Mexico', nameAm: 'ሜክሲኮ', lat: 9.0104, lng: 38.7455),
      CityHubModel(name: 'Autobus Tera', nameAm: 'አውቶቡስ ተራ', lat: 9.0317, lng: 38.7360),
      CityHubModel(name: 'Legehar', nameAm: 'ለገሃር', lat: 9.0108, lng: 38.7533),
      CityHubModel(name: 'Stadium', nameAm: 'ስታዲየም', lat: 9.0116, lng: 38.7578),
      CityHubModel(name: 'Bole', nameAm: 'ቦሌ', lat: 8.9974, lng: 38.7868),
      CityHubModel(name: 'Bole Bridge', nameAm: 'ቦሌ ድልድይ', lat: 8.9886, lng: 38.7915),
      CityHubModel(name: 'Kaliti', nameAm: 'ቃሊቲ', lat: 8.8949, lng: 38.7729),
      CityHubModel(name: 'Saris', nameAm: 'ሳሪስ', lat: 8.9536, lng: 38.7634),
      CityHubModel(name: 'Saris Abo', nameAm: 'ሳሪስ አቦ', lat: 8.9449, lng: 38.7676),
      CityHubModel(name: 'Ayer Tena', nameAm: 'አየር ጤና', lat: 8.9831, lng: 38.6980),
      CityHubModel(name: 'Tor Hailoch', nameAm: 'ጦር ኃይሎች', lat: 9.0117, lng: 38.7210),
      CityHubModel(name: 'Alem Bank', nameAm: 'አለም ባንክ', lat: 9.0013, lng: 38.6776),
      CityHubModel(name: 'Jemmo 1', nameAm: 'ጀሞ 1', lat: 8.9600, lng: 38.7122),
      CityHubModel(name: 'Jemmo 3', nameAm: 'ጀሞ 3', lat: 8.9557, lng: 38.6985),
      CityHubModel(name: 'Kara Kore', nameAm: 'ካራ ቆሬ', lat: 8.9756, lng: 38.6814),
      CityHubModel(name: 'Kera', nameAm: 'ቄራ', lat: 8.9857, lng: 38.7494),
      CityHubModel(name: 'Haile Garment', nameAm: 'ኃይሌ ጋርመንት', lat: 8.9377, lng: 38.7349),
      CityHubModel(name: 'Addisu Gebeya', nameAm: 'አዲሱ ገበያ', lat: 9.0614, lng: 38.7360),
      CityHubModel(name: 'Asko', nameAm: 'አስኮ', lat: 9.0656, lng: 38.6931),
      CityHubModel(name: 'Shero Meda', nameAm: 'ሽሮ ሜዳ', lat: 9.0622, lng: 38.7613),
      CityHubModel(name: '4 Kilo', nameAm: 'አራት ኪሎ', lat: 9.0339, lng: 38.7638),
      CityHubModel(name: '6 Kilo', nameAm: 'ስድስት ኪሎ', lat: 9.0462, lng: 38.7616),
      CityHubModel(name: 'Kazanchis', nameAm: 'ካዛንቺስ', lat: 9.0159, lng: 38.7713),
      CityHubModel(name: 'Lamberet', nameAm: 'ላምበረት', lat: 9.0223, lng: 38.8159),
      CityHubModel(name: 'CMC', nameAm: 'ሲኤምሲ', lat: 9.0211, lng: 38.8726),
      CityHubModel(name: 'Ayat', nameAm: 'አያት', lat: 9.0112, lng: 38.8946),
      CityHubModel(name: 'Summit', nameAm: 'ሰሚት', lat: 8.9861, lng: 38.8548),
      CityHubModel(name: 'Yeka Abado', nameAm: 'የካ አባዶ', lat: 9.0681, lng: 38.8720),
      CityHubModel(name: 'Tulu Dimtu', nameAm: 'ቱሉ ዲምቱ', lat: 8.8719, lng: 38.8180),
      CityHubModel(name: 'Koye Feche', nameAm: 'ኮዬ ፈጬ', lat: 8.9041, lng: 38.8272),
      CityHubModel(name: 'Gelan', nameAm: 'ገላን', lat: 8.8857, lng: 38.7838),
      CityHubModel(name: 'Bole Arabsa', nameAm: 'ቦሌ አራብሳ', lat: 8.9720, lng: 38.8906),
    ],
  ),
  EthiopianCity(
    slug: 'adama',
    name: 'Adama',
    nameAm: 'አዳማ',
    region: 'Oromia',
    lat: 8.5410,
    lng: 39.2705,
    hubs: [
      CityHubModel(name: 'Mebrat Hayl', nameAm: 'መብራት ኃይል', lat: 8.5418, lng: 39.2689),
      CityHubModel(name: 'Posta Bet', nameAm: 'ፖስታ ቤት', lat: 8.5450, lng: 39.2725),
      CityHubModel(name: 'Adama Bus Station', nameAm: 'አዳማ መናኸሪያ', lat: 8.5380, lng: 39.2660),
    ],
  ),
  EthiopianCity(
    slug: 'hawassa',
    name: 'Hawassa',
    nameAm: 'ሀዋሳ',
    region: 'Sidama',
    lat: 7.0621,
    lng: 38.4763,
    hubs: [
      CityHubModel(name: 'Piassa', nameAm: 'ፒያሳ', lat: 7.0625, lng: 38.4768),
      CityHubModel(name: 'Atote', nameAm: 'አቶቴ', lat: 7.0540, lng: 38.4810),
      CityHubModel(name: 'Menaharia', nameAm: 'መናኸሪያ', lat: 7.0690, lng: 38.4850),
    ],
  ),
  EthiopianCity(
    slug: 'bahir-dar',
    name: 'Bahir Dar',
    nameAm: 'ባሕር ዳር',
    region: 'Amhara',
    lat: 11.5936,
    lng: 37.3908,
    hubs: [
      CityHubModel(name: 'Papyrus', nameAm: 'ፓፒረስ', lat: 11.5930, lng: 37.3912),
      CityHubModel(name: 'Kebele 14', nameAm: 'ቀበሌ 14', lat: 11.5880, lng: 37.3860),
      CityHubModel(name: 'Bahir Dar Menaharia', nameAm: 'ባሕር ዳር መናኸሪያ', lat: 11.5865, lng: 37.3955),
    ],
  ),
  EthiopianCity(
    slug: 'gondar',
    name: 'Gondar',
    nameAm: 'ጎንደር',
    region: 'Amhara',
    lat: 12.6000,
    lng: 37.4667,
    hubs: [
      CityHubModel(name: 'Piassa', nameAm: 'ፒያሳ', lat: 12.6060, lng: 37.4650),
      CityHubModel(name: 'Azezo', nameAm: 'አዘዞ', lat: 12.5560, lng: 37.4340),
    ],
  ),
  EthiopianCity(
    slug: 'mekelle',
    name: 'Mekelle',
    nameAm: 'መቐለ',
    region: 'Tigray',
    lat: 13.4967,
    lng: 39.4753,
    hubs: [
      CityHubModel(name: 'Romanat', nameAm: 'ሮማናት', lat: 13.4969, lng: 39.4748),
      CityHubModel(name: 'Kedamay Weyane', nameAm: 'ቀዳማይ ወያነ', lat: 13.4995, lng: 39.4705),
      CityHubModel(name: 'Adi Haki', nameAm: 'ዓዲ ሓቂ', lat: 13.4830, lng: 39.4690),
    ],
  ),
  EthiopianCity(
    slug: 'dire-dawa',
    name: 'Dire Dawa',
    nameAm: 'ድሬዳዋ',
    region: 'Dire Dawa',
    lat: 9.5931,
    lng: 41.8661,
    hubs: [
      CityHubModel(name: 'Kezira', nameAm: 'ከዚራ', lat: 9.5965, lng: 41.8630),
      CityHubModel(name: 'Taiwan', nameAm: 'ታይዋን', lat: 9.5890, lng: 41.8610),
      CityHubModel(name: 'Sabian', nameAm: 'ሳቢያን', lat: 9.6010, lng: 41.8550),
    ],
  ),
  EthiopianCity(
    slug: 'jimma',
    name: 'Jimma',
    nameAm: 'ጅማ',
    region: 'Oromia',
    lat: 7.6785,
    lng: 36.8384,
    hubs: [
      CityHubModel(name: 'Merkato', nameAm: 'መርካቶ', lat: 7.6770, lng: 36.8350),
      CityHubModel(name: 'Bossa Addis', nameAm: 'ቦሳ አዲስ', lat: 7.6820, lng: 36.8420),
    ],
  ),
  EthiopianCity(
    slug: 'dessie',
    name: 'Dessie',
    nameAm: 'ደሴ',
    region: 'Amhara',
    lat: 11.1333,
    lng: 39.6333,
    hubs: [
      CityHubModel(name: 'Piassa', nameAm: 'ፒያሳ', lat: 11.1338, lng: 39.6340),
      CityHubModel(name: 'Buanbua Wuha', nameAm: 'ቧንቧ ውሃ', lat: 11.1250, lng: 39.6390),
    ],
  ),
  EthiopianCity(
    slug: 'bishoftu',
    name: 'Bishoftu',
    nameAm: 'ቢሾፍቱ',
    region: 'Oromia',
    lat: 8.7523,
    lng: 38.9785,
    hubs: [
      CityHubModel(name: 'Kuriftu', nameAm: 'ኩሪፍቱ', lat: 8.7610, lng: 38.9830),
      CityHubModel(name: 'Bishoftu Menaharia', nameAm: 'ቢሾፍቱ መናኸሪያ', lat: 8.7480, lng: 38.9760),
    ],
  ),
  EthiopianCity(
    slug: 'shashamane',
    name: 'Shashamane',
    nameAm: 'ሻሸመኔ',
    region: 'Oromia',
    lat: 7.1973,
    lng: 38.6005,
    hubs: [
      CityHubModel(name: 'Awasho', nameAm: 'አዋሾ', lat: 7.1950, lng: 38.5980),
      CityHubModel(name: 'Arada', nameAm: 'አራዳ', lat: 7.2000, lng: 38.6030),
    ],
  ),
  EthiopianCity(
    slug: 'arba-minch',
    name: 'Arba Minch',
    nameAm: 'አርባ ምንጭ',
    region: 'South Ethiopia',
    lat: 6.0333,
    lng: 37.5500,
    hubs: [
      CityHubModel(name: 'Sikela', nameAm: 'ሲቀላ', lat: 6.0380, lng: 37.5540),
      CityHubModel(name: 'Secha', nameAm: 'ሴቻ', lat: 6.0210, lng: 37.5480),
    ],
  ),
  EthiopianCity(
    slug: 'harar',
    name: 'Harar',
    nameAm: 'ሐረር',
    region: 'Harari',
    lat: 9.3139,
    lng: 42.1182,
    hubs: [
      CityHubModel(name: 'Jugol Gate', nameAm: 'ጀጎል በር', lat: 9.3110, lng: 42.1260),
      CityHubModel(name: 'Shenkor', nameAm: 'ሸንኮር', lat: 9.3170, lng: 42.1130),
    ],
  ),
  EthiopianCity(
    slug: 'jigjiga',
    name: 'Jigjiga',
    nameAm: 'ጅግጅጋ',
    region: 'Somali',
    lat: 9.3500,
    lng: 42.8000,
    hubs: [
      CityHubModel(name: 'Taiwan Market', nameAm: 'ታይዋን ገበያ', lat: 9.3520, lng: 42.7960),
      CityHubModel(name: 'Karamara', nameAm: 'ካራማራ', lat: 9.3460, lng: 42.8040),
    ],
  ),
  EthiopianCity(
    slug: 'debre-birhan',
    name: 'Debre Birhan',
    nameAm: 'ደብረ ብርሃን',
    region: 'Amhara',
    lat: 9.6830,
    lng: 39.5330,
    hubs: [
      CityHubModel(name: 'Tebase', nameAm: 'ጠባሴ', lat: 9.6790, lng: 39.5300),
      CityHubModel(name: 'Atse Zerayacob', nameAm: 'አፄ ዘርዓያዕቆብ', lat: 9.6850, lng: 39.5360),
    ],
  ),
  EthiopianCity(
    slug: 'nekemte',
    name: 'Nekemte',
    nameAm: 'ነቀምት',
    region: 'Oromia',
    lat: 9.0830,
    lng: 36.5500,
    hubs: [
      CityHubModel(name: 'Darge', nameAm: 'ዳርጌ', lat: 9.0840, lng: 36.5520),
      CityHubModel(name: 'Bake Jama', nameAm: 'ባኬ ጃማ', lat: 9.0800, lng: 36.5460),
    ],
  ),
  EthiopianCity(
    slug: 'wolaita-sodo',
    name: 'Wolaita Sodo',
    nameAm: 'ወላይታ ሶዶ',
    region: 'South Ethiopia',
    lat: 6.9000,
    lng: 37.7500,
    hubs: [
      CityHubModel(name: 'Tona', nameAm: 'ቶና', lat: 6.9020, lng: 37.7520),
      CityHubModel(name: 'Merkato', nameAm: 'መርካቶ', lat: 6.8970, lng: 37.7480),
    ],
  ),
  EthiopianCity(
    slug: 'hosaena',
    name: 'Hosaena',
    nameAm: 'ሆሳዕና',
    region: 'Central Ethiopia',
    lat: 7.5500,
    lng: 37.8500,
    hubs: [
      CityHubModel(name: 'Sech Duna', nameAm: 'ሰች ዱና', lat: 7.5520, lng: 37.8520),
      CityHubModel(name: 'Bobicho', nameAm: 'ቦቢቾ', lat: 7.5470, lng: 37.8470),
    ],
  ),
  EthiopianCity(
    slug: 'semera',
    name: 'Semera',
    nameAm: 'ሰመራ',
    region: 'Afar',
    lat: 11.7920,
    lng: 41.0090,
    hubs: [
      CityHubModel(name: 'Semera Center', nameAm: 'ሰመራ መሃል', lat: 11.7925, lng: 41.0095),
      CityHubModel(name: 'Logiya Junction', nameAm: 'ሎጊያ መገናኛ', lat: 11.7330, lng: 40.9830),
    ],
  ),
  EthiopianCity(
    slug: 'gambela',
    name: 'Gambela',
    nameAm: 'ጋምቤላ',
    region: 'Gambela',
    lat: 8.2500,
    lng: 34.5830,
    hubs: [
      CityHubModel(name: 'Baro Bridge', nameAm: 'ባሮ ድልድይ', lat: 8.2510, lng: 34.5840),
      CityHubModel(name: 'Newland', nameAm: 'ኒውላንድ', lat: 8.2480, lng: 34.5800),
    ],
  ),
  EthiopianCity(
    slug: 'assosa',
    name: 'Assosa',
    nameAm: 'አሶሳ',
    region: 'Benishangul-Gumuz',
    lat: 10.0670,
    lng: 34.5170,
    hubs: [
      CityHubModel(name: 'Assosa Center', nameAm: 'አሶሳ መሃል', lat: 10.0675, lng: 34.5175),
      CityHubModel(name: 'Menaharia', nameAm: 'መናኸሪያ', lat: 10.0640, lng: 34.5140),
    ],
  ),
];

/// Returns true when `(lat, lng)` falls within Ethiopia's bounding box.
bool isInsideEthiopia(double lat, double lng) {
  return lat >= 3.4 && lat <= 14.9 && lng >= 32.9 && lng <= 48.0;
}

/// Computes Haversine distance in meters between two WGS84 coordinates.
double haversineMeters(double lat1, double lng1, double lat2, double lng2) {
  const earthRadiusMeters = 6371000.0;
  final dLat = _toRadians(lat2 - lat1);
  final dLng = _toRadians(lng2 - lng1);
  final a = math.sin(dLat / 2) * math.sin(dLat / 2) +
      math.cos(_toRadians(lat1)) *
          math.cos(_toRadians(lat2)) *
          math.sin(dLng / 2) *
          math.sin(dLng / 2);
  final c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a));
  return earthRadiusMeters * c;
}

double _toRadians(double deg) => deg * (math.pi / 180.0);

/// Finds the nearest Ethiopian city from [cities] (defaults to [ethiopianCities]).
EthiopianCity findNearestCity(
  double lat,
  double lng, {
  List<EthiopianCity> cities = ethiopianCities,
}) {
  if (cities.isEmpty) return ethiopianCities.first;
  EthiopianCity best = cities.first;
  double bestDist = haversineMeters(lat, lng, best.lat, best.lng);
  for (var i = 1; i < cities.length; i++) {
    final c = cities[i];
    final d = haversineMeters(lat, lng, c.lat, c.lng);
    if (d < bestDist) {
      best = c;
      bestDist = d;
    }
  }
  return best;
}

EthiopianCity cityBySlug(
  String? slug, {
  List<EthiopianCity> cities = ethiopianCities,
}) {
  if (slug != null && slug.isNotEmpty) {
    for (final c in cities) {
      if (c.slug == slug) return c;
    }
  }
  return cities.isNotEmpty ? cities.first : ethiopianCities.first;
}
