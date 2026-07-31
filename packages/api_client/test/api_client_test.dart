import 'package:api_client/api_client.dart';
import 'package:test/test.dart';

void main() {
  test('normalized failure keeps safe code and status', () {
    const failure = ApiFailure('NETWORK', 0);
    expect(failure.code, 'NETWORK');
    expect(failure.status, 0);
  });
}
