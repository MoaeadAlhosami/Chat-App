# إصلاح مشكلة ترميز أسماء الملفات العربية

## المشكلة
عند رفع ملفات بأسماء عربية، تظهر الأسماء بشكل مفسوخ مثل:
```
Ø§Ù„Ù…Ù‡Ø§Ø±Ø§Øª Ø§Ù„Ù…ØªØ³Ø¨Ø©.xlsx
```

بدلاً من:
```
المهارات المتسببة.xlsx
```

## السبب
هذه المشكلة تحدث عندما يتم قراءة بيانات UTF-8 كـ Latin1 (ISO-8859-1). الأسماء العربية تحتوي على bytes خاصة بـ UTF-8، وعند قراءتها كـ Latin1 تظهر كرموز غريبة.

## الحل المطبق

### 1. في الباكند (backend/src/routes/upload.ts)
- إضافة فحص للأسماء المفسوخة
- استخدام Buffer conversion لتحويل Latin1 إلى UTF-8
- إضافة logging للـ debugging

### 2. في الفرونت أند (frontend/src/utils/encoding.ts)
- إنشاء utility functions لمعالجة الترميز
- تطبيق الإصلاح في جميع أنحاء التطبيق
- معالجة آمنة للـ URL encoding/decoding

### 3. في MessageItem و AppShell
- تطبيق الإصلاح عند عرض أسماء الملفات
- تطبيق الإصلاح عند إنشاء روابط التحميل

## كيفية عمل الإصلاح

```javascript
// فحص إذا كان الاسم مفسوخ
if (filename.includes('Ø') || filename.includes('Ù') || filename.includes('Û')) {
  // تحويل من Latin1 إلى UTF-8
  const fixed = Buffer.from(filename, 'latin1').toString('utf8');
  return fixed;
}
```

## الاختبار
تم إنشاء ملفات test متعددة لاختبار الإصلاح:
- `debug-encoding.js` - اختبار أساسي
- `test-encoding-fix.js` - اختبار الدالة
- `test-iconv-fix.js` - اختبار iconv-lite
- `test-buffer-conversion.js` - اختبار Buffer conversion

## النتيجة
- أسماء الملفات العربية تظهر بشكل صحيح
- روابط التحميل تعمل بشكل صحيح
- معالجة آمنة للأخطاء
- logging شامل للـ debugging

## ملاحظات
- الإصلاح يعمل فقط على الأسماء المفسوخة
- الأسماء الصحيحة لا تتأثر
- يتم الاحتفاظ بالاسم الأصلي إذا فشل الإصلاح
