'use client';

import { useCallback, useEffect, useState } from 'react';

import { api, developmentLogin, developmentTools, hasSession, logout } from '../lib/api';
import { ar, arabicError, dispatchFilters, pricingValuesAreValid, statusLabel } from '../lib/ar';

type Page = 'overview' | 'runners' | 'pricing' | 'dispatch';
type Row = Record<string, unknown>;

export default function HomePage() {
  const [session, setSession] = useState<boolean | null>(null);
  const [page, setPage] = useState<Page>('overview');
  useEffect(() => setSession(hasSession()), []);
  if (session === null)
    return (
      <main className="center">
        <div className="spinner" />
      </main>
    );
  if (!session) {
    return (
      <main className="center">
        <section className="login-card">
          <div className="brand-mark">م</div>
          <h1>{ar.login.title}</h1>
          <p>{developmentTools ? ar.login.body : 'سجل الدخول بحساب الإدارة المعتمد.'}</p>
          {developmentTools && (
            <button
              className="primary"
              onClick={() => {
                void developmentLogin().then(() => setSession(true));
              }}
            >
              {ar.login.action}
            </button>
          )}
        </section>
      </main>
    );
  }
  return (
    <div className="dashboard">
      <aside>
        <div className="brand">
          <span className="brand-mark small">م</span>
          <strong>{ar.product}</strong>
        </div>
        <nav>
          {(
            [
              ['overview', 'dashboard', ar.nav.overview],
              ['runners', 'two_wheeler', ar.nav.runners],
              ['pricing', 'payments', ar.nav.pricing],
              ['dispatch', 'route', ar.nav.dispatch],
            ] as const
          ).map(([key, icon, label]) => (
            <button key={key} className={page === key ? 'active' : ''} onClick={() => setPage(key)}>
              <span className="material-symbols">{icon}</span>
              {label}
            </button>
          ))}
        </nav>
        <button
          className="logout"
          onClick={() => {
            logout();
            setSession(false);
          }}
        >
          {ar.nav.logout}
        </button>
      </aside>
      <main className="content">
        <header>
          <div>
            <small>لوحة التشغيل</small>
            <h1>{ar.nav[page]}</h1>
          </div>
          <span className="user">مسؤول التطوير</span>
        </header>
        {page === 'overview' && <Overview onNavigate={setPage} />}
        {page === 'runners' && <RunnerApplications />}
        {page === 'pricing' && <Pricing />}
        {page === 'dispatch' && <Dispatch />}
      </main>
    </div>
  );
}

function useLoad<T>(loader: () => Promise<T>, dependencies: readonly unknown[] = []) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    try {
      setData(await loader());
    } catch (reason) {
      setError(arabicError(reason));
    } finally {
      setLoading(false);
    }
  }, dependencies);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  return { data, error, loading, refresh };
}

function State({
  loading,
  error,
  retry,
  empty,
}: {
  loading: boolean;
  error?: string;
  retry: () => void;
  empty?: boolean;
}) {
  if (loading)
    return (
      <div className="state">
        <div className="spinner" />
        <p>جاري تحميل البيانات...</p>
      </div>
    );
  if (error)
    return (
      <div className="state error">
        <p>{error}</p>
        <button onClick={retry}>حاول تاني</button>
      </div>
    );
  if (empty)
    return (
      <div className="state">
        <p>مفيش بيانات محتاجة تدخل دلوقتي</p>
      </div>
    );
  return null;
}

function Overview({ onNavigate }: { onNavigate: (page: Page) => void }) {
  const runners = useLoad(() => api<Row[]>('/admin/runner-applications?status=PENDING'));
  const searching = useLoad(() => api<Row[]>('/admin/dispatch/orders?status=SEARCHING'));
  const manual = useLoad(() => api<Row[]>('/admin/dispatch/orders?status=MANUAL_REVIEW'));
  const pricing = useLoad(() => api<Row[]>('/admin/pricing-rules'));
  const cards = [
    [ar.nav.runners, 'طلبات محتاجة مراجعة', runners.data?.length ?? 0, 'runners'],
    [ar.nav.dispatch, 'جاري البحث لها عن مندوب', searching.data?.length ?? 0, 'dispatch'],
    [ar.nav.dispatch, 'طلبات محتاجة تدخل يدوي', manual.data?.length ?? 0, 'dispatch'],
    [
      ar.nav.pricing,
      'قواعد تسعير مفعلة',
      pricing.data?.filter((item) => item.status === 'ACTIVE').length ?? 0,
      'pricing',
    ],
  ] as const;
  return (
    <>
      <div className="notice">الأرقام دي من القوائم التشغيلية الحالية، مش تقارير تحليلية.</div>
      <div className="stats">
        {cards.map(([title, label, count, target]) => (
          <button className="stat" key={label} onClick={() => onNavigate(target)}>
            <small>{title}</small>
            <strong>{count.toLocaleString('ar-EG')}</strong>
            <span>{label}</span>
          </button>
        ))}
      </div>
    </>
  );
}

function RunnerApplications() {
  const [filter, setFilter] = useState('PENDING');
  const list = useLoad(() => api<Row[]>(`/admin/runner-applications?status=${filter}`), [filter]);
  const [selected, setSelected] = useState<Row>();
  async function action(kind: 'approve' | 'reject' | 'suspend') {
    if (!selected) return;
    const reason =
      kind === 'approve'
        ? undefined
        : window.prompt(kind === 'reject' ? 'اكتب سبب الرفض' : 'اكتب سبب الإيقاف');
    if (kind !== 'approve' && (!reason || reason.trim().length < 5)) return;
    await api(`/admin/runner-applications/${String(selected.id)}/${kind}`, {
      method: 'POST',
      body: JSON.stringify(reason ? { reason } : {}),
    });
    setSelected(undefined);
    await list.refresh();
  }
  return (
    <section className="panel">
      <div className="toolbar">
        <div className="segments">
          {['PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED'].map((value) => (
            <button
              className={filter === value ? 'active' : ''}
              onClick={() => setFilter(value)}
              key={value}
            >
              {statusLabel[value]}
            </button>
          ))}
        </div>
      </div>
      <State
        loading={list.loading}
        error={list.error}
        retry={() => void list.refresh()}
        empty={list.data?.length === 0}
      />
      {list.data && list.data.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>الاسم</th>
                <th>المركبة</th>
                <th>الحالة</th>
                <th>تاريخ التقديم</th>
              </tr>
            </thead>
            <tbody>
              {list.data.map((item) => (
                <tr key={asText(item.id)} onClick={() => setSelected(item)}>
                  <td>{asText(item.fullName)}</td>
                  <td>{asText((item.vehicle as Row | undefined)?.type)}</td>
                  <td>
                    <Chip value={asText(item.approvalStatus)} />
                  </td>
                  <td>{formatDate(item.submittedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {selected && (
        <div className="drawer">
          <button className="close" onClick={() => setSelected(undefined)}>
            ×
          </button>
          <h2>{asText(selected.fullName)}</h2>
          <p>رقم المركبة: {asText((selected.vehicle as Row | undefined)?.plateNumber)}</p>
          <Chip value={asText(selected.approvalStatus)} />
          <div className="actions">
            <button className="primary" onClick={() => void action('approve')}>
              اعتماد
            </button>
            <button onClick={() => void action('reject')}>رفض</button>
            <button className="danger" onClick={() => void action('suspend')}>
              إيقاف
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

function Pricing() {
  const list = useLoad(() => api<Row[]>('/admin/pricing-rules'));
  const [form, setForm] = useState(false);
  async function create(formData: FormData) {
    const number = (key: string) => Number(formData.get(key));
    const values = {
      baseFee: number('baseFee'),
      perKilometerFee: number('perKilometerFee'),
      additionalStopFee: number('additionalStopFee'),
      shoppingServiceFee: number('shoppingServiceFee'),
      minimumCustomerTotal: number('minimumCustomerTotal'),
    };
    if (!pricingValuesAreValid(values)) throw new Error('Invalid pricing values');
    await api('/admin/pricing-rules', {
      method: 'POST',
      body: JSON.stringify({
        name: formData.get('name'),
        version: 1,
        currency: 'EGP',
        baseFee: values.baseFee,
        includedDistanceMeters: 2000,
        perKilometerFee: values.perKilometerFee,
        additionalStopFee: values.additionalStopFee,
        shoppingServiceFee: values.shoppingServiceFee,
        freeWaitingMinutes: 5,
        perWaitingMinuteFee: 2,
        routeDistanceMultiplier: 1,
        minimumCustomerTotal: values.minimumCustomerTotal,
        effectiveFrom: new Date().toISOString(),
      }),
    });
    setForm(false);
    await list.refresh();
  }
  async function toggle(item: Row) {
    const action = item.status === 'ACTIVE' ? 'deactivate' : 'activate';
    if (
      !window.confirm(action === 'activate' ? 'تفعيل قاعدة التسعير دي؟' : 'إيقاف قاعدة التسعير دي؟')
    )
      return;
    await api(`/admin/pricing-rules/${String(item.id)}/${action}`, { method: 'POST', body: '{}' });
    await list.refresh();
  }
  async function edit(item: Row) {
    const value = window.prompt('الحد الأدنى الجديد', asText(item.minimumCustomerTotal));
    if (value === null || !pricingValuesAreValid({ minimumCustomerTotal: Number(value) })) return;
    await api(`/admin/pricing-rules/${asText(item.id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ minimumCustomerTotal: Number(value) }),
    });
    await list.refresh();
  }
  return (
    <section className="panel">
      <div className="toolbar">
        <p>كل المبالغ بالجنيه المصري</p>
        <button className="primary" onClick={() => setForm(true)}>
          قاعدة جديدة
        </button>
      </div>
      <State
        loading={list.loading}
        error={list.error}
        retry={() => void list.refresh()}
        empty={list.data?.length === 0}
      />
      {list.data && (
        <div className="cards">
          {list.data.map((item) => (
            <article className="price-card" key={asText(item.id)}>
              <div>
                <h3>{asText(item.name)}</h3>
                <Chip value={asText(item.status)} />
              </div>
              <dl>
                <dt>الحد الأدنى</dt>
                <dd>{money(item.minimumCustomerTotal)}</dd>
                <dt>رسوم البداية</dt>
                <dd>{money(item.baseFee)}</dd>
                <dt>الكيلومتر الإضافي</dt>
                <dd>{money(item.perKilometerFee)}</dd>
                <dt>المحطة الإضافية</dt>
                <dd>{money(item.additionalStopFee)}</dd>
              </dl>
              {item.status !== 'ACTIVE' && <button onClick={() => void edit(item)}>تعديل</button>}
              <button onClick={() => void toggle(item)}>
                {item.status === 'ACTIVE' ? 'إيقاف' : 'تفعيل'}
              </button>
            </article>
          ))}
        </div>
      )}
      {form && (
        <div className="modal">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void create(new FormData(event.currentTarget));
            }}
          >
            <h2>قاعدة تسعير جديدة</h2>
            <label>
              اسم القاعدة
              <input name="name" required />
            </label>
            <label>
              رسوم البداية
              <input name="baseFee" type="number" min="0" step=".01" required />
            </label>
            <label>
              رسوم الكيلومتر
              <input name="perKilometerFee" type="number" min="0" step=".01" required />
            </label>
            <label>
              رسوم المحطة الإضافية
              <input name="additionalStopFee" type="number" min="0" step=".01" required />
            </label>
            <label>
              خدمة الشراء
              <input name="shoppingServiceFee" type="number" min="0" step=".01" required />
            </label>
            <label>
              الحد الأدنى
              <input name="minimumCustomerTotal" type="number" min="0" step=".01" required />
            </label>
            <div className="actions">
              <button type="button" onClick={() => setForm(false)}>
                رجوع
              </button>
              <button className="primary">حفظ المسودة</button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}

function Dispatch() {
  const [filter, setFilter] = useState('SEARCHING');
  const list = useLoad(() => api<Row[]>(`/admin/dispatch/orders?status=${filter}`), [filter]);
  const [selected, setSelected] = useState<Row>();
  const [runnerId, setRunnerId] = useState('');
  const detail = useLoad(
    async () =>
      selected
        ? api<Row>(`/admin/dispatch/orders/${String(selected.id ?? selected.orderId)}`)
        : undefined,
    [selected],
  );
  async function retry() {
    if (!selected || !window.confirm('تشغل محاولة توزيع جديدة للطلب؟')) return;
    await api(`/admin/dispatch/orders/${String(selected.id ?? selected.orderId)}/retry`, {
      method: 'POST',
    });
    await list.refresh();
  }
  async function assign() {
    if (!selected || !runnerId) return;
    await api(`/admin/dispatch/orders/${String(selected.id ?? selected.orderId)}/assign`, {
      method: 'POST',
      body: JSON.stringify({ runnerId }),
    });
    await list.refresh();
    setSelected(undefined);
  }
  return (
    <section className="panel">
      <div className="segments">
        {dispatchFilters.map((value) => (
          <button
            className={filter === value ? 'active' : ''}
            onClick={() => setFilter(value)}
            key={value}
          >
            {statusLabel[value]}
          </button>
        ))}
      </div>
      <State
        loading={list.loading}
        error={list.error}
        retry={() => void list.refresh()}
        empty={list.data?.length === 0}
      />
      {list.data && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>الطلب</th>
                <th>الجولة</th>
                <th>الحالة</th>
                <th>بدأ</th>
              </tr>
            </thead>
            <tbody>
              {list.data.map((item) => (
                <tr key={asText(item.id ?? item.orderId)} onClick={() => setSelected(item)}>
                  <td className="mono">{shortId(item.orderId ?? item.id)}</td>
                  <td>{asText(item.currentRound)}</td>
                  <td>
                    <Chip value={asText(item.status)} />
                  </td>
                  <td>{formatDate(item.startedAt ?? item.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {selected && (
        <div className="drawer">
          <button className="close" onClick={() => setSelected(undefined)}>
            ×
          </button>
          <h2>تفاصيل التوزيع</h2>
          <State
            loading={detail.loading}
            error={detail.error}
            retry={() => void detail.refresh()}
          />
          {detail.data && (
            <>
              <p>
                الجولة الحالية:{' '}
                {asText(
                  (detail.data.dispatchRun as Row | undefined)?.currentRound ??
                    detail.data.currentRound,
                )}
              </p>
              <p>العروض: {String((detail.data.offers as unknown[] | undefined)?.length ?? 0)}</p>
              <p>
                المرشحون الظاهرون:{' '}
                {String((detail.data.candidates as unknown[] | undefined)?.length ?? 0)}
              </p>
              <label>
                اختار مندوب من العروض السابقة
                <select value={runnerId} onChange={(event) => setRunnerId(event.target.value)}>
                  <option value="">اختار مندوب</option>
                  {Array.from(
                    new Set(
                      (detail.data.offers as Row[] | undefined)?.map((offer) =>
                        asText(offer.runnerId),
                      ) ?? [],
                    ),
                  ).map((id) => (
                    <option value={id} key={id}>
                      {id.slice(0, 8)}
                    </option>
                  ))}
                </select>
              </label>
              <div className="actions">
                <button onClick={() => void retry()}>إعادة المحاولة</button>
                <button className="primary" disabled={!runnerId} onClick={() => void assign()}>
                  إسناد يدوي
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}

function Chip({ value }: { value: string }) {
  return (
    <span className={`chip ${value.toLowerCase()}`}>{statusLabel[value] ?? 'محتاج مراجعة'}</span>
  );
}
const money = (value: unknown) =>
  new Intl.NumberFormat('ar-EG', { style: 'currency', currency: 'EGP' }).format(Number(value ?? 0));
const asText = (value: unknown) =>
  typeof value === 'string' || typeof value === 'number' ? String(value) : '—';
const formatDate = (value: unknown) =>
  typeof value === 'string' || typeof value === 'number'
    ? new Intl.DateTimeFormat('ar-EG', { dateStyle: 'medium', timeStyle: 'short' }).format(
        new Date(value),
      )
    : '—';
const shortId = (value: unknown) => asText(value).slice(0, 8);
