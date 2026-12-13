import 'package:flutter/material.dart';

import 'l10n/app_strings.dart';
import 'screens/map_home_screen.dart';
import 'screens/onboarding_screen.dart';
import 'screens/splash_screen.dart';
import 'services/api_client.dart';
import 'services/notification_service.dart';
import 'storage/local_cache.dart';
import 'theme/guzopin_theme.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final cache = await LocalCache.create();
  final apiClient = GuzoPinApiClient(cache: cache);
  final notificationService = NotificationPollingService(apiClient: apiClient);
  await notificationService.init();
  notificationService.startPolling();

  runApp(
    GuzoPinApp(
      apiClient: apiClient,
      notificationService: notificationService,
    ),
  );
}

class GuzoPinApp extends StatefulWidget {
  final GuzoPinApiClient apiClient;
  final NotificationPollingService notificationService;

  const GuzoPinApp({
    super.key,
    required this.apiClient,
    required this.notificationService,
  });

  @override
  State<GuzoPinApp> createState() => _GuzoPinAppState();
}

class _GuzoPinAppState extends State<GuzoPinApp> {
  late AppLang _lang;
  late ThemeMode _themeMode;
  late bool _ethCalendarEnabled;

  @override
  void initState() {
    super.initState();
    final cache = widget.apiClient.cache;
    _lang = cache.getPreferredLang();
    _themeMode = cache.getThemeMode();
    _ethCalendarEnabled = cache.getEthCalendarEnabled();
  }

  Future<void> _setLang(AppLang lang) async {
    await widget.apiClient.cache.setPreferredLang(lang);
    if (mounted) setState(() => _lang = lang);
  }

  Future<void> _setThemeMode(ThemeMode mode) async {
    await widget.apiClient.cache.setThemeMode(mode);
    if (mounted) setState(() => _themeMode = mode);
  }

  Future<void> _setEthCalendar(bool enabled) async {
    await widget.apiClient.cache.setEthCalendarEnabled(enabled);
    if (mounted) setState(() => _ethCalendarEnabled = enabled);
  }

  Widget _buildMapHome(BuildContext context) {
    return MapHomeScreen(
      apiClient: widget.apiClient,
      notificationService: widget.notificationService,
      lang: _lang,
      themeMode: _themeMode,
      ethCalendarEnabled: _ethCalendarEnabled,
      onLangChanged: _setLang,
      onThemeModeChanged: _setThemeMode,
      onEthCalendarChanged: _setEthCalendar,
    );
  }

  @override
  Widget build(BuildContext context) {
    final cache = widget.apiClient.cache;
    return MaterialApp(
      title: 'GuzoPin',
      debugShowCheckedModeBanner: false,
      theme: GuzoPinTheme.light(),
      darkTheme: GuzoPinTheme.dark(),
      themeMode: _themeMode,
      home: SplashScreen(
        lang: _lang,
        nextScreenBuilder: (ctx) => cache.isOnboardingSeen()
            ? _buildMapHome(ctx)
            : OnboardingScreen(
                cache: cache,
                apiClient: widget.apiClient,
                lang: _lang,
                nextScreenBuilder: _buildMapHome,
              ),
      ),
    );
  }
}
