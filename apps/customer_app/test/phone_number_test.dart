import 'package:customer_app/src/auth/phone_number.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('normalizes Egyptian local and international phone forms to E.164', () {
    expect(normalizeEgyptianPhone('0100 123 4567'), '+201001234567');
    expect(normalizeEgyptianPhone('+20 100 123 4567'), '+201001234567');
  });

  test('rejects an invalid Egyptian phone number', () {
    expect(() => normalizeEgyptianPhone('0123'), throwsFormatException);
  });
}
