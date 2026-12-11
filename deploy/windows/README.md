# الإطلاق التجريبي من جهاز Windows عبر Cloudflare

تعمل النسخة العامة من مجلد `D:\duha` وقاعدة بيانات `duha_prod`، منفصلين عن مجلد التطوير وقاعدته. تعديل الكود أو تشغيل `npm run dev` لا يؤثر عليها.

| المكان | ما فيه |
|---|---|
| `D:\duha\app` | الكود المنشور وملف إعداداته `.env` |
| `D:\duha\storage` | الملفات التي يرفعها العملاء |
| `D:\duha\backups` | النسخ الاحتياطية (آخر 14 يوماً) |
| `D:\duha\logs` | سجلات الخادم (آخر 30 يوماً) |
| `D:\duha\secrets` | اتصال مالك قاعدة البيانات، ونسخة من المفاتيح السرية |

## 1. التثبيت (مرة واحدة)
بعد دمج هذا الفرع في `main`، افتح PowerShell بخيار **Run as administrator** من مجلد المشروع:

```powershell
powershell -ExecutionPolicy Bypass -File deploy\windows\setup.ps1
```

يسألك عن هاتف الدعم وبريده، ثم عن اسم مدير المنصة وكلمة مروره (12 حرفاً أو أكثر). بعدها ينشئ مهمتين في Windows:
- **Duha Server:** تشغّل الخادم مع إقلاع الجهاز ولو لم تسجل الدخول، وتعيد تشغيله إذا توقف.
- **Duha Backup:** نسخة احتياطية يومياً الساعة 02:15.

تبدأ القاعدة فارغة، وبأسعار الباقات الافتراضية. عدّل الأسعار من لوحة المدير قبل إعلان الرابط.

## 2. ربط العنوان في Cloudflare
خدمة `cloudflared` مثبتة على الجهاز وتُدار من لوحة Cloudflare. لا تعدّل العناوين الموجودة على النفق، أضف عنواناً جديداً فقط:

1. افتح Cloudflare Zero Trust، ثم **Networks ← Tunnels**، واختر النفق الذي حالته Healthy.
2. من **Public Hostname** (أو Published application routes) اختر **Add**:
   - Subdomain: `duha`
   - Domain: `shams.com.ly`
   - Type: `HTTP`
   - URL: `127.0.0.1:3210`
3. احفظ، ثم افتح https://duha.shams.com.ly من هاتف على شبكة الجوال لا على Wi-Fi المكتب.

ينشئ Cloudflare سجل DNS وشهادة HTTPS تلقائياً. لا تفتح أي منفذ في الراوتر.

## 3. قبل دعوة أول ورشة
- [ ] **نسخة خارج الجهاز:** اكتب في `D:\duha\secrets\admin.env` مساراً على قرص آخر أو مجلد مزامنة، مثل `BACKUP_COPY_DIR=E:\duha-backups`. النسخ غير مشفرة، فاختر مكاناً لا يصل إليه غيرك.
- [ ] **نسخة من `D:\duha\secrets`** في مكان آمن آخر. بدون المفاتيح لا تُقرأ القسائم والتحقق بخطوتين بعد الاستعادة.
- [ ] **الحساب المصرفي:** اكتبه في `BILLING_BANK_ACCOUNTS_JSON` داخل `D:\duha\app\.env`، ثم أعد تشغيل الخادم.
- [ ] **التحقق بخطوتين** لحساب مدير المنصة، لأن صفحة الدخول ستكون على الإنترنت.
- [ ] **أسعار الباقات** من لوحة المدير.
- [ ] **تجربة كاملة:** تسجيل شركة، فاتورة، طباعة، رفع إيصال، استعادة كلمة مرور.
- [ ] **الكهرباء:** يتوقف الموقع مع توقف الجهاز أو الإنترنت. يلزم UPS للجهاز والراوتر، وتفعيل تشغيل الجهاز عند عودة الكهرباء من BIOS.

## 4. التشغيل اليومي
نشر آخر نسخة من `main` (يأخذ نسخة احتياطية أولاً، ويتوقف الموقع نحو دقيقة، ويعود للكود السابق إذا فشل البناء):

```powershell
powershell -ExecutionPolicy Bypass -File D:\duha\app\deploy\windows\update.ps1
```

إعادة تشغيل الخادم بعد تعديل `.env`:

```powershell
Stop-ScheduledTask 'Duha Server'; Start-Sleep 8; Start-ScheduledTask 'Duha Server'
```

نسخة احتياطية الآن:

```powershell
powershell -ExecutionPolicy Bypass -File D:\duha\app\deploy\windows\backup.ps1
```

إيقاف الموقع عن العامة فوراً: أوقف مهمة `Duha Server`، أو احذف عنوان `duha` من النفق.

أجهزة البصمة: في ملف `.env` للوكيل المحلي اكتب `CLOUD_API_URL=https://duha.shams.com.ly`.

## 5. استعادة نسخة احتياطية
استعد أولاً إلى قاعدة جديدة للتأكد، ولا تكتب فوق القاعدة العاملة:

```powershell
$pg = 'C:\Program Files\PostgreSQL\17\bin'
& "$pg\createdb.exe" -h 127.0.0.1 -U postgres duha_restored
& "$pg\pg_restore.exe" -h 127.0.0.1 -U postgres -d duha_restored --exit-on-error D:\duha\backups\اسم_الملف.dump
```

ثم غيّر اسم القاعدة إلى `duha_restored` في `D:\duha\app\.env` و`D:\duha\secrets\admin.env`، وأعد تشغيل الخادم. ملفات العملاء في `D:\duha\backups\storage` تُنسخ إلى `D:\duha\storage`.
