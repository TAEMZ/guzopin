import 'package:flutter/material.dart';

class _AvatarPalette {
  final Color bg;
  final Color accent;
  final Color ring;

  const _AvatarPalette({
    required this.bg,
    required this.accent,
    required this.ring,
  });
}

const List<_AvatarPalette> _avatarPalettes = [
  _AvatarPalette(
    bg: Color(0xFF1B4965),
    accent: Color(0xFF62B6CB),
    ring: Color(0x5962B6CB),
  ),
  _AvatarPalette(
    bg: Color(0xFF1F6F50),
    accent: Color(0xFF84D2A7),
    ring: Color(0x5984D2A7),
  ),
  _AvatarPalette(
    bg: Color(0xFF5B4B8A),
    accent: Color(0xFFB8A9E8),
    ring: Color(0x59B8A9E8),
  ),
  _AvatarPalette(
    bg: Color(0xFFB45309),
    accent: Color(0xFFFCD34D),
    ring: Color(0x59FCD34D),
  ),
  _AvatarPalette(
    bg: Color(0xFF0F766E),
    accent: Color(0xFF5EEAD4),
    ring: Color(0x595EEAD4),
  ),
  _AvatarPalette(
    bg: Color(0xFF334155),
    accent: Color(0xFF94A3B8),
    ring: Color(0x5994A3B8),
  ),
  _AvatarPalette(
    bg: Color(0xFF7C2D12),
    accent: Color(0xFFFDBA74),
    ring: Color(0x59FDBA74),
  ),
  _AvatarPalette(
    bg: Color(0xFF1E3A5F),
    accent: Color(0xFF93C5FD),
    ring: Color(0x5993C5FD),
  ),
];

int _hashUsername(String username) {
  final clean = username.trim().toLowerCase();
  final src = clean.isEmpty ? 'guzo' : clean;
  var h = 0;
  for (var i = 0; i < src.length; i++) {
    h = ((h * 31) + src.codeUnitAt(i)) & 0x7FFFFFFF;
  }
  return h;
}

class UserAvatar extends StatelessWidget {
  final String username;
  final double size;

  const UserAvatar({
    super.key,
    required this.username,
    this.size = 36,
  });

  @override
  Widget build(BuildContext context) {
    final hash = _hashUsername(username);
    final palette = _avatarPalettes[hash % _avatarPalettes.length];
    final trimmed = username.trim();
    final initial = (trimmed.isEmpty ? 'G' : trimmed[0]).toUpperCase();
    final variant = hash % 3;

    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: palette.bg,
        border: Border.all(color: palette.ring, width: 1.5),
      ),
      child: ClipOval(
        child: Stack(
          alignment: Alignment.center,
          children: [
            Positioned.fill(
              child: CustomPaint(
                painter: _AvatarMotifPainter(
                  accent: palette.accent,
                  variant: variant,
                ),
              ),
            ),
            Text(
              initial,
              style: TextStyle(
                fontSize: (size * 0.42).clamp(11.0, 28.0),
                fontWeight: FontWeight.w700,
                color: Colors.white,
                height: 1.0,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _AvatarMotifPainter extends CustomPainter {
  final Color accent;
  final int variant;

  _AvatarMotifPainter({required this.accent, required this.variant});

  @override
  void paint(Canvas canvas, Size size) {
    final p1 = Paint()..color = accent.withOpacity(0.28);
    final p2 = Paint()..color = accent.withOpacity(0.20);

    if (variant == 0) {
      canvas.drawCircle(
        Offset(size.width * 0.78, size.height * 0.22),
        size.width * 0.22,
        p1,
      );
      canvas.drawCircle(
        Offset(size.width * 0.25, size.height * 0.85),
        size.width * 0.28,
        p2,
      );
    } else if (variant == 1) {
      final path = Path()
        ..moveTo(0, size.height * 0.75)
        ..quadraticBezierTo(
          size.width * 0.5,
          size.height * 0.5,
          size.width,
          size.height * 0.75,
        )
        ..lineTo(size.width, size.height)
        ..lineTo(0, size.height)
        ..close();
      canvas.drawPath(path, p1);
      canvas.drawCircle(
        Offset(size.width * 0.72, size.height * 0.28),
        size.width * 0.11,
        p2,
      );
    } else {
      canvas.drawCircle(
        Offset(size.width * 0.5, size.height * 0.35),
        size.width * 0.16,
        p1,
      );
      canvas.drawOval(
        Rect.fromCenter(
          center: Offset(size.width * 0.5, size.height * 0.92),
          width: size.width * 0.65,
          height: size.height * 0.45,
        ),
        p2,
      );
    }
  }

  @override
  bool shouldRepaint(covariant _AvatarMotifPainter oldDelegate) =>
      oldDelegate.accent != accent || oldDelegate.variant != variant;
}
