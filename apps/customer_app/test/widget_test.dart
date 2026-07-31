import 'package:api_client/api_client.dart';
import 'package:customer_app/customer_app.dart';
import 'package:customer_app/src/features/home/customer_shell.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_core/mobile_core.dart';
import 'package:mobile_design_system/mobile_design_system.dart';
import 'package:shared_preferences/shared_preferences.dart';

class FakeCustomerGateway extends CustomerGateway {
  FakeCustomerGateway({this.orderError}) : super(SessionStore());
  final Object? orderError;

  @override
  Future<void> developmentLogin() async {}

  @override
  Future<Map<String, dynamic>> profile() async => {
    'fullName': 'خالد أحمد',
    'phone': '+201234567890',
  };

  @override
  Future<List<CustomerAddress>> addresses() async => const [
    CustomerAddress(
      id: 'address-1',
      label: 'البيت',
      formattedAddress: 'ميدان التحرير، القاهرة',
      latitude: 30.0444,
      longitude: 31.2357,
    ),
  ];

  @override
  Future<List<CustomerOrder>> orders([String? status]) async => const [];

  @override
  Future<CustomerOrderPage> orderPage({String? status, String? cursor}) async =>
      const CustomerOrderPage(orders: []);

  @override
  Future<CustomerOrder> order(String id) async {
    if (orderError != null) throw orderError!;
    return sampleOrder;
  }
}

const sampleOrder = CustomerOrder(
  id: 'order-123',
  status: 'IN_PROGRESS',
  progress: 'IN_PROGRESS',
  nextDisplayState: 'IN_PROGRESS',
  stops: [
    CustomerStop(
      id: 'stop-1',
      sequence: 1,
      taskType: 'DOCUMENT',
      title: 'استلام ورق',
      formattedAddress: 'وسط البلد',
      status: 'ARRIVED',
    ),
  ],
);

Widget app(Widget child) => MaterialApp(
  locale: const Locale('ar', 'EG'),
  theme: mayoMarketTheme(),
  home: child,
);

void main() {
  setUp(
    () => SharedPreferences.setMockInitialValues({'onboarding_customer': true}),
  );

  test('order draft enforces a maximum of three ordered stops', () {
    final draft = OrderDraftController();
    expect(draft.addStop(), isTrue);
    expect(draft.addStop(), isTrue);
    expect(draft.addStop(), isFalse);
    expect(draft.stops.map((stop) => stop.sequence), [1, 2, 3]);
    draft.removeAt(1);
    expect(draft.stops.map((stop) => stop.sequence), [1, 2]);
  });

  test('quote and progress DTO mapping retain decimal strings and states', () {
    final quote = QuoteViewData.fromJson({
      'serviceSubtotal': '25.00',
      'estimatedPurchaseReserve': '50.00',
      'amountDue': '75.00',
      'distanceMeters': 1200,
      'expiresAt': DateTime.now()
          .add(const Duration(minutes: 5))
          .toIso8601String(),
    });
    final order = CustomerOrder.fromJson({
      'id': 'id',
      'status': 'ASSIGNED',
      'progress': 'RUNNER_ASSIGNED',
      'nextDisplayState': 'RUNNER_ASSIGNED',
      'stops': <Object>[],
    });
    expect(quote.amountDue, '75.00');
    expect(ArabicFormat.money(quote.amountDue), contains('ج.م'));
    expect(order.progress, 'RUNNER_ASSIGNED');
  });

  test('serial polling stops on terminal data and after dispose', () async {
    var calls = 0;
    final poller = SerialPoller<int>(
      request: () async => ++calls,
      onData: (_) {},
      isTerminal: (value) => value == 1,
      interval: const Duration(milliseconds: 5),
    )..start();
    await Future<void>.delayed(const Duration(milliseconds: 30));
    expect(calls, 1);
    poller.dispose();
    await Future<void>.delayed(const Duration(milliseconds: 15));
    expect(calls, 1);
  });

  testWidgets('development payment control is strictly gated', (tester) async {
    final quote = QuoteViewData(
      serviceSubtotal: '25.00',
      estimatedPurchaseReserve: '0.00',
      amountDue: '25.00',
      distanceMeters: 900,
      expiresAt: DateTime.now().add(const Duration(minutes: 5)),
    );
    await tester.pumpWidget(
      app(
        QuotePage(
          gateway: FakeCustomerGateway(),
          orderId: 'order',
          quote: quote,
        ),
      ),
    );
    expect(find.text('محاكاة الدفع للتطوير فقط'), findsNothing);
    expect(find.textContaining('ج.م'), findsWidgets);
    await tester.pumpWidget(
      app(
        QuotePage(
          gateway: FakeCustomerGateway(),
          orderId: 'order',
          quote: quote,
          developmentEnabled: true,
        ),
      ),
    );
    expect(find.text('محاكاة الدفع للتطوير فقط'), findsOneWidget);
  });

  testWidgets('owned-resource 404 renders a clear Arabic state', (
    tester,
  ) async {
    await tester.pumpWidget(
      app(
        OrderDetailPage(
          gateway: FakeCustomerGateway(
            orderError: const ApiFailure('HTTP_404', 404),
          ),
          orderId: 'missing',
        ),
      ),
    );
    await tester.pump();
    await tester.pump();
    expect(find.textContaining('مش موجودة'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
  });

  testWidgets('320px order builder scrolls and keeps its CTA visible', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(320, 568);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(
      app(OrderBuilderPage(gateway: FakeCustomerGateway())),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('المحطة 1'));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('order-builder-cta')), findsOneWidget);
    expect(find.byType(ListView), findsWidgets);
    expect(tester.takeException(), isNull);
  });

  testWidgets('bottom navigation does not obscure the home CTA at 320px', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(320, 640);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(
      app(CustomerShell(gateway: FakeCustomerGateway(), onLogout: () async {})),
    );
    await tester.pumpAndSettle();
    expect(find.byType(MayoBottomNavigation), findsOneWidget);
    expect(find.text('اطلب مندوب'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('bidi helper renders technical identifiers LTR', (tester) async {
    await tester.pumpWidget(app(const TechnicalText('#MYO-982')));
    expect(
      Directionality.of(tester.element(find.text('#MYO-982'))),
      TextDirection.ltr,
    );
  });
}
