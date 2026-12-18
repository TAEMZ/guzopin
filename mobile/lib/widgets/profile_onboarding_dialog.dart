import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';

import '../l10n/app_strings.dart';
import '../models/ethiopian_cities.dart';
import '../models/guzopin_models.dart';
import '../services/api_client.dart';
import '../services/apk_updater.dart';
import '../storage/local_cache.dart';
import '../theme/guzopin_theme.dart';
import 'chapa_checkout_dialog.dart';
import 'pill_back_button.dart';
import 'pro_benefits_sheet.dart';
import 'user_avatar.dart';

class ProfileOnboardingDialog extends StatefulWidget {
  final GuzoPinApiClient apiClient;
  final void Function(PublicUser? user) onAuthChanged;
  final double? gpsLat;
  final double? gpsLng;
  final AppLang lang;
  final ThemeMode themeMode;
  final bool ethCalendarEnabled;
  final ValueChanged<AppLang>? onLangChanged;
  final ValueChanged<ThemeMode>? onThemeModeChanged;
  final ValueChanged<bool>? onEthCalendarChanged;
  final ValueChanged<String>? onCityChanged;
  final String? currentCityName;
  final String? inspectUsername;
  final ValueChanged<PinModel>? onSelectPin;
  final VoidCallback? onOpenChat;
  final ApkUpdater? apkUpdater;

  const ProfileOnboardingDialog({
    super.key,
    required this.apiClient,
    required this.onAuthChanged,
    this.gpsLat,
    this.gpsLng,
    this.lang = AppLang.en,
    this.themeMode = ThemeMode.light,
    this.ethCalendarEnabled = true,
    this.onLangChanged,
    this.onThemeModeChanged,
    this.onEthCalendarChanged,
    this.onCityChanged,
    this.currentCityName,
    this.inspectUsername,
    this.onSelectPin,
    this.onOpenChat,
    this.apkUpdater,
  });

  @override
  State<ProfileOnboardingDialog> createState() =>
      _ProfileOnboardingDialogState();
}

class _ProfileOnboardingDialogState extends State<ProfileOnboardingDialog> {
  static const int currentVersionCode = 66;
  static const String currentVersionName = '2.1.36';

  // Lighter blue palette tokens
  static const Color _skyBlue = Color(0xFF60A5FA);
  static const Color _brightBlue = Color(0xFF3B82F6);
  static const Color _deepBlue = Color(0xFF2563EB);
  static const Color _iceBlue = Color(0xFF93C5FD);

  late final TextEditingController _usernameCtrl;
  late final TextEditingController _passphraseCtrl;
  late final TextEditingController _baseUrlCtrl;
  late String _selectedCity;
  late final ApkUpdater _apkUpdater;
  late AppLang _lang;
  late ThemeMode _themeMode;
  late bool _ethCalendarEnabled;
  bool _loading = false;
  bool _upgradingPro = false;
  bool _obscurePassphrase = true;
  bool _downloadingApk = false;
  double? _downloadProgress;
  String? _downloadLabel;
  String? _error;
  PublicUser? _profile;
  List<PinModel> _recentPins = const [];
  bool _updateCheckFailed = false;
  String? _updateStatus;
  AppReleaseInfo? _latestRelease;

  @override
  void initState() {
    super.initState();
    _apkUpdater = widget.apkUpdater ?? ApkUpdater();
    _lang = widget.lang;
    _themeMode = widget.themeMode;
    _ethCalendarEnabled = widget.ethCalendarEnabled;

    final creds = widget.apiClient.cache.getAuthCredentials();
    final rawDefaultCity = widget.currentCityName ??
        ((creds.username == null &&
                widget.gpsLat != null &&
                widget.gpsLng != null)
            ? findNearestCity(widget.gpsLat!, widget.gpsLng!).name
            : creds.city);
    final matchedCity = ethiopianCities.firstWhere(
      (c) => c.name.toLowerCase() == rawDefaultCity.trim().toLowerCase(),
      orElse: () => ethiopianCities.first,
    );
    _selectedCity = matchedCity.name;

    _usernameCtrl = TextEditingController(text: creds.username ?? '');
    _passphraseCtrl = TextEditingController();
    _baseUrlCtrl = TextEditingController(
      text: widget.apiClient.cache.getApiBaseUrl(),
    );
    final targetUser = widget.inspectUsername?.trim().isNotEmpty == true
        ? widget.inspectUsername!.trim()
        : creds.username;
    if (widget.inspectUsername == null) {
      _profile = widget.apiClient.cache.getCachedUser();
    }
    if (targetUser != null && targetUser.isNotEmpty) {
      _loadProfile(targetUser);
    }
  }

  Future<void> _loadProfile(String username) async {
    try {
      final profileResp = await widget.apiClient.fetchUserProfile(username);
      if (mounted) {
        setState(() {
          _profile = profileResp.user;
          _recentPins = widget.inspectUsername != null
              ? profileResp.recentPins.take(3).toList()
              : profileResp.recentPins;
        });
      }
    } catch (_) {
      // Offline or profile not yet synced
    }
  }

  @override
  void dispose() {
    _usernameCtrl.dispose();
    _passphraseCtrl.dispose();
    _baseUrlCtrl.dispose();
    super.dispose();
  }

  Future<void> _saveSettingsOnly() async {
    await widget.apiClient.cache.setApiBaseUrl(_baseUrlCtrl.text);
    final creds = widget.apiClient.cache.getAuthCredentials();
    if (creds.username != null &&
        creds.username!.isNotEmpty &&
        creds.deviceToken != null) {
      await widget.apiClient.cache.saveAuthCredentials(
        username: creds.username!,
        city: _selectedCity,
        deviceToken: creds.deviceToken!,
      );
    }
    widget.onCityChanged?.call(_selectedCity);
    if (mounted) {
      Navigator.of(context).pop();
    }
  }

  Future<void> _submitClaim() async {
    final username = _usernameCtrl.text.trim().replaceFirst('@', '');
    final passphrase = _passphraseCtrl.text.trim();
    final city = _selectedCity.trim().isEmpty ? 'Addis Ababa' : _selectedCity;
    if (username.length < 3) {
      setState(() => _error = 'Pick a @username with at least 3 characters.');
      return;
    }
    if (passphrase.isNotEmpty && passphrase.length < 4) {
      setState(() => _error = AppStrings.of(_lang).passphraseTooShort);
      return;
    }

    setState(() {
      _loading = true;
      _error = null;
    });

    try {
      await widget.apiClient.cache.setApiBaseUrl(_baseUrlCtrl.text);
      final existingToken =
          widget.apiClient.cache.getAuthCredentials().deviceToken;
      final result = await widget.apiClient.quickAuth(
        username: username,
        city: city,
        lat: widget.gpsLat,
        lng: widget.gpsLng,
        deviceToken: existingToken,
        passphrase: passphrase.isEmpty ? null : passphrase,
      );
      widget.onCityChanged?.call(city);
      widget.onAuthChanged(result.user);
      if (mounted) Navigator.of(context).pop();
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } catch (e) {
      setState(() => _error = 'Network error: $e');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _signOut() async {
    await widget.apiClient.cache.clearAuth();
    widget.onAuthChanged(null);
    if (mounted) Navigator.of(context).pop();
  }

  Future<void> _upgradeToPro() async {
    if (_upgradingPro) return;
    final phoneNumber = await showProBenefitsSheet(
      context: context,
      isAm: _lang == AppLang.am,
      showPhoneInput: true,
      initialPhone: '0900123456',
    );
    if (phoneNumber == null || !mounted) return;

    setState(() {
      _upgradingPro = true;
      _error = null;
    });
    try {
      final checkout = await widget.apiClient.startProCheckout(
        phoneNumber: phoneNumber.isEmpty ? null : phoneNumber,
      );
      if (!mounted) return;
      final res = await runChapaCheckoutFlow(
        context: context,
        apiClient: widget.apiClient,
        checkout: checkout,
        accentColor: _deepBlue,
      );
      if (mounted && res != null && res.verified) {
        setState(() => _profile = res.user);
        widget.onAuthChanged(res.user);
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('1-Year Pro unlocked! +25 Trust Boost applied.'),
          ),
        );
      }
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } catch (e) {
      if (mounted) setState(() => _error = 'Checkout failed: $e');
    } finally {
      if (mounted) setState(() => _upgradingPro = false);
    }
  }

  Future<void> _checkApkUpdate() async {
    setState(() {
      _updateStatus = '...';
      _updateCheckFailed = false;
      _latestRelease = null;
      _error = null;
    });
    try {
      await widget.apiClient.cache.setApiBaseUrl(_baseUrlCtrl.text);
      final info = await widget.apiClient.getLatestAppRelease();
      if (mounted) {
        setState(() {
          _latestRelease = info;
          _updateCheckFailed = false;
          if (info.versionCode > currentVersionCode) {
            _updateStatus =
                'Update available: v${info.version} (${info.buildDate})';
          } else {
            _updateStatus = 'Latest up to date (v$currentVersionName)';
          }
        });
      }
    } on TimeoutException {
      if (mounted) {
        setState(() {
          _updateCheckFailed = true;
          _updateStatus = 'Update check timed out.';
        });
      }
    } on SocketException catch (e) {
      if (mounted) {
        final detail = e.osError?.message ?? e.message;
        setState(() {
          _updateCheckFailed = true;
          _updateStatus = 'Network/DNS error: $detail';
        });
      }
    } on HandshakeException catch (e) {
      if (mounted) {
        setState(() {
          _updateCheckFailed = true;
          _updateStatus = 'TLS/SSL error: ${e.message}';
        });
      }
    } on ApiException catch (e) {
      if (mounted) {
        setState(() {
          _updateCheckFailed = true;
          _updateStatus = 'HTTP ${e.statusCode}: ${e.message}';
        });
      }
    } on FormatException catch (e) {
      if (mounted) {
        setState(() {
          _updateCheckFailed = true;
          _updateStatus = 'Invalid response: ${e.message}';
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _updateCheckFailed = true;
          _updateStatus = 'Update check failed: $e';
        });
      }
    }
  }

  Future<void> _downloadAndInstallApk(AppReleaseInfo info) async {
    if (_downloadingApk) return;

    setState(() {
      _downloadingApk = true;
      _downloadProgress = null;
      _downloadLabel = 'Downloading...';
      _error = null;
    });

    try {
      await widget.apiClient.cache.setApiBaseUrl(_baseUrlCtrl.text);
      await _apkUpdater.downloadAndInstall(
        apiBaseUrl: widget.apiClient.baseUrl,
        downloadUrl: info.downloadUrl,
        onProgress: (received, total) {
          if (!mounted) return;
          if (total != null && total > 0) {
            final ratio = (received / total).clamp(0.0, 1.0);
            final pct = (ratio * 100).round();
            setState(() {
              _downloadProgress = ratio;
              _downloadLabel = 'Downloading... $pct%';
            });
          } else {
            final kb = (received / 1024).round();
            setState(() {
              _downloadProgress = null;
              _downloadLabel = 'Downloading... $kb KB';
            });
          }
        },
      );
      if (mounted) {
        setState(() {
          _downloadingApk = false;
          _downloadProgress = null;
          _downloadLabel = null;
          _updateStatus = 'Installer opened. Tap Install to finish.';
        });
      }
    } on ApkUpdateException catch (e) {
      if (mounted) {
        setState(() {
          _downloadingApk = false;
          _downloadProgress = null;
          _downloadLabel = null;
          _error = e.message;
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _downloadingApk = false;
          _downloadProgress = null;
          _downloadLabel = null;
          _error = 'Update failed: $e';
        });
      }
    }
  }

  Future<void> _openCityPicker(bool isDark) async {
    final picked = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      backgroundColor: isDark ? const Color(0xFF141B26) : Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(22)),
      ),
      builder: (ctx) {
        final textColor =
            isDark ? GuzoPinColors.nightText : GuzoPinColors.asphaltInk;
        final mutedColor =
            isDark ? GuzoPinColors.nightMuted : GuzoPinColors.mutedInk;
        return DraggableScrollableSheet(
          expand: false,
          initialChildSize: 0.65,
          maxChildSize: 0.85,
          minChildSize: 0.4,
          builder: (_, controller) {
            return Column(
              children: [
                const SizedBox(height: 10),
                Container(
                  width: 38,
                  height: 4,
                  decoration: BoxDecoration(
                    color: mutedColor.withOpacity(0.4),
                    borderRadius: BorderRadius.circular(2),
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(18, 14, 14, 8),
                  child: Row(
                    children: [
                      const Icon(Icons.location_city_rounded,
                          color: _skyBlue, size: 20),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          _lang == AppLang.am ? 'ከተማ ይምረጡ' : 'Home City',
                          style: TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.w800,
                            color: textColor,
                          ),
                        ),
                      ),
                      if (widget.gpsLat != null && widget.gpsLng != null)
                        TextButton.icon(
                          onPressed: () {
                            final nearest = findNearestCity(
                              widget.gpsLat!,
                              widget.gpsLng!,
                            );
                            Navigator.of(ctx).pop(nearest.name);
                          },
                          icon: const Icon(Icons.my_location,
                              size: 16, color: _skyBlue),
                          label: const Text(
                            'GPS',
                            style: TextStyle(
                              color: _skyBlue,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
                const Divider(height: 1),
                Expanded(
                  child: ListView.builder(
                    controller: controller,
                    itemCount: ethiopianCities.length,
                    itemBuilder: (_, idx) {
                      final c = ethiopianCities[idx];
                      final selected =
                          c.name.toLowerCase() == _selectedCity.toLowerCase();
                      return ListTile(
                        leading: Icon(
                          selected
                              ? Icons.radio_button_checked
                              : Icons.radio_button_off,
                          color: selected ? _brightBlue : mutedColor,
                          size: 20,
                        ),
                        title: Text(
                          c.localizedName(_lang),
                          style: TextStyle(
                            fontWeight:
                                selected ? FontWeight.w700 : FontWeight.w500,
                            color: selected ? _skyBlue : textColor,
                          ),
                        ),
                        onTap: () => Navigator.of(ctx).pop(c.name),
                      );
                    },
                  ),
                ),
              ],
            );
          },
        );
      },
    );

    if (picked != null && mounted) {
      setState(() => _selectedCity = picked);
    }
  }

  Future<void> _openLanguagePicker(bool isDark) async {
    final picked = await showModalBottomSheet<AppLang>(
      context: context,
      backgroundColor: isDark ? const Color(0xFF141B26) : Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(22)),
      ),
      builder: (ctx) {
        final textColor =
            isDark ? GuzoPinColors.nightText : GuzoPinColors.asphaltInk;
        return SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(18, 16, 18, 16),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  AppStrings.of(_lang).languageLabel,
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w800,
                    color: textColor,
                  ),
                ),
                const SizedBox(height: 10),
                ListTile(
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
                  leading: const Icon(Icons.language_rounded, color: _skyBlue),
                  title: Text('English', style: TextStyle(color: textColor)),
                  trailing: _lang == AppLang.en
                      ? const Icon(Icons.check_circle, color: _brightBlue)
                      : null,
                  onTap: () => Navigator.of(ctx).pop(AppLang.en),
                ),
                ListTile(
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
                  leading: const Icon(Icons.translate_rounded, color: _skyBlue),
                  title: Text('አማርኛ', style: TextStyle(color: textColor)),
                  trailing: _lang == AppLang.am
                      ? const Icon(Icons.check_circle, color: _brightBlue)
                      : null,
                  onTap: () => Navigator.of(ctx).pop(AppLang.am),
                ),
              ],
            ),
          ),
        );
      },
    );
    if (picked != null && mounted) {
      setState(() => _lang = picked);
      widget.onLangChanged?.call(picked);
    }
  }

  Future<void> _openApiUrlEditor(bool isDark) async {
    final tempCtrl = TextEditingController(text: _baseUrlCtrl.text);
    final updated = await showDialog<String>(
      context: context,
      builder: (ctx) {
        final bg = isDark ? const Color(0xFF161D28) : Colors.white;
        final textColor =
            isDark ? GuzoPinColors.nightText : GuzoPinColors.asphaltInk;
        return AlertDialog(
          backgroundColor: bg,
          shape:
              RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
          title: Text(
            'API Base URL',
            style: TextStyle(
              fontWeight: FontWeight.w800,
              fontSize: 16,
              color: textColor,
            ),
          ),
          content: TextField(
            controller: tempCtrl,
            keyboardType: TextInputType.url,
            decoration: const InputDecoration(
              hintText: LocalCache.defaultApiBaseUrl,
            ),
          ),
          actions: [
            TextButton(
              onPressed: () =>
                  tempCtrl.text = LocalCache.defaultApiBaseUrl,
              child: const Text('Default', style: TextStyle(color: _skyBlue)),
            ),
            TextButton(
              onPressed: () => Navigator.of(ctx).pop(),
              child: const Text('Cancel'),
            ),
            ElevatedButton(
              style: ElevatedButton.styleFrom(
                backgroundColor: _brightBlue,
                foregroundColor: Colors.white,
              ),
              onPressed: () => Navigator.of(ctx).pop(tempCtrl.text.trim()),
              child: const Text('Apply'),
            ),
          ],
        );
      },
    );
    tempCtrl.dispose();
    if (updated != null && updated.isNotEmpty && mounted) {
      setState(() => _baseUrlCtrl.text = updated);
    }
  }

  String _localizedCityLabel() {
    final match = ethiopianCities.firstWhere(
      (c) => c.name.toLowerCase() == _selectedCity.toLowerCase(),
      orElse: () => ethiopianCities.first,
    );
    return match.localizedName(_lang);
  }

  @override
  Widget build(BuildContext context) {
    final strings = AppStrings.of(_lang);
    final creds = widget.apiClient.cache.getAuthCredentials();
    final isInspecting =
        widget.inspectUsername != null && widget.inspectUsername!.trim().isNotEmpty;
    final displayHandle =
        isInspecting ? widget.inspectUsername!.trim() : creds.username;
    final isSignedIn =
        isInspecting || (creds.username != null && creds.username!.isNotEmpty);
    final isDark = Theme.of(context).brightness == Brightness.dark;

    final dialogBg =
        isDark ? const Color(0xFF0E131B) : const Color(0xFFF3F7FC);
    final cardBg = isDark ? const Color(0xFF161D28) : Colors.white;
    final borderColor =
        isDark ? const Color(0xFF253247) : const Color(0xFFDCE7F5);
    final dividerColor =
        isDark ? const Color(0xFF212C3D) : const Color(0xFFE8EFF8);
    final textColor =
        isDark ? GuzoPinColors.nightText : GuzoPinColors.asphaltInk;
    final mutedColor =
        isDark ? GuzoPinColors.nightMuted : GuzoPinColors.mutedInk;
    final accentBlue = isDark ? _skyBlue : _deepBlue;

    return Dialog(
      backgroundColor: dialogBg,
      clipBehavior: Clip.antiAlias,
      insetPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 18),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(24),
        side: BorderSide(color: borderColor, width: 1),
      ),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // Sleek Hero Header Card matching Web & Reference
            Padding(
              padding: const EdgeInsets.fromLTRB(14, 14, 14, 10),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    children: [
                      PillBackButton(
                        onPressed: () => Navigator.of(context).pop(),
                      ),
                      const SizedBox(width: 10),
                      UserAvatar(
                        username: _profile?.username ??
                            widget.apiClient.cache
                                .getAuthCredentials()
                                .username ??
                            'Guzo',
                        size: 28,
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Text(
                          isSignedIn ? '@$displayHandle' : strings.claimUser,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.w800,
                            color: textColor,
                          ),
                        ),
                      ),
                      IconButton(
                        onPressed: () => Navigator.of(context).pop(),
                        icon: Icon(
                          Icons.close_rounded,
                          color: mutedColor,
                          size: 20,
                        ),
                        visualDensity: VisualDensity.compact,
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Container(
                    decoration: BoxDecoration(
                      color: cardBg,
                      borderRadius: BorderRadius.circular(18),
                      border: Border.all(color: borderColor),
                    ),
                    child: ClipRRect(
                      borderRadius: BorderRadius.circular(18),
                      child: Stack(
                        children: [
                          Positioned.fill(
                            child: Opacity(
                              opacity: isDark ? 0.24 : 0.08,
                              child: Image.asset(
                                'assets/transport/highway_bg.jpg',
                                fit: BoxFit.cover,
                                errorBuilder: (_, __, ___) =>
                                    const SizedBox.shrink(),
                              ),
                            ),
                          ),
                          Positioned.fill(
                            child: DecoratedBox(
                              decoration: BoxDecoration(
                                gradient: LinearGradient(
                                  begin: Alignment.centerLeft,
                                  end: Alignment.centerRight,
                                  colors: [
                                    cardBg.withOpacity(0.96),
                                    cardBg.withOpacity(0.65),
                                    Colors.transparent,
                                  ],
                                ),
                              ),
                            ),
                          ),
                          Padding(
                            padding: const EdgeInsets.all(14),
                            child: Row(
                              children: [
                                Stack(
                                  clipBehavior: Clip.none,
                                  children: [
                                    UserAvatar(
                                      username: _profile?.username ??
                                          widget.apiClient.cache
                                              .getAuthCredentials()
                                              .username ??
                                          'Guzo',
                                      size: 60,
                                    ),
                                    Positioned(
                                      right: 0,
                                      bottom: 0,
                                      child: Container(
                                        width: 14,
                                        height: 14,
                                        decoration: BoxDecoration(
                                          shape: BoxShape.circle,
                                          color: const Color(0xFF22C55E),
                                          border: Border.all(
                                            color: cardBg,
                                            width: 2,
                                          ),
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(width: 14),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        isSignedIn
                                            ? (displayHandle ?? strings.claimUser)
                                            : strings.claimUser,
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: TextStyle(
                                          fontSize: 17,
                                          fontWeight: FontWeight.w800,
                                          color: textColor,
                                        ),
                                      ),
                                      const SizedBox(height: 2),
                                      Row(
                                        children: [
                                          Icon(
                                            Icons.location_on_outlined,
                                            size: 13,
                                            color: mutedColor,
                                          ),
                                          const SizedBox(width: 3),
                                          Expanded(
                                            child: Text(
                                              _localizedCityLabel(),
                                              maxLines: 1,
                                              overflow: TextOverflow.ellipsis,
                                              style: TextStyle(
                                                fontSize: 12,
                                                color: mutedColor,
                                              ),
                                            ),
                                          ),
                                        ],
                                      ),
                                      const SizedBox(height: 8),
                                      Wrap(
                                        spacing: 6,
                                        runSpacing: 4,
                                        children: [
                                          Container(
                                            padding: const EdgeInsets.symmetric(
                                              horizontal: 9,
                                              vertical: 3,
                                            ),
                                            decoration: BoxDecoration(
                                              color: const Color(0xFFF59E0B)
                                                  .withOpacity(0.14),
                                              borderRadius:
                                                  BorderRadius.circular(999),
                                              border: Border.all(
                                                color: const Color(0xFFF59E0B)
                                                    .withOpacity(0.35),
                                              ),
                                            ),
                                            child: Row(
                                              mainAxisSize: MainAxisSize.min,
                                              children: [
                                                const Icon(
                                                  Icons.workspace_premium,
                                                  size: 12,
                                                  color: Color(0xFFF59E0B),
                                                ),
                                                const SizedBox(width: 4),
                                                Text(
                                                  _profile?.tier.label ??
                                                      'Commuter',
                                                  style: const TextStyle(
                                                    fontSize: 11,
                                                    fontWeight: FontWeight.w700,
                                                    color: Color(0xFFF59E0B),
                                                  ),
                                                ),
                                              ],
                                            ),
                                          ),
                                          Container(
                                            padding: const EdgeInsets.symmetric(
                                              horizontal: 9,
                                              vertical: 3,
                                            ),
                                            decoration: BoxDecoration(
                                              color: isDark
                                                  ? Colors.white
                                                      .withOpacity(0.06)
                                                  : Colors.black
                                                      .withOpacity(0.04),
                                              borderRadius:
                                                  BorderRadius.circular(999),
                                              border: Border.all(
                                                color: borderColor,
                                              ),
                                            ),
                                            child: Text(
                                              'Trust ${_profile?.trustScore ?? 50}',
                                              style: TextStyle(
                                                fontSize: 11,
                                                fontWeight: FontWeight.w600,
                                                color: mutedColor,
                                                fontFeatures:
                                                    GuzoPinTheme.tabularNums,
                                              ),
                                            ),
                                          ),
                                        ],
                                      ),
                                    ],
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),

            // Inline Stats Strip (no pills, clean vertical dividers)
            if (isSignedIn) ...[
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 4, 16, 14),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    _InlineStatItem(
                      icon: Icons.groups_2_outlined,
                      label: _profile?.tier.label ?? 'New Commuter',
                      textColor: textColor,
                      mutedColor: mutedColor,
                    ),
                    _VerticalStatDivider(color: borderColor),
                    _InlineStatItem(
                      icon: Icons.location_on_outlined,
                      label: '${_profile?.stats.pinsCreated ?? 0} pins',
                      textColor: textColor,
                      mutedColor: mutedColor,
                    ),
                    _VerticalStatDivider(color: borderColor),
                    _InlineStatItem(
                      icon: Icons.favorite_border_rounded,
                      label: '${_profile?.stats.likesReceived ?? 0} likes',
                      textColor: textColor,
                      mutedColor: mutedColor,
                    ),
                  ],
                ),
              ),
              // Plan & Points Card
              Padding(
                padding: const EdgeInsets.fromLTRB(14, 0, 14, 12),
                child: Builder(
                  builder: (context) {
                    final isProActive = _profile?.plan == UserPlan.pro &&
                        (_profile?.proExpiresAt == null ||
                            _profile!.proExpiresAt!
                                .isAfter(DateTime.now().toUtc()));
                    return Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: cardBg,
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(
                          color: isProActive ? _brightBlue : borderColor,
                          width: isProActive ? 1.4 : 1,
                        ),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Row(
                            children: [
                              Icon(
                                isProActive
                                    ? Icons.workspace_premium_rounded
                                    : Icons.timelapse_rounded,
                                size: 18,
                                color: _deepBlue,
                              ),
                              const SizedBox(width: 8),
                              Expanded(
                                child: Text(
                                  isProActive
                                      ? '1-Year Pro • Premium'
                                      : (_profile?.plan.label ??
                                          'Free 14d Trial'),
                                  style: TextStyle(
                                    fontSize: 13.5,
                                    fontWeight: FontWeight.w800,
                                    color: isProActive ? _deepBlue : textColor,
                                  ),
                                ),
                              ),
                              if (isProActive) ...[
                                Container(
                                  margin: const EdgeInsets.only(right: 8),
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 8,
                                    vertical: 3,
                                  ),
                                  decoration: BoxDecoration(
                                    color: _brightBlue.withOpacity(0.12),
                                    borderRadius: BorderRadius.circular(999),
                                  ),
                                  child: const Text(
                                    '+25 Trust Boost',
                                    style: TextStyle(
                                      fontSize: 11,
                                      fontWeight: FontWeight.w800,
                                      color: _deepBlue,
                                    ),
                                  ),
                                ),
                              ],
                              Text(
                                '${_profile?.points ?? 0} pts',
                                style: TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w700,
                                  color: isDark ? _iceBlue : _deepBlue,
                                  fontFeatures: GuzoPinTheme.tabularNums,
                                ),
                              ),
                            ],
                          ),
                          if (!isProActive &&
                              widget.inspectUsername == null) ...[
                            const SizedBox(height: 12),
                            Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 14,
                                vertical: 12,
                              ),
                              decoration: BoxDecoration(
                                gradient: const LinearGradient(
                                  colors: [
                                    Color(0xFF2D2212),
                                    Color(0xFF1C1917),
                                    Color(0xFF171717),
                                  ],
                                ),
                                borderRadius: BorderRadius.circular(14),
                                border: Border.all(
                                  color:
                                      const Color(0xFFF59E0B).withOpacity(0.35),
                                ),
                              ),
                              child: Row(
                                children: [
                                  const Icon(
                                    Icons.workspace_premium,
                                    color: Color(0xFFF59E0B),
                                    size: 24,
                                  ),
                                  const SizedBox(width: 10),
                                  const Expanded(
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          'Unlock Pro Features',
                                          style: TextStyle(
                                            fontSize: 12.5,
                                            fontWeight: FontWeight.w700,
                                            color: Colors.white,
                                          ),
                                        ),
                                        Text(
                                          'Get more from GuzoPin with Pro',
                                          style: TextStyle(
                                            fontSize: 11,
                                            color: Color(0xFFD6D3D1),
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                  ElevatedButton(
                                    onPressed:
                                        _upgradingPro ? null : _upgradeToPro,
                                    style: ElevatedButton.styleFrom(
                                      backgroundColor: Colors.white,
                                      foregroundColor: const Color(0xFF0F172A),
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 12,
                                        vertical: 7,
                                      ),
                                      minimumSize: Size.zero,
                                      tapTargetSize:
                                          MaterialTapTargetSize.shrinkWrap,
                                      shape: const StadiumBorder(),
                                    ),
                                    child: _upgradingPro
                                        ? const SizedBox(
                                            width: 14,
                                            height: 14,
                                            child: CircularProgressIndicator(
                                              strokeWidth: 2,
                                            ),
                                          )
                                        : const Text(
                                            'Upgrade →',
                                            style: TextStyle(
                                              fontSize: 11.5,
                                              fontWeight: FontWeight.w700,
                                            ),
                                          ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ],
                      ),
                    );
                  },
                ),
              ),
              // Post History (recentPins)
              Padding(
                padding: const EdgeInsets.fromLTRB(14, 0, 14, 12),
                child: Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: cardBg,
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: borderColor),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        '${AppStrings.of(_lang).recentPostsTitle} (${_recentPins.length})',
                        style: TextStyle(
                          fontSize: 12.5,
                          fontWeight: FontWeight.w700,
                          color: mutedColor,
                          fontFeatures: GuzoPinTheme.tabularNums,
                        ),
                      ),
                      const SizedBox(height: 8),
                      if (_recentPins.isEmpty)
                        Text(
                          AppStrings.of(_lang).noRecentPosts,
                          style: TextStyle(fontSize: 12, color: mutedColor),
                        )
                      else
                        ConstrainedBox(
                          constraints: const BoxConstraints(maxHeight: 165),
                          child: ListView.separated(
                            shrinkWrap: true,
                            itemCount: _recentPins.length,
                            separatorBuilder: (_, __) => Divider(
                              color: borderColor,
                              height: 10,
                            ),
                            itemBuilder: (ctx, idx) {
                              final p = _recentPins[idx];
                              return InkWell(
                                onTap: widget.onSelectPin == null
                                    ? null
                                    : () {
                                        Navigator.of(context).pop();
                                        widget.onSelectPin!(p);
                                      },
                                child: Padding(
                                  padding:
                                      const EdgeInsets.symmetric(vertical: 4),
                                  child: Row(
                                    children: [
                                      Expanded(
                                        child: Text(
                                          '${p.fromPlace} → ${p.toPlace}',
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                          style: TextStyle(
                                            fontSize: 12.5,
                                            fontWeight: FontWeight.w700,
                                            color: textColor,
                                          ),
                                        ),
                                      ),
                                      const SizedBox(width: 8),
                                      Text(
                                        '${AppStrings.of(_lang).transportLabel(p.transportType)} | ${p.fareLabel}',
                                        style: TextStyle(
                                          fontSize: 11.5,
                                          fontWeight: FontWeight.w600,
                                          color: _brightBlue,
                                          fontFeatures:
                                              GuzoPinTheme.tabularNums,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              );
                            },
                          ),
                        ),
                    ],
                  ),
                ),
              ),
            ] else ...[
              Padding(
                padding: const EdgeInsets.fromLTRB(14, 4, 14, 12),
                child: Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: cardBg,
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(color: borderColor),
                  ),
                  child: Column(
                    children: [
                      TextField(
                        controller: _usernameCtrl,
                        enabled: !_loading,
                        decoration: const InputDecoration(
                          labelText: 'Username',
                          prefixText: '@',
                          hintText: 'abebe_commuter',
                        ),
                      ),
                      const SizedBox(height: 10),
                      TextField(
                        controller: _passphraseCtrl,
                        enabled: !_loading,
                        obscureText: _obscurePassphrase,
                        decoration: InputDecoration(
                          labelText: strings.passphraseLabel,
                          hintText: strings.passphraseHint,
                          suffixIcon: IconButton(
                            onPressed: () {
                              setState(() =>
                                  _obscurePassphrase = !_obscurePassphrase);
                            },
                            icon: Icon(
                              _obscurePassphrase
                                  ? Icons.visibility_off_outlined
                                  : Icons.visibility_outlined,
                              size: 18,
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ],

            if (!isInspecting) ...[
              // Grouped Card 1: Preferences
              Padding(
              padding: const EdgeInsets.symmetric(horizontal: 14),
              child: Container(
                decoration: BoxDecoration(
                  color: cardBg,
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(color: borderColor),
                  boxShadow: isDark
                      ? null
                      : [
                          BoxShadow(
                            color: _brightBlue.withOpacity(0.06),
                            blurRadius: 16,
                            offset: const Offset(0, 6),
                          ),
                        ],
                ),
                child: Column(
                  children: [
                    _SectionHeader(
                      icon: Icons.tune_rounded,
                      title: _lang == AppLang.am ? 'ምርጫዎች' : 'Preferences',
                      subtitle: _lang == AppLang.am
                          ? 'ልምድዎን ያስተካክሉ'
                          : 'Customize your experience',
                      accentColor: accentBlue,
                      textColor: textColor,
                      mutedColor: mutedColor,
                    ),
                    Divider(height: 1, color: dividerColor),
                    _SettingsNavRow(
                      icon: Icons.home_outlined,
                      title: _lang == AppLang.am ? 'ከተማ' : 'Home City',
                      value: _localizedCityLabel(),
                      textColor: textColor,
                      mutedColor: mutedColor,
                      onTap: _loading ? null : () => _openCityPicker(isDark),
                    ),
                    Divider(height: 1, indent: 50, color: dividerColor),
                    _SettingsNavRow(
                      icon: Icons.language_rounded,
                      title: strings.languageLabel,
                      value: _lang == AppLang.en ? 'English' : 'አማርኛ',
                      textColor: textColor,
                      mutedColor: mutedColor,
                      onTap: () => _openLanguagePicker(isDark),
                    ),
                    Divider(height: 1, indent: 50, color: dividerColor),
                    _SettingsSwitchRow(
                      icon: Icons.calendar_today_outlined,
                      title: strings.ethiopianCalendarLabel,
                      value: _ethCalendarEnabled,
                      activeColor: _brightBlue,
                      textColor: textColor,
                      mutedColor: mutedColor,
                      onChanged: (v) {
                        setState(() => _ethCalendarEnabled = v);
                        widget.onEthCalendarChanged?.call(v);
                      },
                    ),
                    Divider(height: 1, indent: 50, color: dividerColor),
                    _SettingsSwitchRow(
                      icon: Icons.dark_mode_outlined,
                      title: strings.darkThemeLabel,
                      value: _themeMode == ThemeMode.dark,
                      activeColor: _brightBlue,
                      textColor: textColor,
                      mutedColor: mutedColor,
                      onChanged: (v) {
                        final next = v ? ThemeMode.dark : ThemeMode.light;
                        setState(() => _themeMode = next);
                        widget.onThemeModeChanged?.call(next);
                      },
                    ),
                    Divider(height: 1, indent: 50, color: dividerColor),
                    _SettingsNavRow(
                      icon: Icons.forum_outlined,
                      title: strings.communityChat,
                      textColor: textColor,
                      mutedColor: mutedColor,
                      onTap: () {
                        Navigator.of(context).pop();
                        widget.onOpenChat?.call();
                      },
                    ),
                  ],
                ),
              ),
            ),

            const SizedBox(height: 12),

            // Grouped Card 2: Application
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 14),
              child: Container(
                decoration: BoxDecoration(
                  color: cardBg,
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(color: borderColor),
                  boxShadow: isDark
                      ? null
                      : [
                          BoxShadow(
                            color: _brightBlue.withOpacity(0.06),
                            blurRadius: 16,
                            offset: const Offset(0, 6),
                          ),
                        ],
                ),
                child: Column(
                  children: [
                    _SectionHeader(
                      icon: Icons.view_in_ar_outlined,
                      title: 'Application',
                      subtitle: 'App configuration',
                      accentColor: accentBlue,
                      textColor: textColor,
                      mutedColor: mutedColor,
                    ),
                    Divider(height: 1, color: dividerColor),
                    _SettingsNavRow(
                      icon: Icons.link_rounded,
                      title: 'API Base URL',
                      subtitle: _baseUrlCtrl.text,
                      textColor: textColor,
                      mutedColor: mutedColor,
                      onTap: _loading ? null : () => _openApiUrlEditor(isDark),
                    ),
                    Divider(height: 1, indent: 50, color: dividerColor),
                    Padding(
                      padding: const EdgeInsets.fromLTRB(16, 12, 14, 14),
                      child: Column(
                        children: [
                          Row(
                            children: [
                              Icon(Icons.sync_rounded,
                                  size: 20, color: mutedColor),
                              const SizedBox(width: 14),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      'App Updates',
                                      style: TextStyle(
                                        fontSize: 14,
                                        fontWeight: FontWeight.w600,
                                        color: textColor,
                                      ),
                                    ),
                                    const SizedBox(height: 2),
                                    Text(
                                      _updateStatus ?? 'v$currentVersionName',
                                      maxLines: 2,
                                      overflow: TextOverflow.ellipsis,
                                      style: TextStyle(
                                        fontSize: 12,
                                        fontWeight: FontWeight.w500,
                                        color: _updateCheckFailed
                                            ? GuzoPinColors.signalCrimson
                                            : mutedColor,
                                        fontFeatures: GuzoPinTheme.tabularNums,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              const SizedBox(width: 10),
                              Material(
                                color: Colors.transparent,
                                child: InkWell(
                                  borderRadius: BorderRadius.circular(20),
                                  onTap:
                                      _downloadingApk ? null : _checkApkUpdate,
                                  child: Ink(
                                    padding: const EdgeInsets.symmetric(
                                      horizontal: 16,
                                      vertical: 8,
                                    ),
                                    decoration: BoxDecoration(
                                      gradient: const LinearGradient(
                                        colors: [_skyBlue, _brightBlue],
                                      ),
                                      borderRadius: BorderRadius.circular(20),
                                    ),
                                    child: const Text(
                                      'Check',
                                      style: TextStyle(
                                        color: Colors.white,
                                        fontSize: 12.5,
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                  ),
                                ),
                              ),
                            ],
                          ),
                          if (_latestRelease != null &&
                              _latestRelease!.available &&
                              _latestRelease!.versionCode >
                                  currentVersionCode) ...[
                            const SizedBox(height: 12),
                            SizedBox(
                              width: double.infinity,
                              child: OutlinedButton.icon(
                                onPressed: _downloadingApk
                                    ? null
                                    : () => _downloadAndInstallApk(
                                        _latestRelease!),
                                icon: const Icon(
                                  Icons.download_for_offline_outlined,
                                  size: 18,
                                ),
                                label: Text(
                                  _downloadingApk
                                      ? (_downloadLabel ?? 'Downloading...')
                                      : 'Download & Install Update',
                                ),
                                style: OutlinedButton.styleFrom(
                                  foregroundColor: accentBlue,
                                  side: BorderSide(color: accentBlue),
                                  shape: RoundedRectangleBorder(
                                    borderRadius: BorderRadius.circular(14),
                                  ),
                                ),
                              ),
                            ),
                            if (_downloadingApk) ...[
                              const SizedBox(height: 8),
                              LinearProgressIndicator(
                                value: _downloadProgress,
                                color: _brightBlue,
                                backgroundColor: borderColor,
                              ),
                            ],
                          ],
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
            ],

            if (_error != null) ...[
              Padding(
                padding: const EdgeInsets.fromLTRB(18, 10, 18, 0),
                child: Text(
                  _error!,
                  style: const TextStyle(
                    color: GuzoPinColors.signalCrimson,
                    fontSize: 13,
                    fontWeight: FontWeight.w500,
                  ),
                ),
              ),
            ],

            // Bottom Action Buttons
            Padding(
              padding: const EdgeInsets.fromLTRB(14, 16, 14, 18),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  if (isSignedIn && !isInspecting) ...[
                    OutlinedButton.icon(
                      onPressed: _loading ? null : _signOut,
                      icon: const Icon(Icons.logout_rounded, size: 18),
                      label: Text(
                        _lang == AppLang.am ? 'ውጣ' : 'Sign Out',
                        style: const TextStyle(fontWeight: FontWeight.w700),
                      ),
                      style: OutlinedButton.styleFrom(
                        foregroundColor: GuzoPinColors.signalCrimson,
                        side: const BorderSide(
                          color: GuzoPinColors.signalCrimson,
                          width: 1.2,
                        ),
                        shape: const StadiumBorder(),
                        padding: const EdgeInsets.symmetric(vertical: 13),
                      ),
                    ),
                    const SizedBox(height: 10),
                  ],
                  Material(
                    color: Colors.transparent,
                    child: InkWell(
                      borderRadius: BorderRadius.circular(28),
                      onTap: _loading
                          ? null
                          : (isSignedIn ? _saveSettingsOnly : _submitClaim),
                      child: Ink(
                        padding: const EdgeInsets.symmetric(vertical: 14),
                        decoration: BoxDecoration(
                          gradient: const LinearGradient(
                            begin: Alignment.centerLeft,
                            end: Alignment.centerRight,
                            colors: [_skyBlue, _deepBlue],
                          ),
                          borderRadius: BorderRadius.circular(28),
                          boxShadow: [
                            BoxShadow(
                              color: _brightBlue.withOpacity(0.32),
                              blurRadius: 14,
                              offset: const Offset(0, 6),
                            ),
                          ],
                        ),
                        child: _loading
                            ? const Center(
                                child: SizedBox(
                                  width: 18,
                                  height: 18,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                    color: Colors.white,
                                  ),
                                ),
                              )
                            : Row(
                                mainAxisAlignment: MainAxisAlignment.center,
                                children: [
                                  Icon(
                                    isSignedIn
                                        ? Icons.check_rounded
                                        : Icons.arrow_forward_rounded,
                                    size: 18,
                                    color: Colors.white,
                                  ),
                                  const SizedBox(width: 8),
                                  Text(
                                    isSignedIn
                                        ? 'Save Settings'
                                        : 'Start Commuting',
                                    style: const TextStyle(
                                      color: Colors.white,
                                      fontSize: 15,
                                      fontWeight: FontWeight.w700,
                                    ),
                                  ),
                                ],
                              ),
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

class _HeroCurveClipper extends CustomClipper<Path> {
  @override
  Path getClip(Size size) {
    final path = Path()
      ..lineTo(0, size.height - 26)
      ..quadraticBezierTo(
        size.width * 0.52,
        size.height + 14,
        size.width,
        size.height - 26,
      )
      ..lineTo(size.width, 0)
      ..close();
    return path;
  }

  @override
  bool shouldReclip(covariant CustomClipper<Path> oldClipper) => false;
}

class _InlineStatItem extends StatelessWidget {
  final IconData icon;
  final String label;
  final Color textColor;
  final Color mutedColor;

  const _InlineStatItem({
    required this.icon,
    required this.label,
    required this.textColor,
    required this.mutedColor,
  });

  @override
  Widget build(BuildContext context) {
    return Flexible(
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 15, color: mutedColor),
          const SizedBox(width: 5),
          Flexible(
            child: Text(
              label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: 12.5,
                fontWeight: FontWeight.w600,
                color: textColor,
                fontFeatures: GuzoPinTheme.tabularNums,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _VerticalStatDivider extends StatelessWidget {
  final Color color;

  const _VerticalStatDivider({required this.color});

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.symmetric(horizontal: 10),
      width: 1,
      height: 16,
      color: color,
    );
  }
}

class _SectionHeader extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;
  final Color accentColor;
  final Color textColor;
  final Color mutedColor;

  const _SectionHeader({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.accentColor,
    required this.textColor,
    required this.mutedColor,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 12),
      child: Row(
        children: [
          Icon(icon, size: 22, color: accentColor),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  style: TextStyle(
                    fontSize: 15.5,
                    fontWeight: FontWeight.w800,
                    color: textColor,
                  ),
                ),
                const SizedBox(height: 1),
                Text(
                  subtitle,
                  style: TextStyle(
                    fontSize: 12,
                    color: mutedColor,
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

class _SettingsNavRow extends StatelessWidget {
  final IconData icon;
  final String title;
  final String? value;
  final String? subtitle;
  final Color textColor;
  final Color mutedColor;
  final VoidCallback? onTap;

  const _SettingsNavRow({
    required this.icon,
    required this.title,
    this.value,
    this.subtitle,
    required this.textColor,
    required this.mutedColor,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 13, 14, 13),
        child: Row(
          children: [
            Icon(icon, size: 20, color: mutedColor),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    style: TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w600,
                      color: textColor,
                    ),
                  ),
                  if (subtitle != null) ...[
                    const SizedBox(height: 2),
                    Text(
                      subtitle!,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontSize: 12,
                        color: mutedColor,
                      ),
                    ),
                  ],
                ],
              ),
            ),
            if (value != null) ...[
              const SizedBox(width: 8),
              Flexible(
                child: Text(
                  value!,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 13.5,
                    fontWeight: FontWeight.w500,
                    color: mutedColor,
                  ),
                ),
              ),
            ],
            const SizedBox(width: 6),
            Icon(Icons.chevron_right_rounded, size: 20, color: mutedColor),
          ],
        ),
      ),
    );
  }
}

class _SettingsSwitchRow extends StatelessWidget {
  final IconData icon;
  final String title;
  final bool value;
  final Color activeColor;
  final Color textColor;
  final Color mutedColor;
  final ValueChanged<bool> onChanged;

  const _SettingsSwitchRow({
    required this.icon,
    required this.title,
    required this.value,
    required this.activeColor,
    required this.textColor,
    required this.mutedColor,
    required this.onChanged,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 6, 10, 6),
      child: Row(
        children: [
          Icon(icon, size: 20, color: mutedColor),
          const SizedBox(width: 14),
          Expanded(
            child: Text(
              title,
              style: TextStyle(
                fontSize: 14,
                fontWeight: FontWeight.w600,
                color: textColor,
              ),
            ),
          ),
          Switch.adaptive(
            value: value,
            activeColor: Colors.white,
            activeTrackColor: activeColor,
            onChanged: onChanged,
          ),
        ],
      ),
    );
  }
}
