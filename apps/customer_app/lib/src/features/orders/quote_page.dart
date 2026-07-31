import 'package:customer_app/src/data/customer_gateway.dart';
import 'package:customer_app/src/domain/customer_models.dart';
import 'package:customer_app/src/features/orders/order_detail_page.dart';
import 'package:flutter/material.dart';
import 'package:mobile_core/mobile_core.dart';
import 'package:mobile_design_system/mobile_design_system.dart';

class QuotePage extends StatefulWidget {
  const QuotePage({
    required this.gateway,
    required this.orderId,
    required this.quote,
    this.developmentEnabled = AppEnvironment.developmentTools,
    super.key,
  });
  final CustomerGateway gateway;
  final String orderId;
  final QuoteViewData quote;
  final bool developmentEnabled;

  @override
  State<QuotePage> createState() => _QuotePageState();
}

class _QuotePageState extends State<QuotePage> {
  late QuoteViewData quote = widget.quote;
  String? paymentState;
  String? error;
  bool loading = false;

  Future<void> refreshQuote() async {
    setState(() {
      loading = true;
      error = null;
    });
    try {
      final value = await widget.gateway.quote(widget.orderId);
      if (mounted) setState(() => quote = value);
    } catch (caught) {
      if (mounted) setState(() => error = apiErrorMessage(caught));
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  Future<void> simulate(String scenario) async {
    if (!widget.developmentEnabled) return;
    setState(() {
      loading = true;
      error = null;
      paymentState = 'PROCESSING';
    });
    try {
      await widget.gateway.confirmQuote(widget.orderId);
      await widget.gateway.createPayment(widget.orderId);
      final value = await widget.gateway.simulate(widget.orderId, scenario);
      if (!mounted) return;
      setState(() => paymentState = value);
      if (value == 'SUCCEEDED') {
        await Future<void>.delayed(const Duration(milliseconds: 500));
        if (!mounted) return;
        await Navigator.pushReplacement(
          context,
          MaterialPageRoute<void>(
            builder: (_) => OrderDetailPage(
              gateway: widget.gateway,
              orderId: widget.orderId,
            ),
          ),
        );
      }
    } catch (caught) {
      if (mounted) {
        setState(() {
          paymentState = 'FAILED';
          error = apiErrorMessage(caught);
        });
      }
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: const MayoAppBar(title: 'راجع طلبك'),
    body: SafeArea(
      child: ListView(
        padding: const EdgeInsets.fromLTRB(20, 16, 20, 120),
        children: [
          ConnectionBanner(
            label: quote.expired
                ? 'العرض انتهى ومحتاج تكلفة جديدة'
                : 'العرض متاح لفترة محدودة',
            connected: !quote.expired,
            onRetry: quote.expired ? refreshQuote : null,
          ),
          const SizedBox(height: 16),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(20),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const SectionTitle('تفاصيل التكلفة'),
                  const SizedBox(height: 16),
                  QuoteBreakdownRow(
                    label: 'رسوم الخدمة',
                    amount: quote.serviceSubtotal,
                  ),
                  if (num.tryParse(quote.estimatedPurchaseReserve) != 0)
                    QuoteBreakdownRow(
                      label: 'قيمة المشتريات المتوقعة',
                      amount: quote.estimatedPurchaseReserve,
                    ),
                  const Divider(height: 28),
                  QuoteBreakdownRow(
                    label: 'الإجمالي المطلوب',
                    amount: quote.amountDue,
                    strong: true,
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 16),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(18),
              child: Wrap(
                spacing: 24,
                runSpacing: 12,
                children: [
                  _Metric(
                    icon: Icons.route_outlined,
                    label: 'المسافة التقديرية',
                    value: ArabicFormat.distance(quote.distanceMeters),
                  ),
                  if (quote.estimatedDurationSeconds != null)
                    _Metric(
                      icon: Icons.schedule_outlined,
                      label: 'المدة التقديرية',
                      value: ArabicFormat.duration(
                        quote.estimatedDurationSeconds,
                      ),
                    ),
                ],
              ),
            ),
          ),
          if (paymentState != null) ...[
            const SizedBox(height: 16),
            AnimatedSwitcher(
              duration: AppMotion.duration(context, AppMotion.standard),
              child: _PaymentState(
                key: ValueKey(paymentState),
                state: paymentState!,
              ),
            ),
          ],
          if (error != null)
            Padding(
              padding: const EdgeInsets.only(top: 16),
              child: Text(
                error!,
                style: const TextStyle(color: AppColors.error),
              ),
            ),
          if (!widget.developmentEnabled) ...[
            const SizedBox(height: 16),
            const ConnectionBanner(
              label: 'وسيلة الدفع الحقيقية لسه محتاجة إعداد خارجي',
              connected: false,
            ),
          ],
          if (widget.developmentEnabled) ...[
            const SizedBox(height: 20),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const Text(
                      'محاكاة الدفع للتطوير فقط',
                      style: TextStyle(fontWeight: FontWeight.w800),
                    ),
                    const SizedBox(height: 4),
                    const Text(
                      'دي مش وسيلة دفع حقيقية ومش بنطلب بيانات بطاقة.',
                      style: TextStyle(color: AppColors.muted),
                    ),
                    const SizedBox(height: 12),
                    MayoButton(
                      label: 'نجاح الدفع التجريبي',
                      loading: loading,
                      onPressed: quote.expired
                          ? null
                          : () => simulate('SUCCESS'),
                    ),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 8,
                      children: [
                        TextButton(
                          onPressed: loading ? null : () => simulate('FAILURE'),
                          child: const Text('اختبار الفشل'),
                        ),
                        TextButton(
                          onPressed: loading
                              ? null
                              : () => simulate('PROCESSING'),
                          child: const Text('اختبار المعالجة'),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ],
        ],
      ),
    ),
  );
}

class QuoteBreakdownRow extends StatelessWidget {
  const QuoteBreakdownRow({
    required this.label,
    required this.amount,
    this.strong = false,
    super.key,
  });
  final String label;
  final Object? amount;
  final bool strong;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 8),
    child: Row(
      children: [
        Expanded(
          child: Text(
            label,
            style: TextStyle(
              fontWeight: strong ? FontWeight.w800 : FontWeight.w400,
            ),
          ),
        ),
        TechnicalText(
          ArabicFormat.money(amount),
          style: TextStyle(
            color: strong ? AppColors.accentDark : AppColors.text,
            fontSize: strong ? 20 : 16,
            fontWeight: strong ? FontWeight.w800 : FontWeight.w600,
          ),
        ),
      ],
    ),
  );
}

class _Metric extends StatelessWidget {
  const _Metric({required this.icon, required this.label, required this.value});
  final IconData icon;
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) => Row(
    mainAxisSize: MainAxisSize.min,
    children: [
      Icon(icon, color: AppColors.accentDark),
      const SizedBox(width: 8),
      Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label, style: const TextStyle(color: AppColors.muted)),
          Text(value, style: const TextStyle(fontWeight: FontWeight.w700)),
        ],
      ),
    ],
  );
}

class _PaymentState extends StatelessWidget {
  const _PaymentState({required this.state, super.key});
  final String state;

  @override
  Widget build(BuildContext context) {
    final succeeded = state == 'SUCCEEDED';
    final processing = state == 'PROCESSING';
    final color = succeeded
        ? AppColors.success
        : processing
        ? AppColors.warning
        : AppColors.error;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(18),
        child: Row(
          children: [
            if (processing)
              const SizedBox(
                width: 24,
                height: 24,
                child: CircularProgressIndicator(strokeWidth: 2.5),
              )
            else
              Icon(
                succeeded ? Icons.check_circle_outline : Icons.error_outline,
                color: color,
              ),
            const SizedBox(width: 12),
            Expanded(
              child: Text(
                succeeded
                    ? 'تم الدفع، وبندور على مندوب'
                    : processing
                    ? 'جاري تنفيذ الدفع'
                    : 'الدفع فشل، تقدر تحاول تاني',
                style: TextStyle(color: color, fontWeight: FontWeight.w700),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
