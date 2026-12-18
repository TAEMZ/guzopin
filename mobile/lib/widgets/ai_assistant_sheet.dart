import 'package:flutter/material.dart';

import '../l10n/app_strings.dart';
import '../models/ethiopian_cities.dart';
import '../services/api_client.dart';
import 'pill_back_button.dart';

class AiAssistantSheet extends StatefulWidget {
  final GuzoPinApiClient apiClient;
  final EthiopianCity activeCity;
  final AppLang lang;
  final double? gpsLat;
  final double? gpsLng;
  final ValueChanged<List<Map<String, dynamic>>> onExecuteActions;
  final VoidCallback? onOpenAuth;

  const AiAssistantSheet({
    super.key,
    required this.apiClient,
    required this.activeCity,
    required this.lang,
    this.gpsLat,
    this.gpsLng,
    required this.onExecuteActions,
    this.onOpenAuth,
  });

  @override
  State<AiAssistantSheet> createState() => _AiAssistantSheetState();
}

class _AiAssistantSheetState extends State<AiAssistantSheet> {
  final TextEditingController _ctrl = TextEditingController();
  final List<Map<String, dynamic>> _messages = [];
  bool _loading = false;
  int _remaining = 10;
  int _dailyLimit = 10;
  String? _error;
  String? _gateType; // 'auth' | 'pro'
  int? _expandedTraceIdx;
  List<Map<String, dynamic>> _conversations = const [];
  String? _activeConversationId;
  bool _showHistory = false;
  bool _loadingHistory = false;

  @override
  void initState() {
    super.initState();
    _loadConversations(autoRestoreLatest: true);
  }

  Future<void> _loadConversations({bool autoRestoreLatest = false}) async {
    final creds = widget.apiClient.cache.getAuthCredentials();
    if (creds.deviceToken == null || creds.deviceToken!.isEmpty) return;
    setState(() => _loadingHistory = true);
    try {
      final list = await widget.apiClient.getAiConversations();
      if (!mounted) return;
      setState(() => _conversations = list);
      if (autoRestoreLatest &&
          list.isNotEmpty &&
          _activeConversationId == null &&
          _messages.isEmpty) {
        final convId = list.first['id'] as String?;
        if (convId != null && convId.isNotEmpty) {
          await _selectConversation(convId, closeHistory: false);
        }
      }
    } catch (_) {
      // Non-fatal
    } finally {
      if (mounted) setState(() => _loadingHistory = false);
    }
  }

  Future<void> _selectConversation(
    String convId, {
    bool closeHistory = true,
  }) async {
    setState(() {
      _loadingHistory = true;
      _error = null;
    });
    try {
      final detail = await widget.apiClient.getAiConversationMessages(convId);
      if (!mounted) return;
      final rawMsgs = (detail['messages'] as List<dynamic>?) ?? const [];
      final loaded = <Map<String, dynamic>>[];
      for (final item in rawMsgs.whereType<Map<String, dynamic>>()) {
        final rawTrace = (item['toolTrace'] as List<dynamic>?) ?? const [];
        final trace = rawTrace
            .whereType<Map<String, dynamic>>()
            .map((e) => e['summary'] as String? ?? '')
            .where((s) => s.isNotEmpty)
            .toList();
        final actions = ((item['actions'] as List<dynamic>?) ?? const [])
            .whereType<Map<String, dynamic>>()
            .toList();
        loaded.add({
          'role': item['role'] as String? ?? 'assistant',
          'content': item['content'] as String? ?? '',
          'trace': trace,
          'actions': actions,
        });
      }
      setState(() {
        _activeConversationId = convId;
        _messages
          ..clear()
          ..addAll(loaded);
        if (closeHistory) _showHistory = false;
      });
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    } finally {
      if (mounted) setState(() => _loadingHistory = false);
    }
  }

  void _startNewChat() {
    setState(() {
      _activeConversationId = null;
      _messages.clear();
      _error = null;
      _gateType = null;
      _showHistory = false;
    });
  }

  Future<void> _confirmAndDeleteConversation(
    String convId,
    String title,
  ) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(
          widget.lang == AppLang.am ? 'ውይይቱ ይጥፋ?' : 'Delete conversation?',
        ),
        content: Text(
          widget.lang == AppLang.am
              ? '“$title” እስከመጨረሻው ይጠፋል።'
              : '“$title” will be permanently deleted.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: Text(widget.lang == AppLang.am ? 'ተው' : 'Cancel'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: Colors.red.shade600),
            onPressed: () => Navigator.of(ctx).pop(true),
            child: Text(widget.lang == AppLang.am ? 'አጥፋ' : 'Delete'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;

    try {
      await widget.apiClient.deleteAiConversation(convId);
      if (!mounted) return;
      setState(() {
        _conversations =
            _conversations.where((c) => c['id'] != convId).toList();
        if (_activeConversationId == convId) {
          _activeConversationId = null;
          _messages.clear();
        }
      });
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    }
  }

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  Future<void> _send([String? override]) async {
    final q = (override ?? _ctrl.text).trim();
    if (q.isEmpty || _loading) return;

    final creds = widget.apiClient.cache.getAuthCredentials();
    if (creds.deviceToken == null || creds.deviceToken!.isEmpty) {
      setState(() {
        _gateType = 'auth';
        _error = widget.lang == AppLang.am
            ? 'AI መሪን ለመጠቀም መጀመሪያ ይግቡ።'
            : 'Sign in with a @username to use AI Navigator (14-day trial or Pro).';
      });
      return;
    }

    final history = _messages
        .map((m) => {
              'role': m['role'] as String,
              'content': m['content'] as String,
            })
        .toList();

    setState(() {
      _messages.add({'role': 'user', 'content': q});
      if (override == null) _ctrl.clear();
      _error = null;
      _gateType = null;
      _loading = true;
    });

    try {
      final res = await widget.apiClient.askAiAssistant(
        message: q,
        history: history,
        conversationId: _activeConversationId,
        citySlug: widget.activeCity.slug,
        lat: widget.gpsLat,
        lng: widget.gpsLng,
        lang: widget.lang,
      );
      if (!mounted) return;
      final reply = res['reply'] as String? ?? 'Done!';
      final rem = (res['remaining'] as num?)?.toInt() ?? _remaining;
      final lim = (res['limit'] as num?)?.toInt();
      final returnedConvId = res['conversationId'] as String?;
      final actions = ((res['actions'] as List<dynamic>?) ?? const [])
          .whereType<Map<String, dynamic>>()
          .toList();
      final trace = ((res['toolTrace'] as List<dynamic>?) ?? const [])
          .whereType<Map<String, dynamic>>()
          .map((e) => e['summary'] as String? ?? '')
          .where((s) => s.isNotEmpty)
          .toList();

      setState(() {
        if (lim != null && lim > 0) _dailyLimit = lim;
        _remaining = rem;
        if (returnedConvId != null && returnedConvId.isNotEmpty) {
          _activeConversationId = returnedConvId;
        }
        _messages.add({
          'role': 'assistant',
          'content': reply,
          'trace': trace,
          'actions': actions,
        });
      });
      if (returnedConvId != null && returnedConvId.isNotEmpty) {
        _loadConversations(autoRestoreLatest: false);
      }

      // Only non-map navigation actions run automatically; map actions use the colorful "Check on map" button!
      final autoNav = actions
          .where((a) =>
              a['type'] == 'open_screen' || a['type'] == 'switch_city')
          .toList();
      if (autoNav.isNotEmpty) {
        widget.onExecuteActions(autoNav);
      }
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        if (e.statusCode == 401) _gateType = 'auth';
        if (e.statusCode == 403) _gateType = 'pro';
        if (e.statusCode == 429) _remaining = 0;
        _error = e.message;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = '$e');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  List<InlineSpan> _parseBoldSpans(
    String text,
    Color textColor,
    Color accentColor,
  ) {
    final spans = <InlineSpan>[];
    final parts = text.split('**');
    for (var i = 0; i < parts.length; i++) {
      final part = parts[i];
      if (part.isEmpty) continue;
      final isBold = i % 2 == 1;
      final isRoute = part.contains('→') || part.contains('->');
      spans.add(
        TextSpan(
          text: part,
          style: TextStyle(
            fontSize: 12.5,
            height: 1.4,
            fontWeight: isBold ? FontWeight.w800 : FontWeight.w400,
            color: (isBold && isRoute) ? accentColor : textColor,
          ),
        ),
      );
    }
    return spans;
  }

  Widget _buildFormattedReply(
    String raw,
    Color textColor,
    Color accentColor,
  ) {
    final lines = raw
        .split('\n')
        .map((l) => l.trim())
        .where((l) => l.isNotEmpty && !RegExp(r'^\|[\s\-:|]+\|$').hasMatch(l))
        .toList();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: lines.map((line) {
        if (line.startsWith('|') && line.endsWith('|')) {
          final cells = line
              .substring(1, line.length - 1)
              .split('|')
              .map((c) => c.trim())
              .where((c) => c.isNotEmpty)
              .join(' • ');
          return Container(
            margin: const EdgeInsets.only(bottom: 6),
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
            decoration: BoxDecoration(
              color: accentColor.withOpacity(0.1),
              borderRadius: BorderRadius.circular(8),
              border: Border.all(color: accentColor.withOpacity(0.25)),
            ),
            child: RichText(
              text: TextSpan(
                children: _parseBoldSpans(cells, textColor, accentColor),
              ),
            ),
          );
        }

        final numMatch = RegExp(r'^(\d+)\.\s+(.*)$').firstMatch(line);
        if (numMatch != null) {
          return Padding(
            padding: const EdgeInsets.only(bottom: 5),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  width: 18,
                  height: 18,
                  margin: const EdgeInsets.only(top: 1, right: 7),
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: accentColor.withOpacity(0.18),
                    shape: BoxShape.circle,
                  ),
                  child: Text(
                    numMatch.group(1)!,
                    style: TextStyle(
                      fontSize: 10,
                      fontWeight: FontWeight.w800,
                      color: accentColor,
                    ),
                  ),
                ),
                Expanded(
                  child: RichText(
                    text: TextSpan(
                      children: _parseBoldSpans(
                        numMatch.group(2)!,
                        textColor,
                        accentColor,
                      ),
                    ),
                  ),
                ),
              ],
            ),
          );
        }

        final bulletMatch = RegExp(r'^[-•*]\s+(.*)$').firstMatch(line);
        if (bulletMatch != null) {
          return Padding(
            padding: const EdgeInsets.only(bottom: 5),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  width: 6,
                  height: 6,
                  margin: const EdgeInsets.only(top: 6, right: 8),
                  decoration: const BoxDecoration(
                    color: Color(0xFF10B981),
                    shape: BoxShape.circle,
                  ),
                ),
                Expanded(
                  child: RichText(
                    text: TextSpan(
                      children: _parseBoldSpans(
                        bulletMatch.group(1)!,
                        textColor,
                        accentColor,
                      ),
                    ),
                  ),
                ),
              ],
            ),
          );
        }

        if (line.startsWith('#')) {
          return Padding(
            padding: const EdgeInsets.only(bottom: 4),
            child: Text(
              line.replaceFirst(RegExp(r'^#+\s*'), '').replaceAll('**', ''),
              style: TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w800,
                color: accentColor,
              ),
            ),
          );
        }

        return Padding(
          padding: const EdgeInsets.only(bottom: 5),
          child: RichText(
            text: TextSpan(
              children: _parseBoldSpans(line, textColor, accentColor),
            ),
          ),
        );
      }).toList(),
    );
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final bg = isDark ? const Color(0xFF0F172A) : Colors.white;
    final cardBg = isDark ? const Color(0xFF19222D) : const Color(0xFFF8FAFC);
    final textColor = isDark ? Colors.white : const Color(0xFF0F172A);
    final muted = isDark ? const Color(0xFF94A3B8) : const Color(0xFF64748B);
    final accent = isDark ? const Color(0xFF62B6CB) : const Color(0xFF1B4965);
    const pine = Color(0xFF1F6F50);
    const glaze = Color(0xFF2C7DA0);
    const terracotta = Color(0xFFC4532D);

    final bentoTiles = widget.lang == AppLang.am
        ? const [
            (
              title: 'አጭር መንገድ',
              prompt: 'ከስታዲየም ወደ መገናኛ አጭር መንገድ',
              icon: Icons.route,
              color: glaze,
            ),
            (
              title: 'ቅርብ ተርሚናል',
              prompt: 'በቅርብ ያለ ተርሚናል አሳየኝ',
              icon: Icons.explore,
              color: pine,
            ),
            (
              title: 'ቦታ ፒን አድርግ',
              prompt: 'አዲስ ቦታ ፒን ማድረግ እፈልጋለሁ',
              icon: Icons.push_pin,
              color: terracotta,
            ),
            (
              title: 'የከተማ ውይይት',
              prompt: 'የከተማ ውይይት ክፈት',
              icon: Icons.forum_outlined,
              color: Color(0xFF1B4965),
            ),
          ]
        : const [
            (
              title: 'Shortest Route',
              prompt: 'Shortest route from Stadium to Megenagna',
              icon: Icons.route,
              color: glaze,
            ),
            (
              title: 'Nearest Terminal',
              prompt: 'Find nearest terminal to me',
              icon: Icons.explore,
              color: pine,
            ),
            (
              title: 'Guided Pinning',
              prompt: 'Pin a minibus spot',
              icon: Icons.push_pin,
              color: terracotta,
            ),
            (
              title: 'Open City Chat',
              prompt: 'Open City Chat',
              icon: Icons.forum_outlined,
              color: Color(0xFF1B4965),
            ),
          ];

    return Container(
      height: MediaQuery.of(context).size.height * 0.78,
      decoration: BoxDecoration(
        color: bg,
        borderRadius: const BorderRadius.vertical(top: Radius.circular(22)),
      ),
      child: Column(
        children: [
          Container(
            padding: const EdgeInsets.fromLTRB(16, 14, 10, 12),
            decoration: const BoxDecoration(
              gradient: LinearGradient(
                colors: [Color(0xFF102A43), Color(0xFF1B4965)],
              ),
              borderRadius: BorderRadius.vertical(top: Radius.circular(22)),
            ),
            child: Row(
              children: [
                PillBackButton(
                  onPressed: () => Navigator.of(context).pop(),
                  backgroundColor: Colors.white.withOpacity(0.14),
                  foregroundColor: Colors.white,
                  borderColor: Colors.white.withOpacity(0.28),
                ),
                const SizedBox(width: 10),
                Container(
                  width: 34,
                  height: 34,
                  decoration: BoxDecoration(
                    gradient: const LinearGradient(
                      colors: [pine, glaze],
                    ),
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: const Icon(
                    Icons.auto_awesome,
                    color: Colors.white,
                    size: 18,
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        widget.lang == AppLang.am
                            ? 'GuzoPin AI መሪ'
                            : 'GuzoPin AI Navigator',
                        style: const TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w800,
                          color: Colors.white,
                        ),
                      ),
                      Text(
                        '${widget.activeCity.name} • $_remaining/$_dailyLimit left today',
                        style: const TextStyle(
                          fontSize: 11,
                          color: Color(0xFF62B6CB),
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ],
                  ),
                ),
                IconButton(
                  tooltip: widget.lang == AppLang.am ? 'ታሪክ' : 'Chat history',
                  onPressed: () {
                    setState(() => _showHistory = !_showHistory);
                    if (_showHistory) {
                      _loadConversations(autoRestoreLatest: false);
                    }
                  },
                  icon: Icon(
                    Icons.history_rounded,
                    color: _showHistory ? Colors.white : Colors.white70,
                  ),
                ),
                IconButton(
                  tooltip:
                      widget.lang == AppLang.am ? 'አዲስ ውይይት' : 'New chat',
                  onPressed: _startNewChat,
                  icon: const Icon(
                    Icons.add_comment_outlined,
                    color: Colors.white,
                  ),
                ),
                IconButton(
                  onPressed: () => Navigator.of(context).pop(),
                  icon: const Icon(Icons.close, color: Colors.white70),
                ),
              ],
            ),
          ),
          if (_showHistory)
            Container(
              constraints: const BoxConstraints(maxHeight: 230),
              decoration: BoxDecoration(
                color: isDark ? const Color(0xFF151C24) : Colors.white,
                border: Border(
                  bottom: BorderSide(
                    color: isDark
                        ? Colors.white.withOpacity(0.1)
                        : Colors.black.withOpacity(0.08),
                  ),
                ),
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Padding(
                    padding: const EdgeInsets.fromLTRB(14, 10, 10, 6),
                    child: Row(
                      children: [
                        Expanded(
                          child: Text(
                            widget.lang == AppLang.am
                                ? 'የቅርብ ጊዜ ውይይቶች'
                                : 'Recent Conversations',
                            style: TextStyle(
                              fontSize: 11.5,
                              fontWeight: FontWeight.w800,
                              color: isDark ? Colors.white70 : Colors.black54,
                            ),
                          ),
                        ),
                        TextButton.icon(
                          onPressed: _startNewChat,
                          icon: const Icon(Icons.add_rounded, size: 15),
                          label: Text(
                            widget.lang == AppLang.am ? 'አዲስ' : 'New Chat',
                            style: const TextStyle(
                              fontSize: 11.5,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                  if (_loadingHistory && _conversations.isEmpty)
                    const Padding(
                      padding: EdgeInsets.all(14),
                      child: SizedBox(
                        width: 18,
                        height: 18,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      ),
                    )
                  else if (_conversations.isEmpty)
                    Padding(
                      padding: const EdgeInsets.fromLTRB(14, 6, 14, 14),
                      child: Text(
                        widget.lang == AppLang.am
                            ? 'ምንም የተቀመጠ ውይይት የለም።'
                            : 'No saved conversations yet.',
                        style: TextStyle(
                          fontSize: 12,
                          color: isDark ? Colors.white54 : Colors.black45,
                        ),
                      ),
                    )
                  else
                    Flexible(
                      child: ListView.builder(
                        shrinkWrap: true,
                        padding: const EdgeInsets.fromLTRB(10, 0, 10, 10),
                        itemCount: _conversations.length,
                        itemBuilder: (ctx, i) {
                          final c = _conversations[i];
                          final id = c['id'] as String? ?? '';
                          final title = c['title'] as String? ?? 'New Chat';
                          final count = (c['messageCount'] as num?)?.toInt() ?? 0;
                          final isActive = id == _activeConversationId;
                          return Container(
                            margin: const EdgeInsets.only(bottom: 6),
                            decoration: BoxDecoration(
                              color: isActive
                                  ? glaze.withOpacity(0.14)
                                  : Colors.transparent,
                              borderRadius: BorderRadius.circular(12),
                              border: Border.all(
                                color: isActive
                                    ? glaze
                                    : (isDark
                                        ? Colors.white.withOpacity(0.08)
                                        : Colors.black.withOpacity(0.08)),
                              ),
                            ),
                            child: ListTile(
                              dense: true,
                              contentPadding: const EdgeInsets.symmetric(
                                horizontal: 10,
                                vertical: 0,
                              ),
                              title: Text(
                                title,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(
                                  fontSize: 12.5,
                                  fontWeight: FontWeight.w700,
                                  color: isDark ? Colors.white : Colors.black87,
                                ),
                              ),
                              subtitle: Text(
                                '$count msgs',
                                style: TextStyle(
                                  fontSize: 10.5,
                                  color:
                                      isDark ? Colors.white54 : Colors.black54,
                                ),
                              ),
                              trailing: IconButton(
                                icon: const Icon(
                                  Icons.delete_outline_rounded,
                                  size: 18,
                                  color: Colors.redAccent,
                                ),
                                onPressed: () =>
                                    _confirmAndDeleteConversation(id, title),
                              ),
                              onTap: () => _selectConversation(id),
                            ),
                          );
                        },
                      ),
                    ),
                ],
              ),
            ),
          Expanded(
            child: Stack(
              children: [
                Positioned.fill(
                  child: IgnorePointer(
                    child: Opacity(
                      opacity: isDark ? 0.18 : 0.13,
                      child: Image.asset(
                        'assets/backgrounds/ai_chat_bg.png',
                        fit: BoxFit.cover,
                      ),
                    ),
                  ),
                ),
                ListView(
                  padding: const EdgeInsets.all(14),
                  children: [
                if (_messages.isEmpty) ...[
                  Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        colors: [
                          const Color(0xFF1B4965).withOpacity(0.14),
                          pine.withOpacity(0.1),
                        ],
                      ),
                      borderRadius: BorderRadius.circular(18),
                      border: Border.all(color: glaze.withOpacity(0.32)),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Text(
                              widget.lang == AppLang.am
                                  ? 'የመንገድ መሪ'
                                  : 'Transit Dispatch AI',
                              style: TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w800,
                                color: textColor,
                              ),
                            ),
                            Text(
                              '$_remaining/$_dailyLimit',
                              style: const TextStyle(
                                fontSize: 11.5,
                                fontWeight: FontWeight.w800,
                                color: pine,
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 4),
                        Text(
                          widget.lang == AppLang.am
                              ? 'አጭር መንገድ መፈለግ፣ ቅርብ ተርሚናል ማግኘት ወይም ቦታ ፒን ማድረግ።'
                              : 'Real DB route hops, road-snapped pinning, and full app navigation.',
                          style: TextStyle(fontSize: 11.5, color: muted),
                        ),
                        const SizedBox(height: 10),
                        ClipRRect(
                          borderRadius: BorderRadius.circular(6),
                          child: LinearProgressIndicator(
                            value: (_remaining / (_dailyLimit > 0 ? _dailyLimit : 10)).clamp(0.05, 1.0),
                            minHeight: 5,
                            backgroundColor: Colors.black.withOpacity(0.1),
                            valueColor: const AlwaysStoppedAnimation<Color>(pine),
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 10),
                  GridView.count(
                    crossAxisCount: 2,
                    shrinkWrap: true,
                    physics: const NeverScrollableScrollPhysics(),
                    mainAxisSpacing: 8,
                    crossAxisSpacing: 8,
                    childAspectRatio: 1.55,
                    children: bentoTiles.map((tile) {
                      return InkWell(
                        onTap: () => _send(tile.prompt),
                        borderRadius: BorderRadius.circular(18),
                        child: Container(
                          padding: const EdgeInsets.all(11),
                          decoration: BoxDecoration(
                            color: cardBg,
                            borderRadius: BorderRadius.circular(18),
                            border: Border.all(color: glaze.withOpacity(0.28)),
                            boxShadow: [
                              BoxShadow(
                                color: const Color(0xFF102A43).withOpacity(0.1),
                                blurRadius: 10,
                                offset: const Offset(0, 4),
                              ),
                            ],
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              Icon(tile.icon, size: 18, color: tile.color),
                              const SizedBox(height: 5),
                              Text(
                                tile.title,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w800,
                                  color: textColor,
                                ),
                              ),
                              Text(
                                tile.prompt,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(fontSize: 10, color: muted),
                              ),
                            ],
                          ),
                        ),
                      );
                    }).toList(),
                  ),
                ],
                ..._messages.asMap().entries.map((entry) {
                  final idx = entry.key;
                  final m = entry.value;
                  final isUser = m['role'] == 'user';
                  final trace = (m['trace'] as List<String>?) ?? const [];
                  final mapActions =
                      ((m['actions'] as List<Map<String, dynamic>>?) ?? const [])
                          .where((a) =>
                              a['type'] == 'show_route' ||
                              a['type'] == 'focus_location' ||
                              a['type'] == 'pin_created')
                          .toList();
                  return Column(
                    crossAxisAlignment: isUser
                        ? CrossAxisAlignment.end
                        : CrossAxisAlignment.start,
                    children: [
                      Container(
                        margin: const EdgeInsets.only(bottom: 4),
                        padding: const EdgeInsets.symmetric(
                          horizontal: 12,
                          vertical: 10,
                        ),
                        constraints: BoxConstraints(
                          maxWidth: MediaQuery.of(context).size.width * 0.84,
                        ),
                        decoration: BoxDecoration(
                          gradient: isUser
                              ? const LinearGradient(
                                  colors: [
                                    Color(0xFF2563EB),
                                    Color(0xFF0EA5E9),
                                  ],
                                )
                              : null,
                          color: isUser ? null : cardBg,
                          borderRadius: BorderRadius.circular(14),
                          border: isUser
                              ? null
                              : Border.all(
                                  color: Theme.of(context).dividerColor,
                                ),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            if (isUser)
                              Text(
                                m['content'] as String? ?? '',
                                style: const TextStyle(
                                  fontSize: 12.5,
                                  color: Colors.white,
                                ),
                              )
                            else
                              _buildFormattedReply(
                                m['content'] as String? ?? '',
                                textColor,
                                accent,
                              ),
                            if (!isUser && mapActions.isNotEmpty) ...[
                              const SizedBox(height: 8),
                              Wrap(
                                spacing: 8,
                                runSpacing: 6,
                                children: mapActions.map((act) {
                                  final type = act['type'] as String?;
                                  final label = type == 'show_route'
                                      ? (widget.lang == AppLang.am
                                          ? 'ካርታ ላይ ይመልከቱ'
                                          : 'Check route on map')
                                      : type == 'pin_created'
                                          ? (widget.lang == AppLang.am
                                              ? 'ፒኑን ካርታ ላይ እይ'
                                              : 'Check pin on map')
                                          : (widget.lang == AppLang.am
                                              ? 'ተርሚናሉን ካርታ ላይ እይ'
                                              : 'Check on map');
                                  return InkWell(
                                    onTap: () => widget.onExecuteActions([act]),
                                    borderRadius: BorderRadius.circular(10),
                                    child: Container(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 12,
                                        vertical: 7,
                                      ),
                                      decoration: BoxDecoration(
                                        gradient: const LinearGradient(
                                          colors: [
                                            Color(0xFF10B981),
                                            Color(0xFF0EA5E9),
                                            Color(0xFF2563EB),
                                          ],
                                        ),
                                        borderRadius: BorderRadius.circular(10),
                                        boxShadow: [
                                          BoxShadow(
                                            color: const Color(0xFF0EA5E9)
                                                .withOpacity(0.35),
                                            blurRadius: 8,
                                            offset: const Offset(0, 3),
                                          ),
                                        ],
                                      ),
                                      child: Row(
                                        mainAxisSize: MainAxisSize.min,
                                        children: [
                                          Icon(
                                            type == 'show_route'
                                                ? Icons.route
                                                : Icons.location_on,
                                            size: 14,
                                            color: Colors.white,
                                          ),
                                          const SizedBox(width: 6),
                                          Text(
                                            label,
                                            style: const TextStyle(
                                              fontSize: 11.5,
                                              fontWeight: FontWeight.w800,
                                              color: Colors.white,
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                  );
                                }).toList(),
                              ),
                            ],
                          ],
                        ),
                      ),
                      if (!isUser && trace.isNotEmpty) ...[
                        InkWell(
                          onTap: () => setState(() {
                            _expandedTraceIdx =
                                _expandedTraceIdx == idx ? null : idx;
                          }),
                          child: Container(
                            margin: const EdgeInsets.only(bottom: 6),
                            padding: const EdgeInsets.symmetric(
                              horizontal: 8,
                              vertical: 3,
                            ),
                            decoration: BoxDecoration(
                              color: cardBg,
                              borderRadius: BorderRadius.circular(6),
                              border: Border.all(
                                color: Theme.of(context).dividerColor,
                              ),
                            ),
                            child: Text(
                              'DB tools (${trace.length})',
                              style: TextStyle(
                                fontSize: 10,
                                fontWeight: FontWeight.w700,
                                color: accent,
                              ),
                            ),
                          ),
                        ),
                        if (_expandedTraceIdx == idx)
                          Container(
                            margin: const EdgeInsets.only(bottom: 8),
                            padding: const EdgeInsets.all(8),
                            decoration: BoxDecoration(
                              color: cardBg,
                              borderRadius: BorderRadius.circular(8),
                              border: Border.all(
                                color: Theme.of(context).dividerColor,
                              ),
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: trace
                                  .map(
                                    (t) => Text(
                                      '• $t',
                                      style: TextStyle(
                                        fontSize: 10,
                                        color: muted,
                                      ),
                                    ),
                                  )
                                  .toList(),
                            ),
                          ),
                      ] else
                        const SizedBox(height: 6),
                    ],
                  );
                }),
                if (_loading)
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 6),
                    child: Text(
                      widget.lang == AppLang.am
                          ? 'በመፈለግ ላይ...'
                          : 'Checking GuzoPin pins...',
                      style: TextStyle(fontSize: 12, color: muted),
                    ),
                  ),
                if (_error != null)
                  Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: Colors.amber.withOpacity(0.12),
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: Colors.amber.withOpacity(0.4)),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          _error!,
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: textColor,
                          ),
                        ),
                        if (_gateType != null && widget.onOpenAuth != null) ...[
                          const SizedBox(height: 8),
                          ElevatedButton.icon(
                            onPressed: () {
                              Navigator.of(context).pop();
                              widget.onOpenAuth!();
                            },
                            icon: Icon(
                              _gateType == 'pro' ? Icons.star : Icons.login,
                              size: 15,
                            ),
                            label: Text(
                              _gateType == 'pro'
                                  ? 'Upgrade to 1-Year Pro'
                                  : 'Sign in',
                            ),
                            style: ElevatedButton.styleFrom(
                              backgroundColor: _gateType == 'pro'
                                  ? const Color(0xFFD97706)
                                  : const Color(0xFF2563EB),
                              foregroundColor: Colors.white,
                            ),
                          ),
                        ],
                      ],
                    ),
                  ),
              ],
                ),
              ],
            ),
          ),
          SafeArea(
            top: false,
            child: Padding(
              padding: EdgeInsets.fromLTRB(
                12,
                8,
                12,
                MediaQuery.of(context).viewInsets.bottom + 10,
              ),
              child: Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _ctrl,
                      onSubmitted: (_) => _send(),
                      decoration: InputDecoration(
                        hintText: widget.lang == AppLang.am
                            ? 'ለምሳሌ፡ ከቦሌ ወደ መገናኛ...'
                            : 'Ask anything (e.g. Stadium to Megenagna)...',
                        isDense: true,
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(12),
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  IconButton.filled(
                    onPressed:
                        (_loading || _remaining <= 0) ? null : () => _send(),
                    icon: const Icon(Icons.send, size: 18),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
