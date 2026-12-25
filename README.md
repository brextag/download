# buddy

A Duolingo-style mobile app for learning **Python** and **Arduino & Electrical Circuits**, built with plain JavaScript and **Expo SDK 58** so it runs directly in **Expo Go** on Android and iPhone with no custom native code or development build.

## Why Expo SDK 58?

Checked on **December 24, 2026**:
- Apple App Store Expo Go: **58.0.9**
- Google Play Store Expo Go: **58.0.7**
- Expo API (`https://api.expo.dev/v2/versions/latest`): **SDK 58** is the latest stable release (`expo ~58.1.5`, `react 19.3.0`, `react-native 0.88.2`); SDK 59 is still in beta.

All dependencies are bundled inside Expo Go and installed with `npx expo install`.

## What's Inside

- **Curriculum (`src/content/`):** Two switchable tracks (**12 units, 24 lessons, 120 verified questions total**):
  - **Python** — 6 units (`Printing`, `Variables`, `Text & Numbers`, `Decisions`, `Loops`, `Lists`), 12 lessons, 60 questions verified against real Python (`scripts/verify_python_lessons.py`).
  - **Arduino & Circuits** — 6 units (`Circuit Basics`, `Sketch Structure`, `Variables & Serial`, `Inputs & Decisions`, `Analog & PWM`, `Loops & Circuit Logic`), 12 lessons, 60 questions verified against real `g++` (C++17 with an Arduino mock header) and Python math checks (`scripts/verify_arduino_lessons.py`).
  - Every lesson starts with **2 concise Learn concept cards** (code example, real output, and key takeaway, with Skip and mid-quiz **Notes** review), followed by 5 mixed questions:
    - Multiple choice
    - "What does this print?" / Serial Monitor output (`predict_output`)
    - Put code lines in order (`order_lines`)
    - Short explanation after every answer
    - 3 hearts per lesson; missed questions come back later in the lesson
- **Milestones & Data (`src/logic/`, `src/storage/`):**
  - XP rewards (base + first completion + perfect hearts bonus)
  - Levels based on total XP with smooth progress bar
  - Daily XP goal (`10`, `20`, or `30` XP)
  - Streaks with DST-safe local calendar day tracking
  - 6 badges: First Lesson, 3-Day Streak, 7-Day Streak, 100 XP, Perfect Lesson, All Lessons Done
  - Dedicated celebration screens for lesson completion and reached levels/badges
  - Saved locally on the phone with `AsyncStorage` (works offline as a guest with no account required)
  - Optional Supabase accounts (`src/services/`, `src/logic/sync.js`, `src/screens/AccountScreen.js`) to sign up / sign in by email, automatically merge local progress with the cloud, and sync XP, streaks, daily goal, completed lessons, and badges across devices
- **Visual Style & Animations (`src/theme/tokens.js`, `src/components/`):**
  - Separate native-style **iOS** and **Android** UIs via React Native platform files (`*.ios.js` / `*.android.js`):
    - **iOS:** Native Apple Liquid Glass (`expo-glass-effect` `GlassView` + `GlassContainer` on iOS 26+, with `expo-blur` `BlurView` fallback on older iOS and solid high-contrast fallback when Reduce Transparency is on) floating top capsules, floating glass dock tab bar, glass secondary buttons, and Apple SF Symbols (`expo-symbols` `SymbolView`)
    - **Android:** Material Design 3 docked top bar, floating Liquid Glass bottom navigation bar (`expo-blur` `BlurView` + `BlurTargetView` with specular rim & glass tab pill buttons), stadium-pill buttons, `android_ripple` touch feedback, tonal surface elevation, and Material Icons
  - Winding lesson path showing locked, current (gently pulsing), and completed lessons
  - Syntax-highlighted code blocks
  - `react-native-reanimated` + `expo-haptics` for button press-down, question transitions, progress fills, correct bounce / wrong shake, shrinking lost hearts, XP count-up, confetti, and pulsing current lesson
  - Respects the phone's Reduce Motion setting (`ReducedMotionConfig` + `useAppMotion`)

## Project Structure

```text
buddy/
  App.js                      # Root shell, AsyncStorage hydration, navigation state
  index.js                    # Expo entry point
  app.json                    # Expo SDK 58 config (dark theme, splash, icons)
  package.json                # Dependencies and scripts
  assets/                     # Original generated PNG app icons and splash
  src/
    theme/tokens.js           # Single source of truth for colors, spacing, type
    theme/platformIcons.js    # Semantic icon map (SF Symbols for iOS, Material Icons for Android)
    hooks/useAppMotion.js     # System Reduce Motion & Reduce Transparency detection
    utils/haptics.js          # Safe expo-haptics helpers
    storage/progressStorage.js# AsyncStorage save/load/reset
    services/                 # Supabase client + auth/progress sync service
    logic/                    # Pure-JS XP, levels, streaks, daily goal, badges, lesson engine, sync, syntax highlighter
    content/                  # 6 units, 12 lessons, 60 verified Python questions
    components/               # Reusable animated UI components (incl. *.ios.js Liquid Glass & *.android.js Material 3)
    screens/                  # Path, Lesson, Celebration, Badges, Goal, Account screens
  supabase/
    schema.sql                # user_progress table, grants, and RLS policies
  scripts/
    generate_assets.py        # Pure Python generator for assets/*.png
    verify_python_lessons.py  # Executes every Python question against real Python
    verify_arduino_lessons.py # Compiles & runs Arduino/Circuits questions with g++ and Python math checks
  tests/
    gameLogic.test.js         # Automated unit tests (Node built-in test runner)
```

## Supabase Account Setup

- `.env` is configured with your public `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (and `.env` is gitignored — see `.env.example` for the template). Never put a secret or `service_role` key in the mobile app.
- Run [`supabase/schema.sql`](supabase/schema.sql) in **Supabase Dashboard → SQL Editor → New query** to ensure `public.user_progress` has the required `authenticated` grants and Row Level Security policies.
- In **Supabase Dashboard → Authentication → Sign In / Providers → Email**, turning **Confirm email** off lets Expo Go users sign in immediately after sign-up. (If Confirm email stays on, the app shows a clear email-confirmation prompt after sign-up.)

## Run in Expo Go (Windows PowerShell)

1. Unzip `buddy-expo-go.zip` and enter the `buddy` folder:

```powershell
Expand-Archive -Path .\buddy-expo-go.zip -DestinationPath .\buddy-app -Force
Set-Location .\buddy-app\buddy
```

2. Install dependencies:

```powershell
npm install
```

3. Start the Expo dev server and scan the QR code with **Expo Go** on Android or iPhone (phone and PC on the same Wi-Fi):

```powershell
npx expo start --clear
```

If your Wi-Fi blocks local connections between your PC and phone, use tunnel mode instead:

```powershell
npx expo start --tunnel --clear
```

> **Note:** On SDK 58, physical iOS devices running Expo Go may prompt you to be signed into the same Expo account in both the CLI (`npx expo login`) and the Expo Go app.

## Verification Commands (Windows PowerShell)

```powershell
npm test
python scripts/verify_python_lessons.py
python scripts/verify_arduino_lessons.py
npx --yes expo-doctor
npx expo export --platform ios --platform android
```
