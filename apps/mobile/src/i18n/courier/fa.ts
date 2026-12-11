import type { CourierDict } from "./ru";

// Draft translation: to be reviewed by a native speaker.
const fa: CourierDict = {
  tabs: { work: "کار", cash: "پول نقد", earnings: "درآمد", profile: "پروفایل" },
  common: {
    back: "بازگشت", close: "بستن", retry: "تلاش دوباره", cancel: "لغو", loading: "در حال بارگذاری…", error: "مشکلی پیش آمد",
    call: "تماس", route: "مسیر", km: "{{n}} کیلومتر", min: "دقیقه",
  },
  vehicles: { foot: "پیاده", bike: "دوچرخه", scooter: "موتور / اسکوتر", car: "خودرو" },
  location: { notifTitle: "شما آنلاین هستید", notifBody: "تا وقتی آنلاین هستید، زریفای موقعیت شما را ارسال می‌کند", foregroundOnly: "موقعیت شما فقط وقتی برنامه باز است ارسال می‌شود. دسترسی «همیشه» را بدهید تا مشتریان شما را با برنامهٔ بسته هم ببینند" },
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
    title: "پول نقد", toStore: "تحویل به «{{name}}»", toPlatform: "تحویل در دفتر زریفای",
    hint: "تحویل را یکی از کارکنان تأیید می‌کند. پس از آن مبلغ صفر می‌شود.",
    open: "برای تحویل", onHand: "همراه شما", limit: "سقف", byOrder: "بر اساس سفارش", history: "تحویل‌های قبلی", empty: "پول نقدی برای تحویل ندارید",
    order: "سفارش شماره {{n}}",
  },
  earnings: {
    title: "درآمد", today: "امروز", week: "۷ روز", all: "همه", deliveries: "تحویل‌ها", pay: "دستمزد تحویل", tip: "انعام",
    empty: "تحویل‌های انجام‌شده اینجا نمایش داده می‌شوند", order: "شماره {{n}} · {{store}}",
  },
  profile: {
    orderFood: "سفارش غذا برای خودتان",
    kind: "نوع", kindPlatform: "پیک زریفای", kindStore: "پیک «{{name}}»", vehicle: "وسیله نقلیه",
    language: "زبان", theme: "پوسته", logout: "خروج", themes: { registan: "ریگستان", emerald: "زمرد", garnet: "انار" },
  },
};
export default fa;
