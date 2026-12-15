import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
import 'package:image_picker/image_picker.dart';

import '../l10n/app_strings.dart';
import '../models/ethiopian_cities.dart';
import '../models/guzopin_models.dart';
import '../services/api_client.dart';
import '../theme/guzopin_theme.dart';
import '../utils/ethiopian_calendar.dart';
import '../widgets/chapa_checkout_dialog.dart';

class ChatScreen extends StatefulWidget {
  final GuzoPinApiClient apiClient;
  final EthiopianCity city;
  final AppLang lang;
  final bool ethCalendarEnabled;
  final Future<bool> Function()? onRequireAuth;
  final Set<String> followedUsers;
  final List<PinModel> nearbyPins;
  final double? gpsLat;
  final double? gpsLng;
  final PinModel? initialSharedPin;
  final ValueChanged<String>? onOpenPinById;

  const ChatScreen({
    super.key,
    required this.apiClient,
    required this.city,
    required this.lang,
    this.ethCalendarEnabled = true,
    this.onRequireAuth,
    this.followedUsers = const {},
    this.nearbyPins = const [],
    this.gpsLat,
    this.gpsLng,
    this.initialSharedPin,
    this.onOpenPinById,
  });

  @override
  State<ChatScreen> createState() => _ChatScreenState();
}

class _ChatScreenState extends State<ChatScreen> {
  static const Color _skyBlue = Color(0xFF62B6CB);
  static const Color _brightBlue = Color(0xFF2C7DA0);
  static const Color _deepBlue = Color(0xFF1B4965);
  static const Color _terracotta = Color(0xFFC4532D);

  final TextEditingController _msgCtrl = TextEditingController();
  final ScrollController _scrollController = ScrollController();
  final ImagePicker _imagePicker = ImagePicker();
  final Map<String, GlobalKey> _msgKeys = {};

  List<ChatMessageModel> _messages = const [];
  ChatAccessInfo? _chatAccess;
  bool _loading = false;
  bool _sending = false;
  bool _upgrading = false;
  String? _error;

  ChatMessageModel? _replyingTo;
  String? _activeThreadId;
  String? _highlightedId;
  String? _attachedImageDataUrl;
  ChatSharedLocation? _attachedLocation;
  PinModel? _attachedPin;
  final Set<String> _selectedMentions = {};
  String? _mentionQuery;

  @override
  void initState() {
    super.initState();
    _attachedPin = widget.initialSharedPin;
    _msgCtrl.addListener(_onTextChanged);
    _fetchMessages();
  }

  @override
  void dispose() {
    _msgCtrl.removeListener(_onTextChanged);
    _msgCtrl.dispose();
    _scrollController.dispose();
    super.dispose();
  }

  Map<String, List<ChatMessageModel>> _groupRepliesByParent() {
    final map = <String, List<ChatMessageModel>>{};
    for (final m in _messages) {
      final pid = m.replyTo?.id;
      if (pid == null || pid.isEmpty) continue;
      map.putIfAbsent(pid, () => []).add(m);
    }
    return map;
  }

  void _jumpToMessage(String targetId) {
    setState(() {
      _activeThreadId = null;
      _highlightedId = targetId;
    });
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final ctx = _msgKeys[targetId]?.currentContext;
      if (ctx != null) {
        Scrollable.ensureVisible(
          ctx,
          duration: const Duration(milliseconds: 280),
          curve: Curves.easeOut,
          alignment: 0.4,
        );
      }
      Future.delayed(const Duration(milliseconds: 1800), () {
        if (mounted && _highlightedId == targetId) {
          setState(() => _highlightedId = null);
        }
      });
    });
  }

  void _scrollToBottom({bool animated = true}) {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted || !_scrollController.hasClients) return;
      final max = _scrollController.position.maxScrollExtent;
      if (animated) {
        _scrollController.animateTo(
          max,
          duration: const Duration(milliseconds: 220),
          curve: Curves.easeOut,
        );
      } else {
        _scrollController.jumpTo(max);
      }
    });
  }

  void _onTextChanged() {
    final text = _msgCtrl.text;
    final match = RegExp(r'(?:^|\s)@([a-zA-Z0-9_]*)$').firstMatch(text);
    final nextQuery = match?.group(1)?.toLowerCase();
    if (nextQuery != _mentionQuery) {
      setState(() => _mentionQuery = nextQuery);
    }
  }

  List<String> get _matchingFollowedUsers {
    if (_mentionQuery == null || widget.followedUsers.isEmpty) return const [];
    final q = _mentionQuery!;
    return widget.followedUsers
        .where((u) => q.isEmpty || u.toLowerCase().startsWith(q))
        .take(8)
        .toList();
  }

  void _insertMention(String username) {
    final clean = username.trim().replaceFirst('@', '');
    final text = _msgCtrl.text;
    final updated = text.replaceFirst(
      RegExp(r'@([a-zA-Z0-9_]*)$'),
      '@$clean ',
    );
    _selectedMentions.add(clean.toLowerCase());
    _msgCtrl.value = TextEditingValue(
      text: updated,
      selection: TextSelection.collapsed(offset: updated.length),
    );
    setState(() => _mentionQuery = null);
  }

  Future<void> _fetchMessages() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final resp = await widget.apiClient.fetchChatMessages(
        citySlug: widget.city.slug,
      );
      if (mounted) {
        setState(() {
          _messages = resp.messages;
          _chatAccess = resp.chatAccess;
        });
        _scrollToBottom(animated: false);
      }
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } catch (_) {
      if (mounted) {
        setState(() => _error = AppStrings.of(widget.lang).offlineError);
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<bool> _ensureAuth() async {
    final creds = widget.apiClient.cache.getAuthCredentials();
    if (creds.deviceToken != null && creds.deviceToken!.isNotEmpty) {
      return true;
    }
    if (widget.onRequireAuth != null) {
      final authed = await widget.onRequireAuth!();
      if (authed) await _fetchMessages();
      return authed;
    }
    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(AppStrings.of(widget.lang).claimUsernameFirst)),
      );
    }
    return false;
  }

  Future<void> _pickImage() async {
    try {
      final picked = await _imagePicker.pickImage(
        source: ImageSource.gallery,
        maxWidth: 720,
        imageQuality: 70,
      );
      if (picked == null) return;
      final bytes = await picked.readAsBytes();
      final b64 = base64Encode(bytes);
      if (mounted) {
        setState(() {
          _attachedImageDataUrl = 'data:image/jpeg;base64,$b64';
        });
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Could not pick image: $e')),
        );
      }
    }
  }

  Future<void> _attachCurrentLocation() async {
    double lat = widget.gpsLat ?? widget.city.lat;
    double lng = widget.gpsLng ?? widget.city.lng;
    if (widget.gpsLat == null || widget.gpsLng == null) {
      try {
        final pos = await Geolocator.getCurrentPosition(
          locationSettings: const LocationSettings(
            accuracy: LocationAccuracy.medium,
            timeLimit: Duration(seconds: 4),
          ),
        );
        lat = pos.latitude;
        lng = pos.longitude;
      } catch (_) {
        // Fallback to city center
      }
    }
    if (mounted) {
      setState(() {
        _attachedLocation = ChatSharedLocation(
          lat: lat,
          lng: lng,
          label: 'Near ${widget.city.localizedName(widget.lang)}',
        );
      });
    }
  }

  Future<void> _pickNearbyPin() async {
    if (widget.nearbyPins.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('No nearby pins loaded yet.')),
      );
      return;
    }
    final picked = await showModalBottomSheet<PinModel>(
      context: context,
      builder: (ctx) {
        final isDark = Theme.of(ctx).brightness == Brightness.dark;
        final borderColor =
            isDark ? GuzoPinColors.nightBorder : GuzoPinColors.borderSlate;
        return SafeArea(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 14, 16, 8),
                child: Row(
                  children: [
                    const Icon(Icons.push_pin_outlined,
                        size: 18, color: _deepBlue),
                    const SizedBox(width: 8),
                    Text(
                      AppStrings.of(widget.lang).sharePin,
                      style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ],
                ),
              ),
              Divider(height: 1, color: borderColor),
              Flexible(
                child: ListView.separated(
                  shrinkWrap: true,
                  itemCount: widget.nearbyPins.length,
                  separatorBuilder: (_, __) =>
                      Divider(height: 1, color: borderColor),
                  itemBuilder: (_, idx) {
                    final pin = widget.nearbyPins[idx];
                    return ListTile(
                      dense: true,
                      title: Text(
                        '${pin.fromPlace} → ${pin.toPlace}',
                        style: const TextStyle(fontWeight: FontWeight.w600),
                      ),
                      subtitle: Text(
                        '${AppStrings.of(widget.lang).transportLabel(pin.transportType)} · ${pin.fareLabel}',
                      ),
                      onTap: () => Navigator.of(ctx).pop(pin),
                    );
                  },
                ),
              ),
            ],
          ),
        );
      },
    );
    if (picked != null && mounted) {
      setState(() => _attachedPin = picked);
    }
  }

  Future<void> _sendMessage() async {
    final text = _msgCtrl.text.trim();
    final hasAttachments = _attachedImageDataUrl != null ||
        _attachedLocation != null ||
        _attachedPin != null;
    if ((text.isEmpty && !hasAttachments) || _sending) return;

    final authed = await _ensureAuth();
    if (!authed) return;

    final followedLower =
        widget.followedUsers.map((e) => e.toLowerCase()).toSet();
    final parsedMentions = RegExp(r'@([a-zA-Z0-9_]+)')
        .allMatches(text)
        .map((m) => m.group(1)!.toLowerCase())
        .where((u) => followedLower.contains(u))
        .toSet();
    parsedMentions.addAll(_selectedMentions.where(followedLower.contains));

    setState(() => _sending = true);
    try {
      final created = await widget.apiClient.postChatMessage(
        citySlug: widget.city.slug,
        message: text.isNotEmpty
            ? text
            : (_attachedPin != null
                ? 'Shared pin: ${_attachedPin!.fromPlace} → ${_attachedPin!.toPlace}'
                : _attachedLocation != null
                    ? 'Shared location: ${_attachedLocation!.label}'
                    : 'Shared photo'),
        sharedPinId: _attachedPin?.id,
        replyToId: _activeThreadId ?? _replyingTo?.id,
        imageDataUrl: _attachedImageDataUrl,
        mentions: parsedMentions.isNotEmpty ? parsedMentions.toList() : null,
        sharedLocation: _attachedLocation,
      );
      if (mounted) {
        _msgCtrl.clear();
        _selectedMentions.clear();
        setState(() {
          _messages = [..._messages, created];
          if (_activeThreadId == null) {
            _replyingTo = null;
          }
          _attachedImageDataUrl = null;
          _attachedLocation = null;
          _attachedPin = null;
          _mentionQuery = null;
        });
        _scrollToBottom();
      }
    } on ApiException catch (e) {
      if (mounted) {
        if (e.statusCode == 402 || e.statusCode == 403) {
          await _fetchMessages();
        }
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text(e.message)),
          );
        }
      }
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(AppStrings.of(widget.lang).offlineError)),
        );
      }
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  Future<void> _startProUpgrade() async {
    if (_upgrading) return;
    final authed = await _ensureAuth();
    if (!authed) return;

    setState(() => _upgrading = true);
    try {
      final checkout = await widget.apiClient.startProCheckout();
      if (!mounted) return;

      final res = await runChapaCheckoutFlow(
        context: context,
        apiClient: widget.apiClient,
        checkout: checkout,
        accentColor: _deepBlue,
      );
      if (!mounted) return;
      if (res != null && res.verified) {
        await _fetchMessages();
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
              content: Text('1-Year Pro unlocked! +25 Trust Boost applied.'),
            ),
          );
        }
      }
    } on ApiException catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(e.message)),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Checkout failed: $e')),
        );
      }
    } finally {
      if (mounted) setState(() => _upgrading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final strings = AppStrings.of(widget.lang);
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final cardColor = isDark ? GuzoPinColors.nightSurface : GuzoPinColors.pureWhite;
    final borderColor = isDark ? GuzoPinColors.nightBorder : GuzoPinColors.borderSlate;
    final textColor = isDark ? GuzoPinColors.nightText : GuzoPinColors.asphaltInk;
    final mutedColor = isDark ? GuzoPinColors.nightMuted : GuzoPinColors.mutedInk;
    final isLocked = _chatAccess != null && !_chatAccess!.unlocked;
    final currentUsername = widget.apiClient.cache.getAuthCredentials().username;
    final repliesByParent = _groupRepliesByParent();
    ChatMessageModel? activeThreadRoot;
    if (_activeThreadId != null) {
      for (final m in _messages) {
        if (m.id == _activeThreadId) {
          activeThreadRoot = m;
          break;
        }
      }
    }
    final displayMessages = activeThreadRoot != null
        ? [activeThreadRoot, ...(repliesByParent[activeThreadRoot.id] ?? const <ChatMessageModel>[])]
        : _messages;

    return Scaffold(
      appBar: AppBar(
        leading: activeThreadRoot != null
            ? IconButton(
                icon: const Icon(Icons.arrow_back_rounded),
                onPressed: () => setState(() => _activeThreadId = null),
              )
            : null,
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              activeThreadRoot != null
                  ? 'Thread · @${activeThreadRoot.authorUsername}'
                  : '${widget.city.localizedName(widget.lang)} · ${strings.communityChat}',
              style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
            ),
            Text(
              activeThreadRoot != null
                  ? '${(repliesByParent[activeThreadRoot.id] ?? const []).length} replies · Replying in thread'
                  : widget.city.region,
              style: TextStyle(fontSize: 11, color: mutedColor),
            ),
          ],
        ),
        bottom: const PreferredSize(
          preferredSize: Size.fromHeight(1),
          child: Divider(),
        ),
      ),
      body: SafeArea(
        top: false,
        bottom: true,
        child: Column(
          children: [
            if (_error != null)
              Container(
                width: double.infinity,
                padding:
                    const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                color: GuzoPinColors.anbessaAmber.withOpacity(0.14),
                child: Text(
                  _error!,
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    color: textColor,
                  ),
                ),
              ),
            Expanded(
              child: RefreshIndicator(
                onRefresh: _fetchMessages,
                child: _loading && _messages.isEmpty
                    ? const Center(child: CircularProgressIndicator())
                    : _messages.isEmpty
                        ? ListView(
                            padding: const EdgeInsets.all(24),
                            children: [
                              const SizedBox(height: 60),
                              Icon(
                                Icons.forum_outlined,
                                size: 44,
                                color: mutedColor,
                              ),
                              const SizedBox(height: 12),
                              Text(
                                strings.emptyChat,
                                textAlign: TextAlign.center,
                                style:
                                    TextStyle(fontSize: 14, color: mutedColor),
                              ),
                            ],
                          )
                        : ListView.separated(
                            controller: _scrollController,
                            padding: const EdgeInsets.all(14),
                            itemCount: displayMessages.length,
                            separatorBuilder: (_, __) =>
                                const SizedBox(height: 8),
                            itemBuilder: (context, index) {
                              final msg = displayMessages[index];
                              final isMe = currentUsername != null &&
                                  msg.authorUsername.toLowerCase() ==
                                      currentUsername.toLowerCase();
                              final replyCount =
                                  (repliesByParent[msg.id] ?? const []).length;
                              final itemKey = activeThreadRoot == null
                                  ? _msgKeys.putIfAbsent(
                                      msg.id, () => GlobalKey())
                                  : null;
                              return Dismissible(
                                key: ValueKey('swipe_${msg.id}_$index'),
                                direction: DismissDirection.startToEnd,
                                confirmDismiss: (_) async {
                                  if (!isLocked) {
                                    setState(() => _replyingTo = msg);
                                  }
                                  return false;
                                },
                                background: Container(
                                  alignment: Alignment.centerLeft,
                                  padding: const EdgeInsets.only(left: 16),
                                  child: const Icon(
                                    Icons.reply_rounded,
                                    color: _brightBlue,
                                  ),
                                ),
                                child: Container(
                                  key: itemKey,
                                  child: _ChatBubble(
                                    msg: msg,
                                    lang: widget.lang,
                                    ethCalendarEnabled:
                                        widget.ethCalendarEnabled,
                                    isMe: isMe,
                                    isDark: isDark,
                                    isHighlighted: _highlightedId == msg.id,
                                    inThreadView: activeThreadRoot != null,
                                    replyCount: replyCount,
                                    cardColor: cardColor,
                                    borderColor: borderColor,
                                    textColor: textColor,
                                    mutedColor: mutedColor,
                                    onReply: isLocked
                                        ? null
                                        : () =>
                                            setState(() => _replyingTo = msg),
                                    onTapQuote: msg.replyTo == null
                                        ? null
                                        : () => _jumpToMessage(msg.replyTo!.id),
                                    onOpenThread: replyCount > 0
                                        ? () => setState(
                                            () => _activeThreadId = msg.id)
                                        : null,
                                    onTapSharedPin: msg.sharedPin == null
                                        ? null
                                        : () {
                                            widget.onOpenPinById
                                                ?.call(msg.sharedPin!.id);
                                            Navigator.of(context).pop();
                                          },
                                  ),
                                ),
                              );
                            },
                          ),
              ),
            ),
            if (isLocked)
              _ChatLockedGate(
                access: _chatAccess!,
                strings: strings,
                upgrading: _upgrading,
                cardColor: cardColor,
                borderColor: borderColor,
                textColor: textColor,
                mutedColor: mutedColor,
                onSignIn: _ensureAuth,
                onUpgradePro: _startProUpgrade,
              )
            else ...[
              // Mention picker (followed users only)
              if (_matchingFollowedUsers.isNotEmpty)
                Container(
                  width: double.infinity,
                  padding:
                      const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                  decoration: BoxDecoration(
                    color: cardColor,
                    border: Border(top: BorderSide(color: borderColor)),
                  ),
                  child: SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    child: Row(
                      children: _matchingFollowedUsers.map((u) {
                        return Padding(
                          padding: const EdgeInsets.only(right: 8),
                          child: InkWell(
                            onTap: () => _insertMention(u),
                            borderRadius: BorderRadius.circular(8),
                            child: Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 10,
                                vertical: 5,
                              ),
                              decoration: BoxDecoration(
                                color: _brightBlue.withOpacity(0.1),
                                borderRadius: BorderRadius.circular(8),
                                border: Border.all(
                                  color: _skyBlue.withOpacity(0.5),
                                ),
                              ),
                              child: Text(
                                '@$u',
                                style: const TextStyle(
                                  fontSize: 12.5,
                                  fontWeight: FontWeight.w700,
                                  color: _deepBlue,
                                ),
                              ),
                            ),
                          ),
                        );
                      }).toList(),
                    ),
                  ),
                ),
              // Quoted reply preview
              if (_replyingTo != null)
                Container(
                  padding: const EdgeInsets.fromLTRB(12, 8, 8, 8),
                  decoration: BoxDecoration(
                    color: cardColor,
                    border: Border(top: BorderSide(color: borderColor)),
                  ),
                  child: Row(
                    children: [
                      Container(
                        width: 3,
                        height: 32,
                        color: _brightBlue,
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              '${strings.replyingTo} @${_replyingTo!.authorUsername}',
                              style: const TextStyle(
                                fontSize: 11.5,
                                fontWeight: FontWeight.w700,
                                color: _deepBlue,
                              ),
                            ),
                            Text(
                              _replyingTo!.message,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(fontSize: 12, color: mutedColor),
                            ),
                          ],
                        ),
                      ),
                      IconButton(
                        onPressed: () => setState(() => _replyingTo = null),
                        icon: Icon(Icons.close, size: 18, color: mutedColor),
                        visualDensity: VisualDensity.compact,
                      ),
                    ],
                  ),
                ),
              // Attachment preview strip
              if (_attachedImageDataUrl != null ||
                  _attachedLocation != null ||
                  _attachedPin != null)
                Container(
                  width: double.infinity,
                  padding:
                      const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                  decoration: BoxDecoration(
                    color: cardColor,
                    border: Border(top: BorderSide(color: borderColor)),
                  ),
                  child: Wrap(
                    spacing: 8,
                    runSpacing: 6,
                    children: [
                      if (_attachedImageDataUrl != null)
                        _AttachmentTag(
                          icon: Icons.image_outlined,
                          label: 'Photo attached',
                          onRemove: () =>
                              setState(() => _attachedImageDataUrl = null),
                        ),
                      if (_attachedLocation != null)
                        _AttachmentTag(
                          icon: Icons.location_on_outlined,
                          label: _attachedLocation!.label,
                          onRemove: () =>
                              setState(() => _attachedLocation = null),
                        ),
                      if (_attachedPin != null)
                        _AttachmentTag(
                          icon: Icons.push_pin_outlined,
                          label:
                              '${_attachedPin!.fromPlace} → ${_attachedPin!.toPlace}',
                          onRemove: () => setState(() => _attachedPin = null),
                        ),
                    ],
                  ),
                ),
              // Composer bar
              Container(
                padding: EdgeInsets.fromLTRB(
                  8,
                  6,
                  10,
                  8 + MediaQuery.of(context).padding.bottom,
                ),
                decoration: BoxDecoration(
                  color: cardColor,
                  border: Border(top: BorderSide(color: borderColor)),
                ),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Row(
                      children: [
                        IconButton(
                          tooltip: 'Attach photo',
                          onPressed: _sending ? null : _pickImage,
                          visualDensity: VisualDensity.compact,
                          icon: Icon(
                            Icons.image_outlined,
                            size: 20,
                            color: _attachedImageDataUrl != null
                                ? _deepBlue
                                : mutedColor,
                          ),
                        ),
                        IconButton(
                          tooltip: strings.shareLocation,
                          onPressed: _sending ? null : _attachCurrentLocation,
                          visualDensity: VisualDensity.compact,
                          icon: Icon(
                            Icons.my_location_outlined,
                            size: 20,
                            color: _attachedLocation != null
                                ? _deepBlue
                                : mutedColor,
                          ),
                        ),
                        IconButton(
                          tooltip: strings.sharePin,
                          onPressed: _sending ? null : _pickNearbyPin,
                          visualDensity: VisualDensity.compact,
                          icon: Icon(
                            Icons.push_pin_outlined,
                            size: 20,
                            color:
                                _attachedPin != null ? _deepBlue : mutedColor,
                          ),
                        ),
                        Expanded(
                          child: TextField(
                            controller: _msgCtrl,
                            maxLines: 3,
                            minLines: 1,
                            textInputAction: TextInputAction.send,
                            onSubmitted: (_) => _sendMessage(),
                            decoration: InputDecoration(
                              hintText: strings.writeMessageHint,
                              isDense: true,
                              contentPadding: const EdgeInsets.symmetric(
                                horizontal: 12,
                                vertical: 10,
                              ),
                              border: OutlineInputBorder(
                                borderRadius: BorderRadius.circular(10),
                                borderSide: BorderSide(color: borderColor),
                              ),
                            ),
                          ),
                        ),
                        const SizedBox(width: 6),
                        ElevatedButton(
                          onPressed: _sending ? null : _sendMessage,
                          style: ElevatedButton.styleFrom(
                            backgroundColor: _deepBlue,
                            foregroundColor: Colors.white,
                            elevation: 0,
                            padding: const EdgeInsets.symmetric(
                              horizontal: 14,
                              vertical: 11,
                            ),
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(10),
                            ),
                          ),
                          child: _sending
                              ? const SizedBox(
                                  width: 16,
                                  height: 16,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                    color: Colors.white,
                                  ),
                                )
                              : Text(
                                  strings.send,
                                  style: const TextStyle(
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _ChatBubble extends StatelessWidget {
  static const Color _brightBlue = Color(0xFF2C7DA0);
  static const Color _deepBlue = Color(0xFF1B4965);
  static const Color _terracotta = Color(0xFFC4532D);

  final ChatMessageModel msg;
  final AppLang lang;
  final bool ethCalendarEnabled;
  final bool isMe;
  final bool isDark;
  final bool isHighlighted;
  final bool inThreadView;
  final int replyCount;
  final Color cardColor;
  final Color borderColor;
  final Color textColor;
  final Color mutedColor;
  final VoidCallback? onReply;
  final VoidCallback? onTapQuote;
  final VoidCallback? onOpenThread;
  final VoidCallback? onTapSharedPin;

  const _ChatBubble({
    required this.msg,
    required this.lang,
    required this.ethCalendarEnabled,
    required this.isMe,
    required this.isDark,
    required this.isHighlighted,
    required this.inThreadView,
    required this.replyCount,
    required this.cardColor,
    required this.borderColor,
    required this.textColor,
    required this.mutedColor,
    this.onReply,
    this.onTapQuote,
    this.onOpenThread,
    this.onTapSharedPin,
  });

  Uint8List? _decodeImage(String? dataUrl) {
    if (dataUrl == null || dataUrl.isEmpty) return null;
    try {
      final idx = dataUrl.indexOf('base64,');
      final raw = idx >= 0 ? dataUrl.substring(idx + 7) : dataUrl;
      return base64Decode(raw);
    } catch (_) {
      return null;
    }
  }

  List<TextSpan> _buildMessageSpans(String text) {
    final spans = <TextSpan>[];
    final regex = RegExp(r'(@[a-zA-Z0-9_]+)');
    int lastEnd = 0;
    for (final match in regex.allMatches(text)) {
      if (match.start > lastEnd) {
        spans.add(TextSpan(text: text.substring(lastEnd, match.start)));
      }
      spans.add(
        TextSpan(
          text: match.group(0),
          style: const TextStyle(
            color: _deepBlue,
            fontWeight: FontWeight.w700,
          ),
        ),
      );
      lastEnd = match.end;
    }
    if (lastEnd < text.length) {
      spans.add(TextSpan(text: text.substring(lastEnd)));
    }
    return spans;
  }

  @override
  Widget build(BuildContext context) {
    final timeLabel = EthiopianDateTime.formatTimestamp(
      msg.createdAt,
      lang: lang,
      useEthiopianCalendar: ethCalendarEnabled,
    );
    final imageBytes = _decodeImage(msg.imageDataUrl);
    final isReply = msg.replyTo != null;

    final Color surfaceColor = isReply
        ? _terracotta.withOpacity(isDark ? 0.16 : 0.08)
        : isMe
            ? _brightBlue.withOpacity(isDark ? 0.20 : 0.10)
            : cardColor;
    final Color activeBorderColor = isHighlighted
        ? _terracotta
        : isReply
            ? _terracotta.withOpacity(0.32)
            : isMe
                ? _brightBlue.withOpacity(0.35)
                : borderColor;

    return Container(
      margin: isReply ? const EdgeInsets.only(left: 14) : EdgeInsets.zero,
      padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 10),
      decoration: BoxDecoration(
        color: surfaceColor,
        borderRadius: isReply
            ? const BorderRadius.only(
                topLeft: Radius.circular(6),
                topRight: Radius.circular(14),
                bottomLeft: Radius.circular(6),
                bottomRight: Radius.circular(14),
              )
            : isMe
                ? const BorderRadius.only(
                    topLeft: Radius.circular(16),
                    topRight: Radius.circular(4),
                    bottomLeft: Radius.circular(16),
                    bottomRight: Radius.circular(16),
                  )
                : const BorderRadius.only(
                    topLeft: Radius.circular(4),
                    topRight: Radius.circular(16),
                    bottomLeft: Radius.circular(16),
                    bottomRight: Radius.circular(16),
                  ),
        border: Border(
          top: BorderSide(
            color: activeBorderColor,
            width: isHighlighted ? 2.0 : 1.0,
          ),
          right: BorderSide(
            color: activeBorderColor,
            width: isHighlighted ? 2.0 : 1.0,
          ),
          bottom: BorderSide(
            color: activeBorderColor,
            width: isHighlighted ? 2.0 : 1.0,
          ),
          left: BorderSide(
            color: isHighlighted
                ? _terracotta
                : isReply
                    ? _terracotta
                    : activeBorderColor,
            width: isReply ? 3.5 : (isHighlighted ? 2.0 : 1.0),
          ),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Wrap(
                  spacing: 6,
                  runSpacing: 2,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    Text(
                      '@${msg.authorUsername}${isMe ? " (you)" : ""}',
                      style: TextStyle(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w700,
                        color: isReply ? _terracotta : _deepBlue,
                      ),
                    ),
                    if (isReply)
                      Container(
                        padding: const EdgeInsets.symmetric(
                            horizontal: 5, vertical: 1),
                        decoration: BoxDecoration(
                          color: _terracotta.withOpacity(0.14),
                          borderRadius: BorderRadius.circular(4),
                        ),
                        child: const Text(
                          'THREAD',
                          style: TextStyle(
                            fontSize: 9,
                            fontWeight: FontWeight.w800,
                            color: _terracotta,
                            letterSpacing: 0.4,
                          ),
                        ),
                      ),
                    Text(
                      msg.authorTier.label,
                      style: TextStyle(
                        fontSize: 11,
                        color: mutedColor,
                      ),
                    ),
                  ],
                ),
              ),
              if (onReply != null)
                InkWell(
                  onTap: onReply,
                  borderRadius: BorderRadius.circular(6),
                  child: Padding(
                    padding: const EdgeInsets.all(4),
                    child: Icon(
                      Icons.reply_rounded,
                      size: 16,
                      color: mutedColor,
                    ),
                  ),
                ),
            ],
          ),
          if (msg.replyTo != null && !inThreadView) ...[
            const SizedBox(height: 6),
            InkWell(
              onTap: onTapQuote,
              borderRadius: BorderRadius.circular(8),
              child: Container(
                width: double.infinity,
                padding: const EdgeInsets.fromLTRB(9, 5, 9, 5),
                decoration: BoxDecoration(
                  color: _terracotta.withOpacity(0.08),
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: _terracotta.withOpacity(0.24)),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          '↳ @${msg.replyTo!.username}',
                          style: const TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w700,
                            color: _terracotta,
                          ),
                        ),
                        const Text(
                          'Jump ↗',
                          style: TextStyle(
                            fontSize: 10,
                            fontWeight: FontWeight.w600,
                            color: _terracotta,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 1),
                    Text(
                      msg.replyTo!.text,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(fontSize: 11.5, color: mutedColor),
                    ),
                  ],
                ),
              ),
            ),
          ],
          if (msg.message.isNotEmpty) ...[
            const SizedBox(height: 6),
            RichText(
              text: TextSpan(
                style: TextStyle(
                  fontSize: 14,
                  color: textColor,
                  height: 1.35,
                ),
                children: _buildMessageSpans(msg.message),
              ),
            ),
          ],
          if (imageBytes != null) ...[
            const SizedBox(height: 8),
            ClipRRect(
              borderRadius: BorderRadius.circular(10),
              child: Image.memory(
                imageBytes,
                fit: BoxFit.cover,
                width: double.infinity,
                height: 180,
                errorBuilder: (_, __, ___) => const SizedBox.shrink(),
              ),
            ),
          ],
          if (msg.sharedLocation != null) ...[
            const SizedBox(height: 8),
            Container(
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: _brightBlue.withOpacity(0.06),
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: borderColor),
              ),
              child: Row(
                children: [
                  const Icon(
                    Icons.location_on_outlined,
                    size: 18,
                    color: _deepBlue,
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          msg.sharedLocation!.label,
                          style: TextStyle(
                            fontSize: 12.5,
                            fontWeight: FontWeight.w700,
                            color: textColor,
                          ),
                        ),
                        Text(
                          '${msg.sharedLocation!.lat.toStringAsFixed(4)}, ${msg.sharedLocation!.lng.toStringAsFixed(4)}',
                          style: TextStyle(
                            fontSize: 11,
                            color: mutedColor,
                            fontFeatures: GuzoPinTheme.tabularNums,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ],
          if (msg.sharedPin != null) ...[
            const SizedBox(height: 8),
            InkWell(
              onTap: onTapSharedPin,
              borderRadius: BorderRadius.circular(10),
              child: Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: _brightBlue.withOpacity(0.08),
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: _brightBlue.withOpacity(0.45)),
                ),
                child: Row(
                  children: [
                    const Icon(
                      Icons.push_pin_outlined,
                      size: 18,
                      color: _deepBlue,
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            '${msg.sharedPin!.fromPlace} → ${msg.sharedPin!.toPlace}',
                            style: TextStyle(
                              fontSize: 13,
                              fontWeight: FontWeight.w700,
                              color: textColor,
                            ),
                          ),
                          Text(
                            '${AppStrings.of(lang).transportLabel(msg.sharedPin!.transportType)}${msg.sharedPin!.fareLabel != null ? ' · ${msg.sharedPin!.fareLabel}' : ''}',
                            style: TextStyle(
                              fontSize: 11.5,
                              color: mutedColor,
                              fontFeatures: GuzoPinTheme.tabularNums,
                            ),
                          ),
                        ],
                      ),
                    ),
                    const Icon(
                      Icons.open_in_new_rounded,
                      size: 16,
                      color: _deepBlue,
                    ),
                  ],
                ),
              ),
            ),
          ] else if (msg.pinSummary != null && msg.pinSummary!.isNotEmpty) ...[
            const SizedBox(height: 6),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
              decoration: BoxDecoration(
                color: GuzoPinColors.anbessaAmber.withOpacity(0.12),
                borderRadius: BorderRadius.circular(6),
                border: Border.all(
                  color: GuzoPinColors.anbessaAmber.withOpacity(0.3),
                ),
              ),
              child: Text(
                msg.pinSummary!,
                softWrap: true,
                style: const TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w600,
                  color: GuzoPinColors.anbessaAmber,
                ),
              ),
            ),
          ],
          const SizedBox(height: 6),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                timeLabel,
                style: TextStyle(
                  fontSize: 10.5,
                  color: mutedColor,
                  fontFeatures: GuzoPinTheme.tabularNums,
                ),
              ),
              if (!inThreadView && replyCount > 0 && onOpenThread != null)
                InkWell(
                  onTap: onOpenThread,
                  borderRadius: BorderRadius.circular(999),
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                        horizontal: 9, vertical: 3),
                    decoration: BoxDecoration(
                      color: _terracotta.withOpacity(0.12),
                      borderRadius: BorderRadius.circular(999),
                      border: Border.all(
                          color: _terracotta.withOpacity(0.30)),
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Icon(
                          Icons.forum_outlined,
                          size: 12,
                          color: _terracotta,
                        ),
                        const SizedBox(width: 4),
                        Text(
                          '$replyCount ${replyCount == 1 ? 'reply' : 'replies'} · Thread ›',
                          style: const TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w700,
                            color: _terracotta,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
            ],
          ),
            style: TextStyle(
              fontSize: 11,
              color: mutedColor,
              fontFeatures: GuzoPinTheme.tabularNums,
            ),
          ),
        ],
      ),
    );
  }
}

class _ChatLockedGate extends StatelessWidget {
  static const Color _brightBlue = Color(0xFF3B82F6);
  static const Color _deepBlue = Color(0xFF2563EB);

  final ChatAccessInfo access;
  final AppStrings strings;
  final bool upgrading;
  final Color cardColor;
  final Color borderColor;
  final Color textColor;
  final Color mutedColor;
  final VoidCallback onSignIn;
  final VoidCallback onUpgradePro;

  const _ChatLockedGate({
    required this.access,
    required this.strings,
    required this.upgrading,
    required this.cardColor,
    required this.borderColor,
    required this.textColor,
    required this.mutedColor,
    required this.onSignIn,
    required this.onUpgradePro,
  });

  @override
  Widget build(BuildContext context) {
    final isUnauth = access.reason == 'unauthenticated';
    return Container(
      width: double.infinity,
      padding: EdgeInsets.fromLTRB(
        16,
        14,
        16,
        14 + MediaQuery.of(context).padding.bottom,
      ),
      decoration: BoxDecoration(
        color: cardColor,
        border: Border(top: BorderSide(color: borderColor)),
      ),
      child: Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: _brightBlue.withOpacity(0.08),
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: _brightBlue.withOpacity(0.45)),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          mainAxisSize: MainAxisSize.min,
          children: [
            Row(
              children: [
                const Icon(Icons.lock_outline_rounded,
                    size: 18, color: _deepBlue),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    isUnauth
                        ? strings.claimUsernameFirst
                        : strings.trialEndedTitle,
                    style: TextStyle(
                      fontSize: 14.5,
                      fontWeight: FontWeight.w800,
                      color: textColor,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 4),
            Text(
              isUnauth
                  ? 'Claim a @username to start your 14-day free City Chat trial.'
                  : 'Upgrade to 1-Year Pro (199 ETB/yr via Chapa Testnet) to unlock City Chat + +25 Trust Boost.',
              style: TextStyle(fontSize: 12.5, color: mutedColor, height: 1.35),
            ),
            const SizedBox(height: 10),
            ElevatedButton(
              onPressed: upgrading ? null : (isUnauth ? onSignIn : onUpgradePro),
              style: ElevatedButton.styleFrom(
                backgroundColor: _deepBlue,
                foregroundColor: Colors.white,
                elevation: 0,
                padding: const EdgeInsets.symmetric(vertical: 12),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(10),
                ),
              ),
              child: upgrading
                  ? const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(
                        strokeWidth: 2,
                        color: Colors.white,
                      ),
                    )
                  : Text(
                      isUnauth ? strings.claimUser : strings.upgradeProChapa,
                      style: const TextStyle(fontWeight: FontWeight.w700),
                    ),
            ),
          ],
        ),
      ),
    );
  }
}

class _AttachmentTag extends StatelessWidget {
  static const Color _deepBlue = Color(0xFF2563EB);
  static const Color _brightBlue = Color(0xFF3B82F6);

  final IconData icon;
  final String label;
  final VoidCallback onRemove;

  const _AttachmentTag({
    required this.icon,
    required this.label,
    required this.onRemove,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: _brightBlue.withOpacity(0.1),
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: _brightBlue.withOpacity(0.4)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 14, color: _deepBlue),
          const SizedBox(width: 4),
          ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 160),
            child: Text(
              label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                fontSize: 11.5,
                fontWeight: FontWeight.w600,
                color: _deepBlue,
              ),
            ),
          ),
          const SizedBox(width: 4),
          InkWell(
            onTap: onRemove,
            child: const Icon(Icons.close, size: 14, color: _deepBlue),
          ),
        ],
      ),
    );
  }
}
