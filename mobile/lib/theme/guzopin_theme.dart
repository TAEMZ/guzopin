import 'package:flutter/material.dart';

/// GuzoPin anti-slop design tokens from docs/architecture-contract.md.
class GuzoPinColors {
  static const Color asphaltInk = Color(0xFF14191F);
  static const Color sunlitChalk = Color(0xFFF8FAFC);
  static const Color pureWhite = Color(0xFFFFFFFF);
  static const Color minibusCobalt = Color(0xFF1D4ED8);
  static const Color anbessaAmber = Color(0xFFD97706);
  static const Color signalCrimson = Color(0xFFDC2626);
  static const Color confirmPine = Color(0xFF15803D);
  static const Color borderSlate = Color(0xFFE2E8F0);
  static const Color mutedInk = Color(0xFF64748B);

  // Dark mode tokens
  static const Color nightAsphalt = Color(0xFF0F1419);
  static const Color nightSurface = Color(0xFF182028);
  static const Color nightBorder = Color(0xFF2B3644);
  static const Color nightText = Color(0xFFF1F5F9);
  static const Color nightMuted = Color(0xFF94A3B8);
}

class GuzoPinTheme {
  static const List<FontFeature> tabularNums = [FontFeature.tabularFigures()];

  static ThemeData light() {
    return ThemeData(
      useMaterial3: true,
      brightness: Brightness.light,
      scaffoldBackgroundColor: GuzoPinColors.sunlitChalk,
      colorScheme: const ColorScheme.light(
        primary: GuzoPinColors.minibusCobalt,
        secondary: GuzoPinColors.anbessaAmber,
        error: GuzoPinColors.signalCrimson,
        surface: GuzoPinColors.sunlitChalk,
        onSurface: GuzoPinColors.asphaltInk,
      ),
      appBarTheme: const AppBarTheme(
        backgroundColor: GuzoPinColors.sunlitChalk,
        foregroundColor: GuzoPinColors.asphaltInk,
        elevation: 0,
        scrolledUnderElevation: 0,
        surfaceTintColor: Colors.transparent,
      ),
      cardTheme: CardThemeData(
        color: GuzoPinColors.pureWhite,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(12),
          side: const BorderSide(color: GuzoPinColors.borderSlate, width: 1),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: GuzoPinColors.pureWhite,
        contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: const BorderSide(color: GuzoPinColors.borderSlate, width: 1),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: const BorderSide(color: GuzoPinColors.borderSlate, width: 1),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: const BorderSide(color: GuzoPinColors.asphaltInk, width: 1.5),
        ),
      ),
      dividerTheme: const DividerThemeData(
        color: GuzoPinColors.borderSlate,
        thickness: 1,
        space: 1,
      ),
    );
  }

  static ThemeData dark() {
    return ThemeData(
      useMaterial3: true,
      brightness: Brightness.dark,
      scaffoldBackgroundColor: GuzoPinColors.nightAsphalt,
      colorScheme: const ColorScheme.dark(
        primary: GuzoPinColors.minibusCobalt,
        secondary: GuzoPinColors.anbessaAmber,
        error: GuzoPinColors.signalCrimson,
        surface: GuzoPinColors.nightSurface,
        onSurface: GuzoPinColors.nightText,
      ),
      appBarTheme: const AppBarTheme(
        backgroundColor: GuzoPinColors.nightAsphalt,
        foregroundColor: GuzoPinColors.nightText,
        elevation: 0,
        scrolledUnderElevation: 0,
        surfaceTintColor: Colors.transparent,
      ),
      cardTheme: CardThemeData(
        color: GuzoPinColors.nightSurface,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(12),
          side: const BorderSide(color: GuzoPinColors.nightBorder, width: 1),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: GuzoPinColors.nightSurface,
        contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: const BorderSide(color: GuzoPinColors.nightBorder, width: 1),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: const BorderSide(color: GuzoPinColors.nightBorder, width: 1),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: const BorderSide(color: GuzoPinColors.minibusCobalt, width: 1.5),
        ),
      ),
      dividerTheme: const DividerThemeData(
        color: GuzoPinColors.nightBorder,
        thickness: 1,
        space: 1,
      ),
    );
  }
}
