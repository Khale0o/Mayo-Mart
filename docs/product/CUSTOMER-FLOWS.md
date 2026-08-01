# Customer V1 flows

## Reading this document

These are expected product flows, not claims of current implementation. **Backend dependency**
labels each capability as `VERIFIED_EXISTING`, `MODIFY_EXISTING`, `NEW`, `DEFERRED`, or
`EXTERNAL`. Analytics payloads contain stable codes only—never phone, OTP, free-text address,
coordinates, instructions, or product notes.

## 1. First launch and onboarding

| Concern | Definition |
| --- | --- |
| Entry point | First app start, or an explicit “show introduction again” account action. |
| Main steps | Show three concise Arabic RTL stories: local services, simple marketplace ordering, and trusted delivery; skip or continue to sign-in; persist onboarding version locally. |
| Backend dependency | None for pages. `NEW`: optional bounded public configuration for current onboarding version; app must still start safely without it. |
| Loading state | Branded lightweight bootstrap while local preference is read; no fake progress. |
| Empty state | Not applicable; packaged Arabic content is always present. |
| Error state | If preference read fails, show onboarding once and continue without blocking. |
| Offline behavior | Fully available from local assets. |
| Success state | Customer reaches phone sign-in and repeat launches skip the completed version. |
| Analytics events | `onboarding_viewed(step)`, `onboarding_completed`, `onboarding_skipped`. |
| Acceptance criteria | Correct RTL order; back/skip work; no remote font/image dependency; 320 px, short viewport, text scale 1.3, and reduced motion pass. |

## 2. Phone OTP registration and sign-in

| Concern | Definition |
| --- | --- |
| Entry point | Continue from onboarding, signed-out launch, or session-expired recovery. |
| Main steps | Enter Egyptian mobile number; normalize to E.164; request Firebase OTP; show masked number; enter/auto-retrieve code; support resend timer and number change; synchronize verified identity with NestJS; route by account state. |
| Backend dependency | `MODIFY_EXISTING`: Firebase verifier and `/v1/auth/sync` exist server-side; real Customer/Runner Firebase client flows do not. `EXTERNAL`: Firebase Phone Authentication, Android/Web app configuration, authorized domains, test numbers, SMS quota/billing. |
| Loading state | Disable duplicate send/verify; show progress on the active action without hiding context. |
| Empty state | Empty phone/code uses inline instruction, not a server request. |
| Error state | Arabic mappings for invalid number/code, expired code, quota/too many attempts, blocked user, network, Firebase configuration, and sync conflict; never show raw Firebase errors. |
| Offline behavior | Explain that sign-in requires a connection; preserve the entered phone locally only for the current screen. |
| Success state | Firebase session is authoritative, internal account is active, and Customer routing begins. |
| Analytics events | `auth_phone_submitted(country_code)`, `auth_code_sent`, `auth_verify_succeeded`, `auth_verify_failed(code)`. |
| Acceptance criteria | No auto-login or hardcoded OTP in production; tokens/OTPs are never manually stored/logged; resend and double-submit are safe; suspended/deleted accounts remain blocked. |

## 3. Profile completion

| Concern | Definition |
| --- | --- |
| Entry point | First verified sign-in without a profile, or Account → Personal details. |
| Main steps | Enter Arabic/Unicode full name; validate; save idempotently; optionally continue to address setup. |
| Backend dependency | `VERIFIED_EXISTING`: ownership-scoped `GET/PUT /v1/customer/profile`. `MODIFY_EXISTING`: production Firebase client wiring and expanded Customer V1 response metadata. |
| Loading state | Skeleton on read; button-level save progress; stale response ignored after leaving. |
| Empty state | Friendly first-time form: **خلينا نعرف نناديك بإيه**. |
| Error state | Inline name validation, permission/session recovery, conflict refresh, network retry; retain entered text. |
| Offline behavior | Existing cached profile may display read-only; new save waits for explicit retry and is not claimed successful. |
| Success state | Normalized name is shown in Home/Account and checkout prerequisites are recalculated. |
| Analytics events | `profile_completion_viewed`, `profile_saved(result)`. |
| Acceptance criteria | Server owns user/rating/role; valid long Arabic names wrap; a Runner account retaining customer access can edit its customer profile; Admin cannot. |

## 4. Location permission

| Concern | Definition |
| --- | --- |
| Entry point | First address creation or “use my current location”; never unconditional app startup. |
| Main steps | Explain why location helps; request platform permission after customer action; obtain a suggestion; let customer adjust and confirm the entrance pin. |
| Backend dependency | `NEW`: provider-neutral place/geolocation adapter and safe configuration. `EXTERNAL`: platform permission, selected map/geocoding provider, keys, billing, terms. |
| Loading state | Bounded location acquisition with cancel/manual-entry action. |
| Empty state | No fix available prompts map search or structured manual entry. |
| Error state | Denied, permanently denied, disabled services, timeout, poor accuracy, and provider failure each get specific Arabic guidance. |
| Offline behavior | Previously cached map context may assist, but coverage cannot be newly confirmed offline; structured entry remains available. |
| Success state | A suggested pin is displayed for explicit customer confirmation; it is not yet a saved address. |
| Analytics events | `location_rationale_viewed`, `location_permission_result(code)`, `location_fix_result(code)`. |
| Acceptance criteria | Denial never blocks manual entry; no coordinates in analytics/logs; production has no hardcoded pin; permission is requested at a meaningful moment. |

## 5. Address selection and saving

| Concern | Definition |
| --- | --- |
| Entry point | Home address control, Addresses tab, checkout address step, or post-profile prompt. |
| Main steps | Select phase and neighborhood; enter street/market and building/plot details; set/adjust pin; add floor/apartment/landmark/instructions; choose label/default; run server coverage check; save and select. |
| Backend dependency | `VERIFIED_EXISTING`: owned CRUD and PostGIS coverage for simple fields. `MODIFY_EXISTING`: structured local fields, default uniqueness, locality APIs, coverage states, provider abstraction. |
| Loading state | Skeleton list; bounded place suggestions; separate coverage/save progress. |
| Empty state | **لسه مفيش عنوان محفوظ** plus one clear add-address action. |
| Error state | Field-level errors, pin/text mismatch guidance, coverage state, 404 ownership hiding, conflict refresh, provider/network retry. |
| Offline behavior | Cached owned addresses can be viewed/selected provisionally; create/edit/delete and coverage confirmation require connection. |
| Success state | Safe normalized address saved, current coverage shown, and eligible selection returned to the originating flow. |
| Analytics events | `address_flow_started(source)`, `address_coverage_result(state)`, `address_saved(label_code)`, `address_selected(source)`, `address_deleted`. |
| Acceptance criteria | Hierarchy follows 15th of May City; ownership cannot change; default is atomic; order snapshots survive edits/deletion; only `AVAILABLE` proceeds at checkout. |

## 6. Home and discovery

| Concern | Definition |
| --- | --- |
| Entry point | Authenticated active Customer with onboarding complete. |
| Main steps | Resolve selected/default address; show coverage banner, search action, category row, bounded verified merchant sections, active-order summary, and separate **مشوار خاص** action. |
| Backend dependency | `NEW`: discovery/category/merchant APIs and availability. `MODIFY_EXISTING`: owned active-order summary. |
| Loading state | Stable skeleton preserving header/category/list geometry. |
| Empty state | No merchants for an available address shows category/search alternatives and custom errand; no address prompts address setup. |
| Error state | Retain last good discovery data, mark stale, and offer retry; distinguish unavailable coverage from network failure. |
| Offline behavior | Show cached non-authoritative discovery read-only; block price/order actions until revalidated online. |
| Success state | Customer can enter a verified category/merchant/search or resume an owned order. |
| Analytics events | `home_viewed(coverage_state)`, `category_selected(code)`, `discovery_section_viewed(code)`, `active_order_opened`. |
| Acceptance criteria | Data is scoped to selected address; no fake statistics/merchants/ETA; pages are bounded; marketplace is visually primary and errand is separate. |

## 7. Search

| Concern | Definition |
| --- | --- |
| Entry point | Home search field/action or category refinement. |
| Main steps | Enter Arabic/English term; debounce; query by selected address; show grouped merchants/products/categories/areas; filter; paginate; open result. |
| Backend dependency | `NEW`: normalized indexed search, bounded pagination, branch coverage/availability filtering. |
| Loading state | Inline first-search skeleton; pagination loader does not reset scroll/results. |
| Empty state | **ملقيناش نتيجة للكلمة دي** with spelling/category/custom-errand alternatives. |
| Error state | Actionable retry while retaining query and previous results; stale pagination responses ignored. |
| Offline behavior | Recent searches may display locally; no false live result or order action. |
| Success state | Result opens the correct merchant/product/category/locality context. |
| Analytics events | `search_submitted(query_length, script)`, `search_results(count_bucket, types)`, `search_result_opened(type, rank_bucket)`, `search_empty`. |
| Acceptance criteria | No query text in analytics; Arabic variants work; no unbounded scan/listener; inactive/unverified/out-of-coverage results cannot order. |

## 8. Merchant details

| Concern | Definition |
| --- | --- |
| Entry point | Discovery/search/category result. |
| Main steps | Load merchant and selected branch; show honest availability/hours/minimum/preparation range; browse catalog sections; open product; handle branch choice if applicable. |
| Backend dependency | `NEW`: merchant/branch/catalog APIs, verified data governance, branch coverage, opening-hours evaluation. |
| Loading state | Header and catalog skeletons with preserved proportions. |
| Empty state | Verified merchant with no active catalog shows **القائمة مش متاحة دلوقتي** and back/search action. |
| Error state | Missing/withdrawn merchant, stale catalog, unavailable branch, coverage change, or network failure uses safe Arabic state. |
| Offline behavior | Cached catalog is read-only and visibly stale; adding/checking out requires live validation. |
| Success state | Customer understands branch/service state and can select an available product. |
| Analytics events | `merchant_viewed(merchant_id_hash, branch_state)`, `catalog_section_viewed(code)`, `branch_changed`. |
| Acceptance criteria | Only verified data; prices display exact EGP; long Arabic names wrap; “open” and preparation are server-derived, not invented. |

## 9. Product customization

| Concern | Definition |
| --- | --- |
| Entry point | Product card/details from one branch catalog. |
| Main steps | Read description/price; select required/optional groups within min/max; set bounded quantity/instructions; see non-authoritative display total; add after server/cart validation. |
| Backend dependency | `NEW`: product/options model and cart validation. |
| Loading state | Details skeleton; add button locks during one mutation. |
| Empty state | Product with no options proceeds directly to quantity; unavailable product shows no mutation action. |
| Error state | Required choice, selection limit, sold-out option/product, changed price, or branch conflict refreshes authority and preserves compatible selections. |
| Offline behavior | View cached data only; adding requires online validation. |
| Success state | One validated line with IDs, quantity, selected options, and bounded note enters the one-branch cart. |
| Analytics events | `product_viewed(product_id_hash)`, `product_option_changed(group_code)`, `cart_item_added(result)`. |
| Acceptance criteria | Client cannot submit price authority; option constraints and quantity are enforced server-side; notes exclude sensitive data guidance; double taps do not duplicate. |

## 10. Cart

| Concern | Definition |
| --- | --- |
| Entry point | Add-to-cart success or persistent cart action. |
| Main steps | Review lines/options; adjust quantity/remove; show minimum progress and preliminary totals; replace-cart confirmation for another branch; continue to checkout. |
| Backend dependency | `NEW`: owned single-branch cart, versioning, server recalculation, expiry/cleanup. |
| Loading state | Stable cart skeleton or line-level mutation progress. |
| Empty state | **السلة فاضية** with return-to-discovery action. |
| Error state | Catalog/price/availability conflict highlights affected lines and offers explicit update/remove; never silently substitutes. |
| Offline behavior | Cached cart view allowed; mutation/checkout disabled until current server version is fetched. |
| Success state | Cart is valid, meets minimum, selected address context is known, and checkout opens. |
| Analytics events | `cart_viewed(line_count_bucket)`, `cart_quantity_changed`, `cart_item_removed`, `cart_branch_replace_prompt(result)`, `checkout_started`. |
| Acceptance criteria | Exactly one branch; exact minor-unit arithmetic from server; replacement is confirmed; restore cannot authorize stale price or availability. |

## 11. Checkout

| Concern | Definition |
| --- | --- |
| Entry point | Valid cart meeting branch minimum. |
| Main steps | Confirm customer/profile, covered address, delivery instructions, item snapshot, fees, total, payment choice, policies; request authoritative final price; place once with idempotency key. |
| Backend dependency | `NEW`: marketplace pricing/order placement and catalog snapshot. `MODIFY_EXISTING`: quote/idempotency/payment/outbox integration and address snapshot. |
| Loading state | Section skeleton on entry; final confirmation has one button-level transaction state. |
| Empty state | Missing profile/address/payment choice becomes a focused prerequisite card, not an empty order. |
| Error state | Expired price, branch closed, item unavailable, minimum/coverage change, duplicate conflict, or server/network error returns to the affected section with safe recovery. |
| Offline behavior | Summary may remain visible; final pricing and placement are blocked. |
| Success state | One owned marketplace order is returned and navigates to the appropriate COD/payment/order-detail step. |
| Analytics events | `checkout_viewed(payment_methods)`, `checkout_validation_failed(code)`, `order_place_submitted(method)`, `order_placed(order_id_hash)`. |
| Acceptance criteria | Server owns price/state/timestamps; placement replay returns the same order; terms are explicit; another customer's address/cart cannot be used. |

## 12. Cash-on-delivery staging flow

| Concern | Definition |
| --- | --- |
| Entry point | Checkout payment methods when COD is enabled for the branch/order/environment. |
| Main steps | Select COD; show exact due amount and truthful collection copy; confirm; create `PENDING_COLLECTION` payment record; place order; collect/reconcile later through controlled operations. |
| Backend dependency | `NEW`: COD payment substates, eligibility, collection actor, audit, failed collection, reconciliation, merchant/Runner liability, and settlement policy. |
| Loading state | One placement transaction; no fake “payment processing” animation. |
| Empty state | COD unavailable explains another approved method or inability to place. |
| Error state | Ineligible amount/category/address/branch or changed total returns to payment selection with reason. |
| Offline behavior | Cannot place or claim COD selection saved authoritatively. |
| Success state | Order is placed with a server-owned COD obligation and clear customer amount. |
| Analytics events | `payment_method_selected(COD)`, `cod_eligibility_result(code)`, `cod_order_placed`. |
| Acceptance criteria | No production enablement before operations approve collection/reconciliation; client cannot mark collected/reconciled; exact due amount is immutable or changed only through an audited policy. |

## 13. Future online-payment flow

| Concern | Definition |
| --- | --- |
| Entry point | Checkout after a real provider is enabled; development-only simulator in explicit local configuration. |
| Main steps | Create server-owned intent from final total; complete provider UI/action; backend verifies signed result/webhook; update payment/order atomically; continue to placement/merchant confirmation. |
| Backend dependency | `VERIFIED_EXISTING`: provider-neutral intent/idempotency/inbox/ledger and development fake simulator. `EXTERNAL`: real provider, credentials, SDK, signed webhook transport, settlement/compliance. `MODIFY_EXISTING`: marketplace placement sequence. |
| Loading state | Provider action state plus bounded server confirmation; safe resume after app return. |
| Empty state | No enabled provider hides online payment; never shows a dead button. |
| Error state | Failure, action required, cancelled provider UI, timeout, duplicate callback, or pending verification has explicit retry/resume without duplicate charge. |
| Offline behavior | Provider-dependent; never mark paid offline. Preserve intent reference through trusted backend read, not manually stored secrets. |
| Success state | Verified payment once, balanced financial event once, then one placed order. |
| Analytics events | `payment_started(provider_code)`, `payment_result(safe_code)`, `payment_pending_viewed`; no provider token/reference. |
| Acceptance criteria | FAKE impossible in production; client cannot choose amount/state; webhook is verified/idempotent; no card/OTP data stored; refund path exists before launch. |

## 14. Marketplace order status

| Concern | Definition |
| --- | --- |
| Entry point | Placement success, active-order Home card, notification route, or Order history. |
| Main steps | Subscribe/poll through approved transport; render customer lifecycle, timestamped milestones, merchant/Runner safe summaries, actions allowed by state, and terminal outcome. |
| Backend dependency | `NEW`: merchant-aware lifecycle/history. `MODIFY_EXISTING`: owned order read and safe progress. Redis/Socket.IO may carry realtime signals; PostgreSQL remains source of truth. |
| Loading state | Timeline skeleton on first read; later refresh keeps last good state and scroll. |
| Empty state | Missing owned order returns a safe not-found state; Orders empty state links to discovery. |
| Error state | 401 reauth, 404 owned-resource behavior, 409 refresh, reconnect banner, retry; never raw enum/stack. |
| Offline behavior | Show cached last-known status with **آخر تحديث** and no authoritative mutation. |
| Success state | Timeline reaches a valid terminal or recoverable outcome with next action. |
| Analytics events | `order_detail_viewed(state)`, `order_state_seen(state)`, `order_action_selected(action)`. |
| Acceptance criteria | Ownership strict; no ledger/provider/internal dispatch data; transitions never visually regress due to stale events; all Arabic labels come from the lifecycle contract. |

## 15. Customer live tracking

| Concern | Definition |
| --- | --- |
| Entry point | Order detail after `RUNNER_ASSIGNED` after the mandatory later live-tracking implementation gate is complete. |
| Main steps | Subscribe to authorized order channel; show last trusted Runner position, freshness, route context, and status; pause/resume by lifecycle; stop on terminal/reassignment. |
| Backend dependency | Later implementation gate: real Runner GPS capture; authorized Socket.IO tracking; accuracy, freshness, and bounded reconnect handling; privacy and retention controls; map adapter; and real-device runtime validation. `EXTERNAL`: map provider. |
| Loading state | Status timeline remains useful while map/location initializes. |
| Empty state | No fresh position shows **الموقع المباشر مش متاح دلوقتي** without fake pin/ETA. |
| Error state | Permission/channel/map/reconnect failures retain status tracking and offer retry. |
| Offline behavior | Freeze last point with stale timestamp; never animate inferred movement. |
| Success state | Customer sees a fresh authorized Runner location until delivery, then subscription/data exposure ends. |
| Analytics events | `live_tracking_opened(availability)`, `live_tracking_connection(state)`; never coordinates. |
| Acceptance criteria | Live Runner map tracking is not implemented in Phase 1 and is required before the Customer application can be declared production-ready. Production acceptance requires real Runner GPS, authorized Socket.IO tracking, freshness and reconnect handling, privacy and retention controls, real-device runtime testing, and tracking termination after delivery or assignment release. Only the order owner reads; no fake ETA/routing. |

## 16. Cancellation

| Concern | Definition |
| --- | --- |
| Entry point | Order detail only when server returns `canCancel=true`, or Support for later states. |
| Main steps | Show consequence/refund summary; collect bounded reason code and optional note; confirm once; trusted backend rechecks state/payment; transition and initiate refund when required. |
| Backend dependency | `VERIFIED_EXISTING`: pre-assignment custom-order cancellation and history. `NEW/MODIFY_EXISTING`: marketplace policy, actor-specific states, post-acceptance exception handling, COD closure, notification, refund linkage. |
| Loading state | Lock action during one idempotent request. |
| Empty state | If no longer eligible, hide self-cancel and show support route when appropriate. |
| Error state | 409 refreshes current state; refund failure becomes `REFUND_PENDING`, not a false success. |
| Offline behavior | Cannot cancel; clearly state order continues until server confirms. |
| Success state | Correct cancellation actor/reason/timestamp shown; financial next state visible. |
| Analytics events | `cancellation_viewed(state)`, `cancellation_submitted(reason_code)`, `cancellation_result(code)`. |
| Acceptance criteria | No stale cancel; no client state/payment authority; captured funds enter refund flow; immutable history/audit exactly once. |

## 17. Failed payment

| Concern | Definition |
| --- | --- |
| Entry point | Provider result, resumed pending order, or Order detail in `PAYMENT_FAILED`. |
| Main steps | Show safe reason; retry approved method or cancel; create/reuse intent according to idempotency; wait for verified result. |
| Backend dependency | `VERIFIED_EXISTING`: safe fake-provider failure/retry semantics. `EXTERNAL`: real provider reasons/transport. `MODIFY_EXISTING`: marketplace state mapping. |
| Loading state | Bounded verification; never indefinite spinner without status/retry. |
| Empty state | No available payment method explains inability to continue. |
| Error state | Network/provider/action-required/pending states remain unpaid and recoverable. |
| Offline behavior | Display last known failure; retry requires connection. |
| Success state | Verified success advances exactly once; cancellation ends unpaid order. |
| Analytics events | `payment_failure_viewed(code)`, `payment_retry_selected`, `payment_retry_result(code)`. |
| Acceptance criteria | Failure never marks paid or posts ledger capture; retry cannot duplicate charge/order; raw provider payload is hidden. |

## 18. Merchant rejection

| Concern | Definition |
| --- | --- |
| Entry point | Order detail/notification after merchant rejects confirmation. |
| Main steps | Show safe reason and payment outcome; offer discovery/reorder alternatives only after clearing stale cart; track refund if captured; support link when needed. |
| Backend dependency | `NEW`: merchant actor/authorization, confirmation deadline, reason codes, rejection transaction, notification. `MODIFY_EXISTING`: refund and order read. |
| Loading state | Order/refund skeleton without hiding rejection headline. |
| Empty state | Missing reason uses approved generic copy, never invents one. |
| Error state | Refund status unavailable retains rejection and offers retry; does not claim money returned. |
| Offline behavior | Cached rejection shown with last update; refund refresh waits online. |
| Success state | `MERCHANT_REJECTED`, then `REFUND_PENDING/REFUNDED` when applicable. |
| Analytics events | `merchant_rejection_seen(reason_code)`, `rejection_recovery_selected(action)`. |
| Acceptance criteria | Merchant cannot reject unrelated/invalid-state order; inventory is not silently substituted; paid money has a visible verified refund path. |

## 19. No Runner available

| Concern | Definition |
| --- | --- |
| Entry point | Bounded dispatch result `RUNNER_UNAVAILABLE`. |
| Main steps | Explain delay; show approved retry/wait/cancellation option based on operations; retry creates bounded dispatch work; cancellation/refund follows policy. |
| Backend dependency | `VERIFIED_EXISTING`: bounded rounds and manual review while order remains searching. `MODIFY_EXISTING`: customer-readable state/actions, marketplace readiness timing, cancellation/refund decision. |
| Loading state | Show next attempt/review progress only when server supplies it; no fake countdown. |
| Empty state | No candidate detail is exposed; simple safe explanation. |
| Error state | Retry conflict refreshes authoritative dispatch/order state. |
| Offline behavior | Last known state only; retry/cancel requires connection. |
| Success state | New bounded search, assignment, or completed cancellation/refund path. |
| Analytics events | `runner_unavailable_seen`, `dispatch_recovery_selected(action)`, `dispatch_retry_result(code)`. |
| Acceptance criteria | No endless retry or all-Runner scan; customer sees no Runner private/presence data; paid cancellation cannot end before refund handling. |

## 20. Order history

| Concern | Definition |
| --- | --- |
| Entry point | **طلباتي** tab. |
| Main steps | Show active order first, then paginated marketplace/custom history; filter by type/status; open detail; load more with cursor. |
| Backend dependency | `VERIFIED_EXISTING`: owned cursor-style Customer order reads/progress. `MODIFY_EXISTING`: order type, merchant snapshot, canonical states, pagination contract consistency. |
| Loading state | Initial skeleton and footer pagination loader without list reset. |
| Empty state | **لسه معندكش طلبات** with discovery and custom-errand actions. |
| Error state | Retain previous pages, show inline retry, and clear invalid session on 401. |
| Offline behavior | Cached owned history read-only with freshness indicator. |
| Success state | Correct chronological owned results and terminal details. |
| Analytics events | `orders_history_viewed(filter)`, `orders_page_loaded(result_count_bucket)`, `history_order_opened(type)`. |
| Acceptance criteria | Bounded cursor pagination; no cross-customer read; marketplace and errand labels are unambiguous; repeated refresh does not reset scroll. |

## 21. Reorder

| Concern | Definition |
| --- | --- |
| Entry point | Eligible terminal marketplace order detail/history. |
| Main steps | Ask server to reconstruct a proposed cart from current branch/catalog; identify unavailable/changed lines; customer accepts edits; choose current address; proceed through normal checkout. |
| Backend dependency | `NEW`: reorder proposal and current catalog/coverage validation. |
| Loading state | Bounded proposal skeleton; no immediate placement. |
| Empty state | If no line remains available, explain and open merchant/discovery. |
| Error state | Closed/removed branch, coverage change, price/option conflict, or network failure has specific recovery. |
| Offline behavior | Historical order visible; reorder requires online authority. |
| Success state | A new one-branch cart is created; no order/payment is created yet. |
| Analytics events | `reorder_started`, `reorder_validation_result(code, changed_count_bucket)`, `reorder_cart_created`. |
| Acceptance criteria | Never copies stale price/options/availability/address/payment; never bypasses minimum or one-branch rule; explicit customer confirmation follows changes. |

## 22. Rating

| Concern | Definition |
| --- | --- |
| Entry point | `DELIVERED` marketplace or `COMPLETED` custom order, completion prompt, or history detail. |
| Main steps | Select 1–5 overall score; optional bounded comment; submit once; allow one policy-defined edit window if approved. |
| Backend dependency | `NEW`: owned rating entity, eligibility, uniqueness, moderation/privacy, merchant/Runner attribution policy. |
| Loading state | Button-level submit progress. |
| Empty state | Unrated eligible order shows prompt; ineligible order shows no form. |
| Error state | Duplicate/conflict refreshes existing rating; validation/network retains input. |
| Offline behavior | Do not claim submission; optionally preserve draft locally without sensitive analytics. |
| Success state | Thank-you state and stored owned rating. |
| Analytics events | `rating_prompt_viewed(order_type)`, `rating_submitted(score_bucket)`. |
| Acceptance criteria | One owned eligible order; no rating before completion; no incentives/public-review claim; comment length/type/moderation protections. |

## 23. Support request

| Concern | Definition |
| --- | --- |
| Entry point | Account → Help, owned order detail, rejection/payment/refund/error recovery. |
| Main steps | Choose issue category and order when applicable; enter bounded description; show real support channel/expectation; submit idempotently; view reference/status. |
| Backend dependency | `NEW`: support case, ownership, assignment/status, audit, safe notifications. `EXTERNAL`: operated support team, contact route, hours, escalation and retention policy. |
| Loading state | Category/order list skeleton and button-level submission. |
| Empty state | No orders still permits account/general support categories. |
| Error state | Field validation, unavailable service, duplicate submission, network retry; emergency copy uses owner-approved contact only. |
| Offline behavior | Show packaged help; case submission waits online and is not claimed sent. |
| Success state | Stable case reference and realistic response expectation. |
| Analytics events | `support_opened(source)`, `support_category_selected(code)`, `support_submitted(code)`; no description/reference. |
| Acceptance criteria | Cannot attach another customer's order; no fake phone/hours/SLA; free text bounded and protected; sensitive details discouraged. |

## 24. Custom errand order

| Concern | Definition |
| --- | --- |
| Entry point | Dedicated Home **مشوار خاص** action, never marketplace cart. |
| Main steps | Choose **هاتلي حاجة**, **وصل حاجة**, or **مشوار خاص**; select one-to-three ordered covered stops and final address; enter supported task details/items; receive server quote; confirm approved payment/COD policy; dispatch; follow ordered execution; complete/history/rate. |
| Backend dependency | `VERIFIED_EXISTING`: owned one-to-three-stop draft, PostGIS coverage, quote, development payment, dispatch, assignment, sequential execution, release, and final Customer read. `MODIFY_EXISTING`: terminology, Firebase client auth, production payment/COD policy, real-time transport, cancellation and support. |
| Loading state | Step-specific skeleton/progress; quote expiration is visible; execution updates preserve timeline/scroll. |
| Empty state | No saved address prompts address creation; no valid stop prevents quote with inline guidance. |
| Error state | Coverage, unsupported task, expired quote, payment, no Runner, conflict, ownership, and network errors use the relevant recovery flow. |
| Offline behavior | Draft input may be retained locally; quote, placement, mutation, and execution authority require connection. |
| Success state | Order reaches `COMPLETED`, every stop has ordered timestamps, assignment is released, and Customer reads final progress. |
| Analytics events | `errand_started(type)`, `errand_stop_count_changed(bucket)`, `errand_quote_result(code)`, `errand_placed`, `errand_completed_seen`. |
| Acceptance criteria | Marketplace cart remains untouched/separate; max three stops; server price and timestamps; strict sequence/no cross-user mutation; fake payment development-only; existing foundation is not described as production-complete. |
