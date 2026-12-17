import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/physics.dart';

import '../theme/guzopin_theme.dart';
import 'user_avatar.dart';

class TopNoticeData {
  final String id;
  final String title;
  final String? body;
  final String? username;
  final IconData icon;
  final Color accentColor;
  final VoidCallback? onTap;

  const TopNoticeData({
    required this.id,
    required this.title,
    this.body,
    this.username,
    this.icon = Icons.notifications_active_rounded,
    this.accentColor = GuzoPinColors.minibusCobalt,
    this.onTap,
  });
}

class AnimatedTopNotice extends StatefulWidget {
  final TopNoticeData? notice;
  final VoidCallback onDismiss;

  const AnimatedTopNotice({
    super.key,
    required this.notice,
    required this.onDismiss,
  });

  @override
  State<AnimatedTopNotice> createState() => _AnimatedTopNoticeState();
}

class _AnimatedTopNoticeState extends State<AnimatedTopNotice>
    with TickerProviderStateMixin {
  late final AnimationController _slideController;
  late final AnimationController _iconController;

  static const SpringDescription _spring = SpringDescription(
    mass: 1.0,
    stiffness: 290.0,
    damping: 22.0,
  );

  @override
  void initState() {
    super.initState();
    _slideController = AnimationController.unbounded(vsync: this);
    _iconController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 760),
    );
    if (widget.notice != null) {
      _playEnterAnimation();
    }
  }

  @override
  void didUpdateWidget(covariant AnimatedTopNotice oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.notice != null && widget.notice?.id != oldWidget.notice?.id) {
      _playEnterAnimation();
    } else if (widget.notice == null && oldWidget.notice != null) {
      _slideController.animateTo(
        0.0,
        duration: const Duration(milliseconds: 220),
        curve: Curves.easeInCubic,
      );
    }
  }

  void _playEnterAnimation() {
    _slideController.value = 0.0;
    _slideController.animateWith(
      SpringSimulation(_spring, 0.0, 1.0, 0.8),
    );
    _iconController.forward(from: 0.0);
  }

  @override
  void dispose() {
    _slideController.dispose();
    _iconController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final notice = widget.notice;
    if (notice == null) return const SizedBox.shrink();

    final isDark = Theme.of(context).brightness == Brightness.dark;
    final bg = isDark ? GuzoPinColors.nightSurface : GuzoPinColors.pureWhite;
    final textColor = isDark ? GuzoPinColors.nightText : GuzoPinColors.asphaltInk;
    final mutedColor = isDark ? GuzoPinColors.nightMuted : GuzoPinColors.mutedInk;

    return AnimatedBuilder(
      animation: _slideController,
      builder: (context, child) {
        final t = _slideController.value;
        return Transform.translate(
          offset: Offset(0, (1.0 - t) * -110.0),
          child: Opacity(
            opacity: t.clamp(0.0, 1.0),
            child: child,
          ),
        );
      },
      child: Padding(
        padding: const EdgeInsets.fromLTRB(12, 8, 12, 0),
        child: Dismissible(
          key: ValueKey('top-notice-${notice.id}'),
          direction: DismissDirection.up,
          onDismissed: (_) => widget.onDismiss(),
          child: GestureDetector(
            onVerticalDragEnd: (details) {
              if ((details.primaryVelocity ?? 0) < -180) {
                widget.onDismiss();
              }
            },
            child: Material(
              color: Colors.transparent,
              child: InkWell(
                onTap: () {
                  widget.onDismiss();
                  notice.onTap?.call();
                },
                borderRadius: BorderRadius.circular(18),
                child: Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 12,
                    vertical: 10,
                  ),
                  decoration: BoxDecoration(
                    color: bg,
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(
                      color: notice.accentColor.withOpacity(0.45),
                      width: 1.2,
                    ),
                  ),
                  child: Row(
                    children: [
                      if (notice.username != null &&
                          notice.username!.trim().isNotEmpty)
                        Stack(
                          clipBehavior: Clip.none,
                          children: [
                            UserAvatar(username: notice.username!, size: 38),
                            Positioned(
                              right: -3,
                              bottom: -2,
                              child: _AnimatedNoticeIconBadge(
                                controller: _iconController,
                                icon: notice.icon,
                                color: notice.accentColor,
                                size: 18,
                              ),
                            ),
                          ],
                        )
                      else
                        _AnimatedNoticeIconBadge(
                          controller: _iconController,
                          icon: notice.icon,
                          color: notice.accentColor,
                          size: 38,
                        ),
                      const SizedBox(width: 11),
                      Expanded(
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              notice.title,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(
                                fontSize: 13.5,
                                fontWeight: FontWeight.w800,
                                color: textColor,
                              ),
                            ),
                            if (notice.body != null &&
                                notice.body!.trim().isNotEmpty) ...[
                              const SizedBox(height: 2),
                              Text(
                                notice.body!,
                                maxLines: 2,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(
                                  fontSize: 12,
                                  color: mutedColor,
                                  height: 1.25,
                                ),
                              ),
                            ],
                          ],
                        ),
                      ),
                      const SizedBox(width: 8),
                      IconButton(
                        onPressed: widget.onDismiss,
                        visualDensity: VisualDensity.compact,
                        padding: EdgeInsets.zero,
                        constraints: const BoxConstraints(
                          minWidth: 28,
                          minHeight: 28,
                        ),
                        icon: Icon(
                          Icons.close_rounded,
                          size: 16,
                          color: mutedColor,
                        ),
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

class _AnimatedNoticeIconBadge extends StatelessWidget {
  final AnimationController controller;
  final IconData icon;
  final Color color;
  final double size;

  const _AnimatedNoticeIconBadge({
    required this.controller,
    required this.icon,
    required this.color,
    required this.size,
  });

  @override
  Widget build(BuildContext context) {
    final isSmall = size <= 22;
    return AnimatedBuilder(
      animation: controller,
      builder: (context, child) {
        final t = controller.value;
        final angle = math.sin(t * math.pi * 4) * 0.18 * (1.0 - t);
        final shiftX = math.sin(t * math.pi * 3) * (isSmall ? 1.0 : 2.5) * (1.0 - t);
        return Transform.translate(
          offset: Offset(shiftX, 0),
          child: Transform.rotate(
            angle: angle,
            child: child,
          ),
        );
      },
      child: Container(
        width: size,
        height: size,
        decoration: BoxDecoration(
          color: isSmall ? color : color.withOpacity(0.14),
          shape: BoxShape.circle,
          border: Border.all(
            color: isSmall ? Colors.white : color.withOpacity(0.35),
            width: isSmall ? 1.4 : 1,
          ),
        ),
        child: Icon(
          icon,
          size: isSmall ? 11 : 19,
          color: isSmall ? Colors.white : color,
        ),
      ),
    );
  }
}
