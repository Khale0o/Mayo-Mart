import 'package:api_client/api_client.dart';

import 'address_models.dart';

abstract interface class AddressRepository {
  Future<List<CustomerAddress>> list();
  Future<CustomerAddress> get(String id);
  Future<List<Locality>> phases();
  Future<List<Locality>> neighborhoods(String phaseCode);
  Future<CoverageResult> checkCoverage(Map<String, dynamic> draft);
  Future<CustomerAddress> create(Map<String, dynamic> draft);
  Future<CustomerAddress> update(String id, Map<String, dynamic> draft);
  Future<CustomerAddress> setDefault(String id);
  Future<void> delete(String id);
}

class ApiAddressRepository implements AddressRepository {
  ApiAddressRepository(this.api, {String Function()? idempotencyKey})
    : _idempotencyKey = idempotencyKey ?? _nextKey;
  final ApiClient api;
  final String Function() _idempotencyKey;
  static int _sequence = 0;
  static String _nextKey() =>
      'customer-address-${DateTime.now().microsecondsSinceEpoch}-${_sequence++}';

  @override
  Future<List<CustomerAddress>> list() async =>
      (await api.get('/customer/addresses') as List)
          .cast<Map<String, dynamic>>()
          .map(CustomerAddress.fromJson)
          .toList(growable: false);

  @override
  Future<CustomerAddress> get(String id) async => CustomerAddress.fromJson(
    await api.get('/customer/addresses/$id') as Map<String, dynamic>,
  );

  @override
  Future<List<Locality>> phases() async =>
      (await api.get('/locations/phases') as List)
          .cast<Map<String, dynamic>>()
          .map(Locality.fromJson)
          .toList(growable: false);

  @override
  Future<List<Locality>> neighborhoods(String phaseCode) async =>
      (await api.get('/locations/phases/$phaseCode/neighborhoods') as List)
          .cast<Map<String, dynamic>>()
          .map(Locality.fromJson)
          .toList(growable: false);

  @override
  Future<CoverageResult> checkCoverage(Map<String, dynamic> draft) async =>
      CoverageResult.fromJson(
        await api.post(
              '/customer/addresses/coverage-check',
              _coveragePayload(draft),
            )
            as Map<String, dynamic>,
      );

  @override
  Future<CustomerAddress> create(Map<String, dynamic> draft) async =>
      CustomerAddress.fromJson(
        await api.post('/customer/addresses', draft, {
              'idempotency-key': _idempotencyKey(),
            })
            as Map<String, dynamic>,
      );

  @override
  Future<CustomerAddress> update(String id, Map<String, dynamic> draft) async =>
      CustomerAddress.fromJson(
        await api.patch('/customer/addresses/$id', draft)
            as Map<String, dynamic>,
      );

  @override
  Future<CustomerAddress> setDefault(String id) async =>
      CustomerAddress.fromJson(
        await api.post('/customer/addresses/$id/default', {})
            as Map<String, dynamic>,
      );

  @override
  Future<void> delete(String id) => api.delete('/customer/addresses/$id');

  Map<String, dynamic> _coveragePayload(Map<String, dynamic> draft) => {
    for (final key in const [
      'cityCode',
      'phaseCode',
      'neighborhoodCode',
      'latitude',
      'longitude',
    ])
      key: draft[key],
  };
}
