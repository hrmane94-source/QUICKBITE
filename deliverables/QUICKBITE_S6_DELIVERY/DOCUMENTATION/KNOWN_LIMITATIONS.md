# QuickBite S6 — Known Limitations & External Blockers

Every item implemented in S6 has been separated below between **implemented and verified in this workspace** versus **external dependencies awaiting CLI auth, credentials, or canteen owner data**.

---

## 1. Blocked / Pending External Setup (Not Fabricated)

1. **Cashfree API Credentials (`CASHFREE_APP_ID`, `CASHFREE_SECRET_KEY`, `CASHFREE_ENV`):**
   - **Status:** `BLOCKED_PENDING_CREDENTIALS`
   - **Impact:** Live Cashfree Sandbox `/pg/orders` creation, native Cashfree Checkout session completion (`doWebPayment`), server-side `GET /pg/orders/{order_id}` confirmation (`PAID`), and live Cashfree webhook deliveries could not be executed against Cashfree servers because Sandbox API credentials were not supplied in this session.
   - **What IS tested:** Shared Cashfree INR paise-to-rupees conversion, Zod schemas, constant-time HMAC-SHA256 Base64 webhook verification (`Vitest` 8/8 passing), and full Android native build/linking of `react-native-cashfree-pg-sdk` (`v2.5.2`) + `cashfree-pg-api-contract` (`v2.2.0`) with R8 ProGuard keep rules.
   - **Resolution:** Follow [CASHFREE_SETUP.md](./CASHFREE_SETUP.md).

2. **Supabase CLI Push & Edge Function Deployment (`202612090009` + 4 Functions):**
   - **Status:** `PENDING_CLI_AUTH`
   - **Impact:** `supabase/migrations/202612090009_cashfree_payment_gateway.sql` and the 4 Cashfree Edge Functions (`create-cashfree-order`, `verify-cashfree-payment`, `cashfree-webhook`, `get-payment-status`) are complete and verified in the repository, but require an interactive `npx supabase login` (or `SUPABASE_ACCESS_TOKEN`) locally to run `npx supabase db push`, `npx supabase secrets set`, and `npx supabase functions deploy`.
   - **Resolution:** Run the CLI commands documented in [CASHFREE_SETUP.md](./CASHFREE_SETUP.md).

3. **Real ADCET Chougule's Cafe Menu, Hours & Staff Account:**
   - **Status:** `AWAITING_VERIFIED_BUSINESS_DATA`
   - **Impact:** Zero demo canteens are visible, and `ADCET Chougule's Cafe` (`22222222-2222-4222-8222-222222222205`) remains staged with `is_active = false, is_open = false` so no fabricated prices or menu items appear to users.
   - **Resolution:** Populate and run `supabase/seed/activate_adcet_pilot_template.sql` using verified owner details (see [PILOT_CANTEEN_ONBOARDING.md](./PILOT_CANTEEN_ONBOARDING.md)).

---

## 2. Operational Notes for Pilot Launch

- **Debug Signing Key on `QuickBite-Student-Testing.apk`:** The standalone testing APK is signed with Android's testing `debug.keystore` with a bundled release JS/Hermes payload (`assembleRelease`) so it installs cleanly without Metro. Before Google Play Store distribution, generate a dedicated upload keystore and sign `release` builds with it.
- **Historical Data Preserved:** Existing `PAY_AT_COUNTER` orders (5 historical orders) and legacy `RAZORPAY` schema columns remain safely preserved in PostgreSQL and readable in both apps for backward compatibility.
