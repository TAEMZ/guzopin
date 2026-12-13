import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';

import '../l10n/app_strings.dart';
import '../models/ethiopian_cities.dart';
import '../models/guzopin_models.dart';
import '../services/api_client.dart';
import '../storage/local_cache.dart';
import '../theme/guzopin_theme.dart';
import '../widgets/pro_benefits_sheet.dart';

/// Airy 4-page onboarding flow shown once after [SplashScreen] when
/// [LocalCache.isOnboardingSeen] is false.
class OnboardingScreen extends StatefulWidget {
  final LocalCache cache;
  final GuzoPinApiClient? apiClient;
  final WidgetBuilder nextScreenBuilder;
  final AppLang lang;

  const OnboardingScreen({
    super.key,
    required this.cache,
    this.apiClient,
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
  static final RegExp _ethPhoneRe = RegExp(r'^0[79]\d{8}$');

  late final GuzoPinApiClient _apiClient;
  final PageController _pageController = PageController();
  final TextEditingController _usernameCtrl = TextEditingController();
  final TextEditingController _passphraseCtrl = TextEditingController();
  final TextEditingController _phoneCtrl =
      TextEditingController(text: '0900123456');

  int _currentPage = 0;
  UserPlan _selectedPlan = UserPlan.free;
  String _selectedCity = 'Addis Ababa';
  bool _obscurePassphrase = true;
  bool _submitting = false;
  bool _navigating = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _apiClient = widget.apiClient ?? GuzoPinApiClient(cache: widget.cache);
    final creds = widget.cache.getAuthCredentials();
    if (creds.username != null && creds.username!.isNotEmpty) {
      _usernameCtrl.text = creds.username!;
    }
    if (creds.city.isNotEmpty) {
      _selectedCity = creds.city;
    }
  }

  @override
  void dispose() {
    _pageController.dispose();
    _usernameCtrl.dispose();
    _passphraseCtrl.dispose();
    _phoneCtrl.dispose();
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

  void _goToPage(int page) {
    _pageController.animateToPage(
      page,
      duration: const Duration(milliseconds: 280),
      curve: Curves.easeOutCubic,
    );
  }

  void _nextPage() {
    if (_currentPage < 3) {
      _goToPage(_currentPage + 1);
    } else {
      _completeOnboarding();
    }
  }

  Future<void> _onSelectProCard() async {
    setState(() => _selectedPlan = UserPlan.pro);
    final result = await showProBenefitsSheet(
      context: context,
      isAm: widget.lang == AppLang.am,
      showPhoneInput: false,
    );
    if (result != null && mounted) {
      _goToPage(3);
    }
  }

  Future<void> _submitAccountSetup() async {
    if (_submitting) return;
    final strings = AppStrings.of(widget.lang);
    final isAm = widget.lang == AppLang.am;
    final username = _usernameCtrl.text.trim().replaceFirst('@', '');
    final passphrase = _passphraseCtrl.text.trim();
    final phone = _phoneCtrl.text.trim();

    if (username.length < 3) {
      setState(() {
        _error = isAm
            ? 'ቢያንስ 3 ፊደላት ያለው @username ይምረጡ።'
            : 'Pick a @username with at least 3 characters.';
      });
      return;
    }
    if (passphrase.isNotEmpty && passphrase.length < 4) {
      setState(() => _error = strings.passphraseTooShort);
      return;
    }
    if (_selectedPlan == UserPlan.pro &&
        phone.isNotEmpty &&
        !_ethPhoneRe.hasMatch(phone)) {
      setState(() {
        _error = isAm
            ? 'ባለ 10 አሃዝ የኢትዮጵያ ስልክ ቁጥር ያስገቡ (09xxxxxxxx)'
            : 'Enter a valid 10-digit Ethiopian number (09xxxxxxxx or 07xxxxxxxx).';
      });
      return;
    }

    setState(() {
      _submitting = true;
      _error = null;
    });

    try {
      final existingToken = widget.cache.getAuthCredentials().deviceToken;
      await _apiClient.quickAuth(
        username: username,
        city: _selectedCity,
        deviceToken: existingToken,
        passphrase: passphrase.isEmpty ? null : passphrase,
      );

      if (_selectedPlan == UserPlan.free) {
        await _completeOnboarding();
        return;
      }

      // 1-Year Pro Chapa Testnet checkout + verify
      final checkout = await _apiClient.startProCheckout(
        phoneNumber: phone.isEmpty ? null : phone,
      );
      if (!mounted) return;

      String? txRefToVerify;
      if (checkout.mode == 'sandbox_sim') {
        final confirmed = await showDialog<bool>(
          context: context,
          builder: (ctx) => AlertDialog(
            title: const Text('Chapa Testnet Sandbox'),
            content: Text(
              'Confirm 1-Year Pro upgrade (${checkout.amountEtb} ETB/yr)?\n\nRef: ${checkout.txRef}\n\nUnlocks City Chat for 1 year + +25 Trust Boost.',
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.of(ctx).pop(false),
                child: const Text('Cancel'),
              ),
              ElevatedButton(
                onPressed: () => Navigator.of(ctx).pop(true),
                style: ElevatedButton.styleFrom(
                  backgroundColor: _deepBlue,
                  foregroundColor: Colors.white,
                ),
                child: const Text('Confirm Testnet Payment'),
              ),
            ],
          ),
        );
        if (confirmed == true) txRefToVerify = checkout.txRef;
      } else {
        final uri = Uri.tryParse(checkout.checkoutUrl);
        if (uri != null) {
          final launched = await launchUrl(
            uri,
            mode: LaunchMode.externalApplication,
          );
          if (!launched) {
            await Clipboard.setData(ClipboardData(text: checkout.checkoutUrl));
          }
        }
        if (!mounted) return;
        final verifiedPrompt = await showDialog<bool>(
          context: context,
          builder: (ctx) => AlertDialog(
            title: const Text('Complete Chapa Testnet Payment'),
            content: Text(
              'Complete the ${checkout.amountEtb} ETB payment in your browser, then tap Verify.\n\nRef: ${checkout.txRef}',
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.of(ctx).pop(false),
                child: const Text('Cancel'),
              ),
              ElevatedButton(
                onPressed: () => Navigator.of(ctx).pop(true),
                style: ElevatedButton.styleFrom(
                  backgroundColor: _deepBlue,
                  foregroundColor: Colors.white,
                ),
                child: const Text("I've Paid — Verify"),
              ),
            ],
          ),
        );
        if (verifiedPrompt == true) txRefToVerify = checkout.txRef;
      }

      if (txRefToVerify != null) {
        final res = await _apiClient.verifyProSubscription(txRefToVerify);
        if (!mounted) return;
        if (res.verified) {
          await _completeOnboarding();
        } else {
          setState(() {
            _error = 'Payment not yet verified. Please try again.';
          });
        }
      }
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } catch (e) {
      if (mounted) setState(() => _error = 'Network error: $e');
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final strings = AppStrings.of(widget.lang);
    final isAm = widget.lang == AppLang.am;
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final bgColor =
        isDark ? GuzoPinColors.nightAsphalt : GuzoPinColors.pureWhite;
    final cardColor =
        isDark ? GuzoPinColors.nightSurface : GuzoPinColors.pureWhite;
    final borderColor =
        isDark ? GuzoPinColors.nightBorder : const Color(0xFFDCE7F5);
    final textColor =
        isDark ? GuzoPinColors.nightText : GuzoPinColors.asphaltInk;
    final mutedColor =
        isDark ? GuzoPinColors.nightMuted : GuzoPinColors.mutedInk;

    return Scaffold(
      backgroundColor: bgColor,
      body: Column(
        children: [
          Expanded(
            child: PageView(
              controller: _pageController,
              onPageChanged: (idx) => setState(() => _currentPage = idx),
              children: [
                _HeroPhotoSlide(
                  imageAsset: 'assets/onboarding/page1.jpg',
                  bgColor: bgColor,
                  textColor: textColor,
                  mutedColor: mutedColor,
                  skipLabel: strings.onboardingSkip,
                  onSkip: _completeOnboarding,
                  titleWidget: Wrap(
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      Text(
                        isAm ? 'በቀላሉ ' : 'Get Around with ',
                        style: TextStyle(
                          fontSize: 28,
                          fontWeight: FontWeight.w800,
                          letterSpacing: -0.6,
                          color: textColor,
                          height: 1.18,
                        ),
                      ),
                      CustomPaint(
                        painter: _CurvedUnderlinePainter(color: _brightBlue),
                        child: Padding(
                          padding: const EdgeInsets.only(bottom: 5),
                          child: Text(
                            isAm ? 'ይጓዙ' : 'Ease',
                            style: const TextStyle(
                              fontSize: 28,
                              fontWeight: FontWeight.w800,
                              letterSpacing: -0.6,
                              color: _deepBlue,
                              height: 1.18,
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                  subtitle: isAm
                      ? 'በአቅራቢያዎ የሚገኙ ቋሚ የመጠበቂያ ቦታዎችን፣ የሰልፍ ሁኔታን እና ትክክለኛ የታሪፍ መረጃን በቅጽበት ይመልከቱ።'
                      : 'Spot live minibus, Anbessa, and Sheger pickup points, queue meters, and real ETB fares across Ethiopia.',
                ),
                _HeroPhotoSlide(
                  imageAsset: 'assets/onboarding/page2.jpg',
                  bgColor: bgColor,
                  textColor: textColor,
                  mutedColor: mutedColor,
                  skipLabel: strings.onboardingSkip,
                  onSkip: _completeOnboarding,
                  titleWidget: Text(
                    isAm
                        ? 'የቀጥታ መንገዶች እና እምነት'
                        : 'Live Routes & Trust',
                    style: TextStyle(
                      fontSize: 28,
                      fontWeight: FontWeight.w800,
                      letterSpacing: -0.6,
                      color: textColor,
                      height: 1.18,
                    ),
                  ),
                  subtitle: isAm
                      ? 'ቀጥታ ታክሲ ከሌለ ባለ 2-ደረጃ መንገዶችን ያግኙ፣ ቦታዎችን ያረጋግጡ እና የእምነት ነጥብዎን ያሳድጉ።'
                      : 'Find smart 2-leg transfer hubs when no direct taxi exists, verify spots with commuters, and build your Trust Score.',
                ),
                _PlanPickerSlide(
                  bgColor: bgColor,
                  cardColor: cardColor,
                  borderColor: borderColor,
                  textColor: textColor,
                  mutedColor: mutedColor,
                  isDark: isDark,
                  isAm: isAm,
                  skipLabel: strings.onboardingSkip,
                  selectedPlan: _selectedPlan,
                  onSkip: _completeOnboarding,
                  onSelectFree: () =>
                      setState(() => _selectedPlan = UserPlan.free),
                  onSelectPro: _onSelectProCard,
                ),
                _AccountSetupSlide(
                  bgColor: bgColor,
                  cardColor: cardColor,
                  borderColor: borderColor,
                  textColor: textColor,
                  mutedColor: mutedColor,
                  isDark: isDark,
                  isAm: isAm,
                  strings: strings,
                  selectedPlan: _selectedPlan,
                  selectedCity: _selectedCity,
                  usernameCtrl: _usernameCtrl,
                  passphraseCtrl: _passphraseCtrl,
                  phoneCtrl: _phoneCtrl,
                  obscurePassphrase: _obscurePassphrase,
                  submitting: _submitting,
                  error: _error,
                  onBack: () => _goToPage(2),
                  onSkip: _completeOnboarding,
                  onTogglePlan: () => setState(() {
                    _selectedPlan = _selectedPlan == UserPlan.pro
                        ? UserPlan.free
                        : UserPlan.pro;
                    _error = null;
                  }),
                  onCityChanged: (val) {
                    if (val != null) setState(() => _selectedCity = val);
                  },
                  onToggleObscure: () =>
                      setState(() => _obscurePassphrase = !_obscurePassphrase),
                  onSubmit: _submitAccountSetup,
                ),
              ],
            ),
          ),
          if (_currentPage < 3)
            SafeArea(
              top: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(22, 10, 22, 22),
                child: Row(
                  children: [
                    Row(
                      children: List.generate(4, (index) {
                        final active = index == _currentPage;
                        return AnimatedContainer(
                          duration: const Duration(milliseconds: 220),
                          margin: const EdgeInsets.only(right: 6),
                          width: active ? 24 : 8,
                          height: 8,
                          decoration: BoxDecoration(
                            color: active
                                ? _deepBlue
                                : _skyBlue.withOpacity(0.38),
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
                          horizontal: 22,
                          vertical: 13,
                        ),
                        shape: const StadiumBorder(),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(
                            strings.onboardingNext,
                            style: const TextStyle(
                              fontSize: 14.5,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          const SizedBox(width: 4),
                          const Icon(Icons.chevron_right_rounded, size: 19),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _SkipPill extends StatelessWidget {
  final String label;
  final VoidCallback onTap;

  const _SkipPill({
    required this.label,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return Material(
      color: isDark
          ? Colors.black.withOpacity(0.45)
          : Colors.white.withOpacity(0.88),
      borderRadius: BorderRadius.circular(999),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(999),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7),
          child: Text(
            label,
            style: TextStyle(
              fontSize: 13,
              fontWeight: FontWeight.w700,
              color: isDark ? Colors.white : GuzoPinColors.asphaltInk,
            ),
          ),
        ),
      ),
    );
  }
}

class _HeroPhotoSlide extends StatelessWidget {
  final String imageAsset;
  final Color bgColor;
  final Color textColor;
  final Color mutedColor;
  final String skipLabel;
  final VoidCallback onSkip;
  final Widget titleWidget;
  final String subtitle;

  const _HeroPhotoSlide({
    required this.imageAsset,
    required this.bgColor,
    required this.textColor,
    required this.mutedColor,
    required this.skipLabel,
    required this.onSkip,
    required this.titleWidget,
    required this.subtitle,
  });

  @override
  Widget build(BuildContext context) {
    final screenHeight = MediaQuery.of(context).size.height;
    final heroHeight = (screenHeight * 0.50).clamp(240.0, 440.0);

    return SingleChildScrollView(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            height: heroHeight,
            width: double.infinity,
            child: Stack(
              fit: StackFit.expand,
              children: [
                Image.asset(
                  imageAsset,
                  fit: BoxFit.cover,
                  errorBuilder: (_, __, ___) => Container(
                    color: const Color(0xFFEFF6FF),
                    child: const Icon(
                      Icons.directions_bus_rounded,
                      size: 64,
                      color: Color(0xFF3B82F6),
                    ),
                  ),
                ),
                Positioned(
                  left: 0,
                  right: 0,
                  bottom: 0,
                  height: 110,
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        begin: Alignment.topCenter,
                        end: Alignment.bottomCenter,
                        colors: [
                          bgColor.withOpacity(0.0),
                          bgColor,
                        ],
                      ),
                    ),
                  ),
                ),
                Positioned(
                  top: MediaQuery.of(context).padding.top + 12,
                  right: 18,
                  child: _SkipPill(label: skipLabel, onTap: onSkip),
                ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(24, 6, 24, 16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                titleWidget,
                const SizedBox(height: 12),
                Text(
                  subtitle,
                  style: TextStyle(
                    fontSize: 15,
                    color: mutedColor,
                    height: 1.5,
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

class _CurvedUnderlinePainter extends CustomPainter {
  final Color color;

  const _CurvedUnderlinePainter({required this.color});

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = 3.2
      ..strokeCap = StrokeCap.round;

    final path = Path()
      ..moveTo(2, size.height - 2)
      ..quadraticBezierTo(
        size.width * 0.5,
        size.height - 8,
        size.width - 2,
        size.height - 1,
      );
    canvas.drawPath(path, paint);
  }

  @override
  bool shouldRepaint(covariant _CurvedUnderlinePainter oldDelegate) =>
      oldDelegate.color != color;
}

class _PlanPickerSlide extends StatelessWidget {
  static const Color _brightBlue = Color(0xFF3B82F6);
  static const Color _deepBlue = Color(0xFF2563EB);

  final Color bgColor;
  final Color cardColor;
  final Color borderColor;
  final Color textColor;
  final Color mutedColor;
  final bool isDark;
  final bool isAm;
  final String skipLabel;
  final UserPlan selectedPlan;
  final VoidCallback onSkip;
  final VoidCallback onSelectFree;
  final VoidCallback onSelectPro;

  const _PlanPickerSlide({
    required this.bgColor,
    required this.cardColor,
    required this.borderColor,
    required this.textColor,
    required this.mutedColor,
    required this.isDark,
    required this.isAm,
    required this.skipLabel,
    required this.selectedPlan,
    required this.onSkip,
    required this.onSelectFree,
    required this.onSelectPro,
  });

  @override
  Widget build(BuildContext context) {
    final freeSelected = selectedPlan == UserPlan.free;
    final proSelected = selectedPlan == UserPlan.pro;

    return SafeArea(
      bottom: false,
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(22, 12, 22, 16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                  decoration: BoxDecoration(
                    color: _brightBlue.withOpacity(0.1),
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Icon(
                        Icons.directions_bus_filled_rounded,
                        size: 16,
                        color: _deepBlue,
                      ),
                      const SizedBox(width: 6),
                      Text(
                        'GuzoPin',
                        style: TextStyle(
                          fontSize: 13.5,
                          fontWeight: FontWeight.w800,
                          color: textColor,
                        ),
                      ),
                    ],
                  ),
                ),
                _SkipPill(label: skipLabel, onTap: onSkip),
              ],
            ),
            const SizedBox(height: 22),
            Text(
              isAm ? 'የGuzoPin የደንበኝነት ዕቅድ ይምረጡ' : 'Choose Your Commuter Plan',
              style: TextStyle(
                fontSize: 26,
                fontWeight: FontWeight.w800,
                letterSpacing: -0.5,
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
                fontSize: 14.5,
                color: mutedColor,
                height: 1.45,
              ),
            ),
            const SizedBox(height: 20),
            // Free Plan Card (fully clickable)
            Material(
              color: freeSelected
                  ? (isDark
                      ? _brightBlue.withOpacity(0.14)
                      : const Color(0xFFEFF6FF))
                  : cardColor,
              borderRadius: BorderRadius.circular(18),
              child: InkWell(
                key: const Key('onboarding_plan_free'),
                onTap: onSelectFree,
                borderRadius: BorderRadius.circular(18),
                child: Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(
                      color: freeSelected ? _deepBlue : borderColor,
                      width: freeSelected ? 2 : 1,
                    ),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Icon(
                            freeSelected
                                ? Icons.check_circle_rounded
                                : Icons.radio_button_unchecked_rounded,
                            color: freeSelected ? _deepBlue : mutedColor,
                            size: 20,
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              isAm
                                  ? 'ነጻ (14-ቀን ውይይት ሙከራ)'
                                  : 'Free (14-Day Chat Trial)',
                              style: TextStyle(
                                fontSize: 16,
                                fontWeight: FontWeight.w800,
                                color: textColor,
                              ),
                            ),
                          ),
                          Text(
                            '0 ETB',
                            style: TextStyle(
                              fontSize: 14,
                              fontWeight: FontWeight.w700,
                              color: freeSelected ? _deepBlue : mutedColor,
                              fontFeatures: GuzoPinTheme.tabularNums,
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 8),
                      Text(
                        isAm
                            ? '• ያልተገደበ የታክሲ ቦታዎች እና ባለ 2-ደረጃ መንገዶች\n• የ14 ቀን የከተማ ውይይት ሙከራ'
                            : '• Unlimited taxi pins, queue meter & 2-leg routes\n• 14-day full access to City Chat',
                        style: TextStyle(
                          fontSize: 13,
                          color: mutedColor,
                          height: 1.45,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
            const SizedBox(height: 14),
            // 1-Year Pro Card (fully clickable -> opens Pro Benefits modal)
            Material(
              color: proSelected
                  ? (isDark
                      ? _brightBlue.withOpacity(0.18)
                      : const Color(0xFFE0EDFF))
                  : (isDark
                      ? _brightBlue.withOpacity(0.08)
                      : const Color(0xFFF5F9FF)),
              borderRadius: BorderRadius.circular(18),
              child: InkWell(
                key: const Key('onboarding_plan_pro'),
                onTap: onSelectPro,
                borderRadius: BorderRadius.circular(18),
                child: Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(
                      color: proSelected ? _deepBlue : _brightBlue,
                      width: proSelected ? 2 : 1.4,
                    ),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Icon(
                            proSelected
                                ? Icons.check_circle_rounded
                                : Icons.workspace_premium_rounded,
                            color: _deepBlue,
                            size: 20,
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              isAm ? '1-ዓመት Pro' : '1-Year Pro',
                              style: const TextStyle(
                                fontSize: 16.5,
                                fontWeight: FontWeight.w800,
                                color: _deepBlue,
                              ),
                            ),
                          ),
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 9,
                              vertical: 4,
                            ),
                            decoration: BoxDecoration(
                              color: _deepBlue,
                              borderRadius: BorderRadius.circular(999),
                            ),
                            child: Text(
                              '199 ETB/yr',
                              style: TextStyle(
                                fontSize: 12.5,
                                fontWeight: FontWeight.w800,
                                color: Colors.white,
                                fontFeatures: GuzoPinTheme.tabularNums,
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 8),
                      Text(
                        isAm
                            ? '• በChapa Testnet ክፍያ የከተማ ውይይትን ለ1 ዓመት ይከፍታል\n• +25 የእምነት ነጥብ (Trust Boost) እና Premium ደረጃ'
                            : '• 1-Year Slack/Telegram City Chat with images & @mentions\n• Instant +25 Trust Boost & Premium commuter status',
                        style: TextStyle(
                          fontSize: 13,
                          color: textColor,
                          height: 1.45,
                        ),
                      ),
                      const SizedBox(height: 8),
                      Row(
                        children: [
                          Text(
                            isAm ? 'ጥቅሞችን ለማየት ይንኩ' : 'Tap to view Pro benefits',
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                              color: _deepBlue,
                            ),
                          ),
                          const SizedBox(width: 4),
                          const Icon(
                            Icons.arrow_forward_rounded,
                            size: 14,
                            color: _deepBlue,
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
    );
  }
}

class _AccountSetupSlide extends StatelessWidget {
  static const Color _deepBlue = Color(0xFF2563EB);
  static const Color _brightBlue = Color(0xFF3B82F6);

  final Color bgColor;
  final Color cardColor;
  final Color borderColor;
  final Color textColor;
  final Color mutedColor;
  final bool isDark;
  final bool isAm;
  final AppStrings strings;
  final UserPlan selectedPlan;
  final String selectedCity;
  final TextEditingController usernameCtrl;
  final TextEditingController passphraseCtrl;
  final TextEditingController phoneCtrl;
  final bool obscurePassphrase;
  final bool submitting;
  final String? error;
  final VoidCallback onBack;
  final VoidCallback onSkip;
  final VoidCallback onTogglePlan;
  final ValueChanged<String?> onCityChanged;
  final VoidCallback onToggleObscure;
  final VoidCallback onSubmit;

  const _AccountSetupSlide({
    required this.bgColor,
    required this.cardColor,
    required this.borderColor,
    required this.textColor,
    required this.mutedColor,
    required this.isDark,
    required this.isAm,
    required this.strings,
    required this.selectedPlan,
    required this.selectedCity,
    required this.usernameCtrl,
    required this.passphraseCtrl,
    required this.phoneCtrl,
    required this.obscurePassphrase,
    required this.submitting,
    required this.error,
    required this.onBack,
    required this.onSkip,
    required this.onTogglePlan,
    required this.onCityChanged,
    required this.onToggleObscure,
    required this.onSubmit,
  });

  @override
  Widget build(BuildContext context) {
    final isPro = selectedPlan == UserPlan.pro;

    return SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(22, 12, 22, 24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                IconButton(
                  onPressed: submitting ? null : onBack,
                  icon: Icon(Icons.arrow_back_rounded, color: textColor),
                  visualDensity: VisualDensity.compact,
                ),
                const SizedBox(width: 4),
                InkWell(
                  onTap: submitting ? null : onTogglePlan,
                  borderRadius: BorderRadius.circular(999),
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 6,
                    ),
                    decoration: BoxDecoration(
                      color: _brightBlue.withOpacity(0.12),
                      borderRadius: BorderRadius.circular(999),
                      border: Border.all(color: _brightBlue.withOpacity(0.4)),
                    ),
                    child: Text(
                      isPro
                          ? '1-Year Pro • 199 ETB/yr'
                          : 'Free • 14-Day Chat Trial',
                      style: const TextStyle(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w800,
                        color: _deepBlue,
                      ),
                    ),
                  ),
                ),
                const Spacer(),
                _SkipPill(
                  label: isAm ? 'ለአሁኑ ዝለል' : 'Skip for now',
                  onTap: onSkip,
                ),
              ],
            ),
            const SizedBox(height: 18),
            Text(
              isPro
                  ? (isAm ? 'የPro መለያዎን ያዘጋጁ' : 'Set Up Your Pro Account')
                  : (isAm ? 'መለያዎን ይፍጠሩ' : 'Create Your Commuter Handle'),
              style: TextStyle(
                fontSize: 25,
                fontWeight: FontWeight.w800,
                letterSpacing: -0.5,
                color: textColor,
                height: 1.2,
              ),
            ),
            const SizedBox(height: 8),
            Text(
              isPro
                  ? (isAm
                      ? '@username ይምረጡ እና በChapa Testnet 1-ዓመት Pro ይክፈቱ።'
                      : 'Claim your @username and activate 1-Year Pro via Chapa Testnet.')
                  : (isAm
                      ? 'በ14 ቀን ነጻ የከተማ ውይይት ሙከራ ለመጀመር @username ይምረጡ።'
                      : 'Claim a @username to start your 14-day City Chat trial and earn trust points.'),
              style: TextStyle(
                fontSize: 14,
                color: mutedColor,
                height: 1.45,
              ),
            ),
            const SizedBox(height: 18),
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: cardColor,
                borderRadius: BorderRadius.circular(18),
                border: Border.all(color: borderColor),
              ),
              child: Column(
                children: [
                  TextField(
                    key: const Key('onboarding_username_field'),
                    controller: usernameCtrl,
                    enabled: !submitting,
                    decoration: const InputDecoration(
                      labelText: 'Username',
                      prefixText: '@',
                      hintText: 'abebe_commuter',
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    key: const Key('onboarding_passphrase_field'),
                    controller: passphraseCtrl,
                    enabled: !submitting,
                    obscureText: obscurePassphrase,
                    decoration: InputDecoration(
                      labelText: strings.passphraseLabel,
                      hintText: strings.passphraseHint,
                      suffixIcon: IconButton(
                        onPressed: onToggleObscure,
                        icon: Icon(
                          obscurePassphrase
                              ? Icons.visibility_off_outlined
                              : Icons.visibility_outlined,
                          size: 18,
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  DropdownButtonFormField<String>(
                    value: ethiopianCities.any((c) => c.name == selectedCity)
                        ? selectedCity
                        : ethiopianCities.first.name,
                    decoration: InputDecoration(
                      labelText: isAm ? 'ዋና ከተማ' : 'Home City',
                      prefixIcon: const Icon(Icons.location_city_rounded, size: 19),
                    ),
                    items: ethiopianCities
                        .map(
                          (c) => DropdownMenuItem<String>(
                            value: c.name,
                            child: Text(c.localizedName(
                              isAm ? AppLang.am : AppLang.en,
                            )),
                          ),
                        )
                        .toList(),
                    onChanged: submitting ? null : onCityChanged,
                  ),
                  if (isPro) ...[
                    const SizedBox(height: 12),
                    TextField(
                      key: const Key('onboarding_phone_field'),
                      controller: phoneCtrl,
                      enabled: !submitting,
                      keyboardType: TextInputType.phone,
                      decoration: InputDecoration(
                        labelText: isAm
                            ? 'የኢትዮጵያ ስልክ ቁጥር (Chapa Testnet)'
                            : 'Ethiopian Mobile (Chapa Testnet)',
                        hintText: '0900123456',
                        prefixIcon:
                            const Icon(Icons.phone_android_rounded, size: 19),
                      ),
                    ),
                  ],
                ],
              ),
            ),
            if (error != null) ...[
              const SizedBox(height: 12),
              Text(
                error!,
                style: const TextStyle(
                  color: GuzoPinColors.signalCrimson,
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ],
            const SizedBox(height: 20),
            ElevatedButton(
              key: const Key('onboarding_submit_button'),
              onPressed: submitting ? null : onSubmit,
              style: ElevatedButton.styleFrom(
                backgroundColor: _deepBlue,
                foregroundColor: Colors.white,
                elevation: 0,
                padding: const EdgeInsets.symmetric(vertical: 15),
                shape: const StadiumBorder(),
              ),
              child: submitting
                  ? const SizedBox(
                      width: 20,
                      height: 20,
                      child: CircularProgressIndicator(
                        strokeWidth: 2.2,
                        color: Colors.white,
                      ),
                    )
                  : Text(
                      isPro
                          ? (isAm
                              ? 'በChapa 1-ዓመት Pro ክፈት (199 ETB)'
                              : 'Activate 1-Year Pro (199 ETB)')
                          : (isAm
                              ? 'ነጻ ሙከራ ጀምር'
                              : 'Start Free Trial'),
                      style: const TextStyle(
                        fontSize: 15.5,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
            ),
          ],
        ),
      ),
    );
  }
}
