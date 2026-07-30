import 'package:flutter_test/flutter_test.dart';
import 'package:runner_app/main.dart';

void main() {
  testWidgets('runner app bootstraps its neutral placeholder', (tester) async {
    await tester.pumpWidget(const RunnerApp());

    expect(find.text('City Runner for Runners'), findsOneWidget);
    expect(
      find.text('Runner application foundation is ready.'),
      findsOneWidget,
    );
  });
}
