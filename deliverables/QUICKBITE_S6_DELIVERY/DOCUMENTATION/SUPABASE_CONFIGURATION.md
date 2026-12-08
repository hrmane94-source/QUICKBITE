# QuickBite S6 — Supabase Configuration & Security Architecture

## 1. Connected Supabase Project

- **Project Reference:** `cvdrsinqiuvmanxvndwo`
- **Project Name:** `quickbite-production`
- **API URL:** `https://cvdrsinqiuvmanxvndwo.supabase.co`
- **Client Auth:** Public `EXPO_PUBLIC_SUPABASE_ANON_KEY` (Student App `.env.local`) and `VITE_SUPABASE_ANON_KEY` (Business Portal `.env.local`). Service-role credentials remain strictly inside Supabase Edge Functions (`SUPABASE_SERVICE_ROLE_KEY`).

---

## 2. Database Schema & Migrations Applied

All S6 migrations are live on `cvdrsinqiuvmanxvndwo` and mirrored in `supabase/migrations/`:

| Migration | Purpose |
|---|---|
| `202612060006_razorpay_payments_and_pilot.sql` | Adds canteen flags (`is_pilot`, `online_payments_enabled`, `counter_payments_enabled`), `orders` online payment tracking columns (`paid_at`, `refunded_at`, `active_razorpay_order_id`, `active_razorpay_payment_id`, `payment_gateway_notes`), `PAYMENT_PENDING` status & expanded payment states, `payment_attempts` & `payment_webhook_events` tables, hardened RPCs (`_create_validated_order`, `create_online_checkout_order`, `finalize_razorpay_payment_capture`, `record_razorpay_payment_state`, `place_order`, `transition_order_status`, `mark_counter_payment_collected`), and ADCET pilot configuration + deactivation of demo colleges/canteens. |
| `202612060007_registration_owner_notifications.sql` | Creates `public.registration_events` (admin-only RLS) and updates `handle_new_auth_user()` to insert a structured `registration_events` row, a `STUDENT_REGISTERED` audit log, and an in-app notification for every `platform_admin` account. |
| `202612060008_pilot_stale_college_order_guard.sql` | Refines `_create_validated_order` so returning accounts whose previously saved `selected_college_id` belongs to a deactivated legacy demo campus can still order cleanly on active pilot campus (`ADCET`), while active cross-campus mismatches remain blocked. |

> Note on local `.sql` numbering vs applied timestamps: the live database applied `202612060006` cleanly in modular chunks (`razorpay_schema_and_rls`, `razorpay_rpcs`, `pilot_canteen_adcet_setup`) followed by `registration_owner_notifications` and `pilot_stale_college_order_guard`.

---

## 3. Payment Security Invariants Enforced in PostgreSQL & RLS

1. **Server-Computed Totals:** `create_online_checkout_order` ignores any client-provided price or total and computes `subtotal_paise`, `charges_paise` (`0`), and `total_paise` directly from `public.menu_items.price_paise` in integer INR paise.
2. **Payment-Method Enforcement:** `place_order` rejects `RAZORPAY` calls directly from clients and rejects `PAY_AT_COUNTER` whenever `canteens.counter_payments_enabled = false`.
3. **Unpaid Order Kitchen Queue Isolation:**
   - RLS on `public.orders` and `public.order_items` restricts canteen staff (`is_canteen_staff_for(...)`) from seeing `PAYMENT_PENDING` orders or uncaptured `RAZORPAY` orders.
   - `transition_order_status` raises `P0001` if any caller tries to advance `PAYMENT_PENDING` or uncaptured online orders, and blocks staff from toggling `mark_payment_collected = true` on `RAZORPAY` orders.
   - `mark_counter_payment_collected` rejects `RAZORPAY` orders.
4. **Capture Integrity & Out-of-Order Monotonic Protection:**
   - `finalize_razorpay_payment_capture` verifies the `razorpay_order_id` exists in `payment_attempts` for that `order_id`, matches exact integer `total_paise`, promotes `PAYMENT_PENDING` → `PLACED` and `payment_status` → `CAPTURED` idempotently, sends the student `PLACED` notification, and logs `RAZORPAY_PAYMENT_CAPTURED`.
   - `record_razorpay_payment_state` rejects downgrading `CAPTURED` / `REFUNDED` back to `AUTHORIZED` or `FAILED` if webhooks arrive out of order.
   - Cancelling or rejecting a `CAPTURED` order preserves `payment_status = 'CAPTURED'` (never wiped) until an actual refund updates it to `'REFUNDED'` and stamps `refunded_at`.
5. **Security Column Guard:** `protect_canteen_security_columns()` prevents non-`platform_admin` staff from altering `is_pilot`, `online_payments_enabled`, `counter_payments_enabled`, `is_active`, or `college_id`.

---

## 4. Realtime & Registration Audit Tables

- **Realtime Publication (`supabase_realtime`):** Includes `orders`, `notifications`, `canteens`, `menu_items`, `canteen_staff`, and `payment_attempts`.
- **Owner Signup Notifications:** When a new user registers via Supabase Auth:
  - `public.profiles` row is created.
  - `public.registration_events` records `user_id`, `email`, `full_name`, `role`, `source`, `created_at`.
  - `public.audit_logs` records `STUDENT_REGISTERED`.
  - `public.notifications` dispatches an in-app notification to any `platform_admin` profile.
- **Historical Data Preservation:** Existing orders (5 historical orders from pre-pilot testing) and existing accounts are preserved intact with `colleges`/`canteens` softly deactivated (`is_active = false`).
