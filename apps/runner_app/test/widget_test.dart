import 'package:api_client/api_client.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_core/mobile_core.dart';
import 'package:mobile_design_system/mobile_design_system.dart';
import 'package:runner_app/main.dart';

class FakeRunnerGateway extends RunnerGateway {
  FakeRunnerGateway({
    this.status = 'APPROVED',
    this.offerRows = const [],
    this.assignment,
  }) : super(SessionStore());
  final String status;
  final List<Map<String, dynamic>> offerRows;
  final Object? assignment;
  bool onlineState = false;
  int heartbeats = 0;
  @override
  Future<Map<String, dynamic>> application() async => {
    'approvalStatus': status,
    if (status == 'REJECTED') 'reviewReason': 'راجع بيانات المركبة',
  };
  @override
  Future<Map<String, dynamic>> availability() async => {
    'availabilityStatus': onlineState ? 'ONLINE' : 'OFFLINE',
  };
  @override
  Future<Map<String, dynamic>> online() async {
    onlineState = true;
    return {'availabilityStatus': 'ONLINE'};
  }

  @override
  Future<Map<String, dynamic>> offline() async {
    onlineState = false;
    return {'availabilityStatus': 'OFFLINE'};
  }

  @override
  Future<Map<String, dynamic>> heartbeat() async {
    heartbeats++;
    return {'availabilityStatus': 'ONLINE'};
  }

  @override
  Future<List<Map<String, dynamic>>> offers() async => offerRows;
  @override
  Future<Map<String, dynamic>> accept(String id) async =>
      throw const ApiFailure('CONFLICT', 409);
  @override
  Future<Object?> activeOrder() async => assignment;
}

Widget app(Widget child) => MaterialApp(
  theme: cityRunnerTheme(),
  locale: const Locale('ar', 'EG'),
  home: child,
);

void main() {
  testWidgets(
    'development login scrolls without overflow on a short RTL viewport',
    (tester) async {
      tester.view.physicalSize = const Size(386, 500);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      await tester.pumpWidget(
        app(RunnerLogin(enabled: true, onLogin: () async {})),
      );
      await tester.pumpAndSettle();

      expect(find.byType(SafeArea), findsOneWidget);
      expect(find.byType(SingleChildScrollView), findsOneWidget);
      expect(find.text('مشاوير للمندوب'), findsOneWidget);
      expect(tester.takeException(), isNull);

      tester.view.physicalSize = const Size(386, 300);
      await tester.pumpAndSettle();
      await tester.drag(
        find.byType(SingleChildScrollView),
        const Offset(0, -120),
      );
      await tester.pump();
      expect(find.text('الدخول كمندوب'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('pending and rejected runners are gated', (tester) async {
    await tester.pumpWidget(
      app(
        RunnerGate(
          key: const ValueKey('pending'),
          gateway: FakeRunnerGateway(status: 'PENDING'),
          onLogout: () {},
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('طلبك تحت المراجعة'), findsOneWidget);
    await tester.pumpWidget(
      app(
        RunnerGate(
          key: const ValueKey('rejected'),
          gateway: FakeRunnerGateway(status: 'REJECTED'),
          onLogout: () {},
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('طلبك محتاج تعديل'), findsOneWidget);
  });

  testWidgets('approved runner controls online state and heartbeat lifecycle', (
    tester,
  ) async {
    final gateway = FakeRunnerGateway();
    await tester.pumpWidget(app(RunnerHome(gateway: gateway)));
    await tester.pumpAndSettle();
    expect(find.text('ابدأ استقبال طلبات'), findsOneWidget);
    await tester.tap(find.text('ابدأ استقبال طلبات'));
    await tester.pumpAndSettle();
    expect(find.text('انت متاح لاستقبال طلبات'), findsOneWidget);
    await tester.pump(const Duration(seconds: 30));
    expect(gateway.heartbeats, 1);
  });

  testWidgets('offers render safe fields and acceptance conflict is friendly', (
    tester,
  ) async {
    final offer = {
      'id': 'offer',
      'stopCount': 2,
      'distanceEstimateMeters': 900,
      'expiresAt': DateTime.now()
          .add(const Duration(minutes: 1))
          .toIso8601String(),
    };
    await tester.pumpWidget(
      app(OfferDetails(gateway: FakeRunnerGateway(), offer: offer)),
    );
    expect(find.text('2 مشاوير'), findsOneWidget);
    expect(find.textContaining('بيانات الدفع'), findsNothing);
    await tester.tap(find.text('اقبل العرض'));
    await tester.pumpAndSettle();
    expect(
      find.text('العرض مبقاش متاح، غالبا مندوب تاني قبله'),
      findsOneWidget,
    );
  });

  testWidgets(
    'active assignment explains Phase 3C boundary without fake actions',
    (tester) async {
      final gateway = FakeRunnerGateway(
        assignment: {
          'order': {
            'stops': [
              {
                'sequence': 1,
                'title': 'استلام ورق',
                'taskType': 'DOCUMENT',
                'formattedAddress': 'وسط البلد',
              },
            ],
          },
        },
      );
      await tester.pumpWidget(app(ActiveOrderPage(gateway: gateway)));
      await tester.pumpAndSettle();
      expect(find.text('الطلب اتسند ليك'), findsOneWidget);
      expect(find.textContaining('المرحلة الجاية'), findsOneWidget);
      expect(find.textContaining('رقم الموبايل'), findsNothing);
    },
  );
}
