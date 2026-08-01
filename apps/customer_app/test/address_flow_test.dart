import 'dart:async';

import 'package:api_client/api_client.dart';
import 'package:customer_app/src/addresses/address_controllers.dart';
import 'package:customer_app/src/addresses/address_map.dart';
import 'package:customer_app/src/addresses/address_models.dart';
import 'package:customer_app/src/addresses/address_repository.dart';
import 'package:customer_app/src/addresses/addresses_page.dart';
import 'package:customer_app/src/addresses/location_service.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

const phase = Locality(
  code: 'PHASE_1',
  nameAr: 'المرحلة الأولى',
  classification: 'PHASE',
);
const neighborhoodA = Locality(
  code: 'N_1',
  nameAr: 'المجاورة الأولى',
  classification: 'NEIGHBORHOOD',
);
const neighborhoodB = Locality(
  code: 'N_2',
  nameAr: 'المجاورة الثانية',
  classification: 'NEIGHBORHOOD',
);

CustomerAddress address({
  String id = 'address-1',
  bool isDefault = false,
  CoverageState coverage = CoverageState.available,
}) => CustomerAddress(
  id: id,
  label: AddressLabel.home,
  formattedAddress: 'المرحلة الأولى، المجاورة الأولى، شارع السوق، عمارة ١٢',
  latitude: 29.85,
  longitude: 31.35,
  isDefault: isDefault,
  phaseCode: phase.code,
  phaseNameAr: phase.nameAr,
  neighborhoodCode: neighborhoodA.code,
  neighborhoodNameAr: neighborhoodA.nameAr,
  streetOrMarket: 'شارع السوق',
  building: '١٢',
  coverage: CoverageResult(state: coverage),
);

class FakeRepository implements AddressRepository {
  List<CustomerAddress> values = [];
  List<Locality> phaseValues = const [phase];
  Map<String, List<Locality>> neighborhoodValues = {
    phase.code: const [neighborhoodA, neighborhoodB],
    'PHASE_2': const [
      Locality(
        code: 'N_3',
        nameAr: 'المجاورة الثالثة',
        classification: 'NEIGHBORHOOD',
      ),
    ],
  };
  CoverageResult coverage = const CoverageResult(
    state: CoverageState.available,
  );
  Object? failure;
  int listCalls = 0,
      defaultCalls = 0,
      deleteCalls = 0,
      createCalls = 0,
      updateCalls = 0,
      coverageCalls = 0;
  Completer<List<CustomerAddress>>? pendingList;
  Completer<CustomerAddress>? pendingCreate;
  Map<String, dynamic>? lastPayload;

  void _fail() {
    if (failure != null) throw failure!;
  }

  @override
  Future<List<CustomerAddress>> list() async {
    listCalls++;
    _fail();
    return pendingList?.future ?? values;
  }

  @override
  Future<CustomerAddress> get(String id) async {
    _fail();
    return values.firstWhere((item) => item.id == id);
  }

  @override
  Future<List<Locality>> phases() async {
    _fail();
    return phaseValues;
  }

  @override
  Future<List<Locality>> neighborhoods(String phaseCode) async {
    _fail();
    return neighborhoodValues[phaseCode] ?? const [];
  }

  @override
  Future<CoverageResult> checkCoverage(Map<String, dynamic> draft) async {
    coverageCalls++;
    lastPayload = draft;
    _fail();
    return coverage;
  }

  @override
  Future<CustomerAddress> create(Map<String, dynamic> draft) async {
    createCalls++;
    lastPayload = draft;
    _fail();
    return pendingCreate?.future ?? address();
  }

  @override
  Future<CustomerAddress> update(String id, Map<String, dynamic> draft) async {
    updateCalls++;
    lastPayload = draft;
    _fail();
    return address(id: id);
  }

  @override
  Future<CustomerAddress> setDefault(String id) async {
    defaultCalls++;
    _fail();
    values = values
        .map((item) => address(id: item.id, isDefault: item.id == id))
        .toList();
    return values.firstWhere((item) => item.id == id);
  }

  @override
  Future<void> delete(String id) async {
    deleteCalls++;
    _fail();
    values = values.where((item) => item.id != id).toList();
  }
}

class FakeLocation implements LocationPermissionService {
  CustomerLocationPermission permission = CustomerLocationPermission.denied;
  LocationSuggestion suggestion = LocationSuggestion(
    latitude: 29.86,
    longitude: 31.36,
    accuracyMeters: 12,
    capturedAt: DateTime(2026),
  );
  Object? suggestionFailure;
  int currentCalls = 0,
      requestCalls = 0,
      suggestionCalls = 0,
      settingsCalls = 0;
  @override
  Future<CustomerLocationPermission> currentPermission() async {
    currentCalls++;
    return permission;
  }

  @override
  Future<CustomerLocationPermission> requestPermission() async {
    requestCalls++;
    return permission;
  }

  @override
  Future<LocationSuggestion> currentSuggestion() async {
    suggestionCalls++;
    if (suggestionFailure != null) throw suggestionFailure!;
    return suggestion;
  }

  @override
  Future<bool> openSettings() async {
    settingsCalls++;
    return true;
  }
}

AddressDraftController validDraft(
  FakeRepository repository,
  FakeLocation location, {
  CustomerAddress? existing,
}) {
  final controller = AddressDraftController(
    repository,
    location,
    existing: existing,
  );
  controller
    ..phaseCode = phase.code
    ..neighborhoodCode = neighborhoodA.code
    ..streetOrMarket = 'شارع السوق'
    ..building = '١٢';
  if (controller.map.pin == null) {
    controller.map.move(const AddressPin(29.85, 31.35));
    controller.map.confirm();
  }
  return controller;
}

void main() {
  group('address list state', () {
    test('loads empty and populated states', () async {
      final repository = FakeRepository();
      final controller = AddressListController(repository);
      await controller.load();
      expect(controller.status, LoadStatus.ready);
      expect(controller.addresses, isEmpty);
      repository.values = [address()];
      await controller.load();
      expect(controller.addresses, hasLength(1));
    });

    test('shows safe API error and retry succeeds', () async {
      final repository = FakeRepository()
        ..failure = const ApiFailure('NETWORK', 0, 'private');
      final controller = AddressListController(repository);
      await controller.load();
      expect(controller.error, 'مفيش اتصال بالإنترنت');
      repository.failure = null;
      await controller.load();
      expect(controller.status, LoadStatus.ready);
    });

    test('maps session expiry safely', () async {
      final repository = FakeRepository()
        ..failure = const ApiFailure('HTTP_401', 401);
      final controller = AddressListController(repository);
      await controller.load();
      expect(controller.error, contains('جلستك انتهت'));
    });

    test('set-default refreshes and duplicate tap is protected', () async {
      final repository = FakeRepository()
        ..values = [address(), address(id: 'address-2')];
      final controller = AddressListController(repository);
      await controller.load();
      await Future.wait([
        controller.setDefault('address-2'),
        controller.setDefault('address-2'),
      ]);
      expect(repository.defaultCalls, 1);
      expect(
        controller.addresses
            .singleWhere((item) => item.id == 'address-2')
            .isDefault,
        isTrue,
      );
    });

    test('delete refreshes authoritative default replacement', () async {
      final repository = FakeRepository()
        ..values = [address(isDefault: true), address(id: 'address-2')];
      final controller = AddressListController(repository);
      await controller.load();
      await controller.delete('address-1');
      repository.values = [address(id: 'address-2', isDefault: true)];
      await controller.load();
      expect(controller.addresses.single.isDefault, isTrue);
    });

    test('stale list response after disposal is ignored', () async {
      final repository = FakeRepository()
        ..pendingList = Completer<List<CustomerAddress>>();
      final controller = AddressListController(repository);
      final pending = controller.load();
      controller.dispose();
      repository.pendingList!.complete([address()]);
      await pending;
      expect(controller.addresses, isEmpty);
    });
  });

  group('form and coverage state', () {
    test('loads phases and neighborhoods and clears stale selection', () async {
      final repository = FakeRepository();
      final controller = validDraft(repository, FakeLocation());
      await controller.loadPhases();
      expect(controller.phases, [phase]);
      await controller.selectPhase('PHASE_2');
      expect(controller.neighborhoodCode, isNull);
      expect(controller.neighborhoods.single.code, 'N_3');
    });

    test('requires pin, phase, neighborhood, street and building or plot', () {
      final controller = AddressDraftController(
        FakeRepository(),
        FakeLocation(),
      );
      expect(controller.validate(), contains('الموقع'));
      controller.map.move(const AddressPin(29.85, 31.35));
      controller.map.confirm();
      expect(controller.validate(), 'اختار المرحلة');
      controller.phaseCode = phase.code;
      expect(controller.validate(), 'اختار المجاورة');
      controller.neighborhoodCode = neighborhoodA.code;
      expect(controller.validate(), contains('الشارع'));
      controller.streetOrMarket = 'شارع السوق';
      expect(controller.validate(), contains('العمارة'));
    });

    test('OTHER requires a custom Arabic label', () {
      final controller = validDraft(FakeRepository(), FakeLocation())
        ..label = AddressLabel.other;
      expect(controller.validate(), 'اكتب اسم للعنوان');
      controller.customLabel = 'بيت العيلة';
      expect(controller.validate(), isNull);
    });

    test('valid Arabic draft is trimmed and serializes contract fields', () {
      final controller = validDraft(FakeRepository(), FakeLocation())
        ..streetOrMarket = '  شارع السوق  '
        ..plot = '  ٢٣  '
        ..deliveryInstructions = '  الدور التاني  ';
      final payload = controller.payload();
      expect(payload['cityCode'], 'MAYO_15');
      expect(payload['streetOrMarket'], 'شارع السوق');
      expect(payload['plot'], '٢٣');
      expect(payload['deliveryInstructions'], 'الدور التاني');
    });

    test(
      'coverage exposes all server states without client calculation',
      () async {
        for (final state in CoverageState.values) {
          final repository = FakeRepository()
            ..coverage = CoverageResult(state: state);
          final controller = validDraft(repository, FakeLocation());
          expect(await controller.checkCoverage(), isTrue);
          expect(controller.coverage?.state, state);
          expect(coverageLabel(state), isNot(contains(state.name)));
        }
      },
    );

    test('coverage loading and safe error states', () async {
      final repository = FakeRepository()
        ..failure = const ApiFailure('ADDRESS_LOCALITY_INVALID', 400);
      final controller = validDraft(repository, FakeLocation());
      expect(await controller.checkCoverage(), isFalse);
      expect(controller.coverageStatus, LoadStatus.error);
      expect(controller.error, contains('المجاورة'));
    });

    test(
      'create succeeds exactly once and duplicate save is protected',
      () async {
        final repository = FakeRepository()
          ..pendingCreate = Completer<CustomerAddress>();
        final controller = validDraft(repository, FakeLocation());
        await controller.checkCoverage();
        final first = controller.save();
        final second = controller.save();
        repository.pendingCreate!.complete(address());
        await Future.wait([first, second]);
        expect(repository.createCalls, 1);
      },
    );

    test(
      'edit prefills and instructions-only edit preserves coverage and coordinates',
      () async {
        final repository = FakeRepository();
        final existing = address();
        final controller = validDraft(
          repository,
          FakeLocation(),
          existing: existing,
        )..deliveryInstructions = 'عند البوابة';
        final saved = await controller.save();
        expect(saved, isNotNull);
        expect(repository.updateCalls, 1);
        expect(repository.lastPayload?['latitude'], existing.latitude);
      },
    );

    test('moving pin after coverage requires a new check', () async {
      final controller = validDraft(FakeRepository(), FakeLocation());
      await controller.checkCoverage();
      controller.map.move(const AddressPin(29.87, 31.37));
      controller.map.confirm();
      expect(await controller.save(), isNull);
      expect(controller.error, contains('آخر تعديل'));
    });

    test('unconfirmed moved pin blocks save', () async {
      final controller = validDraft(FakeRepository(), FakeLocation());
      controller.map.move(const AddressPin(29.87, 31.37));
      expect(await controller.checkCoverage(), isFalse);
      expect(controller.error, contains('ثبّت'));
    });
  });

  group('location permission', () {
    test('does not request permission at startup', () {
      final location = FakeLocation();
      AddressDraftController(FakeRepository(), location);
      expect(location.requestCalls, 0);
    });

    test(
      'granted permission provides an unconfirmed current suggestion',
      () async {
        final location = FakeLocation()
          ..permission = CustomerLocationPermission.granted;
        final controller = AddressDraftController(FakeRepository(), location);
        await controller.useCurrentLocation();
        expect(location.suggestionCalls, 1);
        expect(controller.map.pin?.accuracyMeters, 12);
        expect(controller.map.confirmed, isFalse);
      },
    );

    test('denied permission preserves manual map path', () async {
      final location = FakeLocation();
      final controller = AddressDraftController(FakeRepository(), location);
      await controller.useCurrentLocation();
      expect(location.requestCalls, 1);
      expect(controller.locationMessage, contains('يدويًا'));
      controller.map.move(const AddressPin(29.85, 31.35));
      expect(controller.map.pin, isNotNull);
    });

    test('permanently denied offers settings safely', () async {
      final location = FakeLocation()
        ..permission = CustomerLocationPermission.permanentlyDenied;
      final controller = AddressDraftController(FakeRepository(), location);
      await controller.useCurrentLocation();
      expect(controller.locationMessage, contains('الإعدادات'));
      await controller.openSettings();
      expect(location.settingsCalls, 1);
    });

    test('disabled service has a separate safe state', () async {
      final location = FakeLocation()
        ..permission = CustomerLocationPermission.servicesDisabled;
      final controller = AddressDraftController(FakeRepository(), location);
      await controller.useCurrentLocation();
      expect(controller.locationMessage, contains('خدمة الموقع مقفولة'));
    });

    test('timeout is safe and retains manual path', () async {
      final location = FakeLocation()
        ..permission = CustomerLocationPermission.granted
        ..suggestionFailure = TimeoutException('coordinates must not appear');
      final controller = AddressDraftController(FakeRepository(), location);
      await controller.useCurrentLocation();
      expect(controller.locationMessage, contains('حدد المكان يدويًا'));
      expect(controller.locationMessage, isNot(contains('coordinates')));
    });
  });

  group('map and list widgets', () {
    testWidgets(
      'map accepts tap, requires confirmation, and keeps manual UI on provider failure',
      (tester) async {
        final controller = AddressMapController();
        await tester.pumpWidget(
          MaterialApp(
            home: Scaffold(
              body: AddressMapView(controller: controller, tilesEnabled: false),
            ),
          ),
        );
        expect(find.byKey(const Key('address-map-surface')), findsOneWidget);
        controller.move(const AddressPin(29.87, 31.37));
        await tester.pump();
        expect(controller.pin, isNotNull);
        expect(controller.confirmed, isFalse);
        controller.confirm();
        expect(controller.confirmed, isTrue);
        await tester.pumpWidget(
          MaterialApp(
            home: Scaffold(
              body: AddressMapView(controller: controller, failed: true),
            ),
          ),
        );
        expect(find.textContaining('تقدر تكمل البيانات'), findsOneWidget);
      },
    );

    testWidgets(
      'address list renders loading then empty and populated coverage labels',
      (tester) async {
        final repository = FakeRepository()
          ..pendingList = Completer<List<CustomerAddress>>();
        final api = ApiClient(
          baseUrl: 'http://unused',
          readToken: () async => null,
        );
        await tester.pumpWidget(
          MaterialApp(
            home: AddressesPage(
              api: api,
              repository: repository,
              locationService: FakeLocation(),
            ),
          ),
        );
        expect(find.byType(CircularProgressIndicator), findsWidgets);
        repository.pendingList!.complete([]);
        await tester.pumpAndSettle();
        expect(find.text('مفيش عناوين محفوظة'), findsOneWidget);
        expect(find.text('ضيف عنوان'), findsWidgets);
        repository
          ..pendingList = null
          ..values = [address()];
        await tester.pumpWidget(
          MaterialApp(
            home: AddressesPage(
              key: const ValueKey('populated-addresses'),
              api: api,
              repository: repository,
              locationService: FakeLocation(),
            ),
          ),
        );
        await tester.pumpAndSettle();
        expect(find.text('العنوان متاح للتوصيل'), findsOneWidget);
      },
    );

    testWidgets('delete requires confirmation', (tester) async {
      final repository = FakeRepository()..values = [address()];
      final api = ApiClient(
        baseUrl: 'http://unused',
        readToken: () async => null,
      );
      await tester.pumpWidget(
        MaterialApp(
          home: AddressesPage(
            api: api,
            repository: repository,
            locationService: FakeLocation(),
          ),
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.text('حذف'));
      await tester.pumpAndSettle();
      expect(find.text('تحذف العنوان؟'), findsOneWidget);
      expect(repository.deleteCalls, 0);
    });
  });
}
