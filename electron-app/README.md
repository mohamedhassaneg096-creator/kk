# الأداة — تطبيق سطح المكتب لإنتاج الفيديو حسب الأسلوب (الخطوة 1)

تطبيق مجاني ومفتوح المصدر يعمل دون إنترنت أولاً (Offline-First) باستخدام **Electron + Node.js**، مصمم بواجهة عربية كاملة (**RTL**) وثيم داكن.

---

## التشغيل المحلي للتطوير

1. تأكد من تثبيت **Node.js 20** أو أحدث.
2. داخل مجلد المشروع نفّذ:

```bash
npm install
npm run generate-icons
npm start
```

---

## كيف ترفع المشروع إلى GitHub وتبني نسخة ويندوز تلقائياً (.exe و .zip)

لا تحتاج لبناء نسخة الويندوز على جهازك يدوياً؛ سيقوم **GitHub Actions** ببناء ملف التشغيل المحمول (`.exe`) والمجلد المضغوط (`.zip`) تلقائياً:

### 1. إنشاء مستودع ورفع الملفات إلى GitHub

```bash
git init
git add .
git commit -m "Step 1: App shell, tool scanner, and Windows packaging"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/the-tool.git
git push -u origin main
```

### 2. إنشاء وسم (Tag) لإطلاق النسخة

عند دفع أي وسم يبدأ بحرف `v` (مثل `v1.0.0`)، يبدأ البناء تلقائياً على `windows-latest`:

```bash
git tag v1.0.0
git push origin v1.0.0
```

### 3. التحميل من صفحة الإصدارات (Releases)

1. افتح صفحة المستودع على GitHub.
2. من القائمة الجانبية اضغط على **Releases** (الإصدارات).
3. ستجد تحت الإصدار `v1.0.0` ملفين جاهزين للتحميل:
   - `The-Tool-1.0.0-Portable.exe` (ملف تشغيل واحد محمول).
   - `The-Tool-1.0.0-Windows-Unpacked.zip` (مجلد التطبيق الكامل مضغوطاً).

### 4. فك الضغط والتشغيل على Windows

- إذا حمّلت ملف `.zip`: انقر بزر الفأرة الأيمن عليه واختر **Extract All (استخراج الكل)**، ثم افتح المجلد وانقر نقراً مزدوجاً على `The Tool.exe`.
- إذا حمّلت ملف `Portable.exe`: انقر عليه نقراً مزدوجاً مباشرةً.

### 5. تجاوز تحذير Windows SmartScreen

بما أن التطبيق مجاني ولا يستخدم شهادة توقيع رقمية مدفوعة، قد يعرض ويندوز شاشة **"Windows protected your PC"**:

1. اضغط على **More info** (**معلومات إضافية**).
2. اضغط على زر **Run anyway** (**تشغيل على أي حال**).
