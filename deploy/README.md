# دليل النشر والتأمين الميداني على خادم VPS (Ubuntu 24.04 LTS)

> للإطلاق التجريبي من جهاز Windows عبر Cloudflare Tunnel، راجع [windows/README.md](windows/README.md).

يوضّح هذا الدليل خطوات تجهيز الخادم، وتشغيل حاويات الإنتاج (`docker-compose.prod.yml`)، وتفعيل شهادة HTTPS مجانية مع التجديد التلقائي عبر Let's Encrypt.

---

## 1) المتطلبات المسبقة
- خادم **Ubuntu 24.04 LTS** نظيف (بحد أدنى `4 vCPU`، `8GB RAM`، و`160GB NVMe`).
- توجيه سجل DNS من نوع **A Record** للنطاق المطلوب (`app.example.com`) إلى عنوان IP العام للخادم.
- إضافة مفتاح SSH العام (`ssh-ed25519` أو `ssh-rsa`) مسبقاً داخل `~/.ssh/authorized_keys` (ضروري قبل تفعيل إغلاق كلمات مرور SSH).

---

## 2) تأمين نظام التشغيل والجدار الناري (`bootstrap-ubuntu.sh`)
من جذر المستودع على الخادم:
```bash
sudo SSH_PORT=22 bash deploy/vps/bootstrap-ubuntu.sh
```
ينفّذ هذا السكربت بشكل آمن وقابل للتكرار (`Idempotent`):
1. تفعيل `unattended-upgrades` للتحديثات الأمنية التلقائية.
2. ضبط جدار الحماية **UFW** بحيث يُمنع كل اتصال وارد افتراضياً ولا يُفتح سوى المنافذ `80/tcp` و`443/tcp` ومنفذ SSH.
3. التحقق الصارم من وجود مفتاح SSH غير فارغ في `authorized_keys` قبل إنشاء `/etc/ssh/sshd_config.d/99-shams-hardening.conf` لتعطيل كلمات مرور SSH ثم اختبار `sshd -t` وإعادة تحميل `systemctl reload ssh`.
4. ضبط **Fail2ban** لمراقبة SSH وسجلات Nginx المشتركة في `deploy/logs/nginx/`.

*(مع عدم فتح منفذ `5432` لقاعدة البيانات أو ربط أي خدمة جانبية بغير `127.0.0.1` كي لا يتجاوز Docker جدار UFW).*

---

## 3) إعداد متغيرات البيئة وتشغيل الترحيلات
```bash
cp .env.production.example .env.production
chmod 600 .env.production
nano .env.production
```
تأكد من تعبئة كل القيم القوية خاصةً: `DOMAIN_NAME`, `CERTBOT_EMAIL`, `POSTGRES_PASSWORD`, `APP_DB_PASSWORD`, `DATABASE_URL`, `DATABASE_MIGRATION_URL`, `JWT_SECRET`, `VOUCHER_PEPPER`, `AGENT_KEY_PEPPER`, `S3_*`, `CORS_ORIGIN`, `SUPER_ADMIN_USERNAME`, و`SUPER_ADMIN_PASSWORD` ($\ge 12$ حرفاً).

شغّل قاعدة البيانات والترحيلات وتهيئة مدير المنصة لمرة واحدة:
```bash
docker compose -f docker-compose.prod.yml --env-file .env.production up -d shams-db
docker compose -f docker-compose.prod.yml --env-file .env.production --profile ops run --rm shams-migrate
```

---

## 4) تشغيل التطبيق وإصدار شهادة HTTPS (Let's Encrypt)
1. شغّل الواجهة والخادم وبوابة Nginx (تعمل أولاً عبر HTTP لدعم تحدي `/.well-known/acme-challenge/` دون أخطاء):
```bash
docker compose -f docker-compose.prod.yml --env-file .env.production up -d shams-api shams-web shams-proxy
```
2. أصدر شهادة TLS وفعّل التحويل التلقائي إلى HTTPS دون توقف:
```bash
sudo bash deploy/vps/issue-cert.sh
```

---

## 5) تفعيل التجديد التلقائي للشهادة وفحص الصحة
أضف مهمة Cron مجدولة تعمل يومياً لتفحص صلاحية الشهادة وإعادة تحميل `shams-proxy` عند التجديد الفعلي فقط:
```bash
# sudo crontab -e
15 3 * * * /opt/shams-app/deploy/vps/renew-cert.sh >> /var/log/shams-certbot-renew.log 2>&1
```
*(استبدل `/opt/shams-app` بالمسار الفعلي للمشروع على الخادم).*

### الفحص النهائي لصحة الإنتاج
```bash
curl -fsS "https://${DOMAIN_NAME}/api/health"
docker compose -f docker-compose.prod.yml --env-file .env.production ps
```
تأكد أن جميع الحاويات (`shams-db`, `shams-api`, `shams-web`, `shams-proxy`) في حالة `healthy`.

---

## 6) السجلات الهيكلية (`Pino`) والنسخ الاحتياطي المشفر (`GPG` + `rclone`) وتمرين الاستعادة

### أ) السجلات الهيكلية عبر Pino
- تُنتج `shams-api` سجلات JSON منظمة إلى `stdout` مضبوطة عبر `LOG_LEVEL` (الافتراضي `info`)، متضمنةً `request_id` و`X-Request-Id` و`tenant_id` و`duration_ms`، مع تنقية تامة لرموز `Authorization` و`X-Agent-Key` ومعاملات `?ticket=` و`?sig=` و`?key=`.

### ب) إعداد التخزين السحابي المنفصل (`rclone` لـ Cloudflare R2 / S3 / Drive)
```bash
sudo apt-get install -y rclone gnupg
rclone config
# أنشئ Remote باسم يطابق BACKUP_RCLONE_REMOTE في .env.production (مثال: shams-r2)
```

### ج) جدولة النسخ الاحتياطي المشفر عبر Cron (7 يومي + 4 أسبوعي)
```bash
# sudo crontab -e
# نسخ احتياطي يومي مشفر بـ AES-256 الساعة 02:15 فجراً (ويُحفظ في weekly تلقائياً كل أحد)
15 2 * * * /opt/shams-app/deploy/vps/backup-db.sh >> /var/log/shams-backup.log 2>&1

# تمرين استعادة معزول دوري كل أول شهر الساعة 04:00 فجراً للتحقق من الجداول وFORCE RLS
0 4 1 * * /opt/shams-app/deploy/vps/restore-drill.sh >> /var/log/shams-restore-drill.log 2>&1
```

### د) تشغيل اختبار الاستعادة يدوياً (Gate 3 Test Restore Drill)
```bash
sudo bash deploy/vps/backup-db.sh --weekly
sudo bash deploy/vps/restore-drill.sh
```
يتحقق الاختبار من بصمة `.sha256`، يفك تشفير الأرشيف، ينشئ قاعدة مؤقتة `shams_restore_drill_<ts>`، يثبت وجود الجداول المحمية الـ 29 مع `FORCE RLS` وسجلات `_migrations` و`tenants`، ثم يحذف القاعدة المؤقتة تلقائياً دون مساس بقاعدة الإنتاج `shams_saas`.

