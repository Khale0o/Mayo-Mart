import 'package:mobile_core/mobile_core.dart';

class CustomerAddress {
  const CustomerAddress({
    required this.id,
    required this.label,
    required this.formattedAddress,
    required this.latitude,
    required this.longitude,
    this.isDefault = false,
  });

  factory CustomerAddress.fromJson(Map<String, dynamic> json) =>
      CustomerAddress(
        id: _requiredString(json, 'id'),
        label: _requiredString(json, 'label'),
        formattedAddress: _requiredString(json, 'formattedAddress'),
        latitude: _requiredNum(json, 'latitude').toDouble(),
        longitude: _requiredNum(json, 'longitude').toDouble(),
        isDefault: json['isDefault'] == true,
      );

  final String id;
  final String label;
  final String formattedAddress;
  final double latitude;
  final double longitude;
  final bool isDefault;

  Map<String, dynamic> toRequest() => {
    'label': label,
    'formattedAddress': formattedAddress,
    'latitude': latitude,
    'longitude': longitude,
  };
}

class CustomerStop {
  const CustomerStop({
    required this.id,
    required this.sequence,
    required this.taskType,
    required this.title,
    required this.formattedAddress,
    required this.status,
    this.instructions,
    this.arrivedAt,
    this.completedAt,
  });

  factory CustomerStop.fromJson(Map<String, dynamic> json) => CustomerStop(
    id: _requiredString(json, 'id'),
    sequence: _requiredNum(json, 'sequence').toInt(),
    taskType: _requiredString(json, 'taskType'),
    title: _requiredString(json, 'title'),
    formattedAddress: json['formattedAddress']?.toString() ?? '',
    status: json['status']?.toString() ?? 'PENDING',
    instructions:
        json['customerInstructions']?.toString() ??
        json['instructions']?.toString(),
    arrivedAt: _date(json['arrivedAt']),
    completedAt: _date(json['completedAt']),
  );

  final String id;
  final int sequence;
  final String taskType;
  final String title;
  final String formattedAddress;
  final String status;
  final String? instructions;
  final DateTime? arrivedAt;
  final DateTime? completedAt;
}

class AssignedRunnerSummary {
  const AssignedRunnerSummary({this.firstName, this.vehicleType});

  factory AssignedRunnerSummary.fromJson(Map<String, dynamic> json) =>
      AssignedRunnerSummary(
        firstName:
            json['firstName']?.toString() ??
            json['fullName']?.toString().split(' ').firstOrNull,
        vehicleType: json['vehicleType']?.toString(),
      );

  final String? firstName;
  final String? vehicleType;
}

class CustomerOrder {
  const CustomerOrder({
    required this.id,
    required this.status,
    required this.progress,
    required this.nextDisplayState,
    required this.stops,
    this.executionStartedAt,
    this.completedAt,
    this.createdAt,
    this.amountDue,
    this.assignmentStatus,
    this.runner,
  });

  factory CustomerOrder.fromJson(Map<String, dynamic> json) {
    final rawStops = json['stops'];
    final stops = rawStops is List
        ? rawStops
              .whereType<Map<Object?, Object?>>()
              .map(
                (row) => CustomerStop.fromJson(Map<String, dynamic>.from(row)),
              )
              .toList()
        : <CustomerStop>[];
    stops.sort((a, b) => a.sequence.compareTo(b.sequence));
    final assignment = json['assignment'];
    final safeRunner =
        json['assignedRunner'] ??
        (assignment is Map<Object?, Object?> ? assignment['runner'] : null);
    return CustomerOrder(
      id: _requiredString(json, 'id'),
      status: _requiredString(json, 'status'),
      progress:
          json['progress']?.toString() ??
          _progressFromStatus(json['status'].toString()),
      nextDisplayState:
          json['nextDisplayState']?.toString() ??
          json['progress']?.toString() ??
          json['status'].toString(),
      stops: stops,
      executionStartedAt: _date(json['executionStartedAt']),
      completedAt: _date(json['completedAt']),
      createdAt: _date(json['createdAt']),
      amountDue: json['amountDue']?.toString(),
      assignmentStatus: assignment is Map<Object?, Object?>
          ? assignment['status']?.toString()
          : json['assignmentStatus']?.toString(),
      runner: safeRunner is Map<Object?, Object?>
          ? AssignedRunnerSummary.fromJson(
              Map<String, dynamic>.from(safeRunner),
            )
          : null,
    );
  }

  final String id;
  final String status;
  final String progress;
  final String nextDisplayState;
  final List<CustomerStop> stops;
  final DateTime? executionStartedAt;
  final DateTime? completedAt;
  final DateTime? createdAt;
  final String? amountDue;
  final String? assignmentStatus;
  final AssignedRunnerSummary? runner;

  bool get terminal =>
      progress == 'COMPLETED' || progress == 'CANCELLED' || status == 'FAILED';
  CustomerStop? get currentStop {
    for (final stop in stops) {
      if (stop.status != 'COMPLETED') return stop;
    }
    return null;
  }
}

class CustomerOrderPage {
  const CustomerOrderPage({required this.orders, this.nextCursor});
  final List<CustomerOrder> orders;
  final String? nextCursor;
}

class QuoteViewData {
  const QuoteViewData({
    required this.serviceSubtotal,
    required this.estimatedPurchaseReserve,
    required this.amountDue,
    required this.distanceMeters,
    required this.expiresAt,
    this.estimatedDurationSeconds,
  });

  factory QuoteViewData.fromJson(Map<String, dynamic> json) => QuoteViewData(
    serviceSubtotal: _requiredString(json, 'serviceSubtotal'),
    estimatedPurchaseReserve:
        json['estimatedPurchaseReserve']?.toString() ?? '0.00',
    amountDue: _requiredString(json, 'amountDue'),
    distanceMeters: _requiredNum(json, 'distanceMeters'),
    expiresAt: _requiredDate(json, 'expiresAt'),
    estimatedDurationSeconds: json['estimatedDurationSeconds'] is num
        ? json['estimatedDurationSeconds'] as num
        : null,
  );

  final String serviceSubtotal;
  final String estimatedPurchaseReserve;
  final String amountDue;
  final num distanceMeters;
  final DateTime expiresAt;
  final num? estimatedDurationSeconds;

  bool get expired => expiresAt.isBefore(DateTime.now());
}

class StopDraft {
  StopDraft({required this.sequence});

  int sequence;
  String taskType = 'PURCHASE';
  String title = '';
  String formattedAddress = '';
  String contactName = '';
  String contactPhone = '';
  String instructions = '';
  double? latitude = AppEnvironment.developmentTools ? 30.0444 : null;
  double? longitude = AppEnvironment.developmentTools ? 31.2357 : null;
  String expectedPurchaseAmount = '0.00';
  final items = <ItemDraft>[];

  Map<String, dynamic> toRequest() => {
    'sequence': sequence,
    'taskType': taskType,
    'title': title.trim(),
    'formattedAddress': formattedAddress.trim(),
    'latitude': latitude ?? (throw StateError('Missing stop latitude')),
    'longitude': longitude ?? (throw StateError('Missing stop longitude')),
    if (contactName.trim().isNotEmpty) 'contactName': contactName.trim(),
    if (contactPhone.trim().isNotEmpty) 'contactPhone': contactPhone.trim(),
    if (instructions.trim().isNotEmpty)
      'customerInstructions': instructions.trim(),
    if (taskType == 'PURCHASE')
      'estimatedPurchaseAmount': expectedPurchaseAmount,
    if (items.isNotEmpty)
      'items': items.map((item) => item.toRequest()).toList(),
  };
}

class ItemDraft {
  String name = '';
  String quantity = '1';
  String notes = '';
  String substitutionPolicy = 'CONTACT_CUSTOMER';

  Map<String, dynamic> toRequest() => {
    'name': name.trim(),
    'quantity': quantity,
    if (notes.trim().isNotEmpty) 'notes': notes.trim(),
    'substitutionPolicy': substitutionPolicy,
  };
}

class OrderDraftController {
  OrderDraftController() : stops = [StopDraft(sequence: 1)];
  final List<StopDraft> stops;

  bool get canAdd => stops.length < 3;

  bool addStop() {
    if (!canAdd) return false;
    stops.add(StopDraft(sequence: stops.length + 1));
    return true;
  }

  void removeAt(int index) {
    if (stops.length == 1) return;
    stops.removeAt(index);
    _normalize();
  }

  void moveUp(int index) {
    if (index <= 0 || index >= stops.length) return;
    final stop = stops.removeAt(index);
    stops.insert(index - 1, stop);
    _normalize();
  }

  void _normalize() {
    for (var i = 0; i < stops.length; i++) {
      stops[i].sequence = i + 1;
    }
  }
}

String _progressFromStatus(String status) => switch (status) {
  'ASSIGNED' => 'RUNNER_ASSIGNED',
  'IN_PROGRESS' => 'IN_PROGRESS',
  'COMPLETED' => 'COMPLETED',
  'CANCELLED' || 'FAILED' => 'CANCELLED',
  'SEARCHING_FOR_RUNNER' || 'PAYMENT_CONFIRMED' => 'SEARCHING_FOR_RUNNER',
  _ => 'WAITING_FOR_PAYMENT',
};

DateTime? _date(Object? value) =>
    value == null ? null : DateTime.tryParse(value.toString());

DateTime _requiredDate(Map<String, dynamic> json, String key) =>
    _date(json[key]) ?? (throw FormatException('Missing or invalid $key'));

String _requiredString(Map<String, dynamic> json, String key) {
  final value = json[key];
  if (value == null || value.toString().isEmpty) {
    throw FormatException('Missing $key');
  }
  return value.toString();
}

num _requiredNum(Map<String, dynamic> json, String key) {
  final value = json[key];
  if (value is num) return value;
  return num.tryParse(value?.toString() ?? '') ??
      (throw FormatException('Missing or invalid $key'));
}

extension _FirstOrNull<T> on List<T> {
  T? get firstOrNull => isEmpty ? null : first;
}
