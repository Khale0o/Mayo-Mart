# 15th of May City launch context

## Purpose and evidence boundary

Mayo Market Customer V1 launches only in 15th of May City, Cairo. This document defines the
terminology and behavior the product must support; it does not claim that every named phase,
neighborhood, market, merchant, road, or boundary has been commercially or geographically
verified.

Commercial facts change. Merchant activity, ownership, opening hours, menus, prices, phone
numbers, and delivery availability must come from an approved operational dataset with a
verification timestamp. They must never be inferred from a design mockup, map search result,
social post, or this specification.

## Local address structure

Customer addresses are expressed in the order people locally recognize, while preserving
structured fields for validation and dispatch:

```text
city
→ phase (المرحلة)
→ neighborhood (المجاورة)
→ street or commercial market (الشارع / السوق التجاري)
→ building or plot (العمارة / القطعة)
→ floor and apartment (الدور / الشقة)
→ landmark (علامة مميزة)
→ delivery instructions (تعليمات الوصول)
→ latitude and longitude
```

The map pin supports the written address; it does not replace building, floor, apartment,
landmark, or instructions. Conversely, text that says “15 مايو” does not prove coverage without
coordinates inside the active server-managed boundary.

## Canonical terminology

| Domain term | Arabic UI term | Definition |
| --- | --- | --- |
| City | المدينة | Fixed to **مدينة 15 مايو** in V1; stored as a canonical code plus Arabic name. |
| Phase | المرحلة | A configured city subdivision. Values come from an approved locality dataset. |
| Neighborhood | المجاورة | A configured subdivision within a phase; optional only where the locality data has no applicable value. |
| Street | الشارع | Street or access-road text entered or selected by the customer. |
| Commercial market | السوق التجاري | A locally recognizable commercial cluster; modeled separately from a merchant and may help search/addressing. |
| Building | رقم العمارة | Building identifier where applicable. |
| Plot | رقم القطعة | Plot identifier used where it is clearer than a building number. At least one of building/plot is normally expected for a precise address. |
| Floor | الدور | Floor text or number; supports ground-floor wording. |
| Apartment | الشقة | Apartment/unit identifier. |
| Landmark | علامة مميزة | Short nearby reference that helps arrival but is not a substitute for coordinates. |
| Instructions | تعليمات الوصول | Gate, entrance, call-on-arrival, or other bounded delivery directions. |
| Map pin | دبوس الموقع | Customer-confirmed latitude/longitude with provider metadata and capture accuracy when available. |
| Service zone | نطاق التوصيل | Server-managed polygon deciding whether delivery is currently supported. |

Canonical codes remain stable even if Arabic labels are corrected. UI must display Arabic names
and may index verified alternate spellings without storing them as separate locations.

## Initial service-zone behavior

- V1 evaluates only the active 15th of May City service-zone configuration.
- The trusted backend checks a customer pin with PostGIS `ST_Covers`, which includes a point on
  the reviewed boundary.
- Coverage is revalidated when an address is created or moved, when a merchant branch is
  selected, and again before price confirmation/order placement.
- Merchant serviceability is the intersection of the active city zone, the branch's approved
  delivery coverage, current operational availability, and any configured distance/area rule.
- A saved address may remain visible after coverage changes, but checkout shows its current
  state and blocks it unless `AVAILABLE`.
- A zone or branch outage does not delete addresses or orders. Existing orders follow an
  explicit operational decision and audit trail.
- Client-side map polygons are advisory only. The server response is authoritative.

## Coverage states

| State | Meaning | Customer behavior | Suggested Arabic copy |
| --- | --- | --- | --- |
| `AVAILABLE` | The pin is inside an active service zone and the selected branch can currently serve it. | Address is selectable and checkout may continue after final revalidation. | **العنوان متاح للتوصيل** |
| `COMING_SOON` | The location is recognized and planned but not enabled. | Address may be saved for later; ordering is blocked. | **لسه موصلناش هنا، بس جايين قريب** |
| `OUTSIDE_SERVICE_AREA` | The pin is outside all supported or planned launch coverage. | Explain the launch boundary, allow pin/address correction, and block ordering. | **العنوان برّه نطاق توصيل 15 مايو الحالي** |
| `TEMPORARILY_UNAVAILABLE` | Normally supported coverage is paused by an operational condition. | Preserve address/cart, explain retry behavior, and block placement until restored. | **التوصيل للمنطقة دي متوقف مؤقتًا، جرّب كمان شوية** |

Coverage responses should include a stable reason code and retry guidance, but never expose raw
polygon data, internal service-zone IDs, or operational security notes.

## Local UI copy examples

These are language examples, not verified location records:

- City field: **مدينة 15 مايو**
- Phase prompt: **اختار المرحلة**
- Neighborhood prompt: **اختار المجاورة**
- Street/market prompt: **اكتب اسم الشارع أو السوق التجاري**
- Building/plot: **رقم العمارة أو القطعة**
- Floor/apartment: **الدور والشقة**
- Landmark: **علامة مميزة قريبة**
- Instructions: **قول للمندوب يوصل لك إزاي**
- Pin confirmation: **ثبّت الدبوس على مدخل المكان**
- Available: **تمام، بنوصل للعنوان ده**
- Pin mismatch: **الدبوس بعيد عن العنوان المكتوب—راجعه قبل ما تكمل**
- Temporarily unavailable: **الخدمة واقفة مؤقتًا في المنطقة دي**
- Outside launch area: **مايو ماركت شغال حاليًا داخل مدينة 15 مايو بس**

Arabic copy is primary and uses Egyptian conversational clarity without slang that could become
ambiguous. Phone numbers, coordinates, order references, and prices use LTR isolation.

## Locality data governance

The backend needs an operator-managed locality dataset with:

- stable `cityCode`, `phaseCode`, and `neighborhoodCode`;
- Arabic display names and reviewed search aliases;
- parent-child relationships;
- active/inactive state;
- optional geometry/reference point where legitimately sourced;
- source, reviewer, verification time, and change audit;
- no customer-created canonical locality values.

Customers may enter a street, market, building, landmark, and instructions as bounded text.
Phase and neighborhood should be selected from verified configured values when available.

## Merchant and place data rules

1. A real merchant or place name may appear in development seed data only when labeled
   **بيانات تجريبية — غير معتمدة** or when an operator has recorded verification evidence.
2. A search result or public listing is research input, not proof of ownership, active trading,
   hours, menu, price, or delivery consent.
3. Unverified records cannot be published to production discovery or accept an order.
4. Demo records use clearly synthetic Mayo Market names and a visible demo flag; they must not
   imitate a real local business or claim a real address.
5. Merchant media requires ownership/license evidence and an accessible Arabic description.
6. Opening hours and catalog availability include `verifiedAt`/`updatedAt`; stale data receives
   operational review instead of an invented “open now” claim.
7. Production service-zone boundaries require an approved geospatial source and operational
   sign-off. This document deliberately does not publish an unverified polygon.

## Assumptions requiring validation

- The product team will supply the approved phase/neighborhood taxonomy and Arabic spellings.
- Operations will define which commercial markets are searchable locality entities.
- A map/geocoding provider and permitted data-retention terms will be selected.
- Service-zone ownership, outage controls, and review cadence will be assigned before launch.
- Customer support will provide a real locally operated contact route and service hours.
