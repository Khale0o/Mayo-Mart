import 'package:flutter/material.dart';
import 'package:mobile_core/mobile_core.dart';
import 'package:mobile_design_system/mobile_design_system.dart';
import 'package:runner_app/src/data/runner_gateway.dart';
import 'package:runner_app/src/features/home/runner_home_controller.dart';

class RunnerHomePage extends StatefulWidget {
  const RunnerHomePage({
    required this.controller,
    required this.onOpenOffers,
    required this.onOpenActive,
    super.key,
  });
  final RunnerHomeController controller;
  final VoidCallback onOpenOffers;
  final VoidCallback onOpenActive;

  @override
  State<RunnerHomePage> createState() => _RunnerHomePageState();
}

class _RunnerHomePageState extends State<RunnerHomePage>
    with WidgetsBindingObserver {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) =>
      widget.controller.setForeground(state == AppLifecycleState.resumed);

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AppPage(
    title: 'مايو ماركت',
    child: ListenableBuilder(
      listenable: widget.controller,
      builder: (context, child) {
        final controller = widget.controller;
        if (controller.loading && controller.availability == null) {
          return const LoadingList();
        }
        return RefreshIndicator(
          onRefresh: controller.initialize,
          child: ListView(
            key: const PageStorageKey('runner-home'),
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 100),
            children: [
              const Text(
                'صباح الخير',
                style: TextStyle(fontSize: 24, fontWeight: FontWeight.w800),
              ),
              const Text(
                'جاهز للعمل اليوم؟',
                style: TextStyle(color: AppColors.muted, fontSize: 16),
              ),
              const SizedBox(height: 20),
              ConnectionBanner(
                label: controller.connectionHealthy
                    ? 'متصل بالخدمة'
                    : 'الاتصال غير مستقر — بنحتفظ بآخر حالة',
                connected: controller.connectionHealthy,
                onRetry: controller.initialize,
              ),
              const SizedBox(height: 16),
              AnimatedSwitcher(
                duration: AppMotion.duration(context, AppMotion.standard),
                child: controller.online || controller.busy
                    ? _OnlineCard(
                        key: const ValueKey('online'),
                        controller: controller,
                        onOpenOffers: widget.onOpenOffers,
                        onOpenActive: widget.onOpenActive,
                      )
                    : _OfflineCard(
                        key: const ValueKey('offline'),
                        controller: controller,
                      ),
              ),
              if (controller.error != null)
                Padding(
                  padding: const EdgeInsets.only(top: 12),
                  child: Text(
                    apiErrorMessage(Exception(controller.error)),
                    style: const TextStyle(color: AppColors.error),
                  ),
                ),
              const SizedBox(height: 16),
              Card(
                child: ListTile(
                  minVerticalPadding: 16,
                  leading: const Icon(Icons.two_wheeler_outlined),
                  title: const Text(
                    'حالة المركبة',
                    style: TextStyle(fontWeight: FontWeight.w700),
                  ),
                  subtitle: const Text('جاهزة للعمل حسب بيانات الحساب'),
                  trailing: const Icon(
                    Icons.check_circle_outline,
                    color: AppColors.success,
                  ),
                ),
              ),
            ],
          ),
        );
      },
    ),
  );
}

class _OfflineCard extends StatelessWidget {
  const _OfflineCard({required this.controller, super.key});
  final RunnerHomeController controller;

  @override
  Widget build(BuildContext context) => Card(
    child: Padding(
      padding: const EdgeInsets.all(20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Row(
            children: [
              Icon(Icons.circle, size: 14, color: AppColors.error),
              SizedBox(width: 8),
              Text(
                'غير متاح',
                style: TextStyle(
                  color: AppColors.error,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),
          Text(
            'انت غير متاح دلوقتي',
            style: Theme.of(context).textTheme.headlineMedium,
          ),
          const Text(
            'مش هيوصلك أي عرض لحد ما تبدأ استقبال الطلبات.',
            style: TextStyle(color: AppColors.muted),
          ),
          const SizedBox(height: 20),
          MayoButton(
            label: 'ابدأ استقبال الطلبات',
            icon: Icons.power_settings_new,
            loading: controller.loading,
            onPressed: controller.goOnline,
          ),
          if (!AppEnvironment.developmentTools)
            const Padding(
              padding: EdgeInsets.only(top: 10),
              child: Text(
                'تفعيل الموقع لمرة الإتاحة محتاج إعداد مزود الموقع على الجهاز.',
                style: TextStyle(color: AppColors.muted, fontSize: 12),
              ),
            ),
        ],
      ),
    ),
  );
}

class _OnlineCard extends StatelessWidget {
  const _OnlineCard({
    required this.controller,
    required this.onOpenOffers,
    required this.onOpenActive,
    super.key,
  });
  final RunnerHomeController controller;
  final VoidCallback onOpenOffers;
  final VoidCallback onOpenActive;

  @override
  Widget build(BuildContext context) => Card(
    child: Padding(
      padding: const EdgeInsets.all(20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              const _OnlinePulse(),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  controller.busy
                      ? 'عندك طلب جاري'
                      : 'انت متاح لاستقبال الطلبات',
                  style: const TextStyle(
                    color: AppColors.success,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
              const StatusChip('متصل', color: AppColors.success),
            ],
          ),
          const SizedBox(height: 20),
          if (controller.activeOrder != null)
            MayoButton(
              label: 'افتح الطلب الحالي',
              icon: Icons.assignment_outlined,
              onPressed: onOpenActive,
            )
          else if (controller.offers.isNotEmpty)
            MayoButton(
              label: 'شوف ${controller.offers.length} عرض متاح',
              icon: Icons.local_offer_outlined,
              onPressed: onOpenOffers,
            )
          else
            const EmptyPanel(
              title: 'مستنيين عرض مناسب',
              message: 'هنعرضه هنا من غير بيانات خاصة أو أرقام وهمية.',
              icon: Icons.radar_outlined,
            ),
          if (!controller.busy) ...[
            const SizedBox(height: 12),
            MayoButton(
              label: 'إيقاف استقبال الطلبات',
              kind: MayoButtonKind.secondary,
              loading: controller.loading,
              onPressed: controller.goOffline,
            ),
          ],
        ],
      ),
    ),
  );
}

class _OnlinePulse extends StatefulWidget {
  const _OnlinePulse();

  @override
  State<_OnlinePulse> createState() => _OnlinePulseState();
}

class _OnlinePulseState extends State<_OnlinePulse>
    with SingleTickerProviderStateMixin, WidgetsBindingObserver {
  late final AnimationController controller = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1400),
  );

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final reduced = MediaQuery.of(context).disableAnimations;
    reduced ? controller.stop() : controller.repeat(reverse: true);
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed &&
        !MediaQuery.of(context).disableAnimations) {
      controller.repeat(reverse: true);
    } else {
      controller.stop();
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    controller.dispose();
    super.dispose();
  }

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  Widget build(BuildContext context) => FadeTransition(
    opacity: Tween(begin: .55, end: 1.0).animate(controller),
    child: const Icon(Icons.circle, size: 16, color: AppColors.success),
  );
}

@Deprecated('Use RunnerHomePage')
class RunnerHome extends StatelessWidget {
  RunnerHome({required RunnerGateway gateway, super.key})
    : controller = RunnerHomeController(gateway)..initialize();
  final RunnerHomeController controller;
  @override
  Widget build(BuildContext context) => RunnerHomePage(
    controller: controller,
    onOpenOffers: () {},
    onOpenActive: () {},
  );
}
