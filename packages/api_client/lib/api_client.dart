import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;

typedef TokenReader = Future<String?> Function();
typedef TokenRefresher = Future<String?> Function();
typedef SessionExpired = Future<void> Function();

class ApiFailure implements Exception {
  const ApiFailure(this.code, this.status, [this.details]);
  final String code;
  final int status;
  final Object? details;
}

class ApiClient {
  ApiClient({
    required this.baseUrl,
    required this.readToken,
    this.refreshToken,
    this.onSessionExpired,
    http.Client? client,
  }) : _client = client ?? http.Client();

  final String baseUrl;
  final TokenReader readToken;
  final TokenRefresher? refreshToken;
  final SessionExpired? onSessionExpired;
  final http.Client _client;

  Future<Object?> get(String path) => _send('GET', path, null, null);
  Future<Object?> delete(String path) => _send('DELETE', path, null, null);
  Future<Object?> post(
    String path, [
    Object? body,
    Map<String, String>? headers,
  ]) => _send('POST', path, body, headers);
  Future<Object?> put(String path, [Object? body]) =>
      _send('PUT', path, body, null);
  Future<Object?> patch(String path, [Object? body]) =>
      _send('PATCH', path, body, null);

  Future<Object?> _send(
    String method,
    String path,
    Object? body,
    Map<String, String>? extraHeaders, {
    String? tokenOverride,
    bool retriedAfterUnauthorized = false,
  }) async {
    final token = tokenOverride ?? await readToken();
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
    final decoded = response.body.isEmpty ? null : jsonDecode(response.body);
    if (response.statusCode == 401 &&
        !retriedAfterUnauthorized &&
        token != null &&
        refreshToken != null &&
        method == 'GET') {
      final refreshedToken = await refreshToken!();
      if (refreshedToken != null) {
        return _send(
          method,
          path,
          body,
          extraHeaders,
          tokenOverride: refreshedToken,
          retriedAfterUnauthorized: true,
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
