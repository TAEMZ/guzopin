import 'dart:async';
import 'dart:ui';

import 'package:flutter/material.dart';

import '../l10n/app_strings.dart';

/// Animated launch splash screen depicting a transit route drawing across a
/// subtle city grid, a glowing GuzoPin marker locking onto the route, and the
/// GuzoPin wordmark fading in before transitioning to [nextScreenBuilder].
class SplashScreen extends StatefulWidget {
  final WidgetBuilder nextScreenBuilder;
  final AppLang lang;
  final Duration displayDuration;

  const SplashScreen({
    super.key,
    required this.nextScreenBuilder,
    this.lang = AppLang.en,
    this.displayDuration = const Duration(milliseconds: 1800),
  });

  @override
  State<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends State<SplashScreen>
    with TickerProviderStateMixin {
  static const Color _skyBlue = Color(0xFF60A5FA);
  static const Color _brightBlue = Color(0xFF3B82F6);
  static const Color _deepBlue = Color(0xFF2563EB);

  late final AnimationController _routeController;
  late final AnimationController _pinController;
  late final AnimationController _textController;
  Timer? _navTimer;
  bool _navigated = false;

  @override
  void initState() {
    super.initState();
    _routeController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 900),
    )..forward();

    _pinController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 650),
    );

    _textController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 550),
    );

    Future<void>.delayed(const Duration(milliseconds: 520), () {
      if (mounted) _pinController.forward();
    });

    Future<void>.delayed(const Duration(milliseconds: 780), () {
      if (mounted) _textController.forward();
    });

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
    _routeController.dispose();
    _pinController.dispose();
    _textController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final strings = AppStrings.of(widget.lang);
    final bgColors = isDark
        ? const [Color(0xFF0A1120), Color(0xFF0F1B33), Color(0xFF162447)]
        : const [Color(0xFFF8FAFC), Color(0xFFEFF6FF), Color(0xFFE0ECFF)];

    final pinDrop = CurvedAnimation(
      parent: _pinController,
      curve: Curves.easeOutBack,
    );
    final textFade = CurvedAnimation(
      parent: _textController,
      curve: Curves.easeOut,
    );

    return Scaffold(
      body: GestureDetector(
        onTap: _goToHome,
        behavior: HitTestBehavior.opaque,
        child: Container(
          decoration: BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: bgColors,
            ),
          ),
          child: Stack(
            fit: StackFit.expand,
            children: [
              // Subtle map grid + animated transit route curve
              AnimatedBuilder(
                animation: Listenable.merge([_routeController, _pinController]),
                builder: (context, _) {
                  return CustomPaint(
                    painter: _SplashRoutePainter(
                      progress: Curves.easeInOutCubic.transform(
                        _routeController.value,
                      ),
                      pinProgress: pinDrop.value.clamp(0.0, 1.3),
                      isDark: isDark,
                      skyBlue: _skyBlue,
                      brightBlue: _brightBlue,
                      deepBlue: _deepBlue,
                    ),
                  );
                },
              ),

              // Center wordmark & tagline
              SafeArea(
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    const SizedBox(height: 110),
                    FadeTransition(
                      opacity: textFade,
                      child: SlideTransition(
                        position: Tween<Offset>(
                          begin: const Offset(0, 0.14),
                          end: Offset.zero,
                        ).animate(textFade),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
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
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _SplashRoutePainter extends CustomPainter {
  final double progress;
  final double pinProgress;
  final bool isDark;
  final Color skyBlue;
  final Color brightBlue;
  final Color deepBlue;

  const _SplashRoutePainter({
    required this.progress,
    required this.pinProgress,
    required this.isDark,
    required this.skyBlue,
    required this.brightBlue,
    required this.deepBlue,
  });

  @override
  void paint(Canvas canvas, Size size) {
    // 1. Subtle map grid
    final gridPaint = Paint()
      ..color = (isDark ? skyBlue : deepBlue).withOpacity(isDark ? 0.08 : 0.06)
      ..strokeWidth = 1;

    const step = 36.0;
    for (double x = 0; x <= size.width; x += step) {
      canvas.drawLine(Offset(x, 0), Offset(x, size.height), gridPaint);
    }
    for (double y = 0; y <= size.height; y += step) {
      canvas.drawLine(Offset(0, y), Offset(size.width, y), gridPaint);
    }

    // 2. Transit route curve leading to the center pin lock point
    final target = Offset(size.width * 0.5, size.height * 0.42);
    final start = Offset(size.width * 0.14, size.height * 0.66);
    final ctrl1 = Offset(size.width * 0.28, size.height * 0.34);
    final ctrl2 = Offset(size.width * 0.40, size.height * 0.54);

    final fullPath = Path()
      ..moveTo(start.dx, start.dy)
      ..cubicTo(ctrl1.dx, ctrl1.dy, ctrl2.dx, ctrl2.dy, target.dx, target.dy);

    final metrics = fullPath.computeMetrics().toList();
    if (metrics.isNotEmpty && progress > 0) {
      final metric = metrics.first;
      final drawn = metric.extractPath(0, metric.length * progress);

      final glowPaint = Paint()
        ..color = skyBlue.withOpacity(0.26)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 10
        ..strokeCap = StrokeCap.round;

      final routePaint = Paint()
        ..shader = LinearGradient(
          colors: [skyBlue, brightBlue, deepBlue],
        ).createShader(Rect.fromPoints(start, target))
        ..style = PaintingStyle.stroke
        ..strokeWidth = 4
        ..strokeCap = StrokeCap.round;

      canvas.drawPath(drawn, glowPaint);
      canvas.drawPath(drawn, routePaint);

      // Origin stop dot
      canvas.drawCircle(
        start,
        5,
        Paint()..color = isDark ? skyBlue : deepBlue,
      );
    }

    // 3. Dropping & locking GuzoPin marker at target
    if (pinProgress > 0.01) {
      final scale = pinProgress.clamp(0.0, 1.25);
      final dropOffsetY = (1.0 - pinProgress.clamp(0.0, 1.0)) * -36.0;
      final pinCenter = target.translate(0, dropOffsetY - 14);

      // Soft radial glow ring
      canvas.drawCircle(
        target,
        24 * scale,
        Paint()..color = skyBlue.withOpacity(0.18 * pinProgress.clamp(0.0, 1.0)),
      );
      canvas.drawCircle(
        target,
        6,
        Paint()..color = brightBlue,
      );

      // Teardrop pin body
      canvas.save();
      canvas.translate(pinCenter.dx, pinCenter.dy);
      canvas.scale(scale);
      final pinPath = Path()
        ..moveTo(0, 16)
        ..quadraticBezierTo(-15, -2, -15, -12)
        ..arcToPoint(
          const Offset(15, -12),
          radius: const Radius.circular(15),
          clockwise: true,
        )
        ..quadraticBezierTo(15, -2, 0, 16)
        ..close();

      canvas.drawPath(
        pinPath,
        Paint()
          ..shader = LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [skyBlue, deepBlue],
          ).createShader(const Rect.fromLTWH(-16, -28, 32, 44)),
      );

      canvas.drawCircle(
        const Offset(0, -11),
        6,
        Paint()..color = Colors.white,
      );
      canvas.restore();
    }
  }

  @override
  bool shouldRepaint(covariant _SplashRoutePainter oldDelegate) {
    return oldDelegate.progress != progress ||
        oldDelegate.pinProgress != pinProgress ||
        oldDelegate.isDark != isDark;
  }
}
