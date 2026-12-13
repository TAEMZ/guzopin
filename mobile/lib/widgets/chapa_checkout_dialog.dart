import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';

import '../models/guzopin_models.dart';
import '../services/api_client.dart';

/// Launches a Chapa checkout session and automatically verifies payment when
/// the user returns from the browser (with a manual fallback button).
Future<SubscriptionVerifyResult?> runChapaCheckoutFlow({
  required BuildContext context,
  required GuzoPinApiClient apiClient,
  required SubscriptionCheckoutResult checkout,
  Color accentColor = const Color(0xFF2563EB),
}) async {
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
              backgroundColor: accentColor,
              foregroundColor: Colors.white,
            ),
            child: const Text('Confirm Testnet Payment'),
          ),
        ],
      ),
    );
    if (confirmed != true) return null;
    return apiClient.verifyProSubscription(checkout.txRef);
  }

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
  if (!context.mounted) return null;

  return showDialog<SubscriptionVerifyResult?>(
    context: context,
    barrierDismissible: false,
    builder: (ctx) => _ChapaAutoVerifyDialog(
      apiClient: apiClient,
      checkout: checkout,
      accentColor: accentColor,
    ),
  );
}

class _ChapaAutoVerifyDialog extends StatefulWidget {
  const _ChapaAutoVerifyDialog({
    required this.apiClient,
    required this.checkout,
    required this.accentColor,
  });

  final GuzoPinApiClient apiClient;
  final SubscriptionCheckoutResult checkout;
  final Color accentColor;

  @override
  State<_ChapaAutoVerifyDialog> createState() => _ChapaAutoVerifyDialogState();
}

class _ChapaAutoVerifyDialogState extends State<_ChapaAutoVerifyDialog>
    with WidgetsBindingObserver {
  bool _checking = false;
  String? _statusMessage;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _verifyNow(auto: true);
    }
  }

  Future<void> _verifyNow({bool auto = false}) async {
    if (_checking || !mounted) return;
    setState(() {
      _checking = true;
      _statusMessage =
          auto ? 'Checking payment status...' : 'Verifying payment...';
    });
    try {
      final res =
          await widget.apiClient.verifyProSubscription(widget.checkout.txRef);
      if (!mounted) return;
      if (res.verified) {
        Navigator.of(context).pop(res);
        return;
      }
      setState(() {
        _checking = false;
        _statusMessage = 'Payment still pending. Tap Verify once paid.';
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _checking = false;
        _statusMessage = auto
            ? 'Payment not completed yet. Complete in browser or tap Verify.'
            : e.message;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _checking = false;
        _statusMessage = 'Could not reach server. Tap Verify to retry.';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Complete Chapa Testnet Payment'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Finish the ${widget.checkout.amountEtb} ETB payment in your browser. GuzoPin will verify automatically when you return.\n\nRef: ${widget.checkout.txRef}',
          ),
          if (_checking || _statusMessage != null) ...[
            const SizedBox(height: 12),
            Row(
              children: [
                if (_checking) ...[
                  const SizedBox(
                    width: 16,
                    height: 16,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  ),
                  const SizedBox(width: 8),
                ],
                Expanded(
                  child: Text(
                    _statusMessage ?? '',
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                ),
              ],
            ),
          ],
        ],
      ),
      actions: [
        TextButton(
          onPressed: _checking ? null : () => Navigator.of(context).pop(null),
          child: const Text('Cancel'),
        ),
        TextButton(
          onPressed: () async {
            await Clipboard.setData(
              ClipboardData(text: widget.checkout.checkoutUrl),
            );
            if (mounted) {
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(content: Text('Checkout URL copied')),
              );
            }
          },
          child: const Text('Copy URL'),
        ),
        ElevatedButton(
          onPressed: _checking ? null : () => _verifyNow(),
          style: ElevatedButton.styleFrom(
            backgroundColor: widget.accentColor,
            foregroundColor: Colors.white,
          ),
          child: const Text("I've Paid — Verify"),
        ),
      ],
    );
  }
}
