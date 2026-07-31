class RunnerApplication {
  const RunnerApplication({
    required this.approvalStatus,
    this.fullName,
    this.reviewReason,
    this.vehicleType,
    this.vehicleStatus,
    this.plateNumber,
  });

  factory RunnerApplication.fromJson(Map<String, dynamic> json) {
    final vehicle = json['vehicle'];
    return RunnerApplication(
      approvalStatus: _requiredString(json, 'approvalStatus'),
      fullName: json['fullName']?.toString(),
      reviewReason: json['reviewReason']?.toString(),
      vehicleType: vehicle is Map<Object?, Object?>
          ? vehicle['type']?.toString()
          : json['vehicleType']?.toString(),
      vehicleStatus: vehicle is Map<Object?, Object?>
          ? vehicle['status']?.toString()
          : json['vehicleStatus']?.toString(),
      plateNumber: vehicle is Map<Object?, Object?>
          ? vehicle['plateNumber']?.toString()
          : json['plateNumber']?.toString(),
    );
  }

  final String approvalStatus;
  final String? fullName;
  final String? reviewReason;
  final String? vehicleType;
  final String? vehicleStatus;
  final String? plateNumber;

  bool get approved => approvalStatus == 'APPROVED';
}

class RunnerAvailability {
  const RunnerAvailability({
    required this.status,
    required this.presenceFresh,
    this.serviceZoneId,
    this.presenceTtlSeconds,
  });

  factory RunnerAvailability.fromJson(Map<String, dynamic> json) =>
      RunnerAvailability(
        status: _requiredString(json, 'availabilityStatus'),
        presenceFresh: json['presenceFresh'] == true,
        serviceZoneId: json['serviceZoneId']?.toString(),
        presenceTtlSeconds: json['presenceTtlSeconds'] is num
            ? (json['presenceTtlSeconds'] as num).toInt()
            : null,
      );

  final String status;
  final bool presenceFresh;
  final String? serviceZoneId;
  final int? presenceTtlSeconds;
  bool get online => status == 'ONLINE';
  bool get busy => status == 'BUSY';
}

class RunnerOffer {
  const RunnerOffer({
    required this.id,
    required this.status,
    required this.expiresAt,
    required this.stopCount,
    required this.distanceMeters,
    required this.tasks,
    this.metricSource,
  });

  factory RunnerOffer.fromJson(Map<String, dynamic> json) => RunnerOffer(
    id: _requiredString(json, 'id'),
    status: json['status']?.toString() ?? 'OFFERED',
    expiresAt: _requiredDate(json, 'expiresAt'),
    stopCount: _requiredNum(json, 'stopCount').toInt(),
    distanceMeters: _requiredNum(json, 'distanceEstimateMeters'),
    tasks: json['tasks'] is List
        ? (json['tasks'] as List)
              .whereType<Map<Object?, Object?>>()
              .map(
                (row) =>
                    row['taskType']?.toString() ??
                    row['title']?.toString() ??
                    'PICKUP',
              )
              .toList()
        : const [],
    metricSource: json['metricSource']?.toString(),
  );

  final String id;
  final String status;
  final DateTime expiresAt;
  final int stopCount;
  final num distanceMeters;
  final List<String> tasks;
  final String? metricSource;
  bool get expired => !expiresAt.isAfter(DateTime.now());
}

class RunnerStop {
  const RunnerStop({
    required this.id,
    required this.sequence,
    required this.taskType,
    required this.title,
    required this.status,
    this.formattedAddress,
    this.contactName,
    this.contactPhone,
    this.instructions,
    this.expectedPurchaseAmount,
    this.arrivedAt,
    this.completedAt,
  });

  factory RunnerStop.fromJson(Map<String, dynamic> json) => RunnerStop(
    id: _requiredString(json, 'id'),
    sequence: _requiredNum(json, 'sequence').toInt(),
    taskType: _requiredString(json, 'taskType'),
    title: _requiredString(json, 'title'),
    status: json['status']?.toString() ?? 'PENDING',
    formattedAddress: json['formattedAddress']?.toString(),
    contactName: json['contactName']?.toString(),
    contactPhone: json['contactPhone']?.toString(),
    instructions:
        json['customerInstructions']?.toString() ??
        json['instructions']?.toString(),
    expectedPurchaseAmount: json['estimatedPurchaseAmount']?.toString(),
    arrivedAt: _date(json['arrivedAt']),
    completedAt: _date(json['completedAt']),
  );

  final String id;
  final int sequence;
  final String taskType;
  final String title;
  final String status;
  final String? formattedAddress;
  final String? contactName;
  final String? contactPhone;
  final String? instructions;
  final String? expectedPurchaseAmount;
  final DateTime? arrivedAt;
  final DateTime? completedAt;
}

enum RunnerNextAction {
  startOrder,
  arriveStop,
  completeStop,
  completeOrder,
  none,
}

extension RunnerNextActionUi on RunnerNextAction {
  String get apiValue => switch (this) {
    RunnerNextAction.startOrder => 'START_ORDER',
    RunnerNextAction.arriveStop => 'ARRIVE_STOP',
    RunnerNextAction.completeStop => 'COMPLETE_STOP',
    RunnerNextAction.completeOrder => 'COMPLETE_ORDER',
    RunnerNextAction.none => 'NONE',
  };

  String get label => switch (this) {
    RunnerNextAction.startOrder => 'ابدأ المشوار',
    RunnerNextAction.arriveStop => 'وصلت للمحطة',
    RunnerNextAction.completeStop => 'اكمل المحطة',
    RunnerNextAction.completeOrder => 'انهي الطلب',
    RunnerNextAction.none => '',
  };
}

class ActiveAssignment {
  const ActiveAssignment({
    required this.id,
    required this.assignmentStatus,
    required this.assignedAt,
    required this.orderId,
    required this.orderStatus,
    required this.stops,
    required this.nextAction,
    this.nextStopId,
    this.releasedAt,
    this.releaseReason,
    this.executionStartedAt,
    this.completedAt,
  });

  factory ActiveAssignment.fromJson(Map<String, dynamic> json) {
    final order = _requiredMap(json, 'order');
    final nextAction = json['nextAction'];
    final actionValue = nextAction is Map<Object?, Object?>
        ? nextAction['type']?.toString()
        : nextAction?.toString();
    final stops =
        _requiredList(order, 'stops').map(RunnerStop.fromJson).toList()
          ..sort((a, b) => a.sequence.compareTo(b.sequence));
    return ActiveAssignment(
      id: _requiredString(json, 'id'),
      assignmentStatus: json['status']?.toString() ?? 'ACTIVE',
      assignedAt: _requiredDate(json, 'assignedAt'),
      orderId: _requiredString(order, 'id'),
      orderStatus: _requiredString(order, 'status'),
      stops: stops,
      nextAction: _nextAction(actionValue),
      nextStopId: nextAction is Map<Object?, Object?>
          ? nextAction['stopId']?.toString()
          : _inferStopId(stops, actionValue),
      releasedAt: _date(json['releasedAt']),
      releaseReason: json['releaseReason']?.toString(),
      executionStartedAt: _date(order['executionStartedAt']),
      completedAt: _date(order['completedAt']),
    );
  }

  final String id;
  final String assignmentStatus;
  final DateTime assignedAt;
  final String orderId;
  final String orderStatus;
  final List<RunnerStop> stops;
  final RunnerNextAction nextAction;
  final String? nextStopId;
  final DateTime? releasedAt;
  final String? releaseReason;
  final DateTime? executionStartedAt;
  final DateTime? completedAt;

  bool get completed =>
      orderStatus == 'COMPLETED' || assignmentStatus == 'RELEASED';
  RunnerStop? get currentStop {
    for (final stop in stops) {
      if (stop.status != 'COMPLETED') return stop;
    }
    return null;
  }
}

RunnerNextAction _nextAction(String? value) => switch (value) {
  'START_ORDER' => RunnerNextAction.startOrder,
  'ARRIVE_STOP' => RunnerNextAction.arriveStop,
  'COMPLETE_STOP' => RunnerNextAction.completeStop,
  'COMPLETE_ORDER' => RunnerNextAction.completeOrder,
  _ => RunnerNextAction.none,
};

String? _inferStopId(List<RunnerStop> stops, String? action) {
  if (action != 'ARRIVE_STOP' && action != 'COMPLETE_STOP') return null;
  for (final stop in stops) {
    if (stop.status != 'COMPLETED') return stop.id;
  }
  return null;
}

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

Map<String, dynamic> _requiredMap(Map<String, dynamic> json, String key) {
  final value = json[key];
  if (value is Map<Object?, Object?>) return Map<String, dynamic>.from(value);
  throw FormatException('Missing $key');
}

List<Map<String, dynamic>> _requiredList(
  Map<String, dynamic> json,
  String key,
) {
  final value = json[key];
  if (value is! List) throw FormatException('Missing $key');
  return value
      .whereType<Map<Object?, Object?>>()
      .map((row) => Map<String, dynamic>.from(row))
      .toList();
}
