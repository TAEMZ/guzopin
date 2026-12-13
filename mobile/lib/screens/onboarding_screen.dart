import 'package:flutter/material.dart';

import '../l10n/app_strings.dart';
import '../storage/local_cache.dart';
import '../theme/guzopin_theme.dart';

/// 3-page onboarding flow shown once after [SplashScreen] when
/// [LocalCache.isOnboardingSeen] is false.
class OnboardingScreen extends StatefulWidget {
  final LocalCache cache;
  final WidgetBuilder nextScreenBuilder;
  final AppLang lang;

  const OnboardingScreen({
    super.key,
    required this.cache,
    required this.nextScreenBuilder,
    this.lang = AppLang.en,
  });

  @override
  State<OnboardingScreen> createState() => _OnboardingScreenState();
}

class _OnboardingScreenState extends State<OnboardingScreen> {
  static const Color _skyBlue = Color(0xFF60A5FA);
  static const Color _brightBlue = Color(0xFF3B82F6);
  static const Color _deepBlue = Color(0xFF2563EB);

  final PageController _pageController = PageController();
  int _currentPage = 0;
  bool _navigating = false;

  @override
  void dispose() {
    _pageController.dispose();
    super.dispose();
  }

  Future<void> _completeOnboarding() async {
    if (_navigating) return;
    _navigating = true;
    await widget.cache.setOnboardingSeen(true);
    if (!mounted) return;
    Navigator.of(context).pushReplacement(
      PageRouteBuilder<void>(
        transitionDuration: const Duration(milliseconds: 320),
        pageBuilder: (ctx, _, __) => widget.nextScreenBuilder(ctx),
        transitionsBuilder: (_, animation, __, child) {
          return FadeTransition(opacity: animation, child: child);
        },
      ),
    );
  }

  void _nextPage() {
    if (_currentPage < 2) {
      _pageController.nextPage(
        duration: const Duration(milliseconds: 280),
        curve: Curves.easeOutCubic,
      );
    } else {
      _completeOnboarding();
    }
  }

  @override
  Widget build(BuildContext context) {
    final strings = AppStrings.of(widget.lang);
    final isAm = widget.lang == AppLang.am;
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final bgColor = isDark ? GuzoPinColors.nightAsphalt : GuzoPinColors.sunlitChalk;
    final cardColor = isDark ? GuzoPinColors.nightSurface : GuzoPinColors.pureWhite;
    final borderColor = isDark ? GuzoPinColors.nightBorder : GuzoPinColors.borderSlate;
    final textColor = isDark ? GuzoPinColors.nightText : GuzoPinColors.asphaltInk;
    final mutedColor = isDark ? GuzoPinColors.nightMuted : GuzoPinColors.mutedInk;

    return Scaffold(
      backgroundColor: bgColor,
      body: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 12, 16, 4),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Row(
                    children: [
                      Container(
                        width: 32,
                        height: 32,
                        decoration: BoxDecoration(
                          color: _brightBlue.withOpacity(0.12),
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(color: _skyBlue.withOpacity(0.5)),
                        ),
                        child: const Icon(
                          Icons.directions_bus_filled_rounded,
                          size: 18,
                          color: _deepBlue,
                        ),
                      ),
                      const SizedBox(width: 8),
                      Text(
                        'GuzoPin',
                        style: TextStyle(
                          fontSize: 17,
                          fontWeight: FontWeight.w800,
                          color: textColor,
                        ),
                      ),
                    ],
                  ),
                  TextButton(
                    onPressed: _completeOnboarding,
                    child: Text(
                      strings.onboardingSkip,
                      style: TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w600,
                        color: mutedColor,
                      ),
                    ),
                  ),
                ],
              ),
            ),
            Expanded(
              child: PageView(
                controller: _pageController,
                onPageChanged: (idx) => setState(() => _currentPage = idx),
                children: [
                  _OnboardingSlide(
                    icon: Icons.location_on_rounded,
                    accentColor: _brightBlue,
                    title: isAm
                        ? 'ቀጥታ የታክሲ ቦታዎች እና የሰልፍ ሁኔታ'
                        : 'Live Taxi Pins & Queue Meter',
                    subtitle: isAm
                        ? 'በአቅራቢያዎ የሚገኙ ቋሚ የመጠበቂያ ቦታዎችን፣ የ90 ደቂቃ የቀጥታ ማንቂያዎችን እና የሰልፍ ሁኔታን በቅጽበት ይመልከቱ።'
                        : 'Spot verified minibus, Anbessa, and Sheger pickup points, 90-minute live alerts, and real-time queue status.',
                    cardColor: cardColor,
                    borderColor: borderColor,
                    textColor: textColor,
                    mutedColor: mutedColor,
                    highlights: [
                      _HighlightRow(
                        icon: Icons.people_outline_rounded,
                        color: _deepBlue,
                        title: isAm ? 'የሰልፍ መለኪያ' : 'Live Queue Meter',
                        description: isAm
                            ? 'ሰልፍ የለም • እየተንቀሳቀሰ • ረጅም ሰልፍ • ታክሲ የለም'
                            : 'No Line, Moving, Long Queue, or No Taxis updates from commuters.',
                        textColor: textColor,
                        mutedColor: mutedColor,
                      ),
                      _HighlightRow(
                        icon: Icons.offline_pin_outlined,
                        color: GuzoPinColors.confirmPine,
                        title: isAm ? 'ከመስመር ውጭ መሸጎጫ' : 'Offline City Packs',
                        description: isAm
                            ? 'ኢንተርኔት ሲጠፋም የተቀመጡ መንገዶችን እና ታሪፎችን ይጠቀሙ።'
                            : 'Save city corridors locally and auto-sync when back online.',
                        textColor: textColor,
                        mutedColor: mutedColor,
                      ),
                    ],
                  ),
                  _OnboardingSlide(
                    icon: Icons.alt_route_rounded,
                    accentColor: _deepBlue,
                    title: isAm
                        ? 'ባለ 2-ደረጃ መንገዶች እና የእምነት ነጥብ'
                        : '2-Leg Routes & Trust Score',
                    subtitle: isAm
                        ? 'ቀጥታ ታክሲ ከሌለ በአቅራቢያ ባሉ መገናኛዎች የሚያገናኙ ባለ 2-ደረጃ መንገዶችን እና ትክክለኛ ታሪፍ ያግኙ።'
                        : 'Find smart 2-leg transfer hubs when no direct taxi exists, check community median fares, and earn trust points.',
                    cardColor: cardColor,
                    borderColor: borderColor,
                    textColor: textColor,
                    mutedColor: mutedColor,
                    highlights: [
                      _HighlightRow(
                        icon: Icons.swap_calls_rounded,
                        color: _brightBlue,
                        title: isAm ? 'የመገናኛ መንገዶች' : 'Smart Transfer Hubs',
                        description: isAm
                            ? 'መነሻ እና መድረሻን ያስገቡ፣ በአቅራቢያ ያሉ መገናኛዎችን እና ጠቅላላ ታሪፍ ይመልከቱ።'
                            : 'Combined Leg 1 + Leg 2 ETB fare ranges across major hubs.',
                        textColor: textColor,
                        mutedColor: mutedColor,
                      ),
                      _HighlightRow(
                        icon: Icons.verified_user_outlined,
                        color: GuzoPinColors.anbessaAmber,
                        title: isAm ? 'የማህበረሰብ እምነት ነጥብ' : 'Community Trust Score',
                        description: isAm
                            ? 'ትክክለኛ ቦታዎችን በማጋራት እና በማረጋገጥ ደረጃዎን ያሳድጉ።'
                            : 'Pin spots and confirm queues to level up from New Commuter to City Navigator.',
                        textColor: textColor,
                        mutedColor: mutedColor,
                      ),
                    ],
                  ),
                  _PlansSlide(
                    accentColor: _deepBlue,
                    skyBlue: _skyBlue,
                    brightBlue: _brightBlue,
                    cardColor: cardColor,
                    borderColor: borderColor,
                    textColor: textColor,
                    mutedColor: mutedColor,
                    isAm: isAm,
                  ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 10, 20, 20),
              child: Row(
                children: [
                  Row(
                    children: List.generate(3, (index) {
                      final active = index == _currentPage;
                      return AnimatedContainer(
                        duration: const Duration(milliseconds: 220),
                        margin: const EdgeInsets.only(right: 6),
                        width: active ? 24 : 8,
                        height: 8,
                        decoration: BoxDecoration(
                          color: active ? _deepBlue : _skyBlue.withOpacity(0.4),
                          borderRadius: BorderRadius.circular(999),
                        ),
                      );
                    }),
                  ),
                  const Spacer(),
                  ElevatedButton(
                    onPressed: _nextPage,
                    style: ElevatedButton.styleFrom(
                      backgroundColor: _deepBlue,
                      foregroundColor: Colors.white,
                      elevation: 0,
                      padding: const EdgeInsets.symmetric(
                        horizontal: 24,
                        vertical: 13,
                      ),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                    ),
                    child: Text(
                      _currentPage == 2
                          ? strings.onboardingGetStarted
                          : strings.onboardingNext,
                      style: const TextStyle(
                        fontSize: 14.5,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _OnboardingSlide extends StatelessWidget {
  final IconData icon;
  final Color accentColor;
  final String title;
  final String subtitle;
  final Color cardColor;
  final Color borderColor;
  final Color textColor;
  final Color mutedColor;
  final List<_HighlightRow> highlights;

  const _OnboardingSlide({
    required this.icon,
    required this.accentColor,
    required this.title,
    required this.subtitle,
    required this.cardColor,
    required this.borderColor,
    required this.textColor,
    required this.mutedColor,
    required this.highlights,
  });

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(20, 14, 20, 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 60,
            height: 60,
            decoration: BoxDecoration(
              color: accentColor.withOpacity(0.12),
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: accentColor.withOpacity(0.35)),
            ),
            child: Icon(icon, size: 30, color: accentColor),
          ),
          const SizedBox(height: 18),
          Text(
            title,
            style: TextStyle(
              fontSize: 24,
              fontWeight: FontWeight.w800,
              letterSpacing: -0.4,
              color: textColor,
              height: 1.2,
            ),
          ),
          const SizedBox(height: 10),
          Text(
            subtitle,
            style: TextStyle(
              fontSize: 14.5,
              color: mutedColor,
              height: 1.45,
            ),
          ),
          const SizedBox(height: 20),
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: cardColor,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: borderColor),
            ),
            child: Column(
              children: [
                for (int i = 0; i < highlights.length; i++) ...[
                  highlights[i],
                  if (i < highlights.length - 1) ...[
                    const SizedBox(height: 14),
                    Divider(height: 1, color: borderColor),
                    const SizedBox(height: 14),
                  ],
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _HighlightRow extends StatelessWidget {
  final IconData icon;
  final Color color;
  final String title;
  final String description;
  final Color textColor;
  final Color mutedColor;

  const _HighlightRow({
    required this.icon,
    required this.color,
    required this.title,
    required this.description,
    required this.textColor,
    required this.mutedColor,
  });

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Container(
          width: 36,
          height: 36,
          decoration: BoxDecoration(
            color: color.withOpacity(0.12),
            borderRadius: BorderRadius.circular(10),
            border: Border.all(color: color.withOpacity(0.28)),
          ),
          child: Icon(icon, size: 19, color: color),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                title,
                style: TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w700,
                  color: textColor,
                ),
              ),
              const SizedBox(height: 3),
              Text(
                description,
                style: TextStyle(
                  fontSize: 12.5,
                  color: mutedColor,
                  height: 1.35,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _PlansSlide extends StatelessWidget {
  final Color accentColor;
  final Color skyBlue;
  final Color brightBlue;
  final Color cardColor;
  final Color borderColor;
  final Color textColor;
  final Color mutedColor;
  final bool isAm;

  const _PlansSlide({
    required this.accentColor,
    required this.skyBlue,
    required this.brightBlue,
    required this.cardColor,
    required this.borderColor,
    required this.textColor,
    required this.mutedColor,
    required this.isAm,
  });

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(20, 14, 20, 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 60,
            height: 60,
            decoration: BoxDecoration(
              color: brightBlue.withOpacity(0.12),
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: skyBlue.withOpacity(0.5)),
            ),
            child: Icon(Icons.forum_rounded, size: 30, color: accentColor),
          ),
          const SizedBox(height: 18),
          Text(
            isAm ? 'የGuzoPin የደንበኝነት ዕቅዶች' : 'Choose Your Commuter Plan',
            style: TextStyle(
              fontSize: 24,
              fontWeight: FontWeight.w800,
              letterSpacing: -0.4,
              color: textColor,
              height: 1.2,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            isAm
                ? 'ካርታው ሁልጊዜ ነጻ ነው። የከተማ ውይይት በ14 ቀን ነጻ ሙከራ ይጀምራል።'
                : 'Map, pins, and fare checks are always free. City Chat starts with a 14-day free trial.',
            style: TextStyle(
              fontSize: 14,
              color: mutedColor,
              height: 1.4,
            ),
          ),
          const SizedBox(height: 16),
          // Free Plan Card
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(15),
            decoration: BoxDecoration(
              color: cardColor,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: borderColor),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      isAm ? 'ነጻ (14-ቀን ውይይት ሙከራ)' : 'Free (14-Day Chat Trial)',
                      style: TextStyle(
                        fontSize: 15.5,
                        fontWeight: FontWeight.w800,
                        color: textColor,
                      ),
                    ),
                    Text(
                      '0 ETB',
                      style: TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w700,
                        color: mutedColor,
                        fontFeatures: GuzoPinTheme.tabularNums,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                Text(
                  isAm
                      ? '• ያልተገደበ የታክሲ ቦታዎች እና ባለ 2-ደረጃ መንገዶች\n• የ14 ቀን የከተማ ውይይት ሙከራ'
                      : '• Unlimited taxi pins, queue meter & 2-leg routes\n• 14-day full access to City Chat',
                  style: TextStyle(
                    fontSize: 12.5,
                    color: mutedColor,
                    height: 1.45,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          // 1-Year Pro Card
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(15),
            decoration: BoxDecoration(
              color: brightBlue.withOpacity(0.08),
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: brightBlue, width: 1.5),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      isAm ? '1-ዓመት Pro' : '1-Year Pro',
                      style: TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.w800,
                        color: accentColor,
                      ),
                    ),
                    Text(
                      '199 ETB / yr',
                      style: TextStyle(
                        fontSize: 14.5,
                        fontWeight: FontWeight.w800,
                        color: accentColor,
                        fontFeatures: GuzoPinTheme.tabularNums,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                Text(
                  isAm
                      ? '• በChapa Testnet ክፍያ የከተማ ውይይትን ለ1 ዓመት ይከፍታል\n• +25 የእምነት ነጥብ (Trust Boost) ወዲያውኑ ያገኛሉ'
                      : '• Unlocks City Chat for 1 full year via Chapa Testnet\n• Instant +25 Trust Boost & Pro commuter status',
                  style: TextStyle(
                    fontSize: 12.5,
                    color: textColor,
                    height: 1.45,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
