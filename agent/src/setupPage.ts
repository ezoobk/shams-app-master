const esc = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export interface SetupPageData {
  siteUrl: string;
  linkedTo: string | null;
  hostName: string;
  networks: string[];
}

export function setupPageHtml(data: SetupPageData): string {
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>وسيط البصمة - ضُحى</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px; background: #f4f5f7; color: #1c2430; font: 15px/1.8 "Segoe UI", Tahoma, sans-serif; }
  main { width: 100%; max-width: 460px; background: #fff; border: 1px solid #e2e5ea; border-radius: 12px; padding: 28px; }
  h1 { margin: 0 0 4px; font-size: 21px; }
  p { margin: 0 0 16px; color: #566071; }
  label { display: block; font-weight: 600; margin-bottom: 6px; }
  input { width: 100%; padding: 11px 12px; border: 1px solid #c5cbd5; border-radius: 8px; font: inherit; direction: ltr; text-align: center; }
  #code { font-size: 24px; letter-spacing: 4px; text-transform: uppercase; font-weight: 700; }
  input:focus-visible, button:focus-visible, summary:focus-visible { outline: 3px solid #9db9f5; outline-offset: 1px; }
  button { width: 100%; margin-top: 16px; padding: 12px; border: 0; border-radius: 8px; background: #1f4fbf; color: #fff; font: inherit; font-weight: 700; cursor: pointer; }
  button:disabled { opacity: .6; cursor: default; }
  button.plain { background: none; color: #a32020; border: 1px solid #e3b5b5; }
  details { margin-top: 14px; color: #566071; }
  details input { margin-top: 8px; }
  .note { border-radius: 8px; padding: 10px 12px; margin: 0 0 16px; background: #eaf5ee; color: #175c34; }
  .error { background: #fdeeee; color: #8d1c1c; margin: 16px 0 0; }
  .pc { margin: 20px 0 0; padding-top: 14px; border-top: 1px solid #e2e5ea; font-size: 13px; }
  bdi { direction: ltr; unicode-bidi: isolate; }
  [hidden] { display: none; }
</style>
</head>
<body>
<main>
  <section id="form">
    <h1>ربط أجهزة البصمة بمنصة ضُحى</h1>
    <p>ثبّت هذا البرنامج على كمبيوتر في نفس شبكة جهاز البصمة، يبقى مفتوحاً ومتصلاً بالإنترنت.</p>
    ${data.linkedTo ? `<div class="note">هذا الكمبيوتر مربوط الآن بشركة <strong>${esc(data.linkedTo)}</strong>. اكتب رمزاً جديداً لإعادة الربط.</div>` : ''}
    <form>
      <label for="code">رمز الربط</label>
      <input id="code" autocomplete="off" spellcheck="false" maxlength="12" placeholder="XXXX-XXXX" required autofocus>
      <details><summary>عنوان الموقع</summary><input id="site" aria-label="عنوان الموقع" value="${esc(data.siteUrl)}"></details>
      <button id="go">ربط وتشغيل</button>
      ${data.linkedTo ? '<button id="remove" type="button" class="plain">إزالة الوسيط من هذا الكمبيوتر</button>' : ''}
      <div id="error" class="note error" role="alert" hidden></div>
    </form>
    <p class="pc">تجد الرمز في ضُحى: الموارد البشرية، ثم إعدادات البصمة، ثم «إنشاء رمز ربط».<br>
    هذا الكمبيوتر: <bdi>${esc(data.hostName)}</bdi> (<bdi>${esc(data.networks.join('، ') || 'غير متصل بشبكة')}</bdi>)</p>
  </section>
  <section id="done" hidden>
    <h1 id="done-title"></h1>
    <p id="done-text"></p>
  </section>
</main>
<script>
  const el = (id) => document.getElementById(id);
  const post = async (action, body) => {
    const res = await fetch(action, { method: 'POST', body: JSON.stringify(body) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    return data;
  };
  const finish = (title, text) => {
    el('form').hidden = true;
    el('done').hidden = false;
    el('done-title').textContent = title;
    el('done-text').textContent = text;
  };
  const act = async (button, busyText, work) => {
    const label = button.textContent;
    document.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    button.textContent = busyText;
    el('error').hidden = true;
    try {
      await work();
    } catch (err) {
      el('error').textContent = err.message === 'Failed to fetch' ? 'أُغلق برنامج التثبيت. افتحه من جديد.' : err.message;
      el('error').hidden = false;
    }
    button.textContent = label;
    document.querySelectorAll('button').forEach((b) => { b.disabled = false; });
  };
  document.querySelector('form').addEventListener('submit', (event) => {
    event.preventDefault();
    void act(el('go'), 'جارٍ الربط…', async () => {
      const data = await post('link', { code: el('code').value, siteUrl: el('site').value });
      finish('تم الربط بشركة ' + data.tenantName, 'يعمل الوسيط الآن في الخلفية ويبدأ مع ويندوز تلقائياً. أكمل إضافة جهاز البصمة من إعدادات البصمة في ضُحى. يمكنك إغلاق هذه الصفحة.');
    });
  });
  el('remove')?.addEventListener('click', () => {
    if (!confirm('إزالة الوسيط؟ سيتوقف سحب البصمات من هذا الكمبيوتر.')) return;
    void act(el('remove'), 'جارٍ الإزالة…', async () => {
      await post('remove', {});
      finish('أُزيل الوسيط', 'لن تُسحب البصمات من هذا الكمبيوتر بعد الآن. البصمات المحفوظة في الموقع باقية.');
    });
  });
</script>
</body>
</html>`;
}
