import type { PartnerDict } from "../ru";

// Draft translation: to be reviewed by a native speaker.
const partner: PartnerDict = {
  nav: { application: "درخواست", orders: "سفارش‌ها", menu: "منو", hours: "ساعات کاری", staff: "کارکنان", couriers: "پیک‌ها", reports: "گزارش‌ها و پرداخت‌ها" },
  store: { notVerified: "مشتری‌ها مکان را پس از بررسی می‌بینند", choose: "رستوران", open: "باز", closed: "بسته", closedHint: "مشتریان نمی‌توانند سفارش دهند", none: "شما به هیچ رستورانی وصل نیستید", noneHint: "از مالک بخواهید شما را به‌عنوان کارمند اضافه کند." },
  roles: { owner: "مالک", manager: "مدیر", cashier: "صندوق‌دار" },
  readOnly: "فقط مالک یا مدیر می‌تواند تغییر دهد.",
  orders: {
    columns: { new: "تازه", work: "در حال پخت", workShop: "در حال بسته‌بندی", ready: "آماده" }, history: "تاریخچه", preorders: "پیش‌سفارش‌ها", preordersHint: "سفارش‌های زمان‌دار. وقتِ پخت که برسد با صدا به «تازه» می‌روند؛ زودتر هم می‌توانید بپذیرید.", releaseAt: "ساعت {{time}} به «تازه» می‌رود", board: "جاری",
    empty: "خالی است", newAlert: "سفارش تازه شماره {{n}}", soundOn: "صدا روشن است", soundOff: "روشن کردن صدا",
    accept: "قبول", reject: "رد", ready: "آماده است — پیک بخواهید", readyPickup: "آماده تحویل حضوری", readyOwn: "آماده است",
    handover: "به مشتری تحویل شد", cancel: "لغو", assign: "تعیین پیک", reassign: "پیک: {{name}}",
    courierWaiting: "در جست‌وجوی پیک", courierOnWay: "پیک {{name}} در راه است", courierArrived: "پیک {{name}} رسیده است",
    pickup: "تحویل حضوری", delivery: "ارسال", ownDelivery: "پیک خودی", cash: "نقد", changeFrom: "باقی‌مانده از {{amount}}",
    scheduled: "برای ساعت {{time}}", rejectTitle: "چرا سفارش شماره {{n}} را رد می‌کنید؟", cancelTitle: "چرا سفارش شماره {{n}} را لغو می‌کنید؟",
    reasons: { busy: "به موقع آماده نمی‌شود", closing: "به‌زودی می‌بندیم", noItems: "اقلام تمام شده", other: "دلیل دیگر" },
    assignTitle: "پیک برای سفارش شماره {{n}}", noCouriers: "رستوران پیک خودی ندارد", online: "آنلاین", offline: "آفلاین",
    cashOnHand: "همراه: {{amount}}",
  },
  menu: {
    addCategory: "دسته تازه", category: "دسته", renameCategory: "تغییر نام", deleteCategory: "حذف دسته",
    deleteCategoryConfirm: "دسته «{{name}}» حذف شود؟", emptyCategory: "این دسته غذایی ندارد",
    addItem: "افزودن", newItem: "قلم تازه", editItem: "قلم", deleteItem: "حذف قلم", deleteItemConfirm: "«{{name}}» از منو حذف شود؟",
    name: "نام", description: "توضیح", weight: "وزن یا حجم", weightHint: "مثلاً ۴۵۰ گرم، ۰٫۵ لیتر", price: "قیمت", unit: "فروش",
    units: { pcs: "دانه‌ای", kg: "وزنی (قیمت هر کیلو)" }, image: "عکس", upload: "بارگذاری عکس", uploading: "در حال بارگذاری…", imageHint: "یک JPEG، PNG یا WebP تا ۱۰ مگابایت بارگذاری کنید یا پیوند https://… بگذارید",
    emoji: "ایموجی", available: "موجود", inStock: "هست", outOfStock: "نیست", moveUp: "بالا", moveDown: "پایین", search: "جست‌وجو در منو",
    required: "الزامی", optional: "اختیاری", empty: "منو خالی است: یک دسته اضافه کنید",
    saved: "ذخیره شد", deleted: "حذف شد",
  },
  hours: {
    title: "ساعات کاری", alwaysOpen: "شبانه‌روزی", hint: "به وقت محلی ({{tz}}). بیرون از این ساعت‌ها مشتریان نمی‌توانند سفارش دهند. برای استراحت، دو بازه در یک روز بگذارید.",
    days: { mon: "دوشنبه", tue: "سه‌شنبه", wed: "چهارشنبه", thu: "پنجشنبه", fri: "جمعه", sat: "شنبه", sun: "یکشنبه" },
    opens: "{{day}}، بازه {{n}}، شروع", closes: "{{day}}، بازه {{n}}، پایان", removeInterval: "حذف بازه",
    closed: "تعطیل", addInterval: "+ بازه", copyToAll: "همه روزها مثل دوشنبه", fridayBreak: "استراحت نماز جمعه ۱۲:۳۰ تا ۱۳:۳۰", saved: "ساعات کاری ذخیره شد",
  },
  staff: { add: "افزودن کارمند", phone: "تلفن", name: "نام", role: "نقش", remove: "حذف", removeConfirm: "{{name}} از کارکنان حذف شود؟", you: "شما", onlyOwner: "فقط مالک می‌تواند کارمند اضافه یا حذف کند.", added: "کارمند اضافه شد" },
  couriers: {
    hint: "پیک‌های رستوران پول نقدی را که از مشتریان گرفته‌اند به شما تحویل می‌دهند. مبلغ دریافتی را تأیید کنید.", platform: "سفارش‌های این رستوران را پیک‌های زریفای می‌رسانند.",
    none: "رستوران پیک خودی ندارد. از زریفای بخواهید اضافه کند.", openCash: "برای تحویل: {{amount}}", noCash: "پول نقدی برای تحویل نیست",
    accept: "دریافت پول نقد", confirmTitle: "{{amount}} را دریافت می‌کنید؟", confirmText: "تأیید کنید که {{name}} این مبلغ را نقد به شما داده است.", done: "{{amount}} از {{name}} دریافت شد",
  },
  reports: {
    today: "امروز", week: "۷ روز", month: "۳۰ روز", from: "از", to: "تا", orders: "سفارش‌ها", delivered: "تحویل‌شده", cancelled: "لغوشده",
    revenue: "درآمد", commission: "کمیسیون زریفای ({{p}}٪)", payout: "قابل پرداخت", avg: "میانگین سفارش", byDay: "روزانه", date: "تاریخ",
    topItems: "پرفروش‌ها", quantity: "تعداد", balance: "تسویه با زریفای", owesYou: "زریفای به شما بدهکار است", youOwe: "شما به زریفای بدهکارید", settled: "تسویه کامل است",
    ledger: "گردش‌ها", noLedger: "گردشی نیست", order: "سفارش", noData: "در این بازه سفارشی نیست", revenueHint: "درآمد یعنی جمع اقلام سفارش‌های تحویل‌شده.",
  },
  application: { title: "درخواست پیوستن", ownerOnly: "فقط مالک می‌تواند درخواست را تغییر دهد.", sentToast: "درخواست برای بررسی ارسال شد", state: { draft: "درخواست را پر کنید", pending: "درخواست در حال بررسی است", changes: "چند مورد باید اصلاح شود", approved: "مکان شما تأیید شد", rejected: "درخواست رد شد" }, stateHint: { draft: "وقتی همه بخش‌ها پر شد، درخواست را بفرستید. فعلاً مشتری‌ها مکان را نمی‌بینند.", pending: "بررسی معمولاً ۱ تا ۲ روز کاری طول می‌کشد. در این مدت می‌توانید منو را کامل کنید.", changes: "موارد دارای ایراد را اصلاح کنید و درخواست را دوباره بفرستید.", approved: "مشتری‌ها مکان را می‌بینند. هر وقت آماده بودید، دریافت سفارش را روشن کنید.", rejected: "اگر موافق نیستید، به پشتیبانی زریفای پیام دهید." }, fixN: "موارد دارای ایراد: {{n}}", send: "ارسال برای بررسی", resend: "ارسال دوباره", fillIn: "مانده برای پر کردن: {{list}}", name: "نام", cuisine: "نوع غذا", goods: "چه می‌فروشید", address: "نشانی", point: "نقطه روی نقشه", pointSet: "نقطه انتخاب شد. برای تغییر، نشانی را دوباره جستجو کنید", pointHint: "نشانی را پیدا کنید تا پیک‌ها بدانند کجا بروند", pointSearch: "خیابان و پلاک", notFound: "چیزی پیدا نشد، نشانی دقیق‌تری بنویسید", phone: "تلفن مکان", phoneHint: "برای پیک‌ها و پشتیبانی", cover: "عکس جلد", coverHint: "مشتری‌ها آن را در فهرست مکان‌ها می‌بینند. JPEG، PNG یا WebP تا ۱۰ مگابایت", halal: "حلال", photosHint: "عکس‌ها به ما کمک می‌کنند مطمئن شویم مکان فعال است. مشتری‌ها آن‌ها را نمی‌بینند.", docsHint: "از هر مدرک به‌طور کامل عکس بگیرید یا اسکن کنید تا متن خوانا باشد. فقط کارکنان زریفای آن‌ها را می‌بینند.", dateFirst: "اول تاریخ اعتبار را وارد کنید", legalNameHint: "مانند گواهی ثبت", taxIdHint: "۹ تا ۱۲ رقم", bankCodeHint: "برای IBAN لازم نیست", accountHint: "زریفای درآمد شما را به این حساب واریز می‌کند", menuCount: "موارد دارای قیمت: {{n}}، دست‌کم {{min}} لازم است", menuHint: "دست‌کم ۳ مورد با قیمت و عکس اضافه کنید. پس از تأیید هم می‌توانید منو را کامل کنید.", openMenu: "باز کردن منو" },
};
export default partner;
