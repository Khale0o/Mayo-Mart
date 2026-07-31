import 'package:flutter/material.dart';
import 'package:mobile_design_system/mobile_design_system.dart';
import 'package:runner_app/src/data/runner_gateway.dart';
import 'package:runner_app/src/domain/runner_models.dart';
import 'package:runner_app/src/features/execution/active_order_page.dart';
import 'package:runner_app/src/features/home/runner_home_controller.dart';
import 'package:runner_app/src/features/home/runner_home_page.dart';
import 'package:runner_app/src/features/offers/offers_page.dart';
import 'package:runner_app/src/features/profile/runner_profile_page.dart';

class RunnerShell extends StatefulWidget {
  const RunnerShell({
    required this.gateway,
    required this.application,
    required this.onLogout,
    super.key,
  });
  final RunnerGateway gateway;
  final RunnerApplication application;
  final Future<void> Function() onLogout;

  @override
  State<RunnerShell> createState() => _RunnerShellState();
}

class _RunnerShellState extends State<RunnerShell> {
  int index = 0;
  late final controller = RunnerHomeController(widget.gateway)..initialize();

  void selectTab(int value) {
    controller.setOffersVisible(value == 0 || value == 1);
    setState(() => index = value);
    if (value == 2) {
      controller.refreshActiveOrder();
    }
  }

  @override
  void dispose() {
    controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: IndexedStack(
      index: index,
      children: [
        RunnerHomePage(
          controller: controller,
          onOpenOffers: () => selectTab(1),
          onOpenActive: () => selectTab(2),
        ),
        AppPage(
          title: 'العروض',
          child: OffersPage(
            gateway: widget.gateway,
            controller: controller,
            onAccepted: () {
              controller.refreshActiveOrder();
              selectTab(2);
            },
          ),
        ),
        ActiveOrderPage(
          gateway: widget.gateway,
          controller: controller,
          onReleased: () {
            controller.initialize();
            selectTab(0);
          },
        ),
        RunnerProfilePage(
          application: widget.application,
          controller: controller,
          onLogout: widget.onLogout,
        ),
      ],
    ),
    bottomNavigationBar: MayoBottomNavigation(
      index: index,
      onChanged: selectTab,
      destinations: const [
        NavigationDestination(
          icon: Icon(Icons.home_outlined),
          selectedIcon: Icon(Icons.home),
          label: 'الرئيسية',
        ),
        NavigationDestination(
          icon: Icon(Icons.local_offer_outlined),
          selectedIcon: Icon(Icons.local_offer),
          label: 'العروض',
        ),
        NavigationDestination(
          icon: Icon(Icons.assignment_outlined),
          selectedIcon: Icon(Icons.assignment),
          label: 'الطلب الحالي',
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
