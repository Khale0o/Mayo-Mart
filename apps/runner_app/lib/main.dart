import 'dart:async';

import 'package:api_client/api_client.dart';
import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:mobile_core/mobile_core.dart';
import 'package:mobile_design_system/mobile_design_system.dart';

void main() => runApp(const RunnerApp());

class RunnerGateway {
  RunnerGateway(this.session)
    : api = ApiClient(
        baseUrl: AppEnvironment.apiBaseUrl,
        readToken: session.read,
        onSessionExpired: session.clear,
      );
  final SessionStore session;
  final ApiClient api;
  Future<void> developmentLogin() async {
    final value =
        await api.post('/dev/session', {'persona': 'RUNNER'})
            as Map<String, dynamic>;
    await session.write(value['token'] as String);
  }

  Future<Map<String, dynamic>> application() async =>
      await api.get('/runner/application') as Map<String, dynamic>;
  Future<Map<String, dynamic>> availability() async =>
      await api.get('/runner/availability') as Map<String, dynamic>;
  Map<String, dynamic> get location => {
    'latitude': 30.0444,
    'longitude': 31.2357,
    'accuracy': 15,
    'locationTimestamp': DateTime.now().toUtc().toIso8601String(),
  };
  Future<Map<String, dynamic>> online() async =>
      await api.post('/runner/availability/online', location)
          as Map<String, dynamic>;
  Future<Map<String, dynamic>> heartbeat() async =>
      await api.post('/runner/availability/heartbeat', location)
          as Map<String, dynamic>;
  Future<Map<String, dynamic>> offline() async =>
      await api.post('/runner/availability/offline', {})
          as Map<String, dynamic>;
  Future<List<Map<String, dynamic>>> offers() async =>
      List<Map<String, dynamic>>.from(await api.get('/runner/offers') as List);
  Future<Map<String, dynamic>> offer(String id) async =>
      await api.get('/runner/offers/$id') as Map<String, dynamic>;
  Future<Map<String, dynamic>> accept(String id) async =>
      await api.post('/runner/offers/$id/accept', {}) as Map<String, dynamic>;
  Future<void> reject(String id, String reason) =>
      api.post('/runner/offers/$id/reject', {'reasonCode': reason});
  Future<Object?> activeOrder() => api.get('/runner/active-order');
}

class RunnerApp extends StatefulWidget {
  const RunnerApp({super.key, this.gateway, this.initiallyAuthenticated});
  final RunnerGateway? gateway;
  final bool? initiallyAuthenticated;
  @override
  State<RunnerApp> createState() => _RunnerAppState();
}

class _RunnerAppState extends State<RunnerApp> {
  late final gateway = widget.gateway ?? RunnerGateway(SessionStore());
  bool? authenticated;
  bool splash = true;
  bool? onboarded;
  @override
  void initState() {
    super.initState();
    authenticated = widget.initiallyAuthenticated;
    _restore();
  }

  Future<void> _restore() async {
    final token = await gateway.session.read();
    final completed = await gateway.session.hasCompletedOnboarding('runner');
    await Future<void>.delayed(const Duration(milliseconds: 450));
    if (mounted) {
      setState(() {
        authenticated ??= token != null;
        onboarded = completed;
        splash = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) => MaterialApp(
    title: CityRunnerApp.runnerName,
    debugShowCheckedModeBanner: false,
    locale: const Locale('ar', 'EG'),
    supportedLocales: const [Locale('ar', 'EG')],
    localizationsDelegates: const [
      GlobalMaterialLocalizations.delegate,
      GlobalWidgetsLocalizations.delegate,
      GlobalCupertinoLocalizations.delegate,
    ],
    theme: cityRunnerTheme(),
    home: splash
        ? const BrandedSplash(subtitle: 'شغلك منظم وعروضك واضحة')
        : onboarded == false
        ? OnboardingFlow(
            items: const [
              OnboardingItem(
                icon: Icons.toggle_on_outlined,
                title: 'انت المتحكم في وقتك',
                message:
                    'خليك متاح لما تكون جاهز، واقفل استقبال الطلبات وقت ما تحب.',
              ),
              OnboardingItem(
                icon: Icons.local_offer_outlined,
                title: 'عرض واضح قبل القبول',
                message:
                    'شوف عدد المشاوير والمسافة التقديرية ووقت انتهاء العرض.',
              ),
              OnboardingItem(
                icon: Icons.assignment_turned_in_outlined,
                title: 'طلب واحد في كل مرة',
                message:
                    'بعد القبول راجع تفاصيل الطلب، وخطوات التنفيذ هتتفعل في المرحلة الجاية.',
              ),
            ],
            onComplete: () async {
              await gateway.session.completeOnboarding('runner');
              if (mounted) setState(() => onboarded = true);
            },
          )
        : authenticated == null
        ? const Scaffold(body: Center(child: CircularProgressIndicator()))
        : authenticated!
        ? RunnerGate(
            gateway: gateway,
            onLogout: () => setState(() => authenticated = false),
          )
        : RunnerLogin(
            enabled: AppEnvironment.developmentTools,
            onLogin: () async {
              await gateway.developmentLogin();
              if (mounted) setState(() => authenticated = true);
            },
          ),
  );
}

class RunnerLogin extends StatefulWidget {
  const RunnerLogin({required this.enabled, required this.onLogin, super.key});
  final bool enabled;
  final Future<void> Function() onLogin;
  @override
  State<RunnerLogin> createState() => _RunnerLoginState();
}

class _RunnerLoginState extends State<RunnerLogin> {
  bool loading = false;
  String? error;
  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: LayoutBuilder(
        builder: (context, constraints) => SingleChildScrollView(
          keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
          padding: const EdgeInsets.all(24),
          child: ConstrainedBox(
            constraints: BoxConstraints(
              minHeight: constraints.maxHeight > 48
                  ? constraints.maxHeight - 48
                  : 0,
            ),
            child: Center(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 420),
                child: Card(
                  margin: EdgeInsets.zero,
                  child: Padding(
                    padding: const EdgeInsets.all(24),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Icon(
                          Icons.two_wheeler,
                          size: 52,
                          color: AppColors.accent,
                        ),
                        const SizedBox(height: 16),
                        Text(
                          'مشاوير للمندوب',
                          style: Theme.of(context).textTheme.headlineMedium,
                          textAlign: TextAlign.start,
                        ),
                        const SizedBox(height: 8),
                        const Text(
                          'شوف العروض المتاحة ونظم شغلك بهدوء',
                          textAlign: TextAlign.center,
                        ),
                        const SizedBox(height: 24),
                        if (widget.enabled)
                          FilledButton(
                            onPressed: loading
                                ? null
                                : () async {
                                    setState(() {
                                      loading = true;
                                      error = null;
                                    });
                                    try {
                                      await widget.onLogin();
                                    } catch (e) {
                                      if (mounted) {
                                        setState(() => error = arabicError(e));
                                      }
                                    }
                                    if (mounted) {
                                      setState(() => loading = false);
                                    }
                                  },
                            child: Text(
                              loading ? 'جاري الدخول...' : 'الدخول كمندوب',
                            ),
                          )
                        else
                          const Text(
                            'الدخول برقم الموبايل متاح في نسخة الإنتاج',
                          ),
                        if (error != null)
                          Padding(
                            padding: const EdgeInsets.only(top: 12),
                            child: Text(
                              error!,
                              style: const TextStyle(color: AppColors.error),
                              textAlign: TextAlign.start,
                            ),
                          ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    ),
  );
}

class RunnerGate extends StatefulWidget {
  const RunnerGate({required this.gateway, required this.onLogout, super.key});
  final RunnerGateway gateway;
  final VoidCallback onLogout;
  @override
  State<RunnerGate> createState() => _RunnerGateState();
}

class _RunnerGateState extends State<RunnerGate> {
  late Future<Map<String, dynamic>> future = widget.gateway.application();
  @override
  Widget build(BuildContext context) => FutureBuilder<Map<String, dynamic>>(
    future: future,
    builder: (_, snap) {
      if (snap.connectionState != ConnectionState.done) {
        return const Scaffold(body: LoadingList());
      }
      if (snap.hasError) {
        return Scaffold(
          body: ErrorPanel(
            message: arabicError(snap.error!),
            onRetry: () =>
                setState(() => future = widget.gateway.application()),
          ),
        );
      }
      final status = snap.data!['approvalStatus']?.toString();
      if (status != 'APPROVED') {
        return ApprovalState(
          status: status ?? 'NONE',
          reason: snap.data!['reviewReason']?.toString(),
          onLogout: widget.onLogout,
        );
      }
      return RunnerShell(gateway: widget.gateway, onLogout: widget.onLogout);
    },
  );
}

class ApprovalState extends StatelessWidget {
  const ApprovalState({
    required this.status,
    required this.onLogout,
    this.reason,
    super.key,
  });
  final String status;
  final String? reason;
  final VoidCallback onLogout;
  @override
  Widget build(BuildContext context) {
    final title =
        {
          'PENDING': 'طلبك تحت المراجعة',
          'REJECTED': 'طلبك محتاج تعديل',
          'SUSPENDED': 'حساب المندوب موقوف',
        }[status] ??
        'لسه مقدمّتش كمندوب';
    return Scaffold(
      body: SafeArea(
        child: EmptyPanel(
          title: title,
          message: reason ?? 'هنظهر لك تفاصيل التشغيل أول ما الحساب يتعتمد',
          action: TextButton(
            onPressed: onLogout,
            child: const Text('تسجيل الخروج'),
          ),
        ),
      ),
    );
  }
}

class RunnerShell extends StatefulWidget {
  const RunnerShell({required this.gateway, required this.onLogout, super.key});
  final RunnerGateway gateway;
  final VoidCallback onLogout;
  @override
  State<RunnerShell> createState() => _RunnerShellState();
}

class _RunnerShellState extends State<RunnerShell> {
  int index = 0;
  @override
  Widget build(BuildContext context) {
    final pages = [
      RunnerHome(gateway: widget.gateway),
      OffersPage(gateway: widget.gateway),
      ActiveOrderPage(gateway: widget.gateway),
      RunnerAccount(gateway: widget.gateway, onLogout: widget.onLogout),
    ];
    return Scaffold(
      body: AnimatedSwitcher(
        duration: const Duration(milliseconds: 240),
        child: KeyedSubtree(key: ValueKey(index), child: pages[index]),
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: index,
        onDestinationSelected: (v) => setState(() => index = v),
        destinations: const [
          NavigationDestination(
            icon: Icon(Icons.home_outlined),
            label: 'الرئيسية',
          ),
          NavigationDestination(
            icon: Icon(Icons.local_offer_outlined),
            label: 'العروض',
          ),
          NavigationDestination(
            icon: Icon(Icons.assignment_outlined),
            label: 'الطلب الحالي',
          ),
          NavigationDestination(
            icon: Icon(Icons.person_outline),
            label: 'حسابي',
          ),
        ],
      ),
    );
  }
}

class RunnerHome extends StatefulWidget {
  const RunnerHome({required this.gateway, super.key});
  final RunnerGateway gateway;
  @override
  State<RunnerHome> createState() => _RunnerHomeState();
}

class _RunnerHomeState extends State<RunnerHome> with WidgetsBindingObserver {
  Map<String, dynamic>? value;
  Timer? heartbeat;
  String? error;
  bool changing = false;
  bool get isOnline =>
      ['ONLINE', 'BUSY'].contains(value?['availabilityStatus']);
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    load();
  }

  Future<void> load() async {
    try {
      final v = await widget.gateway.availability();
      if (mounted) {
        setState(() => value = v);
        _syncHeartbeat();
      }
    } catch (e) {
      if (mounted) setState(() => error = arabicError(e));
    }
  }

  void _syncHeartbeat() {
    heartbeat?.cancel();
    if (isOnline && value?['availabilityStatus'] != 'BUSY') {
      heartbeat = Timer.periodic(const Duration(seconds: 30), (_) async {
        try {
          await widget.gateway.heartbeat();
          if (mounted) setState(() => error = null);
        } catch (_) {
          if (mounted) {
            setState(() => error = 'الاتصال ضعيف، بنحاول نحدث حالتك');
          }
        }
      });
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state != AppLifecycleState.resumed) {
      heartbeat?.cancel();
    } else {
      _syncHeartbeat();
    }
  }

  Future<void> toggle() async {
    setState(() => changing = true);
    try {
      value = isOnline
          ? await widget.gateway.offline()
          : await widget.gateway.online();
      error = null;
    } catch (e) {
      error = arabicError(e);
    }
    if (mounted) {
      setState(() => changing = false);
      _syncHeartbeat();
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    heartbeat?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AppPage(
    child: value == null && error == null
        ? const LoadingList()
        : RefreshIndicator(
            onRefresh: load,
            child: ListView(
              padding: const EdgeInsets.all(20),
              children: [
                Text(
                  'جاهز للمشاوير؟',
                  style: Theme.of(context).textTheme.headlineMedium,
                ),
                const SizedBox(height: 8),
                Text(
                  isOnline ? 'انت متاح لاستقبال طلبات' : 'انت غير متاح دلوقتي',
                  style: const TextStyle(color: AppColors.muted),
                ),
                const SizedBox(height: 24),
                AnimatedContainer(
                  duration: const Duration(milliseconds: 240),
                  padding: const EdgeInsets.all(22),
                  decoration: BoxDecoration(
                    color: isOnline
                        ? AppColors.success.withValues(alpha: .08)
                        : AppColors.surface,
                    border: Border.all(
                      color: isOnline ? AppColors.success : AppColors.border,
                    ),
                    borderRadius: BorderRadius.circular(18),
                  ),
                  child: Column(
                    children: [
                      Icon(
                        isOnline
                            ? Icons.wifi_tethering
                            : Icons.power_settings_new,
                        size: 54,
                        color: isOnline ? AppColors.success : AppColors.muted,
                      ),
                      const SizedBox(height: 12),
                      Text(
                        value?['availabilityStatus'] == 'BUSY'
                            ? 'مشغول في طلب'
                            : isOnline
                            ? 'متاح'
                            : 'غير متاح',
                        style: Theme.of(context).textTheme.titleLarge,
                      ),
                      const SizedBox(height: 16),
                      FilledButton(
                        onPressed:
                            changing || value?['availabilityStatus'] == 'BUSY'
                            ? null
                            : toggle,
                        child: Text(
                          changing
                              ? 'جاري التحديث...'
                              : isOnline
                              ? 'انهِ التوفر'
                              : 'ابدأ استقبال طلبات',
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 18),
                Card(
                  child: ListTile(
                    leading: const Icon(Icons.location_on_outlined),
                    title: const Text('منطقة التشغيل'),
                    subtitle: Text(
                      value?['serviceZoneName']?.toString() ??
                          'منطقة التجربة - وسط القاهرة',
                    ),
                  ),
                ),
                Card(
                  child: ListTile(
                    leading: const Icon(Icons.schedule),
                    title: const Text('آخر تحديث للموقع'),
                    subtitle: Text(
                      value?['heartbeatTimestamp'] == null
                          ? 'لسه مفيش تحديث'
                          : ArabicFormat.date(
                              DateTime.parse(
                                value!['heartbeatTimestamp'].toString(),
                              ),
                            ),
                    ),
                  ),
                ),
                if (AppEnvironment.developmentTools)
                  const Padding(
                    padding: EdgeInsets.all(8),
                    child: Text(
                      'الموقع المستخدم للتجربة: ميدان التحرير. تشغيل الموقع في الخلفية مش جاهز للإنتاج.',
                      style: TextStyle(color: AppColors.muted),
                    ),
                  ),
                if (error != null)
                  Text(error!, style: const TextStyle(color: AppColors.error)),
              ],
            ),
          ),
  );
}

class OffersPage extends StatefulWidget {
  const OffersPage({required this.gateway, super.key});
  final RunnerGateway gateway;
  @override
  State<OffersPage> createState() => _OffersPageState();
}

class _OffersPageState extends State<OffersPage> {
  late Future<List<Map<String, dynamic>>> future = widget.gateway.offers();
  void reload() => setState(() => future = widget.gateway.offers());
  @override
  Widget build(BuildContext context) => AppPage(
    child: Column(
      children: [
        Padding(
          padding: const EdgeInsets.all(20),
          child: Align(
            alignment: Alignment.centerRight,
            child: Text(
              'العروض المتاحة',
              style: Theme.of(context).textTheme.headlineMedium,
            ),
          ),
        ),
        Expanded(
          child: FutureBuilder<List<Map<String, dynamic>>>(
            future: future,
            builder: (_, snap) {
              if (snap.connectionState != ConnectionState.done) {
                return const LoadingList();
              }
              if (snap.hasError) {
                return ErrorPanel(
                  message: arabicError(snap.error!),
                  onRetry: reload,
                );
              }
              final values = snap.data!;
              if (values.isEmpty) {
                return const EmptyPanel(
                  title: 'مفيش عروض دلوقتي',
                  message: 'خليك متاح، والعروض القريبة هتظهر هنا',
                );
              }
              return RefreshIndicator(
                onRefresh: () async => reload(),
                child: ListView.builder(
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  itemCount: values.length,
                  itemBuilder: (_, i) {
                    final item = values[i];
                    return Card(
                      child: ListTile(
                        onTap: () async {
                          await Navigator.push(
                            context,
                            MaterialPageRoute<void>(
                              builder: (_) => OfferDetails(
                                gateway: widget.gateway,
                                offer: item,
                              ),
                            ),
                          );
                          reload();
                        },
                        leading: const CircleAvatar(child: Icon(Icons.route)),
                        title: Text('${item['stopCount'] ?? 0} مشاوير'),
                        subtitle: Text(
                          'يبعد ${ArabicFormat.distance(num.tryParse(item['distanceEstimateMeters']?.toString() ?? '') ?? 0)}',
                        ),
                        trailing: const Icon(Icons.chevron_left),
                      ),
                    );
                  },
                ),
              );
            },
          ),
        ),
      ],
    ),
  );
}

class OfferDetails extends StatefulWidget {
  const OfferDetails({required this.gateway, required this.offer, super.key});
  final RunnerGateway gateway;
  final Map<String, dynamic> offer;
  @override
  State<OfferDetails> createState() => _OfferDetailsState();
}

class _OfferDetailsState extends State<OfferDetails> {
  Timer? timer;
  Duration remaining = Duration.zero;
  String? error;
  bool loading = false;
  @override
  void initState() {
    super.initState();
    tick();
    timer = Timer.periodic(const Duration(seconds: 1), (_) => tick());
  }

  void tick() {
    final end = DateTime.tryParse(widget.offer['expiresAt']?.toString() ?? '');
    if (mounted) {
      setState(
        () => remaining = end?.difference(DateTime.now()) ?? Duration.zero,
      );
    }
  }

  @override
  void dispose() {
    timer?.cancel();
    super.dispose();
  }

  Future<void> accept() async {
    setState(() => loading = true);
    try {
      await widget.gateway.accept(widget.offer['id'].toString());
      if (mounted) {
        Navigator.pushReplacement(
          context,
          MaterialPageRoute<void>(
            builder: (_) => ActiveOrderPage(gateway: widget.gateway),
          ),
        );
      }
    } catch (e) {
      setState(
        () => error = e is ApiFailure && e.status == 409
            ? 'العرض مبقاش متاح، غالبا مندوب تاني قبله'
            : arabicError(e),
      );
    }
    setState(() => loading = false);
  }

  @override
  Widget build(BuildContext context) => AppPage(
    title: 'تفاصيل العرض',
    child: ListView(
      padding: const EdgeInsets.all(20),
      children: [
        StatusChip(
          remaining.isNegative
              ? 'العرض انتهى'
              : 'متبقي ${remaining.inSeconds} ثانية',
          color: remaining.inSeconds < 10 ? AppColors.error : AppColors.warning,
        ),
        const SizedBox(height: 18),
        Text(
          '${widget.offer['stopCount'] ?? 0} مشاوير',
          style: Theme.of(context).textTheme.headlineMedium,
        ),
        const SizedBox(height: 8),
        Text(
          'المسافة التقريبية للاستلام: ${ArabicFormat.distance(num.tryParse(widget.offer['distanceEstimateMeters']?.toString() ?? '') ?? 0)}',
        ),
        const Text(
          'المسافة تقديرية ومش مسافة طريق فعلية',
          style: TextStyle(color: AppColors.muted),
        ),
        const SizedBox(height: 24),
        FilledButton(
          onPressed: loading || remaining.isNegative ? null : accept,
          child: const Text('اقبل العرض'),
        ),
        OutlinedButton(
          onPressed: remaining.isNegative
              ? null
              : () async {
                  await widget.gateway.reject(
                    widget.offer['id'].toString(),
                    'NOT_AVAILABLE',
                  );
                  if (!context.mounted) return;
                  Navigator.pop(context);
                },
          child: const Text('مش مناسب دلوقتي'),
        ),
        if (error != null)
          Padding(
            padding: const EdgeInsets.only(top: 12),
            child: Text(error!, style: const TextStyle(color: AppColors.error)),
          ),
      ],
    ),
  );
}

class ActiveOrderPage extends StatelessWidget {
  const ActiveOrderPage({required this.gateway, super.key});
  final RunnerGateway gateway;
  @override
  Widget build(BuildContext context) => AppPage(
    child: FutureBuilder<Object?>(
      future: gateway.activeOrder(),
      builder: (_, snap) {
        if (snap.connectionState != ConnectionState.done) {
          return const LoadingList();
        }
        if (snap.hasError || snap.data == null) {
          return const EmptyPanel(
            title: 'مفيش طلب مسند ليك',
            message: 'لما تقبل عرض هتلاقي تفاصيله هنا',
          );
        }
        final value = snap.data as Map<String, dynamic>;
        final order =
            (value['order'] as Map?)?.cast<String, dynamic>() ?? value;
        return ListView(
          padding: const EdgeInsets.all(20),
          children: [
            Text(
              'الطلب اتسند ليك',
              style: Theme.of(context).textTheme.headlineMedium,
            ),
            const SizedBox(height: 8),
            const Text('راجع تفاصيل المشاوير قبل ما تبدأ'),
            const SizedBox(height: 18),
            ...List<Map<String, dynamic>>.from(
              order['stops'] as List? ?? [],
            ).map(
              (stop) => Card(
                child: ListTile(
                  leading: CircleAvatar(child: Text('${stop['sequence']}')),
                  title: Text(
                    stop['title']?.toString() ??
                        ArabicLabels.task(stop['taskType'].toString()),
                  ),
                  subtitle: Text(
                    stop['formattedAddress']?.toString() ??
                        'تفاصيل العنوان متاحة بعد الإسناد',
                  ),
                ),
              ),
            ),
            const SizedBox(height: 16),
            const Card(
              child: Padding(
                padding: EdgeInsets.all(18),
                child: Text(
                  'خطوات التنفيذ هتتفعل في المرحلة الجاية. مفيش إجراء مطلوب منك هنا دلوقتي.',
                ),
              ),
            ),
          ],
        );
      },
    ),
  );
}

class RunnerAccount extends StatelessWidget {
  const RunnerAccount({
    required this.gateway,
    required this.onLogout,
    super.key,
  });
  final RunnerGateway gateway;
  final VoidCallback onLogout;
  @override
  Widget build(BuildContext context) => AppPage(
    child: ListView(
      padding: const EdgeInsets.all(20),
      children: [
        Text('حسابي', style: Theme.of(context).textTheme.headlineMedium),
        const SizedBox(height: 18),
        const Card(
          child: ListTile(
            leading: Icon(Icons.two_wheeler),
            title: Text('المركبة النشطة'),
            subtitle: Text('موتوسيكل — DEV 1234'),
          ),
        ),
        OutlinedButton(
          onPressed: () async {
            await gateway.session.clear();
            onLogout();
          },
          child: const Text('تسجيل الخروج'),
        ),
      ],
    ),
  );
}
