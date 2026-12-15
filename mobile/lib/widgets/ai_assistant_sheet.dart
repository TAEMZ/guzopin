import 'package:flutter/material.dart';

import '../l10n/app_strings.dart';
import '../models/ethiopian_cities.dart';
import '../services/api_client.dart';

class AiAssistantSheet extends StatefulWidget {
  final GuzoPinApiClient apiClient;
  final EthiopianCity activeCity;
  final AppLang lang;
  final double? gpsLat;
  final double? gpsLng;
  final ValueChanged<List<Map<String, dynamic>>> onExecuteActions;

  const AiAssistantSheet({
    super.key,
    required this.apiClient,
    required this.activeCity,
    required this.lang,
    this.gpsLat,
    this.gpsLng,
    required this.onExecuteActions,
  });

  @override
  State<AiAssistantSheet> createState() => _AiAssistantSheetState();
}

class _AiAssistantSheetState extends State<AiAssistantSheet> {
  final TextEditingController _ctrl = TextEditingController();
  final List<Map<String, String>> _messages = [];
  bool _loading = false;
  int _remaining = 10;
  String? _error;

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  Future<void> _send([String? override]) async {
    final q = (override ?? _ctrl.text).trim();
    if (q.isEmpty || _loading) return;

    final history = List<Map<String, String>>.from(_messages);
    setState(() {
      _messages.add({'role': 'user', 'content': q});
      if (override == null) _ctrl.clear();
      _error = null;
      _loading = true;
    });

    try {
      final res = await widget.apiClient.askAiAssistant(
        message: q,
        history: history,
        citySlug: widget.activeCity.slug,
        lat: widget.gpsLat,
        lng: widget.gpsLng,
        lang: widget.lang,
      );
      if (!mounted) return;
      final reply = res['reply'] as String? ?? 'Done!';
      final rem = (res['remaining'] as num?)?.toInt() ?? _remaining;
      final actions = ((res['actions'] as List<dynamic>?) ?? const [])
          .whereType<Map<String, dynamic>>()
          .toList();

      setState(() {
        _remaining = rem;
        _messages.add({'role': 'assistant', 'content': reply});
      });
      if (actions.isNotEmpty) {
        widget.onExecuteActions(actions);
      }
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = '$e');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final bg = isDark ? const Color(0xFF0F172A) : Colors.white;
    final cardBg = isDark ? const Color(0xFF19222D) : const Color(0xFFF8FAFC);
    final textColor = isDark ? Colors.white : const Color(0xFF0F172A);
    final muted = isDark ? const Color(0xFF94A3B8) : const Color(0xFF64748B);

    final quickPrompts = widget.lang == AppLang.am
        ? const [
            'ከስታዲየም ወደ መገናኛ አጭር መንገድ',
            'በቅርብ ያለ ተርሚናል አሳየኝ',
            'አዲስ ቦታ ፒን ማድረግ እፈልጋለሁ',
            'የከተማ ውይይት ክፈት',
          ]
        : const [
            'Shortest route from Stadium to Megenagna',
            'Find nearest terminal to me',
            'Pin a minibus spot',
            'Open City Chat',
          ];

    return Container(
      height: MediaQuery.of(context).size.height * 0.72,
      decoration: BoxDecoration(
        color: bg,
        borderRadius: const BorderRadius.vertical(top: Radius.circular(20)),
      ),
      child: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 14, 10, 10),
            child: Row(
              children: [
                Container(
                  width: 32,
                  height: 32,
                  decoration: BoxDecoration(
                    gradient: const LinearGradient(
                      colors: [Color(0xFF2563EB), Color(0xFF3B82F6)],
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
                        style: TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w800,
                          color: textColor,
                        ),
                      ),
                      Text(
                        '${widget.activeCity.name} • $_remaining/10 left today',
                        style: TextStyle(fontSize: 11, color: muted),
                      ),
                    ],
                  ),
                ),
                IconButton(
                  onPressed: () => Navigator.of(context).pop(),
                  icon: Icon(Icons.close, color: muted),
                ),
              ],
            ),
          ),
          const Divider(height: 1),
          Expanded(
            child: ListView(
              padding: const EdgeInsets.all(14),
              children: [
                if (_messages.isEmpty)
                  Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: cardBg,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: Theme.of(context).dividerColor),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          widget.lang == AppLang.am
                              ? 'መንገድ መፈለግ፣ ተርሚናል ማግኘት፣ ፒን መለጠፍ ወይም መተግበሪያውን መምራት እችላለሁ።'
                              : 'Ask me to find shortest multi-hop routes, locate nearest terminals, pin a spot step-by-step, or open any screen.',
                          style: TextStyle(
                            fontSize: 12.5,
                            fontWeight: FontWeight.w600,
                            color: textColor,
                          ),
                        ),
                        const SizedBox(height: 10),
                        Wrap(
                          spacing: 6,
                          runSpacing: 6,
                          children: quickPrompts
                              .map(
                                (p) => ActionChip(
                                  label: Text(
                                    p,
                                    style: const TextStyle(fontSize: 11.5),
                                  ),
                                  onPressed: () => _send(p),
                                ),
                              )
                              .toList(),
                        ),
                      ],
                    ),
                  ),
                ..._messages.map((m) {
                  final isUser = m['role'] == 'user';
                  return Align(
                    alignment:
                        isUser ? Alignment.centerRight : Alignment.centerLeft,
                    child: Container(
                      margin: const EdgeInsets.only(bottom: 8),
                      padding: const EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 9,
                      ),
                      constraints: BoxConstraints(
                        maxWidth: MediaQuery.of(context).size.width * 0.78,
                      ),
                      decoration: BoxDecoration(
                        color: isUser ? const Color(0xFF2563EB) : cardBg,
                        borderRadius: BorderRadius.circular(12),
                        border: isUser
                            ? null
                            : Border.all(
                                color: Theme.of(context).dividerColor,
                              ),
                      ),
                      child: Text(
                        m['content'] ?? '',
                        style: TextStyle(
                          fontSize: 12.5,
                          color: isUser ? Colors.white : textColor,
                        ),
                      ),
                    ),
                  );
                }),
                if (_loading)
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 6),
                    child: Text(
                      widget.lang == AppLang.am
                          ? 'በመፈለግ ላይ...'
                          : 'Thinking...',
                      style: TextStyle(fontSize: 12, color: muted),
                    ),
                  ),
                if (_error != null)
                  Container(
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: Colors.red.withOpacity(0.1),
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: Text(
                      _error!,
                      style: const TextStyle(fontSize: 12, color: Colors.red),
                    ),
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
