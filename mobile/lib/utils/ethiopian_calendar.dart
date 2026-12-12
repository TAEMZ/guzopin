import '../l10n/app_strings.dart';

/// Ethiopian Calendar & 12-hour Ethiopian Clock converter.
///
/// Uses zero-dependency Julian Day Number (JDN) arithmetic with epoch
/// `1 Meskerem 1` = JDN `1724221`, normalized to `Africa/Addis_Ababa` (`UTC+3`).
/// Leap year rule: `ethYear % 4 == 3` has 6 days in Pagumen, otherwise 5.
class EthiopianDateTime {
  static const int ethiopianEpochJdn = 1724221;
  static const Duration eatOffset = Duration(hours: 3);

  final int year;
  final int month; // 1..13 (13 = Pagumen)
  final int day; // 1..30 (1..5/6 for Pagumen)
  final int eatHour; // 0..23 in UTC+3
  final int minute; // 0..59

  const EthiopianDateTime({
    required this.year,
    required this.month,
    required this.day,
    required this.eatHour,
    required this.minute,
  });

  /// Converts any [DateTime] into an [EthiopianDateTime] in `UTC+3` (EAT).
  factory EthiopianDateTime.fromDateTime(DateTime dateTime) {
    final eat = dateTime.toUtc().add(eatOffset);
    final jdn = gregorianToJdn(eat.year, eat.month, eat.day);
    final eth = jdnToEthiopian(jdn);
    return EthiopianDateTime(
      year: eth.year,
      month: eth.month,
      day: eth.day,
      eatHour: eat.hour,
      minute: eat.minute,
    );
  }

  /// Returns true if [ethYear] is an Ethiopian leap year (6 days in Pagumen).
  static bool isLeapYear(int ethYear) => ((ethYear % 4) + 4) % 4 == 3;

  /// Number of days in [ethMonth] (1..13) of [ethYear].
  static int daysInMonth(int ethYear, int ethMonth) {
    if (ethMonth == 13) return isLeapYear(ethYear) ? 6 : 5;
    return 30;
  }

  /// Converts a Gregorian `(year, month, day)` to Julian Day Number.
  static int gregorianToJdn(int year, int month, int day) {
    final a = (14 - month) ~/ 12;
    final y = year + 4800 - a;
    final m = month + 12 * a - 3;
    return day +
        ((153 * m + 2) ~/ 5) +
        365 * y +
        (y ~/ 4) -
        (y ~/ 100) +
        (y ~/ 400) -
        32045;
  }

  /// Converts an Ethiopian `(year, month, day)` to Julian Day Number.
  static int ethiopianToJdn(int ethYear, int ethMonth, int ethDay) {
    return ethiopianEpochJdn +
        365 * (ethYear - 1) +
        (ethYear ~/ 4) +
        30 * (ethMonth - 1) +
        (ethDay - 1);
  }

  /// Converts a Julian Day Number to Ethiopian `(year, month, day)`.
  static ({int year, int month, int day}) jdnToEthiopian(int jdn) {
    final daysSinceEpoch = jdn - ethiopianEpochJdn;
    final cycles = daysSinceEpoch >= 0
        ? daysSinceEpoch ~/ 1461
        : -((-daysSinceEpoch + 1460) ~/ 1461);
    final rem = daysSinceEpoch - cycles * 1461;

    final int yearInCycle;
    final int dayOfYear;
    if (rem < 365) {
      yearInCycle = 0;
      dayOfYear = rem;
    } else if (rem < 730) {
      yearInCycle = 1;
      dayOfYear = rem - 365;
    } else if (rem < 1096) {
      yearInCycle = 2;
      dayOfYear = rem - 730;
    } else {
      yearInCycle = 3;
      dayOfYear = rem - 1096;
    }

    final ethYear = cycles * 4 + yearInCycle + 1;
    final ethMonth = (dayOfYear ~/ 30) + 1;
    final ethDay = (dayOfYear % 30) + 1;
    return (year: ethYear, month: ethMonth, day: ethDay);
  }

  /// 12-hour Ethiopian clock hour (1..12), offset by 6 hours from EAT.
  int get ethHour {
    final shifted = (((eatHour - 6) % 12) + 12) % 12;
    return shifted == 0 ? 12 : shifted;
  }

  /// Amharic period of day: `ጠዋት`, `ቀን`, `ማታ`, or `ሌሊት`.
  String get periodAm {
    if (eatHour >= 6 && eatHour < 12) return 'ጠዋት';
    if (eatHour >= 12 && eatHour < 18) return 'ቀን';
    if (eatHour >= 18 && eatHour < 22) return 'ማታ';
    return 'ሌሊት';
  }

  /// English period of day corresponding to the Ethiopian clock.
  String get periodEn {
    if (eatHour >= 6 && eatHour < 12) return 'Morning';
    if (eatHour >= 12 && eatHour < 18) return 'Day';
    if (eatHour >= 18 && eatHour < 22) return 'Evening';
    return 'Night';
  }

  String formatDate({AppLang lang = AppLang.en}) {
    final strings = AppStrings.of(lang);
    final monthName = strings.ethiopianMonth(month);
    if (lang == AppLang.am) {
      return '$monthName $day ቀን $year ዓ.ም.';
    }
    return '$monthName $day, $year ዓ.ም.';
  }

  String formatTime({AppLang lang = AppLang.am}) {
    final mm = minute.toString().padLeft(2, '0');
    final period = lang == AppLang.am ? periodAm : periodEn;
    return '$ethHour:$mm $period';
  }

  String formatDateTime({AppLang lang = AppLang.en}) {
    return '${formatDate(lang: lang)} · ${formatTime(lang: lang)}';
  }

  /// Formats [dateTime] as either Ethiopian Calendar + 12h clock or Gregorian EAT.
  static String formatTimestamp(
    DateTime dateTime, {
    AppLang lang = AppLang.en,
    bool useEthiopianCalendar = true,
  }) {
    if (useEthiopianCalendar) {
      return EthiopianDateTime.fromDateTime(dateTime).formatDateTime(lang: lang);
    }
    final eat = dateTime.toUtc().add(eatOffset);
    final mm = eat.minute.toString().padLeft(2, '0');
    final hh = eat.hour.toString().padLeft(2, '0');
    return '${eat.year}-${eat.month.toString().padLeft(2, '0')}-${eat.day.toString().padLeft(2, '0')} $hh:$mm EAT';
  }
}
