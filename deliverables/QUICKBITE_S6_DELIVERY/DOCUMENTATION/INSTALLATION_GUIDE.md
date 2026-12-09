# QuickBite S6 — Installation & Running Guide

## 1. Installing the Standalone Android Testing APK

- **APK File:** `APK/QuickBite-Student-Testing.apk` (also provided standalone as `QuickBite-Student-Testing.apk`, size: `109,551,327` bytes / `104.48` MB).
- **Application ID:** `com.quickbite.student`
- **Build Type:** Standalone Android release APK (`assembleRelease`) with embedded Hermes JavaScript bundle and compiled Flame-Red launcher/splash assets, signed with the testing `debug.keystore` so it installs directly without needing Metro running.

### Option A: Install on a Physical Android Device
1. Copy `QuickBite-Student-Testing.apk` to your Android phone.
2. Open the APK from the Files app (enable *"Install unknown apps"* for your file manager/browser if prompted).
3. Tap **Install** (if an older QuickBite dev/prototype APK with the same package name is installed, uninstall it first if Android reports a signature mismatch).
4. Ensure the phone has internet access so the app can reach `https://cvdrsinqiuvmanxvndwo.supabase.co`.

### Option B: Install on Android Emulator / USB via ADB
```powershell
adb uninstall com.quickbite.student
adb install -r QuickBite-Student-Testing.apk
adb shell am start -n com.quickbite.student/.MainActivity
```

---

## 2. Running Locally from Source (Development)

### Prerequisites
- Node.js 20+ and npm workspaces
- OpenJDK 17 and Android SDK (required only if building native Android from source)

### Install Dependencies
From `C:\Users\Harshad\PROJECTS\QUICKBITE`:
```powershell
npm install
```

### Shared Package (`packages/shared`)
```powershell
cd packages/shared
npm test
npx tsc --noEmit
```

### Business Portal (`apps/business-dashboard`)
1. Ensure `apps/business-dashboard/.env.local` contains `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
2. Start dev server or production build:
```powershell
cd apps/business-dashboard
npm run dev -- --port 5173 --strictPort
# or production build:
npm run build
```

### Student App (`apps/student-app`)
1. Ensure `apps/student-app/.env.local` contains `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`.
2. To run Metro dev client or rebuild native APK:
```powershell
cd apps/student-app
npx expo prebuild --clean --platform android
cd android
.\gradlew.bat assembleRelease
```
