import 'package:api_client/api_client.dart';
import 'package:flutter/foundation.dart';

import 'address_map.dart';
import 'address_models.dart';
import 'address_repository.dart';
import 'location_service.dart';

enum LoadStatus { idle, loading, ready, error }

class AddressListController extends ChangeNotifier {
  AddressListController(this.repository);
  final AddressRepository repository;
  LoadStatus status = LoadStatus.idle;
  List<CustomerAddress> addresses = const [];
  String? error;
  final Set<String> _mutating = {};
  int _generation = 0;
  bool busy(String id) => _mutating.contains(id);

  Future<void> load() async {
    final generation = ++_generation;
    status = LoadStatus.loading;
    error = null;
    notifyListeners();
    try {
      final result = await repository.list();
      if (generation != _generation) return;
      addresses = result;
      status = LoadStatus.ready;
    } catch (failure) {
      if (generation != _generation) return;
      error = safeAddressError(failure);
      status = LoadStatus.error;
    }
    notifyListeners();
  }

  Future<void> setDefault(String id) =>
      _mutation(id, () => repository.setDefault(id));
  Future<void> delete(String id) => _mutation(id, () => repository.delete(id));

  Future<void> _mutation(String id, Future<Object?> Function() action) async {
    if (!_mutating.add(id)) return;
    notifyListeners();
    try {
      await action();
      await load();
    } catch (failure) {
      error = safeAddressError(failure);
      status = LoadStatus.error;
      notifyListeners();
    } finally {
      _mutating.remove(id);
      notifyListeners();
    }
  }

  @override
  void dispose() {
    _generation++;
    super.dispose();
  }
}

class AddressDraftController extends ChangeNotifier {
  AddressDraftController(
    this.repository,
    this.location, {
    this.existing,
    AddressMapController? map,
  }) : map =
           map ??
           AddressMapController(
             initial: existing == null
                 ? null
                 : AddressPin(
                     existing.latitude,
                     existing.longitude,
                     accuracyMeters: existing.pinAccuracyMeters,
                   ),
           ) {
    final current = existing;
    if (current != null) {
      label = current.label;
      customLabel = current.customLabel ?? '';
      phaseCode = current.phaseCode;
      neighborhoodCode = current.neighborhoodCode;
      streetOrMarket = current.streetOrMarket ?? '';
      building = current.building ?? '';
      plot = current.plot ?? '';
      floor = current.floor ?? '';
      apartment = current.apartment ?? '';
      landmark = current.landmark ?? '';
      deliveryInstructions = current.deliveryInstructions ?? '';
      setAsDefault = current.isDefault;
      coverage = current.coverage;
    }
    this.map.addListener(_pinChanged);
  }

  final AddressRepository repository;
  final LocationPermissionService location;
  final CustomerAddress? existing;
  final AddressMapController map;
  List<Locality> phases = const [], neighborhoods = const [];
  LoadStatus localitiesStatus = LoadStatus.idle;
  LoadStatus coverageStatus = LoadStatus.idle;
  LoadStatus mutationStatus = LoadStatus.idle;
  AddressLabel label = AddressLabel.home;
  String customLabel = '', streetOrMarket = '', building = '', plot = '';
  String floor = '', apartment = '', landmark = '', deliveryInstructions = '';
  String? phaseCode, neighborhoodCode;
  bool setAsDefault = false;
  CoverageResult? coverage;
  String? error, locationMessage;
  int _generation = 0;
  bool _pinChangedSinceCoverage = false;

  Future<void> loadPhases() async {
    final generation = ++_generation;
    localitiesStatus = LoadStatus.loading;
    notifyListeners();
    try {
      phases = await repository.phases();
      if (generation != _generation) return;
      if (phaseCode != null) {
        neighborhoods = await repository.neighborhoods(phaseCode!);
      }
      localitiesStatus = LoadStatus.ready;
    } catch (failure) {
      if (generation != _generation) return;
      error = safeAddressError(failure);
      localitiesStatus = LoadStatus.error;
    }
    notifyListeners();
  }

  Future<void> selectPhase(String? value) async {
    if (value == phaseCode) return;
    phaseCode = value;
    neighborhoodCode = null;
    neighborhoods = const [];
    coverage = null;
    notifyListeners();
    if (value == null) return;
    try {
      neighborhoods = await repository.neighborhoods(value);
    } catch (failure) {
      error = safeAddressError(failure);
    }
    notifyListeners();
  }

  void selectNeighborhood(String? value) {
    neighborhoodCode = value;
    coverage = null;
    notifyListeners();
  }

  Future<void> useCurrentLocation() async {
    locationMessage = null;
    notifyListeners();
    try {
      var permission = await location.currentPermission();
      if (permission == CustomerLocationPermission.denied) {
        permission = await location.requestPermission();
      }
      if (permission == CustomerLocationPermission.permanentlyDenied) {
        locationMessage =
            'إذن الموقع مقفول. افتح الإعدادات أو حدد المكان يدويًا.';
      } else if (permission == CustomerLocationPermission.servicesDisabled) {
        locationMessage =
            'خدمة الموقع مقفولة على الجهاز. شغّلها أو حدد المكان يدويًا.';
      } else if (permission == CustomerLocationPermission.denied) {
        locationMessage = 'ممكن تكمل وتحدد المكان يدويًا من غير إذن الموقع.';
      } else {
        final suggestion = await location.currentSuggestion();
        map.move(
          AddressPin(
            suggestion.latitude,
            suggestion.longitude,
            accuracyMeters: suggestion.accuracyMeters,
          ),
        );
        locationMessage = 'حرّك الدبوس لمدخل المكان وبعدها ثبّت الموقع.';
      }
    } catch (_) {
      locationMessage = 'تعذر تحديد موقعك دلوقتي. حدد المكان يدويًا وجرب تاني.';
    }
    notifyListeners();
  }

  Future<void> openSettings() => location.openSettings();

  String? validate() {
    if (map.pin == null || !map.confirmed) {
      return 'ثبّت الموقع على الخريطة الأول';
    }
    if (phaseCode == null) return 'اختار المرحلة';
    if (neighborhoodCode == null) return 'اختار المجاورة';
    if (streetOrMarket.trim().length < 2) {
      return 'اكتب اسم الشارع أو السوق التجاري';
    }
    if (building.trim().isEmpty && plot.trim().isEmpty) {
      return 'اكتب رقم العمارة أو القطعة';
    }
    if (label == AddressLabel.other && customLabel.trim().isEmpty) {
      return 'اكتب اسم للعنوان';
    }
    return null;
  }

  Future<bool> checkCoverage() async {
    error = validate();
    if (error != null) {
      notifyListeners();
      return false;
    }
    coverageStatus = LoadStatus.loading;
    notifyListeners();
    try {
      coverage = await repository.checkCoverage(payload());
      _pinChangedSinceCoverage = false;
      coverageStatus = LoadStatus.ready;
      error = null;
      notifyListeners();
      return true;
    } catch (failure) {
      coverageStatus = LoadStatus.error;
      error = safeAddressError(failure);
      notifyListeners();
      return false;
    }
  }

  Future<CustomerAddress?> save() async {
    if (mutationStatus == LoadStatus.loading) return null;
    error = validate();
    if (error == null && (coverage == null || _pinChangedSinceCoverage)) {
      error = 'اتحقق من نطاق التوصيل بعد آخر تعديل للموقع';
    }
    if (error != null) {
      notifyListeners();
      return null;
    }
    mutationStatus = LoadStatus.loading;
    notifyListeners();
    try {
      var saved = existing == null
          ? await repository.create(payload())
          : await repository.update(existing!.id, payload());
      if (setAsDefault && !saved.isDefault) {
        saved = await repository.setDefault(saved.id);
      }
      mutationStatus = LoadStatus.ready;
      notifyListeners();
      return saved;
    } catch (failure) {
      mutationStatus = LoadStatus.error;
      error = safeAddressError(failure);
      notifyListeners();
      return null;
    }
  }

  Map<String, dynamic> payload() {
    final pin = map.pin!;
    String? optional(String value) =>
        value.trim().isEmpty ? null : value.trim();
    return <String, dynamic>{
      'label': label.name.toUpperCase(),
      if (label == AddressLabel.other) 'customLabel': customLabel.trim(),
      'cityCode': 'MAYO_15',
      'phaseCode': phaseCode,
      'neighborhoodCode': neighborhoodCode,
      'streetOrMarket': streetOrMarket.trim(),
      'building': ?optional(building),
      'plot': ?optional(plot),
      'floor': ?optional(floor),
      'apartment': ?optional(apartment),
      'landmark': ?optional(landmark),
      'deliveryInstructions': ?optional(deliveryInstructions),
      'latitude': double.parse(pin.latitude.toStringAsFixed(6)),
      'longitude': double.parse(pin.longitude.toStringAsFixed(6)),
      if (pin.accuracyMeters case final value?)
        'pinAccuracyMeters': double.parse(value.toStringAsFixed(2)),
    };
  }

  void _pinChanged() {
    _pinChangedSinceCoverage = true;
    coverage = null;
    notifyListeners();
  }

  @override
  void dispose() {
    _generation++;
    map.removeListener(_pinChanged);
    map.dispose();
    super.dispose();
  }
}

String safeAddressError(Object failure) {
  if (failure is ApiFailure) {
    if (failure.status == 0) return 'مفيش اتصال بالإنترنت';
    if (failure.status == 401) return 'جلستك انتهت. سجل الدخول تاني';
    if (failure.status == 404) return 'العنوان مش موجود أو اتمسح';
    if (failure.status == 409) return 'البيانات اتغيرت. حدّث الصفحة وجرب تاني';
    if (failure.code == 'ADDRESS_LOCALITY_INVALID') {
      return 'المرحلة أو المجاورة مش متاحة دلوقتي';
    }
  }
  return 'حصلت مشكلة، جرب تاني';
}
