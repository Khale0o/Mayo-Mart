import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_design_system/mobile_design_system.dart';

void main() {
  testWidgets('shared Arabic onboarding advances', (tester) async {
    var complete = false;
    await tester.pumpWidget(
      MaterialApp(
        theme: cityRunnerTheme(),
        home: OnboardingFlow(
          items: const [
            OnboardingItem(
              icon: Icons.route,
              title: 'أول خطوة',
              message: 'شرح واضح',
            ),
            OnboardingItem(
              icon: Icons.check,
              title: 'جاهز',
              message: 'ابدأ دلوقتي',
            ),
          ],
          onComplete: () async => complete = true,
        ),
      ),
    );
    expect(find.text('أول خطوة'), findsOneWidget);
    await tester.tap(find.text('التالي'));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(FilledButton, 'ابدأ دلوقتي'));
    expect(complete, isTrue);
  });
}
