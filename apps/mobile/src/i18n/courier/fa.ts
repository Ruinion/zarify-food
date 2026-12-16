import type { CourierDict } from "./ru";

// Draft translation: to be reviewed by a native speaker.
const fa: CourierDict = {
  tabs: { work: "کار", cash: "پول نقد", earnings: "درآمد", profile: "پروفایل" },
  common: {
    back: "بازگشت", close: "بستن", retry: "تلاش دوباره", cancel: "لغو", loading: "در حال بارگذاری…", error: "مشکلی پیش آمد",
    call: "تماس", route: "مسیر", km: "{{n}} کیلومتر", min: "دقیقه",
  },
  vehicles: { foot: "پیاده", bike: "دوچرخه", scooter: "موتور / اسکوتر", car: "خودرو" },
  location: { notifTitle: "شما آنلاین هستید", notifBody: "تا وقتی آنلاین هستید، شاهین ادولت موقعیت شما را ارسال می‌کند", foregroundOnly: "موقعیت شما فقط وقتی برنامه باز است ارسال می‌شود. دسترسی «همیشه» را بدهید تا مشتریان شما را با برنامهٔ بسته هم ببینند" },
  work: {
    online: "آنلاین", offline: "آفلاین", goOnline: "آنلاین شوید", goOffline: "آفلاین شوید",
    offlineHint: "برای دریافت سفارش آنلاین شوید", skip: "رد کردن", offerFor: "برای شما · {{s}} ثانیه", waiting: "در جست‌وجوی سفارش‌های نزدیک…", waitingHint: "سفارش‌های تازه خودکار اینجا نمایش داده می‌شوند",
    offers: "سفارش‌های موجود", accept: "قبول سفارش", toStore: "تا رستوران", items: "تعداد اقلام: {{n}}",
    collect: "دریافت از مشتری", tip: "انعام {{amount}}", earn: "درآمد شما", cashOnHand: "پول نقد همراه", cashLimit: "سقف {{amount}}",
    limitReached: "سقف پول نقد پر شده است. برای قبول سفارش‌های نقدی تازه، پول را تحویل دهید.",
    activeOrder: "سفارش فعلی", open: "باز کردن", locationOff: "موقعیت مکانی خاموش است: سفارش‌ها بدون فاصله نمایش داده می‌شوند",
    pending: "حساب شما هنوز فعال نشده است", pendingHint: "وقتی بتوانید آنلاین شوید، خبرتان می‌کنیم.",
    storeCourier: "پیک «{{name}}»",
  },
  order: {
    calling: "همین الان با شما تماس می‌گیریم: پاسخ دهید تا شما را به مشتری وصل کنیم. شماره‌های یکدیگر را نمی‌بینید.",
    you: "شما",
    title: "سفارش شماره {{n}}",
    stepStore: "به رستوران", stepCustomer: "به مشتری", stepDone: "تحویل شد",
    arrived: "رسیدم", pickedUp: "سفارش را گرفتم", delivered: "تحویل دادم", problem: "مشکل در تحویل",
    cooking: "سفارش در حال آماده شدن است", ready: "سفارش آماده تحویل است", waitHint: "به رستوران اطلاع دهید که رسیده‌اید",
    arrivedAt: "ساعت {{time}} ثبت شد",
    store: "رستوران", customer: "مشتری", items: "اقلام سفارش",
    entrance: "ورودی {{v}}", floor: "طبقه {{v}}", flat: "واحد {{v}}", intercom: "آیفون {{v}}",
    leaveAtDoor: "پشت در بگذارید", comment: "توضیحات",
    collect: "دریافت نقدی", changeFrom: "مشتری با {{from}} پرداخت می‌کند: باقی‌مانده {{change}}", noChange: "باقی‌مانده لازم نیست",
    tipIncluded: "شامل {{amount}} انعام",
    confirmTitle: "سفارش تحویل شد؟", confirmText: "تأیید کنید که {{amount}} نقد دریافت کرده‌اید.", confirm: "بله، دریافت کردم",
    failTitle: "چه اتفاقی افتاد؟", failText: "سفارش به‌عنوان تحویل‌نشده بسته می‌شود. رستوران و پشتیبانی مطلع می‌شوند.",
    reasons: { noAnswer: "مشتری جواب نمی‌دهد", wrongAddress: "آدرس اشتباه است", refused: "مشتری نپذیرفت", other: "دیگر" },
    doneTitle: "انجام شد!", doneText: "سفارش شماره {{n}} تحویل شد. سپاس!", toWork: "بازگشت به سفارش‌ها",
    failedText: "سفارش شماره {{n}} به‌عنوان تحویل‌نشده بسته شد.",
  },
  cash: {
    title: "پول نقد", toStore: "تحویل به «{{name}}»", toPlatform: "تحویل در دفتر شاهین ادولت",
    hint: "تحویل را یکی از کارکنان تأیید می‌کند. پس از آن مبلغ صفر می‌شود.",
    open: "برای تحویل", onHand: "همراه شما", limit: "سقف", byOrder: "بر اساس سفارش", history: "تحویل‌های قبلی", empty: "پول نقدی برای تحویل ندارید",
    order: "سفارش شماره {{n}}",
  },
  earnings: {
    available: "قابل درخواست: {{amount}}", request: "درخواست پرداخت", requestTitle: "پرداخت به حساب شما", requestHint: "Shaeen Adolt آن را به {{account}} واریز می‌کند. پس از ارسال، اعلان دریافت می‌کنید.", amount: "مبلغ", max: "حداکثر {{amount}}", send: "ارسال درخواست", requested: "درخواست ارسال شد", account: "مشخصات حساب پرداخت", accountAdd: "افزودن مشخصات حساب", accountNeeded: "برای دریافت انتقال، مشخصات حساب را وارد کنید", requests: "درخواست‌های پرداخت", cancel: "لغو", statuses: { requested: "در انتظار", sending: "به بانک ارسال شد", paid: "پرداخت شد", failed: "ناموفق", cancelled: "لغو شد" }, accountForm: { title: "مشخصات حساب پرداخت", lead: "Shaeen Adolt درآمد شما را به این حساب واریز می‌کند. این مشخصات را فقط شما و مدیران Shaeen Adolt می‌بینید.", kindBank: "حساب بانکی", kindPhone: "با شماره تلفن", holder: "صاحب حساب، مطابق بانک", bank: "بانک", bankPhone: "بانک یا کیف پول", account: "شماره حساب یا IBAN", bankCode: "کد بانک: BIK، MFO یا SWIFT، در صورت نیاز", phone: "شماره تلفن", phoneHint: "با کد کشور، مثلاً +998 90 123 45 67", invalid: "اطلاعات را بررسی کنید: شماره حساب 6 تا 34 حرف و رقم دارد", note: "پرداخت‌هایی که قبلاً درخواست شده به حساب قبلی می‌رود", save: "ذخیره", saved: "مشخصات حساب ذخیره شد" },
    bonus: "پاداش", owed: "شاهین ادولت به شما بدهکار است", owedHint: "دستمزد تحویل، پاداش‌ها و انعام‌های کارتی که هنوز پرداخت نشده‌اند. در دفتر یا با انتقال دریافت کنید.", methods: { cash: "نقدی", transfer: "انتقال", from_cash: "از نقد تحویلی" },
    title: "درآمد", today: "امروز", week: "۷ روز", all: "همه", deliveries: "تحویل‌ها", pay: "دستمزد تحویل", tip: "انعام",
    empty: "تحویل‌های انجام‌شده اینجا نمایش داده می‌شوند", order: "شماره {{n}} · {{store}}",
  },
  docs: { title: "مدارک", hint: "از هر مدرک طوری عکس بگیرید که متن خوانا باشد و چیزی بریده نشود. مدیر معمولاً ظرف یک روز آن‌ها را بررسی می‌کند.", waiting: "مدارک در حال بررسی است. وقتی بتوانید آنلاین شوید خبر می‌دهیم.", allApproved: "همه مدارک تأیید شده‌اند.", privacy: "این عکس‌ها را فقط مدیران شاهین ادولت می‌بینند.", kinds: { id_card: "گذرنامه یا کارت شناسایی", selfie: "سلفی", driver_license: "گواهینامه رانندگی", vehicle_registration: "کارت خودرو" }, how: { id_card: "صفحه دارای عکس و نام", selfie: "چهره شما در نور خوب، بدون عینک آفتابی", driver_license: "روی گواهینامه", vehicle_registration: "سند ثبت وسیله نقلیه" }, statuses: { missing: "ارسال نشده", pending: "در حال بررسی", approved: "تأیید شده", rejected: "برگشت داده شده", expired: "منقضی شده" }, until: "معتبر تا {{date}}", reason: "دلیل: {{reason}}", take: "عکس گرفتن", retake: "عکس دوباره", choose: "انتخاب عکس", renew: "مدرکی منقضی شده است. عکس جدید را در نمایه، بخش «مدارک» بفرستید.", pendingTodo: "عکس مدارک خود را بفرستید: پیش از شروع کار آن‌ها را بررسی می‌کنیم.", pendingReview: "مدارک در حال بررسی است. وقتی بتوانید آنلاین شوید خبر می‌دهیم.", upload: "ارسال مدارک", open: "مدارک", someRejected: "برخی برگشت داده شده‌اند: دوباره عکس بگیرید", someMissing: "همه ارسال نشده‌اند" },
  bonus: { peak: "ساعات شلوغ: +{{amount}} برای هر تحویل", weather: "هوای بد: +{{amount}} برای هر تحویل", until: "تا {{time}}", hint: "پاداش برای سفارش‌هایی است که در زمان فعال بودن آن قبول می‌کنید.", onOffer: "پاداش +{{amount}}" },
  profile: {
    zone: "منطقه کاری", zoneHint: "سفارش‌های آن اول به شما پیشنهاد می‌شود",
    orderFood: "سفارش غذا برای خودتان",
    kind: "نوع", kindPlatform: "پیک شاهین ادولت", kindStore: "پیک «{{name}}»", vehicle: "وسیله نقلیه",
    language: "زبان", theme: "پوسته", logout: "خروج", themes: { registan: "ریگستان", emerald: "زمرد", garnet: "انار" },
  },
};
export default fa;
