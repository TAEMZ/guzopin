import 'dart:io';

import 'package:http/http.dart' as http;
import 'package:open_filex/open_filex.dart';
import 'package:path_provider/path_provider.dart';

typedef TempDirProvider = Future<Directory> Function();
typedef ApkInstallerLauncher = Future<ApkInstallResult> Function(String filePath);
typedef DownloadProgressCallback = void Function(int received, int? total);

class ApkInstallResult {
  final bool launched;
  final String? message;

  const ApkInstallResult({
    required this.launched,
    this.message,
  });
}

class ApkUpdateException implements Exception {
  final String message;

  const ApkUpdateException(this.message);

  @override
  String toString() => message;
}

/// Downloads an APK update with streaming progress and launches Android's
/// native package installer without leaving the app.
class ApkUpdater {
  final http.Client Function() _clientFactory;
  final TempDirProvider _tempDirProvider;
  final ApkInstallerLauncher _installerLauncher;

  ApkUpdater({
    http.Client Function()? clientFactory,
    TempDirProvider? tempDirProvider,
    ApkInstallerLauncher? installerLauncher,
  })  : _clientFactory = clientFactory ?? http.Client.new,
        _tempDirProvider = tempDirProvider ?? getTemporaryDirectory,
        _installerLauncher = installerLauncher ?? _defaultInstallLauncher;

  static Future<ApkInstallResult> _defaultInstallLauncher(
      String filePath) async {
    final result = await OpenFilex.open(
      filePath,
      type: 'application/vnd.android.package-archive',
    );
    if (result.type == ResultType.done) {
      return const ApkInstallResult(launched: true);
    }
    if (result.type == ResultType.permissionDenied) {
      return ApkInstallResult(
        launched: false,
        message: result.message.isNotEmpty
            ? result.message
            : 'Install permission denied. Allow "Install unknown apps" for GuzoPin in Android settings.',
      );
    }
    return ApkInstallResult(
      launched: false,
      message: result.message.isNotEmpty
          ? result.message
          : 'Could not open Android installer (${result.type.name}).',
    );
  }

  /// Resolves either an absolute download URL or a path relative to [apiBaseUrl].
  static Uri resolveDownloadUri(String apiBaseUrl, String downloadUrl) {
    final rawUrl = downloadUrl.trim();
    if (rawUrl.isEmpty) {
      throw const ApkUpdateException('Update download URL is empty.');
    }
    if (rawUrl.startsWith('http://') || rawUrl.startsWith('https://')) {
      return Uri.parse(rawUrl);
    }
    final base = apiBaseUrl.replaceAll(RegExp(r'/+$'), '');
    final path = rawUrl.startsWith('/') ? rawUrl : '/$rawUrl';
    return Uri.parse('$base$path');
  }

  /// Streams the APK to temporary storage and opens the Android installer.
  Future<File> downloadAndInstall({
    required String apiBaseUrl,
    required String downloadUrl,
    DownloadProgressCallback? onProgress,
  }) async {
    final uri = resolveDownloadUri(apiBaseUrl, downloadUrl);
    final client = _clientFactory();

    try {
      final request = http.Request('GET', uri);
      final response = await client.send(request);

      if (response.statusCode < 200 || response.statusCode >= 300) {
        throw ApkUpdateException(
          'Download failed (HTTP ${response.statusCode}).',
        );
      }

      final rawLength = response.contentLength;
      final total = (rawLength != null && rawLength > 0) ? rawLength : null;

      final tempDir = await _tempDirProvider();
      final file = File('${tempDir.path}/guzopin-update.apk');
      final sink = file.openWrite();
      var received = 0;

      try {
        await for (final chunk in response.stream) {
          sink.add(chunk);
          received += chunk.length;
          onProgress?.call(received, total);
        }
        await sink.flush();
      } finally {
        await sink.close();
      }

      if (received == 0) {
        throw const ApkUpdateException('Downloaded APK file is empty.');
      }

      final installResult = await _installerLauncher(file.path);
      if (!installResult.launched) {
        throw ApkUpdateException(
          installResult.message ??
              'Install permission denied or Android installer failed to open.',
        );
      }

      return file;
    } on ApkUpdateException {
      rethrow;
    } catch (e) {
      throw ApkUpdateException('Update download failed: $e');
    } finally {
      client.close();
    }
  }
}
