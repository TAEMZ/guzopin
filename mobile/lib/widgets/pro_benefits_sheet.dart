import 'package:flutter/material.dart';

import '../theme/guzopin_theme.dart';
import 'pill_back_button.dart';

/// Displays the 1-Year Pro Benefits modal bottom sheet.
///
/// Returns the entered Ethiopian phone number (or `''` when [showPhoneInput]
/// is false) if the user taps the primary CTA, or `null` if dismissed.
Future<String?> showProBenefitsSheet({
  required BuildContext context,
  bool isAm = false,
  bool showPhoneInput = false,
  String initialPhone = '0900123456',
  String? primaryButtonLabel,
}) {
  return showModalBottomSheet<String>(
    context: context,
    isScrollControlled: true,
    backgroundColor: Colors.transparent,
    builder: (ctx) => _ProBenefitsSheet(
      isAm: isAm,
      showPhoneInput: showPhoneInput,
      initialPhone: initialPhone,
      primaryButtonLabel: primaryButtonLabel,
    ),
  );
}

class _ProBenefitsSheet extends StatefulWidget {
  final bool isAm;
  final bool showPhoneInput;
  final String initialPhone;
  final String? primaryButtonLabel;

  const _ProBenefitsSheet({
    required this.isAm,
    required this.showPhoneInput,
    required this.initialPhone,
    this.primaryButtonLabel,
  });

  @override
  State<_ProBenefitsSheet> createState() => _ProBenefitsSheetState();
}

class _ProBenefitsSheetState extends State<_ProBenefitsSheet> {
  static const Color _skyBlue = Color(0xFF60A5FA);
  static const Color _brightBlue = Color(0xFF3B82F6);
  static const Color _deepBlue = Color(0xFF2563EB);
  static final RegExp _ethPhoneRe = RegExp(r'^0[79]\d{8}$');

  late final TextEditingController _phoneCtrl;
  String? _phoneError;

  @override
  void initState() {
    super.initState();
    _phoneCtrl = TextEditingController(text: widget.initialPhone);
  }

  @override
  void dispose() {
    _phoneCtrl.dispose();
    super.dispose();
  }

  void _submit() {
    if (!widget.showPhoneInput) {
      Navigator.of(context).pop('');
      return;
    }
    final phone = _phoneCtrl.text.trim();
    if (phone.isNotEmpty && !_ethPhoneRe.hasMatch(phone)) {
      setState(() {
        _phoneError = widget.isAm
            ? 'ባለ 10 አሃዝ የኢትዮጵያ ስልክ ቁጥር ያስገቡ (09xxxxxxxx)'
            : 'Enter a valid 10-digit Ethiopian number (09xxxxxxxx or 07xxxxxxxx)';
      });
      return;
    }
    Navigator.of(context).pop(phone);
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final sheetBg = isDark ? GuzoPinColors.nightSurface : GuzoPinColors.pureWhite;
    final cardBg = isDark ? const Color(0xFF101826) : const Color(0xFFF4F8FF);
    final borderColor =
        isDark ? GuzoPinColors.nightBorder : const Color(0xFFDCE7F5);
    final textColor =
        isDark ? GuzoPinColors.nightText : GuzoPinColors.asphaltInk;
    final mutedColor =
        isDark ? GuzoPinColors.nightMuted : GuzoPinColors.mutedInk;
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;

    final features = [
      (
        icon: Icons.forum_rounded,
        color: _deepBlue,
        title: widget.isAm
            ? 'የ1 ዓመት የከተማ ውይይት ከምስሎች ጋር'
            : '1-Year City Chat with Images',
        subtitle: widget.isAm
            ? 'በSlack/Telegram ዘይቤ የከተማ ውይይት እና የታክሲ ፎቶ ማጋራት።'
            : 'Slack/Telegram-style city commuter rooms with instant photo sharing.',
      ),
      (
        icon: Icons.alternate_email_rounded,
        color: _brightBlue,
        title: widget.isAm
            ? 'የሚከተሏቸው @mentions እና Telegram መልሶች'
            : 'Followed @mentions & Telegram Replies',
        subtitle: widget.isAm
            ? 'ጓደኞችን በ@ ይጥቀሱ እና ለመልዕክቶች በቀጥታ መልስ ይስጡ።'
            : 'Mention commuters with @handle and reply directly to any message.',
      ),
      (
        icon: Icons.share_location_rounded,
        color: GuzoPinColors.confirmPine,
        title: widget.isAm
            ? 'የአካባቢ እና የፒን ማጋራት'
            : 'Live Location & Pin Sharing',
        subtitle: widget.isAm
            ? 'የመጠበቂያ ቦታዎችን እና የቀጥታ አካባቢን በውይይት ውስጥ ያጋሩ።'
            : 'Drop live pickup coordinates and verified taxi pins right into chat.',
      ),
      (
        icon: Icons.workspace_premium_rounded,
        color: GuzoPinColors.anbessaAmber,
        title: widget.isAm
            ? 'Premium ደረጃ እና +25 የእምነት ነጥብ'
            : 'Premium Trust Status & +25 Trust Boost',
        subtitle: widget.isAm
            ? 'የ1-ዓመት Pro ባጅ እና ወዲያውኑ +25 የእምነት ነጥብ ያግኙ።'
            : 'Instant +25 Trust Score boost and verified 1-Year Pro badge.',
      ),
    ];

    final ctaLabel = widget.primaryButtonLabel ??
        (widget.showPhoneInput
            ? (widget.isAm
                ? 'በChapa ይቀጥሉ (199 ETB)'
                : 'Continue to Chapa (199 ETB)')
            : (widget.isAm ? 'በ1-ዓመት Pro ይቀጥሉ' : 'Continue with 1-Year Pro'));

    return Container(
      decoration: BoxDecoration(
        color: sheetBg,
        borderRadius: const BorderRadius.vertical(top: Radius.circular(26)),
        border: Border(top: BorderSide(color: borderColor)),
      ),
      padding: EdgeInsets.fromLTRB(20, 12, 20, 20 + bottomInset),
      child: SafeArea(
        top: false,
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Center(
                child: Container(
                  width: 40,
                  height: 4,
                  decoration: BoxDecoration(
                    color: mutedColor.withOpacity(0.35),
                    borderRadius: BorderRadius.circular(999),
                  ),
                ),
              ),
              const SizedBox(height: 14),
              Row(
                children: [
                  PillBackButton(
                    onPressed: () => Navigator.of(context).pop(),
                  ),
                  const SizedBox(width: 10),
                  Container(
                    width: 44,
                    height: 44,
                    decoration: BoxDecoration(
                      gradient: const LinearGradient(
                        colors: [_skyBlue, _deepBlue],
                      ),
                      borderRadius: BorderRadius.circular(14),
                    ),
                    child: const Icon(
                      Icons.workspace_premium_rounded,
                      color: Colors.white,
                      size: 24,
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          widget.isAm ? 'የ1-ዓመት Pro ጥቅሞች' : '1-Year Pro Benefits',
                          style: TextStyle(
                            fontSize: 19,
                            fontWeight: FontWeight.w800,
                            color: textColor,
                            letterSpacing: -0.3,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          widget.isAm
                              ? '199 ETB / ዓመት • በChapa Testnet'
                              : '199 ETB / yr • Powered by Chapa Testnet',
                          style: TextStyle(
                            fontSize: 12.5,
                            fontWeight: FontWeight.w700,
                            color: _deepBlue,
                            fontFeatures: GuzoPinTheme.tabularNums,
                          ),
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    onPressed: () => Navigator.of(context).pop(),
                    icon: Icon(Icons.close_rounded, color: mutedColor),
                  ),
                ],
              ),
              const SizedBox(height: 14),
              Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: cardBg,
                  borderRadius: BorderRadius.circular(18),
                  border: Border.all(color: borderColor),
                ),
                child: Column(
                  children: [
                    for (int i = 0; i < features.length; i++) ...[
                      Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Container(
                            width: 34,
                            height: 34,
                            decoration: BoxDecoration(
                              color: features[i].color.withOpacity(0.12),
                              borderRadius: BorderRadius.circular(10),
                            ),
                            child: Icon(
                              features[i].icon,
                              size: 18,
                              color: features[i].color,
                            ),
                          ),
                          const SizedBox(width: 11),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  features[i].title,
                                  style: TextStyle(
                                    fontSize: 13.5,
                                    fontWeight: FontWeight.w700,
                                    color: textColor,
                                  ),
                                ),
                                const SizedBox(height: 2),
                                Text(
                                  features[i].subtitle,
                                  style: TextStyle(
                                    fontSize: 12,
                                    color: mutedColor,
                                    height: 1.35,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                      if (i < features.length - 1) ...[
                        const SizedBox(height: 10),
                        Divider(height: 1, color: borderColor),
                        const SizedBox(height: 10),
                      ],
                    ],
                  ],
                ),
              ),
              if (widget.showPhoneInput) ...[
                const SizedBox(height: 14),
                TextField(
                  controller: _phoneCtrl,
                  keyboardType: TextInputType.phone,
                  onChanged: (_) {
                    if (_phoneError != null) {
                      setState(() => _phoneError = null);
                    }
                  },
                  decoration: InputDecoration(
                    labelText: widget.isAm
                        ? 'የኢትዮጵያ ስልክ ቁጥር (Chapa Testnet)'
                        : 'Ethiopian Mobile (Chapa Testnet)',
                    hintText: '0900123456',
                    prefixIcon: const Icon(Icons.phone_android_rounded, size: 19),
                    errorText: _phoneError,
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(14),
                    ),
                  ),
                ),
              ],
              const SizedBox(height: 16),
              ElevatedButton(
                onPressed: _submit,
                style: ElevatedButton.styleFrom(
                  backgroundColor: _deepBlue,
                  foregroundColor: Colors.white,
                  elevation: 0,
                  padding: const EdgeInsets.symmetric(vertical: 15),
                  shape: const StadiumBorder(),
                ),
                child: Text(
                  ctaLabel,
                  style: const TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
