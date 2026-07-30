import 'package:api_client/api_client.dart';
import 'package:test/test.dart';

void main() {
  test('API version remains explicit', () {
    expect(ApiClientFoundation.apiVersion, 'v1');
  });
}
