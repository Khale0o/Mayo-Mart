import 'package:customer_app/src/data/customer_gateway.dart';
import 'package:customer_app/src/features/auth/customer_auth_page.dart';
import 'package:customer_app/src/features/home/customer_shell.dart';
import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:mobile_core/mobile_core.dart';
import 'package:mobile_design_system/mobile_design_system.dart';

class CustomerApp extends StatefulWidget {
  const CustomerApp({super.key, this.gateway, this.initiallyAuthenticated});
  final CustomerGateway? gateway;
  final bool? initiallyAuthenticated;

  @override
  State<CustomerApp> createState() => _CustomerAppState();
}

class _CustomerAppState extends State<CustomerApp> {
  late final CustomerGateway gateway =
      widget.gateway ?? CustomerGateway(SessionStore());
  late final bool ownsGateway = widget.gateway == null;
  bool? authenticated;
  bool? onboarded;
  bool splash = true;

  @override
  void initState() {
    super.initState();
    authenticated = widget.initiallyAuthenticated;
    _restore();
  }

  Future<void> _restore() async {
    final tokenFuture = gateway.session.read();
    final onboardingFuture = gateway.session.hasCompletedOnboarding('customer');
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
    title: MayoApp.customerName,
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
        ? const BrandedSplash(subtitle: 'كل مشاويرك في طلب واحد')
        : onboarded == false
        ? OnboardingFlow(
            items: const [
              OnboardingItem(
                icon: Icons.shopping_bag_outlined,
                title: 'مشاويرك وطلباتك في مكان واحد',
                message: 'اطلب شراء أو استلام أو توصيل من نفس التطبيق بسهولة.',
              ),
              OnboardingItem(
                icon: Icons.route_outlined,
                title: 'ضيف لحد 3 محطات',
                message: 'رتب مشاويرك في طلب واحد ووفر الوقت والمجهود.',
              ),
              OnboardingItem(
                icon: Icons.person_pin_circle_outlined,
                title: 'مندوب واحد يخلصهم بالترتيب',
                message:
                    'تابع كل محطة لحد اكتمال الطلب من غير خريطة أو بيانات وهمية.',
              ),
            ],
            onComplete: () async {
              await gateway.session.completeOnboarding('customer');
              if (mounted) setState(() => onboarded = true);
            },
          )
        : authenticated == true
        ? CustomerShell(
            gateway: gateway,
            onLogout: () async {
              await gateway.session.clear();
              if (mounted) setState(() => authenticated = false);
            },
          )
        : CustomerAuthPage(
            developmentEnabled: AppEnvironment.developmentTools,
            onDevelopmentLogin: () async {
              await gateway.developmentLogin();
              if (mounted) setState(() => authenticated = true);
            },
          ),
  );
}
