import 'package:flutter/material.dart';

import '../l10n/app_strings.dart';
import '../theme/guzopin_theme.dart';

class _TourStep {
  final String titleEn;
  final String titleAm;
  final String bodyEn;
  final String bodyAm;
  final IconData icon;
  final Alignment alignment;

  const _TourStep({
    required this.titleEn,
    required this.titleAm,
    required this.bodyEn,
    required this.bodyAm,
    required this.icon,
    required this.alignment,
  });
}

const List<_TourStep> _kTourSteps = [
  _TourStep(
    titleEn: 'Search Routes & Switch Cities',
    titleAm: 'መንገድ ይፈልጉ እና ከተማ ይቀይሩ',
    bodyEn:
        'Pick any of 21 Ethiopian cities, search corridors like Bole → Piassa, or tap GPS to center on your location.',
    bodyAm:
        'ከ21 የኢትዮጵያ ከተሞች ይምረጡ፣ መስመሮችን ይፈልጉ ወይም ወደ አካባቢዎ ለመዝለል GPS ይንኩ።',
    icon: Icons.search_rounded,
    alignment: Alignment(0, -0.58),
  ),
  _TourStep(
    titleEn: 'Filter by Transport Mode',
    titleAm: 'በትራንስፖርት አይነት ያጣሩ',
    bodyEn:
        'Swipe the mode cards to filter Minibus, Anbessa, Sheger, Bajaj, Lada, Light Rail, RIDE, Feres, Yango, or Live Alerts.',
    bodyAm:
        'ሚኒባስ፣ አንበሳ፣ ሸገር፣ ባጃጅ፣ ላዳ፣ ቀላል ባቡር፣ ራይድ ወይም የቀጥታ ማንቂያዎችን ለማጣራት ይንኩ።',
    icon: Icons.layers_outlined,
    alignment: Alignment(0, -0.30),
  ),
  _TourStep(
    titleEn: 'Nearby Boarding Spots',
    titleAm: 'በአቅራቢያ ያሉ መሳፈሪያዎች',
    bodyEn:
        'Drag the bottom sheet up to browse verified stops, ETB fares, and queue status. Tap any spot to confirm or follow.',
    bodyAm:
        'የታችኛውን ፓነል ወደ ላይ በመሳብ የተረጋገጡ መሳፈሪያዎችን፣ ታሪፎችን እና የሰልፍ ሁኔታን ይመልከቱ።',
    icon: Icons.explore_outlined,
    alignment: Alignment(0, 0.52),
  ),
  _TourStep(
    titleEn: 'Pin a Spot or Live Alert',
    titleAm: 'ቦታ ወይም የቀጥታ ማንቂያ ያስቀምጡ',
    bodyEn:
        'Tap anywhere on the map or use + Pin Spot to report a boarding stop or a 90-minute live alert.',
    bodyAm:
        'ቦታ ለማስቀመጥ ካርታው ላይ ይንኩ ወይም + Pin Spot ን ይጫኑ።',
    icon: Icons.add_location_alt_outlined,
    alignment: Alignment(0, 0.32),
  ),
  _TourStep(
    titleEn: 'City Chat',
    titleAm: 'የከተማ ውይይት',
    bodyEn:
        'Open Chat to message commuters in your city, reply to updates, @mention followed users, or share pins.',
    bodyAm:
        'በከተማዎ ውስጥ ካሉ ተጓዦች ጋር ለመወያየት፣ መልስ ለመስጠት እና ቦታ ለማጋራት Chat ይክፈቱ።',
    icon: Icons.forum_outlined,
    alignment: Alignment(0, -0.62),
  ),
  _TourStep(
    titleEn: 'Profile, Theme & 1-Year Pro',
    titleAm: 'መገለጫ፣ ገጽታ እና 1-ዓመት ፕሮ',
    bodyEn:
        'View your Trust Score, switch Light/Dark theme or Amharic/English, and manage your 14-day trial or 1-Year Pro.',
    bodyAm:
        'የታማኝነት ነጥብዎን፣ የጨለማ/ብርሃን ገጽታን እና የ14-ቀን ነጻ ሙከራ ወይም ፕሮ ሁኔታን ይመልከቱ።',
    icon: Icons.person_outline_rounded,
    alignment: Alignment(0, -0.62),
  ),
];

/// Lightweight coachmark modal with Skip / Back / Next buttons explaining
/// each main feature on first visit or when opened from the Help icon.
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

  @override
  Widget build(BuildContext context) {
    final isAm = widget.lang == AppLang.am;
    final step = _kTourSteps[_index];
    final isFirst = _index == 0;
    final isLast = _index == _kTourSteps.length - 1;
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final cardBg = isDark ? const Color(0xFF121820) : Colors.white;
    final textColor = isDark ? const Color(0xFFF1F5F9) : const Color(0xFF14191F);
    final mutedColor = isDark ? const Color(0xFF94A3B8) : const Color(0xFF64748B);

    return Positioned.fill(
      child: Material(
        color: Colors.black.withOpacity(0.32),
        child: SafeArea(
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
            child: Align(
              alignment: step.alignment,
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 360),
                child: Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: cardBg,
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(
                      color: GuzoPinColors.minibusCobalt.withOpacity(0.4),
                    ),
                    boxShadow: [
                      BoxShadow(
                        color: Colors.black.withOpacity(0.24),
                        blurRadius: 20,
                        offset: const Offset(0, 8),
                      ),
                    ],
                  ),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Container(
                            width: 34,
                            height: 34,
                            decoration: BoxDecoration(
                              color: GuzoPinColors.minibusCobalt.withOpacity(0.14),
                              borderRadius: BorderRadius.circular(10),
                            ),
                            child: Icon(
                              step.icon,
                              size: 18,
                              color: GuzoPinColors.minibusCobalt,
                            ),
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  '${isAm ? 'መመሪያ' : 'QUICK GUIDE'} • ${_index + 1}/${_kTourSteps.length}',
                                  style: const TextStyle(
                                    fontSize: 10.5,
                                    fontWeight: FontWeight.w800,
                                    color: GuzoPinColors.minibusCobalt,
                                    letterSpacing: 0.6,
                                  ),
                                ),
                                Text(
                                  isAm ? step.titleAm : step.titleEn,
                                  style: TextStyle(
                                    fontSize: 14.5,
                                    fontWeight: FontWeight.w800,
                                    color: textColor,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          IconButton(
                            onPressed: widget.onDismiss,
                            icon: Icon(Icons.close, size: 18, color: mutedColor),
                            padding: EdgeInsets.zero,
                            constraints: const BoxConstraints(
                              minWidth: 28,
                              minHeight: 28,
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 10),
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
                        children: List.generate(_kTourSteps.length, (i) {
                          final active = i == _index;
                          return AnimatedContainer(
                            duration: const Duration(milliseconds: 180),
                            margin: const EdgeInsets.only(right: 5),
                            height: 6,
                            width: active ? 20 : 6,
                            decoration: BoxDecoration(
                              color: active
                                  ? GuzoPinColors.minibusCobalt
                                  : mutedColor.withOpacity(0.3),
                              borderRadius: BorderRadius.circular(99),
                            ),
                          );
                        }),
                      ),
                      const SizedBox(height: 12),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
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
                                  onPressed: () => setState(() => _index--),
                                  style: OutlinedButton.styleFrom(
                                    padding: const EdgeInsets.symmetric(
                                      horizontal: 12,
                                      vertical: 8,
                                    ),
                                    minimumSize: Size.zero,
                                  ),
                                  child: Text(
                                    isAm ? 'ተመለስ' : 'Back',
                                    style: const TextStyle(fontSize: 12.5),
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
                                  backgroundColor: const Color(0xFF2563EB),
                                  foregroundColor: Colors.white,
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 14,
                                    vertical: 8,
                                  ),
                                  minimumSize: Size.zero,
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
              ),
            ),
          ),
        ),
      ),
    );
  }
}
