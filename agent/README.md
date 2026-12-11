# وكيل البصمة المحلي للسحابة (`shams-zk-agent`)

خدمة خفيفة مستقلة بلغة TypeScript تعمل على جهاز الكمبيوتر المحلي في الفرع (أو خادم الشبكة الداخلية)، وتقوم بسحب حركات الحضور والانصراف مباشرةً من جهاز ZKTeco عبر بروتوكول TCP (المنفذ الافتراضي `4370`) ثم تخزينها بأمان محلياً وإرسالها إلى سحابة **منصة ضُحى**.

---

## المميزات التشغيلية والأمنية

- **مخزن محلي مقاوم لانقطاع الكهرباء (`node:sqlite` + WAL):** يعتمد على وحدة `node:sqlite` المدمجة في Node.js 24+ دون أي مكتبات C++ أو أدوات ترجمة أصلية، مع تفعيل `PRAGMA journal_mode = WAL` و`PRAGMA synchronous = FULL`.
- **منع التكرار المحلي والسحابي:** كل حركة تُفهرس محلياً بمفتاح فريد `(device_key, device_user_id, check_time)` قبل إرسالها إلى `/api/agent/attendance/batch`.
- **استرجاع تلقائي ذكي للأخطاء:**
  - انقطاع الإنترنت أو رموز `429 / 5xx`: تبقى الحركات في حالة `pending` مع تأخير تصاعدي عشوائي (Jittered Exponential Backoff) من `5 ثوانٍ` حتى `15 دقيقة`.
  - انتهاء الاشتراك أو إلغاء التفعيل (`402 / 401 / 403`): تبقى الحركات محفوظة في حالة `pending` دون حذف مع التهدئة لمدة `15 دقيقة`.
  - أخطاء البيانات الصريحة (`400`): تُعلّم السجلات بـ `failed_permanent` مع حفظ سبب الخطأ للتشخيص دون تعطيل باقي الحركات.
- **حماية المفاتيح:** لا يُطبع مفتاح `AGENT_API_KEY` كاملاً في أي سجل؛ يظهر فقط البادئة المقنّعة.
- **تنظيف آمن تلقائي:** حذف السجلات التي اكتملت مزامنتها (`status = 'synced'`) بعد مرور 30 يوماً فقط مع الإبقاء على أي حركات معلّقة.

---

## المتطلبات المسبقة

1. **Node.js 24.0.0 أو أحدث** (مطلوب لتشغيل `node:sqlite` المدمج).
2. شبكة محلية (LAN) تصل بين الجهاز الذي يعمل عليه الوكيل وجهاز البصمة ZKTeco عبر المنفذ TCP `4370`.
3. حساب فعال في منصة ضُحى (باقة تدعم **ZKTeco** مثل `pro` أو `enterprise`).

---

## خطوات التثبيت والربط السريع (أقل من 3 دقائق)

### 1) إنشاء مفتاح الوكيل من واجهة السحابة
1. افتح منصة ضُحى وانتقل إلى: **الموارد البشرية ← الحضور والانصراف ← أجهزة البصمة السحابية** (`AgentDevicesCard`).
2. اضغط على **إضافة وكيل / جهاز بصمة جديد**، وأدخل اسماً وصفياً للفرع والرقم التسلسلي أو الملاحظة.
3. انسخ قيمة **مفتاح الوكيل (`AGENT_API_KEY`)** التي تظهر مرة واحدة عند الإنشاء.

### 2) إعداد ملف البيئة المحلي `agent/.env`
```powershell
cd agent
Copy-Item .env.example .env
```
عدّل القيم داخل `agent/.env`:
```env
CLOUD_API_URL=https://your-shams-cloud.example.com
AGENT_API_KEY=shms_ag_xxxxxxxxxxxxxxxxxxxxxxxx
ZK_DEVICE_IP=192.168.1.201
ZK_DEVICE_PORT=4370
ZK_TIMEOUT_MS=8000
POLL_INTERVAL_MS=60000
HEARTBEAT_INTERVAL_MS=300000
HTTP_TIMEOUT_MS=15000
BUFFER_DB_PATH=./data/agent-buffer.sqlite
RETENTION_DAYS=30
```

### 3) البناء والتجربة اليدوية
من مجلد `agent/`:
```powershell
npm run typecheck
npm run build
npm start
```
عند التشغيل السليم ستظهر رسالة بدء الوكيل مع رقم البادئة المقنّعة للمفتاح (`key=...`) ونتيجة نبض القلب `Heartbeat OK`. لإيقاف الاختبار اليدوي اضغط `Ctrl+C`.

### 4) التثبيت كخدمة تعمل تلقائياً في الخلفية (Windows)
افتح PowerShell (يُفضّل كمسؤول) داخل مجلد `agent/` ونفّذ:

```powershell
# التثبيت والتشغيل التلقائي عند إقلاع ويندوز
powershell -ExecutionPolicy Bypass -File .\scripts\install-windows-service.ps1 -Action install

# فحص حالة الخدمة
powershell -ExecutionPolicy Bypass -File .\scripts\install-windows-service.ps1 -Action status

# إزالة الخدمة عند الحاجة (مع الاحتفاظ بملفات SQLite المؤقتة)
powershell -ExecutionPolicy Bypass -File .\scripts\install-windows-service.ps1 -Action uninstall
```

---

## ملاحظات الصيانة والأمان

- يحتوي مجلد `agent/data/` على قاعدة البيانات المحلية `agent-buffer.sqlite` ومفاتيح الحالة؛ لا تحذفها أثناء وجود حركات `pending`.
- ملف `agent/.env` ومجلدات `agent/data/` و`agent/dist/` مستثناة تلقائياً عبر `.gitignore` ولا تُرفع مطلقاً إلى Git.
- عند تدوير مفتاح الوكيل من السحابة (`Rotate Key`)، حدّث `AGENT_API_KEY` في `agent/.env` ثم أعد تشغيل المهمة المجدولة.
