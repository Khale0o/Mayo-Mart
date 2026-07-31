import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_core/mobile_core.dart';

void main() {
  test('Arabic product labels and formatting hide internal enums', () {
    expect(CityRunnerApp.customerName, 'مشاوير');
    expect(ArabicLabels.status('SEARCHING_FOR_RUNNER'), 'بندور على مندوب');
    expect(ArabicLabels.task('PURCHASE'), 'شراء احتياجات');
    expect(ArabicFormat.money(42.5), contains('ج.م'));
  });

  test('network and session failures have Arabic user copy', () {
    expect(arabicError(Exception('NETWORK')), contains('نوصل'));
    expect(arabicError(Exception('401')), contains('الجلسة'));
  });
}
