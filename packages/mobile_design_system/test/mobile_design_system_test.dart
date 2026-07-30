import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_design_system/mobile_design_system.dart';

void main() {
  testWidgets('placeholder renders supplied copy', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: FoundationPlaceholder(title: 'Foundation', message: 'Ready'),
      ),
    );

    expect(find.text('Foundation'), findsOneWidget);
    expect(find.text('Ready'), findsOneWidget);
  });
}
