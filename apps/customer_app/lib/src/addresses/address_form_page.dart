import 'package:flutter/material.dart';

import 'address_controllers.dart';
import 'address_map.dart';
import 'address_models.dart';
import 'address_repository.dart';
import 'location_service.dart';

class AddressFormPage extends StatefulWidget {
  const AddressFormPage({
    required this.repository,
    required this.locationService,
    this.existing,
    super.key,
  });
  final AddressRepository repository;
  final LocationPermissionService locationService;
  final CustomerAddress? existing;
  @override
  State<AddressFormPage> createState() => _AddressFormPageState();
}

class _AddressFormPageState extends State<AddressFormPage> {
  late final AddressDraftController controller = AddressDraftController(
    widget.repository,
    widget.locationService,
    existing: widget.existing,
  )..loadPhases();
  late final Map<String, TextEditingController> fields = {
    'customLabel': TextEditingController(text: widget.existing?.customLabel),
    'street': TextEditingController(text: widget.existing?.streetOrMarket),
    'building': TextEditingController(text: widget.existing?.building),
    'plot': TextEditingController(text: widget.existing?.plot),
    'floor': TextEditingController(text: widget.existing?.floor),
    'apartment': TextEditingController(text: widget.existing?.apartment),
    'landmark': TextEditingController(text: widget.existing?.landmark),
    'instructions': TextEditingController(
      text: widget.existing?.deliveryInstructions,
    ),
  };

  @override
  void dispose() {
    for (final field in fields.values) {
      field.dispose();
    }
    controller.dispose();
    super.dispose();
  }

  void _syncDraft() {
    controller
      ..customLabel = fields['customLabel']!.text
      ..streetOrMarket = fields['street']!.text
      ..building = fields['building']!.text
      ..plot = fields['plot']!.text
      ..floor = fields['floor']!.text
      ..apartment = fields['apartment']!.text
      ..landmark = fields['landmark']!.text
      ..deliveryInstructions = fields['instructions']!.text;
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: Text(widget.existing == null ? 'ضيف عنوان' : 'عدّل العنوان'),
    ),
    body: SafeArea(
      child: AnimatedBuilder(
        animation: controller,
        builder: (context, _) => LayoutBuilder(
          builder: (context, constraints) => SingleChildScrollView(
            padding: EdgeInsets.fromLTRB(
              16,
              16,
              16,
              MediaQuery.viewInsetsOf(context).bottom + 28,
            ),
            child: Center(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 680),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const _StepHeader(number: '١', title: 'حدد المكان'),
                    const Text(
                      'موقعك بيساعدنا نوصل للمدخل الصح. تقدر تحدده يدويًا من غير إذن الموقع.',
                    ),
                    const SizedBox(height: 12),
                    AddressMapView(controller: controller.map),
                    const SizedBox(height: 10),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        OutlinedButton.icon(
                          key: const Key('use-current-location'),
                          onPressed: controller.useCurrentLocation,
                          icon: const Icon(Icons.my_location),
                          label: const Text('استخدم موقعي الحالي'),
                        ),
                        FilledButton.icon(
                          key: const Key('confirm-pin'),
                          onPressed: controller.map.pin == null
                              ? null
                              : controller.map.confirm,
                          icon: Icon(
                            controller.map.confirmed
                                ? Icons.check
                                : Icons.push_pin_outlined,
                          ),
                          label: Text(
                            controller.map.confirmed
                                ? 'الموقع متثبت'
                                : 'ثبّت الموقع',
                          ),
                        ),
                      ],
                    ),
                    if (controller.locationMessage != null)
                      Padding(
                        padding: const EdgeInsets.only(top: 8),
                        child: Row(
                          children: [
                            Expanded(child: Text(controller.locationMessage!)),
                            if (controller.locationMessage!.contains(
                              'الإعدادات',
                            ))
                              TextButton(
                                onPressed: controller.openSettings,
                                child: const Text('الإعدادات'),
                              ),
                          ],
                        ),
                      ),
                    const SizedBox(height: 26),
                    const _StepHeader(
                      number: '٢',
                      title: 'اكتب تفاصيل العنوان',
                    ),
                    const _ReadOnlyField(
                      label: 'المدينة',
                      value: 'مدينة 15 مايو',
                    ),
                    const SizedBox(height: 10),
                    if (controller.localitiesStatus == LoadStatus.loading)
                      const LinearProgressIndicator()
                    else
                      DropdownButtonFormField<String>(
                        key: const Key('phase-field'),
                        initialValue: controller.phaseCode,
                        decoration: const InputDecoration(
                          labelText: 'اختار المرحلة',
                        ),
                        items: controller.phases
                            .map(
                              (item) => DropdownMenuItem(
                                value: item.code,
                                child: Text(item.nameAr),
                              ),
                            )
                            .toList(),
                        onChanged: controller.selectPhase,
                      ),
                    const SizedBox(height: 10),
                    DropdownButtonFormField<String>(
                      key: ValueKey('neighborhood-${controller.phaseCode}'),
                      initialValue: controller.neighborhoodCode,
                      decoration: const InputDecoration(
                        labelText: 'اختار المجاورة',
                      ),
                      items: controller.neighborhoods
                          .map(
                            (item) => DropdownMenuItem(
                              value: item.code,
                              child: Text(item.nameAr),
                            ),
                          )
                          .toList(),
                      onChanged: controller.phaseCode == null
                          ? null
                          : controller.selectNeighborhood,
                    ),
                    const SizedBox(height: 10),
                    _field(
                      'street',
                      'اكتب اسم الشارع أو السوق التجاري',
                      max: 160,
                    ),
                    const SizedBox(height: 10),
                    Row(
                      children: [
                        Expanded(
                          child: _field('building', 'رقم العمارة', max: 40),
                        ),
                        const SizedBox(width: 10),
                        Expanded(child: _field('plot', 'رقم القطعة', max: 40)),
                      ],
                    ),
                    const SizedBox(height: 10),
                    Row(
                      children: [
                        Expanded(child: _field('floor', 'الدور', max: 30)),
                        const SizedBox(width: 10),
                        Expanded(child: _field('apartment', 'الشقة', max: 30)),
                      ],
                    ),
                    const SizedBox(height: 10),
                    _field('landmark', 'علامة مميزة قريبة', max: 160),
                    const SizedBox(height: 10),
                    _field(
                      'instructions',
                      'قول للمندوب يوصل لك إزاي',
                      max: 500,
                      lines: 3,
                    ),
                    const SizedBox(height: 12),
                    DropdownButtonFormField<AddressLabel>(
                      key: const Key('label-field'),
                      initialValue: controller.label,
                      decoration: const InputDecoration(
                        labelText: 'اسم العنوان',
                      ),
                      items: const [
                        DropdownMenuItem(
                          value: AddressLabel.home,
                          child: Text('البيت'),
                        ),
                        DropdownMenuItem(
                          value: AddressLabel.work,
                          child: Text('الشغل'),
                        ),
                        DropdownMenuItem(
                          value: AddressLabel.family,
                          child: Text('العيلة'),
                        ),
                        DropdownMenuItem(
                          value: AddressLabel.other,
                          child: Text('اسم تاني'),
                        ),
                      ],
                      onChanged: (value) {
                        if (value != null) {
                          setState(() => controller.label = value);
                        }
                      },
                    ),
                    if (controller.label == AddressLabel.other) ...[
                      const SizedBox(height: 10),
                      _field('customLabel', 'اكتب اسم العنوان', max: 40),
                    ],
                    SwitchListTile.adaptive(
                      contentPadding: EdgeInsets.zero,
                      title: const Text('خليه العنوان الافتراضي'),
                      value: controller.setAsDefault,
                      onChanged: (value) =>
                          setState(() => controller.setAsDefault = value),
                    ),
                    const SizedBox(height: 22),
                    const _StepHeader(number: '٣', title: 'اتحقق واحفظ'),
                    OutlinedButton.icon(
                      key: const Key('coverage-check'),
                      onPressed: controller.coverageStatus == LoadStatus.loading
                          ? null
                          : () {
                              _syncDraft();
                              controller.checkCoverage();
                            },
                      icon: controller.coverageStatus == LoadStatus.loading
                          ? const SizedBox.square(
                              dimension: 18,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : const Icon(Icons.travel_explore),
                      label: const Text('تحقق من نطاق التوصيل'),
                    ),
                    if (controller.coverage != null)
                      _CoveragePanel(result: controller.coverage!),
                    if (controller.error != null)
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 10),
                        child: Text(
                          controller.error!,
                          style: const TextStyle(color: Color(0xffb3261e)),
                        ),
                      ),
                    FilledButton(
                      key: const Key('save-address'),
                      onPressed: controller.mutationStatus == LoadStatus.loading
                          ? null
                          : () async {
                              _syncDraft();
                              final saved = await controller.save();
                              if (saved != null && context.mounted) {
                                Navigator.pop(context, saved);
                              }
                            },
                      child: controller.mutationStatus == LoadStatus.loading
                          ? const SizedBox.square(
                              dimension: 22,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : const Text('احفظ العنوان'),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    ),
  );

  TextFormField _field(
    String name,
    String label, {
    required int max,
    int lines = 1,
  }) => TextFormField(
    key: Key('$name-field'),
    controller: fields[name],
    maxLength: max,
    maxLines: lines,
    textInputAction: lines == 1
        ? TextInputAction.next
        : TextInputAction.newline,
    decoration: InputDecoration(labelText: label, counterText: ''),
  );
}

class _StepHeader extends StatelessWidget {
  const _StepHeader({required this.number, required this.title});
  final String number, title;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 10),
    child: Row(
      children: [
        CircleAvatar(radius: 17, child: Text(number)),
        const SizedBox(width: 10),
        Expanded(
          child: Text(title, style: Theme.of(context).textTheme.titleLarge),
        ),
      ],
    ),
  );
}

class _ReadOnlyField extends StatelessWidget {
  const _ReadOnlyField({required this.label, required this.value});
  final String label, value;
  @override
  Widget build(BuildContext context) => InputDecorator(
    decoration: InputDecoration(labelText: label),
    child: Text(value),
  );
}

class _CoveragePanel extends StatelessWidget {
  const _CoveragePanel({required this.result});
  final CoverageResult result;
  @override
  Widget build(BuildContext context) => Card(
    color: result.state == CoverageState.available
        ? const Color(0xffe4f4eb)
        : const Color(0xfffff1d6),
    child: Padding(
      padding: const EdgeInsets.all(14),
      child: Row(
        children: [
          Icon(
            result.state == CoverageState.available
                ? Icons.check_circle
                : Icons.info_outline,
          ),
          const SizedBox(width: 10),
          Expanded(child: Text(coverageLabel(result.state))),
        ],
      ),
    ),
  );
}
