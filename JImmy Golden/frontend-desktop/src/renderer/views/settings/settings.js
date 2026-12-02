let companyNameInput, companyAddressInput, companyPhoneInput, invoiceFooterInput, settingsForm;
let backupBtn, restoreBtn, updateBtn, updateRetryBtn, backupStatusEl, restoreStatusEl, updateStatusEl, themeToggleBtn;
let updateProgressWrapEl, updateProgressBarEl, updateProgressMetaEl;
let profileImageInput, profileImagePreview, removeImageBtn, saveBtn;
let changeLogLastModifiedEl, changeLogModifiedByEl, changeLogSummaryEl, appVersionValueEl;
let appUpdateStatusValueEl, appUpdateStatusMetaEl, localBackupValueEl, localBackupMetaEl;
let cloudBackupStatusValueEl, cloudBackupStatusMetaEl, databasePathValueEl, backupFolderValueEl;
let saveStateTimer = null;
let unsubscribeAppUpdateProgress = null;
let appUpdateProgressPollTimer = null;
let isAppUpdateDownloadRunning = false;
let initialFormSnapshot = '';
let currentAppVersion = '';
let currentMaxAllowedMachines = 1;
let cachedCloudBackupFiles = [];
let selectedCloudBackupPath = '';
const SETTINGS_TRACKING_FIELDS = [
    { key: 'companyName', label: 'اسم المؤسسة' },
    { key: 'companyPhone', label: 'رقم الهاتف' },
    { key: 'companyAddress', label: 'العنوان' },
    { key: 'invoiceFooter', label: 'ملاحظة الفاتورة' },
    { key: 'profileImage', label: 'الشعار' }
];
const CHANGELOG_HISTORY = [
    {
        version: '10.1.38',
        title: 'ما الجديد في التحديثات (سجل الإصدارات)',
        intro: 'مرحباً بك في «المحاسب الذهبي»! تم تحديث البرنامج وتثبيت الإصدار 10.1.38 بنجاح. يمكنك التمرير بالأسفل لاستعراض كافة التحديثات والإضافات:',
        items: [
            {
                title: 'تحسينات الأداء والاستقرار وعزل بيئات التشغيل',
                desc: 'تشديد قواعد حماية النسخ السحابي والمزامنة لعزل بيئة التشغيل الإنتاجية عن بيئات التجربة بشكل كامل، مع تحسين استقرار الرفع والإغلاق السحابي التلقائي.'
            }
        ]
    },
    {
        version: '10.1.37',
        title: 'ما الجديد في التحديثات (سجل الإصدارات)',
        intro: 'مرحباً بك في «المحاسب الذهبي»! تم تحديث البرنامج وتثبيت الإصدار 10.1.37 بنجاح. يمكنك التمرير بالأسفل لاستعراض كافة التحديثات والإضافات:',
        items: [
            {
                title: 'الرفع السحابي التلقائي عند الإغلاق مع شاشة التحميل الذهبية',
                desc: 'تفعيل الرفع التلقائي للسحابة عند إغلاق البرنامج افتراضياً للحسابات متعددة الأجهزة مع إظهار شاشة تحميل وتقدم أثناء الرفع بعد تسجيل الخروج، وإضافة الرفع السريع بنقرة واحدة مع كتابة ملاحظة اختيارية.'
            },
            {
                title: 'تنبيهات المزامنة الذكية وعرض بيانات النسخ والاحتفاظ بآخر 25 نسخة',
                desc: 'إظهار تنبيهات فورية عند وجود جهاز آخر نشط أو نسخة سحابية أحدث، وعرض اسم الجهاز والمستخدم والملاحظة على كل نسخة، مع تصميم قائمة بطاقات احترافية في الإعدادات ونافذة الاستعادة السحابية قبل الدخول بالاختصار (Ctrl+Shift+R)، ومنع رسالة وضع الطوارئ بعد الاستعادة.'
            }
        ]
    },
    {
        version: '10.1.36',
        title: 'ما الجديد في التحديثات (سجل الإصدارات)',
        intro: 'مرحباً بك في «المحاسب الذهبي»! تم تحديث البرنامج وتثبيت الإصدار 10.1.36 بنجاح. يمكنك التمرير بالأسفل لاستعراض كافة التحديثات والإضافات:',
        items: [
            {
                title: 'إصلاح الترقيم التلقائي لفواتير الشراء والمبيعات ومنع التكرار',
                desc: 'تطوير آلية استخراج رقم الفاتورة التلقائي في المشتريات والمبيعات لتعتمد على أعلى رقم فعلي مسجل بعد البادئة (PC- / SL-) مع التحقق من عدم وجود الرقم مسبقاً، مما يمنع ظهور أرقام مكررة عند حذف فواتير قديمة مع الحفاظ الكامل على جميع البيانات السابقة.'
            }
        ]
    },
    {
        version: '10.1.35',
        title: 'ما الجديد في التحديثات (سجل الإصدارات)',
        intro: 'مرحباً بك في «المحاسب الذهبي»! تم تحديث البرنامج وتثبيت الإصدار 10.1.35 بنجاح. يمكنك التمرير بالأسفل لاستعراض كافة التحديثات والإضافات:',
        items: [
            {
                title: 'الاستعادة المباشرة للنسخ السحابية ومن شاشة تسجيل الدخول',
                desc: 'إتاحة استعادة نسخة احتياطية مباشرة من شاشة تسجيل الدخول قبل الدخول للنظام، مع إضافة قائمة النسخ الاحتياطية السحابية في الإعدادات لاستعراضها واستعادتها بضغطة واحدة، وتحسين تنظيف حالة الجهاز والمزامنة تلقائياً بعد الاستعادة.'
            },
            {
                title: 'دعم تعدد الأجهزة المصرح بها للحسابات المعتمدة',
                desc: 'تحسين منظومة الترخيص لدعم أكثر من جهاز معتمد على نفس الحساب ضمن الحد المصرح به من لوحة الإدارة دون أي تعارض في الشهادات أو الرفع السحابي.'
            }
        ]
    },
    {
        version: '10.1.32',
        title: 'ما الجديد في التحديثات (سجل الإصدارات)',
        intro: 'مرحباً بك في «المحاسب الذهبي»! تم تحديث البرنامج وتثبيت الإصدار 10.1.32 بنجاح. يمكنك التمرير بالأسفل لاستعراض كافة التحديثات والإضافات:',
        items: [
            {
                title: 'نافذة تفصيلية احترافية للمستحقات على العملاء والموردين من لوحة التحكم',
                desc: 'إتاحة الضغط المباشر على «المستحق على العملاء» أو «المستحق للموردين» داخل بطاقة المستحقات في لوحة التحكم لفتح نافذة تفصيلية احترافية تعرض كل عميل أو مورد والمبلغ المستحق ونسبته من الإجمالي، مع شريط ملخص (الإجمالي، العدد، أعلى رصيد) وبحث فوري وترتيب مرن ودعم كامل للوضعين الفاتح والداكن.'
            }
        ]
    },
    {
        version: '10.1.31',
        title: 'ما الجديد في التحديثات (سجل الإصدارات)',
        intro: 'مرحباً بك في «المحاسب الذهبي»! تم تحديث البرنامج وتثبيت الإصدار 10.1.31 بنجاح. يمكنك التمرير بالأسفل لاستعراض كافة التحديثات والإضافات:',
        items: [
            {
                title: 'تحسين التنبيهات الذكية لأرصدة العملاء والموردين المتأخرة (+7 أيام)',
                desc: 'عرض إجمالي المتبقي الكلي لكل عميل أو مورد داخل جرس الإشعارات فقط في حال مرور أسبوع أو أكثر دون أي تحصيل أو سداد، مع إظهار تاريخ آخر عملية لتجنب الإزعاج والتركيز على المتأخرات الفعلية.'
            },
            {
                title: 'تحسين دقة أيقونة البرنامج وتوحيد اختصار «المحاسب الذهبي»',
                desc: 'إعادة بناء أيقونة «المحاسب الذهبي» بجميع المقاسات القياسية لويندوز لتظهر كاملة وواضحة دون قصّ في شريط العنوان وشريط المهام، مع توحيد اختصار سطح المكتب باسم «المحاسب الذهبي» وإزالة الاختصار القديم تلقائياً.'
            }
        ]
    },
    {
        version: '10.1.29',
        title: 'ما الجديد في التحديثات (سجل الإصدارات)',
        intro: 'مرحباً بك في «المحاسب الذهبي»! تم تحديث البرنامج وتثبيت الإصدار 10.1.29 بنجاح. يمكنك التمرير بالأسفل لاستعراض كافة التحديثات والإضافات:',
        items: [
            {
                title: 'الهوية الجديدة «المحاسب الذهبي» وتوحيد مسمى «نثريات الشركة»',
                desc: 'تحديث اسم البرنامج إلى «المحاسب الذهبي» عبر شاشة البداية والنوافذ والاختصار، وتوحيد مسمى «نثريات الشركة» لتمييزها بوضوح عن «نثريات المصنع».'
            },
            {
                title: 'إضافة حذف فاتورة المبيعات قبل الحفظ وبعد الحفظ',
                desc: 'إتاحة حذف فاتورة المبيعات بنفس تصميم وسلوك فاتورة المشتريات مع نافذة تأكيد احترافية وعكس الأثر تلقائياً على المخزن وحساب العميل.'
            },
            {
                title: 'تطوير نافذة إدارة صلاحيات الموظفين بالكامل',
                desc: 'تصميم جديد كلياً لصلاحيات المستخدمين يتضمن قوالب جاهزة (صلاحيات كاملة، كاشير، مشاهدة فقط)، ومفاتيح تبديل ملوّنة، وبحث سريع، وتحديد صف أو عمود بضغطة واحدة.'
            },
            {
                title: 'التنبيهات الذكية التلقائية ونظام تذاكر الدعم الفني المباشر',
                desc: 'إضافة تنبيهات ذكية تلقائية داخل جرس الإشعارات لنواقص المخزن والفواتير الآجلة المتأخرة ومستحقات الموردين، مع إمكانية إرسال تذاكر دعم فني مباشرة من داخل البرنامج واستلام الرد في جرس الإشعارات.'
            }
        ]
    },
    {
        version: '10.1.28',
        title: 'ما الجديد في التحديثات (سجل الإصدارات)',
        intro: 'مرحباً بك! تم تحديث البرنامج وتثبيت الإصدار 10.1.28 بنجاح. يمكنك التمرير بالأسفل لاستعراض كافة التحديثات والإضافات في الإصدار الحالي وجميع الإصدارات السابقة:',
        items: [
            {
                title: 'إضافة مركز الإشعارات اللحظي في الشريط العلوي',
                desc: 'إضافة أيقونة جرس الإشعارات الاحترافية في أعلى الشاشة مع عداد أحمر للإشعارات الجديدة غير المقروءة وقائمة منسدلة متناسقة في الوضعين المظلم والفاتح، تتحدث تلقائياً لحظياً دون الحاجة لإعادة تشغيل البرنامج.'
            },
            {
                title: 'تحسين التثبيت التلقائي في نافذة التحديث الإجباري',
                desc: 'ضبط مسار تشغيل ملف التثبيت التلقائي فور اكتمال التنزيل بنسبة 100% مع رسائل حالة أوضح لضمان سلاسة التحديثات القادمة.'
            }
        ]
    },
    {
        version: '10.1.27',
        title: 'ما الجديد في التحديثات (سجل الإصدارات)',
        intro: 'مرحباً بك! تم تحديث البرنامج وتثبيت الإصدار 10.1.27 بنجاح. يمكنك التمرير بالأسفل لاستعراض كافة التحديثات والإضافات في الإصدار الحالي وجميع الإصدارات السابقة:',
        items: [
            {
                title: 'تطوير تصدير PDF للتقرير المالي اليومي الشامل بالكامل',
                desc: 'إعادة بناء محرك تصدير PDF للتقرير المالي اليومي الشامل بتصميم A4 أبيض احترافي منظم وموحّد بالكامل في الوضعين المظلم والفاتح، مع منع تقطيع الجداول وتحسين تباين الأرقام والألوان للطباعة والمشاركة.'
            },
            {
                title: 'إصلاح وتجديد تصميم صفحة إدارة المستخدمين',
                desc: 'إصلاح مشكلة الشاشة البيضاء عند فتح إدارة المستخدمين وإعادة تصميم الصفحة بالكامل بشكل احترافي متناسق في الوضعين المظلم والفاتح.'
            },
            {
                title: 'تنظيم الشريط العلوي ونقل الدعم الفني إلى الإعدادات',
                desc: 'نقل زر الدعم الفني إلى قسم الأدوات والمظهر داخل صفحة الإعدادات لتبسيط الشريط العلوي، وتحويل القوائم المنسدلة التي تحتوي على خيار واحد (مثل المبيعات) إلى رابط مباشر سريع.'
            },
            {
                title: 'دعم شريط الإعلانات والتنبيهات المباشرة والتحكم الشامل بالميزات',
                desc: 'دعم عرض رسائل التنبيه الخاصة وشريط الإعلانات العام داخل البرنامج مع دعم الأوامر السحابية (النسخ الاحتياطي الفوري وإعادة تعيين كلمة المرور)، وتوسيع صلاحيات تخصيص الصفحات والمزامنة السحابية للهاتف.'
            }
        ]
    },
    {
        version: '10.1.25',
        title: 'ما الجديد في التحديثات (سجل الإصدارات)',
        intro: 'مرحباً بك! تم تحديث البرنامج وتثبيت الإصدار 10.1.25 بنجاح. يمكنك التمرير بالأسفل لاستعراض كافة التحديثات والإضافات في الإصدار الحالي وجميع الإصدارات السابقة:',
        items: [
            {
                title: 'إصلاح حساب الإجمالي والدفع النقدي التلقائي في الفواتير',
                desc: 'إصلاح الحساب الفوري لإجماليات فاتورة المبيعات مع الإضافة التلقائية لصف الصنف التالي، وتفعيل التعبئة التلقائية للمدفوع وتصفير المتبقي عند اختيار الدفع كاش (نقدي) في المبيعات والمشتريات.'
            },
            {
                title: 'تطوير نافذة أوزان البساكيل وتخصيص التقريب لأقرب 50',
                desc: 'تحسين تصميم نافذة أوزان البساكيل بإضافة ترقيم الوزنات واسم الصنف وعداد الوزنات وزر مسح الكل وتنسيق أزرار الحفظ والإلغاء، مع إتاحة تفعيل أو إيقاف التقريب لأقرب 50 في المشتريات حسب العميل.'
            },
            {
                title: 'التحكم في مسار قاعدة البيانات ومجلد النسخ الاحتياطية وصلاحيات القوائم',
                desc: 'إتاحة تغيير وحفظ مسار قاعدة البيانات ومجلد النسخ الاحتياطية من صفحة الإعدادات لأي قرص أو مجلد بشكل دائم، مع ربط إقفال الوردية وصفحات التعاملات المالية بصلاحيات الظهور المخصصة.'
            }
        ]
    },
    {
        version: '10.1.24',
        title: 'ما الجديد في التحديثات (سجل الإصدارات)',
        intro: 'مرحباً بك! تم تحديث البرنامج وتثبيت الإصدار 10.1.24 بنجاح. يمكنك التمرير بالأسفل لاستعراض كافة التحديثات والإضافات في الإصدار الحالي وجميع الإصدارات السابقة:',
        items: [
            {
                title: 'تحسين شاشة تسجيل بيانات المؤسسة ومزامنتها الفورية',
                desc: 'تحسين ألوان وتباين نافذة تسجيل بيانات المؤسسة لأول مرة مع مزامنة الاسم والنشاط ورقم الهاتف تلقائياً عند الحفظ أو التعديل من الإعدادات.'
            },
            {
                title: 'إضافة زر الدعم الفني وتذكير الاشتراك ونظام التحديث الذكي',
                desc: 'إضافة زر الدعم الفني السريع في الهيدر لعرض معلومات الجهاز والاشتراك والتواصل الفوري عبر الواتساب، مع شريط تذكير لطيف قبل انتهاء الاشتراك بـ 5 أيام ودعم تمدد المساحات المرن.'
            }
        ]
    },
    {
        version: '10.1.23',
        title: 'ما الجديد في التحديثات (سجل الإصدارات)',
        intro: 'مرحباً بك! تم تحديث البرنامج وتثبيت الإصدار 10.1.23 بنجاح. يمكنك التمرير بالأسفل لاستعراض كافة التحديثات والإضافات في الإصدار الحالي وجميع الإصدارات السابقة:',
        items: [
            {
                title: 'إرفاق صور التحويل والاستلام وملفات PDF لسندات السداد والتحصيل (للحسابات المفعّلة)',
                desc: 'إمكانية رفع عدة صور (مع ضغط تلقائي للحفاظ على المساحة) وملفات PDF لكل سند في صفحتي سداد لمورد وتحصيل من عميل مع حفظها منظمة داخل مجلد Image، وعرضها في شاشة معاينة مكبّرة تدعم التكبير والتنقل في السندات وكشف الحساب والمالية والتقارير.'
            },
            {
                title: 'تخصيص الوحدات والميزات حسب نشاط كل عميل',
                desc: 'تفعيل نظام إدارة الميزات المخصصة سحابياً لكل حساب لضبط ظهور الأقسام الإضافية (مثل شغل خارجي والمرفقات) تلقائياً بما يتناسب مع احتياج كل نشاط.'
            }
        ]
    },
    {
        version: '10.1.22',
        title: 'ما الجديد في التحديثات (سجل الإصدارات)',
        intro: 'مرحباً بك! تم تحديث البرنامج وتثبيت الإصدار 10.1.22 بنجاح. يمكنك التمرير بالأسفل لاستعراض كافة التحديثات والإضافات في الإصدار الحالي وجميع الإصدارات السابقة:',
        items: [
            {
                title: 'دعم تعدد أرقام الفواتير لنفس العملية في تحت التحصيل ومنع التكرار',
                desc: 'إمكانية إدخال عدة أرقام فواتير للعملية الواحدة بنظام الشارات المدمجة (Tags) بجانب عنوان الحقل دون تغيير حجم النافذة، مع عرضها كشارات منظمة في جدولي تحت التحصيل والتشغيل، ودعم الربط والبحث بأي رقم منها في إيرادات التصدير، ومنع حفظ أي رقم فاتورة متكرر مع إظهار تنبيه فوري.'
            },
            {
                title: 'توسيع حقل السعر في فاتورة المشتريات',
                desc: 'تكبير عرض خانة سعر الشراء في جدول أصناف فاتورة المشتريات لعرض الأرقام الكبيرة والعشرية كاملة بوضوح دون قص أو الحاجة إلى تمرير جانبي.'
            },
            {
                title: 'إضافة شريط تمرير رأسي في نافذة إضافة إيراد تصدير',
                desc: 'تفعيل التمرير الرأسي السلس داخل نافذة إضافة إيراد تصدير عند زيادة عدد سطور أسعار الصرف والتعاملات، مع إبقاء عنوان النافذة وأزرار الحفظ والإلغاء ظاهرة وثابتة.'
            }
        ]
    },
    {
        version: '10.1.20',
        title: 'ما الجديد في التحديثات (سجل الإصدارات)',
        intro: 'مرحباً بك! تم تحديث البرنامج وتثبيت الإصدار 10.1.20 بنجاح. يمكنك التمرير بالأسفل لاستعراض كافة التحديثات والإضافات في الإصدار الحالي وجميع الإصدارات السابقة:',
        items: [
            {
                title: 'إصلاح تحديث فاتورة المشتريات وكشف حساب المورد',
                desc: 'عند تعديل فاتورة مشتريات محفوظة (الأصناف أو الأوزان أو المعدل أو السعر أو المدفوع) يُعاد حساب المبلغ المتبقي تلقائياً بدل الاحتفاظ بقيمة قديمة، وتم إصلاح البيانات القديمة التي كانت تسبب اختلاف رصيد المورد في تقارير العملاء، مع عرض المتبقي الفعلي في كشف الحساب.'
            }
        ]
    },
    {
        version: '10.1.19',
        title: 'ما الجديد في التحديثات (سجل الإصدارات)',
        intro: 'مرحباً بك! تم تحديث البرنامج وتثبيت الإصدار 10.1.19 بنجاح. يمكنك التمرير بالأسفل لاستعراض كافة التحديثات والإضافات في الإصدار الحالي وجميع الإصدارات السابقة:',
        items: [
            {
                title: 'ترتيب سجل العمليات في تقارير العملاء من الأحدث للأقدم مع إضافة ترقيم الصفحات',
                desc: 'عرض أحدث العمليات في أعلى جدول سجل العمليات بصفحة تقارير العملاء مع الحفاظ على دقة الرصيد التراكمي، وإضافة شريط ترقيم الصفحات وتحديد عدد المعروض في نهاية الجدول مع بقاء الرصيد الختامي وكروت الإجماليات والطباعة شاملة لكامل الحساب.'
            },
            {
                title: 'توسيع وتنسيق نافذة تفاصيل شحنة مشتريات شغل خارجي',
                desc: 'تكبير عرض نافذة تفاصيل شحنة مشتريات شغل خارجي وتوزيع أقسام الدفعات والتكاليف وحالة المخزون أفقياً لإلغاء شريط التمرير الداخلي ومنع انقسام النصوص والأرقام على سطرين.'
            }
        ]
    },
    {
        version: '10.1.18',
        title: 'تحديثات الإصدار 10.1.18',
        items: [
            {
                title: 'ربط مستقل لخصم كل فاتورة في إيرادات التصدير مع تحت التحصيل',
                desc: 'حفظ مبلغ الخصم لكل دفعة إيراد تصدير بشكل مستقل بحيث يظهر الخصم السابق من الفواتير المرتبطة في شارة واضحة ويبقى حقل الخصم فارغاً عند إضافة دفعة جديدة، مع حذف الخصم تلقائياً من تحت التحصيل عند حذف الدفعة الخاصة به.'
            },
            {
                title: 'تكبير نافذة إضافة إيراد تصدير وتحسين اختيار الفاتورة المرتبطة',
                desc: 'توسيع نافذة إضافة إيراد تصدير لإلغاء شريط التمرير الداخلي بالكامل، واقتصار جلب تفاصيل الفاتورة المرتبطة من تحت التحصيل على الضغط الفعلي عليها من القائمة المنسدلة بعد كتابة رقمها.'
            }
        ]
    },
    {
        version: '10.1.17',
        title: 'تحديثات الإصدار 10.1.17',
        items: [
            {
                title: 'ربط مباشر بين بطاقات إجمالي الأجور وإجمالي السُلف المخصومة وصافي المستحق',
                desc: 'ضبط بطاقة إجمالي السُلف وخانة السُلف في جدول إدارة العمال لتعرض المبلغ المخصوم فعلياً في الأسبوع الحالي كرقم أساسي يتطابق طرحه مباشرة مع صافي المستحق، مع إظهار الرصيد المتبقي المرحّل للأسبوع القادم أسفلها.'
            },
            {
                title: 'سجل تراكمي شامل لجميع إصدارات وتحديثات البرنامج بشريط تمرير احترافي',
                desc: 'تطوير نافذة «ما الجديد» في الإعدادات لتحتفظ بسجل كامل لجميع التحديثات والإصدارات المتتالية مع إمكانية التمرير السلس لاستعراض ما تم إضافته في كل إصدار.'
            }
        ]
    },
    {
        version: '10.1.16',
        title: 'تحديثات الإصدار 10.1.16',
        items: [
            {
                title: 'منظومة ترحيل سُلف العمال والتنزيل الأسبوعي الجزئي',
                desc: 'إظهار رصيد السُلف المرحّل على كل عامل من الأسابيع السابقة تلقائياً، مع إمكانية تحديد المبلغ المخصوم من راتب الأسبوع الحالي وترحيل المتبقي للأسبوع الجديد وعرض سجل السُلف والتنزيلات السابقة.'
            },
            {
                title: 'تطوير نافذة التحضير اليومي السريع بالأسماء والحفظ التلقائي',
                desc: 'تفعيل الحفظ الفوري في قاعدة البيانات عند تطبيق الحضور اليومي بالأسماء، ومنع اختفاء السهرات المسجلة مسبقاً عند تحديث اليوم على مراحل، وتحسين مطابقة الأسماء المركبة والأقواس.'
            }
        ]
    },
    {
        version: '10.1.15',
        title: 'تحديثات الإصدار 10.1.15',
        items: [
            {
                title: 'بطاقة ونافذة تفاصيل الفواتير المخصومة في تحت التحصيل',
                desc: 'إضافة بطاقة إجمالي الخصومات بالدولار في صفحة تحت التحصيل مع نافذة تفصيلية موسعة بشريط تمرير لعرض الفواتير المخصومة وقيمتها قبل وبعد الخصم والبيان.'
            }
        ]
    },
    {
        version: '10.1.14',
        title: 'تحديثات الإصدار 10.1.14',
        items: [
            {
                title: 'تمييز وعزل أرقام الفواتير المكررة في تحت التحصيل وإيرادات التصدير',
                desc: 'تلوين الفواتير التي تحمل نفس الرقم بلون موحد مميز في تحت التحصيل، ومعاملة كل سجل بشكل مستقل تماماً عند التحصيل والمطابقة.'
            }
        ]
    },
    {
        version: '10.1.9',
        title: 'تحديثات الإصدار 10.1.9',
        items: [
            {
                title: 'توسيع خيارات العمل الإضافي (الأوفرتايم) حتى 5 أيام',
                desc: 'إتاحة تسجيل وحساب العمل الإضافي للعمال بخيارات مرنة تبدأ من نصف يوم وتصل حتى 5 أيام مع الضبط التلقائي للمستحقات المالية.'
            },
            {
                title: 'تحسين استقرار جداول الشيفتات والقوائم المنسدلة',
                desc: 'ضبط استقرار وثبات عرض أعمدة جدول الشيفتات، وتحديث القوائم المنسدلة المخصصة لتسهيل التمرير والاختيار بسلاسة.'
            },
            {
                title: 'دقة المزامنة الفورية والتفاضلية للأطراف',
                desc: 'تطوير رصد التغييرات وتشفير بصمة الأطراف لضمان مزامنة أي تعديل على أسماء وبيانات العملاء والموردين فوراً حتى لو كان حرفاً واحداً، وتفعيل الفحص الإجباري الفوري.'
            },
            {
                title: 'تحصينات أمنية متقدمة للتراخيص وربط العتاد',
                desc: 'إلزام ربط الأجهزة بجميع أنواع التراخيص حتى في وضع عدم الاتصال (الأوفلاين)، وتأمين النظام ضد محاولات النقل غير المصرح بها أو التلاعب بالساعة.'
            }
        ]
    }
];
const CURRENT_CHANGELOG = CHANGELOG_HISTORY[0];
let ar = {};
const { t, fmt } = window.i18n?.createPageHelpers?.(() => ar) || { t: (k, f = '') => f, fmt: (t, v = {}) => String(t || '') };

function buildTopNavHTML() {
    if (window.navManager && typeof window.navManager.getTopNavHTML === 'function') {
        return window.navManager.getTopNavHTML(t);
    }
    return '';
}

document.addEventListener('DOMContentLoaded', async () => {
    try {
        if (window.i18n && typeof window.i18n.loadArabicDictionary === 'function') {
            ar = await window.i18n.loadArabicDictionary();
        }
        renderPage();
        initializeElements();
        renderChangelogModal();
        await loadSettings();
        await loadSystemStatusSummary();
        await loadLicenseStatusCard();

        // التحقق من إظهار ملاحظات التحديث تلقائياً لمرة واحدة
        const CURRENT_VERSION = getCurrentChangelogVersion();
        const lastSeenVersion = localStorage.getItem('last_seen_changelog_version');
        if (lastSeenVersion !== CURRENT_VERSION) {
            setTimeout(() => {
                document.getElementById('changelogModal')?.classList.remove('hidden');
                localStorage.setItem('last_seen_changelog_version', CURRENT_VERSION);
            }, 800);
        }
    } catch (error) {
        console.error('Initialization Error:', error);
        if (window.toast && typeof window.toast.error === 'function') {
            window.toast.error(t('alerts.initError', 'حدث خطأ أثناء تهيئة الصفحة، يرجى إعادة التحميل'));
        }
    }
});

function renderPage() {
    const app = document.getElementById('app');
    app.innerHTML = `
        ${buildTopNavHTML()}

        <main class="content">
            <!-- Page Hero -->
            <div class="page-hero">
                <div class="page-hero-right">
                    <div class="page-hero-icon"><i class="fas fa-cog"></i></div>
                    <div>
                        <h1>${t('settings.title', 'إعدادات النظام')}</h1>
                        <p>${t('settings.subtitle', 'إدارة بيانات المؤسسة والنسخ الاحتياطي ومظهر النظام')}</p>
                    </div>
                </div>
            </div>

            <!-- Company Information Section -->
            <div class="settings-card">
                <div class="section-header">
                    <div class="section-header-icon company"><i class="fas fa-building"></i></div>
                    <h2>${t('settings.companySection', 'بيانات المؤسسة')}<span>${t('settings.companySectionDesc', 'معلومات الشركة التي تظهر في الفواتير والتقارير')}</span></h2>
                </div>
                <form id="settingsForm">
                    <div class="settings-sections">
                        <section class="settings-subsection subsection-company">
                            <h3 class="subsection-title">
                                <span class="subsection-title-main"><i class="fas fa-building"></i> بيانات المؤسسة</span>
                                <span class="subsection-title-sub">الاسم ورقم الهاتف المعتمدان في الفواتير والتقارير.</span>
                            </h3>
                            <div class="subsection-grid">
                                <div class="form-group">
                                    <label><i class="fas fa-building"></i> اسم المؤسسة</label>
                                    <input type="text" id="companyName" class="form-control" placeholder="مثال: مؤسسة النور التجارية">
                                </div>
                                <div class="form-group">
                                    <label><i class="fas fa-phone"></i> رقم الهاتف</label>
                                    <input type="text" id="companyPhone" class="form-control" placeholder="مثال: 01012345678">
                                </div>
                            </div>
                        </section>

                        <section class="settings-subsection subsection-logo">
                            <h3 class="subsection-title">
                                <span class="subsection-title-main"><i class="fas fa-image"></i> الشعار</span>
                                <span class="subsection-title-sub">الصورة الرسمية التي تظهر في المستندات المطبوعة.</span>
                            </h3>
                            <div class="form-group">
                                <label><i class="fas fa-image"></i> صورة الشعار</label>
                                <div class="profile-image-section">
                                    <div class="profile-image-preview" id="profileImagePreview">
                                        <i class="fas fa-user-circle profile-placeholder-icon"></i>
                                    </div>
                                    <div class="profile-image-actions">
                                        <label class="btn-upload" for="profileImageInput">
                                            <i class="fas fa-upload"></i> ${t('settings.uploadImage', 'اختر صورة')}
                                        </label>
                                        <span class="btn-upload-meta">الصيغ المسموحة: PNG / JPG / WEBP - حتى 2MB</span>
                                        <input type="file" id="profileImageInput" accept="image/png,image/jpeg,image/webp" style="display:none;">
                                        <button type="button" id="removeImageBtn" class="btn-remove-image" style="display:none;">
                                            <i class="fas fa-trash"></i> ${t('settings.removeImage', 'إزالة الصورة')}
                                        </button>
                                        <span class="profile-image-hint">${t('settings.profileImageDesc', 'صورة تظهر في التقارير وملفات PDF')}</span>
                                    </div>
                                </div>
                            </div>
                        </section>

                        <section class="settings-subsection subsection-address">
                            <h3 class="subsection-title">
                                <span class="subsection-title-main"><i class="fas fa-map-marker-alt"></i> العنوان</span>
                                <span class="subsection-title-sub">العنوان الذي يظهر في رأس الفاتورة والتقارير.</span>
                            </h3>
                            <div class="form-group">
                                <label><i class="fas fa-map-marker-alt"></i> العنوان</label>
                                <textarea id="companyAddress" class="form-control" rows="3" placeholder="مثال: القاهرة - مدينة نصر"></textarea>
                            </div>
                        </section>

                        <section class="settings-subsection subsection-footer">
                            <h3 class="subsection-title">
                                <span class="subsection-title-main"><i class="fas fa-file-alt"></i> ملاحظات الفاتورة</span>
                                <span class="subsection-title-sub">نص مختصر يظهر أسفل جميع فواتير الطباعة.</span>
                            </h3>
                            <div class="form-group">
                                <label><i class="fas fa-file-alt"></i> ملاحظة الفاتورة</label>
                                <textarea id="invoiceFooter" class="form-control" rows="3" placeholder="مثال: شكرا لتعاملكم معنا"></textarea>
                            </div>
                        </section>
                    </div>
                    <div class="settings-save-bar">
                        <button type="submit" class="btn-save" data-save-state="idle">
                            <i class="fas fa-save"></i>
                            <span class="btn-save-text">${t('settings.saveSettings', 'حفظ الإعدادات')}</span>
                        </button>
                    </div>
                </form>
            </div>

            <div class="settings-card audit-card">
                <div class="section-header">
                    <div class="section-header-icon audit"><i class="fas fa-history"></i></div>
                    <h2>سجل التغييرات<span>آخر تعديل، من عدل، وماذا تم تغييره.</span></h2>
                </div>
                <div class="change-log-grid">
                    <div class="change-log-row">
                        <div class="change-log-label">آخر تعديل</div>
                        <div class="change-log-value" id="settingsAuditLastModified">لا يوجد تعديل مسجل بعد</div>
                    </div>
                    <div class="change-log-row">
                        <div class="change-log-label">من عدّل</div>
                        <div class="change-log-value" id="settingsAuditModifiedBy">-</div>
                    </div>
                    <div class="change-log-row">
                        <div class="change-log-label">ماذا تم تغييره</div>
                        <div class="change-log-value" id="settingsAuditSummary">-</div>
                    </div>
                </div>
            </div>

            <!-- Appearance & Backup Section -->
            <div class="settings-card">
                <div class="section-header">
                    <div class="section-header-icon appearance"><i class="fas fa-sliders-h"></i></div>
                    <h2>${t('settings.toolsSection', 'الأدوات والمظهر')}<span>${t('settings.toolsSectionDesc', 'تغيير المظهر والنسخ الاحتياطي واستعادة البيانات')}</span></h2>
                </div>
                <div class="action-cards-grid">
                    <!-- Theme Card -->
                    <div class="action-card theme-card">
                        <div class="action-card-header">
                            <div class="action-card-icon theme"><i class="fas fa-palette"></i></div>
                            <h3>${t('settings.appearanceTitle', 'مظهر النظام')}</h3>
                        </div>
                        <p class="action-card-desc">${t('settings.appearanceDesc', 'تغيير وضع العرض بين المظلم والفاتح من هنا.')}</p>
                        <button id="themeToggleBtn" class="btn-action theme-btn" data-theme-toggle><i class="fas fa-moon"></i> ${t('settings.toggleTheme', 'تبديل المظهر')}</button>
                    </div>
                    <!-- Support Card -->
                    <div class="action-card support-card">
                        <div class="action-card-header">
                            <div class="action-card-icon" style="background:rgba(34,197,94,0.16);color:#22c55e;"><i class="fab fa-whatsapp"></i></div>
                            <h3>الدعم الفني والتواصل</h3>
                        </div>
                        <p class="action-card-desc">تواصل مباشرة مع فريق الدعم الفني عبر واتساب للاستفسارات أو تجديد الاشتراك.</p>
                        <button type="button" id="settingsSupportBtn" class="btn-action" style="background:linear-gradient(135deg,#16a34a,#15803d);color:#fff;"><i class="fab fa-whatsapp"></i> فتح الدعم الفني</button>
                    </div>
                    <!-- Backup Card -->
                    <div class="action-card backup-card">
                        <div class="action-card-header">
                            <div class="action-card-icon backup"><i class="fas fa-cloud-upload-alt"></i></div>
                            <h3>${t('settings.backupTitle', 'إنشاء نسخة احتياطية')}</h3>
                        </div>
                        <p class="action-card-desc">${t('settings.backupDesc', 'احفظ نسخة احتياطية من بياناتك في أي مكان تختاره على جهازك.')}</p>
                        <div id="cloudBackupQuickWrap" style="display:flex;flex-direction:column;gap:8px;" hidden>
                            <input type="text" id="cloudBackupNoteInput" class="form-control" maxlength="160" placeholder="${t('settings.cloudNotePlaceholder', 'ملاحظة اختيارية على النسخة (مثال: فواتير المساء)...')}" style="font-size:0.84rem;min-height:36px;padding:7px 11px;">
                            <button type="button" id="quickCloudBackupBtn" class="btn-action" style="background:linear-gradient(135deg,#0284c7,#0369a1);"><i class="fas fa-cloud-upload-alt"></i> ${t('settings.quickCloudBackupBtn', 'رفع نسخة للسحابة الآن')}</button>
                        </div>
                        <button id="backupBtn" class="btn-action backup-btn"><i class="fas fa-download"></i> ${t('settings.backupNow', 'إنشاء نسخة احتياطية الآن')}</button>
                        <div id="autoCloudBackupWrap" class="cloud-auto-toggle-row" hidden>
                            <div class="cloud-auto-toggle-info">
                                <span class="cloud-auto-toggle-title"><i class="fas fa-power-off" style="color:#38bdf8;"></i> ${t('settings.autoCloudBackupLabel', 'الرفع التلقائي للسحابة عند الإغلاق')}</span>
                                <span class="cloud-auto-toggle-desc">${t('settings.autoCloudBackupDesc', 'رفع نسخة احتياطية تلقائياً إلى السحابة عند إغلاق البرنامج')}</span>
                            </div>
                            <label class="cloud-switch" title="${t('settings.autoCloudBackupLabel', 'الرفع التلقائي للسحابة عند الإغلاق')}">
                                <input type="checkbox" id="autoCloudBackupToggle" checked>
                                <span class="cloud-switch-slider"></span>
                            </label>
                        </div>
                        <small id="backupStatus" class="status-text"></small>
                    </div>
                    <!-- Update Card -->
                    <div class="action-card update-card">
                        <div class="action-card-header">
                            <div class="action-card-icon update"><i class="fas fa-sync-alt"></i></div>
                            <h3>${t('settings.updateTitle', 'تحديث البرنامج')}</h3>
                        </div>
                        <p class="action-card-desc">${t('settings.updateDesc', 'تحقق من آخر إصدار من GitHub Releases ونزل ملف التحديث على جهاز العميل.')}</p>
                        <button id="updateBtn" class="btn-action update-btn"><i class="fas fa-cloud-download-alt"></i> <span class="update-btn-text">${t('settings.updateNow', 'فحص وتنزيل التحديث')}</span></button>
                        <button id="updateRetryBtn" class="btn-action update-retry-btn" hidden><i class="fas fa-redo-alt"></i> <span class="update-retry-btn-text">إعادة المحاولة</span></button>
                        <button type="button" id="showChangelogBtn" class="btn-action changelog-btn" style="margin-top: 10px; background-color: var(--background-secondary, #f1f5f9); color: var(--text-color, #0f172a); border: 1px solid var(--border-color, #e2e8f0);"><i class="fas fa-bullhorn"></i> ما الجديد في هذا التحديث؟</button>
                        <div id="updateProgressWrap" class="update-progress" hidden>
                            <div class="update-progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
                                <div id="updateProgressBar" class="update-progress-fill"></div>
                            </div>
                            <div id="updateProgressMeta" class="update-progress-meta">0%</div>
                        </div>
                        <small id="updateStatus" class="status-text"></small>
                    </div>
                    <!-- Restore Card -->
                    <div class="action-card restore-card">
                        <div class="action-card-header">
                            <div class="action-card-icon restore"><i class="fas fa-upload"></i></div>
                            <h3>${t('settings.restoreTitle', 'إعادة توجيه البيانات من نسخة')}</h3>
                        </div>
                        <p class="action-card-desc">${t('settings.restoreDesc', 'استبدل قاعدة البيانات الحالية بملف نسخة احتياطية محفوظ لديك، ثم سيعاد تشغيل النظام.')}</p>
                        <button id="restoreBtn" class="btn-action restore-btn"><i class="fas fa-undo-alt"></i> ${t('settings.restoreNow', 'استعادة من نسخة احتياطية')}</button>
                        <div id="cloudRestoreWrap" class="cloud-restore-wrap" hidden>
                            <div class="cloud-restore-header">
                                <span class="cloud-restore-title"><i class="fas fa-cloud-download-alt"></i> ${t('settings.cloudRestoreTitle', 'النسخ الاحتياطية السحابية')}</span>
                                <button type="button" id="refreshCloudBackupsBtn" class="cloud-restore-refresh-btn" title="تحديث القائمة"><i class="fas fa-sync-alt"></i></button>
                            </div>
                            <div id="cloudBackupList" class="cloud-restore-list" role="listbox"></div>
                            <button type="button" id="restoreCloudBtn" class="btn-action restore-btn" style="background:linear-gradient(135deg,#0284c7,#0369a1);" disabled><i class="fas fa-cloud-download-alt"></i> ${t('settings.cloudRestoreBtn', 'استعادة من السحابة')}</button>
                        </div>
                        <small id="restoreStatus" class="status-text"></small>
                    </div>
                    <div class="action-card license-card">
                        <div class="action-card-header">
                            <div class="action-card-icon license"><i class="fas fa-shield-alt"></i></div>
                            <div>
                                <h3>${t('settings.licenseCardTitle', 'صلاحية واشتراك البرنامج')}</h3>
                                <span id="licenseStatusBadge" class="license-status-badge">جاري الفحص...</span>
                            </div>
                        </div>
                        <div class="license-card-content">
                            <div class="license-countdown-box">
                                <div class="license-countdown-number" id="licenseRemainingDays">-</div>
                                <div class="license-countdown-label" id="licenseRemainingLabel">يوم متبقي في الصلاحية</div>
                            </div>
                            <div class="license-details-list">
                                <div class="license-detail-row">
                                    <span class="detail-label"><i class="fas fa-calendar-check"></i> تاريخ التفعيل:</span>
                                    <span class="detail-value" id="licenseStartDate">-</span>
                                </div>
                                <div class="license-detail-row">
                                    <span class="detail-label"><i class="fas fa-calendar-times"></i> تاريخ الانتهاء:</span>
                                    <span class="detail-value" id="licenseEndDate">-</span>
                                </div>
                                <div class="license-detail-row">
                                    <span class="detail-label"><i class="fas fa-certificate"></i> نوع الترخيص:</span>
                                    <span class="detail-value" id="licenseStatusText">-</span>
                                </div>
                            </div>
                            <div class="license-machine-section">
                                <label class="license-machine-label"><i class="fas fa-desktop"></i> رقم الجهاز (Machine ID):</label>
                                <div class="license-machine-input-wrap">
                                    <input type="text" id="licenseMachineIdInput" class="license-machine-input" readonly placeholder="جاري التحميل...">
                                    <button type="button" id="copyLicenseMachineBtn" class="btn-copy-machine" title="نسخ رقم الجهاز">
                                        <i class="fas fa-copy"></i>
                                        <span>نسخ</span>
                                    </button>
                                </div>
                            </div>
                        </div>
                        <button type="button" id="openRenewModalBtn" class="btn-action license-btn"><i class="fas fa-key"></i> تجديد الاشتراك / تفعيل الكود</button>
                    </div>
                </div>
            </div>

            <!-- System Info Section -->
            <div class="settings-card">
                <div class="section-header">
                    <div class="section-header-icon system"><i class="fas fa-info-circle"></i></div>
                    <h2>${t('settings.systemInfoSection', 'معلومات النظام')}<span>${t('settings.systemInfoDesc', 'تفاصيل إصدار التطبيق وحالة قاعدة البيانات')}</span></h2>
                </div>
                <div class="system-info-grid">
                    <div class="info-item">
                        <div class="info-item-icon"><i class="fas fa-code-branch"></i></div>
                        <div class="info-item-content">
                            <div class="info-item-label">${t('settings.version', 'إصدار التطبيق')}</div>
                            <div class="info-item-value" id="appVersionValue">-</div>
                        </div>
                    </div>
                    <div class="info-item">
                        <div class="info-item-icon"><i class="fas fa-download"></i></div>
                        <div class="info-item-content">
                            <div class="info-item-label">حالة التحديث</div>
                            <div class="info-item-value" id="appUpdateStatusValue">-</div>
                            <div class="info-item-meta" id="appUpdateStatusMeta">-</div>
                        </div>
                    </div>
                    <div class="info-item">
                        <div class="info-item-icon"><i class="fas fa-hdd"></i></div>
                        <div class="info-item-content">
                            <div class="info-item-label">آخر نسخة محلية</div>
                            <div class="info-item-value" id="localBackupValue">-</div>
                            <div class="info-item-meta" id="localBackupMeta">-</div>
                        </div>
                    </div>
                    <div class="info-item">
                        <div class="info-item-icon"><i class="fas fa-cloud"></i></div>
                        <div class="info-item-content">
                            <div class="info-item-label">الحفظ السحابي</div>
                            <div class="info-item-value" id="cloudBackupStatusValue">-</div>
                            <div class="info-item-meta" id="cloudBackupStatusMeta">-</div>
                        </div>
                    </div>
                    <div class="info-item">
                        <div class="info-item-icon"><i class="fas fa-database"></i></div>
                        <div class="info-item-content">
                            <div class="info-item-label" style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                                <span>مسار قاعدة البيانات</span>
                                <button type="button" id="changeDatabasePathBtn" class="btn btn-outline" style="padding:3px 10px;font-size:0.78rem;min-height:28px;">تغيير المسار</button>
                            </div>
                            <div class="info-item-value is-path" id="databasePathValue">-</div>
                        </div>
                    </div>
                    <div class="info-item">
                        <div class="info-item-icon"><i class="fas fa-folder-open"></i></div>
                        <div class="info-item-content">
                            <div class="info-item-label" style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                                <span>مجلد النسخ الاحتياطية</span>
                                <button type="button" id="changeBackupFolderBtn" class="btn btn-outline" style="padding:3px 10px;font-size:0.78rem;min-height:28px;">تغيير المجلد</button>
                            </div>
                            <div class="info-item-value is-path" id="backupFolderValue">-</div>
                        </div>
                    </div>
                </div>
            </div>
        </main>

        <div class="workers-modal-overlay hidden" id="changelogModal">
            <div class="workers-modal changelog-modal" role="dialog" aria-modal="true" aria-labelledby="changelogModalTitle">
                <div class="workers-modal-header">
                    <h2 id="changelogModalTitle"><i class="fas fa-sparkles"></i> ما الجديد في التحديث الجديد ✨</h2>
                    <button type="button" class="workers-modal-close" data-close-modal="changelogModal"><i class="fas fa-times"></i></button>
                </div>
                <div class="workers-modal-body" id="changelogModalBody"></div>
                <div class="workers-modal-footer">
                    <button type="button" class="workers-btn workers-btn-primary" data-close-modal="changelogModal">فهمت، إغلاق</button>
                </div>
            </div>
        </div>

        <div class="workers-modal-overlay hidden" id="renewLicenseModal">
            <div class="workers-modal" role="dialog" aria-modal="true" aria-labelledby="renewLicenseModalTitle" style="max-width: 480px;">
                <div class="workers-modal-header">
                    <h2 id="renewLicenseModalTitle"><i class="fas fa-key"></i> تجديد ترخيص واشتراك البرنامج</h2>
                    <button type="button" class="workers-modal-close" data-close-modal="renewLicenseModal"><i class="fas fa-times"></i></button>
                </div>
                <div class="workers-modal-body" style="padding: 20px; display: flex; flex-direction: column; gap: 16px;">
                    <p style="margin: 0; font-size: 0.88rem; color: var(--text-muted); line-height: 1.6;">
                        انسخ رقم الجهاز الحالي وأرسله للمطور للحصول على كود التجديد، ثم أدخل الكود أدناه لتمديد صلاحية البرنامج:
                    </p>
                    <div>
                        <label style="display: block; font-size: 0.85rem; font-weight: 600; margin-bottom: 6px; color: var(--text-color);"><i class="fas fa-desktop"></i> رقم الجهاز الحالي</label>
                        <div class="license-machine-input-wrap">
                            <input type="text" id="modalMachineIdInput" class="license-machine-input" readonly>
                            <button type="button" id="copyModalMachineBtn" class="btn-copy-machine">
                                <i class="fas fa-copy"></i>
                                <span>نسخ</span>
                            </button>
                        </div>
                    </div>
                    <div>
                        <label style="display: block; font-size: 0.85rem; font-weight: 600; margin-bottom: 6px; color: var(--text-color);"><i class="fas fa-barcode"></i> كود التجديد والتفعيل</label>
                        <input type="text" id="renewLicenseCodeInput" class="form-control" placeholder="XXXX-XXXX-XXXX-XXXX" style="direction: ltr; text-align: center; font-family: monospace; font-size: 1.05rem; letter-spacing: 2px; font-weight: bold; text-transform: uppercase;">
                    </div>
                    <div id="renewModalStatus" class="status-text" style="text-align: center; min-height: 20px; margin: 0;"></div>
                </div>
                <div class="workers-modal-footer">
                    <button type="button" id="submitRenewCodeBtn" class="workers-btn workers-btn-primary" style="background: linear-gradient(135deg, #10b981, #059669);"><i class="fas fa-check"></i> تفعيل التجديد</button>
                    <button type="button" class="workers-btn workers-btn-secondary" data-close-modal="renewLicenseModal">إلغاء</button>
                </div>
            </div>
        </div>
    `;
}

function initializeElements() {
    companyNameInput = document.getElementById('companyName');
    companyAddressInput = document.getElementById('companyAddress');
    companyPhoneInput = document.getElementById('companyPhone');
    invoiceFooterInput = document.getElementById('invoiceFooter');
    settingsForm = document.getElementById('settingsForm');
    backupBtn = document.getElementById('backupBtn');
    restoreBtn = document.getElementById('restoreBtn');
    updateBtn = document.getElementById('updateBtn');
    updateRetryBtn = document.getElementById('updateRetryBtn');
    backupStatusEl = document.getElementById('backupStatus');
    restoreStatusEl = document.getElementById('restoreStatus');
    updateStatusEl = document.getElementById('updateStatus');
    updateProgressWrapEl = document.getElementById('updateProgressWrap');
    updateProgressBarEl = document.getElementById('updateProgressBar');
    updateProgressMetaEl = document.getElementById('updateProgressMeta');
    themeToggleBtn = document.getElementById('themeToggleBtn');
    profileImageInput = document.getElementById('profileImageInput');
    profileImagePreview = document.getElementById('profileImagePreview');
    removeImageBtn = document.getElementById('removeImageBtn');
    saveBtn = settingsForm?.querySelector('.btn-save');
    changeLogLastModifiedEl = document.getElementById('settingsAuditLastModified');
    changeLogModifiedByEl = document.getElementById('settingsAuditModifiedBy');
    changeLogSummaryEl = document.getElementById('settingsAuditSummary');
    appVersionValueEl = document.getElementById('appVersionValue');
    appUpdateStatusValueEl = document.getElementById('appUpdateStatusValue');
    appUpdateStatusMetaEl = document.getElementById('appUpdateStatusMeta');
    localBackupValueEl = document.getElementById('localBackupValue');
    localBackupMetaEl = document.getElementById('localBackupMeta');
    cloudBackupStatusValueEl = document.getElementById('cloudBackupStatusValue');
    cloudBackupStatusMetaEl = document.getElementById('cloudBackupStatusMeta');
    databasePathValueEl = document.getElementById('databasePathValue');
    backupFolderValueEl = document.getElementById('backupFolderValue');

    settingsForm.addEventListener('submit', saveSettings);
    backupBtn.addEventListener('click', handleBackup);
    restoreBtn.addEventListener('click', handleRestore);
    const quickCloudBackupBtn = document.getElementById('quickCloudBackupBtn');
    if (quickCloudBackupBtn) {
        quickCloudBackupBtn.addEventListener('click', handleQuickCloudBackup);
    }
    const autoCloudBackupToggle = document.getElementById('autoCloudBackupToggle');
    if (autoCloudBackupToggle) {
        autoCloudBackupToggle.addEventListener('change', async (ev) => {
            if (!window.electronAPI || typeof window.electronAPI.setAutoCloudBackupOnQuit !== 'function') return;
            const enabled = Boolean(ev.target.checked);
            try {
                await window.electronAPI.setAutoCloudBackupOnQuit(enabled);
                const msg = enabled
                    ? 'تم تفعيل الرفع التلقائي للسحابة عند إغلاق البرنامج'
                    : 'تم إيقاف الرفع التلقائي للسحابة عند إغلاق البرنامج';
                if (window.showToast) window.showToast(msg, 'success');
            } catch (_) {}
        });
    }
    const restoreCloudBtn = document.getElementById('restoreCloudBtn');
    if (restoreCloudBtn) {
        restoreCloudBtn.addEventListener('click', handleCloudRestore);
    }
    const refreshCloudBackupsBtn = document.getElementById('refreshCloudBackupsBtn');
    if (refreshCloudBackupsBtn) {
        refreshCloudBackupsBtn.addEventListener('click', loadCloudBackupsList);
    }
    const changeDatabasePathBtn = document.getElementById('changeDatabasePathBtn');
    if (changeDatabasePathBtn) {
        changeDatabasePathBtn.addEventListener('click', async () => {
            if (!window.electronAPI || typeof window.electronAPI.chooseDatabaseFolder !== 'function') return;
            const res = await window.electronAPI.chooseDatabaseFolder();
            if (!res || res.canceled) return;
            if (!res.success) {
                if (window.showToast) window.showToast(res.error || 'تعذر تغيير مسار قاعدة البيانات', 'error');
                return;
            }
            if (res.unchanged) {
                if (window.showToast) window.showToast('المسار المختار هو المسار الحالي بالفعل', 'info');
                return;
            }
            if (window.showToast) window.showToast('تم حفظ مسار قاعدة البيانات الجديد، جاري إعادة تشغيل البرنامج...', 'success');
        });
    }
    const changeBackupFolderBtn = document.getElementById('changeBackupFolderBtn');
    if (changeBackupFolderBtn) {
        changeBackupFolderBtn.addEventListener('click', async () => {
            if (!window.electronAPI || typeof window.electronAPI.chooseBackupFolder !== 'function') return;
            const res = await window.electronAPI.chooseBackupFolder();
            if (!res || res.canceled) return;
            if (!res.success) {
                if (window.showToast) window.showToast(res.error || 'تعذر تغيير مجلد النسخ الاحتياطية', 'error');
                return;
            }
            setInfoText(backupFolderValueEl, res.backupRootPath || '-');
            if (window.showToast) window.showToast('تم حفظ مجلد النسخ الاحتياطية بنجاح', 'success');
        });
    }
    if (updateBtn) {
        updateBtn.addEventListener('click', handleAppUpdate);
    }
    if (updateRetryBtn) {
        updateRetryBtn.addEventListener('click', handleAppUpdate);
    }
    const showChangelogBtn = document.getElementById('showChangelogBtn');
    if (showChangelogBtn) {
        showChangelogBtn.addEventListener('click', () => {
            renderChangelogModal();
            document.getElementById('changelogModal').classList.remove('hidden');
        });
    }
    const copyLicenseMachineBtn = document.getElementById('copyLicenseMachineBtn');
    if (copyLicenseMachineBtn) {
        copyLicenseMachineBtn.addEventListener('click', () => {
            const machineId = document.getElementById('licenseMachineIdInput')?.value;
            copyLicenseToClipboard(machineId);
        });
    }

    const copyModalMachineBtn = document.getElementById('copyModalMachineBtn');
    if (copyModalMachineBtn) {
        copyModalMachineBtn.addEventListener('click', () => {
            const machineId = document.getElementById('modalMachineIdInput')?.value;
            copyLicenseToClipboard(machineId);
        });
    }

    const openRenewModalBtn = document.getElementById('openRenewModalBtn');
    if (openRenewModalBtn) {
        openRenewModalBtn.addEventListener('click', () => {
            const codeInput = document.getElementById('renewLicenseCodeInput');
            if (codeInput) codeInput.value = '';
            const statusEl = document.getElementById('renewModalStatus');
            if (statusEl) {
                statusEl.textContent = '';
                statusEl.className = 'status-text';
            }
            document.getElementById('renewLicenseModal')?.classList.remove('hidden');
        });
    }

    const submitRenewCodeBtn = document.getElementById('submitRenewCodeBtn');
    if (submitRenewCodeBtn) {
        submitRenewCodeBtn.addEventListener('click', handleRenewLicenseSubmit);
    }

    const closeButtons = document.querySelectorAll('[data-close-modal]');
    closeButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
            const targetModalId = btn.getAttribute('data-close-modal');
            if (targetModalId) {
                document.getElementById(targetModalId)?.classList.add('hidden');
            }
        });
    });
    bindAppUpdateProgress();
    syncAppUpdateProgressState();

    profileImageInput.addEventListener('change', handleImageUpload);
    removeImageBtn.addEventListener('click', handleImageRemove);

    if (themeToggleBtn && typeof window.bindThemeToggleButtons === 'function') {
        window.bindThemeToggleButtons();
    }

    const settingsSupportBtn = document.getElementById('settingsSupportBtn');
    if (settingsSupportBtn) {
        settingsSupportBtn.addEventListener('click', () => {
            try {
                if (window.top && typeof window.top.__openSupportModal === 'function') {
                    window.top.__openSupportModal();
                    return;
                }
            } catch (_) {}
            if (window.electronAPI && typeof window.electronAPI.openExternalUrl === 'function') {
                window.electronAPI.openExternalUrl('https://wa.me/201096304673');
            }
        });
    }

    setSaveButtonState('idle');

    window.addEventListener('beforeunload', () => {
        if (unsubscribeAppUpdateProgress) {
            unsubscribeAppUpdateProgress();
            unsubscribeAppUpdateProgress = null;
        }
        stopAppUpdateProgressPolling();
    });
}

async function loadSettings() {
    const settings = await window.electronAPI.getSettings();
    if (settings) {
        companyNameInput.value = settings.companyName || '';
        companyAddressInput.value = settings.companyAddress || '';
        companyPhoneInput.value = settings.companyPhone || '';
        invoiceFooterInput.value = settings.invoiceFooter || '';
        if (settings.profileImage) {
            showProfileImage(settings.profileImage);
        }
        renderChangeLog({
            lastModifiedAt: settings.settings_last_modified_at,
            modifiedBy: settings.settings_modified_by,
            changeSummary: settings.settings_change_summary
        });
    }
    resetDirtyTracking();
}

function getCurrentChangelogVersion() {
    return currentAppVersion || CURRENT_CHANGELOG.version || 'unknown';
}

function renderChangelogModal() {
    const titleEl = document.getElementById('changelogModalTitle');
    const bodyEl = document.getElementById('changelogModalBody');
    const displayVersion = currentAppVersion || CURRENT_CHANGELOG.version || '';

    if (titleEl) {
        const versionText = displayVersion ? ` (إصدار ${displayVersion})` : '';
        titleEl.innerHTML = `<i class="fas fa-sparkles"></i> ${CURRENT_CHANGELOG.title}${versionText} ✨`;
    }

    if (bodyEl) {
        const releasesHtml = CHANGELOG_HISTORY.map((release, index) => {
            const isLatest = index === 0;
            const visibleItems = ((release.version === '10.1.35' || release.version === '10.1.37' || release.version === '10.1.38') && currentMaxAllowedMachines <= 1)
                ? [{
                    title: 'تحسينات الأداء والاستقرار العام',
                    desc: 'تحسينات في الأداء العام واستقرار النظام وتجربة الاستخدام.'
                }]
                : (release.items || []);
            const releaseItemsHtml = visibleItems.map((item) => `
                <li>
                    <i class="fas fa-check-circle"></i>
                    <div>
                        <strong>${item.title}:</strong>
                        <p>${item.desc}</p>
                    </div>
                </li>
            `).join('');

            return `
                <section class="changelog-release-block ${isLatest ? 'is-latest' : 'is-previous'}">
                    <div class="changelog-release-header">
                        <div class="changelog-release-title">
                            <i class="fas ${isLatest ? 'fa-rocket' : 'fa-code-branch'}"></i>
                            <strong>إصدار v${release.version}</strong>
                        </div>
                        <span class="changelog-release-badge ${isLatest ? 'badge-latest' : 'badge-previous'}">${isLatest ? 'الإصدار الحالي (الأحدث)' : 'إصدار سابق'}</span>
                    </div>
                    <ul class="changelog-list">
                        ${releaseItemsHtml}
                    </ul>
                </section>
            `;
        }).join('');

        bodyEl.innerHTML = `
            <div class="changelog-welcome">
                <p>${CURRENT_CHANGELOG.intro}</p>
            </div>
            <div class="changelog-releases-scroll">
                ${releasesHtml}
            </div>
        `;
    }
}

async function loadAppVersion() {
    if (!appVersionValueEl || !window.electronAPI || typeof window.electronAPI.getAppVersion !== 'function') {
        renderChangelogModal();
        return;
    }

    try {
        const result = await window.electronAPI.getAppVersion();
        if (result && result.success && result.version) {
            currentAppVersion = result.version;
            appVersionValueEl.textContent = result.version;
        }
        if (typeof window.electronAPI.getClientRuntimeMeta === 'function') {
            const metaRes = await window.electronAPI.getClientRuntimeMeta();
            const runtimeMeta = metaRes?.meta || metaRes;
            currentMaxAllowedMachines = Math.max(1, Number(runtimeMeta?.maxAllowedMachines || 1));
        }
    } catch (_) {
    }

    renderChangelogModal();
}

function setInfoText(element, value) {
    if (!element) return;
    element.textContent = value || '-';
}

function formatSystemDateTime(rawValue) {
    const value = String(rawValue || '').trim();
    if (!value) return '';

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
        return value;
    }

    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    const hh = String(date.getHours()).padStart(2, '0');
    const min = String(date.getMinutes()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

function buildSystemUpdateStatus(progressState = {}) {
    const status = String(progressState?.status || 'idle');
    if (status === 'downloading') {
        const percent = Number(progressState?.percent);
        const percentStr = Number.isFinite(percent) ? `${Math.max(0, Math.min(100, percent))}%` : 'يتم تنزيل الملف الآن';
        if (progressState?.isFallback) {
            return {
                value: 'جارٍ التنزيل الكامل (بديل)',
                meta: `تعذر التحديث الجزئي: جارٍ تنزيل الحزمة الكاملة (${percentStr})`
            };
        }
        if (progressState?.isDifferential) {
            return {
                value: 'جارٍ التحديث الجزئي',
                meta: `${percentStr} من الحزمة المتغيرة`
            };
        }
        return {
            value: 'جارٍ تنزيل التحديث',
            meta: percentStr
        };
    }

    if (status === 'retrying') {
        return {
            value: 'جارٍ إعادة المحاولة',
            meta: progressState?.message || 'ضعف في الاتصال أثناء تنزيل التحديث'
        };
    }

    if (status === 'completed') {
        return {
            value: 'جاهز للتثبيت',
            meta: progressState?.latestVersion ? `تم تنزيل الإصدار ${progressState.latestVersion} بنجاح` : 'اكتمل تنزيل التحديث وجاهز للتثبيت'
        };
    }

    if (status === 'error') {
        return {
            value: 'فشل آخر تحديث',
            meta: progressState?.error || 'حدث خطأ أثناء تنزيل التحديث'
        };
    }

    if (status === 'starting') {
        return {
            value: 'بدء تنزيل التحديث',
            meta: 'جارٍ تجهيز ملف التحديث'
        };
    }

    return {
        value: 'جاهز',
        meta: 'لا يوجد تنزيل تحديث جارٍ الآن'
    };
}

function buildCloudBackupStatus(summary = {}) {
    const configured = Boolean(summary?.cloudConfigured);
    const lastStatus = String(summary?.lastCloudBackupStatus || 'never');
    const lastCloudAt = formatSystemDateTime(summary?.lastCloudBackupAt);
    const lastCloudError = String(summary?.lastCloudBackupError || '').trim();

    if (!configured) {
        return {
            value: 'غير مفعل',
            meta: 'إعدادات Supabase غير مضبوطة على هذا الجهاز'
        };
    }

    if (lastStatus === 'success') {
        return {
            value: 'مفعل',
            meta: lastCloudAt ? `آخر رفع ناجح: ${lastCloudAt}` : 'آخر رفع ناجح'
        };
    }

    if (lastStatus === 'error') {
        return {
            value: 'مفعل مع خطأ أخير',
            meta: lastCloudError || 'فشلت آخر محاولة رفع سحابي'
        };
    }

    if (lastStatus === 'disabled') {
        return {
            value: 'غير مفعل',
            meta: lastCloudError || 'الحفظ السحابي غير متاح حاليًا'
        };
    }

    return {
        value: 'مفعل',
        meta: 'لم يتم تسجيل رفع سحابي بعد'
    };
}

async function loadSystemStatusSummary() {
    await loadAppVersion();

    if (!window.electronAPI) {
        return;
    }

    try {
        if (typeof window.electronAPI.getAppUpdateProgressState === 'function') {
            const progressResult = await window.electronAPI.getAppUpdateProgressState();
            const progressInfo = buildSystemUpdateStatus(progressResult?.progress || {});
            setInfoText(appUpdateStatusValueEl, progressInfo.value);
            setInfoText(appUpdateStatusMetaEl, progressInfo.meta);
        }

        if (typeof window.electronAPI.getBackupStatusSummary === 'function') {
            const backupSummary = await window.electronAPI.getBackupStatusSummary();
            if (backupSummary && backupSummary.success) {
                const lastLocalAt = formatSystemDateTime(backupSummary.lastManualBackupAt);
                setInfoText(localBackupValueEl, lastLocalAt || 'لا توجد نسخة مسجلة بعد');
                setInfoText(localBackupMetaEl, backupSummary.lastManualBackupPath || 'لم يتم حفظ نسخة محلية حتى الآن');

                const cloudInfo = buildCloudBackupStatus(backupSummary);
                setInfoText(cloudBackupStatusValueEl, cloudInfo.value);
                setInfoText(cloudBackupStatusMetaEl, cloudInfo.meta);

                setInfoText(databasePathValueEl, backupSummary.databasePath || '-');
                setInfoText(backupFolderValueEl, backupSummary.backupRootPath || '-');
                const quickWrapEl = document.getElementById('cloudBackupQuickWrap');
                if (quickWrapEl) {
                    quickWrapEl.style.display = backupSummary.cloudConfigured ? 'flex' : 'none';
                    quickWrapEl.hidden = !backupSummary.cloudConfigured;
                }
                const autoWrapEl = document.getElementById('autoCloudBackupWrap');
                const autoToggleEl = document.getElementById('autoCloudBackupToggle');
                const showMultiCloud = Boolean(backupSummary.cloudConfigured && backupSummary.multiDeviceEnabled);
                if (autoWrapEl) {
                    autoWrapEl.hidden = !showMultiCloud;
                }
                if (autoToggleEl && showMultiCloud) {
                    autoToggleEl.checked = backupSummary.autoCloudBackupOnQuit !== false;
                }
                const cloudRestoreWrapEl = document.getElementById('cloudRestoreWrap');
                if (showMultiCloud) {
                    loadCloudBackupsList();
                } else if (cloudRestoreWrapEl) {
                    cloudRestoreWrapEl.hidden = true;
                }
            }
        }
    } catch (_) {
    }
}

async function loadLicenseStatusCard() {
    const badgeEl = document.getElementById('licenseStatusBadge');
    const remainingDaysEl = document.getElementById('licenseRemainingDays');
    const remainingLabelEl = document.getElementById('licenseRemainingLabel');
    const startDateEl = document.getElementById('licenseStartDate');
    const endDateEl = document.getElementById('licenseEndDate');
    const statusTextEl = document.getElementById('licenseStatusText');
    const machineInputEl = document.getElementById('licenseMachineIdInput');
    const modalMachineInputEl = document.getElementById('modalMachineIdInput');

    if (!remainingDaysEl || !window.electronAPI) return;

    try {
        let machineId = '';
        if (typeof window.electronAPI.getMachineId === 'function') {
            machineId = await window.electronAPI.getMachineId();
        }

        let statusData = null;
        if (typeof window.electronAPI.checkInviteStatus === 'function') {
            statusData = await window.electronAPI.checkInviteStatus();
        }

        if (statusData?.machineId) {
            machineId = statusData.machineId;
        }

        if (machineInputEl) machineInputEl.value = machineId || '-';
        if (modalMachineInputEl) modalMachineInputEl.value = machineId || '-';

        if (!statusData) {
            if (badgeEl) badgeEl.textContent = 'غير معروف';
            return;
        }

        const isLifetime = statusData.status === 'lifetime';
        const isTrial = statusData.status === 'trial';
        const isSuspended = statusData.status === 'suspended';
        const isExpired = !statusData.valid || statusData.status === 'expired';

        if (badgeEl) {
            badgeEl.className = 'license-status-badge';
            if (isLifetime) {
                badgeEl.classList.add('lifetime');
                badgeEl.textContent = 'مدى الحياة';
            } else if (isSuspended) {
                badgeEl.classList.add('suspended');
                badgeEl.textContent = 'معلق';
            } else if (isExpired) {
                badgeEl.classList.add('expired');
                badgeEl.textContent = 'منتهي';
            } else if (isTrial) {
                badgeEl.classList.add('trial');
                badgeEl.textContent = 'فترة تجريبية';
            } else {
                badgeEl.classList.add('active');
                badgeEl.textContent = 'اشتراك نشط';
            }
        }

        if (remainingDaysEl) {
            remainingDaysEl.className = 'license-countdown-number';
            if (isLifetime) {
                remainingDaysEl.textContent = '∞';
                if (remainingLabelEl) remainingLabelEl.textContent = 'ترخيص دائم غير محدود';
            } else if (isSuspended || isExpired) {
                remainingDaysEl.textContent = '0';
                remainingDaysEl.classList.add('danger');
                if (remainingLabelEl) remainingLabelEl.textContent = isSuspended ? 'الترخيص معلق من الإدارة' : 'انتهت صلاحية استخدام البرنامج';
            } else {
                const days = Math.max(0, Number(statusData.remainingDays) || 0);
                remainingDaysEl.textContent = String(days);
                if (days <= 3) {
                    remainingDaysEl.classList.add('danger');
                } else if (days <= 7) {
                    remainingDaysEl.classList.add('warning');
                }
                if (remainingLabelEl) {
                    if (days === 1) {
                        remainingLabelEl.textContent = 'يوم واحد متبقي في الصلاحية';
                    } else if (days === 2) {
                        remainingLabelEl.textContent = 'يومان متبقيان في الصلاحية';
                    } else if (days >= 3 && days <= 10) {
                        remainingLabelEl.textContent = 'أيام متبقية في الصلاحية';
                    } else {
                        remainingLabelEl.textContent = 'يوم متبقي في الصلاحية';
                    }
                }
            }
        }

        if (startDateEl) {
            startDateEl.textContent = statusData.startsAt ? formatSystemDateTime(statusData.startsAt).split(' ')[0] : 'أول تشغيل';
        }

        if (endDateEl) {
            if (isLifetime) {
                endDateEl.textContent = 'مدى الحياة (غير منتهي)';
            } else if (statusData.expiresAt) {
                endDateEl.textContent = formatSystemDateTime(statusData.expiresAt).split(' ')[0] || '-';
            } else {
                endDateEl.textContent = '-';
            }
        }

        if (statusTextEl) {
            if (isLifetime) {
                statusTextEl.textContent = 'ترخيص دائم مدى الحياة';
            } else if (isSuspended) {
                statusTextEl.textContent = 'معلق من الإدارة';
            } else if (isExpired) {
                statusTextEl.textContent = 'منتهي الصلاحية';
            } else if (isTrial) {
                statusTextEl.textContent = 'فترة تجريبية مجانية';
            } else {
                statusTextEl.textContent = 'اشتراك رسمي نشط';
            }
        }

        const renewBtn = document.getElementById('openRenewModalBtn');
        const machineSection = document.querySelector('.license-machine-section');
        const renewModal = document.getElementById('renewLicenseModal');
        if (isLifetime) {
            if (renewBtn) renewBtn.style.display = 'none';
            if (machineSection) machineSection.style.display = 'none';
            if (renewModal) renewModal.style.display = 'none';
        } else {
            if (renewBtn) renewBtn.style.display = '';
            if (machineSection) machineSection.style.display = '';
            if (renewModal) renewModal.style.display = '';
        }
    } catch (_) {
    }
}

async function handleRenewLicenseSubmit() {
    const codeInput = document.getElementById('renewLicenseCodeInput');
    const statusEl = document.getElementById('renewModalStatus');
    const submitBtn = document.getElementById('submitRenewCodeBtn');
    const code = (codeInput?.value || '').trim();

    if (!code) {
        if (statusEl) {
            statusEl.textContent = 'يرجى إدخال كود التفعيل أو التجديد.';
            statusEl.className = 'status-text is-error';
        }
        return;
    }

    if (submitBtn) submitBtn.disabled = true;
    if (statusEl) {
        statusEl.textContent = 'جارٍ التحقق من كود التفعيل...';
        statusEl.className = 'status-text';
    }

    try {
        const result = await window.electronAPI.submitInviteCode(code);
        if (result && result.success) {
            if (statusEl) {
                statusEl.textContent = 'تم التفعيل والتجديد بنجاح!';
                statusEl.className = 'status-text is-success';
            }
            const msg = 'تم تجديد اشتراك وترخيص البرنامج بنجاح!';
            if (window.toast && typeof window.toast.success === 'function') {
                window.toast.success(msg);
            } else if (window.showToast) {
                window.showToast(msg, 'success');
            }
            document.getElementById('renewLicenseModal')?.classList.add('hidden');
            await loadLicenseStatusCard();
        } else {
            const err = result?.error || 'كود التفعيل غير صحيح أو غير متطابق مع هذا الجهاز.';
            if (statusEl) {
                statusEl.textContent = err;
                statusEl.className = 'status-text is-error';
            }
            if (window.toast && typeof window.toast.error === 'function') {
                window.toast.error(err);
            }
        }
    } catch (err) {
        if (statusEl) {
            statusEl.textContent = 'حدث خطأ أثناء الاتصال بالنظام.';
            statusEl.className = 'status-text is-error';
        }
    } finally {
        if (submitBtn) submitBtn.disabled = false;
    }
}

function copyLicenseToClipboard(text) {
    if (!text || text === '-' || text.includes('جاري')) return;
    const msg = 'تم نسخ رقم الجهاز بنجاح!';
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(text).then(() => {
            if (window.toast && typeof window.toast.success === 'function') {
                window.toast.success(msg);
            } else if (window.showToast) {
                window.showToast(msg, 'success');
            }
        }).catch(() => {
            fallbackLicenseCopy(text, msg);
        });
    } else {
        fallbackLicenseCopy(text, msg);
    }
}

function fallbackLicenseCopy(text, msg) {
    const tempInput = document.createElement('textarea');
    tempInput.value = text;
    document.body.appendChild(tempInput);
    tempInput.select();
    try {
        document.execCommand('copy');
        if (window.toast && typeof window.toast.success === 'function') {
            window.toast.success(msg);
        } else if (window.showToast) {
            window.showToast(msg, 'success');
        }
    } catch (_) {}
    document.body.removeChild(tempInput);
}

function showProfileImage(dataUrl) {
    profileImagePreview.innerHTML = `<img src="${dataUrl}" alt="profile">`;
    removeImageBtn.style.display = '';
}

function handleImageUpload(e) {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
        if (window.showToast) window.showToast(t('settings.imageError', 'حدث خطأ أثناء رفع الصورة'), 'error');
        return;
    }
    const reader = new FileReader();
    reader.onload = function(ev) {
        const dataUrl = ev.target.result;
        showProfileImage(dataUrl);
        if (window.showToast) window.showToast(t('settings.imageUploaded', 'تم رفع الصورة بنجاح'), 'success');
    };
    reader.readAsDataURL(file);
}

function handleImageRemove() {
    profileImagePreview.innerHTML = '<i class="fas fa-user-circle profile-placeholder-icon"></i>';
    removeImageBtn.style.display = 'none';
    profileImageInput.value = '';
    if (window.showToast) window.showToast(t('settings.imageRemoved', 'تم إزالة الصورة'), 'info');
}

async function saveSettings(e) {
    e.preventDefault();
    setSaveButtonState('saving');
    const settingsPayload = getCurrentSettingsPayload();
    const currentSnapshot = buildSettingsSnapshot(settingsPayload);
    const previousSnapshotObj = parseSettingsSnapshot(initialFormSnapshot);
    const currentSnapshotObj = parseSettingsSnapshot(currentSnapshot);
    const changedFields = getChangedFields(previousSnapshotObj, currentSnapshotObj);
    const modifiedAtIso = new Date().toISOString();
    const modifiedBy = await resolveModifiedBy();
    const changeSummary = changedFields.length
        ? `تم تعديل: ${changedFields.join('، ')}`
        : 'تم الضغط على حفظ بدون تغيير حقول.';
    const settings = {
        ...settingsPayload,
        settings_last_modified_at: modifiedAtIso,
        settings_modified_by: modifiedBy,
        settings_change_summary: changeSummary
    };

    try {
        const result = await window.electronAPI.saveSettings(settings);
        if (result.success) {
            setSaveButtonState('success');
            renderChangeLog({
                lastModifiedAt: modifiedAtIso,
                modifiedBy,
                changeSummary
            });
            initialFormSnapshot = currentSnapshot;
            if (window.showToast) window.showToast(t('settings.alerts.saveSuccess', 'تم حفظ الإعدادات بنجاح'), 'success');
            saveStateTimer = setTimeout(() => setSaveButtonState('idle'), 1800);
        } else {
            setSaveButtonState('error');
            if (window.showToast) window.showToast(t('settings.alerts.saveError', 'حدث خطأ أثناء الحفظ'), 'error');
            saveStateTimer = setTimeout(() => setSaveButtonState('idle'), 2200);
        }
    } catch (error) {
        setSaveButtonState('error');
        if (window.showToast) window.showToast(t('settings.alerts.saveError', 'حدث خطأ أثناء الحفظ'), 'error');
        saveStateTimer = setTimeout(() => setSaveButtonState('idle'), 2200);
    }
}

function setSaveButtonState(state) {
    if (!saveBtn) return;
    const iconEl = saveBtn.querySelector('i');
    const textEl = saveBtn.querySelector('.btn-save-text');

    if (saveStateTimer) {
        clearTimeout(saveStateTimer);
        saveStateTimer = null;
    }

    saveBtn.classList.remove('is-saving', 'is-success', 'is-error');
    saveBtn.disabled = false;
    saveBtn.dataset.saveState = state;

    if (state === 'saving') {
        saveBtn.classList.add('is-saving');
        saveBtn.disabled = true;
        if (iconEl) iconEl.className = 'fas fa-spinner fa-spin';
        if (textEl) textEl.textContent = 'جاري الحفظ...';
        return;
    }

    if (state === 'success') {
        saveBtn.classList.add('is-success');
        if (iconEl) iconEl.className = 'fas fa-check';
        if (textEl) textEl.textContent = 'تم الحفظ';
        return;
    }

    if (state === 'error') {
        saveBtn.classList.add('is-error');
        if (iconEl) iconEl.className = 'fas fa-exclamation-triangle';
        if (textEl) textEl.textContent = 'فشل الحفظ';
        return;
    }

    if (iconEl) iconEl.className = 'fas fa-save';
    if (textEl) textEl.textContent = t('settings.saveSettings', 'حفظ الإعدادات');
}

function getCurrentSettingsPayload() {
    const imgEl = profileImagePreview.querySelector('img');
    return {
        companyName: companyNameInput.value,
        companyAddress: companyAddressInput.value,
        companyPhone: companyPhoneInput.value,
        invoiceFooter: invoiceFooterInput.value,
        profileImage: imgEl ? imgEl.src : ''
    };
}

function buildSettingsSnapshot(payload) {
    const normalized = {};
    SETTINGS_TRACKING_FIELDS.forEach(({ key }) => {
        normalized[key] = String(payload[key] || '').trim();
    });
    return JSON.stringify(normalized);
}

function parseSettingsSnapshot(snapshot) {
    try {
        return JSON.parse(snapshot || '{}');
    } catch (error) {
        return {};
    }
}

function getChangedFields(previousSnapshot, currentSnapshot) {
    const changed = [];
    SETTINGS_TRACKING_FIELDS.forEach(({ key, label }) => {
        if ((previousSnapshot[key] || '') !== (currentSnapshot[key] || '')) {
            changed.push(label);
        }
    });
    return changed;
}

function resetDirtyTracking() {
    initialFormSnapshot = buildSettingsSnapshot(getCurrentSettingsPayload());
}

function renderChangeLog({ lastModifiedAt, modifiedBy, changeSummary }) {
    if (changeLogLastModifiedEl) {
        changeLogLastModifiedEl.textContent = formatAuditDate(lastModifiedAt) || 'لا يوجد تعديل مسجل بعد';
    }
    if (changeLogModifiedByEl) {
        changeLogModifiedByEl.textContent = modifiedBy || '-';
    }
    if (changeLogSummaryEl) {
        changeLogSummaryEl.textContent = changeSummary || '-';
    }
}

function formatAuditDate(isoString) {
    if (!isoString) return '';
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleString('ar-EG', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit'
    });
}

async function resolveModifiedBy() {
    try {
        if (window.electronAPI && typeof window.electronAPI.getActiveAuthUser === 'function') {
            let activeUser = null;
            if (typeof window.electronAPI.getAuthSessionToken === 'function') {
                const sessionToken = await window.electronAPI.getAuthSessionToken();
                activeUser = await window.electronAPI.getActiveAuthUser({ sessionToken });
            } else {
                activeUser = await window.electronAPI.getActiveAuthUser({});
            }
            if (activeUser && activeUser.username) {
                return activeUser.username;
            }
        }
    } catch (error) {
        // Ignore and fallback.
    }

    return 'مستخدم غير محدد';
}

function setStatus(element, message, isError = false) {
    if (!element) return;
    element.textContent = message || '';
    element.classList.toggle('error', Boolean(isError));
    element.classList.toggle('success', !isError && Boolean(message));
    if (!message) {
        element.style.color = '';
        return;
    }
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark' || document.body.getAttribute('data-theme') === 'dark';
    element.style.color = isError ? (isDark ? '#f87171' : '#dc2626') : (isDark ? '#34d399' : '#059669');
}

function setUpdateButtonState(state, buttonText = '') {
    if (!updateBtn) return;

    const iconEl = updateBtn.querySelector('i');
    const textEl = updateBtn.querySelector('.update-btn-text');

    updateBtn.disabled = state === 'loading';

    if (state === 'loading') {
        if (iconEl) iconEl.className = 'fas fa-spinner fa-spin';
        if (textEl) textEl.textContent = buttonText || 'جاري الفحص...';
        return;
    }

    if (iconEl) iconEl.className = 'fas fa-cloud-download-alt';
    if (textEl) textEl.textContent = buttonText || t('settings.updateNow', 'فحص وتنزيل التحديث');
}

function setUpdateRetryButtonVisibility(visible) {
    if (!updateRetryBtn) return;
    updateRetryBtn.hidden = !visible;
}

function bindAppUpdateProgress() {
    if (unsubscribeAppUpdateProgress) {
        unsubscribeAppUpdateProgress();
        unsubscribeAppUpdateProgress = null;
    }

    if (!window.electronAPI || typeof window.electronAPI.onAppUpdateProgress !== 'function') {
        return;
    }

    unsubscribeAppUpdateProgress = window.electronAPI.onAppUpdateProgress(handleAppUpdateProgress);
}

function stopAppUpdateProgressPolling() {
    if (!appUpdateProgressPollTimer) {
        return;
    }

    clearTimeout(appUpdateProgressPollTimer);
    appUpdateProgressPollTimer = null;
}

function scheduleAppUpdateProgressPolling() {
    if (appUpdateProgressPollTimer) {
        return;
    }

    appUpdateProgressPollTimer = setTimeout(async () => {
        appUpdateProgressPollTimer = null;
        await syncAppUpdateProgressState();
    }, 1000);
}

function setUpdateProgressVisibility(visible) {
    if (!updateProgressWrapEl) return;
    updateProgressWrapEl.hidden = !visible;
}

function setUpdateProgress(percent = 0, metaText = '') {
    if (updateProgressBarEl) {
        const safePercent = Number.isFinite(percent) ? Math.max(0, Math.min(100, percent)) : 0;
        updateProgressBarEl.style.width = `${safePercent}%`;
        const progressTrack = updateProgressBarEl.parentElement;
        if (progressTrack) {
            progressTrack.setAttribute('aria-valuenow', String(safePercent));
        }
    }

    if (updateProgressMetaEl) {
        updateProgressMetaEl.textContent = metaText || '';
    }
}

function resetUpdateProgress() {
    setUpdateProgressVisibility(false);
    setUpdateProgress(0, '0%');
}

function formatUpdateBytes(bytes) {
    const value = Number(bytes) || 0;
    if (value >= 1024 * 1024) {
        return `${(value / (1024 * 1024)).toFixed(1)} MB`;
    }
    if (value >= 1024) {
        return `${Math.round(value / 1024)} KB`;
    }
    return `${value} B`;
}

function buildUpdateProgressMeta(progressPayload) {
    const progressStatus = String(progressPayload?.status || '');
    const percentValue = Number(progressPayload?.percent);
    const hasPercent = Number.isFinite(percentValue);
    const downloadedBytes = Number(progressPayload?.downloadedBytes) || 0;
    const totalBytes = Number(progressPayload?.totalBytes) || 0;
    const retryAttempt = Number(progressPayload?.retryAttempt) || 0;
    const maxRetries = Number(progressPayload?.maxRetries) || 0;

    if (progressStatus === 'retrying') {
        if (progressPayload?.message) {
            return String(progressPayload.message);
        }
        if (retryAttempt > 0 && maxRetries > 0) {
            return `جاري إعادة المحاولة ${retryAttempt} من ${maxRetries}`;
        }
        return 'جاري إعادة المحاولة...';
    }

    if (hasPercent && totalBytes > 0) {
        const isFallback = Boolean(progressPayload?.isFallback);
        const isDifferential = Boolean(progressPayload?.isDifferential);
        const typeLabel = isFallback ? 'حزمة كاملة بديلة' : (isDifferential ? 'تحديث جزئي' : '');
        const sizeInfo = `${formatUpdateBytes(downloadedBytes)} / ${formatUpdateBytes(totalBytes)}`;
        return typeLabel ? `${percentValue}% (${sizeInfo}) - ${typeLabel}` : `${percentValue}% - ${sizeInfo}`;
    }

    if (hasPercent) {
        return `${percentValue}%`;
    }

    if (downloadedBytes > 0) {
        return `${formatUpdateBytes(downloadedBytes)} تم تنزيلها`;
    }

    return '0%';
}

function handleAppUpdateProgress(progressPayload = {}) {
    const progressStatus = String(progressPayload.status || '');
    if (!isAppUpdateDownloadRunning && progressStatus !== 'completed' && progressStatus !== 'error' && progressStatus !== 'retrying') {
        return;
    }

    const percentValue = Number(progressPayload.percent);
    const safePercent = Number.isFinite(percentValue)
        ? Math.max(0, Math.min(100, percentValue))
        : 0;

    setUpdateProgressVisibility(true);
    setUpdateProgress(safePercent, buildUpdateProgressMeta(progressPayload));

    if (progressPayload.status === 'downloading' || progressPayload.status === 'starting') {
        isAppUpdateDownloadRunning = true;
        setUpdateRetryButtonVisibility(false);
        const statusText = progressPayload.isFallback
            ? 'تعذر إكمال التحديث الجزئي، جارٍ تنزيل الحزمة الكاملة لضمان سلامة التحديث'
            : (progressPayload.message || (safePercent > 0 ? `جاري تنزيل التحديث... ${safePercent}%` : 'جاري تنزيل التحديث...'));
        setStatus(updateStatusEl, statusText);
        setUpdateButtonState('loading', progressPayload.isFallback ? 'جارٍ التنزيل الكامل...' : 'جاري تنزيل التحديث...');
        const statusInfo = buildSystemUpdateStatus(progressPayload);
        setInfoText(appUpdateStatusValueEl, statusInfo.value);
        setInfoText(appUpdateStatusMetaEl, statusInfo.meta);
        scheduleAppUpdateProgressPolling();
        return;
    }

    if (progressStatus === 'retrying') {
        isAppUpdateDownloadRunning = true;
        setUpdateRetryButtonVisibility(false);
        setStatus(updateStatusEl, progressPayload.message || 'ضعف في الاتصال. جاري إعادة المحاولة...');
        setUpdateButtonState('loading', 'جاري إعادة المحاولة...');
        const statusInfo = buildSystemUpdateStatus(progressPayload);
        setInfoText(appUpdateStatusValueEl, statusInfo.value);
        setInfoText(appUpdateStatusMetaEl, statusInfo.meta);
        scheduleAppUpdateProgressPolling();
        return;
    }

    if (progressStatus === 'error') {
        isAppUpdateDownloadRunning = false;
        setUpdateButtonState('idle');
        setUpdateRetryButtonVisibility(true);
        setStatus(updateStatusEl, progressPayload.error || 'تعذر تنزيل ملف التحديث.', true);
        const statusInfo = buildSystemUpdateStatus(progressPayload);
        setInfoText(appUpdateStatusValueEl, statusInfo.value);
        setInfoText(appUpdateStatusMetaEl, statusInfo.meta);
        stopAppUpdateProgressPolling();
        return;
    }

    if (progressStatus === 'completed') {
        isAppUpdateDownloadRunning = false;
        setUpdateButtonState('idle');
        setUpdateRetryButtonVisibility(false);
        const statusInfo = buildSystemUpdateStatus(progressPayload);
        setInfoText(appUpdateStatusValueEl, statusInfo.value);
        setInfoText(appUpdateStatusMetaEl, statusInfo.meta);
        stopAppUpdateProgressPolling();
    }
}

async function syncAppUpdateProgressState() {
    if (!window.electronAPI || typeof window.electronAPI.getAppUpdateProgressState !== 'function') {
        return;
    }

    try {
        const result = await window.electronAPI.getAppUpdateProgressState();
        if (!result || !result.success || !result.progress) {
            stopAppUpdateProgressPolling();
            return;
        }

        const progressState = result.progress;
        const progressStatus = String(progressState.status || 'idle');

        if (progressStatus === 'starting' || progressStatus === 'downloading' || progressStatus === 'retrying') {
            isAppUpdateDownloadRunning = true;
            setUpdateRetryButtonVisibility(false);
            handleAppUpdateProgress(progressState);
            scheduleAppUpdateProgressPolling();
            return;
        }

        if (progressStatus === 'completed') {
            isAppUpdateDownloadRunning = false;
            setUpdateProgressVisibility(true);
            setUpdateProgress(100, buildUpdateProgressMeta({
                ...progressState,
                percent: 100
            }));
            setUpdateButtonState('idle');
            setUpdateRetryButtonVisibility(false);
            const statusInfo = buildSystemUpdateStatus(progressState);
            setInfoText(appUpdateStatusValueEl, statusInfo.value);
            setInfoText(appUpdateStatusMetaEl, statusInfo.meta);
            stopAppUpdateProgressPolling();
            return;
        }

        if (progressStatus === 'error') {
            isAppUpdateDownloadRunning = false;
            setUpdateButtonState('idle');
            setUpdateRetryButtonVisibility(true);
            setStatus(updateStatusEl, progressState.error || 'تعذر تنزيل ملف التحديث.', true);
            const statusInfo = buildSystemUpdateStatus(progressState);
            setInfoText(appUpdateStatusValueEl, statusInfo.value);
            setInfoText(appUpdateStatusMetaEl, statusInfo.meta);
            stopAppUpdateProgressPolling();
            return;
        }

        isAppUpdateDownloadRunning = false;
        setUpdateRetryButtonVisibility(false);
        stopAppUpdateProgressPolling();
    } catch (_) {
        stopAppUpdateProgressPolling();
    }
}

async function handleBackup() {
    setStatus(backupStatusEl, t('settings.status.creatingBackup'));
    const noteEl = document.getElementById('cloudBackupNoteInput');
    const note = String(noteEl?.value || '').trim();
    const result = await window.electronAPI.backupDatabase({ note });

    if (result.success) {
        const localBackupMessage = fmt(t('settings.status.backupSavedAt'), { path: result.path });
        const cloudSuccess = Boolean(result.cloud && result.cloud.success === true);

        if (cloudSuccess) {
            if (noteEl) noteEl.value = '';
            setStatus(backupStatusEl, `${localBackupMessage} (تم الرفع السحابي بنجاح)`);
            if (window.showToast && typeof window.showToast === 'function') {
                window.showToast('تم الحفظ محليًا وعلى السحابة بنجاح.', 'success');
            } else if (window.toast && typeof window.toast.success === 'function') {
                window.toast.success('تم الحفظ محليًا وعلى السحابة بنجاح.');
            }
            await loadSystemStatusSummary();
            return;
        }

        if (result.cloud && result.cloud.devBlocked) {
            setStatus(backupStatusEl, `${localBackupMessage} (السحابة معطلة في وضع الاختبار)`);
            if (window.showToast && typeof window.showToast === 'function') {
                window.showToast('تم الحفظ محلياً فقط (السحابة معطلة في وضع الاختبار).', 'info');
            }
            await loadSystemStatusSummary();
            return;
        }

        const cloudError = result.cloud && result.cloud.error
            ? result.cloud.error
            : 'تعذر رفع النسخة للسحابة.';
        setStatus(backupStatusEl, `${localBackupMessage} (فشل الحفظ السحابي: ${cloudError})`, true);
        if (window.showToast && typeof window.showToast === 'function') {
            window.showToast(`تم الحفظ المحلي بنجاح، لكن فشل الحفظ السحابي: ${cloudError}`, 'warning');
        } else if (window.toast && typeof window.toast.error === 'function') {
            window.toast.error(`تم الحفظ المحلي بنجاح، لكن فشل الحفظ السحابي: ${cloudError}`);
        }
        await loadSystemStatusSummary();
    } else if (result.canceled) {
        setStatus(backupStatusEl, t('settings.status.operationCanceled'));
    } else {
        setStatus(
            backupStatusEl,
            fmt(t('settings.status.backupFailed'), { error: result.error || 'Unknown error' }),
            true
        );
        await loadSystemStatusSummary();
    }
}

async function handleQuickCloudBackup() {
    if (!window.electronAPI || typeof window.electronAPI.backupDatabaseToCloud !== 'function') return;
    const quickBtn = document.getElementById('quickCloudBackupBtn');
    const noteEl = document.getElementById('cloudBackupNoteInput');
    const note = String(noteEl?.value || '').trim();

    if (quickBtn) quickBtn.disabled = true;
    setStatus(backupStatusEl, 'جاري رفع النسخة الاحتياطية إلى السحابة...');
    try {
        const result = await window.electronAPI.backupDatabaseToCloud({ note, trigger: 'quick' });
        if (result && result.success) {
            if (noteEl) noteEl.value = '';
            const okMsg = t('settings.quickCloudBackupSuccess', 'تم رفع النسخة الاحتياطية إلى السحابة بنجاح.');
            setStatus(backupStatusEl, okMsg);
            if (window.showToast) window.showToast(okMsg, 'success');
            await loadSystemStatusSummary();
        } else {
            const errMsg = result?.error || 'تعذر رفع النسخة إلى السحابة.';
            setStatus(backupStatusEl, errMsg, true);
            if (window.showToast) window.showToast(errMsg, 'error');
            await loadSystemStatusSummary();
        }
    } catch (error) {
        const errMsg = error?.message || 'تعذر رفع النسخة إلى السحابة.';
        setStatus(backupStatusEl, errMsg, true);
        if (window.showToast) window.showToast(errMsg, 'error');
    } finally {
        if (quickBtn) quickBtn.disabled = false;
    }
}

async function handleRestore() {
    const confirmRestore = typeof window.showConfirmDialog === 'function'
        ? await window.showConfirmDialog(t('settings.alerts.restoreConfirm'))
        : false;
    if (!confirmRestore) return;

    setStatus(restoreStatusEl, t('settings.status.restoring'));
    const result = await window.electronAPI.restoreDatabase();

    if (result.success) {
        setStatus(restoreStatusEl, t('settings.status.restoreSuccessRestart'));
        await window.electronAPI.restartApp();
    } else if (result.canceled) {
        setStatus(restoreStatusEl, t('settings.status.operationCanceled'));
    } else {
        setStatus(
            restoreStatusEl,
            fmt(t('settings.status.restoreFailed'), { error: result.error || 'Unknown error' }),
            true
        );

        if (result.needsRestart) {
            const restartErrorMessage = t('settings.alerts.restoreRestartError');
            setStatus(restoreStatusEl, restartErrorMessage, true);
            if (window.toast && typeof window.toast.error === 'function') {
                window.toast.error(restartErrorMessage);
            }
            await window.electronAPI.restartApp();
        }
    }
}

function formatBackupSize(bytes) {
    const n = Number(bytes);
    if (!Number.isFinite(n) || n <= 0) return '';
    if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function parseCloudBackupDateParts(rawValue, fallbackName = '') {
    const value = String(rawValue || '').trim();
    if (value) {
        const date = new Date(value);
        if (!Number.isNaN(date.getTime())) {
            const yyyy = date.getFullYear();
            const mm = String(date.getMonth() + 1).padStart(2, '0');
            const dd = String(date.getDate()).padStart(2, '0');
            const hours24 = date.getHours();
            const period = hours24 >= 12 ? 'م' : 'ص';
            const hours12 = String(hours24 % 12 || 12).padStart(2, '0');
            const min = String(date.getMinutes()).padStart(2, '0');
            return {
                datePart: `${yyyy}-${mm}-${dd}`,
                timePart: `${hours12}:${min} ${period}`
            };
        }
    }
    return { datePart: fallbackName || '-', timePart: '' };
}

async function loadCloudBackupsList() {
    const wrapEl = document.getElementById('cloudRestoreWrap');
    const listEl = document.getElementById('cloudBackupList');
    const restoreCloudBtn = document.getElementById('restoreCloudBtn');
    if (!wrapEl || !listEl || !window.electronAPI || typeof window.electronAPI.listCloudBackups !== 'function') {
        return;
    }
    wrapEl.hidden = false;
    selectedCloudBackupPath = '';
    listEl.innerHTML = `<div class="cloud-restore-empty">${t('settings.cloudRestoreLoading', 'جاري جلب النسخ السحابية...')}</div>`;
    if (restoreCloudBtn) restoreCloudBtn.disabled = true;

    try {
        const res = await window.electronAPI.listCloudBackups({ limit: 25 });
        const files = (res && res.success && Array.isArray(res.files)) ? res.files : [];
        cachedCloudBackupFiles = files;
        if (!files.length) {
            listEl.innerHTML = `<div class="cloud-restore-empty">${t('settings.cloudRestoreEmpty', 'لا توجد نسخ احتياطية سحابية متاحة حالياً.')}</div>`;
            return;
        }

        listEl.innerHTML = '';
        files.forEach((f, idx) => {
            const objectPath = String(f.objectPath || '');
            const itemBtn = document.createElement('button');
            itemBtn.type = 'button';
            itemBtn.className = 'cloud-restore-item' + (idx === 0 ? ' is-selected' : '');
            itemBtn.dataset.path = objectPath;

            const { datePart, timePart } = parseCloudBackupDateParts(f.createdAt || f.updatedAt, f.name);
            const sizeLabel = formatBackupSize(f.size);

            const topRow = document.createElement('div');
            topRow.className = 'cloud-restore-item-top';

            const dtWrap = document.createElement('span');
            dtWrap.className = 'cloud-restore-datetime';
            const dateSpan = document.createElement('span');
            dateSpan.className = 'cloud-restore-date';
            dateSpan.textContent = datePart;
            dtWrap.appendChild(dateSpan);
            if (timePart) {
                const timeSpan = document.createElement('span');
                timeSpan.textContent = `• ${timePart}`;
                dtWrap.appendChild(timeSpan);
            }
            topRow.appendChild(dtWrap);

            const badgesWrap = document.createElement('span');
            badgesWrap.className = 'cloud-restore-badges';
            if (idx === 0) {
                const latestBadge = document.createElement('span');
                latestBadge.className = 'cloud-restore-badge is-latest';
                latestBadge.textContent = t('settings.cloudRestoreLatest', 'الأحدث');
                badgesWrap.appendChild(latestBadge);
            }
            if (f.trigger === 'auto_quit') {
                const autoBadge = document.createElement('span');
                autoBadge.className = 'cloud-restore-badge is-auto';
                autoBadge.textContent = 'تلقائي';
                badgesWrap.appendChild(autoBadge);
            } else if (f.trigger === 'quick') {
                const quickBadge = document.createElement('span');
                quickBadge.className = 'cloud-restore-badge is-quick';
                quickBadge.textContent = 'سريع';
                badgesWrap.appendChild(quickBadge);
            }
            if (sizeLabel) {
                const szBadge = document.createElement('span');
                szBadge.className = 'cloud-restore-badge';
                szBadge.textContent = sizeLabel;
                badgesWrap.appendChild(szBadge);
            }
            topRow.appendChild(badgesWrap);
            itemBtn.appendChild(topRow);

            const subParts = [];
            if (f.deviceName) subParts.push(`الجهاز: ${f.deviceName}`);
            if (f.uploadedBy) subParts.push(`المستخدم: ${f.uploadedBy}`);
            if (f.note && f.trigger !== 'auto_quit') subParts.push(`ملاحظة: ${f.note}`);
            if (subParts.length > 0) {
                const subRow = document.createElement('div');
                subRow.className = 'cloud-restore-item-sub';
                subRow.textContent = subParts.join(' • ');
                itemBtn.appendChild(subRow);
            }

            itemBtn.addEventListener('click', () => {
                selectedCloudBackupPath = objectPath;
                listEl.querySelectorAll('.cloud-restore-item').forEach((el) => el.classList.remove('is-selected'));
                itemBtn.classList.add('is-selected');
                if (restoreCloudBtn) restoreCloudBtn.disabled = !selectedCloudBackupPath;
            });

            if (idx === 0) {
                selectedCloudBackupPath = objectPath;
            }
            listEl.appendChild(itemBtn);
        });
        if (restoreCloudBtn) restoreCloudBtn.disabled = !selectedCloudBackupPath;
    } catch (_) {
        cachedCloudBackupFiles = [];
        listEl.innerHTML = `<div class="cloud-restore-empty">${t('settings.cloudRestoreEmpty', 'لا توجد نسخ احتياطية سحابية متاحة حالياً.')}</div>`;
    }
}

async function handleCloudRestore() {
    const restoreCloudBtn = document.getElementById('restoreCloudBtn');
    const objectPath = String(selectedCloudBackupPath || '').trim();
    if (!objectPath || !window.electronAPI || typeof window.electronAPI.restoreDatabaseFromCloud !== 'function') {
        return;
    }

    const confirmRestore = typeof window.showConfirmDialog === 'function'
        ? await window.showConfirmDialog(t('settings.alerts.cloudRestoreConfirm', 'سيتم تحميل واستعادة هذه النسخة السحابية واستبدال البيانات الحالية ثم إعادة تشغيل النظام. هل تريد المتابعة؟'))
        : false;
    if (!confirmRestore) return;

    if (restoreCloudBtn) restoreCloudBtn.disabled = true;
    setStatus(restoreStatusEl, t('settings.status.restoring'));
    try {
        const result = await window.electronAPI.restoreDatabaseFromCloud({ objectPath });
        if (result && result.success) {
            setStatus(restoreStatusEl, t('settings.status.restoreSuccessRestart'));
            await window.electronAPI.restartApp();
            return;
        }
        setStatus(
            restoreStatusEl,
            fmt(t('settings.status.restoreFailed'), { error: result?.error || 'Unknown error' }),
            true
        );
        if (result?.needsRestart) {
            await window.electronAPI.restartApp();
        }
    } catch (err) {
        setStatus(
            restoreStatusEl,
            fmt(t('settings.status.restoreFailed'), { error: err?.message || 'Unknown error' }),
            true
        );
    } finally {
        if (restoreCloudBtn) restoreCloudBtn.disabled = false;
    }
}

async function handleAppUpdate() {
    if (!window.electronAPI || typeof window.electronAPI.checkAppUpdate !== 'function') {
        setStatus(updateStatusEl, 'ميزة التحديث غير متاحة في هذا الإصدار.', true);
        return;
    }

    try {
        isAppUpdateDownloadRunning = false;
        setUpdateRetryButtonVisibility(false);
        resetUpdateProgress();
        setUpdateButtonState('loading', 'جاري فحص التحديث...');
        setStatus(updateStatusEl, 'جاري فحص آخر إصدار من GitHub Releases...');

        const checkResult = await window.electronAPI.checkAppUpdate();
        if (!checkResult || !checkResult.success) {
            setUpdateRetryButtonVisibility(true);
            setStatus(updateStatusEl, checkResult?.error || 'تعذر فحص التحديث.', true);
            setInfoText(appUpdateStatusValueEl, 'فشل فحص التحديث');
            setInfoText(appUpdateStatusMetaEl, checkResult?.error || 'تعذر الوصول إلى معلومات الإصدار');
            return;
        }

        if (!checkResult.updateAvailable) {
            const latestMessage = checkResult.currentVersion
                ? `أنت تستخدم أحدث إصدار (${checkResult.currentVersion}).`
                : 'أنت تستخدم أحدث إصدار.';
            resetUpdateProgress();
            setUpdateRetryButtonVisibility(false);
            setStatus(updateStatusEl, latestMessage);
            setInfoText(appUpdateStatusValueEl, 'أحدث إصدار مثبت');
            setInfoText(appUpdateStatusMetaEl, checkResult.currentVersion ? `الإصدار الحالي ${checkResult.currentVersion}` : latestMessage);
            if (window.showToast) window.showToast(latestMessage, 'success');
            return;
        }

        isAppUpdateDownloadRunning = true;
        setUpdateButtonState('loading', 'جاري تنزيل التحديث...');
        setUpdateProgressVisibility(true);
        setUpdateProgress(0, '0%');
        setStatus(updateStatusEl, `تم العثور على الإصدار ${checkResult.latestVersion}. جاري تنزيل ملف التحديث...`);

        const downloadResult = await window.electronAPI.downloadAppUpdate();
        if (downloadResult && downloadResult.success) {
            isAppUpdateDownloadRunning = false;
            setUpdateProgressVisibility(true);
            setUpdateProgress(100, '100%');
            setUpdateRetryButtonVisibility(false);
            const successMessage = `تم تنزيل التحديث ${downloadResult.latestVersion || ''} بنجاح وهو جاهز للتثبيت. سيتم إغلاق البرنامج وبدء التثبيت الآن.`.trim();
            setStatus(updateStatusEl, successMessage);
            if (window.showToast) window.showToast('اكتمل تنزيل التحديث بنجاح وهو جاهز للتثبيت.', 'success');
            if (downloadResult.closeForInstall && typeof window.electronAPI.quitAndInstallAppUpdate === 'function') {
                await window.electronAPI.quitAndInstallAppUpdate(downloadResult.path);
            }
            return;
        }

        isAppUpdateDownloadRunning = false;
        setUpdateRetryButtonVisibility(true);
        const errorMessage = downloadResult?.error || 'تعذر تنزيل ملف التحديث.';
        setStatus(updateStatusEl, errorMessage, true);
        setInfoText(appUpdateStatusValueEl, 'فشل تنزيل التحديث');
        setInfoText(appUpdateStatusMetaEl, errorMessage);
        if (downloadResult?.openReleasePage && downloadResult?.releaseUrl && typeof window.electronAPI.openAppReleasePage === 'function') {
            await window.electronAPI.openAppReleasePage();
        }
        if (window.showToast) window.showToast(errorMessage, 'error');
    } catch (error) {
        isAppUpdateDownloadRunning = false;
        setUpdateRetryButtonVisibility(true);
        const fallbackMessage = error.message || 'حدث خطأ أثناء التحديث.';
        setStatus(updateStatusEl, fallbackMessage, true);
        setInfoText(appUpdateStatusValueEl, 'فشل التحديث');
        setInfoText(appUpdateStatusMetaEl, fallbackMessage);
        if (window.showToast) window.showToast(fallbackMessage, 'error');
    } finally {
        isAppUpdateDownloadRunning = false;
        setUpdateButtonState('idle');
    }
}

