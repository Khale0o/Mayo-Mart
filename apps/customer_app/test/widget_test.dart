import 'package:customer_app/main.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('customer app bootstraps its neutral placeholder', (
    tester,
  ) async {
    await tester.pumpWidget(const CustomerApp());

    expect(find.text('City Runner'), findsOneWidget);
    expect(
      find.text('Customer application foundation is ready.'),
      findsOneWidget,
    );
  });
}
