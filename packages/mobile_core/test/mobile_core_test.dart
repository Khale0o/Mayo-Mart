import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_core/mobile_core.dart';

void main() {
  test('Arabic Mayo Market labels hide internal enums', () {
    expect(MayoApp.customerName, 'مايو ماركت');
    expect(
      ArabicLabels.progressLabel('SEARCHING_FOR_RUNNER'),
      'بندور على مندوب',
    );
    expect(ArabicLabels.task('PURCHASE'), 'شراء من مكان');
    expect(ArabicFormat.money('42.50'), contains('ج.م'));
  });

  test('network, ownership, and session failures have Arabic copy', () {
    expect(apiErrorMessage(Exception('NETWORK')), contains('الاتصال'));
    expect(apiErrorMessage(Exception('401')), contains('الجلسة'));
    expect(apiErrorMessage(Exception('404')), contains('مش موجودة'));
  });

  test('LTR isolation wraps technical values without changing them', () {
    expect(ltrIsolate('#MYO-982'), '\u2066#MYO-982\u2069');
    expect(ltrIsolate('+201234567890'), '\u2066+201234567890\u2069');
  });
}
