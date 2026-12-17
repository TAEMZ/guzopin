import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';

class _PastelFrame {
  final Color bg;
  final Color ring;
  final Color shirt;

  const _PastelFrame({
    required this.bg,
    required this.ring,
    required this.shirt,
  });
}

const List<_PastelFrame> _pastelFrames = [
  _PastelFrame(
    bg: Color(0xFFE0F2FE),
    ring: Color(0xFF7DD3FC),
    shirt: Color(0xFF1B4965),
  ),
  _PastelFrame(
    bg: Color(0xFFDCFCE7),
    ring: Color(0xFF86EFAC),
    shirt: Color(0xFF1F6F50),
  ),
  _PastelFrame(
    bg: Color(0xFFEDE9FE),
    ring: Color(0xFFC4B5FD),
    shirt: Color(0xFF5B4B8A),
  ),
  _PastelFrame(
    bg: Color(0xFFFEF3C7),
    ring: Color(0xFFFCD34D),
    shirt: Color(0xFFB45309),
  ),
  _PastelFrame(
    bg: Color(0xFFCCFBF1),
    ring: Color(0xFF5EEAD4),
    shirt: Color(0xFF0F766E),
  ),
  _PastelFrame(
    bg: Color(0xFFFCE7F3),
    ring: Color(0xFFF9A8D4),
    shirt: Color(0xFF9D174D),
  ),
  _PastelFrame(
    bg: Color(0xFFFFEDD5),
    ring: Color(0xFFFDBA74),
    shirt: Color(0xFF9A3412),
  ),
  _PastelFrame(
    bg: Color(0xFFE2E8F0),
    ring: Color(0xFF94A3B8),
    shirt: Color(0xFF334155),
  ),
];

const List<Color> _skinTones = [
  Color(0xFFF6D5B8),
  Color(0xFFE8B892),
  Color(0xFFD4956A),
  Color(0xFFB8734B),
  Color(0xFF8D5534),
  Color(0xFF633A22),
];

const List<Color> _hairColors = [
  Color(0xFF1A1614),
  Color(0xFF2D2018),
  Color(0xFF4A2E1B),
  Color(0xFF36251D),
  Color(0xFF1E293B),
];

int _hashUsername(String username) {
  final clean = username.trim().toLowerCase();
  final src = clean.isEmpty ? 'guzo' : clean;
  var h = 2166136261;
  for (var i = 0; i < src.length; i++) {
    h ^= src.codeUnitAt(i);
    h = (h * 16777619) & 0x7FFFFFFF;
  }
  return h;
}

class UserAvatar extends StatefulWidget {
  final String username;
  final double size;

  const UserAvatar({
    super.key,
    required this.username,
    this.size = 36,
  });

  @override
  State<UserAvatar> createState() => _UserAvatarState();
}

class _UserAvatarState extends State<UserAvatar>
    with SingleTickerProviderStateMixin {
  late final AnimationController _blinkController;
  late final Animation<double> _blinkAnim;
  Timer? _blinkTimer;

  @override
  void initState() {
    super.initState();
    _blinkController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 140),
    );
    _blinkAnim = CurvedAnimation(
      parent: _blinkController,
      curve: Curves.easeInOut,
    );
    final hash = _hashUsername(widget.username);
    final intervalMs = 3200 + (hash % 2100);
    _blinkTimer = Timer.periodic(Duration(milliseconds: intervalMs), (_) {
      if (!mounted) return;
      _blinkController.forward(from: 0).then((_) {
        if (mounted) {
          _blinkController.reverse();
        }
      });
    });
  }

  @override
  void dispose() {
    _blinkTimer?.cancel();
    _blinkController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final hash = _hashUsername(widget.username);
    final frame = _pastelFrames[hash % _pastelFrames.length];
    final skin = _skinTones[(hash >> 3) % _skinTones.length];
    final hairColor = _hairColors[(hash >> 6) % _hairColors.length];
    final hairStyle = (hash >> 9) % 6;
    final smileStyle = (hash >> 12) % 3;
    final hasGlasses = ((hash >> 15) % 4) == 0;

    return Container(
      width: widget.size,
      height: widget.size,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: frame.bg,
        border: Border.all(
          color: frame.ring.withOpacity(0.85),
          width: (widget.size * 0.045).clamp(1.2, 2.5),
        ),
      ),
      child: ClipOval(
        child: AnimatedBuilder(
          animation: _blinkAnim,
          builder: (context, _) {
            return CustomPaint(
              size: Size.square(widget.size),
              painter: _MemojiFacePainter(
                skin: skin,
                hairColor: hairColor,
                shirtColor: frame.shirt,
                hairStyle: hairStyle,
                smileStyle: smileStyle,
                hasGlasses: hasGlasses,
                blink: _blinkAnim.value,
              ),
            );
          },
        ),
      ),
    );
  }
}

class _MemojiFacePainter extends CustomPainter {
  final Color skin;
  final Color hairColor;
  final Color shirtColor;
  final int hairStyle;
  final int smileStyle;
  final bool hasGlasses;
  final double blink;

  const _MemojiFacePainter({
    required this.skin,
    required this.hairColor,
    required this.shirtColor,
    required this.hairStyle,
    required this.smileStyle,
    required this.hasGlasses,
    required this.blink,
  });

  Color _darken(Color c, double amount) {
    final hsl = HSLColor.fromColor(c);
    return hsl
        .withLightness((hsl.lightness - amount).clamp(0.0, 1.0))
        .toColor();
  }

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;
    final cx = w * 0.5;
    final cy = h * 0.52;

    // Back hair layer for longer styles
    final hairPaint = Paint()..color = hairColor;
    if (hairStyle == 3) {
      // Bob
      canvas.drawRRect(
        RRect.fromRectAndRadius(
          Rect.fromCenter(
            center: Offset(cx, h * 0.54),
            width: w * 0.66,
            height: h * 0.58,
          ),
          Radius.circular(w * 0.28),
        ),
        hairPaint,
      );
    } else if (hairStyle == 0) {
      // Curly afro crown
      for (final offset in [
        Offset(cx - w * 0.22, h * 0.30),
        Offset(cx + w * 0.22, h * 0.30),
        Offset(cx - w * 0.14, h * 0.20),
        Offset(cx + w * 0.14, h * 0.20),
        Offset(cx, h * 0.17),
      ]) {
        canvas.drawCircle(offset, w * 0.15, hairPaint);
      }
    } else if (hairStyle == 4) {
      // Top bun
      canvas.drawCircle(Offset(cx, h * 0.15), w * 0.12, hairPaint);
    }

    // Shoulders / shirt
    final shirtPaint = Paint()..color = shirtColor;
    canvas.drawOval(
      Rect.fromCenter(
        center: Offset(cx, h * 0.98),
        width: w * 0.78,
        height: h * 0.44,
      ),
      shirtPaint,
    );

    // Neck
    final neckShadow = Paint()..color = _darken(skin, 0.08);
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromCenter(
          center: Offset(cx, h * 0.77),
          width: w * 0.20,
          height: h * 0.16,
        ),
        Radius.circular(w * 0.06),
      ),
      neckShadow,
    );

    // Ears
    final skinPaint = Paint()..color = skin;
    canvas.drawCircle(Offset(cx - w * 0.255, cy + h * 0.01), w * 0.065, skinPaint);
    canvas.drawCircle(Offset(cx + w * 0.255, cy + h * 0.01), w * 0.065, skinPaint);

    // Head
    final headRect = Rect.fromCenter(
      center: Offset(cx, cy),
      width: w * 0.50,
      height: h * 0.54,
    );
    canvas.drawRRect(
      RRect.fromRectAndRadius(headRect, Radius.circular(w * 0.24)),
      skinPaint,
    );

    // Subtle cheek blush
    final blushPaint = Paint()
      ..color = const Color(0xFFE11D48).withOpacity(0.14);
    canvas.drawOval(
      Rect.fromCenter(
        center: Offset(cx - w * 0.135, cy + h * 0.075),
        width: w * 0.095,
        height: h * 0.055,
      ),
      blushPaint,
    );
    canvas.drawOval(
      Rect.fromCenter(
        center: Offset(cx + w * 0.135, cy + h * 0.075),
        width: w * 0.095,
        height: h * 0.055,
      ),
      blushPaint,
    );

    // Eyes with periodic blink
    final eyeY = cy - h * 0.02;
    final eyeOffsetX = w * 0.098;
    final eyeRadius = w * 0.042;
    _drawEye(canvas, Offset(cx - eyeOffsetX, eyeY), eyeRadius, blink);
    _drawEye(canvas, Offset(cx + eyeOffsetX, eyeY), eyeRadius, blink);

    // Eyebrows
    final browPaint = Paint()
      ..color = _darken(hairColor, 0.05)
      ..style = PaintingStyle.stroke
      ..strokeWidth = (w * 0.024).clamp(1.0, 2.4)
      ..strokeCap = StrokeCap.round;
    for (final sign in [-1.0, 1.0]) {
      final bx = cx + sign * eyeOffsetX;
      final by = eyeY - h * 0.075;
      final browPath = Path()
        ..moveTo(bx - w * 0.05, by + h * 0.01)
        ..quadraticBezierTo(bx, by - h * 0.012, bx + w * 0.05, by + h * 0.01);
      canvas.drawPath(browPath, browPaint);
    }

    // Subtle nose
    final nosePaint = Paint()
      ..color = _darken(skin, 0.14)
      ..style = PaintingStyle.stroke
      ..strokeWidth = (w * 0.020).clamp(0.9, 2.0)
      ..strokeCap = StrokeCap.round;
    canvas.drawArc(
      Rect.fromCenter(
        center: Offset(cx, cy + h * 0.055),
        width: w * 0.055,
        height: h * 0.04,
      ),
      0.2,
      math.pi - 0.4,
      false,
      nosePaint,
    );

    // Smile
    _drawSmile(canvas, Offset(cx, cy + h * 0.135), w, smileStyle);

    // Optional glasses
    if (hasGlasses) {
      final glassPaint = Paint()
        ..color = const Color(0xFF1E293B)
        ..style = PaintingStyle.stroke
        ..strokeWidth = (w * 0.022).clamp(1.0, 2.2);
      final lensW = w * 0.155;
      final lensH = h * 0.115;
      canvas.drawRRect(
        RRect.fromRectAndRadius(
          Rect.fromCenter(
            center: Offset(cx - eyeOffsetX, eyeY),
            width: lensW,
            height: lensH,
          ),
          Radius.circular(w * 0.04),
        ),
        glassPaint,
      );
      canvas.drawRRect(
        RRect.fromRectAndRadius(
          Rect.fromCenter(
            center: Offset(cx + eyeOffsetX, eyeY),
            width: lensW,
            height: lensH,
          ),
          Radius.circular(w * 0.04),
        ),
        glassPaint,
      );
      canvas.drawLine(
        Offset(cx - eyeOffsetX + lensW * 0.5, eyeY),
        Offset(cx + eyeOffsetX - lensW * 0.5, eyeY),
        glassPaint,
      );
    }

    // Front hair cap
    _drawFrontHair(canvas, w, h, cx, cy, hairPaint, hairStyle);
  }

  void _drawEye(Canvas canvas, Offset center, double radius, double blinkValue) {
    final openFactor = (1.0 - blinkValue).clamp(0.05, 1.0);
    if (openFactor <= 0.18) {
      final lidPaint = Paint()
        ..color = const Color(0xFF1E1B18)
        ..style = PaintingStyle.stroke
        ..strokeWidth = (radius * 0.52).clamp(1.1, 2.4)
        ..strokeCap = StrokeCap.round;
      final lidPath = Path()
        ..moveTo(center.dx - radius, center.dy)
        ..quadraticBezierTo(
          center.dx,
          center.dy + radius * 0.55,
          center.dx + radius,
          center.dy,
        );
      canvas.drawPath(lidPath, lidPaint);
      return;
    }

    final scleraPaint = Paint()..color = Colors.white;
    final irisPaint = Paint()..color = const Color(0xFF1E1B18);
    final glintPaint = Paint()..color = Colors.white;

    canvas.save();
    canvas.clipRect(
      Rect.fromCenter(
        center: center,
        width: radius * 2.4,
        height: radius * 2.2 * openFactor,
      ),
    );
    canvas.drawCircle(center, radius, scleraPaint);
    canvas.drawCircle(center, radius * 0.68, irisPaint);
    canvas.drawCircle(
      Offset(center.dx - radius * 0.22, center.dy - radius * 0.22),
      radius * 0.24,
      glintPaint,
    );
    canvas.restore();
  }

  void _drawSmile(Canvas canvas, Offset center, double w, int style) {
    final mouthStroke = Paint()
      ..color = const Color(0xFF4A1D1F)
      ..style = PaintingStyle.stroke
      ..strokeWidth = (w * 0.024).clamp(1.1, 2.4)
      ..strokeCap = StrokeCap.round;

    if (style == 0) {
      // Warm open smile
      final rect = Rect.fromCenter(
        center: Offset(center.dx, center.dy - w * 0.015),
        width: w * 0.16,
        height: w * 0.11,
      );
      final fill = Paint()..color = const Color(0xFF7F1D1D);
      canvas.drawArc(rect, 0.05, math.pi - 0.1, true, fill);
      final teeth = Paint()..color = Colors.white;
      canvas.drawRect(
        Rect.fromLTWH(
          rect.left + rect.width * 0.16,
          rect.top + rect.height * 0.5,
          rect.width * 0.68,
          rect.height * 0.16,
        ),
        teeth,
      );
    } else if (style == 1) {
      // Friendly curved smile
      final path = Path()
        ..moveTo(center.dx - w * 0.08, center.dy - w * 0.01)
        ..quadraticBezierTo(
          center.dx,
          center.dy + w * 0.06,
          center.dx + w * 0.08,
          center.dy - w * 0.01,
        );
      canvas.drawPath(path, mouthStroke);
    } else {
      // Gentle cheerful smirk
      final path = Path()
        ..moveTo(center.dx - w * 0.07, center.dy)
        ..quadraticBezierTo(
          center.dx + w * 0.01,
          center.dy + w * 0.045,
          center.dx + w * 0.08,
          center.dy - w * 0.02,
        );
      canvas.drawPath(path, mouthStroke);
    }
  }

  void _drawFrontHair(
    Canvas canvas,
    double w,
    double h,
    double cx,
    double cy,
    Paint hairPaint,
    int style,
  ) {
    if (style == 2) {
      // Short buzz/fade cap
      canvas.drawArc(
        Rect.fromCenter(
          center: Offset(cx, cy - h * 0.03),
          width: w * 0.52,
          height: h * 0.48,
        ),
        math.pi,
        math.pi,
        true,
        hairPaint,
      );
      return;
    }

    if (style == 5) {
      // Wavy bangs
      final path = Path()
        ..moveTo(cx - w * 0.26, cy - h * 0.06)
        ..quadraticBezierTo(cx - w * 0.24, h * 0.18, cx, h * 0.20)
        ..quadraticBezierTo(cx + w * 0.24, h * 0.18, cx + w * 0.26, cy - h * 0.06)
        ..quadraticBezierTo(cx + w * 0.10, cy - h * 0.16, cx, cy - h * 0.11)
        ..quadraticBezierTo(cx - w * 0.12, cy - h * 0.18, cx - w * 0.26, cy - h * 0.06)
        ..close();
      canvas.drawPath(path, hairPaint);
      return;
    }

    // Neat side-part / crown cap
    final path = Path()
      ..moveTo(cx - w * 0.255, cy - h * 0.05)
      ..quadraticBezierTo(cx - w * 0.24, h * 0.19, cx, h * 0.21)
      ..quadraticBezierTo(cx + w * 0.24, h * 0.19, cx + w * 0.255, cy - h * 0.05)
      ..quadraticBezierTo(cx + w * 0.08, cy - h * 0.19, cx - w * 0.05, cy - h * 0.14)
      ..quadraticBezierTo(cx - w * 0.17, cy - h * 0.14, cx - w * 0.255, cy - h * 0.05)
      ..close();
    canvas.drawPath(path, hairPaint);
  }

  @override
  bool shouldRepaint(covariant _MemojiFacePainter oldDelegate) {
    return oldDelegate.blink != blink ||
        oldDelegate.skin != skin ||
        oldDelegate.hairColor != hairColor ||
        oldDelegate.shirtColor != shirtColor ||
        oldDelegate.hairStyle != hairStyle ||
        oldDelegate.smileStyle != smileStyle ||
        oldDelegate.hasGlasses != hasGlasses;
  }
}
