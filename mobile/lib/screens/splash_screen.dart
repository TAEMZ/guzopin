import 'dart:async';

import 'package:flutter/material.dart';

import '../l10n/app_strings.dart';

/// Animated GIF launch splash screen displaying the GuzoPin splash animation,
/// wordmark, and tagline before transitioning smoothly to [nextScreenBuilder].
class SplashScreen extends StatefulWidget {
  final WidgetBuilder nextScreenBuilder;
  final AppLang lang;
  final Duration displayDuration;

  const SplashScreen({
    super.key,
    required this.nextScreenBuilder,
    this.lang = AppLang.en,
    this.displayDuration = const Duration(milliseconds: 2200),
  });

  @override
  State<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends State<SplashScreen>
    with SingleTickerProviderStateMixin {
  late final AnimationController _fadeController;
  late final Animation<double> _fadeAnimation;
  Timer? _navTimer;
  bool _navigated = false;

  @override
  void initState() {
    super.initState();
    _fadeController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 520),
    )..forward();
    _fadeAnimation = CurvedAnimation(
      parent: _fadeController,
      curve: Curves.easeOut,
    );
    _navTimer = Timer(widget.displayDuration, _goToHome);
  }

  void _goToHome() {
    if (!mounted || _navigated) return;
    _navigated = true;
    Navigator.of(context).pushReplacement(
      PageRouteBuilder<void>(
        transitionDuration: const Duration(milliseconds: 420),
        pageBuilder: (ctx, _, __) => widget.nextScreenBuilder(ctx),
        transitionsBuilder: (_, animation, __, child) {
          return FadeTransition(opacity: animation, child: child);
        },
      ),
    );
  }

  @override
  void dispose() {
    _navTimer?.cancel();
    _fadeController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final strings = AppStrings.of(widget.lang);
    final bgColors = isDark
        ? const [Color(0xFF0A1120), Color(0xFF0F1B33), Color(0xFF162447)]
        : const [Color(0xFFF8FAFC), Color(0xFFEFF6FF), Color(0xFFE0ECFF)];

    return Scaffold(
      body: GestureDetector(
        onTap: _goToHome,
        behavior: HitTestBehavior.opaque,
        child: Container(
          width: double.infinity,
          height: double.infinity,
          decoration: BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: bgColors,
            ),
          ),
          child: SafeArea(
            child: Center(
              child: FadeTransition(
                opacity: _fadeAnimation,
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    ClipRRect(
                      borderRadius: BorderRadius.circular(28),
                      child: Image.asset(
                        'assets/splash/guzopin_splash.gif',
                        width: 220,
                        height: 220,
                        fit: BoxFit.contain,
                        errorBuilder: (_, __, ___) => Image.asset(
                          'assets/icon/guzopin_icon.png',
                          width: 120,
                          height: 120,
                          fit: BoxFit.contain,
                          errorBuilder: (_, __, ___) => Icon(
                            Icons.directions_bus_filled_rounded,
                            size: 84,
                            color: isDark
                                ? const Color(0xFF60A5FA)
                                : const Color(0xFF2563EB),
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(height: 24),
                    ShaderMask(
                      shaderCallback: (bounds) => LinearGradient(
                        colors: isDark
                            ? const [
                                Color(0xFF93C5FD),
                                Color(0xFF60A5FA),
                                Color(0xFF94A3B8),
                              ]
                            : const [
                                Color(0xFF2563EB),
                                Color(0xFF3B82F6),
                                Color(0xFF64748B),
                              ],
                      ).createShader(bounds),
                      child: const Text(
                        'GuzoPin',
                        style: TextStyle(
                          fontSize: 36,
                          fontWeight: FontWeight.w900,
                          letterSpacing: -0.6,
                          color: Colors.white,
                        ),
                      ),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      strings.splashTagline,
                      style: TextStyle(
                        fontSize: 13.5,
                        fontWeight: FontWeight.w600,
                        letterSpacing: 0.2,
                        color: isDark
                            ? const Color(0xFF94A3B8)
                            : const Color(0xFF475569),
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
