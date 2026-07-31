import 'dart:async';

import 'package:api_client/api_client.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_core/mobile_core.dart';
import 'package:mobile_design_system/mobile_design_system.dart';
import 'package:runner_app/runner_app.dart';
import 'package:runner_app/src/features/home/runner_shell.dart';

class FakeRunnerGateway extends RunnerGateway {
  FakeRunnerGateway({
    this.approval = 'APPROVED',
    this.current,
    this.performFailure,
    this.refreshed,
  }) : super(SessionStore());

  final String approval;
  ActiveAssignment? current;
  final Object? performFailure;
  final ActiveAssignment? refreshed;
  bool onlineState = false;
  int heartbeats = 0;
  int performCalls = 0;
  Completer<RunnerAvailability>? heartbeatCompleter;
  Completer<ActiveAssignment?>? performCompleter;

  @override
  Future<RunnerApplication> application() async => RunnerApplication(
    approvalStatus: approval,
    fullName: 'أحمد محمد',
    reviewReason: approval == 'REJECTED' ? 'راجع بيانات المركبة' : null,
    vehicleType: 'MOTORCYCLE',
    vehicleStatus: 'ACTIVE',
  );

  @override
  Future<RunnerAvailability> availability() async => RunnerAvailability(
    status: onlineState ? 'ONLINE' : 'OFFLINE',
    presenceFresh: onlineState,
  );

  @override
  Future<RunnerAvailability> online() async {
    onlineState = true;
    return const RunnerAvailability(status: 'ONLINE', presenceFresh: true);
  }

  @override
  Future<RunnerAvailability> offline() async {
    onlineState = false;
    return const RunnerAvailability(status: 'OFFLINE', presenceFresh: false);
  }

  @override
  Future<RunnerAvailability> heartbeat() {
    heartbeats++;
    return heartbeatCompleter?.future ??
        Future.value(
          const RunnerAvailability(status: 'ONLINE', presenceFresh: true),
        );
  }

  @override
  Future<List<RunnerOffer>> offers() async => const [];

  @override
  Future<ActiveAssignment?> activeOrder() async => refreshed ?? current;

  @override
  Future<ActiveAssignment?> perform(ActiveAssignment assignment) async {
    performCalls++;
    if (performFailure != null) throw performFailure!;
    if (performCompleter != null) return performCompleter!.future;
    return current;
  }

  @override
  Future<void> accept(String id) async {}
}

ActiveAssignment assignment({
  RunnerNextAction action = RunnerNextAction.startOrder,
  String orderStatus = 'ASSIGNED',
  String stopStatus = 'PENDING',
  String assignmentStatus = 'ACTIVE',
}) => ActiveAssignment(
  id: 'assignment-1',
  assignmentStatus: assignmentStatus,
  assignedAt: DateTime(2026, 7, 31, 10),
  orderId: 'MYO-982',
  orderStatus: orderStatus,
  stops: [
    RunnerStop(
      id: 'stop-1',
      sequence: 1,
      taskType: 'DOCUMENT',
      title: 'استلام مستندات',
      status: stopStatus,
      formattedAddress: 'وسط البلد، القاهرة',
      instructions: 'راجع اسم المستلم',
    ),
  ],
  nextAction: action,
  nextStopId:
      action == RunnerNextAction.arriveStop ||
          action == RunnerNextAction.completeStop
      ? 'stop-1'
      : null,
);

Widget app(Widget child) => MaterialApp(
  locale: const Locale('ar', 'EG'),
  theme: mayoMarketTheme(),
  home: child,
);

void main() {
  testWidgets('pending and rejected runners are gated from operations', (
    tester,
  ) async {
    await tester.pumpWidget(
      app(
        RunnerGate(
          key: const ValueKey('pending'),
          gateway: FakeRunnerGateway(approval: 'PENDING'),
          onLogout: () async {},
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('طلبك تحت المراجعة'), findsOneWidget);
    await tester.pumpWidget(
      app(
        RunnerGate(
          key: const ValueKey('rejected'),
          gateway: FakeRunnerGateway(approval: 'REJECTED'),
          onLogout: () async {},
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('طلبك محتاج تعديل'), findsOneWidget);
    expect(find.textContaining('بيانات المركبة'), findsOneWidget);
  });

  test('online/offline state and heartbeat requests never overlap', () async {
    final gateway = FakeRunnerGateway()
      ..heartbeatCompleter = Completer<RunnerAvailability>();
    final controller = RunnerHomeController(gateway);
    await controller.goOnline();
    final first = controller.heartbeatNow();
    final second = controller.heartbeatNow();
    expect(gateway.heartbeats, 1);
    await second;
    gateway.heartbeatCompleter!.complete(
      const RunnerAvailability(status: 'ONLINE', presenceFresh: true),
    );
    await first;
    expect(controller.online, isTrue);
    await controller.goOffline();
    expect(controller.online, isFalse);
    controller.dispose();
  });

  testWidgets(
    'offer countdown uses server expiry and does not restart on rebuild',
    (tester) async {
      final started = DateTime(2026, 7, 31, 10);
      var now = started;
      final expires = started.add(const Duration(seconds: 30));
      await tester.pumpWidget(
        app(OfferCountdown(expiresAt: expires, now: () => now)),
      );
      expect(find.text('30 ث'), findsOneWidget);
      now = started.add(const Duration(seconds: 5));
      await tester.pumpWidget(
        app(OfferCountdown(expiresAt: expires, now: () => now)),
      );
      await tester.pump();
      expect(find.text('25 ث'), findsOneWidget);
      await tester.pumpWidget(const SizedBox());
    },
  );

  test('every backend nextAction has the approved Arabic action label', () {
    expect(RunnerNextAction.startOrder.label, 'ابدأ المشوار');
    expect(RunnerNextAction.arriveStop.label, 'وصلت للمحطة');
    expect(RunnerNextAction.completeStop.label, 'اكمل المحطة');
    expect(RunnerNextAction.completeOrder.label, 'انهي الطلب');
    expect(RunnerNextAction.none.label, isEmpty);
  });

  test('execution controller prevents double-tap requests', () async {
    final gateway = FakeRunnerGateway(current: assignment())
      ..performCompleter = Completer<ActiveAssignment?>();
    final home = RunnerHomeController(gateway);
    final controller = RunnerExecutionController(gateway, home)
      ..assignment = assignment();
    final first = controller.performNext();
    final second = controller.performNext();
    expect(gateway.performCalls, 1);
    await second;
    gateway.performCompleter!.complete(
      assignment(
        action: RunnerNextAction.arriveStop,
        orderStatus: 'IN_PROGRESS',
      ),
    );
    await first;
    expect(controller.assignment!.nextAction, RunnerNextAction.arriveStop);
    controller.dispose();
    home.dispose();
  });

  test('404 after completion becomes a completed/no-active state', () async {
    final completedAction = assignment(
      action: RunnerNextAction.completeOrder,
      orderStatus: 'IN_PROGRESS',
      stopStatus: 'COMPLETED',
    );
    final gateway = FakeRunnerGateway(
      current: completedAction,
      performFailure: const ApiFailure('HTTP_404', 404),
    );
    final home = RunnerHomeController(gateway);
    final controller = RunnerExecutionController(gateway, home)
      ..assignment = completedAction;
    await controller.performNext();
    expect(controller.completed, isTrue);
    expect(controller.message, contains('تم إنهاء الطلب'));
    controller.dispose();
    home.dispose();
  });

  test(
    '409 refreshes the assignment and presents a clear conflict state',
    () async {
      final old = assignment();
      final updated = assignment(
        action: RunnerNextAction.arriveStop,
        orderStatus: 'IN_PROGRESS',
      );
      final gateway = FakeRunnerGateway(
        current: old,
        refreshed: updated,
        performFailure: const ApiFailure('CONFLICT', 409),
      );
      final home = RunnerHomeController(gateway);
      final controller = RunnerExecutionController(gateway, home)
        ..assignment = old;
      await controller.performNext();
      expect(controller.assignment!.nextAction, RunnerNextAction.arriveStop);
      expect(controller.message, contains('اتغيرت'));
      controller.dispose();
      home.dispose();
    },
  );

  testWidgets(
    '320px active order remains scrollable with an unobscured action',
    (tester) async {
      tester.view.physicalSize = const Size(320, 568);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final gateway = FakeRunnerGateway(current: assignment());
      final home = RunnerHomeController(gateway);
      addTearDown(home.dispose);
      await tester.pumpWidget(
        app(
          ActiveOrderPage(
            gateway: gateway,
            controller: home,
            onReleased: () {},
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(
        find.byKey(const ValueKey('runner-action-START_ORDER')),
        findsOneWidget,
      );
      expect(find.byType(ListView), findsWidgets);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('short Runner auth layout scrolls without overflow', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(320, 420);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(
      app(
        RunnerAuthPage(
          developmentEnabled: true,
          onDevelopmentLogin: () async {},
        ),
      ),
    );
    expect(find.byType(SingleChildScrollView), findsOneWidget);
    expect(find.text('الدخول كمندوب'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('approved shell uses Runner navigation labels only', (
    tester,
  ) async {
    final gateway = FakeRunnerGateway();
    await tester.pumpWidget(
      app(
        RunnerShell(
          gateway: gateway,
          application: const RunnerApplication(approvalStatus: 'APPROVED'),
          onLogout: () async {},
        ),
      ),
    );
    await tester.pump();
    expect(find.text('العروض'), findsWidgets);
    expect(find.text('طلباتي'), findsNothing);
    await tester.pumpWidget(const SizedBox());
  });
}
