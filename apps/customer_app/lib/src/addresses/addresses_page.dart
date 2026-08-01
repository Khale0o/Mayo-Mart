import 'package:api_client/api_client.dart';
import 'package:flutter/material.dart';

import 'address_controllers.dart';
import 'address_form_page.dart';
import 'address_models.dart';
import 'address_repository.dart';
import 'location_service.dart';

class AddressesPage extends StatefulWidget {
  const AddressesPage({
    required this.api,
    this.selectable = false,
    this.repository,
    this.locationService,
    super.key,
  });
  final ApiClient api;
  final bool selectable;
  final AddressRepository? repository;
  final LocationPermissionService? locationService;

  @override
  State<AddressesPage> createState() => _AddressesPageState();
}

class _AddressesPageState extends State<AddressesPage> {
  late final AddressRepository repository =
      widget.repository ?? ApiAddressRepository(widget.api);
  late final LocationPermissionService location =
      widget.locationService ?? const DeviceLocationPermissionService();
  late final AddressListController controller = AddressListController(
    repository,
  )..load();

  @override
  void dispose() {
    controller.dispose();
    super.dispose();
  }

  Future<void> _openForm([CustomerAddress? address]) async {
    final saved = await Navigator.push<CustomerAddress>(
      context,
      MaterialPageRoute(
        builder: (_) => AddressFormPage(
          repository: repository,
          locationService: location,
          existing: address,
        ),
      ),
    );
    if (saved != null) await controller.load();
  }

  Future<void> _confirmDelete(CustomerAddress address) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('تحذف العنوان؟'),
        content: const Text('العنوان هيتشال من عناوينك المحفوظة.'),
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
    if (confirmed == true) await controller.delete(address.id);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: Text(widget.selectable ? 'اختار عنوان التوصيل' : 'عناويني'),
      actions: [
        IconButton(
          onPressed: () => _openForm(),
          tooltip: 'ضيف عنوان',
          icon: const Icon(Icons.add_location_alt_outlined),
        ),
      ],
    ),
    floatingActionButton: FloatingActionButton.extended(
      onPressed: () => _openForm(),
      icon: const Icon(Icons.add),
      label: const Text('ضيف عنوان'),
    ),
    body: SafeArea(
      child: AnimatedBuilder(
        animation: controller,
        builder: (context, _) {
          if (controller.status == LoadStatus.loading) {
            return const _AddressSkeleton();
          }
          if (controller.status == LoadStatus.error) {
            return _CenteredState(
              icon: Icons.cloud_off_outlined,
              title: controller.error ?? 'حصلت مشكلة، جرب تاني',
              action: FilledButton(
                onPressed: controller.load,
                child: const Text('جرب تاني'),
              ),
            );
          }
          if (controller.addresses.isEmpty) {
            return _CenteredState(
              icon: Icons.location_off_outlined,
              title: 'مفيش عناوين محفوظة',
              subtitle: 'ضيف عنوانك في مدينة 15 مايو علشان يبقى جاهز للتوصيل',
              action: FilledButton(
                onPressed: () => _openForm(),
                child: const Text('ضيف عنوان'),
              ),
            );
          }
          return RefreshIndicator(
            onRefresh: controller.load,
            child: ListView.builder(
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 96),
              itemCount: controller.addresses.length,
              itemBuilder: (context, index) => _AddressCard(
                address: controller.addresses[index],
                busy: controller.busy(controller.addresses[index].id),
                selectable: widget.selectable,
                onSelect: () => Navigator.pop(
                  context,
                  controller.addresses[index].selectionJson(),
                ),
                onEdit: () => _openForm(controller.addresses[index]),
                onDelete: () => _confirmDelete(controller.addresses[index]),
                onDefault: () =>
                    controller.setDefault(controller.addresses[index].id),
              ),
            ),
          );
        },
      ),
    ),
  );
}

class _AddressCard extends StatelessWidget {
  const _AddressCard({
    required this.address,
    required this.busy,
    required this.selectable,
    required this.onSelect,
    required this.onEdit,
    required this.onDelete,
    required this.onDefault,
  });
  final CustomerAddress address;
  final bool busy, selectable;
  final VoidCallback onSelect, onEdit, onDelete, onDefault;

  @override
  Widget build(BuildContext context) => Card(
    margin: const EdgeInsets.only(bottom: 12),
    child: InkWell(
      borderRadius: BorderRadius.circular(16),
      onTap: selectable ? onSelect : null,
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                const Icon(Icons.location_on_outlined),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    address.displayLabel,
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                ),
                if (address.isDefault)
                  const Chip(
                    avatar: Icon(Icons.check, size: 16),
                    label: Text('الافتراضي'),
                  ),
              ],
            ),
            const SizedBox(height: 8),
            Text(address.formattedAddress, softWrap: true),
            if (address.phaseNameAr != null ||
                address.neighborhoodNameAr != null)
              Padding(
                padding: const EdgeInsets.only(top: 5),
                child: Text(
                  [
                    address.phaseNameAr,
                    address.neighborhoodNameAr,
                  ].whereType<String>().join(' • '),
                  style: Theme.of(context).textTheme.bodySmall,
                ),
              ),
            if (address.coverage != null)
              Padding(
                padding: const EdgeInsets.only(top: 10),
                child: Text(
                  coverageLabel(address.coverage!.state),
                  style: TextStyle(
                    color: address.coverage!.state == CoverageState.available
                        ? const Color(0xff25875a)
                        : const Color(0xff9a5b16),
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
            if (!selectable) ...[
              const Divider(height: 24),
              Wrap(
                spacing: 4,
                runSpacing: 4,
                children: [
                  TextButton.icon(
                    onPressed: busy ? null : onEdit,
                    icon: const Icon(Icons.edit_outlined),
                    label: const Text('تعديل'),
                  ),
                  if (!address.isDefault)
                    TextButton.icon(
                      onPressed: busy ? null : onDefault,
                      icon: const Icon(Icons.star_outline),
                      label: const Text('خليه افتراضي'),
                    ),
                  TextButton.icon(
                    onPressed: busy ? null : onDelete,
                    icon: const Icon(Icons.delete_outline),
                    label: const Text('حذف'),
                  ),
                  if (busy)
                    const SizedBox.square(
                      dimension: 22,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    ),
                ],
              ),
            ],
          ],
        ),
      ),
    ),
  );
}

class _AddressSkeleton extends StatelessWidget {
  const _AddressSkeleton();
  @override
  Widget build(BuildContext context) => ListView.builder(
    padding: const EdgeInsets.all(16),
    itemCount: 3,
    itemBuilder: (_, _) => const Card(
      child: SizedBox(
        height: 132,
        child: Center(child: CircularProgressIndicator(strokeWidth: 2)),
      ),
    ),
  );
}

class _CenteredState extends StatelessWidget {
  const _CenteredState({
    required this.icon,
    required this.title,
    required this.action,
    this.subtitle,
  });
  final IconData icon;
  final String title;
  final String? subtitle;
  final Widget action;
  @override
  Widget build(BuildContext context) => Center(
    child: SingleChildScrollView(
      padding: const EdgeInsets.all(28),
      child: Column(
        children: [
          Icon(icon, size: 54),
          const SizedBox(height: 12),
          Text(
            title,
            textAlign: TextAlign.center,
            style: Theme.of(context).textTheme.titleLarge,
          ),
          if (subtitle != null) ...[
            const SizedBox(height: 8),
            Text(subtitle!, textAlign: TextAlign.center),
          ],
          const SizedBox(height: 18),
          action,
        ],
      ),
    ),
  );
}
