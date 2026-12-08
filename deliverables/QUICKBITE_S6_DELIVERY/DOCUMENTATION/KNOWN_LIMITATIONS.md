# QuickBite S6 — Known Limitations & External Blockers

Every item implemented in S6 has been honestly separated below between **implemented and verified in this workspace** versus **external dependencies awaiting credentials or owner data**.

---

## 1. Blocked / Pending External Credentials (Not Fabricated)

1. **Razorpay Test & Live Credentials (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`):**
   - **Status:** `BLOCKED_PENDING_CREDENTIALS`
   - **Impact:** Live Razorpay gateway order creation (`/v1/orders`), live UPI/card/netbanking checkout in the native SDK (`react-native-razorpay`), live signature verification (`verify-razorpay-payment`), and live webhook delivery (`razorpay-webhook`) could not be executed against Razorpay servers because API keys were not provided in this environment.
   - **What IS tested:** Server-side crypto/HMAC verification helpers (Vitest suite), database payment RPCs (`create_online_checkout_order`, `finalize_razorpay_payment_capture`, `record_razorpay_payment_state`, tamper/downgrade protections, `PAYMENT_PENDING` kitchen queue gating), and Android APK native `react-native-razorpay` linking + ProGuard + Hermes build.
   - **Resolution:** Follow [RAZORPAY_SETUP.md](./RAZORPAY_SETUP.md).

2. **Remote Supabase Edge Function Deployment (`supabase/functions/*`):**
   - **Status:** `PENDING_CLI_AUTH`
   - **Impact:** All 4 payment Edge Functions (`create-razorpay-order`, `verify-razorpay-payment`, `razorpay-webhook`, `get-payment-status`) and `_shared/razorpay.ts` are implemented in the repository and unit-tested locally, but have not been pushed to `https://cvdrsinqiuvmanxvndwo.supabase.co/functions/v1/*` because the MCP deployment tool serialized file arrays incorrectly (`[null]`) and `npx supabase` CLI is not authenticated with a personal `SUPABASE_ACCESS_TOKEN` in this terminal.
   - **Resolution:** Run `npx supabase login` + `npx supabase secrets set ...` + `npx supabase functions deploy ...` from [RAZORPAY_SETUP.md](./RAZORPAY_SETUP.md).

3. **Real ADCET Chougule's Cafe Menu, Hours & Staff Account:**
   - **Status:** `AWAITING_VERIFIED_BUSINESS_DATA`
   - **Impact:** Zero demo canteens are visible, and `ADCET Chougule's Cafe` (`22222222-2222-4222-8222-222222222205`) is staged with `is_active = false, is_open = false` so no fabricated prices or menu items appear to users.
   - **Resolution:** Populate and run `supabase/seed/activate_adcet_pilot_template.sql` using verified owner details (see [PILOT_CANTEEN_ONBOARDING.md](./PILOT_CANTEEN_ONBOARDING.md)).

---

## 2. Operational Notes for Pilot Launch

- **Debug Signing Key on `QuickBite-Student-Testing.apk`:** The standalone testing APK is signed with Android's testing debug keystore (`apps/student-app/android/app/debug.keystore`) with a bundled release JS/Hermes payload (`assembleRelease`) so it installs cleanly without Metro. **Before Google Play Store distribution**, generate a dedicated upload keystore and sign `release` builds with it.
- **Account Registration Email Confirmations & Owner Notifications:**
  - Every student signup triggers `handle_new_auth_user()`, creating rows in `profiles`, `registration_events`, `audit_logs`, and an in-app notification for `platform_admin` accounts.
  - External email/Push delivery (Resend/SMTP or FCM/APNs beyond Supabase Auth's confirmation email) is not configured yet; owner signup alerts currently live in `public.registration_events` and admin `public.notifications`.
- **Android Emulator & Physical Phone Testing:** The standalone APK targets `com.quickbite.student` and connects over HTTPS to Supabase (`cvdrsinqiuvmanxvndwo.supabase.co`), requiring active internet access on the device.
