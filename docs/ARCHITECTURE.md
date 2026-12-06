# QuickBite — System Architecture Specification

> **Document Version:** 1.3.0  
> **Last Updated Milestone:** 08 — Student Mobile App Foundation & Native Android Build  
> **Status:** Architectural Baseline — Active Development  

---

## 1. System Overview

QuickBite is an event-driven, real-time client-server platform designed for high-concurrency burst workloads typical of college campus dining hours. The architecture leverages a monorepo structure housing a React Native / Expo mobile client, a React / TypeScript business dashboard, shared validation logic, and a cloud-native Supabase (PostgreSQL 15+) backend.

```mermaid
graph TD
    subgraph Clients["Client Applications"]
        StudentApp["Student Mobile App<br/>(React Native / Expo)"]
        BizDash["Business Dashboard<br/>(React / TypeScript)"]
    end

    subgraph Edge["Gateway & Edge Layer"]
        SupabaseAuth["Supabase Auth<br/>(Phone OTP / JWT)"]
        EdgeFuncs["Supabase Edge Functions<br/>(Deno / TypeScript)<br/>- UPI Webhook Verification<br/>- OCR Document Extraction"]
    end

    subgraph Realtime["Synchronization Layer"]
        SupabaseRealtime["Supabase Realtime Engine<br/>(WebSockets / PostgreSQL CDC)"]
    end

    subgraph Data["Database & Storage Layer"]
        PostgreSQL[("PostgreSQL 15+ Database<br/>- Row Level Security (RLS)<br/>- Stored Procedures & Triggers")]
        Storage[("Supabase Storage<br/>- Food Photography<br/>- Encrypted ID Cards")]
    end

    subgraph External["External Services"]
        UPIProviders["UPI PSP Apps<br/>(GPay, PhonePe, Paytm, CRED)"]
        OCRService["OCR Engine<br/>(ML Vision Extraction)"]
    end

    StudentApp -->|GraphQL / REST / JWT| PostgreSQL
    StudentApp -->|Subscribe Order Updates| SupabaseRealtime
    StudentApp -->|Deep-Link Payment Intent| UPIProviders
    StudentApp -->|Upload ID Scan| EdgeFuncs

    BizDash -->|REST / JWT| PostgreSQL
    BizDash -->|Subscribe Live KDS Queue| SupabaseRealtime

    EdgeFuncs -->|Verify Webhooks / S2S| UPIProviders
    EdgeFuncs -->|Process Extraction| OCRService
    EdgeFuncs -->|Direct Mutations| PostgreSQL

    PostgreSQL -->|Change Data Capture (CDC)| SupabaseRealtime
```

---

## 2. Monorepo Organization & npm Workspaces Architecture

### 2.1. Rationale: Why QuickBite Uses a Monorepo
QuickBite is an interconnected ecosystem comprising a cross-platform consumer mobile app, a kitchen operator dashboard, shared domain logic, and a cloud-native database backend. A monorepo configuration delivers distinct operational advantages:
1. **Single Source of Truth for Domain Contracts:** Eliminates data drift between the student ordering frontend and the kitchen management backend by sharing Zod schemas, TypeScript interfaces, and order state definitions directly from `packages/shared`.
2. **Atomic Schema Evolution:** When a database migration alters order or menu schemas, both client applications and shared types are updated in a single atomic commit, eliminating version mismatches.
3. **Consolidated Tooling & Standards:** Enforces uniform formatting via `.editorconfig`, unified TypeScript baseline rules via `tsconfig.base.json`, and centralized CI/CD scripts without managing independent package registries or private npm feeds.

### 2.2. npm Workspaces Configuration
The root repository is configured as an npm workspaces monorepo via `package.json` (`name: "quickbite-workspace"`):

```json
{
  "name": "quickbite-workspace",
  "version": "0.1.0",
  "private": true,
  "workspaces": [
    "apps/*",
    "packages/*"
  ],
  "engines": {
    "node": ">=20.0.0",
    "npm": ">=10.0.0"
  }
}
```

```text
QUICKBITE/
├── package.json              # Monorepo root manifest (npm workspaces definition)
├── tsconfig.base.json        # Shared baseline TypeScript compiler options
├── .editorconfig             # Universal cross-editor formatting specifications
├── apps/
│   ├── student-app/          # [ACTIVE — Native Dev Build & Expo Go] Mobile client (React Native 0.88.1 + Expo SDK 58)
│   └── business-dashboard/   # [ACTIVE — Prototype] Web SPA for canteen operators (React 19.3 + TypeScript + Vite)
├── packages/
│   └── shared/               # [IMPLEMENTED] @quickbite/shared (Zod 4 schemas, enums, & inferred types)
├── supabase/
│   ├── migrations/           # [PLANNED] Versioned SQL migrations (RLS, schema, triggers)
│   ├── functions/            # [PLANNED] Serverless Edge Functions (Deno / TypeScript)
│   └── seed/                 # [PLANNED] Development seed datasets (campuses, menus)
├── docs/                     # Architectural, product, and design specifications
└── design/                   # Brand tokens, UI references, and exports
```

### 2.3. Workspace Boundaries & Responsibilities

| Workspace / Directory | Target Technology | Scope & Responsibilities | Dependencies & Architectural Boundaries |
| :--- | :--- | :--- | :--- |
| **`apps/student-app`** | React Native 0.88.1, Expo SDK 58, TypeScript | [ACTIVE — Native Dev Build & Expo Go] Student consumer app: OTP authentication, OCR ID scanning, menu discovery, cart, UPI payments, live digital token tracking. Verified via native development build (Expo CNG) on Android Studio emulator and via Expo Go on physical device. Full QuickBite application UI is planned for upcoming milestones. | Consumes `@quickbite/shared`. Never imports dashboard code. Retains Expo's dedicated `tsconfig.json`. |
| **`apps/business-dashboard`** | React 19.3, TypeScript, Vite | [ACTIVE — Prototype] Kitchen & admin portal: Order overview metrics, status filters (`All`, `New`, `Preparing`, `Ready`, `Completed`), and single-step lifecycle actions (`CONFIRMED → ACCEPTED → PREPARING → READY_FOR_PICKUP → COMPLETED`) using independent local sample orders. | Consumes `@quickbite/shared`. Never imports mobile app code. |
| **`packages/shared`** | TypeScript + Zod 4 | [IMPLEMENTED] Domain interfaces, order status enums, Zod validation schemas, business constants, currency formatters. | Zero UI or framework dependencies. Extends `tsconfig.base.json`. Consumed directly via npm workspace linking. |
| **`supabase/`** | PostgreSQL 15+, Deno | [PLANNED] Cloud backend: SQL DDL migrations, Row Level Security (RLS) rules, seed fixtures, and Deno Edge Functions. | Decoupled from the Node.js workspace hierarchy; managed via Supabase CLI and SQL tooling. |

> [!NOTE]
> *Implementation Status:* The shared package `@quickbite/shared` is implemented and linked via npm workspaces. The student app (`apps/student-app`) is **ACTIVE** — initialized with Expo SDK 58 and React Native 0.88.1, configured with full native Android build toolchain (SDK 37, JDK 17, CMake 3.31.6, Ninja 1.12.1), passed 20/20 Expo Doctor checks, and verified on the Android Studio emulator. Full QuickBite application UI screens are planned for upcoming milestones. The business dashboard and Supabase migrations remain planned.

### 2.4. Monorepo Development Workflow
The root workspace provides unified orchestration scripts executing recursively across available packages using npm's `--workspaces --if-present` flags:
* **`npm run typecheck`**: Executes type checking across all workspace packages defining a `typecheck` script without failing on packages that omit it.
* **`npm run lint`**: Executes static code linting across all workspace packages defining a `lint` script.
* **`npm run test`**: Runs unit and integration test runners across all workspace packages defining a `test` script.

### 2.5. Baseline TypeScript Architecture (`tsconfig.base.json`)
The root `tsconfig.base.json` provides a shared configuration for Node/TypeScript packages (such as `packages/shared`):
* **Target & Library:** `ES2022` target with modern ECMAScript feature support.
* **Module Resolution:** `module: "ESNext"` paired with `"moduleResolution": "bundler"` for modern packaging and bundler compatibility.
* **Type Safety:** `"strict": true`, `"forceConsistentCasingInFileNames": true`, `"skipLibCheck": true`.
* **Zero Overhead:** `"noEmit": true` preventing unintended code generation at the root level.
* **Expo Independence:** The student mobile app in `apps/student-app` is intentionally not bound to this base configuration; it will extend Expo's official `@expo/tsconfig.base` upon app scaffolding to guarantee seamless Metro bundler integration.

### 2.6. Shared Package Architecture (`@quickbite/shared`)

#### Purpose
`@quickbite/shared` is a source-first, framework-agnostic TypeScript package that acts as the single source of truth for all domain entities, validation rules, enums, and data transfer objects (DTOs) across the QuickBite monorepo.

#### Why Zod 4 is Used
* **Unified Schema & Type Definition:** Eliminates duplication by defining validation logic once and inferring static TypeScript types via `z.infer`.
* **Runtime Boundary Safety:** Provides foolproof parsing and validation at network boundaries (REST requests, WebSocket messages, client form submissions).
* **Zero Client Framework Binding:** Operates cleanly in React Native (Expo Metro), React Web (Vite), and serverless Edge Functions (Deno).
* **Lightweight & Fast:** Zod 4 delivers a streamlined footprint with near-zero runtime overhead when schemas are parsed.

#### Domain Schema Organisation
```text
packages/shared/src/
├── index.ts                  # Public package entry point
├── schemas/
│   ├── index.ts              # Schema barrel export
│   ├── common.ts             # UUIDs, ISO timestamps, currency, domain enums
│   ├── college.ts            # College entity, create & update schemas
│   ├── canteen.ts            # Canteen entity, create & update schemas
│   ├── student.ts            # Student profile schema (privacy-compliant)
│   ├── menu-item.ts          # Menu item catalog schemas (prices in integer paise)
│   ├── order.ts              # Order and OrderItem schemas, cross-field refinements, totals
│   ├── token.ts              # Digital token number and status schemas
│   └── payment.ts            # Payment record and status schemas
└── types/
    └── index.ts              # Inferred TypeScript types via z.infer
```

#### Cross-Field Validation Refinements (Milestone 07 — Audit Resolution)
`order.ts` enforces two critical cross-field invariants using Zod `.refine()`:

1. **Order Item Total Integrity** — Ensures `totalPricePaise === quantity × unitPricePaise` for every line item. Prevents mismatched price snapshots from reaching the checkout stage:
```typescript
orderItemSchema.refine(
  (item) => item.totalPricePaise === item.quantity * item.unitPricePaise,
  { message: 'totalPricePaise must equal quantity multiplied by unitPricePaise', path: ['totalPricePaise'] }
)
```

2. **Order Subtotal Integrity** — Ensures `subtotalPaise === sum(items[].totalPricePaise)`. Guards against subtotal drift across line-item additions or server-side mutations:
```typescript
orderSchema.refine(
  (order) => order.subtotalPaise === order.items.reduce((sum, item) => sum + item.totalPricePaise, 0),
  { message: 'subtotalPaise must equal the sum of all item totalPricePaise values', path: ['subtotalPaise'] }
)
```

> [!NOTE]
> `totalPaise` is intentionally preserved alongside `subtotalPaise` to accommodate future checkout breakdowns (e.g. convenience fees, packaging charges, applied discounts, GST). These breakdown fields will be introduced during payment workflow implementation (planned Milestone 11/12). The divergence between `subtotalPaise` and `totalPaise` is not validated at this stage.

#### Application Consumption Pattern
Both consumer and business applications consume shared definitions directly via the workspace alias:
```typescript
import {
  orderSchema,
  type Order,
  type OrderStatus,
  orderStatusSchema,
  createOrderInputSchema,
} from '@quickbite/shared';

// Parse incoming WebSocket or REST payload — includes cross-field refinements
const validatedOrder: Order = orderSchema.parse(rawPayload);
```

#### Distinction: Shared Schemas vs. Supabase Database Validation
It is critical to distinguish application-layer validation from future database-layer enforcement:
1. **`@quickbite/shared` (Application Layer):** Validates user input before network transmission and verifies API responses at runtime within the client apps. Enforces business formats (regex for Indian phone numbers, character lengths, integer paise currency), and cross-field arithmetic invariants (item total, subtotal sum).
2. **Supabase / PostgreSQL (Database Layer - Upcoming):** Enforces relational referential integrity (`FOREIGN KEY`), transactional isolation, check constraints (e.g. `CHECK (total_paise >= 0)`), Row Level Security (RLS) policies, and immutable audit triggers. Shared schemas do not replace database constraints; they complement them by catching malformed data at the client perimeter before it reaches the database.

### 2.7. Student Application Architecture (`apps/student-app`)

#### Status
**ACTIVE — Native Android Development Build & Expo Go.**
- Native development build installation verified on **Android Studio emulator**.
- Early JavaScript bundle testing verified on physical Android device via **Expo Go**.
- *Constraints:* No physical-device native installation claimed; no production APK/AAB readiness claimed (release signing, code shrinking/minification, and Play Store distribution are deferred to Milestone 15).

#### Native Build Toolchain & Environment
The native Android development build was compiled using Expo Continuous Native Generation (CNG):
- **Expo CNG Workflow:** `npx expo prebuild` / `expo run:android` generates ephemeral native Android project files that are excluded from version control via `.gitignore`.
- **Android SDK:** API Level 37 (Target & Compile SDK) with Android Build Tools.
- **Java Development Kit:** JDK 17 (Eclipse Temurin / OpenJDK 17).
- **Native Build Tools:** CMake 3.31.6 and Ninja 1.12.1 for C++ compilation and React Native New Architecture worklets.
- **Windows Path Resolution:** Windows long-path limitation resolved (`core.longpaths = true` and shortened build output paths) to support deeply nested React Native and CMake intermediate artifacts.
- **Diagnostics & Governance:** Passed 20/20 checks on `npx expo-doctor` with zero errors or warnings.

#### Execution Environment & Distribution Distinction
| Dimension | Expo Go (Early Testing) | Native Development Build (Milestone 08) | Standalone APK / AAB (Production Milestone 15) |
| :--- | :--- | :--- | :--- |
| **Verification Target** | Physical Android device | **Android Studio emulator** | Physical Android devices / Play Store |
| **Execution Model** | JS bundle in Expo Go app container | Full native compilation via Expo CNG | Standalone optimized native binary |
| **Package Identifier** | Generic Expo Go host identity | `com.quickbite.student` | `com.quickbite.student` (Play Store verified) |
| **Native Modules** | Restricted to Expo Go standard set | All native libraries, CMake C++ worklets | All native libraries & custom extensions |
| **Build Tooling** | Expo Go app (no local compiler needed) | Android SDK 37, JDK 17, CMake 3.31.6, Ninja 1.12.1 | Expo EAS Build / CI release pipeline |
| **Production Readiness**| ❌ No (development container only) | ❌ No (debug development build only) | ✅ Yes (signed release AAB/APK) |

#### Application Identity
Configured in `apps/student-app/app.json`:

| Field | Value | Notes |
| :--- | :--- | :--- |
| `name` | `QuickBite` | Application display name |
| `slug` | `quickbite-student` | Expo project slug (URL-safe) |
| `scheme` | `quickbite` | Deep-linking URI scheme (`quickbite://`) |
| `orientation` | `portrait` | Portrait-locked for optimal order flow UX |
| `userInterfaceStyle` | `light` | Light mode enforced — QuickBite brand is light-first |
| `android.package` | `com.quickbite.student` | **Provisional** — verify uniqueness on Google Play Console before production publishing |

#### Framework & Runtime
| Attribute | Value |
| :--- | :--- |
| **Expo SDK** | 58 (`~58.0.23`) |
| **React Native** | 0.88.1 |
| **React** | 19.3.0 |
| **Navigation** | Expo Router (`~58.0.30`, file-based routing) |
| **Source root** | `apps/student-app/src/` |
| **Entry Point** | `main: "expo-router/entry"` in `package.json` |
| **Shared Domain** | `@quickbite/shared` (`^0.1.0`, npm workspace link) |

#### Directory Structure
```text
apps/student-app/
├── app.json                        # Official application identity (QuickBite, com.quickbite.student)
├── package.json                    # App-level dependencies (Expo SDK 58, React Native 0.88.1)
├── tsconfig.json                   # Extends @expo/tsconfig.base (independent from root)
├── expo-env.d.ts                   # Expo Router typed routes declaration
├── src/
│   ├── app/                        # Expo Router file-based screen routes
│   │   ├── _layout.tsx             # Root stack: AuthProvider, CartProvider, ThemeProvider, boot auth redirect
│   │   ├── (auth)/                 # Authentication & onboarding stack (prototype UI)
│   │   │   ├── _layout.tsx         # Auth stack navigator
│   │   │   ├── welcome.tsx         # Welcome screen, legal modal, __DEV__ sample app preview
│   │   │   ├── login.tsx           # Email/password login form + Zod validation
│   │   │   ├── register.tsx        # Student signup + college picker + Terms consent
│   │   │   ├── forgot-password.tsx # Recovery instructions & email validation
│   │   │   ├── reset-password.tsx  # Deep-link token check & new password form
│   │   │   └── select-college.tsx  # Campus search, active/unavailable cards, onboarding state
│   │   ├── (tabs)/                 # Bottom tab navigator (Home, Orders, Profile)
│   │   │   ├── _layout.tsx         # Tabs wrapper rendering custom Deep Teal AppTabs
│   │   │   ├── index.tsx           # Home screen (campus selector, search, featured canteen, popular carousel)
│   │   │   ├── orders.tsx          # Orders tab (session history + Track order navigation)
│   │   │   └── profile.tsx         # Profile tab (auth status, Sign In/Create Account, Change Sample College)
│   │   ├── canteen/[id].tsx        # Canteen Menu (header, availability, search, scrollable categories, add/steppers)
│   │   ├── cart.tsx                # Cart / Your order (integer-paise breakdown, steppers, empty state)
│   │   ├── checkout.tsx            # Dedicated Checkout (pickup info, summary, Pay at Counter / UPI Prototype, Place Order)
│   │   ├── order-confirmation.tsx  # Order Confirmation (prominent pickup token, order snapshot, View My Orders / Home)
│   │   └── order-tracking.tsx      # Order Tracking (vertical status timeline, prominent ready token, prototype simulation)
│   ├── components/
│   │   ├── auth/                   # Reusable auth UI (AuthHeader, AuthInput, PasswordInput, PrimaryAuthButton, FormErrorMessage, CollegeSelectionCard)
│   │   ├── app-icon.tsx            # Expo Symbols Material/SF icon wrapper
│   │   ├── app-tabs.tsx            # Deep Teal bottom tab bar (Expo SDK 58 emitter + navigateToTab)
│   │   ├── floating-cart-bar.tsx   # Floating Deep Teal cart summary bar
│   │   ├── food-thumbnail.tsx      # Expo Image food thumbnails & canteen hero banner with fallbacks
│   │   └── animated-icon.tsx       # Splash overlay & animated icon helpers
│   ├── constants/
│   │   └── theme.ts                # QuickBite ColorTokens, Spacing, Radii, Fonts
│   ├── data/
│   │   └── sample-catalog.ts       # Structured sample campuses (active + coming soon), canteens, menu items
│   ├── services/
│   │   └── auth-service.ts         # StudentAuthService contract + prototypeAuthService (S5 Supabase swap point)
│   ├── state/
│   │   ├── auth-context.tsx        # AuthProvider, useAuth, useProtectedRouteState (no fake sessions)
│   │   └── cart-context.tsx        # Reducer-based in-memory CartProvider (cart + session orders + token generator)
│   └── utils/
│       └── auth-validation.ts      # Zod 4 auth form schemas & password strength scorer
└── assets/
    └── images/food/                # Local bundled food & canteen photography (.jpg)
```

#### Navigation & State Architecture
- **Entry Point:** `expo-router/entry` (defined in `package.json`)
- **Root Stack** (`src/app/_layout.tsx`): Wraps the app in `AuthProvider`, `CartProvider`, and `ThemeProvider`, rendering `(auth)`, `(tabs)`, `canteen/[id]`, `cart`, `checkout`, `order-confirmation`, and `order-tracking`. A one-time boot redirect sends unauthenticated cold launches to `/(auth)/welcome`; `useProtectedRouteState()` prepares reactive route guarding for S5 Supabase Auth.
- **Auth Service & Validation (`src/services/auth-service.ts`, `src/utils/auth-validation.ts`):** Defines `StudentAuthService` (`getSession`, `signIn`, `register`, `requestPasswordRecovery`, `completePasswordReset`, `signOut`) backed by `prototypeAuthService` (`BACKEND_NOT_CONNECTED` / `INVALID_RECOVERY_LINK`, never issuing fake tokens). Form schemas align with `@quickbite/shared` `studentSchema` without collecting sensitive IDs.
- **Tab Bar** (`src/components/app-tabs.tsx`): Custom Deep Teal (`#073B3A`) tab bar with Fresh Mint (`#B9F5D0`) active pill for `Home`, `Orders`, and `Profile`, wired to Expo SDK 58's `emitter.emit` and `navigateToTab(route.key)`.
- **Cart & Order State** (`src/state/cart-context.tsx`): Lightweight React Context + `useReducer` managing `selectedCampusId`, `cartCanteenId`, `quantities`, `orders`, and `orderSequence`. All monetary calculations (`lineTotalPaise`, `subtotalPaise`, `chargesPaise`, `totalPaise`) use integer paise (`₹50 = 5000` paise) with zero floating-point arithmetic.
- **Order Snapshot & Pickup Token:** `placeOrder(paymentMethod)` creates an immutable `PlacedOrder` snapshot (canteen details, item snapshots, integer-paise totals, `CONFIRMED` status, timestamp, unique ID `QB-YYMMDD-...`, and readable pickup token e.g. `C-101`), prepends it to session `orders`, and clears the cart atomically.
- **Shared Order Lifecycle Contract (`@quickbite/shared/src/order-lifecycle.ts`):** Defines `PROTOTYPE_ORDER_STATUSES` (`CONFIRMED → ACCEPTED → PREPARING → READY_FOR_PICKUP → COMPLETED`), `ORDER_STATUS_META`, `ORDER_NEXT_STATUS`, `ORDER_NEXT_ACTION_LABEL`, `canTransitionOrderStatus`, `advanceOrderStatus` (rejecting skipped stages, backward moves, and updates after `COMPLETED`), and `formatPaiseToInr`.
- **Business Dashboard (`apps/business-dashboard`):** Vite + React + TypeScript web SPA using QuickBite brand tokens (`#073B3A`, `#B9F5D0`, `#FAF9F4`, `#202726`), `useDashboardOrders` reducer state, overview metric cards, status filter tabs, search, and step-by-step kitchen order progression.
- **Cross-App Limitation:** Both `apps/student-app` and `apps/business-dashboard` maintain independent local sample state in prototype mode. Status changes in the Business Dashboard do not sync to the Student App until Supabase and Realtime channels are integrated.

#### Key Dependencies (`apps/student-app`)
| Package | Version | Purpose |
| :--- | :--- | :--- |
| `expo` | ~58.0.23 | Expo SDK platform runtime |
| `expo-router` | ~58.0.30 | File-based navigation |
| `expo-splash-screen` | ~58.0.13 | Animated launch screen |
| `react-native-reanimated` | 4.7.1 | UI-thread 60 FPS animations |
| `react-native-gesture-handler` | ~3.3.0 | Native gesture system |
| `@expo/ui` | ~58.0.27 | Expo UI components |
| `expo-image` | ~58.0.18 | Optimized image rendering |
| `@quickbite/shared` | ^0.1.0 | Workspace-linked domain schemas |

---

## 3. Data Architecture & Entity Relationship Model

The database schema is modeled around campus multi-tenancy, multi-stall canteens, catalog versioning, and real-time order state lifecycles:

```mermaid
erDiagram
    COLLEGES ||--o{ CANTEENS : hosts
    COLLEGES ||--o{ STUDENTS : enrolls
    CANTEENS ||--o{ MENU_CATEGORIES : organizes
    CANTEENS ||--o{ CANTEEN_STAFF : employs
    CANTEENS ||--o{ ORDERS : receives
    MENU_CATEGORIES ||--o{ MENU_ITEMS : contains
    ORDERS ||--|{ ORDER_ITEMS : includes
    MENU_ITEMS ||--o{ ORDER_ITEMS : ordered_as
    ORDERS ||--|| DIGITAL_TOKENS : generates
    ORDERS ||--|| PAYMENTS : settled_by
    STUDENTS ||--o{ ORDERS : places

    COLLEGES {
        uuid id PK
        string name
        string city
        string state
        string campus_code
        boolean is_active
        timestamp created_at
    }

    CANTEENS {
        uuid id PK
        uuid college_id FK
        string name
        string stall_number
        string contact_phone
        boolean is_accepting_orders
        int default_prep_minutes
        jsonb operating_hours
        timestamp created_at
    }

    STUDENTS {
        uuid id PK
        uuid college_id FK
        string auth_user_id FK
        string full_name
        string phone
        string email
        string roll_number
        string department
        boolean is_id_verified
        timestamp created_at
    }

    MENU_ITEMS {
        uuid id PK
        uuid canteen_id FK
        uuid category_id FK
        string name
        string description
        numeric price
        string image_url
        boolean is_available
        boolean is_veg
        int prep_time_minutes
        timestamp updated_at
    }

    ORDERS {
        uuid id PK
        uuid student_id FK
        uuid canteen_id FK
        string order_number
        string status
        numeric total_amount
        timestamp pickup_scheduled_for
        timestamp estimated_ready_at
        timestamp created_at
    }

    DIGITAL_TOKENS {
        uuid id PK
        uuid order_id FK
        string token_display_code
        string qr_hash
        boolean is_redeemed
        timestamp redeemed_at
    }

    PAYMENTS {
        uuid id PK
        uuid order_id FK
        numeric amount
        string payment_gateway
        string transaction_ref
        string status
        timestamp verified_at
    }
```

---

## 4. Real-time Order State Machine

Order state management follows a deterministic finite state machine (FSM) enforced via PostgreSQL check constraints and triggers:

```mermaid
stateDiagram-v2
    [*] --> PLACED: Order placed (UPI webhook in S5; simulated in prototype)
    PLACED --> ACCEPTED: Kitchen acknowledges order
    PLACED --> REJECTED: Canteen declines before acceptance (PLACED only)
    PLACED --> CANCELLED: Student cancels before preparation begins
    ACCEPTED --> PREPARING: Kitchen staff taps "Start Preparing"
    ACCEPTED --> CANCELLED: Student cancels before preparation starts
    PREPARING --> READY_FOR_PICKUP: Dish prepared; Student ready for counter pickup
    READY_FOR_PICKUP --> COMPLETED: Token verified & meal collected
    COMPLETED --> [*]
    CANCELLED --> [*]
    REJECTED --> [*]
```

### State Definitions & Trigger Behaviors
Shared domain source of truth: `packages/shared/src/order-lifecycle.ts` (`ALL_ORDER_STATUSES`, `ORDER_PROGRESS_STATUSES`, `canCancelOrder`, `canRejectOrder`, `advanceOrderStatus`, `cancelOrderStatus`, `rejectOrderStatus`).
1. **`PLACED`**: Initial state created on checkout. Eligible for student cancellation or pre-acceptance canteen rejection.
2. **`ACCEPTED`**: Canteen accepts the order. Still eligible for pre-preparation student cancellation; canteen rejection is locked.
3. **`PREPARING`**: Kitchen actively prepares the order. Cancellation is locked for students.
4. **`READY_FOR_PICKUP`**: Meal ready at pickup counter (`pickupToken` highlighted).
5. **`COMPLETED`**: Terminal state after counter token verification and pickup.
6. **`CANCELLED`**: Terminal state when cancelled before kitchen preparation starts (`PLACED` or `ACCEPTED`).
7. **`REJECTED`**: Terminal state when a canteen declines a `PLACED` order before acceptance.

---

## 5. Integration Architecture

### 5.1. UPI Payment Integration Flow
To guarantee sub-second checkout speed for Indian students, QuickBite adopts an **Intent Deep-Linking + Server Webhook Verification** flow:
1. Student confirms cart; client requests an order payment intent from Supabase Edge Function `create-payment-intent`.
2. Edge function generates a verifiable payment session with a unique reference (`TXN_...`).
3. Client triggers Android UPI Intent chooser (Google Pay, PhonePe, Paytm, CRED).
4. Student authorizes transaction with UPI PIN in their preferred banking application.
5. Payment Gateway dispatches cryptographic webhook to `verify-payment-webhook` Supabase Edge Function.
6. Function verifies signature, updates `orders.status` to `PLACED`, and issues the digital token via atomic SQL transaction.

### 5.2. OCR College ID Processing Pipeline
1. Student captures ID card using React Native camera component with rectangular viewfinder bounds.
2. Image is compressed on-device (< 350 KB WebP) and transmitted to the `extract-student-id` Edge Function.
3. Edge Function runs text recognition to isolate Name, Roll No., and Department.
4. Extracted payload returns to client for instant student confirmation and profile auto-fill.

---

## 6. Real-time Synchronization Architecture

QuickBite utilizes **Supabase Realtime** backed by PostgreSQL Change Data Capture (CDC):

* **Channel: `canteen:{canteen_id}:kitchen`**
  * Subscribed to by the Business Dashboard KDS.
  * Receives instantaneous payloads when new rows appear in `orders` where `canteen_id = :id` and `status = 'PLACED'`.
* **Channel: `order:{order_id}:student`**
  * Subscribed to by the Student App Active Order screen.
  * Receives updates on `status`, `estimated_ready_at`, and preparation progress rings.
* **Presence Channel: `canteen:{canteen_id}:occupancy`**
  * Lightweight tracking of active in-queue students to calculate real-time queue congestion indices.

---

## 7. Security & Compliance Architecture

* **PostgreSQL Row Level Security (RLS):**
  * Students can only read and write their own orders, tokens, and profiles.
  * Canteen staff can only view and mutate orders belonging to their assigned canteen.
  * Public access is strictly restricted to active menu items and canteen profiles.
* **Cryptographic Token Verification:**
  * Tokens contain a HMAC-SHA256 hash incorporating the `order_id`, `student_id`, and `canteen_salt`.
  * Scanning verifies the hash server-side to prevent counterfeiting or duplicated chits.
* **Environment Isolation:**
  * Strict separation of credentials via environment variables (`.env.example` template provided; actual secrets never checked into Git).

---

## 8. Student Profile, Notifications & Push Preparation Architecture (S4)

* **Shared Notification Contract (`packages/shared/src/schemas/notification.ts`):**
  * `NOTIFICATION_TYPES` (`ORDER_PLACED`, `ORDER_ACCEPTED`, `ORDER_PREPARING`, `ORDER_READY`, `ORDER_COMPLETED`, `ORDER_CANCELLED`, `ORDER_REJECTED`, `GENERAL`, `PROMOTIONAL`), `studentNotificationSchema` (`id`, `title`, `message`, `type`, `createdAt`, `isRead`, optional `relatedOrderId`, optional `actionRoute`, optional `isSample`), and `notificationPreferencesSchema` (`DEFAULT_NOTIFICATION_PREFERENCES` with order toggles defaulting `true`, `generalAnnouncements: true`, and `promotionalOffers: false`).
* **Decoupled Notification Service & Context (`apps/student-app/src/services/notification-service.ts`, `src/state/notification-context.tsx`):**
  * `StudentNotificationService` defines `listNotifications`, `markAsRead`, `markAllAsRead`, `getPreferences`, and `updatePreferences`. S4 binds `prototypeNotificationService` with schema-validated local sample alerts bucketed by `Today`, `Yesterday`, and `Earlier`.
  * `NotificationProvider` (`useNotifications`) is isolated from `AuthProvider` and `CartProvider` and synchronizes unread badges across the Home header bell, Profile dashboard row, and `notifications.tsx`.
* **Push Notification Preparation (`apps/student-app/src/services/push-notification-prep.ts`):**
  * `PushNotificationAdapter` and `PUSH_NOTIFICATION_INTEGRATION_PLAN` define the 8-step S5 integration path (`expo-notifications` config/channels, post-auth OS permission flow, `expo-device` physical-device token retrieval, account binding, Supabase `notifications` table + RLS, server triggers, deep-link routing, and server preference enforcement). In S4, `unconfiguredPushAdapter` keeps `sdkPackageInstalled: false`, `permissionStatus: 'not-requested'`, and `expoPushToken: null`.
* **Profile & Account Management (`src/state/auth-context.tsx`, `src/services/auth-service.ts`, `(tabs)/profile.tsx`, `edit-profile.tsx`, `account-settings.tsx`):**
  * Persists `profiles` (`display_name`, `selected_college_id`, `avatar_color_id`), enforces `role` immutability for client updates, and executes real `signOut()` plus `delete-account` Edge Function (`409` active-order guard, anonymized accounting `orders` retention, audit log insert, `auth.admin.deleteUser`).

---

## 9. S5 Production Backend Architecture (`quickbite-production`)

* **Migrations (`supabase/migrations/`):**
  * `202612060001_core_schema.sql` — Normalized schema (`colleges`, `profiles`, `canteens`, `canteen_staff`, `menu_categories`, `menu_items`, `orders`, `order_items`, `notifications`, `notification_preferences`, `device_push_tokens`, `audit_logs`), integer-paise checks, uniqueness constraints, and security column-protection triggers (`handle_new_auth_user` hardcodes `'student'`).
  * `202612060002_rls_policies.sql` & `202612060005_fix_anon_rls_and_service_role_grants.sql` — Row Level Security across every `public` table separating Student, Canteen Staff (`is_canteen_staff_for`), Anon public discovery, `service_role`, and Command Center `platform_admin` (`is_platform_admin`).
  * `202612060003_order_rpcs_and_realtime.sql` & `202612060004_security_hardening_and_indexes.sql` — Transactional RPCs (`place_order` with idempotency key + CSPRNG `pickup_token` + authoritative server price lookup, `transition_order_status` with strict FSM + deduplicated notifications + `audit_logs`, `mark_counter_payment_collected`), FK covering indexes, and `supabase_realtime` publication (`orders`, `notifications`, `menu_items`, `canteens`).
* **Edge Functions (`supabase/functions/`):**
  * `delete-account/index.ts` — Validates caller JWT, blocks if active open orders exist (`409`), anonymizes historical `orders`, logs `ACCOUNT_DELETED` to `audit_logs`, and deletes `auth.users` via server `SUPABASE_SERVICE_ROLE_KEY`.
* **Environment Setup & Client Integration:**
  * Student App (`apps/student-app/.env.local`): `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, persisted via `@react-native-async-storage/async-storage`.
  * Business Portal (`apps/business-dashboard/.env.local`): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, enforcing `canteen_staff` assignment before exposing outlet Order Queue or Menu & Outlet controls.
  * Server/Edge runtime only: `SUPABASE_SERVICE_ROLE_KEY` (never present in Expo or Vite bundles).
