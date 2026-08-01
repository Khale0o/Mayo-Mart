import 'package:geolocator/geolocator.dart';

enum CustomerLocationPermission {
  granted,
  denied,
  permanentlyDenied,
  servicesDisabled,
}

class LocationSuggestion {
  const LocationSuggestion({
    required this.latitude,
    required this.longitude,
    required this.accuracyMeters,
    required this.capturedAt,
  });
  final double latitude, longitude, accuracyMeters;
  final DateTime capturedAt;
}

abstract interface class LocationPermissionService {
  Future<CustomerLocationPermission> currentPermission();
  Future<CustomerLocationPermission> requestPermission();
  Future<LocationSuggestion> currentSuggestion();
  Future<bool> openSettings();
}

class DeviceLocationPermissionService implements LocationPermissionService {
  const DeviceLocationPermissionService({
    this.timeout = const Duration(seconds: 10),
  });
  final Duration timeout;

  @override
  Future<CustomerLocationPermission> currentPermission() async {
    if (!await Geolocator.isLocationServiceEnabled()) {
      return CustomerLocationPermission.servicesDisabled;
    }
    return _map(await Geolocator.checkPermission());
  }

  @override
  Future<CustomerLocationPermission> requestPermission() async {
    if (!await Geolocator.isLocationServiceEnabled()) {
      return CustomerLocationPermission.servicesDisabled;
    }
    return _map(await Geolocator.requestPermission());
  }

  @override
  Future<LocationSuggestion> currentSuggestion() async {
    final position = await Geolocator.getCurrentPosition(
      locationSettings: const LocationSettings(accuracy: LocationAccuracy.high),
    ).timeout(timeout);
    return LocationSuggestion(
      latitude: position.latitude,
      longitude: position.longitude,
      accuracyMeters: position.accuracy,
      capturedAt: position.timestamp,
    );
  }

  @override
  Future<bool> openSettings() => Geolocator.openAppSettings();

  CustomerLocationPermission _map(LocationPermission permission) =>
      switch (permission) {
        LocationPermission.always ||
        LocationPermission.whileInUse => CustomerLocationPermission.granted,
        LocationPermission.deniedForever =>
          CustomerLocationPermission.permanentlyDenied,
        _ => CustomerLocationPermission.denied,
      };
}
