import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';

class AddressPin {
  const AddressPin(this.latitude, this.longitude, {this.accuracyMeters});
  final double latitude, longitude;
  final double? accuracyMeters;
}

class AddressMapController extends ChangeNotifier {
  AddressMapController({AddressPin? initial})
    : _pin = initial,
      _confirmed = initial != null;
  AddressPin? _pin;
  bool _confirmed;
  AddressPin? get pin => _pin;
  bool get confirmed => _confirmed;
  void move(AddressPin value) {
    _pin = value;
    _confirmed = false;
    notifyListeners();
  }

  void confirm() {
    if (_pin != null) {
      _confirmed = true;
      notifyListeners();
    }
  }
}

class AddressMapView extends StatefulWidget {
  const AddressMapView({
    required this.controller,
    this.failed = false,
    this.tilesEnabled = true,
    super.key,
  });
  final AddressMapController controller;
  final bool failed, tilesEnabled;
  @override
  State<AddressMapView> createState() => _AddressMapViewState();
}

class _AddressMapViewState extends State<AddressMapView> {
  final MapController _viewport = MapController();
  bool _ready = false;

  @override
  void initState() {
    super.initState();
    widget.controller.addListener(_followPin);
  }

  @override
  void didUpdateWidget(covariant AddressMapView oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.controller != widget.controller) {
      oldWidget.controller.removeListener(_followPin);
      widget.controller.addListener(_followPin);
    }
  }

  void _followPin() {
    final pin = widget.controller.pin;
    if (_ready && pin != null) {
      _viewport.move(
        LatLng(pin.latitude, pin.longitude),
        _viewport.camera.zoom,
      );
    }
  }

  @override
  void dispose() {
    widget.controller.removeListener(_followPin);
    _viewport.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: widget.controller,
    builder: (context, _) => Semantics(
      label: 'خريطة اختيار موقع العنوان',
      child: Container(
        height: 230,
        clipBehavior: Clip.antiAlias,
        decoration: BoxDecoration(
          color: const Color(0xfff4efe7),
          borderRadius: BorderRadius.circular(18),
          border: Border.all(color: const Color(0xffded5c8)),
        ),
        child: widget.failed
            ? const Center(
                child: Text(
                  'الخريطة مش متاحة دلوقتي، تقدر تكمل البيانات وتجرب تاني',
                ),
              )
            : Stack(
                children: [
                  FlutterMap(
                    key: const Key('address-map-surface'),
                    mapController: _viewport,
                    options: MapOptions(
                      // Display viewport only; no address is prefilled or persisted.
                      initialCenter: widget.controller.pin == null
                          ? const LatLng(29.85, 31.35)
                          : LatLng(
                              widget.controller.pin!.latitude,
                              widget.controller.pin!.longitude,
                            ),
                      initialZoom: 13,
                      minZoom: 3,
                      maxZoom: 19,
                      onMapReady: () => _ready = true,
                      onTap: (_, point) => widget.controller.move(
                        AddressPin(point.latitude, point.longitude),
                      ),
                    ),
                    children: [
                      if (widget.tilesEnabled)
                        TileLayer(
                          urlTemplate:
                              'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                          userAgentPackageName: 'com.mayomarket.customer',
                        ),
                      if (widget.controller.pin != null)
                        MarkerLayer(
                          markers: [
                            Marker(
                              point: LatLng(
                                widget.controller.pin!.latitude,
                                widget.controller.pin!.longitude,
                              ),
                              width: 48,
                              height: 48,
                              child: Icon(
                                Icons.location_pin,
                                color: widget.controller.confirmed
                                    ? const Color(0xff25875a)
                                    : const Color(0xffef7d22),
                                size: 44,
                              ),
                            ),
                          ],
                        ),
                      if (widget.tilesEnabled)
                        const RichAttributionWidget(
                          attributions: [
                            TextSourceAttribution('© OpenStreetMap contributors'),
                          ],
                        ),
                    ],
                  ),
                  const Positioned(
                    right: 10,
                    top: 10,
                    child: DecoratedBox(
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.all(Radius.circular(8)),
                      ),
                      child: Padding(
                        padding: EdgeInsets.symmetric(
                          horizontal: 8,
                          vertical: 5,
                        ),
                        child: Text('اضغط لتحريك الدبوس'),
                      ),
                    ),
                  ),
                ],
              ),
      ),
    ),
  );
}
