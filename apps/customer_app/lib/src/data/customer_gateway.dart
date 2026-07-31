import 'package:api_client/api_client.dart';
import 'package:customer_app/src/domain/customer_models.dart';
import 'package:mobile_core/mobile_core.dart';

class CustomerGateway {
  CustomerGateway(this.session, {ApiClient? client})
    : api =
          client ??
          ApiClient(
            baseUrl: AppEnvironment.apiBaseUrl,
            readToken: session.read,
            onSessionExpired: session.clear,
          );

  final SessionStore session;
  final ApiClient api;

  Future<void> developmentLogin() async {
    final result = _map(
      await api.post('/dev/session', {'persona': 'CUSTOMER'}),
    );
    await session.write(_required(result, 'token'));
  }

  Future<Map<String, dynamic>> me() async => _map(await api.get('/auth/me'));

  Future<Map<String, dynamic>> profile() async {
    final profile = _map(await api.get('/customer/profile'));
    final auth = await me();
    return {...profile, 'phone': auth['phone']};
  }

  Future<void> saveProfile(String name) =>
      api.put('/customer/profile', {'fullName': name.trim()});

  Future<List<CustomerAddress>> addresses() async => _list(
    await api.get('/customer/addresses'),
  ).map(CustomerAddress.fromJson).toList();

  Future<void> saveAddress(Map<String, dynamic> value, [String? id]) =>
      id == null
      ? api.post('/customer/addresses', value)
      : api.patch('/customer/addresses/$id', value);

  Future<void> deleteAddress(String id) =>
      api.delete('/customer/addresses/$id');

  Future<CustomerOrderPage> orderPage({String? status, String? cursor}) async {
    final query = <String, String>{};
    if (status case final String value) {
      query['status'] = value;
    }
    if (cursor case final String value) {
      query['cursor'] = value;
    }
    final suffix = query.isEmpty
        ? ''
        : '?${query.entries.map((entry) => '${Uri.encodeQueryComponent(entry.key)}=${Uri.encodeQueryComponent(entry.value)}').join('&')}';
    final response = await api.get('/customer/orders$suffix');
    final rows = response is List
        ? response
        : response is Map<Object?, Object?> && response['data'] is List
        ? response['data']! as List
        : response is Map<Object?, Object?> && response['items'] is List
        ? response['items']! as List
        : throw const FormatException('Missing order items');
    final orders = rows
        .whereType<Map<Object?, Object?>>()
        .map((row) => CustomerOrder.fromJson(Map<String, dynamic>.from(row)))
        .toList();
    return CustomerOrderPage(
      orders: orders,
      nextCursor: response is Map<Object?, Object?>
          ? response['nextCursor']?.toString()
          : null,
    );
  }

  Future<List<CustomerOrder>> orders([String? status]) async =>
      (await orderPage(status: status)).orders;

  Future<CustomerOrder> order(String id) async =>
      CustomerOrder.fromJson(_map(await api.get('/customer/orders/$id')));

  Future<Map<String, dynamic>> createOrder(Map<String, dynamic> value) async =>
      _map(await api.post('/customer/orders', value));

  Future<QuoteViewData> quote(String id) async => QuoteViewData.fromJson(
    _map(await api.post('/customer/orders/$id/quote', const {})),
  );

  Future<void> confirmQuote(String id) =>
      api.post('/customer/orders/$id/quote/confirm', const {});

  Future<Map<String, dynamic>> createPayment(String id) async => _map(
    await api.post('/customer/orders/$id/payments', const {}, {
      'idempotency-key': 'customer-ui-$id',
    }),
  );

  Future<String> simulate(String id, String scenario) async => _required(
    _map(
      await api.post('/customer/orders/$id/payment/simulate', {
        'scenario': scenario,
      }),
    ),
    'status',
  );

  Future<Map<String, dynamic>> runnerApplication() async =>
      _map(await api.get('/runner/application'));

  Future<void> applyRunner(Map<String, dynamic> value) =>
      api.post('/runner/application', value);

  Future<void> cancelOrder(String id) =>
      api.post('/customer/orders/$id/cancel', {'reason': 'العميل ألغى الطلب'});

  void dispose() => api.close();
}

Map<String, dynamic> _map(Object? value) {
  if (value is Map<String, dynamic>) return value;
  if (value is Map<Object?, Object?>) return Map<String, dynamic>.from(value);
  throw const FormatException('Expected an object response');
}

List<Map<String, dynamic>> _list(Object? value) {
  if (value is! List) throw const FormatException('Expected a list response');
  return value
      .whereType<Map<Object?, Object?>>()
      .map((row) => Map<String, dynamic>.from(row))
      .toList();
}

String _required(Map<String, dynamic> value, String key) {
  final field = value[key];
  if (field == null || field.toString().isEmpty) {
    throw FormatException('Missing $key');
  }
  return field.toString();
}
