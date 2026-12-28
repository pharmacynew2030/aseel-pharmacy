# ربط متجر أسيل الدواء — الإصدار 0.4

## أهم قواعد الأمان
هذه مراحل ربط حسابات المالك، وليست خدمات منشورة بالفعل. لا تنقل Firebase إلى Blaze. لا تفعل Workers Paid أو Cloudinary Paid. لا تضع أي مفتاح خدمة أو كلمة مرور أو ملف اعتماد خاص في المستودع أو المحادثة. لا تضبط Firestore في Test mode.
Google Maps هو الاستثناء: استخدم مشروع Google Cloud منفصلاً عن Firebase مع فوترة الخرائط، تقييد الاستخدام، ومراقبة الاستهلاك. يمكن أن تنشأ رسوم إذا تم تجاوز الحصة المجانية. تقييد الحصة والتنبيهات مهم، لكنه ليس ضماناً لحد شهري نقدي صفري. لا تفعّل واجهات Google Maps غير المطلوبة.

## 1. Firebase Spark (مشروع aseel-pharmacy الموجود)
- Authentication: Email/Password وGoogle فعالان؛ Phone معطل. نطاق GitHub Pages المعتمد: pharmacynew2030.github.io.
- Firestore: قاعدة default في الدّمام، Production mode. انشر القواعد والفهارس من حساب المالك المخوّل. يحتاج هذا إلى Node.js 22 وFirebase CLI:
```bash
npx firebase-tools login
npx firebase-tools deploy --project aseel-pharmacy --only firestore:rules,firestore:indexes
```
انتظر اكتمال جميع الفهارس. إذا ظهرت مطالبة بالترقية، توقف وراجع السبب؛ لا توافق عليها.
- في Google Cloud Console **لنفس مشروع Firebase** أنشئ service account مخصصاً للخادم، لا تستخدم Owner أو Editor. أعطه Cloud Datastore User وFirebase Authentication Admin (أو صلاحيات مخصصة تشمل العمليات المطلوبة). أنشئ ملف JSON خاصاً محلياً عندما تكون جاهزاً لرفع السر إلى Cloudflare، ولا تضعه في مجلد المستودع. قيد وصولك للملف واحذفه/خزنه بأمان بعد رفع السر. لا ترسله لأي شخص. يعالج Worker رموز الدخول عبر IAM وOAuth.
- إنشاء حساب المالك مرة واحدة من محطة موثوقة مخولة (ليس حساب المستخدم العادي). استخدم `gcloud auth application-default login` إن كان متاحاً، وتحقق من المشروع والصلاحيات، ثم:
```bash
npm --prefix functions ci
bash scripts/setup-owner.sh
```
إذا كان هناك حساب مالك بالفعل لا تنشئ حساباً جديداً. إذا كانت هناك بيانات إنتاج قديمة، راجع ترحيل الإصدار 0.3 والنسخ الاحتياطي قبل أي تعديل.

## 2. Cloudinary Free
أنشئ حساب Free وبيئة منتجات. احتفظ بـ Cloud name وAPI Key وAPI Secret. ارفع صور المنتجات والبانرات والشعار العام فقط. الواجهة تضغط الصور إلى WebP قبل الرفع (حد 500KB). لا تستخدم unsigned upload preset. صور المنتجات تُخزن بعنوان فريد، وتحذف مراجعها عند حذف المنتج؛ الملفات الأصلية غير المستخدمة تحتاج مراجعة وحذفاً دورياً يدوياً من Media Library حتى لا تستهلك المساحة بلا داعٍ. لا تحذف صورة لها مرجع مستخدم.

## 3. Cloudflare Workers Free
أنشئ حساباً مجانياً وworkers.dev subdomain؛ اختر Workers Free. اربط GitHub من لوحة Workers & Pages → Create application → From Git repository واختر aseel-pharmacy. اسم Worker: `aseel-pharmacy`، Root directory: `/`، Deploy command: `npx wrangler deploy`. ويمكن بدلاً من النشر من اللوحة استخدام جهاز موثوق به Node.js 22 من جذر المشروع:
```bash
npx wrangler login
# ستفتح نافذة دخول Cloudflare. تأكد من اختيار الحساب المجاني.
npx wrangler deploy
npx wrangler secret put FIREBASE_SERVICE_ACCOUNT < /path/outside/repo/aseel-worker-key.json
npx wrangler secret put CLOUDINARY_CLOUD_NAME
npx wrangler secret put CLOUDINARY_API_KEY
npx wrangler secret put CLOUDINARY_API_SECRET
```
أدخل قيم Cloudinary عند مطالبة البرنامج بها لا في GitHub. رابط `https://...workers.dev` يظهر عند النشر. افتح `/health` للتحقق من الإصدار وحالة وجود الإعدادات (لا يتحقق من صحة المفاتيح). القيم لا تظهر في المتصفح.
الملف `wrangler.toml` يحدد Firebase project ونطاق GitHub Pages المسموح. لا تفتح CORS لكل المواقع. Cron يعمل كل دقيقة ويستهلك عمليات قراءة Firestore حتى لو لم توجد طلبات. يمكن إلغاء نشر Worker/تعطيل cron خلال فترة عدم الاستخدام وإعادته قبل بدء العمل. لا تتجاهل أخطاء الحدود المجانية؛ اختبر CPU والعمليات على Worker المنشور قبل التشغيل. استعمل لوحة Cloudflare لمراجعة الاستهلاك.

## 4. خرائط جوجل الحقيقية (مشروع مستقل للفوترة)
- أنشئ مشروع Google Cloud منفصلاً مثل aseel-pharmacy-maps، ولا تربطه بفوترة aseel-pharmacy.
- فعّل Maps JavaScript API فقط مع حساب فوترة صالح. اختر Dynamic Maps، أنشئ Map ID من نوع JavaScript، ثم مفتاح API لتطبيقات Web. قيّد المفتاح بـ HTTP referrers: `https://pharmacynew2030.github.io/*`، وبـ Maps JavaScript API فقط. لا تضع مفاتيح خدمة خادم.
- راجع أسعار وحصص Dynamic Maps الحالية في الحساب. ضع حد طلبات منخفضاً مناسباً (مثل 250 يومياً، إن كانت الحصة اليومية متاحة) والتنبيهات على ميزانية الخرائط. لا يُضمن أن الحد اليومي يعادل سقفاً شهرياً دقيقاً، ولا أن جميع الفواتير ستساوي صفراً.
- لا تُفعّل Places أو Geocoding أو Directions؛ لا تحتاجها هذه النسخة لإسقاط الدبوس أو اختيار موقع GPS أو التحقق من نصف قطر التوصيل.
- في `public/config.js` ضع عنوان Worker بلا شرطة أخيرة في workerUrl والمفتاح العام المقيد في mapsKey والـ Map ID في mapsId. اترك Firebase config كما هو. لا تستبدل Firebase web key بمفتاح Maps.

## 5. GitHub Pages
استخدم Settings → Pages → Source: GitHub Actions. بعد اكتمال الربط وتحديث `public/config.js` شغّل workflow Build and publish يدويًا. نشر الواجهة ليس بديلاً عن نشر الحماية والخادم والخرائط.
- العميل: https://pharmacynew2030.github.io/aseel-pharmacy/
- الأدمن: https://pharmacynew2030.github.io/aseel-pharmacy/admin.html
لا تفترض أنهما جاهزان حتى التحقق. اضبط شعار الصيدلية واسمها ورقمها وموقع الفرع الدقيق ومجال التوصيل والأسعار وطرق الدفع من الأدمن. لا تستخدم بيانات العملاء الحقيقية في الاختبار.

## 6. اختبار القبول قبل الإطلاق
اختبر على جهازين: تسجيل Google/Email مع رقم إلزامي دون SMS، حفظ موقع داخل النطاق ورفض خارجه، صور حقيقية من Cloudinary، كوبون شخصي، طلب من العميل، ظهور طلب الأدمن دون تحديث، تعديل وقبول/رفض/انتهاء المهلة، تغيير حالة الطلب والجرس والصوت بعد تفاعل المستخدم، تقييم الطلب والمنتجات، صلاحيات موظف محدود. اختبر أيضاً 100 سطر طلب ودفعة 25 منتجاً في Cloudflare المجاني، وراجع Firestore Usage وCloudflare logs وCloudinary usage وMaps quota. اختبارات Emulator الحالية لا تثبت الأداء أو انعدام تكلفة تشغيل الحسابات الفعلية.

## 7. عند تأجيل تشغيل المتجر
أبقِ GitHub على الخطة المجانية، Firebase Spark، Cloudflare Free وCloudinary Free. لا ترفع منتجات أو تخزن بيانات فعلية قبل جاهزية التشغيل. إذا لن يُستخدم الموقع عدة أشهر، لا تفعّل مفتاح Maps قبل الحاجة، ولا تترك رابط المتجر العام لاستقبال طلبات. إيقاف Cron أو Worker يخفض استهلاك الخطة المجانية لكنه يعطّل عمليات المتجر؛ أعد تفعيله قبل الإطلاق.
