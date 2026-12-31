# دليل النشر الرسمي على Google Play Console — قمة السرعة (Peak Racer 2D v3.0.0)

جميع المتطلبات البرمجية في اللعبة مكتملة وجاهزة للرفع الفوري على متجر Google Play:

---

## 1. بيانات التطبيق والمفاتـيح
- **معرّف الحزمة (Application ID):** `com.peakracer.game`
- **الإصدار الحالي:** `3.0.0` (`versionCode: 16`)
- **ملف الرفع إلى Google Play (AAB):** `releases/Peak-Racer-2D-v3.0.0.aab` *(موقّع رسمياً بمفتاح Release مع ضغط R8/ProGuard)*
- **ملف التثبيت المباشر (Release APK):** `releases/Peak-Racer-2D-v3.0.0.apk`
- **نظام الإعلانات:** Unity Ads SDK `4.22.0` في **وضع الإنتاج الحقيقي** (`testMode = false`):
  - Android Game ID: `800565711`
  - Rewarded Placement: `BP_Rewarded_Android`
  - Interstitial Placement: `BP_Interstitial_Android`
- **نظام الدفع:** Google Play Billing Library `7.1.1` عبر الإضافة الأصلية [`GooglePlayBillingPlugin.java`](../android/app/src/main/java/com/peakracer/game/GooglePlayBillingPlugin.java).

---

## 2. إنشاء المنتجات داخل Google Play Console (استيراد بضغطة واحدة!)
1. افتح تطبيقك في **Google Play Console**.
2. من القائمة الجانبية اذهب إلى: **Monetize with Play → Products → In-app products**.
3. اضغط **Import** واختر الملف الجاهز [`docs/play-console-inapp-products.csv`](./play-console-inapp-products.csv).
4. سيتم إنشاء وتفعيل جميع المنتجات الخمسة تلقائياً بالأسماء والأسعار المطابقة تماماً للكود:

| Product ID | النوع | السعر الافتراضي | الوصف داخل اللعبة |
|---|---|---|---|
| `gems_pack_small` | Consumable | \$0.99 | 50 جوهرة نادرة |
| `gems_pack_medium` | Consumable | \$2.49 | 150 جوهرة نادرة |
| `gems_pack_large` | Consumable | \$4.99 | 400 جوهرة نادرة |
| `remove_ads` | Non-Consumable | \$1.99 | إزالة الإعلانات البينية للأبد |
| `pro_bundle_car` | Non-Consumable | \$3.99 | الوحش الصحراوي PRO مطوّر + 100 جوهرة |

> **ملاحظة:** يجب رفع ملف `.aab` أولاً إلى مسار **Internal Testing** أو **Closed Testing** قبل أن يسمح لك Play Console بإضافة المنتجات.

---

## 3. سياسة الخصوصية وأمان البيانات (Data Safety)
- **ملف سياسة الخصوصية المضمّن:** [`public/privacy.html`](../public/privacy.html) (متاح داخل إعدادات اللعبة باللغتين العربية والإنجليزية).
- لربطها كرابط ويب مباشر في Play Console، فعّل GitHub Pages على المستودع أو استخدم رابط الصفحة المنشورة.
- **نموذج Data Safety المقترح في Play Console:**
  - **Contains ads:** نعم (Unity Ads).
  - **In-app purchases:** نعم (Google Play Billing).
  - **Device or other IDs:** يُجمع ويُشارك لأغراض الإعلانات والتحليلات (عبر Unity Ads SDK).
  - **Purchase history:** يُدار عبر Google Play Billing.
  - **البيانات الشخصية (الاسم/البريد/الموقع الدقيق):** لا تُجمع.

---

## 4. إدارة مفتاح التوقيع الرسمي (Keystore)
- تم توليد مفتاح توقيع رسمي (2048-bit RSA PKCS12) خارج المستودع لضمان عدم كشف كلمة المرور للعامة.
- يمكنك إنشاء مفتاح جديد في أي وقت عبر الأمر:
  ```bash
  ./scripts/generate-release-keystore.sh
  ```
- ثم بناء نسخة Release APK و Play Store AAB عبر:
  ```bash
  npm run build
  ./android/gradlew -p android :app:assembleRelease :app:bundleRelease
  ```
- تأكد من تفعيل **Play App Signing** داخل Google Play Console لحماية مفتاح النشر الدائم.
