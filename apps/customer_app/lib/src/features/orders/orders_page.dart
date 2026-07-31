import 'package:customer_app/src/data/customer_gateway.dart';
import 'package:customer_app/src/domain/customer_models.dart';
import 'package:customer_app/src/features/orders/order_detail_page.dart';
import 'package:flutter/material.dart';
import 'package:mobile_core/mobile_core.dart';
import 'package:mobile_design_system/mobile_design_system.dart';

class OrdersPage extends StatefulWidget {
  const OrdersPage({required this.gateway, super.key});
  final CustomerGateway gateway;

  @override
  State<OrdersPage> createState() => _OrdersPageState();
}

class _OrdersPageState extends State<OrdersPage> {
  List<CustomerOrder>? rows;
  String? nextCursor;
  String filter = 'CURRENT';
  String? error;
  bool loadingMore = false;

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    try {
      final page = await widget.gateway.orderPage();
      if (!mounted) return;
      setState(() {
        rows = page.orders;
        nextCursor = page.nextCursor;
        error = null;
      });
    } catch (caught) {
      if (mounted) setState(() => error = apiErrorMessage(caught));
    }
  }

  Future<void> loadMore() async {
    final cursor = nextCursor;
    if (cursor == null || loadingMore) return;
    setState(() => loadingMore = true);
    try {
      final page = await widget.gateway.orderPage(cursor: cursor);
      if (!mounted) return;
      setState(() {
        rows = [...?rows, ...page.orders];
        nextCursor = page.nextCursor;
        error = null;
      });
    } catch (caught) {
      if (mounted) setState(() => error = apiErrorMessage(caught));
    } finally {
      if (mounted) setState(() => loadingMore = false);
    }
  }

  bool visible(CustomerOrder order) => switch (filter) {
    'CURRENT' => !order.terminal,
    'PREVIOUS' => order.progress == 'COMPLETED',
    'CLOSED' => order.progress == 'CANCELLED' || order.status == 'FAILED',
    _ => true,
  };

  @override
  Widget build(BuildContext context) => Column(
    children: [
      Padding(
        padding: const EdgeInsets.fromLTRB(20, 12, 20, 8),
        child: SegmentedButton<String>(
          segments: const [
            ButtonSegment(value: 'CURRENT', label: Text('الحالية')),
            ButtonSegment(value: 'PREVIOUS', label: Text('السابقة')),
            ButtonSegment(value: 'CLOSED', label: Text('المقفولة')),
          ],
          selected: {filter},
          onSelectionChanged: (value) => setState(() => filter = value.first),
        ),
      ),
      Expanded(child: _body()),
    ],
  );

  Widget _body() {
    if (rows == null && error == null) return const LoadingList();
    if (rows == null) return ErrorPanel(message: error!, onRetry: load);
    final visibleRows = rows!.where(visible).toList();
    if (visibleRows.isEmpty && nextCursor == null) {
      return EmptyPanel(
        title: 'مفيش طلبات هنا',
        message: 'طلباتك هتظهر هنا حسب حالتها.',
        icon: Icons.receipt_long_outlined,
        action: MayoButton(
          label: 'تحديث',
          icon: Icons.refresh,
          expand: false,
          kind: MayoButtonKind.secondary,
          onPressed: load,
        ),
      );
    }
    return RefreshIndicator(
      onRefresh: load,
      child: ListView.separated(
        key: PageStorageKey('orders-$filter'),
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 100),
        itemCount: visibleRows.length + 1,
        separatorBuilder: (context, index) => const SizedBox(height: 12),
        itemBuilder: (_, index) {
          if (index == visibleRows.length) {
            if (nextCursor == null) return const SizedBox.shrink();
            return MayoButton(
              label: 'تحميل طلبات أكتر',
              loading: loadingMore,
              kind: MayoButtonKind.secondary,
              onPressed: loadMore,
            );
          }
          final order = visibleRows[index];
          return Card(
            child: InkWell(
              borderRadius: BorderRadius.circular(16),
              onTap: () => Navigator.push(
                context,
                MaterialPageRoute<void>(
                  builder: (_) => OrderDetailPage(
                    gateway: widget.gateway,
                    orderId: order.id,
                  ),
                ),
              ),
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: TechnicalText(
                            '#${order.id}',
                            style: const TextStyle(fontWeight: FontWeight.w700),
                          ),
                        ),
                        StatusChip(
                          ArabicLabels.progressLabel(order.progress),
                          color: order.terminal
                              ? AppColors.success
                              : AppColors.accent,
                        ),
                      ],
                    ),
                    const SizedBox(height: 10),
                    Text(
                      '${order.stops.length} محطة',
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                    if (order.currentStop != null)
                      Text(
                        'المحطة الحالية: ${order.currentStop!.title}',
                        style: const TextStyle(color: AppColors.muted),
                      ),
                  ],
                ),
              ),
            ),
          );
        },
      ),
    );
  }
}
