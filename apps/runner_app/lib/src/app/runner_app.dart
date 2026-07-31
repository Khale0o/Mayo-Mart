import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:mobile_core/mobile_core.dart';
import 'package:mobile_design_system/mobile_design_system.dart';
import 'package:runner_app/src/data/runner_gateway.dart';
import 'package:runner_app/src/domain/runner_models.dart';
import 'package:runner_app/src/features/auth/runner_auth_page.dart';
import 'package:runner_app/src/features/home/runner_shell.dart';

class RunnerApp extends StatefulWidget {
  const RunnerApp({super.key, this.gateway, this.initiallyAuthenticated});
  final RunnerGateway? gateway;
  final bool? initiallyAuthenticated;

  @override
  State<RunnerApp> createState() => _RunnerAppState();
}

class _RunnerAppState extends State<RunnerApp> {
  late final RunnerGateway gateway =
      widget.gateway ?? RunnerGateway(SessionStore());
  late final bool ownsGateway = widget.gateway == null;
  bool? authenticated;
  bool? onboarded;
  bool splash = true;

  @override
  void initState() {
    super.initState();
    authenticated = widget.initiallyAuthenticated;
    restore();
  }

  Future<void> restore() async {
    final tokenFuture = gateway.session.read();
    final onboardingFuture = gateway.session.hasCompletedOnboarding('runner');
    await Future<void>.delayed(const Duration(milliseconds: 420));
    final token = await tokenFuture;
    final onboarding = await onboardingFuture;
    if (!mounted) return;
    setState(() {
      authenticated ??= token != null;
      onboarded = onboarding;
      splash = false;
    });
  }

  @override
  void dispose() {
    if (ownsGateway) gateway.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => MaterialApp(
    title: MayoApp.runnerName,
    debugShowCheckedModeBanner: false,
    locale: const Locale('ar', 'EG'),
    supportedLocales: const [Locale('ar', 'EG')],
    localizationsDelegates: const [
      GlobalMaterialLocalizations.delegate,
      GlobalWidgetsLocalizations.delegate,
      GlobalCupertinoLocalizations.delegate,
    ],
    theme: mayoMarketTheme(),
    home: splash
        ? const BrandedSplash(subtitle: 'تطبيق المندوب')
        : onboarded == false
        ? OnboardingFlow(
            items: const [
              OnboardingItem(
                icon: Icons.schedule_outlined,
                title: 'اشتغل في وقتك',
                message: 'خليك متاح لاستقبال الطلبات المناسبة لما تكون جاهز.',
              ),
              OnboardingItem(
                icon: Icons.local_offer_outlined,
                title: 'راجع العرض قبل القبول',
                message:
                    'شوف عدد المحطات والمسافة ووقت انتهاء العرض قبل القرار.',
              ),
              OnboardingItem(
                icon: Icons.route_outlined,
                title: 'نفذ طلب متعدد المحطات',
                message:
                    'مندوب واحد ينفذ المحطات بالترتيب وخطوة واحدة واضحة كل مرة.',
              ),
            ],
            onComplete: () async {
              await gateway.session.completeOnboarding('runner');
              if (mounted) setState(() => onboarded = true);
            },
          )
        : authenticated == true
        ? RunnerGate(
            gateway: gateway,
            onLogout: () async {
              await gateway.session.clear();
              if (mounted) setState(() => authenticated = false);
            },
          )
        : RunnerAuthPage(
            developmentEnabled: AppEnvironment.developmentTools,
            onDevelopmentLogin: () async {
              await gateway.developmentLogin();
              if (mounted) setState(() => authenticated = true);
            },
          ),
  );
}

class RunnerGate extends StatefulWidget {
  const RunnerGate({required this.gateway, required this.onLogout, super.key});
  final RunnerGateway gateway;
  final Future<void> Function() onLogout;

  @override
  State<RunnerGate> createState() => _RunnerGateState();
}

class _RunnerGateState extends State<RunnerGate> {
  late Future<RunnerApplication> future = widget.gateway.application();

  void reload() => setState(() => future = widget.gateway.application());

  @override
  Widget build(BuildContext context) => FutureBuilder<RunnerApplication>(
    future: future,
    builder: (_, snapshot) {
      if (snapshot.connectionState != ConnectionState.done) {
        return const Scaffold(body: LoadingList());
      }
      if (snapshot.hasError) {
        return Scaffold(
          body: SafeArea(
            child: ErrorPanel(
              message: apiErrorMessage(snapshot.error!),
              onRetry: reload,
            ),
          ),
        );
      }
      final application = snapshot.data!;
      if (application.approved) {
        return RunnerShell(
          gateway: widget.gateway,
          application: application,
          onLogout: widget.onLogout,
        );
      }
      final state = switch (application.approvalStatus) {
        'PENDING' => (
          'طلبك تحت المراجعة',
          'هنبلغك أول ما المراجعة تخلص.',
          Icons.hourglass_top_outlined,
        ),
        'REJECTED' => (
          'طلبك محتاج تعديل',
          application.reviewReason ?? 'راجع البيانات المطلوبة.',
          Icons.edit_note_outlined,
        ),
        'SUSPENDED' => (
          'الحساب موقوف',
          application.reviewReason ?? 'تواصل مع الدعم لمراجعة الحساب.',
          Icons.block_outlined,
        ),
        _ => (
          'الحساب غير نشط',
          'مش متاح استقبال أو تنفيذ طلبات بالحالة الحالية.',
          Icons.person_off_outlined,
        ),
      };
      return Scaffold(
        appBar: const MayoAppBar(title: 'تطبيق المندوب'),
        body: SafeArea(
          child: EmptyPanel(
            title: state.$1,
            message: state.$2,
            icon: state.$3,
            action: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                MayoButton(
                  label: 'تحديث الحالة',
                  icon: Icons.refresh,
                  expand: false,
                  kind: MayoButtonKind.secondary,
                  onPressed: reload,
                ),
                TextButton(
                  onPressed: widget.onLogout,
                  child: const Text('تسجيل الخروج'),
                ),
              ],
            ),
          ),
        ),
      );
    },
  );
}
