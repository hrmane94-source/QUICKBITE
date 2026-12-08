# QuickBite S6 — Razorpay Setup & Deployment Guide

This guide covers connecting Razorpay **Test Mode** (for internal pilot verification) and **Live Mode** (for real campus transactions) to QuickBite's Supabase Edge Functions and Student App.

> **Important Security Rule**
> Never put `RAZORPAY_KEY_SECRET` or `RAZORPAY_WEBHOOK_SECRET` in `apps/student-app/.env.local`, `apps/business-dashboard/.env.local`, `app.json`, or any client bundle. Only the public `razorpayKeyId` (`rzp_test_...` / `rzp_live_...`) is ever returned dynamically to the Student App by the `create-razorpay-order` Edge Function.

---

## 1. Prerequisites

1. A verified Razorpay merchant account (Test Mode keys work immediately before KYC/settlement completion; Live Mode requires Razorpay KYC approval).
2. Supabase CLI logged in with project deploy access for project `cvdrsinqiuvmanxvndwo` (`quickbite-production`).
3. Edge Function source files present in the repository:
   - `supabase/functions/_shared/razorpay.ts`
   - `supabase/functions/create-razorpay-order/index.ts`
   - `supabase/functions/verify-razorpay-payment/index.ts`
   - `supabase/functions/razorpay-webhook/index.ts`
   - `supabase/functions/get-payment-status/index.ts`

---

## 2. Generate Razorpay API Keys

1. Sign in to the [Razorpay Dashboard](https://dashboard.razorpay.com/).
2. Toggle **Test Mode** ON (or Live Mode when going live).
3. Go to **Account & Settings → API Keys → Generate Test Key** (or Regenerate Key).
4. Copy both values securely:
   - **Key ID**: `rzp_test_...` (or `rzp_live_...`) → `RAZORPAY_KEY_ID`
   - **Key Secret** → `RAZORPAY_KEY_SECRET`

---

## 3. Configure Supabase Edge Function Secrets

From the QuickBite repository root (`C:\Users\Harshad\PROJECTS\QUICKBITE`):

```bash
# 1. Authenticate Supabase CLI (interactive browser or token)
npx supabase login

# 2. Link repository to the existing QuickBite Supabase project
npx supabase link --project-ref cvdrsinqiuvmanxvndwo

# 3. Set Razorpay secrets (Test Mode first, then replace with Live Mode for production)
npx supabase secrets set \
  RAZORPAY_KEY_ID="rzp_test_REPLACE_ME" \
  RAZORPAY_KEY_SECRET="REPLACE_WITH_SECRET" \
  RAZORPAY_WEBHOOK_SECRET="REPLACE_WITH_WEBHOOK_SECRET"
```

---

## 4. Deploy the 4 Payment Edge Functions

Wait to configure the webhook URL until Step 5 below (or update `RAZORPAY_WEBHOOK_SECRET` immediately after creating the webhook):

```bash
npx supabase functions deploy create-razorpay-order --project-ref cvdrsinqiuvmanxvndwo --no-verify-jwt=false
npx supabase functions deploy verify-razorpay-payment --project-ref cvdrsinqiuvmanxvndwo --no-verify-jwt=false
npx supabase functions deploy get-payment-status --project-ref cvdrsinqiuvmanxvndwo --no-verify-jwt=false
npx supabase functions deploy razorpay-webhook --project-ref cvdrsinqiuvmanxvndwo --no-verify-jwt=true
```

> Notice why `razorpay-webhook` uses `--no-verify-jwt=true`: Razorpay's webhook servers do **not** send a Supabase user JWT. Instead, `razorpay-webhook/index.ts` authenticates every delivery via HMAC-SHA256 verification of the raw request body against the `X-Razorpay-Signature` header using `RAZORPAY_WEBHOOK_SECRET`.

---

## 5. Configure Razorpay Webhooks

1. Open **Razorpay Dashboard → Account & Settings → Webhooks → Add New Webhook**.
2. **Webhook URL**:
   ```text
   https://cvdrsinqiuvmanxvndwo.supabase.co/functions/v1/razorpay-webhook
   ```
3. **Secret**: Generate a strong random secret (e.g. 32+ characters) and store that exact same value in Supabase secrets as `RAZORPAY_WEBHOOK_SECRET` via `npx supabase secrets set RAZORPAY_WEBHOOK_SECRET="..."`.
4. **Subscribe to Events**:
   - `payment.authorized`
   - `payment.captured`
   - `payment.failed`
   - `refund.processed`
   - `order.paid`
5. Save the webhook and verify deliveries show HTTP `200` after a Test Mode payment.

---

## 6. End-to-End Test Mode Verification Checklist

Before switching to Live Mode on campus:

1. Ensure `ADCET Chougule's Cafe` is activated with at least one verified menu item (see [PILOT_CANTEEN_ONBOARDING.md](./PILOT_CANTEEN_ONBOARDING.md)).
2. Open the QuickBite Student App APK, select **ADCET**, add an item to cart, and tap **Pay Securely Online (Razorpay)**.
3. Verify `create-razorpay-order` returns HTTP `200` with `razorpayKeyId` (`rzp_test_...`) and opens native Razorpay Checkout.
4. Complete a Test Mode UPI/Netbanking/Card payment:
   - Success path: Student App verifies via `verify-razorpay-payment`, order promotes `PAYMENT_PENDING` → `PLACED` and `payment_status` → `CAPTURED`, and the Business Portal queue displays the paid order in realtime.
   - Cancelled/failed path: Order remains out of the kitchen queue (`PAYMENT_PENDING` / `FAILED`).
   - Re-check status: Reopening Order Tracking invokes `get-payment-status` to reconcile captured payments even if the client closed mid-redirect.
