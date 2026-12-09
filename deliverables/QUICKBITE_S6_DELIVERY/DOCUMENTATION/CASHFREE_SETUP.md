# QuickBite S6 — Cashfree Payment Gateway Setup & Deployment Guide

This guide covers connecting **Cashfree Payment Gateway** (`Sandbox` for pilot testing, `Production` for live campus orders) using Cashfree API `x-api-version: 2025-01-01` and `react-native-cashfree-pg-sdk`.

> **Important Security Rule**
> Never put `CASHFREE_SECRET_KEY`, `CASHFREE_APP_ID`, or `SUPABASE_SERVICE_ROLE_KEY` in `apps/student-app/.env.local`, `apps/business-dashboard/.env.local`, `app.json`, or Android APK builds. Only the ephemeral `payment_session_id` and `cf_order_id` are returned dynamically to the Student App after authentication and server-side total calculation.

---

## 1. Prerequisites

1. A verified Cashfree Payments merchant account (Sandbox App ID & Secret Key are available immediately in Cashfree Dashboard; Production keys activate after KYC/merchant onboarding).
2. Supabase CLI logged in with deploy permissions for project `cvdrsinqiuvmanxvndwo` (`quickbite-production`).
3. Database migration `supabase/migrations/202612090009_cashfree_payment_gateway.sql` applied cleanly.
4. Edge Function sources in the repository:
   - `supabase/functions/_shared/cashfree.ts`
   - `supabase/functions/create-cashfree-order/index.ts`
   - `supabase/functions/verify-cashfree-payment/index.ts`
   - `supabase/functions/cashfree-webhook/index.ts`
   - `supabase/functions/get-payment-status/index.ts`

---

## 2. Generate Cashfree API Credentials

1. Sign in to the [Cashfree Merchant Dashboard](https://merchant.cashfree.com/).
2. Switch to **Sandbox** (Test Environment) first — or **Production** when launching live.
3. Open **Developers → API Keys** (`Payment Gateway`).
4. Copy both credentials securely:
   - **App ID / Client ID** → `CASHFREE_APP_ID`
   - **Secret Key** → `CASHFREE_SECRET_KEY` (used for both REST API authentication and HMAC-SHA256 webhook signature verification).

---

## 3. Apply Migration, Configure Secrets & Deploy Edge Functions

From the QuickBite repository root (`C:\Users\Harshad\PROJECTS\QUICKBITE`):

```bash
# 1. Authenticate Supabase CLI & link project
npx supabase login
npx supabase link --project-ref cvdrsinqiuvmanxvndwo

# 2. Apply incremental Cashfree database migration (202612090009_cashfree_payment_gateway.sql)
npx supabase db push

# 3. Configure Cashfree secrets on Supabase (Sandbox first)
npx supabase secrets set \
  CASHFREE_APP_ID="REPLACE_WITH_CASHFREE_APP_ID" \
  CASHFREE_SECRET_KEY="REPLACE_WITH_CASHFREE_SECRET_KEY" \
  CASHFREE_ENV="sandbox"

# 4. Deploy all four Cashfree payment Edge Functions
npx supabase functions deploy create-cashfree-order --project-ref cvdrsinqiuvmanxvndwo
npx supabase functions deploy verify-cashfree-payment --project-ref cvdrsinqiuvmanxvndwo
npx supabase functions deploy get-payment-status --project-ref cvdrsinqiuvmanxvndwo
npx supabase functions deploy cashfree-webhook --project-ref cvdrsinqiuvmanxvndwo --no-verify-jwt
```

> Note why `cashfree-webhook` uses `--no-verify-jwt`: Cashfree's webhook servers do not attach a Supabase user JWT. Instead, `cashfree-webhook/index.ts` verifies `x-webhook-signature` against exact `Base64(HMAC-SHA256(x-webhook-timestamp + rawBody, CASHFREE_SECRET_KEY))` using constant-time byte comparison before processing any event.

---

## 4. Configure Cashfree Webhooks

1. Open **Cashfree Dashboard → Payment Gateway → Developers → Webhooks**.
2. Add the Supabase Edge Function webhook URL:
   ```text
   https://cvdrsinqiuvmanxvndwo.supabase.co/functions/v1/cashfree-webhook
   ```
3. Set Webhook API Version to **`2025-01-01`** (matching Edge Functions).
4. Enable notifications for:
   - Payment Success (`PAYMENT_SUCCESS_WEBHOOK`)
   - Payment Failed (`PAYMENT_FAILED_WEBHOOK`)
   - User Dropped (`PAYMENT_USER_DROPPED_WEBHOOK`)
   - Refund Status (`REFUND_STATUS_WEBHOOK`)

---

## 5. Sandbox Verification & Production Switch

1. Ensure `ADCET Chougule's Cafe` has at least one active verified menu item (see [PILOT_CANTEEN_ONBOARDING.md](./PILOT_CANTEEN_ONBOARDING.md)).
2. Open the Student App APK (`com.quickbite.student`), browse ADCET, add an item to cart, and tap **Pay Online**.
3. Verify the flow:
   - `create-cashfree-order` returns `{ order_id, cf_order_id, payment_session_id, environment: 'sandbox' }`.
   - `CFPaymentGatewayService.doWebPayment(CFSession)` launches Cashfree Checkout cleanly.
   - `onVerify()` triggers `verify-cashfree-payment`, which checks Cashfree `GET /pg/orders/{cf_order_id}` (`order_status === "PAID"`) and `GET /pg/orders/{cf_order_id}/payments` (`SUCCESS` matching exact server INR amount) before calling `finalize_cashfree_payment_capture`.
   - Only captured orders (`PAYMENT_PENDING -> PLACED`, `payment_status = 'CAPTURED'`) enter the Business Portal live kitchen queue.
4. Before live campus launch, update `CASHFREE_APP_ID`, `CASHFREE_SECRET_KEY`, and set `CASHFREE_ENV="production"` on Supabase (`npx supabase secrets set ...`).
