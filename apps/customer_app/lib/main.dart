import 'dart:async';

import 'package:api_client/api_client.dart';
import 'package:customer_app/firebase_options.dart';
import 'package:customer_app/src/auth/customer_auth_controller.dart';
import 'package:customer_app/src/auth/customer_environment.dart';
import 'package:customer_app/src/auth/firebase_bootstrap.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:mobile_core/mobile_core.dart';
import 'package:mobile_design_system/mobile_design_system.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await CustomerFirebaseBootstrap.initialize(
    DefaultFirebaseOptions.currentPlatform,
  );
  runApp(const CustomerApp());
}

class CustomerGateway implements CustomerAuthApi {
  CustomerGateway(
    this.session, {
    TokenReader? readToken,
    TokenRefresher? refreshToken,
    SessionExpired? onSessionExpired,
  }) : api = ApiClient(
         baseUrl: CustomerEnvironment.apiBaseUrl,
         readToken: readToken ?? (() async => null),
         refreshToken: refreshToken,
         onSessionExpired: onSessionExpired,
       );
  final SessionStore session;
  final ApiClient api;

  @override
  Future<Map<String, dynamic>> synchronize(String idToken) async =>
      await _withToken(idToken).post('/auth/sync', {}) as Map<String, dynamic>;

  @override
  Future<Map<String, dynamic>?> profileForToken(String idToken) async {
    try {
      return await _withToken(idToken).get('/customer/profile')
          as Map<String, dynamic>;
    } on ApiFailure catch (error) {
      if (error.status == 404) return null;
      rethrow;
    }
  }

  ApiClient _withToken(String token) => ApiClient(
    baseUrl: CustomerEnvironment.apiBaseUrl,
    readToken: () async => token,
  );

  Future<Map<String, dynamic>> me() async =>
      await api.get('/auth/me') as Map<String, dynamic>;
  Future<List<Map<String, dynamic>>> addresses() async =>
      List<Map<String, dynamic>>.from(
        await api.get('/customer/addresses') as List,
      );
  Future<void> saveAddress(Map<String, dynamic> value, [String? id]) async {
    id == null
        ? await api.post('/customer/addresses', value)
        : await api.patch('/customer/addresses/$id', value);
  }

  Future<void> deleteAddress(String id) =>
      api.delete('/customer/addresses/$id');
  Future<Map<String, dynamic>> orders([String? status]) async =>
      await api.get(
            '/customer/orders${status == null ? '' : '?status=$status'}',
          )
          as Map<String, dynamic>;
  Future<Map<String, dynamic>> order(String id) async =>
      await api.get('/customer/orders/$id') as Map<String, dynamic>;
  Future<Map<String, dynamic>> createOrder(Map<String, dynamic> value) async =>
      await api.post('/customer/orders', value) as Map<String, dynamic>;
  Future<Map<String, dynamic>> quote(String id) async =>
      await api.post('/customer/orders/$id/quote', {}) as Map<String, dynamic>;
  Future<void> confirmQuote(String id) async =>
      api.post('/customer/orders/$id/quote/confirm', {});
  Future<Map<String, dynamic>> createPayment(String id) async =>
      await api.post('/customer/orders/$id/payments', {}, {
            'idempotency-key': 'customer-ui-$id',
          })
          as Map<String, dynamic>;
  Future<Map<String, dynamic>> simulate(String id, String scenario) async =>
      await api.post('/customer/orders/$id/payment/simulate', {
            'scenario': scenario,
          })
          as Map<String, dynamic>;
  Future<Map<String, dynamic>> profile() async => {
    ...await api.get('/customer/profile') as Map<String, dynamic>,
    'phone': (await me())['phone'],
  };
  Future<void> saveProfile(String name) =>
      api.put('/customer/profile', {'fullName': name});
  Future<Object?> application() => api.get('/runner/application');
  Future<void> applyRunner(Map<String, dynamic> value) =>
      api.post('/runner/application', value);
  Future<void> cancelOrder(String id) =>
      api.post('/customer/orders/$id/cancel', {'reason': 'العميل ألغى الطلب'});
}

class CustomerApp extends StatefulWidget {
  const CustomerApp({super.key, this.gateway, this.authController});
  final CustomerGateway? gateway;
  final CustomerAuthController? authController;
  @override
  State<CustomerApp> createState() => _CustomerAppState();
}

class _CustomerAppState extends State<CustomerApp> {
  late final CustomerGateway gateway;
  late final CustomerAuthController auth;
  CustomerAuthState state = CustomerAuthState.bootstrapping;
  StreamSubscription<CustomerAuthState>? subscription;
  @override
  void initState() {
    super.initState();
    late final CustomerAuthController controller;
    gateway =
        widget.gateway ??
        CustomerGateway(
          SessionStore(),
          readToken: () => controller.freshIdToken(),
          refreshToken: () => controller.freshIdToken(forceRefresh: true),
          onSessionExpired: () => controller.signOut(),
        );
    controller =
        widget.authController ??
        CustomerAuthController(
          firebaseAuth: FirebaseCustomerAuth(FirebaseAuth.instance),
          api: gateway,
        );
    auth = controller;
    subscription = auth.states.listen((value) {
      if (mounted) setState(() => state = value);
    });
    auth.restore();
  }

  @override
  void dispose() {
    subscription?.cancel();
    auth.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => MaterialApp(
    title: 'مايو ماركت',
    debugShowCheckedModeBanner: false,
    locale: const Locale('ar', 'EG'),
    supportedLocales: const [Locale('ar', 'EG')],
    localizationsDelegates: const [
      GlobalMaterialLocalizations.delegate,
      GlobalWidgetsLocalizations.delegate,
      GlobalCupertinoLocalizations.delegate,
    ],
    theme: cityRunnerTheme(),
    home: _home(),
  );
  Widget _home() {
    switch (state) {
      case CustomerAuthState.bootstrapping:
      case CustomerAuthState.syncingAccount:
        return const Scaffold(body: Center(child: CircularProgressIndicator()));
      case CustomerAuthState.authenticated:
        return CustomerShell(gateway: gateway, onLogout: auth.signOut);
      case CustomerAuthState.profileIncomplete:
        return CustomerProfileCompletion(gateway: gateway, auth: auth);
      case CustomerAuthState.suspended:
        return const AccountUnavailable(message: 'الحساب موقوف');
      case CustomerAuthState.deleted:
        return const AccountUnavailable(message: 'الحساب غير متاح');
      default:
        return CustomerPhoneAuth(auth: auth);
    }
  }
}

class CustomerPhoneAuth extends StatefulWidget {
  const CustomerPhoneAuth({required this.auth, super.key});
  final CustomerAuthController auth;

  @override
  State<CustomerPhoneAuth> createState() => _CustomerPhoneAuthState();
}

class _CustomerPhoneAuthState extends State<CustomerPhoneAuth> {
  final phone = TextEditingController();
  final code = TextEditingController();
  bool sent = false;

  @override
  void dispose() {
    phone.dispose();
    code.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: LayoutBuilder(
        builder: (context, constraints) => SingleChildScrollView(
          padding: EdgeInsets.fromLTRB(
            24,
            24,
            24,
            MediaQuery.viewInsetsOf(context).bottom + 24,
          ),
          child: ConstrainedBox(
            constraints: BoxConstraints(minHeight: constraints.maxHeight - 48),
            child: Center(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 420),
                child: Card(
                  child: Padding(
                    padding: const EdgeInsets.all(24),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Icon(
                          Icons.local_mall_outlined,
                          size: 52,
                          color: AppColors.accent,
                        ),
                        const SizedBox(height: 16),
                        Text(
                          'أهلاً بيك في مايو ماركت',
                          style: Theme.of(context).textTheme.headlineSmall,
                        ),
                        const SizedBox(height: 8),
                        Text(
                          sent
                              ? 'اكتب الكود اللي وصلك في رسالة'
                              : 'سجل برقم موبايلك المصري',
                          textAlign: TextAlign.center,
                        ),
                        const SizedBox(height: 24),
                        if (!sent)
                          TextField(
                            controller: phone,
                            keyboardType: TextInputType.phone,
                            textDirection: TextDirection.ltr,
                            autofillHints: const [
                              AutofillHints.telephoneNumber,
                            ],
                            decoration: const InputDecoration(
                              labelText: 'رقم الموبايل',
                              hintText: '0100 123 4567',
                            ),
                          )
                        else
                          TextField(
                            controller: code,
                            keyboardType: TextInputType.number,
                            textDirection: TextDirection.ltr,
                            maxLength: 6,
                            autofillHints: const [AutofillHints.oneTimeCode],
                            decoration: const InputDecoration(
                              labelText: 'كود التأكيد',
                            ),
                          ),
                        const SizedBox(height: 16),
                        StreamBuilder<CustomerAuthState>(
                          stream: widget.auth.states,
                          initialData: widget.auth.state,
                          builder: (context, snapshot) {
                            final state = snapshot.data!;
                            final loading =
                                state == CustomerAuthState.sendingCode ||
                                state == CustomerAuthState.verifyingCode;
                            return Column(
                              children: [
                                FilledButton(
                                  onPressed: loading
                                      ? null
                                      : () async {
                                          final messenger =
                                              ScaffoldMessenger.of(context);
                                          try {
                                            if (sent) {
                                              await widget.auth.verifyCode(
                                                code.text,
                                              );
                                            } else {
                                              await widget.auth.sendCode(
                                                phone.text,
                                              );
                                              if (widget.auth.state ==
                                                      CustomerAuthState
                                                          .codeSent &&
                                                  mounted) {
                                                setState(() => sent = true);
                                              }
                                            }
                                          } on FormatException {
                                            if (mounted) {
                                              messenger.showSnackBar(
                                                const SnackBar(
                                                  content: Text(
                                                    'رقم الموبايل غير صحيح',
                                                  ),
                                                ),
                                              );
                                            }
                                          }
                                        },
                                  child: Text(
                                    loading
                                        ? 'جاري التحقق...'
                                        : sent
                                        ? 'تأكيد الكود'
                                        : 'إرسال الكود',
                                  ),
                                ),
                                if (sent)
                                  TextButton(
                                    onPressed: loading || !widget.auth.canResend
                                        ? null
                                        : () => widget.auth.sendCode(
                                            phone.text,
                                            forceResend: true,
                                          ),
                                    child: const Text('إعادة إرسال الكود'),
                                  ),
                                if (state == CustomerAuthState.recoverableError)
                                  const Padding(
                                    padding: EdgeInsets.only(top: 12),
                                    child: Text(
                                      'حصلت مشكلة في إعداد تسجيل الدخول. جرب تاني.',
                                      style: TextStyle(color: AppColors.error),
                                      textAlign: TextAlign.center,
                                    ),
                                  ),
                              ],
                            );
                          },
                        ),
                        if (sent)
                          TextButton(
                            onPressed: () => setState(() => sent = false),
                            child: const Text('غيّر رقم الموبايل'),
                          ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    ),
  );
}

class CustomerProfileCompletion extends StatefulWidget {
  const CustomerProfileCompletion({
    required this.gateway,
    required this.auth,
    super.key,
  });
  final CustomerGateway gateway;
  final CustomerAuthController auth;
  @override
  State<CustomerProfileCompletion> createState() =>
      _CustomerProfileCompletionState();
}

class _CustomerProfileCompletionState extends State<CustomerProfileCompletion> {
  final name = TextEditingController();
  bool saving = false;
  @override
  void dispose() {
    name.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 420),
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  'كمل بياناتك',
                  style: Theme.of(context).textTheme.headlineSmall,
                ),
                const SizedBox(height: 16),
                TextField(
                  controller: name,
                  textCapitalization: TextCapitalization.words,
                  decoration: const InputDecoration(labelText: 'الاسم بالكامل'),
                ),
                const SizedBox(height: 16),
                FilledButton(
                  onPressed: saving
                      ? null
                      : () async {
                          if (name.text.trim().length < 2) return;
                          setState(() => saving = true);
                          try {
                            await widget.gateway.saveProfile(name.text.trim());
                            await widget.auth.synchronizeCurrentUser();
                          } finally {
                            if (mounted) setState(() => saving = false);
                          }
                        },
                  child: Text(saving ? 'جاري الحفظ...' : 'حفظ والمتابعة'),
                ),
              ],
            ),
          ),
        ),
      ),
    ),
  );
}

class AccountUnavailable extends StatelessWidget {
  const AccountUnavailable({required this.message, super.key});
  final String message;
  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Text(
            message,
            style: Theme.of(context).textTheme.headlineSmall,
          ),
        ),
      ),
    ),
  );
}

class CustomerShell extends StatefulWidget {
  const CustomerShell({
    required this.gateway,
    required this.onLogout,
    super.key,
  });
  final CustomerGateway gateway;
  final Future<void> Function() onLogout;
  @override
  State<CustomerShell> createState() => _CustomerShellState();
}

class _CustomerShellState extends State<CustomerShell> {
  int index = 0;
  @override
  Widget build(BuildContext context) {
    final pages = [
      CustomerHome(
        gateway: widget.gateway,
        onCreate: () => Navigator.push(
          context,
          MaterialPageRoute<void>(
            builder: (_) => OrderBuilder(gateway: widget.gateway),
          ),
        ),
      ),
      OrdersPage(gateway: widget.gateway),
      AddressesPage(gateway: widget.gateway, selectable: false),
      ProfilePage(gateway: widget.gateway, onLogout: widget.onLogout),
    ];
    return Scaffold(
      body: AnimatedSwitcher(
        duration: const Duration(milliseconds: 240),
        child: KeyedSubtree(key: ValueKey(index), child: pages[index]),
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: index,
        onDestinationSelected: (value) => setState(() => index = value),
        destinations: const [
          NavigationDestination(
            icon: Icon(Icons.home_outlined),
            selectedIcon: Icon(Icons.home),
            label: 'الرئيسية',
          ),
          NavigationDestination(
            icon: Icon(Icons.receipt_long_outlined),
            label: 'طلباتي',
          ),
          NavigationDestination(
            icon: Icon(Icons.location_on_outlined),
            label: 'العناوين',
          ),
          NavigationDestination(
            icon: Icon(Icons.person_outline),
            label: 'حسابي',
          ),
        ],
      ),
    );
  }
}

class CustomerHome extends StatelessWidget {
  const CustomerHome({
    required this.gateway,
    required this.onCreate,
    super.key,
  });
  final CustomerGateway gateway;
  final VoidCallback onCreate;
  @override
  Widget build(BuildContext context) => AppPage(
    child: ListView(
      padding: const EdgeInsets.all(20),
      children: [
        const Text('أهلا بيك', style: TextStyle(color: AppColors.muted)),
        const SizedBox(height: 4),
        Text(
          'خلص مشاويرك في طلب واحد',
          style: Theme.of(context).textTheme.headlineMedium,
        ),
        const SizedBox(height: 8),
        const Text('ضيف لحد 3 مشاوير وخلي مندوب واحد يخلصهم بالترتيب'),
        const SizedBox(height: 20),
        FilledButton.icon(
          onPressed: onCreate,
          icon: const Icon(Icons.add_road),
          label: const Text('اعمل طلب جديد'),
        ),
        const SizedBox(height: 24),
        const SectionTitle('عايز تخلص إيه؟'),
        const SizedBox(height: 12),
        GridView.count(
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          crossAxisCount: 2,
          childAspectRatio: 1.7,
          mainAxisSpacing: 10,
          crossAxisSpacing: 10,
          children: ArabicLabels.taskType.values
              .map(
                (label) => Card(
                  child: Center(
                    child: Padding(
                      padding: const EdgeInsets.all(8),
                      child: Text(
                        label,
                        textAlign: TextAlign.center,
                        style: const TextStyle(fontWeight: FontWeight.w700),
                      ),
                    ),
                  ),
                ),
              )
              .toList(),
        ),
        const SizedBox(height: 24),
        SectionTitle(
          'آخر الطلبات',
          action: TextButton(onPressed: () {}, child: const Text('عرض الكل')),
        ),
        const SizedBox(height: 8),
        FutureBuilder<Map<String, dynamic>>(
          future: gateway.orders(),
          builder: (_, snap) {
            if (snap.connectionState != ConnectionState.done) {
              return const SizedBox(
                height: 90,
                child: LinearProgressIndicator(),
              );
            }
            final items = List<Map<String, dynamic>>.from(
              snap.data?['items'] as List? ?? [],
            );
            if (items.isEmpty) {
              return const Card(
                child: Padding(
                  padding: EdgeInsets.all(18),
                  child: Text('لسه معملتش طلبات. أول مشوار يبدأ من هنا.'),
                ),
              );
            }
            return Column(
              children: items
                  .take(2)
                  .map((item) => OrderCard(order: item))
                  .toList(),
            );
          },
        ),
      ],
    ),
  );
}

class OrderCard extends StatelessWidget {
  const OrderCard({required this.order, this.onTap, super.key});
  final Map<String, dynamic> order;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) => Card(
    child: ListTile(
      onTap: onTap,
      leading: const CircleAvatar(child: Icon(Icons.route)),
      title: Text('${(order['stops'] as List?)?.length ?? 0} مشاوير'),
      subtitle: Text(
        order['deliveryFormattedAddress']?.toString() ?? 'عنوان التوصيل',
      ),
      trailing: StatusChip(
        ArabicLabels.status(order['status']?.toString() ?? 'DRAFT'),
      ),
    ),
  );
}

class AddressesPage extends StatefulWidget {
  const AddressesPage({
    required this.gateway,
    required this.selectable,
    super.key,
  });
  final CustomerGateway gateway;
  final bool selectable;
  @override
  State<AddressesPage> createState() => _AddressesPageState();
}

class _AddressesPageState extends State<AddressesPage> {
  late Future<List<Map<String, dynamic>>> future = widget.gateway.addresses();
  void reload() => setState(() => future = widget.gateway.addresses());
  Future<void> edit([Map<String, dynamic>? current]) async {
    final label = TextEditingController(text: current?['label']?.toString());
    final address = TextEditingController(
      text: current?['formattedAddress']?.toString(),
    );
    final lat = TextEditingController(
      text: current?['latitude']?.toString() ?? '30.0444',
    );
    final lng = TextEditingController(
      text: current?['longitude']?.toString() ?? '31.2357',
    );
    final value = await showModalBottomSheet<Map<String, dynamic>>(
      context: context,
      isScrollControlled: true,
      builder: (context) => Padding(
        padding: EdgeInsets.fromLTRB(
          20,
          20,
          20,
          MediaQuery.viewInsetsOf(context).bottom + 20,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              current == null ? 'ضيف عنوان' : 'عدل العنوان',
              style: Theme.of(context).textTheme.titleLarge,
            ),
            const SizedBox(height: 16),
            TextField(
              controller: label,
              decoration: const InputDecoration(labelText: 'اسم العنوان'),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: address,
              decoration: const InputDecoration(labelText: 'العنوان بالتفصيل'),
            ),
            if (AppEnvironment.developmentTools)
              ExpansionTile(
                title: const Text('إحداثيات للتجربة المحلية فقط'),
                children: [
                  TextField(
                    controller: lat,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(labelText: 'خط العرض'),
                  ),
                  const SizedBox(height: 8),
                  TextField(
                    controller: lng,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(labelText: 'خط الطول'),
                  ),
                ],
              ),
            const SizedBox(height: 16),
            FilledButton(
              onPressed: () => Navigator.pop(context, {
                'label': label.text,
                'formattedAddress': address.text,
                'latitude': double.tryParse(lat.text),
                'longitude': double.tryParse(lng.text),
              }),
              child: const Text('حفظ العنوان'),
            ),
          ],
        ),
      ),
    );
    if (value != null) {
      await widget.gateway.saveAddress(value, current?['id']?.toString());
      reload();
    }
  }

  @override
  Widget build(BuildContext context) => AppPage(
    title: widget.selectable ? 'اختار عنوان التوصيل' : null,
    actions: [
      IconButton(
        onPressed: () => edit(),
        icon: const Icon(Icons.add),
        tooltip: 'ضيف عنوان',
      ),
    ],
    child: FutureBuilder<List<Map<String, dynamic>>>(
      future: future,
      builder: (_, snap) {
        if (snap.connectionState != ConnectionState.done) {
          return const LoadingList();
        }
        if (snap.hasError) {
          return ErrorPanel(message: arabicError(snap.error!), onRetry: reload);
        }
        final values = snap.data!;
        if (values.isEmpty) {
          return EmptyPanel(
            title: 'مفيش عناوين محفوظة',
            message: 'ضيف عنوان علشان تعمل طلب أسرع',
            action: FilledButton(
              onPressed: () => edit(),
              child: const Text('ضيف عنوان'),
            ),
          );
        }
        return RefreshIndicator(
          onRefresh: () async => reload(),
          child: ListView.builder(
            padding: const EdgeInsets.all(16),
            itemCount: values.length,
            itemBuilder: (_, i) {
              final item = values[i];
              return Card(
                child: ListTile(
                  onTap: widget.selectable
                      ? () => Navigator.pop(context, item)
                      : null,
                  leading: const Icon(Icons.location_on_outlined),
                  title: Text(item['label'].toString()),
                  subtitle: Text(item['formattedAddress'].toString()),
                  trailing: widget.selectable
                      ? const Icon(Icons.chevron_left)
                      : PopupMenuButton<String>(
                          onSelected: (value) async {
                            if (value == 'edit') {
                              await edit(item);
                            } else if (value == 'delete') {
                              final confirmed = await showDialog<bool>(
                                context: context,
                                builder: (context) => AlertDialog(
                                  title: const Text('تحذف العنوان؟'),
                                  content: const Text(
                                    'العنوان هيتشال من عناوينك المحفوظة.',
                                  ),
                                  actions: [
                                    TextButton(
                                      onPressed: () =>
                                          Navigator.pop(context, false),
                                      child: const Text('رجوع'),
                                    ),
                                    FilledButton(
                                      onPressed: () =>
                                          Navigator.pop(context, true),
                                      child: const Text('احذف'),
                                    ),
                                  ],
                                ),
                              );
                              if (confirmed == true) {
                                await widget.gateway.deleteAddress(
                                  item['id'].toString(),
                                );
                                reload();
                              }
                            }
                          },
                          itemBuilder: (_) => const [
                            PopupMenuItem(value: 'edit', child: Text('تعديل')),
                            PopupMenuItem(value: 'delete', child: Text('حذف')),
                          ],
                        ),
                ),
              );
            },
          ),
        );
      },
    ),
  );
}

class StopDraft {
  StopDraft({required this.sequence});
  int sequence;
  String taskType = 'PURCHASE',
      title = '',
      address = 'ميدان التحرير، القاهرة',
      instructions = '';
  double latitude = 30.0444, longitude = 31.2357, purchase = 0;
  final items = <ItemDraft>[];
  Map<String, dynamic> json() => {
    'sequence': sequence,
    'taskType': taskType,
    'title': title,
    'formattedAddress': address,
    'latitude': latitude,
    'longitude': longitude,
    if (instructions.isNotEmpty) 'customerInstructions': instructions,
    if (taskType == 'PURCHASE') 'estimatedPurchaseAmount': purchase,
    if (items.isNotEmpty) 'items': items.map((item) => item.json()).toList(),
  };
}

class ItemDraft {
  String name = '';
  double quantity = 1;
  String notes = '';
  String substitutionPolicy = 'CONTACT_CUSTOMER';
  Map<String, dynamic> json() => {
    'name': name,
    'quantity': quantity,
    if (notes.isNotEmpty) 'notes': notes,
    'substitutionPolicy': substitutionPolicy,
  };
}

class OrderBuilder extends StatefulWidget {
  const OrderBuilder({required this.gateway, super.key});
  final CustomerGateway gateway;
  @override
  State<OrderBuilder> createState() => _OrderBuilderState();
}

class _OrderBuilderState extends State<OrderBuilder> {
  final stops = [StopDraft(sequence: 1)];
  Map<String, dynamic>? delivery;
  bool loading = false;
  String? error;
  void normalize() {
    for (var i = 0; i < stops.length; i++) {
      stops[i].sequence = i + 1;
    }
  }

  Future<void> submit() async {
    if (delivery == null || stops.any((s) => s.title.trim().isEmpty)) {
      setState(() => error = 'كمل عنوان التوصيل واسم كل مشوار');
      return;
    }
    setState(() {
      loading = true;
      error = null;
    });
    try {
      final order = await widget.gateway.createOrder({
        'deliveryAddressId': delivery!['id'],
        'stops': stops.map((s) => s.json()).toList(),
      });
      final quote = await widget.gateway.quote(order['id'].toString());
      if (mounted) {
        Navigator.pushReplacement(
          context,
          MaterialPageRoute<void>(
            builder: (_) =>
                QuotePage(gateway: widget.gateway, order: order, quote: quote),
          ),
        );
      }
    } catch (e) {
      setState(() => error = arabicError(e));
    }
    if (mounted) setState(() => loading = false);
  }

  @override
  Widget build(BuildContext context) => AppPage(
    title: 'طلب جديد',
    child: Column(
      children: [
        Expanded(
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              const SectionTitle('1. مكان التوصيل'),
              const SizedBox(height: 8),
              Card(
                child: ListTile(
                  onTap: () async {
                    final selected = await Navigator.push<Map<String, dynamic>>(
                      context,
                      MaterialPageRoute(
                        builder: (_) => AddressesPage(
                          gateway: widget.gateway,
                          selectable: true,
                        ),
                      ),
                    );
                    if (selected != null) setState(() => delivery = selected);
                  },
                  leading: const Icon(Icons.home_outlined),
                  title: Text(
                    delivery?['label']?.toString() ?? 'اختار عنوان التوصيل',
                  ),
                  subtitle: delivery == null
                      ? const Text('من عناوينك المحفوظة')
                      : Text(delivery!['formattedAddress'].toString()),
                  trailing: const Icon(Icons.chevron_left),
                ),
              ),
              const SizedBox(height: 18),
              const SectionTitle('2. المشاوير'),
              const SizedBox(height: 8),
              ...stops.asMap().entries.map(
                (entry) => StopEditor(
                  key: ValueKey(entry.value),
                  stop: entry.value,
                  number: entry.key + 1,
                  onRemove: stops.length == 1
                      ? null
                      : () => setState(() {
                          stops.removeAt(entry.key);
                          normalize();
                        }),
                  onMove: entry.key == 0
                      ? null
                      : () => setState(() {
                          final value = stops.removeAt(entry.key);
                          stops.insert(entry.key - 1, value);
                          normalize();
                        }),
                ),
              ),
              if (stops.length < 3)
                OutlinedButton.icon(
                  onPressed: () => setState(
                    () => stops.add(StopDraft(sequence: stops.length + 1)),
                  ),
                  icon: const Icon(Icons.add),
                  label: const Text('ضيف محطة كمان'),
                ),
              if (error != null)
                Padding(
                  padding: const EdgeInsets.all(8),
                  child: Text(
                    error!,
                    style: const TextStyle(color: AppColors.error),
                  ),
                ),
            ],
          ),
        ),
        SafeArea(
          top: false,
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: FilledButton(
              onPressed: loading ? null : submit,
              child: Text(loading ? 'جاري حساب التكلفة...' : 'احسب التكلفة'),
            ),
          ),
        ),
      ],
    ),
  );
}

class StopEditor extends StatefulWidget {
  const StopEditor({
    required this.stop,
    required this.number,
    this.onRemove,
    this.onMove,
    super.key,
  });
  final StopDraft stop;
  final int number;
  final VoidCallback? onRemove;
  final VoidCallback? onMove;
  @override
  State<StopEditor> createState() => _StopEditorState();
}

class _StopEditorState extends State<StopEditor> {
  bool expanded = true;
  @override
  Widget build(BuildContext context) => AnimatedSize(
    duration: const Duration(milliseconds: 260),
    child: Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          children: [
            ListTile(
              contentPadding: EdgeInsets.zero,
              leading: CircleAvatar(child: Text('${widget.number}')),
              title: Text(
                widget.stop.title.isEmpty
                    ? 'مشوار ${widget.number}'
                    : widget.stop.title,
              ),
              onTap: () => setState(() => expanded = !expanded),
              trailing: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  if (widget.onMove != null)
                    IconButton(
                      onPressed: widget.onMove,
                      icon: const Icon(Icons.arrow_upward),
                      tooltip: 'حرك لفوق',
                    ),
                  if (widget.onRemove != null)
                    IconButton(
                      onPressed: widget.onRemove,
                      icon: const Icon(Icons.delete_outline),
                      tooltip: 'احذف المشوار',
                    ),
                  Icon(expanded ? Icons.expand_less : Icons.expand_more),
                ],
              ),
            ),
            if (expanded) ...[
              DropdownButtonFormField<String>(
                initialValue: widget.stop.taskType,
                decoration: const InputDecoration(labelText: 'نوع المشوار'),
                items: ArabicLabels.taskType.entries
                    .map(
                      (e) =>
                          DropdownMenuItem(value: e.key, child: Text(e.value)),
                    )
                    .toList(),
                onChanged: (value) =>
                    setState(() => widget.stop.taskType = value!),
              ),
              const SizedBox(height: 10),
              TextFormField(
                initialValue: widget.stop.title,
                onChanged: (v) => widget.stop.title = v,
                decoration: const InputDecoration(labelText: 'اسم المشوار'),
              ),
              const SizedBox(height: 10),
              TextFormField(
                initialValue: widget.stop.address,
                onChanged: (v) => widget.stop.address = v,
                decoration: const InputDecoration(labelText: 'العنوان'),
              ),
              const SizedBox(height: 10),
              TextFormField(
                initialValue: widget.stop.instructions,
                onChanged: (v) => widget.stop.instructions = v,
                decoration: const InputDecoration(labelText: 'تعليمات للمندوب'),
              ),
              if (widget.stop.taskType == 'PURCHASE') ...[
                const SizedBox(height: 10),
                TextFormField(
                  initialValue: '${widget.stop.purchase}',
                  keyboardType: TextInputType.number,
                  onChanged: (v) =>
                      widget.stop.purchase = double.tryParse(v) ?? 0,
                  decoration: const InputDecoration(
                    labelText: 'مبلغ المشتريات المتوقع',
                  ),
                ),
                const SizedBox(height: 12),
                ...widget.stop.items.asMap().entries.map(
                  (entry) => Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: Column(
                      children: [
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Expanded(
                              flex: 2,
                              child: TextFormField(
                                initialValue: entry.value.name,
                                onChanged: (value) => entry.value.name = value,
                                decoration: InputDecoration(
                                  labelText: 'الصنف ${entry.key + 1}',
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: TextFormField(
                                initialValue: '${entry.value.quantity}',
                                keyboardType: TextInputType.number,
                                onChanged: (value) => entry.value.quantity =
                                    double.tryParse(value) ?? 1,
                                decoration: const InputDecoration(
                                  labelText: 'الكمية',
                                ),
                              ),
                            ),
                            IconButton(
                              onPressed: () => setState(
                                () => widget.stop.items.removeAt(entry.key),
                              ),
                              icon: const Icon(Icons.close),
                              tooltip: 'احذف الصنف',
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        TextFormField(
                          initialValue: entry.value.notes,
                          onChanged: (value) => entry.value.notes = value,
                          decoration: const InputDecoration(
                            labelText: 'ملاحظات الصنف',
                          ),
                        ),
                        const SizedBox(height: 8),
                        DropdownButtonFormField<String>(
                          initialValue: entry.value.substitutionPolicy,
                          decoration: const InputDecoration(
                            labelText: 'لو الصنف مش موجود',
                          ),
                          items: const [
                            DropdownMenuItem(
                              value: 'CONTACT_CUSTOMER',
                              child: Text('كلمني الأول'),
                            ),
                            DropdownMenuItem(
                              value: 'BEST_MATCH',
                              child: Text('هات أقرب بديل'),
                            ),
                            DropdownMenuItem(
                              value: 'NO_SUBSTITUTION',
                              child: Text('متحطش بديل'),
                            ),
                          ],
                          onChanged: (value) =>
                              entry.value.substitutionPolicy = value!,
                        ),
                      ],
                    ),
                  ),
                ),
                TextButton.icon(
                  onPressed: () =>
                      setState(() => widget.stop.items.add(ItemDraft())),
                  icon: const Icon(Icons.add),
                  label: const Text('ضيف صنف'),
                ),
              ],
            ],
          ],
        ),
      ),
    ),
  );
}

class QuotePage extends StatefulWidget {
  const QuotePage({
    required this.gateway,
    required this.order,
    required this.quote,
    super.key,
  });
  final CustomerGateway gateway;
  final Map<String, dynamic> order;
  final Map<String, dynamic> quote;
  @override
  State<QuotePage> createState() => _QuotePageState();
}

class _QuotePageState extends State<QuotePage> {
  String? paymentState;
  String? error;
  bool loading = false;
  bool get expired =>
      DateTime.tryParse(
        widget.quote['expiresAt']?.toString() ?? '',
      )?.isBefore(DateTime.now()) ??
      true;
  Future<void> pay([String scenario = 'SUCCESS']) async {
    setState(() {
      loading = true;
      error = null;
    });
    try {
      await widget.gateway.confirmQuote(widget.order['id'].toString());
      await widget.gateway.createPayment(widget.order['id'].toString());
      final result = await widget.gateway.simulate(
        widget.order['id'].toString(),
        scenario,
      );
      setState(() => paymentState = result['status']?.toString());
    } catch (e) {
      setState(() => error = arabicError(e));
    }
    setState(() => loading = false);
  }

  @override
  Widget build(BuildContext context) => AppPage(
    title: 'التكلفة والتأكيد',
    child: ListView(
      padding: const EdgeInsets.all(20),
      children: [
        Text(
          expired ? 'العرض انتهى' : 'العرض متاح لفترة محدودة',
          style: Theme.of(context).textTheme.titleLarge,
        ),
        const SizedBox(height: 16),
        _price('تكلفة الخدمة', widget.quote['serviceSubtotal']),
        _price(
          'مبلغ المشتريات المتوقع',
          widget.quote['estimatedPurchaseReserve'],
        ),
        const Divider(),
        _price('الاجمالي المطلوب', widget.quote['amountDue'], strong: true),
        const SizedBox(height: 12),
        Text(
          'المسافة تقديرية حاليا: ${ArabicFormat.distance(num.tryParse(widget.quote['distanceMeters']?.toString() ?? '') ?? 0)}',
          style: const TextStyle(color: AppColors.muted),
        ),
        if (expired)
          Padding(
            padding: const EdgeInsets.only(top: 16),
            child: OutlinedButton(
              onPressed: () {},
              child: const Text('احسب تكلفة جديدة'),
            ),
          ),
        if (!expired)
          Padding(
            padding: const EdgeInsets.only(top: 20),
            child: FilledButton(
              onPressed: loading ? null : () => pay(),
              child: Text(loading ? 'جاري التأكيد...' : 'أكد وادفع'),
            ),
          ),
        if (AppEnvironment.developmentTools)
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Text(
                    'محاكاة الدفع للتطوير فقط',
                    style: TextStyle(fontWeight: FontWeight.w700),
                  ),
                  const Text('دي مش وسيلة دفع حقيقية ومش بنطلب بيانات كارت.'),
                  Wrap(
                    spacing: 8,
                    children: [
                      TextButton(
                        onPressed: () => pay('SUCCESS'),
                        child: const Text('نجاح'),
                      ),
                      TextButton(
                        onPressed: () => pay('FAILURE'),
                        child: const Text('فشل'),
                      ),
                      TextButton(
                        onPressed: () => pay('PROCESSING'),
                        child: const Text('جاري المعالجة'),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        if (paymentState == 'SUCCEEDED')
          const Card(
            child: Padding(
              padding: EdgeInsets.all(18),
              child: Row(
                children: [
                  Icon(Icons.check_circle, color: AppColors.success),
                  SizedBox(width: 10),
                  Expanded(child: Text('تم الدفع، وجاري البحث عن مندوب')),
                ],
              ),
            ),
          ),
        if (error != null)
          Text(error!, style: const TextStyle(color: AppColors.error)),
      ],
    ),
  );
  Widget _price(String label, Object? value, {bool strong = false}) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 8),
    child: Row(
      children: [
        Expanded(
          child: Text(
            label,
            style: strong ? const TextStyle(fontWeight: FontWeight.w800) : null,
          ),
        ),
        Text(
          ArabicFormat.money(num.tryParse(value?.toString() ?? '') ?? 0),
          style: TextStyle(
            fontWeight: strong ? FontWeight.w800 : FontWeight.w600,
          ),
        ),
      ],
    ),
  );
}

class OrdersPage extends StatefulWidget {
  const OrdersPage({required this.gateway, super.key});
  final CustomerGateway gateway;
  @override
  State<OrdersPage> createState() => _OrdersPageState();
}

class _OrdersPageState extends State<OrdersPage> {
  String? filter;
  late Future<Map<String, dynamic>> future = widget.gateway.orders();
  void load() => setState(() => future = widget.gateway.orders(filter));
  @override
  Widget build(BuildContext context) => AppPage(
    child: Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 18, 16, 8),
          child: Row(
            children: [
              Expanded(
                child: Text(
                  'طلباتي',
                  style: Theme.of(context).textTheme.headlineMedium,
                ),
              ),
              PopupMenuButton<String?>(
                onSelected: (v) {
                  filter = v;
                  load();
                },
                itemBuilder: (_) => const [
                  PopupMenuItem(value: null, child: Text('كل الطلبات')),
                  PopupMenuItem(
                    value: 'SEARCHING_FOR_RUNNER',
                    child: Text('جاري البحث'),
                  ),
                  PopupMenuItem(value: 'ASSIGNED', child: Text('تم الإسناد')),
                ],
              ),
            ],
          ),
        ),
        Expanded(
          child: FutureBuilder<Map<String, dynamic>>(
            future: future,
            builder: (_, snap) {
              if (snap.connectionState != ConnectionState.done) {
                return const LoadingList();
              }
              if (snap.hasError) {
                return ErrorPanel(
                  message: arabicError(snap.error!),
                  onRetry: load,
                );
              }
              final items = List<Map<String, dynamic>>.from(
                snap.data?['items'] as List? ?? [],
              );
              if (items.isEmpty) {
                return const EmptyPanel(
                  title: 'مفيش طلبات هنا',
                  message: 'طلباتك الجديدة هتظهر أول ما تعملها',
                );
              }
              return RefreshIndicator(
                onRefresh: () async => load(),
                child: ListView.builder(
                  padding: const EdgeInsets.all(16),
                  itemCount: items.length,
                  itemBuilder: (_, i) => OrderCard(
                    order: items[i],
                    onTap: () => Navigator.push(
                      context,
                      MaterialPageRoute<void>(
                        builder: (_) => OrderDetails(
                          gateway: widget.gateway,
                          id: items[i]['id'].toString(),
                        ),
                      ),
                    ),
                  ),
                ),
              );
            },
          ),
        ),
      ],
    ),
  );
}

class OrderDetails extends StatefulWidget {
  const OrderDetails({required this.gateway, required this.id, super.key});
  final CustomerGateway gateway;
  final String id;
  @override
  State<OrderDetails> createState() => _OrderDetailsState();
}

class _OrderDetailsState extends State<OrderDetails> {
  Map<String, dynamic>? order;
  Timer? timer;
  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    final value = await widget.gateway.order(widget.id);
    if (!mounted) return;
    setState(() => order = value);
    final active = [
      'PAYMENT_CONFIRMED',
      'SEARCHING_FOR_RUNNER',
    ].contains(value['status']);
    timer?.cancel();
    if (active) timer = Timer(const Duration(seconds: 8), load);
  }

  @override
  void dispose() {
    timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AppPage(
    title: 'تفاصيل الطلب',
    child: order == null
        ? const LoadingList()
        : ListView(
            padding: const EdgeInsets.all(20),
            children: [
              StatusChip(ArabicLabels.status(order!['status'].toString())),
              const SizedBox(height: 16),
              if (order!['status'] == 'SEARCHING_FOR_RUNNER')
                const Text('جاري البحث عن مندوب مناسب قريب منك'),
              if (order!['status'] == 'ASSIGNED')
                const Text('تم اسناد مندوب للطلب'),
              const SizedBox(height: 18),
              const SectionTitle('المشاوير'),
              ...List<Map<String, dynamic>>.from(
                order!['stops'] as List? ?? [],
              ).map(
                (stop) => Card(
                  child: ListTile(
                    leading: CircleAvatar(child: Text('${stop['sequence']}')),
                    title: Text(stop['title'].toString()),
                    subtitle: Text(
                      '${ArabicLabels.task(stop['taskType'].toString())}\n${stop['formattedAddress']}',
                    ),
                  ),
                ),
              ),
              if ([
                'DRAFT',
                'QUOTED',
                'AWAITING_PAYMENT',
              ].contains(order!['status']))
                OutlinedButton(
                  onPressed: () async {
                    final confirmed = await showDialog<bool>(
                      context: context,
                      builder: (context) => AlertDialog(
                        title: const Text('تلغي الطلب؟'),
                        content: const Text('لو كملت، الطلب مش هيتنفذ.'),
                        actions: [
                          TextButton(
                            onPressed: () => Navigator.pop(context, false),
                            child: const Text('رجوع'),
                          ),
                          FilledButton(
                            onPressed: () => Navigator.pop(context, true),
                            child: const Text('الغِ الطلب'),
                          ),
                        ],
                      ),
                    );
                    if (confirmed == true) {
                      await widget.gateway.cancelOrder(widget.id);
                      await load();
                    }
                  },
                  child: const Text('إلغاء الطلب'),
                ),
            ],
          ),
  );
}

class ProfilePage extends StatefulWidget {
  const ProfilePage({required this.gateway, required this.onLogout, super.key});
  final CustomerGateway gateway;
  final Future<void> Function() onLogout;
  @override
  State<ProfilePage> createState() => _ProfilePageState();
}

class _ProfilePageState extends State<ProfilePage> {
  late Future<Map<String, dynamic>> future = widget.gateway.profile();
  Future<void> edit(Map<String, dynamic> profile) async {
    final controller = TextEditingController(
      text: profile['fullName']?.toString(),
    );
    final name = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      builder: (context) => Padding(
        padding: EdgeInsets.fromLTRB(
          20,
          20,
          20,
          MediaQuery.viewInsetsOf(context).bottom + 20,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text('عدل بياناتك', style: Theme.of(context).textTheme.titleLarge),
            const SizedBox(height: 16),
            TextField(
              controller: controller,
              decoration: const InputDecoration(labelText: 'الاسم بالكامل'),
            ),
            const SizedBox(height: 16),
            FilledButton(
              onPressed: () => Navigator.pop(context, controller.text),
              child: const Text('حفظ'),
            ),
          ],
        ),
      ),
    );
    if (name != null && name.trim().length >= 2) {
      await widget.gateway.saveProfile(name);
      setState(() => future = widget.gateway.profile());
    }
  }

  @override
  Widget build(BuildContext context) => AppPage(
    child: FutureBuilder<Map<String, dynamic>>(
      future: future,
      builder: (_, snap) {
        if (!snap.hasData) return const LoadingList();
        final profile = snap.data!;
        return ListView(
          padding: const EdgeInsets.all(20),
          children: [
            Text('حسابي', style: Theme.of(context).textTheme.headlineMedium),
            const SizedBox(height: 18),
            Card(
              child: ListTile(
                onTap: () => edit(profile),
                leading: const CircleAvatar(child: Icon(Icons.person)),
                title: Text(profile['fullName']?.toString() ?? 'الاسم'),
                subtitle: Text(
                  '${profile['phone'] ?? ''}\nرقم الموبايل للعرض بس',
                ),
                trailing: const Icon(Icons.edit_outlined),
              ),
            ),
            Card(
              child: ListTile(
                leading: const Icon(Icons.two_wheeler_outlined),
                title: const Text('قدم كمندوب'),
                subtitle: const Text('تابع الطلب أو عدل بياناتك'),
                onTap: () => Navigator.push(
                  context,
                  MaterialPageRoute<void>(
                    builder: (_) =>
                        RunnerApplicationPage(gateway: widget.gateway),
                  ),
                ),
              ),
            ),
            const SizedBox(height: 20),
            OutlinedButton(
              onPressed: () async {
                await widget.onLogout();
              },
              child: const Text('تسجيل الخروج'),
            ),
          ],
        );
      },
    ),
  );
}

class RunnerApplicationPage extends StatefulWidget {
  const RunnerApplicationPage({required this.gateway, super.key});
  final CustomerGateway gateway;
  @override
  State<RunnerApplicationPage> createState() => _RunnerApplicationPageState();
}

class _RunnerApplicationPageState extends State<RunnerApplicationPage> {
  Object? data;
  Object? error;
  final name = TextEditingController(), plate = TextEditingController();
  @override
  void initState() {
    super.initState();
    widget.gateway
        .application()
        .then((v) => setState(() => data = v))
        .catchError((Object e) => setState(() => error = e));
  }

  @override
  Widget build(BuildContext context) => AppPage(
    title: 'التقديم كمندوب',
    child: ListView(
      padding: const EdgeInsets.all(20),
      children: [
        if (data is Map) ...[
          StatusChip(
            ({
                  'PENDING': 'طلبك تحت المراجعة',
                  'APPROVED': 'حسابك معتمد',
                  'REJECTED': 'الطلب محتاج تعديل',
                  'SUSPENDED': 'الحساب موقوف',
                })[(data as Map)['approvalStatus']] ??
                'تحت المراجعة',
          ),
          if ((data as Map)['reviewReason'] != null)
            Padding(
              padding: const EdgeInsets.only(top: 12),
              child: Text('سبب المراجعة: ${(data as Map)['reviewReason']}'),
            ),
        ] else ...[
          const Text('اكتب بياناتك الأساسية وهنراجع طلبك'),
          const SizedBox(height: 16),
          TextField(
            controller: name,
            decoration: const InputDecoration(labelText: 'الاسم بالكامل'),
          ),
          const SizedBox(height: 10),
          TextField(
            controller: plate,
            decoration: const InputDecoration(labelText: 'رقم المركبة'),
          ),
          const SizedBox(height: 16),
          FilledButton(
            onPressed: () async {
              await widget.gateway.applyRunner({
                'fullName': name.text,
                'vehicleType': 'MOTORCYCLE',
                'plateNumber': plate.text,
              });
              if (!context.mounted) return;
              Navigator.pop(context);
            },
            child: const Text('ابعت طلب التقديم'),
          ),
        ],
      ],
    ),
  );
}
