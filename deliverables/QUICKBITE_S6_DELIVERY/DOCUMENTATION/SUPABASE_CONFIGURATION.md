# QuickBite S6 — Supabase Configuration & Security Architecture

## 1. Connected Supabase Project

- **Project Reference:** `cvdrsinqiuvmanxvndwo`
- **Project Name:** `quickbite-production`
- **API URL:** `https://cvdrsinqiuvmanxvndwo.supabase.co`
- **Client Auth:** Public `EXPO_PUBLIC_SUPABASE_ANON_KEY` (Student App `.env.local`) and `VITE_SUPABASE_ANON_KEY` (Business Portal `.env.local`). Privileged keys (`SUPABASE_SERVICE_ROLE_KEY`, `CASHFREE_APP_ID`, `CASHFREE_SECRET_KEY`, `CASHFREE_ENV`) remain strictly inside Supabase Edge Function secrets.

---

## 2. Database Schema & Migrations

| Migration | Status on `cvdrsinqiuvmanxvndwo` | Purpose |
|---|---|---|
| `202612060006_razorpay_payments_and_pilot.sql` | Applied live | Base online payment schema (`PAYMENT_PENDING`, `payment_attempts`, `payment_webhook_events`), canteen governance trigger, hardened order/queue RLS & RPCs, ADCET pilot staging, and demo deactivation. |
| `202612060007_registration_owner_notifications.sql` | Applied live | Creates `public.registration_events` (admin-only RLS) and dispatches `platform_admin` notifications + `STUDENT_REGISTERED` audit logs on new auth signups. |
| `202612060008_pilot_stale_college_order_guard.sql` | Applied live | Allows returning students with deactivated legacy demo college IDs to place orders cleanly on active `ADCET` campus while preserving cross-campus blocking. |
| `202612090009_cashfree_payment_gateway.sql` | **Staged in repo — run `npx supabase db push` once CLI auth is configured** | Additive Cashfree migration: extends `orders.payment_method` to `'CASHFREE'` while preserving `'RAZORPAY'` & `'PAY_AT_COUNTER'` rows; adds `active_cf_order_id`, `active_cf_payment_id`, `active_payment_session_id`; extends `payment_attempts` & `payment_webhook_events` (`provider = 'CASHFREE'`, `cf_order_id`, `cf_payment_id`, `payment_session_id`, `gateway_environment`); adds `finalize_cashfree_payment_capture` & `record_cashfree_payment_state`; updates `_create_validated_order`, `place_order`, `create_online_checkout_order`, and `transition_order_status`. |

---

## 3. Payment Security Invariants Enforced in PostgreSQL & RLS

1. **Server-Computed Totals:** `create_online_checkout_order` ignores any client-provided price or total and computes `subtotal_paise`, `charges_paise` (`0`), and `total_paise` directly from `public.menu_items.price_paise` in integer INR paise.
2. **Gateway API Amount Formatting & Verification:** `create-cashfree-order` converts integer paise cleanly into 2-decimal INR (`paiseToCashfreeRupees`), and `verify-cashfree-payment` / `cashfree-webhook` / `get-payment-status` confirm Cashfree `order_status === 'PAID'` plus `SUCCESS` payment amount matching exact server integer `total_paise`.
3. **Unpaid Order Kitchen Queue Isolation:**
   - RLS on `public.orders` and `public.order_items` hides `PAYMENT_PENDING` and uncaptured online orders (`CASHFREE` / `RAZORPAY`) from `is_canteen_staff_for(...)`.
   - `transition_order_status` rejects advancing `PAYMENT_PENDING` or uncaptured online orders, and forbids marking online orders as collected at counter.
   - `mark_counter_payment_collected` rejects online payment methods.
4. **Capture Integrity & Out-of-Order Monotonic Protection:**
   - `finalize_cashfree_payment_capture` locks the order row, verifies exact `total_paise` and matching `payment_attempts.cf_order_id`, promotes `PAYMENT_PENDING -> PLACED` and `payment_status -> CAPTURED` idempotently, dispatches `PLACED` notifications, and logs `CASHFREE_PAYMENT_CAPTURED`.
   - `record_cashfree_payment_state` prevents late `FAILED` / `USER_DROPPED` webhooks from overwriting `CAPTURED` or `REFUNDED`, and preserves `CAPTURED` on order cancellation until an actual `REFUND_STATUS_WEBHOOK` (`SUCCESS`) sets `REFUNDED`.
5. **Security Column Guard:** `protect_canteen_security_columns()` prevents non-`platform_admin` staff from altering `is_pilot`, `online_payments_enabled`, `counter_payments_enabled`, `is_active`, or `college_id`.
