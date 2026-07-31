import 'package:customer_app/main.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_core/mobile_core.dart';
import 'package:mobile_design_system/mobile_design_system.dart';
import 'package:shared_preferences/shared_preferences.dart';

class FakeCustomerGateway extends CustomerGateway {
  FakeCustomerGateway() : super(SessionStoreForTest());
  @override
  Future<Map<String, dynamic>> orders([String? status]) async => {
    'items': <Object>[],
  };
  @override
  Future<List<Map<String, dynamic>>> addresses() async => [
    {
      'id': 'a',
      'label': 'البيت',
      'formattedAddress': 'ميدان التحرير',
      'latitude': 30.04,
      'longitude': 31.23,
    },
  ];
  @override
  Future<void> developmentLogin() async {}
}

class SessionStoreForTest extends SessionStore {}

void main() {
  setUp(
    () => SharedPreferences.setMockInitialValues({'onboarding_customer': true}),
  );

  testWidgets('Arabic RTL splash reaches authenticated shell and home', (
    tester,
  ) async {
    await tester.pumpWidget(
      CustomerApp(gateway: FakeCustomerGateway(), initiallyAuthenticated: true),
    );
    expect(find.text('مشاوير'), findsOneWidget);
    await tester.pump(const Duration(milliseconds: 500));
    await tester.pump();
    expect(
      Directionality.of(tester.element(find.text('الرئيسية'))),
      TextDirection.rtl,
    );
    expect(find.text('خلص مشاويرك في طلب واحد'), findsOneWidget);
    expect(find.text('اعمل طلب جديد'), findsOneWidget);
  });

  testWidgets('development login has one fixed customer action', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: cityRunnerTheme(),
        home: DevLogin(enabled: true, onLogin: () async {}),
      ),
    );
    expect(find.text('الدخول كعميل'), findsOneWidget);
    expect(find.textContaining('مسؤول'), findsNothing);
  });

  testWidgets(
    'order builder enforces three stops and supports remove/reorder',
    (tester) async {
      tester.view.physicalSize = const Size(800, 1400);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      await tester.pumpWidget(
        MaterialApp(
          theme: cityRunnerTheme(),
          home: OrderBuilder(gateway: FakeCustomerGateway()),
        ),
      );
      final addStop = find.widgetWithText(OutlinedButton, 'ضيف محطة كمان');
      await tester.tap(addStop);
      await tester.pumpAndSettle();
      await tester.tap(addStop);
      await tester.pumpAndSettle();
      expect(find.text('ضيف محطة كمان'), findsNothing);
      expect(find.byTooltip('احذف المشوار'), findsNWidgets(3));
      expect(find.byTooltip('حرك لفوق'), findsNWidgets(2));
      await tester.tap(find.byTooltip('احذف المشوار').first);
      await tester.pumpAndSettle();
      expect(find.text('ضيف محطة كمان'), findsOneWidget);
    },
  );

  testWidgets(
    'expired quote is Arabic and fake payment is hidden outside development',
    (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: cityRunnerTheme(),
          home: QuotePage(
            gateway: FakeCustomerGateway(),
            order: const {'id': 'order'},
            quote: {
              'serviceSubtotal': '25.00',
              'estimatedPurchaseReserve': '50.00',
              'amountDue': '75.00',
              'distanceMeters': 1200,
              'expiresAt': DateTime(2020).toIso8601String(),
            },
          ),
        ),
      );
      expect(find.text('العرض انتهى'), findsOneWidget);
      expect(find.textContaining('ج.م'), findsWidgets);
      expect(find.text('محاكاة الدفع للتطوير فقط'), findsNothing);
    },
  );
}
