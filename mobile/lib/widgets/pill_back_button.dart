import 'package:flutter/material.dart';

import '../theme/guzopin_theme.dart';

class PillBackButton extends StatelessWidget {
  final VoidCallback? onPressed;
  final Color? backgroundColor;
  final Color? foregroundColor;
  final Color? borderColor;
  final String? label;

  const PillBackButton({
    super.key,
    this.onPressed,
    this.backgroundColor,
    this.foregroundColor,
    this.borderColor,
    this.label,
  });

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final bg = backgroundColor ??
        (isDark ? GuzoPinColors.nightSurface : GuzoPinColors.pureWhite);
    final fg = foregroundColor ??
        (isDark ? GuzoPinColors.nightText : GuzoPinColors.asphaltInk);
    final border = borderColor ??
        (isDark ? GuzoPinColors.nightBorder : GuzoPinColors.borderSlate);

    return Tooltip(
      message: 'Back',
      child: Material(
        color: bg,
        shape: StadiumBorder(
          side: BorderSide(color: border, width: 1),
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onPressed ?? () => Navigator.of(context).maybePop(),
          child: Padding(
            padding: EdgeInsets.symmetric(
              horizontal: label != null ? 12 : 11,
              vertical: 7,
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(Icons.arrow_back_rounded, size: 18, color: fg),
                if (label != null) ...[
                  const SizedBox(width: 4),
                  Text(
                    label!,
                    style: TextStyle(
                      fontSize: 12.5,
                      fontWeight: FontWeight.w700,
                      color: fg,
                    ),
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}
