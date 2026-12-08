# QuickBite S6 — ADCET Chougule's Cafe Pilot Canteen Onboarding Guide

## 1. Current Database Pilot State

QuickBite has been switched from multi-campus demo data to **ADCET pilot configuration**:

| Entity | ID | Status in `cvdrsinqiuvmanxvndwo` | Notes |
|---|---|---|---|
| **College: `ADCET`** | `11111111-1111-4111-8111-111111111104` | `is_active = true` | **Only** active college visible in the Student App. |
| **Canteen: `ADCET Chougule's Cafe`** | `22222222-2222-4222-8222-222222222205` | `is_pilot = true`, `online_payments_enabled = true`, `counter_payments_enabled = false`, `is_active = false`, `is_open = false` | **Staged cleanly with zero fabricated items, prices, hours, or staff.** |
| **Demo Colleges (COEP, PICT, MIT-WPU)** | `1111...1101..1103` | `is_active = false` | Softly deactivated; excluded from student discovery. |
| **Demo Canteens (4 demo outlets)** | `2222...2201..2204` | `is_active = false`, `is_open = false`, `is_pilot = false` | Softly deactivated; zero fake outlets appear in student browsing; historical test orders preserved. |

---

## 2. Why ADCET Chougule's Cafe Starts Inactive (`is_active = false`)

Per strict zero-fabrication policy, fake menu items, guessed pricing, invented timings, or synthetic staff accounts were **never inserted**.

Instead, the Student App and Business Portal display clear pilot onboarding states until the ADCET canteen owner supplies verified operational data and Razorpay credentials are configured:
- **Student App:** Shows **ADCET** as the active campus and displays an explicit **"ADCET Chougule's Cafe — Pilot Onboarding in Progress"** empty state until verified items and activation are completed.
- **Business Portal:** Displays an **ADCET Chougule's Cafe Pilot Readiness** notice explaining online-only checkout rules and menu setup before opening.

---

## 3. Verified Details Needed Before Going Live

Obtain directly from the owner/management of **ADCET Chougule's Cafe**:

1. **College & Outlet Metadata:**
   - Official city/address metadata for `ADCET` (`colleges.city`)
   - Exact campus building/location label (`canteens.location_label`)
   - Short tagline & description (`canteens.tagline`, `canteens.description`)
   - Real operating hours (`canteens.operating_hours`) & realistic pickup estimate (`canteens.estimated_pickup_minutes`)
2. **Real Staff / Owner Login Account:**
   - Have the canteen manager/owner register an account (or create via Supabase Dashboard Auth Users).
   - Assign `role = 'canteen_owner'` in `public.profiles` and insert an active row in `public.canteen_staff` for canteen `22222222-2222-4222-8222-222222222205`.
3. **Verified Menu & Pricing (INR integer paise):**
   - Categories (`menu_categories`)
   - Item names, veg/non-veg status (`is_veg`), prep estimate (`prep_minutes`), availability (`is_available`), and exact price in paise (`price_paise` = INR × `100`, e.g. `₹35` → `3500`).
4. **Razorpay Keys & Edge Functions:**
   - Complete `RAZORPAY_SETUP.md` (Test Mode first, then Live Mode once merchant KYC is active).

---

## 4. Activation SQL Template

Once all verified values are available, fill in `supabase/seed/activate_adcet_pilot_template.sql` and run it in Supabase SQL Editor (`cvdrsinqiuvmanxvndwo`), replacing every `<VERIFIED_...>` placeholder with real data.
