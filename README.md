# قمة السرعة — Peak Racer (`peak-racer-2d`)

2.5D physics-based hill-climbing racing game built with React, TypeScript, Vite, and HTML5 Canvas — ready for both **Capacitor (offline Android APK/AAB)** and **PWABuilder (web-to-APK)**.

## تحميل وتثبيت نسخة أندرويد (APK) من GitHub

يمكنك تحميل أحدث ملف **APK** وتثبيته مباشرة على هاتفك الأندرويد من داخل المستودع:

- **[⬇️ تحميل مباشر لملف Peak-Racer-2D-v4.3.0.apk (نسخة Godot 4.3 3D الموقّعة — مجسمات منحوتة + انعكاسات + المرحلة التالية)](https://github.com/sajadjoja-commits/Peak-Racer-2D/raw/main/releases/Peak-Racer-2D-v4.3.0.apk)**
- **[📦 ملف الرفع الرسمي لمتجر Google Play (`Peak-Racer-2D-v4.3.0.aab`)](https://github.com/sajadjoja-commits/Peak-Racer-2D/raw/main/releases/Peak-Racer-2D-v4.3.0.aab)**
- 📄 دليل النشر وملف منتجات Play Console: [`docs/GOOGLE_PLAY_PUBLISH_GUIDE.md`](docs/GOOGLE_PLAY_PUBLISH_GUIDE.md) · [`docs/play-console-inapp-products.csv`](docs/play-console-inapp-products.csv)

> **التزامن التلقائي بين الويب والأندرويد:** عند تشغيل `npm run build` يتم مزامنة ملفات نسخة الويب (`dist/`) تلقائياً إلى مشروع الأندرويد (`android/app/src/main/assets/public/`)، ويمكنك بناء APK جديد بأمر واحد عبر `npm run android:apk`.

---

## 1. Local Development & Web Production Build

```bash
# Install dependencies
npm install

# Run local dev server (http://localhost:3000)
npm run dev

# Build production web bundle into ./dist (uses base: './' for Android WebView)
npm run build
```

---

## 2. Package Offline Android APK / AAB with Capacitor

`capacitor.config.json` is pre-configured with `appId: "com.peakracer.game"`, `appName: "قمة السرعة"`, `webDir: "dist"`, and `android.backgroundColor: "#0f172a"`.

```bash
# 1. Install Capacitor packages
npm install @capacitor/core @capacitor/android
npm install -D @capacitor/cli

# 2. Build the production web bundle
npm run build

# 3. Initialize Capacitor (skip if keeping the pre-configured capacitor.config.json)
npx cap init "قمة السرعة" com.peakracer.game --web-dir dist

# 4. Add the Android native project
npx cap add android

# 5. Sync web assets into Android (run this after any future code change)
npm run cap:sync
# or: npm run build && npx cap sync android

# 6. Open in Android Studio to generate a signed APK or Google Play AAB
npx cap open android
```

Inside **Android Studio**:
- **Debug APK:** `Build > Build Bundle(s) / APK(s) > Build APK(s)`
- **Release AAB (Google Play):** `Build > Generate Signed Bundle / APK > Android App Bundle`
- **Recommended Orientation Lock:** Set `android:screenOrientation="sensorLandscape"` on `<activity>` inside `android/app/src/main/AndroidManifest.xml` for locked landscape gameplay.

---

## 3. Package Web-to-APK with PWABuilder

This project includes `public/manifest.json`, `192x192` / `512x512` / maskable PNG icons in `public/assets/`, and an offline Service Worker (`public/sw.js`) registered automatically in production web builds.

1. Deploy the built `dist/` folder to any HTTPS static host (e.g., **Netlify**, **Vercel**, or **Cloudflare Pages**).
2. Open [https://www.pwabuilder.com](https://www.pwabuilder.com) and enter your deployed HTTPS URL.
3. Verify the **Manifest** (`fullscreen`, `landscape`, `192x192` & `512x512` icons) and **Service Worker** checks pass.
4. Click **Package for Stores > Android** to download your ready-to-install APK / Play Store AAB bundle.
