import 'package:customer_app/src/data/customer_gateway.dart';
import 'package:customer_app/src/domain/customer_models.dart';
import 'package:flutter/material.dart';
import 'package:mobile_core/mobile_core.dart';
import 'package:mobile_design_system/mobile_design_system.dart';

class OrderDetailPage extends StatefulWidget {
  const OrderDetailPage({
    required this.gateway,
    required this.orderId,
    super.key,
  });
  final CustomerGateway gateway;
  final String orderId;

  @override
  State<OrderDetailPage> createState() => _OrderDetailPageState();
}

class _OrderDetailPageState extends State<OrderDetailPage>
    with WidgetsBindingObserver {
  CustomerOrder? order;
  String? error;
  late final SerialPoller<CustomerOrder> poller;
  bool tickerActive = true;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    poller = SerialPoller(
      request: () => widget.gateway.order(widget.orderId),
      onData: (value) {
        if (mounted) {
          setState(() {
            order = value;
            error = null;
          });
        }
      },
      isTerminal: (value) => value.terminal,
      onError: (caught) {
        if (mounted) setState(() => error = apiErrorMessage(caught));
      },
    )..start();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final active = TickerMode.of(context);
    if (tickerActive == active) return;
    tickerActive = active;
    active ? poller.resume() : poller.pause();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed &&
        tickerActive &&
        order?.terminal != true) {
      poller.resume();
    } else {
      poller.pause();
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    poller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AppPage(
    title: 'تفاصيل الطلب',
    child: order == null
        ? error == null
              ? const LoadingList()
              : ErrorPanel(message: error!, onRetry: poller.refresh)
        : RefreshIndicator(
            onRefresh: poller.refresh,
            child: ListView(
              key: const PageStorageKey('customer-order-detail'),
              padding: const EdgeInsets.fromLTRB(20, 12, 20, 100),
              children: [
                if (error != null) ...[
                  ConnectionBanner(
                    label: 'بنعرض آخر بيانات محفوظة. الاتصال مش مستقر.',
                    connected: false,
                    onRetry: poller.refresh,
                  ),
                  const SizedBox(height: 12),
                ],
                _OrderHeader(order: order!),
                const SizedBox(height: 16),
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(18),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        const SectionTitle('تقدم المحطات'),
                        const SizedBox(height: 16),
                        StopTimeline(
                          stops: order!.stops
                              .map(
                                (stop) => TimelineStop(
                                  sequence: stop.sequence,
                                  title: stop.title,
                                  status: stop.status,
                                  subtitle:
                                      '${ArabicLabels.stop(stop.status)}${stop.arrivedAt == null ? '' : ' • وصول ${ArabicFormat.date(stop.arrivedAt!)}'}${stop.completedAt == null ? '' : ' • اكتمال ${ArabicFormat.date(stop.completedAt!)}'}',
                                ),
                              )
                              .toList(),
                        ),
                      ],
                    ),
                  ),
                ),
                if (order!.runner != null) ...[
                  const SizedBox(height: 16),
                  _RunnerSummary(
                    runner: order!.runner!,
                    assignmentStatus: order!.assignmentStatus,
                  ),
                ],
                if (order!.amountDue != null) ...[
                  const SizedBox(height: 16),
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(18),
                      child: QuoteBreakdown(
                        label: 'الإجمالي',
                        value: order!.amountDue!,
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ),
  );
}

class _OrderHeader extends StatelessWidget {
  const _OrderHeader({required this.order});
  final CustomerOrder order;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(20),
    decoration: BoxDecoration(
      color: AppColors.primaryContainer,
      borderRadius: BorderRadius.circular(20),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            Expanded(
              child: Text(
                ArabicLabels.progressLabel(order.progress),
                style: const TextStyle(
                  color: Colors.white,
                  fontSize: 22,
                  fontWeight: FontWeight.w800,
                ),
              ),
            ),
            StatusChip(
              ArabicLabels.status(order.status),
              color: order.terminal ? AppColors.success : AppColors.accent,
            ),
          ],
        ),
        const SizedBox(height: 8),
        const Text('رقم الطلب', style: TextStyle(color: Color(0xFFB5C7EB))),
        TechnicalText(
          '#${order.id}',
          style: const TextStyle(
            color: Colors.white,
            fontWeight: FontWeight.w700,
          ),
        ),
        if (order.executionStartedAt != null)
          Text(
            'بدأ التنفيذ: ${ArabicFormat.date(order.executionStartedAt!)}',
            style: const TextStyle(color: Color(0xFFB5C7EB)),
          ),
        if (order.completedAt != null)
          Text(
            'اكتمل: ${ArabicFormat.date(order.completedAt!)}',
            style: const TextStyle(color: Color(0xFFB5C7EB)),
          ),
      ],
    ),
  );
}

class _RunnerSummary extends StatelessWidget {
  const _RunnerSummary({required this.runner, required this.assignmentStatus});
  final AssignedRunnerSummary runner;
  final String? assignmentStatus;

  @override
  Widget build(BuildContext context) => Card(
    child: Padding(
      padding: const EdgeInsets.all(18),
      child: Row(
        children: [
          const CircleAvatar(
            backgroundColor: AppColors.primary,
            foregroundColor: Colors.white,
            child: Icon(Icons.delivery_dining_outlined),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  runner.firstName ?? 'المندوب',
                  style: const TextStyle(fontWeight: FontWeight.w700),
                ),
                if (runner.vehicleType != null)
                  Text(
                    runner.vehicleType!,
                    style: const TextStyle(color: AppColors.muted),
                  ),
              ],
            ),
          ),
          if (assignmentStatus != null)
            StatusChip(
              assignmentStatus == 'RELEASED' ? 'انتهى التكليف' : 'مكلف بالطلب',
              color: assignmentStatus == 'RELEASED'
                  ? AppColors.success
                  : AppColors.accent,
            ),
        ],
      ),
    ),
  );
}

class QuoteBreakdown extends StatelessWidget {
  const QuoteBreakdown({required this.label, required this.value, super.key});
  final String label;
  final Object value;

  @override
  Widget build(BuildContext context) => Row(
    children: [
      Expanded(
        child: Text(label, style: const TextStyle(fontWeight: FontWeight.w700)),
      ),
      TechnicalText(
        ArabicFormat.money(value),
        style: const TextStyle(
          color: AppColors.accentDark,
          fontSize: 18,
          fontWeight: FontWeight.w800,
        ),
      ),
    ],
  );
}

@Deprecated('Use OrderDetailPage')
class OrderDetails extends OrderDetailPage {
  const OrderDetails({
    required super.gateway,
    required super.orderId,
    super.key,
  });
}
