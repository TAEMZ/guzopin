import 'dart:async';

import 'package:flutter/material.dart';

import '../l10n/app_strings.dart';
import '../models/ethiopian_cities.dart';
import '../models/guzopin_models.dart';
import '../services/api_client.dart';

/// Debounced, city-scoped place autocomplete field (matches local city hubs
/// plus Gebeta Geocoding places inside [activeCity]).
class PlaceAutocompleteField extends StatefulWidget {
  final TextEditingController controller;
  final GuzoPinApiClient apiClient;
  final EthiopianCity activeCity;
  final AppLang lang;
  final String labelText;
  final String hintText;
  final bool isDense;
  final InputDecoration? decoration;
  final TextStyle? style;
  final TextInputAction? textInputAction;
  final ValueChanged<String>? onSubmitted;
  final double? dropdownWidth;
  final ValueChanged<GeocodeResult>? onSelected;

  const PlaceAutocompleteField({
    super.key,
    required this.controller,
    required this.apiClient,
    required this.activeCity,
    required this.lang,
    required this.labelText,
    required this.hintText,
    this.isDense = false,
    this.decoration,
    this.style,
    this.textInputAction,
    this.onSubmitted,
    this.dropdownWidth,
    this.onSelected,
  });

  @override
  State<PlaceAutocompleteField> createState() => _PlaceAutocompleteFieldState();
}

class _PlaceAutocompleteFieldState extends State<PlaceAutocompleteField> {
  final FocusNode _focusNode = FocusNode();
  final LayerLink _layerLink = LayerLink();
  OverlayEntry? _overlayEntry;
  Timer? _debounce;
  List<GeocodeResult> _suggestions = const [];
  bool _suppressNext = false;

  @override
  void initState() {
    super.initState();
    _focusNode.addListener(() {
      if (!_focusNode.hasFocus && mounted) {
        Future.delayed(const Duration(milliseconds: 160), () {
          if (mounted && !_focusNode.hasFocus) {
            _setSuggestions(const []);
          }
        });
      }
    });
  }

  @override
  void dispose() {
    _removeOverlay();
    _debounce?.cancel();
    _focusNode.dispose();
    super.dispose();
  }

  void _removeOverlay() {
    _overlayEntry?.remove();
    _overlayEntry = null;
  }

  void _setSuggestions(List<GeocodeResult> next) {
    _suggestions = next;
    _removeOverlay();
    if (next.isEmpty || !mounted) return;
    _overlayEntry = _buildOverlayEntry();
    Overlay.of(context, rootOverlay: true).insert(_overlayEntry!);
  }

  void _onChanged(String raw) {
    if (_suppressNext) {
      _suppressNext = false;
      return;
    }
    _debounce?.cancel();
    final q = raw.trim();
    if (q.length < 2) {
      _setSuggestions(const []);
      return;
    }

    final qLower = q.toLowerCase();
    final localHubs = widget.activeCity.hubs
        .where((h) =>
            h.name.toLowerCase().contains(qLower) ||
            h.nameAm.toLowerCase().contains(qLower))
        .map(
          (h) => GeocodeResult(
            name: widget.lang == AppLang.am ? h.nameAm : h.name,
            displayName:
                '${widget.lang == AppLang.am ? h.nameAm : h.name}, ${widget.activeCity.name}',
            lat: h.lat,
            lng: h.lng,
            provider: 'local',
          ),
        )
        .toList();

    if (localHubs.isNotEmpty) {
      _setSuggestions(localHubs.take(5).toList());
    }

    _debounce = Timer(const Duration(milliseconds: 240), () async {
      try {
        final remote = await widget.apiClient.geocode(
          q,
          city: widget.activeCity.slug,
        );
        if (!mounted || !_focusNode.hasFocus) return;
        final merged = <GeocodeResult>[];
        final seen = <String>{};
        for (final item in [...localHubs, ...remote]) {
          final k = item.name.trim().toLowerCase();
          if (seen.add(k)) merged.add(item);
        }
        _setSuggestions(merged.take(5).toList());
      } catch (_) {}
    });
  }

  OverlayEntry _buildOverlayEntry() {
    final renderBox = context.findRenderObject() as RenderBox?;
    final width = widget.dropdownWidth ?? renderBox?.size.width ?? 260;
    final height = renderBox?.size.height ?? 44;
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final cardBg = isDark ? const Color(0xFF19222D) : Colors.white;
    final borderColor =
        isDark ? const Color(0xFF283546) : const Color(0xFFE2E8F0);
    final textColor =
        isDark ? const Color(0xFFF1F5F9) : const Color(0xFF14191F);
    final mutedColor =
        isDark ? const Color(0xFF94A3B8) : const Color(0xFF64748B);

    return OverlayEntry(
      builder: (_) => Positioned(
        width: width,
        child: CompositedTransformFollower(
          link: _layerLink,
          showWhenUnlinked: false,
          offset: Offset(0, height + 6),
          child: Material(
            color: Colors.transparent,
            child: Container(
              constraints: const BoxConstraints(maxHeight: 200),
              decoration: BoxDecoration(
                color: cardBg,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: borderColor),
                boxShadow: [
                  BoxShadow(
                    color: Colors.black.withOpacity(0.18),
                    blurRadius: 12,
                    offset: const Offset(0, 6),
                  ),
                ],
              ),
              child: ListView.separated(
                shrinkWrap: true,
                padding: const EdgeInsets.symmetric(vertical: 4),
                itemCount: _suggestions.length,
                separatorBuilder: (_, __) =>
                    Divider(height: 1, color: borderColor.withOpacity(0.6)),
                itemBuilder: (_, idx) {
                  final item = _suggestions[idx];
                  return InkWell(
                    onTap: () {
                      _suppressNext = true;
                      widget.controller.text = item.name;
                      widget.controller.selection = TextSelection.collapsed(
                        offset: item.name.length,
                      );
                      widget.onSelected?.call(item);
                      _setSuggestions(const []);
                      _focusNode.unfocus();
                    },
                    child: Padding(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 8,
                      ),
                      child: Row(
                        children: [
                          const Icon(
                            Icons.location_on_outlined,
                            size: 16,
                            color: Color(0xFF3B82F6),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  item.name,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(
                                    fontSize: 12.5,
                                    fontWeight: FontWeight.w700,
                                    color: textColor,
                                  ),
                                ),
                                Text(
                                  item.displayName,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(
                                    fontSize: 10.5,
                                    color: mutedColor,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  );
                },
              ),
            ),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return CompositedTransformTarget(
      link: _layerLink,
      child: TextField(
        controller: widget.controller,
        focusNode: _focusNode,
        onChanged: _onChanged,
        textInputAction: widget.textInputAction,
        onSubmitted: widget.onSubmitted,
        style: widget.style,
        decoration: widget.decoration ??
            InputDecoration(
              labelText: widget.labelText,
              hintText: widget.hintText,
              isDense: widget.isDense,
            ),
      ),
    );
  }
}
