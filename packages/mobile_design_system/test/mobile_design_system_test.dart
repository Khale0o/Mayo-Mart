import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_design_system/mobile_design_system.dart';

void main() {
  testWidgets('shared Arabic onboarding advances', (tester) async {
    var complete = false;
    await tester.pumpWidget(
      MaterialApp(
        theme: mayoMarketTheme(),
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

  testWidgets(
    'major motion resolves to zero when reduced motion is requested',
    (tester) async {
      Duration? resolved;
      await tester.pumpWidget(
        MaterialApp(
          home: MediaQuery(
            data: const MediaQueryData(disableAnimations: true),
            child: Builder(
              builder: (context) {
                resolved = AppMotion.duration(context, AppMotion.emphasized);
                return const BrandedSplash(subtitle: 'تطبيق المندوب');
              },
            ),
          ),
        ),
      );
      expect(resolved, Duration.zero);
    },
  );

  testWidgets('technical text is explicitly LTR inside an RTL app', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: Directionality(
          textDirection: TextDirection.rtl,
          child: const TechnicalText('#MYO-982'),
        ),
      ),
    );
    expect(
      Directionality.of(tester.element(find.text('#MYO-982'))),
      TextDirection.ltr,
    );
  });
}
