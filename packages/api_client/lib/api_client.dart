/// Identifies the boundary reserved for a future generated API client.
///
/// Phase 0 intentionally includes no HTTP dependency or transport behavior.
abstract final class ApiClientFoundation {
  static const String apiVersion = 'v1';
}
