import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;

typedef TokenReader = Future<String?> Function();
typedef SessionExpired = Future<void> Function();

class ApiFailure implements Exception {
  const ApiFailure(this.code, this.status, [this.details]);
  final String code;
  final int status;
  final Object? details;

  bool get isNetwork => status == 0;
  bool get isSessionExpired => status == 401;
  bool get isConflict => status == 409;

  @override
  String toString() => 'ApiFailure($status, $code)';
}

class ApiClient {
  ApiClient({
    required this.baseUrl,
    required this.readToken,
    this.onSessionExpired,
    http.Client? client,
  }) : _client = client ?? http.Client();

  final String baseUrl;
  final TokenReader readToken;
  final SessionExpired? onSessionExpired;
  final http.Client _client;

  Future<Object?> get(String path) => _send('GET', path);
  Future<Object?> delete(String path) => _send('DELETE', path);
  Future<Object?> post(
    String path, [
    Object? body,
    Map<String, String>? headers,
  ]) => _send('POST', path, body, headers);
  Future<Object?> put(String path, [Object? body]) => _send('PUT', path, body);
  Future<Object?> patch(String path, [Object? body]) =>
      _send('PATCH', path, body);

  Future<Object?> _send(
    String method,
    String path, [
    Object? body,
    Map<String, String>? extraHeaders,
  ]) async {
    final token = await readToken();
    final request = http.Request(method, Uri.parse('$baseUrl$path'))
      ..headers.addAll({
        'accept': 'application/json',
        'content-type': 'application/json',
        if (token != null) 'authorization': 'Bearer $token',
        ...?extraHeaders,
      });
    if (body != null) request.body = jsonEncode(body);
    late http.StreamedResponse streamed;
    try {
      streamed = await _client
          .send(request)
          .timeout(const Duration(seconds: 15));
    } on TimeoutException {
      throw const ApiFailure('TIMEOUT', 0);
    } on http.ClientException catch (error) {
      throw ApiFailure('NETWORK', 0, error.message);
    }
    final response = await http.Response.fromStream(streamed);
    Object? decoded;
    if (response.body.isNotEmpty) {
      try {
        decoded = jsonDecode(response.body);
      } on FormatException catch (error) {
        throw ApiFailure(
          'INVALID_RESPONSE',
          response.statusCode,
          error.message,
        );
      }
    }
    if (response.statusCode == 401) await onSessionExpired?.call();
    if (response.statusCode < 200 || response.statusCode >= 300) {
      final code = decoded is Map<String, dynamic> && decoded['code'] is String
          ? decoded['code'] as String
          : 'HTTP_${response.statusCode}';
      throw ApiFailure(code, response.statusCode, decoded);
    }
    return decoded;
  }

  void close() => _client.close();
}
