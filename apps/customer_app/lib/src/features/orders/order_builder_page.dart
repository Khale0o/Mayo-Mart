import 'package:customer_app/src/data/customer_gateway.dart';
import 'package:customer_app/src/domain/customer_models.dart';
import 'package:customer_app/src/features/addresses/addresses_page.dart';
import 'package:customer_app/src/features/orders/quote_page.dart';
import 'package:flutter/material.dart';
import 'package:mobile_core/mobile_core.dart';
import 'package:mobile_design_system/mobile_design_system.dart';

class OrderBuilderPage extends StatefulWidget {
  const OrderBuilderPage({
    required this.gateway,
    this.initialTaskType,
    super.key,
  });
  final CustomerGateway gateway;
  final String? initialTaskType;

  @override
  State<OrderBuilderPage> createState() => _OrderBuilderPageState();
}

class _OrderBuilderPageState extends State<OrderBuilderPage> {
  final draft = OrderDraftController();
  CustomerAddress? delivery;
  bool loading = false;
  String? error;

  @override
  void initState() {
    super.initState();
    if (widget.initialTaskType != null) {
      draft.stops.first.taskType = widget.initialTaskType!;
    }
  }

  Future<void> chooseDelivery() async {
    final selected = await Navigator.push<CustomerAddress>(
      context,
      MaterialPageRoute(
        builder: (_) =>
            AddressesPage(gateway: widget.gateway, selectable: true),
      ),
    );
    if (selected != null && mounted) setState(() => delivery = selected);
  }

  Future<void> chooseStopAddress(StopDraft stop) async {
    final selected = await Navigator.push<CustomerAddress>(
      context,
      MaterialPageRoute(
        builder: (_) =>
            AddressesPage(gateway: widget.gateway, selectable: true),
      ),
    );
    if (selected == null || !mounted) {
      return;
    }
    setState(() {
      stop.formattedAddress = selected.formattedAddress;
      stop.latitude = selected.latitude;
      stop.longitude = selected.longitude;
      if (stop.title.trim().isEmpty) {
        stop.title = selected.label;
      }
    });
  }

  Future<void> submit() async {
    FocusManager.instance.primaryFocus?.unfocus();
    if (delivery == null ||
        draft.stops.any(
          (stop) =>
              stop.title.trim().isEmpty ||
              stop.formattedAddress.trim().isEmpty ||
              stop.latitude == null ||
              stop.longitude == null,
        )) {
      setState(() => error = 'اختار عنوان التوصيل وكمل اسم وعنوان كل محطة');
      return;
    }
    setState(() {
      loading = true;
      error = null;
    });
    try {
      final order = await widget.gateway.createOrder({
        'deliveryAddressId': delivery!.id,
        'stops': draft.stops.map((stop) => stop.toRequest()).toList(),
      });
      final id = order['id']?.toString();
      if (id == null || id.isEmpty) {
        throw const FormatException('Missing order id');
      }
      final quote = await widget.gateway.quote(id);
      if (!mounted) return;
      await Navigator.pushReplacement(
        context,
        MaterialPageRoute<void>(
          builder: (_) =>
              QuotePage(gateway: widget.gateway, orderId: id, quote: quote),
        ),
      );
    } catch (caught) {
      if (mounted) setState(() => error = apiErrorMessage(caught));
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: const MayoAppBar(title: 'طلب جديد'),
    body: SafeArea(
      child: Column(
        children: [
          Expanded(
            child: ListView(
              keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
              padding: const EdgeInsets.fromLTRB(20, 12, 20, 24),
              children: [
                const SectionTitle('عنوان التوصيل النهائي'),
                const SizedBox(height: 8),
                Card(
                  child: ListTile(
                    minVerticalPadding: 16,
                    onTap: chooseDelivery,
                    leading: const Icon(
                      Icons.flag_outlined,
                      color: AppColors.primary,
                    ),
                    title: Text(
                      delivery?.label ?? 'اختار عنوان محفوظ',
                      style: const TextStyle(fontWeight: FontWeight.w700),
                    ),
                    subtitle: Text(
                      delivery?.formattedAddress ?? 'هيكون آخر محطة في الطلب',
                    ),
                    trailing: const Icon(Icons.chevron_left),
                  ),
                ),
                const SizedBox(height: 24),
                SectionTitle('المحطات (${draft.stops.length}/3)'),
                const SizedBox(height: 8),
                ...draft.stops.asMap().entries.map(
                  (entry) => Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: StopEditorCard(
                      key: ValueKey(entry.value),
                      stop: entry.value,
                      number: entry.key + 1,
                      onMoveUp: entry.key == 0
                          ? null
                          : () => setState(() => draft.moveUp(entry.key)),
                      onRemove: draft.stops.length == 1
                          ? null
                          : () => setState(() => draft.removeAt(entry.key)),
                      onChooseAddress: () => chooseStopAddress(entry.value),
                    ),
                  ),
                ),
                if (draft.canAdd)
                  MayoButton(
                    label: 'ضيف محطة كمان',
                    icon: Icons.add_location_alt_outlined,
                    kind: MayoButtonKind.secondary,
                    onPressed: () => setState(draft.addStop),
                  )
                else
                  const ConnectionBanner(
                    label: 'مسموح بحد أقصى 3 محطات في الطلب',
                    connected: false,
                  ),
                if (error != null)
                  Padding(
                    padding: const EdgeInsets.only(top: 16),
                    child: Text(
                      error!,
                      style: const TextStyle(color: AppColors.error),
                    ),
                  ),
                SizedBox(
                  height: MediaQuery.viewInsetsOf(context).bottom > 0
                      ? 120
                      : 24,
                ),
              ],
            ),
          ),
          SafeArea(
            top: false,
            child: Container(
              padding: const EdgeInsets.fromLTRB(20, 12, 20, 12),
              decoration: const BoxDecoration(
                color: Colors.white,
                boxShadow: [
                  BoxShadow(
                    color: Color(0x14000D23),
                    blurRadius: 18,
                    offset: Offset(0, -4),
                  ),
                ],
              ),
              child: MayoButton(
                key: const ValueKey('order-builder-cta'),
                label: 'احسب التكلفة',
                icon: Icons.calculate_outlined,
                loading: loading,
                onPressed: submit,
              ),
            ),
          ),
        ],
      ),
    ),
  );
}

class StopEditorCard extends StatefulWidget {
  const StopEditorCard({
    required this.stop,
    required this.number,
    required this.onChooseAddress,
    this.onRemove,
    this.onMoveUp,
    super.key,
  });
  final StopDraft stop;
  final int number;
  final VoidCallback onChooseAddress;
  final VoidCallback? onRemove;
  final VoidCallback? onMoveUp;

  @override
  State<StopEditorCard> createState() => _StopEditorCardState();
}

class _StopEditorCardState extends State<StopEditorCard> {
  bool expanded = false;

  @override
  Widget build(BuildContext context) => AnimatedSize(
    duration: AppMotion.duration(context, AppMotion.standard),
    curve: AppMotion.standardCurve,
    child: Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          children: [
            InkWell(
              borderRadius: BorderRadius.circular(12),
              onTap: () => setState(() => expanded = !expanded),
              child: Row(
                children: [
                  CircleAvatar(
                    backgroundColor: AppColors.primary,
                    foregroundColor: Colors.white,
                    child: Text('${widget.number}'),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Text(
                      widget.stop.title.isEmpty
                          ? 'المحطة ${widget.number}'
                          : widget.stop.title,
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                  ),
                  if (widget.onMoveUp != null)
                    IconButton(
                      onPressed: widget.onMoveUp,
                      icon: const Icon(Icons.arrow_upward),
                      tooltip: 'حرك لفوق',
                    ),
                  if (widget.onRemove != null)
                    IconButton(
                      onPressed: widget.onRemove,
                      icon: const Icon(Icons.delete_outline),
                      tooltip: 'احذف المحطة',
                    ),
                  Icon(expanded ? Icons.expand_less : Icons.expand_more),
                ],
              ),
            ),
            if (expanded) ...[
              const SizedBox(height: 16),
              DropdownButtonFormField<String>(
                isExpanded: true,
                initialValue: widget.stop.taskType,
                decoration: const InputDecoration(labelText: 'نوع الخدمة'),
                items: ArabicLabels.taskType.entries
                    .map(
                      (entry) => DropdownMenuItem(
                        value: entry.key,
                        child: Text(
                          entry.value,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                    )
                    .toList(),
                onChanged: (value) =>
                    setState(() => widget.stop.taskType = value!),
              ),
              const SizedBox(height: 12),
              MayoButton(
                label: widget.stop.formattedAddress.isEmpty
                    ? 'اختار عنوان محفوظ للمحطة'
                    : 'تغيير عنوان المحطة',
                icon: Icons.location_on_outlined,
                kind: MayoButtonKind.secondary,
                onPressed: widget.onChooseAddress,
              ),
              const SizedBox(height: 12),
              TextFormField(
                initialValue: widget.stop.title,
                onChanged: (value) => widget.stop.title = value,
                textInputAction: TextInputAction.next,
                decoration: const InputDecoration(
                  labelText: 'اسم المكان أو الشخص',
                ),
              ),
              const SizedBox(height: 12),
              TextFormField(
                initialValue: widget.stop.formattedAddress,
                onChanged: (value) => widget.stop.formattedAddress = value,
                textInputAction: TextInputAction.next,
                maxLines: 2,
                decoration: const InputDecoration(
                  labelText: 'العنوان بالتفصيل',
                ),
              ),
              const SizedBox(height: 12),
              TextFormField(
                initialValue: widget.stop.contactName,
                onChanged: (value) => widget.stop.contactName = value,
                textInputAction: TextInputAction.next,
                decoration: const InputDecoration(
                  labelText: 'اسم التواصل',
                  helperText: 'اختياري',
                ),
              ),
              const SizedBox(height: 12),
              Directionality(
                textDirection: TextDirection.ltr,
                child: TextFormField(
                  initialValue: widget.stop.contactPhone,
                  onChanged: (value) => widget.stop.contactPhone = value,
                  keyboardType: TextInputType.phone,
                  textAlign: TextAlign.left,
                  decoration: const InputDecoration(
                    labelText: 'رقم التواصل',
                    helperText: 'اختياري',
                  ),
                ),
              ),
              const SizedBox(height: 12),
              TextFormField(
                initialValue: widget.stop.instructions,
                onChanged: (value) => widget.stop.instructions = value,
                maxLines: 2,
                decoration: const InputDecoration(labelText: 'تعليمات'),
              ),
              if (widget.stop.taskType == 'PURCHASE') ...[
                const SizedBox(height: 12),
                Directionality(
                  textDirection: TextDirection.ltr,
                  child: TextFormField(
                    initialValue: widget.stop.expectedPurchaseAmount,
                    onChanged: (value) =>
                        widget.stop.expectedPurchaseAmount = value,
                    keyboardType: const TextInputType.numberWithOptions(
                      decimal: true,
                    ),
                    textAlign: TextAlign.left,
                    decoration: const InputDecoration(
                      labelText: 'مبلغ المشتريات المتوقع',
                      suffixText: 'EGP',
                    ),
                  ),
                ),
                const SizedBox(height: 8),
                ...widget.stop.items.asMap().entries.map(
                  (entry) => _ItemEditor(
                    item: entry.value,
                    number: entry.key + 1,
                    onRemove: () =>
                        setState(() => widget.stop.items.removeAt(entry.key)),
                  ),
                ),
                TextButton.icon(
                  onPressed: () =>
                      setState(() => widget.stop.items.add(ItemDraft())),
                  icon: const Icon(Icons.add),
                  label: const Text('ضيف صنف'),
                ),
              ],
            ],
          ],
        ),
      ),
    ),
  );
}

class _ItemEditor extends StatelessWidget {
  const _ItemEditor({
    required this.item,
    required this.number,
    required this.onRemove,
  });
  final ItemDraft item;
  final int number;
  final VoidCallback onRemove;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 8),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Expanded(
          flex: 2,
          child: TextFormField(
            initialValue: item.name,
            onChanged: (value) => item.name = value,
            decoration: InputDecoration(labelText: 'الصنف $number'),
          ),
        ),
        const SizedBox(width: 8),
        Expanded(
          child: Directionality(
            textDirection: TextDirection.ltr,
            child: TextFormField(
              initialValue: item.quantity,
              onChanged: (value) => item.quantity = value,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(labelText: 'الكمية'),
            ),
          ),
        ),
        IconButton(
          onPressed: onRemove,
          icon: const Icon(Icons.close),
          tooltip: 'احذف الصنف',
        ),
      ],
    ),
  );
}

@Deprecated('Use OrderBuilderPage')
class OrderBuilder extends OrderBuilderPage {
  const OrderBuilder({required super.gateway, super.key});
}
