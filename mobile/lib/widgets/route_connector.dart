import 'package:flutter/material.dart';

import '../models/guzopin_models.dart';
import '../theme/guzopin_theme.dart';

/// Returns the transit mode icon used across map capsule markers and route cards.
IconData transportModeIcon(TransportType type) {
  switch (type) {
    case TransportType.minibus:
      return Icons.airport_shuttle_outlined;
    case TransportType.anbessaBus:
    case TransportType.shegerBus:
    case TransportType.intercityBus:
      return Icons.directions_bus_outlined;
    case TransportType.bajaj:
      return Icons.electric_rickshaw_outlined;
    case TransportType.lada:
    case TransportType.rideSpot:
    case TransportType.ride:
    case TransportType.feres:
    case TransportType.yango:
      return Icons.local_taxi_outlined;
    case TransportType.lightRail:
      return Icons.tram_outlined;
  }
}

/// Returns a compact short label for capsule map markers.
String transportShortLabel(TransportType type) {
  switch (type) {
    case TransportType.minibus:
      return 'Mini';
    case TransportType.anbessaBus:
      return 'Anb';
    case TransportType.shegerBus:
      return 'Shg';
    case TransportType.bajaj:
      return 'Bjj';
    case TransportType.lada:
      return 'Lada';
    case TransportType.lightRail:
      return 'LRT';
    case TransportType.rideSpot:
      return 'Motors';
    case TransportType.intercityBus:
      return 'Bus';
    case TransportType.ride:
      return 'RIDE';
    case TransportType.feres:
      return 'Feres';
    case TransportType.yango:
      return 'Yango';
  }
}

/// Citymapper-style visual transit route connector:
/// origin circle `●` → colored mode line + `ETB` fare capsule → destination pin `◉`.
class RouteConnector extends StatelessWidget {
  final String fromPlace;
  final String toPlace;
  final String fareLabel;
  final Color modeColor;
  final IconData modeIcon;
  final bool large;

  const RouteConnector({
    super.key,
    required this.fromPlace,
    required this.toPlace,
    required this.fareLabel,
    required this.modeColor,
    required this.modeIcon,
    this.large = false,
  });

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final textColor = isDark ? GuzoPinColors.nightText : GuzoPinColors.asphaltInk;
    final surfaceBg = isDark ? GuzoPinColors.nightAsphalt : GuzoPinColors.pureWhite;
    final placeFontSize = large ? 17.0 : 14.5;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.center,
          children: [
            Expanded(
              child: Text(
                fromPlace,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: placeFontSize,
                  fontWeight: FontWeight.w800,
                  letterSpacing: -0.2,
                  color: textColor,
                ),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Text(
                toPlace,
                textAlign: TextAlign.end,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: placeFontSize,
                  fontWeight: FontWeight.w800,
                  letterSpacing: -0.2,
                  color: textColor,
                ),
              ),
            ),
          ],
        ),
        const SizedBox(height: 8),
        Row(
          children: [
            // Origin circle ●
            Container(
              width: 11,
              height: 11,
              decoration: BoxDecoration(
                color: modeColor,
                shape: BoxShape.circle,
                border: Border.all(color: surfaceBg, width: 2),
                boxShadow: [
                  BoxShadow(
                    color: modeColor.withOpacity(0.35),
                    blurRadius: 0,
                    spreadRadius: 1.5,
                  ),
                ],
              ),
            ),
            Expanded(
              child: Container(
                height: 3,
                color: modeColor,
              ),
            ),
            // Fare capsule
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
              decoration: BoxDecoration(
                color: modeColor.withOpacity(isDark ? 0.22 : 0.12),
                borderRadius: BorderRadius.circular(999),
                border: Border.all(color: modeColor, width: 1.25),
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(modeIcon, size: 13, color: modeColor),
                  const SizedBox(width: 4),
                  Text(
                    fareLabel,
                    style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w800,
                      color: isDark ? GuzoPinColors.nightText : modeColor,
                      fontFeatures: GuzoPinTheme.tabularNums,
                    ),
                  ),
                ],
              ),
            ),
            Expanded(
              child: Container(
                height: 3,
                color: modeColor,
              ),
            ),
            // Destination pin ◉
            Container(
              width: 14,
              height: 14,
              decoration: BoxDecoration(
                color: surfaceBg,
                shape: BoxShape.circle,
                border: Border.all(color: modeColor, width: 2.5),
              ),
              child: Center(
                child: Container(
                  width: 5,
                  height: 5,
                  decoration: BoxDecoration(
                    color: modeColor,
                    shape: BoxShape.circle,
                  ),
                ),
              ),
            ),
          ],
        ),
      ],
    );
  }
}
