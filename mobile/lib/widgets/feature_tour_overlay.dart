import 'package:flutter/material.dart';

import '../l10n/app_strings.dart';
import '../theme/guzopin_theme.dart';

enum _PointerEdge { topLeft, topRight, bottomCenter, bottomRight }

class _TourStep {
  final String titleEn;
  final String titleAm;
  final String bodyEn;
  final String bodyAm;
  final IconData icon;
  final Alignment alignment;
  final _PointerEdge pointerEdge;
  final String? sceneAsset;
  final List<String> vehicleAssets;

  const _TourStep({
    required this.titleEn,
    required this.titleAm,
    required this.bodyEn,
    required this.bodyAm,
    required this.icon,
    required this.alignment,
    required this.pointerEdge,
    this.sceneAsset,
    this.vehicleAssets = const [],
  });
}

const List<_TourStep> _kTourSteps = [
  _TourStep(
    titleEn: 'Search Routes & Switch Cities',
    titleAm: 'መንገድ ይፈልጉ እና ከተማ ይቀይሩ',
    bodyEn:
        'Pick any of 21 Ethiopian cities, search corridors like Bole to Piassa, or tap GPS to center on your location.',
    bodyAm:
        'ከ21 የኢትዮጵያ ከተሞች ይምረጡ፣ መስመሮችን ይፈልጉ ወይም ወደ አካባቢዎ ለመዝለል GPS ይንኩ።',
    icon: Icons.search_rounded,
    alignment: Alignment(0, -0.58),
    pointerEdge: _PointerEdge.topLeft,
    sceneAsset: 'assets/onboarding/page1.jpg',
  ),
  _TourStep(
    titleEn: 'Filter by Transport Mode',
    titleAm: 'በትራንስፖርት አይነት ያጣሩ',
    bodyEn:
        'Swipe the mode cards to filter Minibus, Anbessa, Sheger, Bajaj, Lada, Light Rail, RIDE, Feres, Yango, or Live Alerts.',
    bodyAm:
        'ሚኒባስ፣ አንበሳ፣ ሸገር፣ ባጃጅ፣ ላዳ፣ ቀላል ባቡር፣ ራይድ ወይም የቀጥታ ማንቂያዎችን ለማጣራት ይንኩ።',
    icon: Icons.layers_outlined,
    alignment: Alignment(0, -0.26),
    pointerEdge: _PointerEdge.topLeft,
    vehicleAssets: [
      'assets/transport/minibus.png',
      'assets/transport/bajaj.png',
      'assets/transport/anbessa_bus.png',
    ],
  ),
  _TourStep(
    titleEn: 'Nearby Boarding Spots',
    titleAm: 'በአቅራቢያ ያሉ መሳፈሪያዎች',
    bodyEn:
        'Drag the bottom sheet up to browse verified stops, ETB fares, and queue status. Tap any spot to confirm or follow.',
    bodyAm:
        'የታችኛውን ፓነል ወደ ላይ በመሳብ የተረጋገጡ መሳፈሪያዎችን፣ ታሪፎችን እና የሰልፍ ሁኔታን ይመልከቱ።',
    icon: Icons.explore_outlined,
    alignment: Alignment(0, 0.50),
    pointerEdge: _PointerEdge.bottomCenter,
    vehicleAssets: [
      'assets/transport/sheger_bus.png',
      'assets/transport/light_rail.png',
    ],
  ),
  _TourStep(
    titleEn: 'Pin a Spot or Live Alert',
    titleAm: 'ቦታ ወይም የቀጥታ ማንቂያ ያስቀምጡ',
    bodyEn:
        'Tap anywhere on the map or use + Pin Spot to report a boarding stop or a 90-minute live alert.',
    bodyAm:
        'ቦታ ለማስቀመጥ ካርታው ላይ ይንኩ ወይም + Pin Spot ን ይጫኑ።',
    icon: Icons.add_location_alt_outlined,
    alignment: Alignment(0, 0.36),
    pointerEdge: _PointerEdge.bottomRight,
    vehicleAssets: [
      'assets/transport/bajaj.png',
      'assets/transport/ride.png',
    ],
  ),
  _TourStep(
    titleEn: 'City Chat',
    titleAm: 'የከተማ ውይይት',
    bodyEn:
        'Open Chat inside Profile to message commuters in your city, reply to updates, @mention followed users, or share pins.',
    bodyAm:
        'በከተማዎ ውስጥ ካሉ ተጓዦች ጋር ለመወያየት፣ መልስ ለመስጠት እና ቦታ ለማጋራት Chat ይክፈቱ።',
    icon: Icons.forum_outlined,
    alignment: Alignment(0, -0.58),
    pointerEdge: _PointerEdge.topRight,
    sceneAsset: 'assets/onboarding/page2.jpg',
  ),
  _TourStep(
    titleEn: 'Profile, Theme & 1-Year Pro',
    titleAm: 'መገለጫ፣ ገጽታ እና 1-ዓመት ፕሮ',
    bodyEn:
        'View your Trust Score, switch Light or Dark theme, pick English or Amharic, and manage your 14-day trial or 1-Year Pro.',
    bodyAm:
        'የታማኝነት ነጥብዎን፣ የጨለማ/ብርሃን ገጽታን እና የ14-ቀን ነጻ ሙከራ ወይም ፕሮ ሁኔታን ይመልከቱ።',
    icon: Icons.person_outline_rounded,
    alignment: Alignment(0, -0.58),
    pointerEdge: _PointerEdge.topRight,
    vehicleAssets: [
      'assets/transport/feres.png',
      'assets/transport/yango.png',
    ],
  ),
];

/// Premium clay-toy styled coachmark modal with directional pointy beak and
/// Skip / Back / Next controls.
class FeatureTourOverlay extends StatefulWidget {
  final AppLang lang;
  final VoidCallback onDismiss;

  const FeatureTourOverlay({
    super.key,
    required this.lang,
    required this.onDismiss,
  });

  @override
  State<FeatureTourOverlay> createState() => _FeatureTourOverlayState();
}

class _FeatureTourOverlayState extends State<FeatureTourOverlay> {
  int _index = 0;

  BorderRadius _cardRadius(_PointerEdge edge) {
    const r = Radius.circular(20);
    const sharp = Radius.circular(4);
    switch (edge) {
      case _PointerEdge.topLeft:
        return const BorderRadius.only(
          topLeft: sharp,
          topRight: r,
          bottomLeft: r,
          bottomRight: r,
        );
      case _PointerEdge.topRight:
        return const BorderRadius.only(
          topLeft: r,
          topRight: sharp,
          bottomLeft: r,
          bottomRight: r,
        );
      case _PointerEdge.bottomRight:
        return const BorderRadius.only(
          topLeft: r,
          topRight: r,
          bottomLeft: r,
          bottomRight: sharp,
        );
      case _PointerEdge.bottomCenter:
        return const BorderRadius.all(r);
    }
  }

  Widget _buildBeak(_PointerEdge edge, Color cardBg, Color borderColor) {
    final isTop =
        edge == _PointerEdge.topLeft || edge == _PointerEdge.topRight;
    final align = edge == _PointerEdge.topLeft
        ? Alignment.centerLeft
        : edge == _PointerEdge.bottomCenter
            ? Alignment.center
            : Alignment.centerRight;

    return Align(
      alignment: align,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 24),
        child: CustomPaint(
          size: const Size(18, 9),
          painter: _BeakPainter(
            fillColor: cardBg,
            borderColor: borderColor,
            pointUp: isTop,
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final isAm = widget.lang == AppLang.am;
    final step = _kTourSteps[_index];
    final isFirst = _index == 0;
    final isLast = _index == _kTourSteps.length - 1;
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final cardBg = isDark ? const Color(0xFF121820) : Colors.white;
    final stageStart = isDark ? const Color(0xFF0F1B33) : const Color(0xFFEFF6FF);
    final stageEnd = isDark ? const Color(0xFF162645) : const Color(0xFFDBEAFE);
    final textColor = isDark ? const Color(0xFFF1F5F9) : const Color(0xFF14191F);
    final mutedColor = isDark ? const Color(0xFF94A3B8) : const Color(0xFF64748B);
    final borderColor = GuzoPinColors.minibusCobalt.withOpacity(0.38);

    final isTopBeak = step.pointerEdge == _PointerEdge.topLeft ||
        step.pointerEdge == _PointerEdge.topRight;

    return Positioned.fill(
      child: Material(
        color: Colors.black.withOpacity(0.36),
        child: SafeArea(
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
            child: Align(
              alignment: step.alignment,
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 360),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    if (isTopBeak)
                      _buildBeak(step.pointerEdge, stageStart, borderColor),
                    Container(
                      decoration: BoxDecoration(
                        color: cardBg,
                        borderRadius: _cardRadius(step.pointerEdge),
                        border: Border.all(color: borderColor),
                        boxShadow: [
                          BoxShadow(
                            color: Colors.black.withOpacity(0.28),
                            blurRadius: 24,
                            offset: const Offset(0, 10),
                          ),
                        ],
                      ),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          // 3D clay-toy visual header
                          ClipRRect(
                            borderRadius: BorderRadius.only(
                              topLeft: step.pointerEdge == _PointerEdge.topLeft
                                  ? const Radius.circular(3)
                                  : const Radius.circular(19),
                              topRight: step.pointerEdge == _PointerEdge.topRight
                                  ? const Radius.circular(3)
                                  : const Radius.circular(19),
                            ),
                            child: Container(
                              height: 112,
                              width: double.infinity,
                              decoration: BoxDecoration(
                                gradient: LinearGradient(
                                  begin: Alignment.topLeft,
                                  end: Alignment.bottomRight,
                                  colors: [stageStart, stageEnd],
                                ),
                              ),
                              child: Stack(
                                children: [
                                  Positioned.fill(
                                    child: step.sceneAsset != null
                                        ? Image.asset(
                                            step.sceneAsset!,
                                            fit: BoxFit.cover,
                                          )
                                        : Row(
                                            mainAxisAlignment:
                                                MainAxisAlignment.center,
                                            children: step.vehicleAssets
                                                .map(
                                                  (asset) => Container(
                                                    margin: const EdgeInsets
                                                        .symmetric(
                                                      horizontal: 6,
                                                    ),
                                                    padding:
                                                        const EdgeInsets.all(8),
                                                    decoration: BoxDecoration(
                                                      color: isDark
                                                          ? const Color(
                                                              0xFF1E293B,
                                                            ).withOpacity(0.85)
                                                          : Colors.white
                                                              .withOpacity(0.82),
                                                      borderRadius:
                                                          BorderRadius.circular(
                                                        16,
                                                      ),
                                                      border: Border.all(
                                                        color: Colors.white
                                                            .withOpacity(0.5),
                                                      ),
                                                    ),
                                                    child: Image.asset(
                                                      asset,
                                                      width: 64,
                                                      height: 52,
                                                      fit: BoxFit.contain,
                                                    ),
                                                  ),
                                                )
                                                .toList(),
                                          ),
                                  ),
                                  Positioned(
                                    top: 10,
                                    left: 10,
                                    right: 10,
                                    child: Row(
                                      mainAxisAlignment:
                                          MainAxisAlignment.spaceBetween,
                                      children: [
                                        Container(
                                          padding: const EdgeInsets.symmetric(
                                            horizontal: 10,
                                            vertical: 4,
                                          ),
                                          decoration: BoxDecoration(
                                            color: Colors.white.withOpacity(0.92),
                                            borderRadius:
                                                BorderRadius.circular(99),
                                          ),
                                          child: Text(
                                            '${isAm ? 'መመሪያ' : 'Quick Guide'} ${_index + 1} / ${_kTourSteps.length}',
                                            style: const TextStyle(
                                              fontSize: 10.5,
                                              fontWeight: FontWeight.w800,
                                              color: Color(0xFF1E3A8A),
                                            ),
                                          ),
                                        ),
                                        InkWell(
                                          onTap: widget.onDismiss,
                                          borderRadius:
                                              BorderRadius.circular(99),
                                          child: Container(
                                            width: 28,
                                            height: 28,
                                            decoration: BoxDecoration(
                                              color:
                                                  Colors.white.withOpacity(0.92),
                                              shape: BoxShape.circle,
                                            ),
                                            child: const Icon(
                                              Icons.close,
                                              size: 16,
                                              color: Color(0xFF334155),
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
                          Padding(
                            padding: const EdgeInsets.all(16),
                            child: Column(
                              mainAxisSize: MainAxisSize.min,
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: [
                                    Container(
                                      width: 30,
                                      height: 30,
                                      decoration: BoxDecoration(
                                        color: GuzoPinColors.minibusCobalt
                                            .withOpacity(0.14),
                                        borderRadius: BorderRadius.circular(9),
                                      ),
                                      child: Icon(
                                        step.icon,
                                        size: 16,
                                        color: GuzoPinColors.minibusCobalt,
                                      ),
                                    ),
                                    const SizedBox(width: 8),
                                    Expanded(
                                      child: Text(
                                        isAm ? step.titleAm : step.titleEn,
                                        style: TextStyle(
                                          fontSize: 14.5,
                                          fontWeight: FontWeight.w800,
                                          color: textColor,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 8),
                                Text(
                                  isAm ? step.bodyAm : step.bodyEn,
                                  style: TextStyle(
                                    fontSize: 12.5,
                                    height: 1.45,
                                    color: mutedColor,
                                  ),
                                ),
                                const SizedBox(height: 12),
                                Row(
                                  children: List.generate(
                                    _kTourSteps.length,
                                    (i) {
                                      final active = i == _index;
                                      return AnimatedContainer(
                                        duration:
                                            const Duration(milliseconds: 180),
                                        margin: const EdgeInsets.only(right: 5),
                                        height: 6,
                                        width: active ? 22 : 6,
                                        decoration: BoxDecoration(
                                          color: active
                                              ? const Color(0xFF2563EB)
                                              : mutedColor.withOpacity(0.3),
                                          borderRadius:
                                              BorderRadius.circular(99),
                                        ),
                                      );
                                    },
                                  ),
                                ),
                                const SizedBox(height: 12),
                                Row(
                                  mainAxisAlignment:
                                      MainAxisAlignment.spaceBetween,
                                  children: [
                                    TextButton(
                                      onPressed: widget.onDismiss,
                                      child: Text(
                                        isAm ? 'ዝለል' : 'Skip',
                                        style: TextStyle(
                                          fontSize: 12.5,
                                          fontWeight: FontWeight.w600,
                                          color: mutedColor,
                                        ),
                                      ),
                                    ),
                                    Row(
                                      mainAxisSize: MainAxisSize.min,
                                      children: [
                                        if (!isFirst) ...[
                                          OutlinedButton(
                                            onPressed: () =>
                                                setState(() => _index--),
                                            style: OutlinedButton.styleFrom(
                                              padding:
                                                  const EdgeInsets.symmetric(
                                                horizontal: 12,
                                                vertical: 8,
                                              ),
                                              minimumSize: Size.zero,
                                              shape: RoundedRectangleBorder(
                                                borderRadius:
                                                    BorderRadius.circular(10),
                                              ),
                                            ),
                                            child: Text(
                                              isAm ? 'ተመለስ' : 'Back',
                                              style: const TextStyle(
                                                fontSize: 12.5,
                                              ),
                                            ),
                                          ),
                                          const SizedBox(width: 8),
                                        ],
                                        ElevatedButton(
                                          onPressed: () {
                                            if (isLast) {
                                              widget.onDismiss();
                                            } else {
                                              setState(() => _index++);
                                            }
                                          },
                                          style: ElevatedButton.styleFrom(
                                            backgroundColor:
                                                const Color(0xFF2563EB),
                                            foregroundColor: Colors.white,
                                            padding: const EdgeInsets.symmetric(
                                              horizontal: 16,
                                              vertical: 8,
                                            ),
                                            minimumSize: Size.zero,
                                            shape: RoundedRectangleBorder(
                                              borderRadius:
                                                  BorderRadius.circular(10),
                                            ),
                                          ),
                                          child: Text(
                                            isLast
                                                ? (isAm ? 'ጨርስ' : 'Done')
                                                : (isAm ? 'ቀጣይ' : 'Next'),
                                            style: const TextStyle(
                                              fontSize: 12.5,
                                              fontWeight: FontWeight.w700,
                                            ),
                                          ),
                                        ),
                                      ],
                                    ),
                                  ],
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                    if (!isTopBeak)
                      _buildBeak(step.pointerEdge, cardBg, borderColor),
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

class _BeakPainter extends CustomPainter {
  final Color fillColor;
  final Color borderColor;
  final bool pointUp;

  const _BeakPainter({
    required this.fillColor,
    required this.borderColor,
    required this.pointUp,
  });

  @override
  void paint(Canvas canvas, Size size) {
    final path = Path();
    if (pointUp) {
      path.moveTo(0, size.height);
      path.lineTo(size.width / 2, 0);
      path.lineTo(size.width, size.height);
    } else {
      path.moveTo(0, 0);
      path.lineTo(size.width / 2, size.height);
      path.lineTo(size.width, 0);
    }
    path.close();

    canvas.drawPath(
      path,
      Paint()
        ..color = fillColor
        ..style = PaintingStyle.fill,
    );

    final strokePath = Path();
    if (pointUp) {
      strokePath.moveTo(0, size.height);
      strokePath.lineTo(size.width / 2, 0);
      strokePath.lineTo(size.width, size.height);
    } else {
      strokePath.moveTo(0, 0);
      strokePath.lineTo(size.width / 2, size.height);
      strokePath.lineTo(size.width, 0);
    }
    canvas.drawPath(
      strokePath,
      Paint()
        ..color = borderColor
        ..strokeWidth = 1.2
        ..style = PaintingStyle.stroke,
    );
  }

  @override
  bool shouldRepaint(covariant _BeakPainter oldDelegate) =>
      oldDelegate.fillColor != fillColor ||
      oldDelegate.borderColor != borderColor ||
      oldDelegate.pointUp != pointUp;
}
