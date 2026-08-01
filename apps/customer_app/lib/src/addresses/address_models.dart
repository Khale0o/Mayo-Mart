enum AddressLabel { home, work, family, other }

enum CoverageState {
  available,
  comingSoon,
  outsideServiceArea,
  temporarilyUnavailable,
}

class Locality {
  const Locality({
    required this.code,
    required this.nameAr,
    required this.classification,
  });
  final String code;
  final String nameAr;
  final String classification;

  factory Locality.fromJson(Map<String, dynamic> json) => Locality(
    code: json['code'].toString(),
    nameAr: json['nameAr'].toString(),
    classification: json['classification'].toString(),
  );
}

class CoverageResult {
  const CoverageResult({required this.state, this.reasonCode});
  final CoverageState state;
  final String? reasonCode;

  factory CoverageResult.fromJson(Map<String, dynamic> json) => CoverageResult(
    state: CoverageState.values.byName(_camel(json['state'].toString())),
    reasonCode: json['reasonCode']?.toString(),
  );
}

class CustomerAddress {
  const CustomerAddress({
    required this.id,
    required this.label,
    required this.formattedAddress,
    required this.latitude,
    required this.longitude,
    required this.isDefault,
    this.customLabel,
    this.cityCode = 'MAYO_15',
    this.phaseCode,
    this.phaseNameAr,
    this.neighborhoodCode,
    this.neighborhoodNameAr,
    this.streetOrMarket,
    this.building,
    this.plot,
    this.floor,
    this.apartment,
    this.landmark,
    this.deliveryInstructions,
    this.pinAccuracyMeters,
    this.coverage,
  });
  final String id;
  final AddressLabel label;
  final String? customLabel;
  final String cityCode;
  final String? phaseCode, phaseNameAr, neighborhoodCode, neighborhoodNameAr;
  final String? streetOrMarket, building, plot, floor, apartment, landmark;
  final String? deliveryInstructions;
  final String formattedAddress;
  final double latitude, longitude;
  final double? pinAccuracyMeters;
  final CoverageResult? coverage;
  final bool isDefault;

  factory CustomerAddress.fromJson(Map<String, dynamic> json) =>
      CustomerAddress(
        id: json['id'].toString(),
        label: AddressLabel.values.byName(_camel(json['label'].toString())),
        customLabel: json['customLabel']?.toString(),
        cityCode: json['cityCode']?.toString() ?? 'MAYO_15',
        phaseCode: json['phaseCode']?.toString(),
        phaseNameAr: json['phaseNameAr']?.toString(),
        neighborhoodCode: json['neighborhoodCode']?.toString(),
        neighborhoodNameAr: json['neighborhoodNameAr']?.toString(),
        streetOrMarket: json['streetOrMarket']?.toString(),
        building: json['building']?.toString(),
        plot: json['plot']?.toString(),
        floor: json['floor']?.toString(),
        apartment: json['apartment']?.toString(),
        landmark: json['landmark']?.toString(),
        deliveryInstructions: json['deliveryInstructions']?.toString(),
        formattedAddress: json['formattedAddress'].toString(),
        latitude: (json['latitude'] as num).toDouble(),
        longitude: (json['longitude'] as num).toDouble(),
        pinAccuracyMeters: (json['pinAccuracyMeters'] as num?)?.toDouble(),
        coverage: json['coverage'] is Map<String, dynamic>
            ? CoverageResult.fromJson(json['coverage'] as Map<String, dynamic>)
            : null,
        isDefault: json['isDefault'] == true,
      );

  String get displayLabel => customLabel?.trim().isNotEmpty == true
      ? customLabel!
      : switch (label) {
          AddressLabel.home => 'البيت',
          AddressLabel.work => 'الشغل',
          AddressLabel.family => 'العيلة',
          AddressLabel.other => 'عنوان تاني',
        };

  Map<String, dynamic> selectionJson() => {
    'id': id,
    'label': displayLabel,
    'formattedAddress': formattedAddress,
    'latitude': latitude,
    'longitude': longitude,
  };
}

String _camel(String value) {
  final words = value.toLowerCase().split('_');
  return words.first +
      words
          .skip(1)
          .map((word) => '${word[0].toUpperCase()}${word.substring(1)}')
          .join();
}

String coverageLabel(CoverageState state) => switch (state) {
  CoverageState.available => 'العنوان متاح للتوصيل',
  CoverageState.comingSoon => 'لسه موصلناش هنا، بس جايين قريب',
  CoverageState.outsideServiceArea => 'العنوان برّه نطاق توصيل 15 مايو الحالي',
  CoverageState.temporarilyUnavailable => 'التوصيل للمنطقة دي متوقف مؤقتًا',
};
