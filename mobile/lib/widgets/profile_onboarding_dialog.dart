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
    this.apkUpdater,
  });

  @override
  State<ProfileOnboardingDialog> createState() =>
      _ProfileOnboardingDialogState();
}

class _ProfileOnboardingDialogState extends State<ProfileOnboardingDialog> {
  static const int currentVersionCode = 15;
  static const String currentVersionName = '2.0.13';

  late final TextEditingController _usernameCtrl;
  late final TextEditingController _passphraseCtrl;
  late final TextEditingController _baseUrlCtrl;
  late String _selectedCity;
  late final ApkUpdater _apkUpdater;
  late AppLang _lang;
  late ThemeMode _themeMode;
  late bool _ethCalendarEnabled;
  bool _loading = false;
  bool _obscurePassphrase = true;
  bool _downloadingApk = false;
  double? _downloadProgress;
  String? _downloadLabel;
  String? _error;
  PublicUser? _profile;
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
    if (creds.username != null && creds.username!.isNotEmpty) {
      _loadProfile(creds.username!);
    }
  }

  Future<void> _loadProfile(String username) async {
    try {
      final profile = await widget.apiClient.getUserProfile(username);
      if (mounted) {
        setState(() => _profile = profile);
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
      final existingToken = widget.apiClient.cache.getAuthCredentials().deviceToken;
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
            _updateStatus = 'Update available: v${info.version} (${info.buildDate})';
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

  @override
  Widget build(BuildContext context) {
    final strings = AppStrings.of(_lang);
    final creds = widget.apiClient.cache.getAuthCredentials();
    final isSignedIn = creds.username != null && creds.username!.isNotEmpty;
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final dialogBg = isDark ? GuzoPinColors.nightAsphalt : GuzoPinColors.sunlitChalk;
    final cardBg = isDark ? GuzoPinColors.nightSurface : GuzoPinColors.pureWhite;
    final borderColor = isDark ? GuzoPinColors.nightBorder : GuzoPinColors.borderSlate;
    final textColor = isDark ? GuzoPinColors.nightText : GuzoPinColors.asphaltInk;
    final mutedColor = isDark ? GuzoPinColors.nightMuted : GuzoPinColors.mutedInk;

    return Dialog(
      backgroundColor: dialogBg,
      insetPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 20),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(22),
        side: BorderSide(color: borderColor, width: 1),
      ),
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(18),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // Header
            Row(
              children: [
                Container(
                  width: 40,
                  height: 40,
                  decoration: BoxDecoration(
                    color: GuzoPinColors.minibusCobalt.withOpacity(0.12),
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(
                      color: GuzoPinColors.minibusCobalt.withOpacity(0.28),
                    ),
                  ),
                  child: const Icon(
                    Icons.person_outline_rounded,
                    color: GuzoPinColors.minibusCobalt,
                    size: 22,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        isSignedIn ? '@${creds.username}' : strings.claimUser,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: 17,
                          fontWeight: FontWeight.w800,
                          color: textColor,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        isSignedIn
                            ? '${_selectedCity} · Commuter Profile'
                            : 'Zero-friction commuter handle',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: 12,
                          color: mutedColor,
                        ),
                      ),
                    ],
                  ),
                ),
                IconButton(
                  onPressed: () => Navigator.of(context).pop(),
                  icon: Icon(Icons.close_rounded, color: mutedColor, size: 20),
                  visualDensity: VisualDensity.compact,
                ),
              ],
            ),

            if (_profile != null) ...[
              const SizedBox(height: 12),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
                decoration: BoxDecoration(
                  color: cardBg,
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(color: borderColor),
                ),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          _profile!.tier.label,
                          style: const TextStyle(
                            fontSize: 13.5,
                            fontWeight: FontWeight.w800,
                            color: GuzoPinColors.minibusCobalt,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          '${_profile!.stats.pinsCreated} pins · ${_profile!.stats.likesReceived} likes',
                          style: TextStyle(
                            fontSize: 12,
                            color: mutedColor,
                            fontFeatures: GuzoPinTheme.tabularNums,
                          ),
                        ),
                      ],
                    ),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 5,
                      ),
                      decoration: BoxDecoration(
                        color: GuzoPinColors.anbessaAmber.withOpacity(0.14),
                        borderRadius: BorderRadius.circular(10),
                        border: Border.all(
                          color: GuzoPinColors.anbessaAmber.withOpacity(0.35),
                        ),
                      ),
                      child: Text(
                        'Trust ${_profile!.trustScore}',
                        style: TextStyle(
                          fontWeight: FontWeight.w800,
                          fontSize: 12.5,
                          color: textColor,
                          fontFeatures: GuzoPinTheme.tabularNums,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ],

            const SizedBox(height: 14),

            // Account & City Card
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: cardBg,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: borderColor),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  if (!isSignedIn) ...[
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
                            setState(
                                () => _obscurePassphrase = !_obscurePassphrase);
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
                    const SizedBox(height: 10),
                  ],
                  Row(
                    children: [
                      Expanded(
                        child: DropdownButtonFormField<String>(
                          value: _selectedCity,
                          isExpanded: true,
                          decoration: InputDecoration(
                            labelText: _lang == AppLang.am
                                ? 'ከተማ ይምረጡ'
                                : 'Home City',
                            prefixIcon: const Icon(
                              Icons.location_city_outlined,
                              size: 18,
                            ),
                          ),
                          items: ethiopianCities
                              .map(
                                (c) => DropdownMenuItem<String>(
                                  value: c.name,
                                  child: Text(
                                    c.localizedName(_lang),
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                ),
                              )
                              .toList(),
                          onChanged: _loading
                              ? null
                              : (value) {
                                  if (value == null) return;
                                  setState(() => _selectedCity = value);
                                },
                        ),
                      ),
                      if (widget.gpsLat != null && widget.gpsLng != null) ...[
                        const SizedBox(width: 8),
                        IconButton.filledTonal(
                          tooltip: 'Use GPS City',
                          onPressed: _loading
                              ? null
                              : () {
                                  final nearest = findNearestCity(
                                    widget.gpsLat!,
                                    widget.gpsLng!,
                                  );
                                  setState(() => _selectedCity = nearest.name);
                                },
                          icon: const Icon(Icons.my_location, size: 18),
                        ),
                      ],
                    ],
                  ),
                ],
              ),
            ),

            const SizedBox(height: 12),

            // Preferences Card
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
              decoration: BoxDecoration(
                color: cardBg,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: borderColor),
              ),
              child: Column(
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        strings.languageLabel,
                        style: TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w600,
                          color: textColor,
                        ),
                      ),
                      SegmentedButton<AppLang>(
                        segments: const [
                          ButtonSegment(value: AppLang.en, label: Text('EN')),
                          ButtonSegment(value: AppLang.am, label: Text('አማ')),
                        ],
                        selected: {_lang},
                        onSelectionChanged: (set) {
                          final next = set.first;
                          setState(() => _lang = next);
                          widget.onLangChanged?.call(next);
                        },
                      ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  SwitchListTile.adaptive(
                    contentPadding: EdgeInsets.zero,
                    dense: true,
                    title: Text(
                      strings.ethiopianCalendarLabel,
                      style: TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w600,
                        color: textColor,
                      ),
                    ),
                    value: _ethCalendarEnabled,
                    onChanged: (v) {
                      setState(() => _ethCalendarEnabled = v);
                      widget.onEthCalendarChanged?.call(v);
                    },
                  ),
                  SwitchListTile.adaptive(
                    contentPadding: EdgeInsets.zero,
                    dense: true,
                    title: Text(
                      strings.darkThemeLabel,
                      style: TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w600,
                        color: textColor,
                      ),
                    ),
                    value: _themeMode == ThemeMode.dark,
                    onChanged: (v) {
                      final next = v ? ThemeMode.dark : ThemeMode.light;
                      setState(() => _themeMode = next);
                      widget.onThemeModeChanged?.call(next);
                    },
                  ),
                ],
              ),
            ),

            const SizedBox(height: 12),

            // App & Connection Card
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: cardBg,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: borderColor),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  TextField(
                    controller: _baseUrlCtrl,
                    enabled: !_loading,
                    keyboardType: TextInputType.url,
                    decoration: const InputDecoration(
                      labelText: 'API Base URL',
                      hintText: LocalCache.defaultApiBaseUrl,
                    ),
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      OutlinedButton.icon(
                        onPressed: _downloadingApk ? null : _checkApkUpdate,
                        icon: const Icon(Icons.system_update_outlined, size: 16),
                        label: Text(strings.checkUpdate),
                        style: OutlinedButton.styleFrom(
                          side: BorderSide(color: borderColor),
                          padding: const EdgeInsets.symmetric(
                            horizontal: 12,
                            vertical: 8,
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          _updateStatus ?? 'v$currentVersionName',
                          textAlign: TextAlign.end,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 11.5,
                            fontWeight: FontWeight.w600,
                            color: _updateCheckFailed
                                ? GuzoPinColors.signalCrimson
                                : mutedColor,
                            fontFeatures: GuzoPinTheme.tabularNums,
                          ),
                        ),
                      ),
                    ],
                  ),
                  if (_latestRelease != null &&
                      _latestRelease!.available &&
                      _latestRelease!.versionCode > currentVersionCode) ...[
                    const SizedBox(height: 8),
                    OutlinedButton.icon(
                      onPressed: _downloadingApk
                          ? null
                          : () => _downloadAndInstallApk(_latestRelease!),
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
                        foregroundColor: GuzoPinColors.minibusCobalt,
                        side: const BorderSide(
                          color: GuzoPinColors.minibusCobalt,
                        ),
                      ),
                    ),
                    if (_downloadingApk) ...[
                      const SizedBox(height: 8),
                      LinearProgressIndicator(
                        value: _downloadProgress,
                        color: GuzoPinColors.minibusCobalt,
                        backgroundColor: borderColor,
                      ),
                    ],
                  ],
                ],
              ),
            ),

            if (_error != null) ...[
              const SizedBox(height: 10),
              Text(
                _error!,
                style: const TextStyle(
                  color: GuzoPinColors.signalCrimson,
                  fontSize: 13,
                  fontWeight: FontWeight.w500,
                ),
              ),
            ],
            const SizedBox(height: 14),
            if (isSignedIn) ...[
              Row(
                children: [
                  OutlinedButton(
                    onPressed: _loading ? null : _signOut,
                    style: OutlinedButton.styleFrom(
                      foregroundColor: GuzoPinColors.signalCrimson,
                      side: BorderSide(color: borderColor),
                      padding: const EdgeInsets.symmetric(
                        horizontal: 16,
                        vertical: 12,
                      ),
                    ),
                    child: const Text('Sign Out'),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: ElevatedButton(
                      onPressed: _loading ? null : _saveSettingsOnly,
                      style: ElevatedButton.styleFrom(
                        backgroundColor: GuzoPinColors.minibusCobalt,
                        foregroundColor: GuzoPinColors.pureWhite,
                        elevation: 0,
                        padding: const EdgeInsets.symmetric(vertical: 12),
                      ),
                      child: const Text('Save Settings'),
                    ),
                  ),
                ],
              ),
            ] else ...[
              ElevatedButton(
                onPressed: _loading ? null : _submitClaim,
                style: ElevatedButton.styleFrom(
                  backgroundColor: GuzoPinColors.minibusCobalt,
                  foregroundColor: GuzoPinColors.pureWhite,
                  elevation: 0,
                  padding: const EdgeInsets.symmetric(vertical: 13),
                ),
                child: _loading
                    ? const SizedBox(
                        width: 18,
                        height: 18,
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                          color: GuzoPinColors.pureWhite,
                        ),
                      )
                    : const Text('Start Commuting'),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
