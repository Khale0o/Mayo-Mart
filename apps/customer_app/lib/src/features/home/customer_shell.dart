import 'package:customer_app/src/data/customer_gateway.dart';
import 'package:customer_app/src/domain/customer_models.dart';
import 'package:customer_app/src/features/addresses/addresses_page.dart';
import 'package:customer_app/src/features/orders/order_builder_page.dart';
import 'package:customer_app/src/features/orders/order_detail_page.dart';
import 'package:customer_app/src/features/orders/orders_page.dart';
import 'package:flutter/material.dart';
import 'package:mobile_core/mobile_core.dart';
import 'package:mobile_design_system/mobile_design_system.dart';

class CustomerShell extends StatefulWidget {
  const CustomerShell({
    required this.gateway,
    required this.onLogout,
    super.key,
  });
  final CustomerGateway gateway;
  final Future<void> Function() onLogout;

  @override
  State<CustomerShell> createState() => _CustomerShellState();
}

class _CustomerShellState extends State<CustomerShell> {
  int index = 0;

  @override
  Widget build(BuildContext context) => Scaffold(
    body: IndexedStack(
      index: index,
      children: [
        CustomerHome(
          gateway: widget.gateway,
          onOpenOrders: () => setState(() => index = 1),
        ),
        AppPage(
          title: 'طلباتي',
          child: OrdersPage(gateway: widget.gateway),
        ),
        AddressesPage(gateway: widget.gateway),
        ProfilePage(gateway: widget.gateway, onLogout: widget.onLogout),
      ],
    ),
    bottomNavigationBar: MayoBottomNavigation(
      index: index,
      onChanged: (value) => setState(() => index = value),
      destinations: const [
        NavigationDestination(
          icon: Icon(Icons.home_outlined),
          selectedIcon: Icon(Icons.home),
          label: 'الرئيسية',
        ),
        NavigationDestination(
          icon: Icon(Icons.receipt_long_outlined),
          selectedIcon: Icon(Icons.receipt_long),
          label: 'طلباتي',
        ),
        NavigationDestination(
          icon: Icon(Icons.location_on_outlined),
          selectedIcon: Icon(Icons.location_on),
          label: 'العناوين',
        ),
        NavigationDestination(
          icon: Icon(Icons.person_outline),
          selectedIcon: Icon(Icons.person),
          label: 'حسابي',
        ),
      ],
    ),
  );
}

class CustomerHome extends StatefulWidget {
  const CustomerHome({
    required this.gateway,
    required this.onOpenOrders,
    super.key,
  });
  final CustomerGateway gateway;
  final VoidCallback onOpenOrders;

  @override
  State<CustomerHome> createState() => _CustomerHomeState();
}

class _CustomerHomeState extends State<CustomerHome> {
  late Future<_HomeData> future;

  @override
  void initState() {
    super.initState();
    future = load();
  }

  Future<_HomeData> load() async {
    final results = await Future.wait([
      widget.gateway.profile(),
      widget.gateway.orders(),
    ]);
    final orders = results[1] as List<CustomerOrder>;
    return _HomeData(
      profile: results[0] as Map<String, dynamic>,
      active: orders.where((order) => !order.terminal).firstOrNull,
    );
  }

  void reload() => setState(() => future = load());

  void start(String taskType) => Navigator.push(
    context,
    MaterialPageRoute<void>(
      builder: (_) =>
          OrderBuilderPage(gateway: widget.gateway, initialTaskType: taskType),
    ),
  ).then((_) => reload());

  @override
  Widget build(BuildContext context) => AppPage(
    title: 'مايو ماركت',
    child: FutureBuilder<_HomeData>(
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
        final data = snapshot.data!;
        final name =
            data.profile['fullName']?.toString().split(' ').firstOrNull ??
            'صاحبنا';
        return RefreshIndicator(
          onRefresh: () async => reload(),
          child: ListView(
            key: const PageStorageKey('customer-home'),
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 100),
            children: [
              Text(
                'صباح الخير، $name',
                style: Theme.of(context).textTheme.headlineMedium,
              ),
              const Text(
                'جاهزين نوصل طلباتك النهارده؟',
                style: TextStyle(color: AppColors.muted, fontSize: 16),
              ),
              const SizedBox(height: 20),
              Container(
                padding: const EdgeInsets.all(20),
                decoration: BoxDecoration(
                  color: AppColors.primaryContainer,
                  borderRadius: BorderRadius.circular(20),
                  boxShadow: const [
                    BoxShadow(
                      color: Color(0x1F000D23),
                      blurRadius: 22,
                      offset: Offset(0, 8),
                    ),
                  ],
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const Text(
                      'لحد 3 مشاوير، مندوب واحد',
                      style: TextStyle(
                        color: Colors.white,
                        fontSize: 22,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 6),
                    const Text(
                      'وفر وقتك واجمع كل مشاويرك في رحلة واحدة.',
                      style: TextStyle(color: Color(0xFFD6E3FF)),
                    ),
                    const SizedBox(height: 16),
                    MayoButton(
                      label: 'اطلب مندوب',
                      expand: false,
                      onPressed: () => start('PICKUP'),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 24),
              const SectionTitle('اختار الخدمة'),
              const SizedBox(height: 12),
              GridView.count(
                crossAxisCount: MediaQuery.sizeOf(context).width < 350 ? 1 : 2,
                childAspectRatio: MediaQuery.sizeOf(context).width < 350
                    ? 2.4
                    : 1.18,
                mainAxisSpacing: 12,
                crossAxisSpacing: 12,
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                children: const [
                  _ServiceData(
                    'PURCHASE',
                    'شراء من مكان',
                    'نشتريلك اللي محتاجه',
                    Icons.shopping_cart_outlined,
                  ),
                  _ServiceData(
                    'PICKUP',
                    'استلام وتوصيل',
                    'ننقل حاجتك بأمان',
                    Icons.local_shipping_outlined,
                  ),
                  _ServiceData(
                    'DOCUMENT',
                    'مستندات',
                    'تسليم وتوصيل أوراق',
                    Icons.description_outlined,
                  ),
                  _ServiceData(
                    'PERSON_TO_PERSON',
                    'من شخص لشخص',
                    'توصيل سريع للأفراد',
                    Icons.person_pin_circle_outlined,
                  ),
                ].map((data) => _ServiceCard(data: data)).toList(),
              ),
              if (data.active != null) ...[
                const SizedBox(height: 24),
                SectionTitle(
                  'طلبك الحالي',
                  action: TextButton(
                    onPressed: widget.onOpenOrders,
                    child: const Text('كل الطلبات'),
                  ),
                ),
                const SizedBox(height: 12),
                _ActiveOrderCard(
                  order: data.active!,
                  onTap: () => Navigator.push(
                    context,
                    MaterialPageRoute<void>(
                      builder: (_) => OrderDetailPage(
                        gateway: widget.gateway,
                        orderId: data.active!.id,
                      ),
                    ),
                  ).then((_) => reload()),
                ),
              ],
            ],
          ),
        );
      },
    ),
  );
}

class _ServiceData extends StatelessWidget {
  const _ServiceData(this.type, this.title, this.subtitle, this.icon);
  final String type;
  final String title;
  final String subtitle;
  final IconData icon;

  @override
  Widget build(BuildContext context) => const SizedBox.shrink();
}

class _ServiceCard extends StatelessWidget {
  const _ServiceCard({required this.data});
  final _ServiceData data;

  @override
  Widget build(BuildContext context) {
    final home = context.findAncestorStateOfType<_CustomerHomeState>();
    final icon = Container(
      width: 44,
      height: 44,
      decoration: BoxDecoration(
        color: AppColors.accent.withValues(alpha: .1),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Icon(data.icon, color: AppColors.accentDark),
    );
    final copy = Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(data.title, style: const TextStyle(fontWeight: FontWeight.w700)),
        Text(
          data.subtitle,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: const TextStyle(color: AppColors.muted, fontSize: 12),
        ),
      ],
    );
    return Card(
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: () => home?.start(data.type),
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: LayoutBuilder(
            builder: (context, constraints) => constraints.maxWidth > 200
                ? Row(
                    children: [
                      icon,
                      const SizedBox(width: 12),
                      Expanded(child: copy),
                    ],
                  )
                : Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [icon, const SizedBox(height: 8), copy],
                  ),
          ),
        ),
      ),
    );
  }
}

class _ActiveOrderCard extends StatelessWidget {
  const _ActiveOrderCard({required this.order, required this.onTap});
  final CustomerOrder order;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Card(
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
                Expanded(
                  child: TechnicalText(
                    '#${order.id}',
                    style: const TextStyle(fontWeight: FontWeight.w700),
                  ),
                ),
                StatusChip(
                  ArabicLabels.progressLabel(order.progress),
                  color: AppColors.accent,
                ),
              ],
            ),
            const SizedBox(height: 12),
            StopTimeline(
              stops: order.stops
                  .map(
                    (stop) => TimelineStop(
                      sequence: stop.sequence,
                      title: stop.title,
                      status: stop.status,
                      subtitle: ArabicLabels.stop(stop.status),
                    ),
                  )
                  .toList(),
            ),
            if (order.runner?.firstName != null)
              Text(
                'المندوب: ${order.runner!.firstName}',
                style: const TextStyle(color: AppColors.muted),
              ),
            const SizedBox(height: 12),
            MayoButton(
              label: 'تابع الطلب',
              kind: MayoButtonKind.secondary,
              onPressed: onTap,
            ),
          ],
        ),
      ),
    ),
  );
}

class ProfilePage extends StatefulWidget {
  const ProfilePage({required this.gateway, required this.onLogout, super.key});
  final CustomerGateway gateway;
  final Future<void> Function() onLogout;

  @override
  State<ProfilePage> createState() => _ProfilePageState();
}

class _ProfilePageState extends State<ProfilePage> {
  late Future<Map<String, dynamic>> future = widget.gateway.profile();

  Future<void> edit(Map<String, dynamic> profile) async {
    final controller = TextEditingController(
      text: profile['fullName']?.toString(),
    );
    final name = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (context) => Padding(
        padding: EdgeInsets.fromLTRB(
          20,
          24,
          20,
          MediaQuery.viewInsetsOf(context).bottom + 24,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text('عدل بياناتك', style: Theme.of(context).textTheme.titleLarge),
            const SizedBox(height: 16),
            TextField(
              controller: controller,
              autofocus: true,
              decoration: const InputDecoration(labelText: 'الاسم بالكامل'),
            ),
            const SizedBox(height: 16),
            MayoButton(
              label: 'حفظ',
              onPressed: () => Navigator.pop(context, controller.text.trim()),
            ),
          ],
        ),
      ),
    );
    controller.dispose();
    if (name == null || name.length < 2) return;
    await widget.gateway.saveProfile(name);
    if (mounted) setState(() => future = widget.gateway.profile());
  }

  @override
  Widget build(BuildContext context) => AppPage(
    title: 'حسابي',
    child: FutureBuilder<Map<String, dynamic>>(
      future: future,
      builder: (_, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const LoadingList();
        }
        if (snapshot.hasError) {
          return ErrorPanel(
            message: apiErrorMessage(snapshot.error!),
            onRetry: () => setState(() => future = widget.gateway.profile()),
          );
        }
        final profile = snapshot.data!;
        return ListView(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 100),
          children: [
            Card(
              child: ListTile(
                minVerticalPadding: 18,
                onTap: () => edit(profile),
                leading: const CircleAvatar(
                  backgroundColor: AppColors.primary,
                  foregroundColor: Colors.white,
                  child: Icon(Icons.person),
                ),
                title: Text(
                  profile['fullName']?.toString() ?? 'الاسم',
                  style: const TextStyle(fontWeight: FontWeight.w700),
                ),
                subtitle: TechnicalText(
                  profile['phone']?.toString() ?? '',
                  textAlign: TextAlign.right,
                ),
                trailing: const Icon(Icons.edit_outlined),
              ),
            ),
            const SizedBox(height: 12),
            Card(
              child: ListTile(
                leading: const Icon(Icons.two_wheeler_outlined),
                title: const Text('التقديم كمندوب'),
                subtitle: const Text('تابع حالة الطلب من البيانات الفعلية'),
                trailing: const Icon(Icons.chevron_left),
                onTap: () => Navigator.push(
                  context,
                  MaterialPageRoute<void>(
                    builder: (_) =>
                        RunnerApplicationPage(gateway: widget.gateway),
                  ),
                ),
              ),
            ),
            const SizedBox(height: 12),
            const Card(
              child: Column(
                children: [
                  ListTile(
                    leading: Icon(Icons.support_agent_outlined),
                    title: Text('الدعم'),
                    subtitle: Text('قريباً — مفيش محادثة مفعلة حالياً'),
                  ),
                  Divider(height: 1),
                  ListTile(
                    leading: Icon(Icons.gavel_outlined),
                    title: Text('الشروط'),
                    subtitle: Text('صفحة معلومات غير تشغيلية'),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 24),
            MayoButton(
              label: 'تسجيل الخروج',
              kind: MayoButtonKind.destructive,
              onPressed: widget.onLogout,
            ),
          ],
        );
      },
    ),
  );
}

class RunnerApplicationPage extends StatefulWidget {
  const RunnerApplicationPage({required this.gateway, super.key});
  final CustomerGateway gateway;

  @override
  State<RunnerApplicationPage> createState() => _RunnerApplicationPageState();
}

class _RunnerApplicationPageState extends State<RunnerApplicationPage> {
  final name = TextEditingController();
  final plate = TextEditingController();
  late Future<Map<String, dynamic>> future = widget.gateway.runnerApplication();
  bool submitting = false;
  String? error;

  @override
  void dispose() {
    name.dispose();
    plate.dispose();
    super.dispose();
  }

  Future<void> submit() async {
    setState(() => submitting = true);
    try {
      await widget.gateway.applyRunner({
        'fullName': name.text.trim(),
        'vehicleType': 'MOTORCYCLE',
        'plateNumber': plate.text.trim(),
      });
      if (mounted) setState(() => future = widget.gateway.runnerApplication());
    } catch (caught) {
      if (mounted) setState(() => error = apiErrorMessage(caught));
    } finally {
      if (mounted) setState(() => submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) => AppPage(
    title: 'التقديم كمندوب',
    child: FutureBuilder<Map<String, dynamic>>(
      future: future,
      builder: (_, snapshot) {
        if (snapshot.connectionState != ConnectionState.done &&
            !snapshot.hasError) {
          return const LoadingList();
        }
        if (snapshot.hasData) {
          final data = snapshot.data!;
          final status = data['approvalStatus']?.toString() ?? 'PENDING';
          final label =
              const {
                'PENDING': 'طلبك تحت المراجعة',
                'APPROVED': 'حسابك معتمد',
                'REJECTED': 'الطلب محتاج تعديل',
                'SUSPENDED': 'الحساب موقوف',
              }[status] ??
              'الحالة غير متاحة';
          return EmptyPanel(
            title: label,
            message:
                data['reviewReason']?.toString() ??
                'هنعرض أي تحديث هنا فور توفره.',
            icon: status == 'APPROVED'
                ? Icons.verified_outlined
                : Icons.hourglass_top_outlined,
          );
        }
        return ListView(
          padding: const EdgeInsets.all(20),
          children: [
            const Text(
              'اكتب بياناتك الأساسية وهنراجع طلبك',
              style: TextStyle(color: AppColors.muted),
            ),
            const SizedBox(height: 16),
            TextField(
              controller: name,
              decoration: const InputDecoration(labelText: 'الاسم بالكامل'),
            ),
            const SizedBox(height: 12),
            Directionality(
              textDirection: TextDirection.ltr,
              child: TextField(
                controller: plate,
                textAlign: TextAlign.left,
                decoration: const InputDecoration(labelText: 'رقم المركبة'),
              ),
            ),
            if (error != null)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 12),
                child: Text(
                  error!,
                  style: const TextStyle(color: AppColors.error),
                ),
              ),
            const SizedBox(height: 16),
            MayoButton(
              label: 'ابعت طلب التقديم',
              loading: submitting,
              onPressed: submit,
            ),
          ],
        );
      },
    ),
  );
}

class _HomeData {
  const _HomeData({required this.profile, this.active});
  final Map<String, dynamic> profile;
  final CustomerOrder? active;
}

extension _FirstOrNull<T> on Iterable<T> {
  T? get firstOrNull => isEmpty ? null : first;
}
