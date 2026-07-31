import 'package:customer_app/src/data/customer_gateway.dart';
import 'package:customer_app/src/domain/customer_models.dart';
import 'package:flutter/material.dart';
import 'package:mobile_core/mobile_core.dart';
import 'package:mobile_design_system/mobile_design_system.dart';

class AddressesPage extends StatefulWidget {
  const AddressesPage({
    required this.gateway,
    this.selectable = false,
    super.key,
  });
  final CustomerGateway gateway;
  final bool selectable;

  @override
  State<AddressesPage> createState() => _AddressesPageState();
}

class _AddressesPageState extends State<AddressesPage> {
  late Future<List<CustomerAddress>> future;

  @override
  void initState() {
    super.initState();
    future = widget.gateway.addresses();
  }

  void reload() => setState(() => future = widget.gateway.addresses());

  Future<void> edit([CustomerAddress? current]) async {
    final value = await showModalBottomSheet<Map<String, dynamic>>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: AppColors.background,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (_) => _AddressEditor(current: current),
    );
    if (value == null || !mounted) return;
    try {
      await widget.gateway.saveAddress(value, current?.id);
      reload();
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(apiErrorMessage(error))));
    }
  }

  Future<void> remove(CustomerAddress address) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('تحذف العنوان؟'),
        content: Text('العنوان «${address.label}» هيتشال من عناوينك المحفوظة.'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('رجوع'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('احذف'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    try {
      await widget.gateway.deleteAddress(address.id);
      reload();
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(apiErrorMessage(error))));
      }
    }
  }

  @override
  Widget build(BuildContext context) => AppPage(
    title: widget.selectable ? 'اختار عنوان التوصيل' : 'العناوين',
    actions: [
      IconButton(
        onPressed: () => edit(),
        icon: const Icon(Icons.add_location_alt_outlined),
        tooltip: 'ضيف عنوان',
      ),
    ],
    child: FutureBuilder<List<CustomerAddress>>(
      future: future,
      builder: (_, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const LoadingList();
        }
        if (snapshot.hasError) {
          return ErrorPanel(
            message: apiErrorMessage(snapshot.error!),
            onRetry: reload,
          );
        }
        final values = snapshot.data ?? const <CustomerAddress>[];
        if (values.isEmpty) {
          return EmptyPanel(
            title: 'مفيش عناوين محفوظة',
            message: 'ضيف عنوان واضح داخل نطاق الخدمة علشان تعمل طلب أسرع.',
            icon: Icons.location_off_outlined,
            action: MayoButton(
              label: 'ضيف عنوان',
              expand: false,
              onPressed: () => edit(),
            ),
          );
        }
        return RefreshIndicator(
          onRefresh: () async => reload(),
          child: ListView.separated(
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 100),
            itemCount: values.length,
            separatorBuilder: (context, index) => const SizedBox(height: 12),
            itemBuilder: (_, index) {
              final item = values[index];
              return Card(
                child: ListTile(
                  minVerticalPadding: 16,
                  onTap: widget.selectable
                      ? () => Navigator.pop(context, item)
                      : null,
                  leading: CircleAvatar(
                    backgroundColor: AppColors.accent.withValues(alpha: .1),
                    child: const Icon(
                      Icons.location_on_outlined,
                      color: AppColors.accentDark,
                    ),
                  ),
                  title: Row(
                    children: [
                      Expanded(
                        child: Text(
                          item.label,
                          style: const TextStyle(fontWeight: FontWeight.w700),
                        ),
                      ),
                      if (item.isDefault)
                        const StatusChip('الافتراضي', color: AppColors.success),
                    ],
                  ),
                  subtitle: Text(item.formattedAddress),
                  trailing: widget.selectable
                      ? const Icon(Icons.chevron_left)
                      : PopupMenuButton<String>(
                          tooltip: 'خيارات العنوان',
                          onSelected: (value) =>
                              value == 'edit' ? edit(item) : remove(item),
                          itemBuilder: (_) => const [
                            PopupMenuItem(value: 'edit', child: Text('تعديل')),
                            PopupMenuItem(value: 'delete', child: Text('حذف')),
                          ],
                        ),
                ),
              );
            },
          ),
        );
      },
    ),
  );
}

class _AddressEditor extends StatefulWidget {
  const _AddressEditor({this.current});
  final CustomerAddress? current;

  @override
  State<_AddressEditor> createState() => _AddressEditorState();
}

class _AddressEditorState extends State<_AddressEditor> {
  late final label = TextEditingController(text: widget.current?.label);
  late final address = TextEditingController(
    text: widget.current?.formattedAddress,
  );
  late final latitude = TextEditingController(
    text: widget.current?.latitude.toString() ?? '30.0444',
  );
  late final longitude = TextEditingController(
    text: widget.current?.longitude.toString() ?? '31.2357',
  );
  String? error;

  @override
  void dispose() {
    label.dispose();
    address.dispose();
    latitude.dispose();
    longitude.dispose();
    super.dispose();
  }

  void submit() {
    final lat = double.tryParse(latitude.text);
    final lng = double.tryParse(longitude.text);
    if (label.text.trim().isEmpty ||
        address.text.trim().isEmpty ||
        lat == null ||
        lng == null) {
      setState(() => error = 'كمل اسم العنوان وتفاصيله والإحداثيات الصحيحة');
      return;
    }
    Navigator.pop(context, {
      'label': label.text.trim(),
      'formattedAddress': address.text.trim(),
      'latitude': lat,
      'longitude': lng,
    });
  }

  @override
  Widget build(BuildContext context) => DraggableScrollableSheet(
    expand: false,
    initialChildSize: .75,
    maxChildSize: .92,
    minChildSize: .5,
    builder: (_, controller) => SingleChildScrollView(
      controller: controller,
      keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
      padding: EdgeInsets.fromLTRB(
        20,
        16,
        20,
        MediaQuery.viewInsetsOf(context).bottom + 24,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Center(
            child: Container(
              width: 40,
              height: 4,
              decoration: BoxDecoration(
                color: AppColors.border,
                borderRadius: BorderRadius.circular(4),
              ),
            ),
          ),
          const SizedBox(height: 20),
          Text(
            widget.current == null ? 'ضيف عنوان' : 'عدل العنوان',
            style: Theme.of(context).textTheme.headlineMedium,
          ),
          const SizedBox(height: 16),
          TextField(
            controller: label,
            textInputAction: TextInputAction.next,
            decoration: const InputDecoration(labelText: 'اسم العنوان'),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: address,
            maxLines: 2,
            textInputAction: TextInputAction.next,
            decoration: const InputDecoration(labelText: 'العنوان بالتفصيل'),
          ),
          if (AppEnvironment.developmentTools) ...[
            const SizedBox(height: 12),
            ExpansionTile(
              tilePadding: EdgeInsets.zero,
              title: const Text('إحداثيات التطوير المحلية فقط'),
              children: [
                Directionality(
                  textDirection: TextDirection.ltr,
                  child: TextField(
                    controller: latitude,
                    keyboardType: const TextInputType.numberWithOptions(
                      decimal: true,
                      signed: true,
                    ),
                    decoration: const InputDecoration(labelText: 'Latitude'),
                  ),
                ),
                const SizedBox(height: 8),
                Directionality(
                  textDirection: TextDirection.ltr,
                  child: TextField(
                    controller: longitude,
                    keyboardType: const TextInputType.numberWithOptions(
                      decimal: true,
                      signed: true,
                    ),
                    decoration: const InputDecoration(labelText: 'Longitude'),
                  ),
                ),
              ],
            ),
          ],
          if (error != null)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 12),
              child: Text(
                error!,
                style: const TextStyle(color: AppColors.error),
              ),
            ),
          const SizedBox(height: 16),
          MayoButton(label: 'حفظ العنوان', onPressed: submit),
        ],
      ),
    ),
  );
}
