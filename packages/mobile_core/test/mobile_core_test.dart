import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_core/mobile_core.dart';

void main() {
  test('shared application names are stable', () {
    expect(CityRunnerApp.customerName, 'City Runner');
    expect(CityRunnerApp.runnerName, 'City Runner for Runners');
  });
}
