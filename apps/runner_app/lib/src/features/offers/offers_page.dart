import 'dart:async';

import 'package:api_client/api_client.dart';
import 'package:flutter/material.dart';
import 'package:mobile_core/mobile_core.dart';
import 'package:mobile_design_system/mobile_design_system.dart';
import 'package:runner_app/src/data/runner_gateway.dart';
import 'package:runner_app/src/domain/runner_models.dart';
import 'package:runner_app/src/features/home/runner_home_controller.dart';

class OffersPage extends StatelessWidget {
  const OffersPage({
    required this.gateway,
    required this.controller,
    required this.onAccepted,
    super.key,
  });
  final RunnerGateway gateway;
  final RunnerHomeController controller;
  final VoidCallback onAccepted;

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: controller,
    builder: (context, child) {
      if (!controller.online) {
        return const EmptyPanel(
          title: 'انت غير متاح',
          message: 'ابدأ استقبال الطلبات من الرئيسية علشان تشوف العروض.',
          icon: Icons.power_settings_new,
        );
      }
      if (controller.busy) {
        return const EmptyPanel(
          title: 'عندك طلب حالي',
          message: 'خلص الطلب الحالي قبل استقبال عرض جديد.',
          icon: Icons.assignment_outlined,
        );
      }
      if (controller.offers.isEmpty) {
        return EmptyPanel(
          title: 'مفيش عروض دلوقتي',
          message: 'هنحدث العروض تلقائياً وانت متاح.',
          icon: Icons.local_offer_outlined,
          action: MayoButton(
            label: 'تحديث',
            icon: Icons.refresh,
            expand: false,
            kind: MayoButtonKind.secondary,
            onPressed: controller.refreshOffers,
          ),
        );
      }
      return RefreshIndicator(
        onRefresh: controller.refreshOffers,
        child: ListView.separated(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 100),
          itemCount: controller.offers.length,
          separatorBuilder: (context, index) => const SizedBox(height: 12),
          itemBuilder: (_, index) {
            final offer = controller.offers[index];
            return OfferCard(
              offer: offer,
              onTap: () => Navigator.push(
                context,
                MaterialPageRoute<void>(
                  builder: (_) => OfferDetailsPage(
                    gateway: gateway,
                    offer: offer,
                    onAccepted: onAccepted,
                  ),
                ),
              ),
            );
          },
        ),
      );
    },
  );
}

class OfferCard extends StatelessWidget {
  const OfferCard({required this.offer, required this.onTap, super.key});
  final RunnerOffer offer;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => TweenAnimationBuilder<double>(
    tween: Tween(begin: 0, end: 1),
    duration: AppMotion.duration(context, AppMotion.standard),
    curve: AppMotion.standardCurve,
    builder: (_, value, child) => Transform.translate(
      offset: Offset(-12 * (1 - value), 0),
      child: Opacity(opacity: value, child: child),
    ),
    child: Card(
      color: AppColors.primaryContainer,
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(18),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  const Expanded(
                    child: Text(
                      'طلب جديد قريب',
                      style: TextStyle(
                        color: Colors.white,
                        fontSize: 18,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ),
                  OfferCountdown(expiresAt: offer.expiresAt),
                ],
              ),
              const SizedBox(height: 12),
              Text(
                '${offer.stopCount} محطة',
                style: const TextStyle(
                  color: Colors.white,
                  fontWeight: FontWeight.w700,
                ),
              ),
              Text(
                'المسافة التقديرية للاستلام: ${ArabicFormat.distance(offer.distanceMeters)}',
                style: const TextStyle(color: Color(0xFFD6E3FF)),
              ),
              if (offer.tasks.isNotEmpty)
                Text(
                  offer.tasks.map(ArabicLabels.task).join(' • '),
                  style: const TextStyle(color: Color(0xFFD6E3FF)),
                ),
              const SizedBox(height: 14),
              MayoButton(label: 'شوف التفاصيل', onPressed: onTap),
            ],
          ),
        ),
      ),
    ),
  );
}

class OfferCountdown extends StatefulWidget {
  const OfferCountdown({required this.expiresAt, this.now, super.key});
  final DateTime expiresAt;
  final DateTime Function()? now;

  @override
  State<OfferCountdown> createState() => _OfferCountdownState();
}

class _OfferCountdownState extends State<OfferCountdown> {
  Timer? timer;
  late Duration remaining;

  DateTime get now => widget.now?.call() ?? DateTime.now();

  @override
  void initState() {
    super.initState();
    update();
    timer = Timer.periodic(const Duration(seconds: 1), (_) => update());
  }

  @override
  void didUpdateWidget(covariant OfferCountdown oldWidget) {
    super.didUpdateWidget(oldWidget);
    update();
  }

  void update() {
    final value = widget.expiresAt.difference(now);
    if (mounted) {
      setState(() => remaining = value.isNegative ? Duration.zero : value);
    }
    if (value.isNegative) {
      timer?.cancel();
    }
  }

  @override
  void dispose() {
    timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final seconds = remaining.inSeconds;
    return Semantics(
      label: seconds == 0 ? 'العرض انتهى' : 'متبقي $seconds ثانية',
      child: StatusChip(
        seconds == 0 ? 'انتهى' : '$seconds ث',
        color: seconds < 10 ? AppColors.error : AppColors.accent,
      ),
    );
  }
}

class OfferDetailsPage extends StatefulWidget {
  const OfferDetailsPage({
    required this.gateway,
    required this.offer,
    required this.onAccepted,
    super.key,
  });
  final RunnerGateway gateway;
  final RunnerOffer offer;
  final VoidCallback onAccepted;

  @override
  State<OfferDetailsPage> createState() => _OfferDetailsPageState();
}

class _OfferDetailsPageState extends State<OfferDetailsPage> {
  bool loading = false;
  String? error;

  Future<void> accept() async {
    if (loading || widget.offer.expired) return;
    setState(() => loading = true);
    try {
      await widget.gateway.accept(widget.offer.id);
      if (!mounted) return;
      widget.onAccepted();
      Navigator.pop(context);
    } on ApiFailure catch (caught) {
      if (!mounted) return;
      setState(
        () => error = caught.status == 409
            ? 'العرض مبقاش متاح، غالباً مندوب تاني قبله'
            : caught.status == 404
            ? 'العرض انتهى'
            : apiErrorMessage(caught),
      );
    } catch (caught) {
      if (mounted) setState(() => error = apiErrorMessage(caught));
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  Future<void> reject() async {
    if (loading || widget.offer.expired) return;
    setState(() => loading = true);
    try {
      await widget.gateway.reject(widget.offer.id, 'NOT_AVAILABLE');
      if (mounted) Navigator.pop(context);
    } catch (caught) {
      if (mounted) setState(() => error = apiErrorMessage(caught));
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  @override
  Widget build(BuildContext context) => AppPage(
    title: 'تفاصيل العرض',
    child: ListView(
      padding: const EdgeInsets.fromLTRB(20, 16, 20, 100),
      children: [
        Align(
          alignment: AlignmentDirectional.centerStart,
          child: OfferCountdown(expiresAt: widget.offer.expiresAt),
        ),
        const SizedBox(height: 20),
        Text(
          '${widget.offer.stopCount} محطة',
          style: Theme.of(context).textTheme.headlineMedium,
        ),
        const SizedBox(height: 12),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(18),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text(
                  'ملخص آمن للعرض',
                  style: TextStyle(fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 10),
                Text(
                  'المسافة التقديرية للاستلام: ${ArabicFormat.distance(widget.offer.distanceMeters)}',
                ),
                const Text(
                  'المسافة تقريبية وليست مسافة طريق فعلية.',
                  style: TextStyle(color: AppColors.muted),
                ),
                if (widget.offer.tasks.isNotEmpty)
                  Text(widget.offer.tasks.map(ArabicLabels.task).join(' • ')),
              ],
            ),
          ),
        ),
        const SizedBox(height: 20),
        MayoButton(
          label: 'اقبل العرض',
          loading: loading,
          onPressed: widget.offer.expired ? null : accept,
        ),
        const SizedBox(height: 10),
        MayoButton(
          label: 'مش مناسب دلوقتي',
          kind: MayoButtonKind.secondary,
          onPressed: loading || widget.offer.expired ? null : reject,
        ),
        if (error != null)
          Padding(
            padding: const EdgeInsets.only(top: 16),
            child: Text(error!, style: const TextStyle(color: AppColors.error)),
          ),
      ],
    ),
  );
}

@Deprecated('Use OfferDetailsPage')
class OfferDetails extends OfferDetailsPage {
  const OfferDetails({required super.gateway, required super.offer, super.key})
    : super(onAccepted: _noop);
  static void _noop() {}
}
