import 'package:api_client/api_client.dart';
import 'package:mobile_core/mobile_core.dart';
import 'package:runner_app/src/domain/runner_models.dart';

typedef RunnerLocationProvider = Future<Map<String, dynamic>> Function();

class RunnerGateway {
  RunnerGateway(
    this.session, {
    ApiClient? client,
    RunnerLocationProvider? locationProvider,
  }) : api =
           client ??
           ApiClient(
             baseUrl: AppEnvironment.apiBaseUrl,
             readToken: session.read,
             onSessionExpired: session.clear,
           ),
       _locationProvider = locationProvider ?? _developmentLocation;

  final SessionStore session;
  final ApiClient api;
  final RunnerLocationProvider _locationProvider;

  Future<void> developmentLogin() async {
    final value = _map(await api.post('/dev/session', {'persona': 'RUNNER'}));
    await session.write(_required(value, 'token'));
  }

  Future<RunnerApplication> application() async =>
      RunnerApplication.fromJson(_map(await api.get('/runner/application')));

  Future<RunnerAvailability> availability() async =>
      RunnerAvailability.fromJson(_map(await api.get('/runner/availability')));

  Future<RunnerAvailability> online() async => RunnerAvailability.fromJson(
    _map(
      await api.post('/runner/availability/online', await _locationProvider()),
    ),
  );

  Future<RunnerAvailability> heartbeat() async => RunnerAvailability.fromJson(
    _map(
      await api.post(
        '/runner/availability/heartbeat',
        await _locationProvider(),
      ),
    ),
  );

  Future<RunnerAvailability> offline() async => RunnerAvailability.fromJson(
    _map(await api.post('/runner/availability/offline', const {})),
  );

  Future<List<RunnerOffer>> offers() async =>
      _list(await api.get('/runner/offers')).map(RunnerOffer.fromJson).toList();

  Future<RunnerOffer> offer(String id) async =>
      RunnerOffer.fromJson(_map(await api.get('/runner/offers/$id')));

  Future<void> accept(String id) async {
    await api.post('/runner/offers/$id/accept', const {});
  }

  Future<void> reject(String id, String reason) =>
      api.post('/runner/offers/$id/reject', {'reasonCode': reason});

  Future<ActiveAssignment?> activeOrder() async {
    try {
      return ActiveAssignment.fromJson(
        _map(await api.get('/runner/active-order')),
      );
    } on ApiFailure catch (error) {
      if (error.status == 404) return null;
      rethrow;
    }
  }

  Future<ActiveAssignment?> perform(ActiveAssignment assignment) async {
    final action = assignment.nextAction;
    final path = switch (action) {
      RunnerNextAction.startOrder => '/runner/active-order/start',
      RunnerNextAction.arriveStop =>
        '/runner/active-order/stops/${_requiredStop(assignment)}/arrive',
      RunnerNextAction.completeStop =>
        '/runner/active-order/stops/${_requiredStop(assignment)}/complete',
      RunnerNextAction.completeOrder => '/runner/active-order/complete',
      RunnerNextAction.none => throw const ApiFailure('NO_ACTION', 409),
    };
    final response = await api.post(path, const {});
    if (response == null) return null;
    return ActiveAssignment.fromJson(_map(response));
  }

  void dispose() => api.close();

  static Future<Map<String, dynamic>> _developmentLocation() async {
    if (!AppEnvironment.developmentTools) {
      throw const ApiFailure('LOCATION_CONFIGURATION_REQUIRED', 400);
    }
    return {
      'latitude': 30.0444,
      'longitude': 31.2357,
      'accuracy': 15,
      'locationTimestamp': DateTime.now().toUtc().toIso8601String(),
    };
  }
}

String _requiredStop(ActiveAssignment assignment) =>
    assignment.nextStopId ?? (throw const ApiFailure('MISSING_NEXT_STOP', 409));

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
