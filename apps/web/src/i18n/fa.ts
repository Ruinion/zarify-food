import type { Dict } from "./ru";
import partner from "./partner/fa";

// Draft translation: to be reviewed by a native speaker.
const fa: Dict = {
  app: { edit: "ویرایش", title: "زریفای", loading: "در حال بارگذاری…", retry: "تلاش دوباره", save: "ذخیره", cancel: "انصراف", close: "بستن", saved: "ذخیره شد", search: "جست‌وجو", all: "همه", none: "—", yes: "بله", no: "خیر", back: "بازگشت", language: "زبان" },
  nav: { dashboard: "خلاصه", orders: "سفارش‌ها", couriers: "پیک‌ها", stores: "رستوران‌ها و فروشگاه‌ها", promos: "کدهای تخفیف", support: "پشتیبانی", logout: "خروج" },
  support: {
    title: "پشتیبانی", empty: "هنوز پیامی نیست", threads: "گفتگوها", pick: "یک گفتگو را از فهرست انتخاب کنید", reply: "پاسخ (برای ارسال Ctrl+Enter)", send: "ارسال",
    roles: { customer: "مشتری", courier: "پیک", staff: "رستوران" },
  },
  login: {
    title: "ورود به زریفای", phone: "تلفن", phoneHint: "با پیش‌شماره بین‌المللی، مثلاً ‎+93701234567",
    getCode: "دریافت کد", code: "کد پیامکی", codeSent: "کد به {{phone}} فرستاده شد", signIn: "ورود", changePhone: "شماره دیگر",
    notAdmin: "این شماره دسترسی ندارد: با حساب کارمند رستوران یا مدیر وارد شوید.",
  },
  errors: {
    category_not_empty: "اول غذاهای این دسته را حذف یا جابه‌جا کنید", category_not_found: "دسته پیدا نشد", item_not_found: "قلم پیدا نشد", hours_overlap: "بازه‌ها هم‌پوشانی دارند", hours_invalid: "زمان نادرست است (ساعت:دقیقه، شروع ≠ پایان)", last_owner: "رستوران باید مالک داشته باشد", range_invalid: "بازه حداکثر ۹۲ روز", not_store_staff: "شما کارمند این رستوران نیستید", not_own_delivery_order: "این سفارش را پیک زریفای می‌برد", courier_not_in_store: "این پیک رستوران شما نیست", generic: "مشکلی پیش آمد", network: "ارتباط با سرور برقرار نیست", not_found: "پیدا نشد", already_exists: "از قبل وجود دارد",
    invalid_reference: "ارجاع نامعتبر", phone_invalid: "شماره تلفن نادرست است", otp_invalid: "کد نادرست است",
    otp_expired: "کد منقضی شده، کد تازه بخواهید", rate_limited: "درخواست‌ها زیاد است. چند دقیقه دیگر دوباره امتحان کنید", otp_daily_limit: "سقف کدهای امروز پر شده است. فردا دوباره امتحان کنید", already_has_role: "کاربر نقش دیگری دارد", no_pending_application: "درخواستی در حال بررسی نیست", chat_closed: "گفتگو بسته است", chat_not_found: "گفتگو پیدا نشد", file_too_large: "فایل بزرگ‌تر از ۵ مگابایت است", file_type_not_allowed: "فقط JPEG، PNG یا WebP", file_required: "یک فایل انتخاب کنید", otp_too_soon: "پیش از ارسال دوباره کمی صبر کنید", user_blocked: "کاربر مسدود است",
    role_not_allowed: "دسترسی ندارید", unauthorized: "دوباره وارد شوید", invalid_token: "دوباره وارد شوید", validation_error: "فیلدها را بررسی کنید",
    code_invalid: "کد: ۳ تا ۲۰ حرف لاتین و رقم", percent_required: "درصد تخفیف را وارد کنید",
    courier_not_eligible: "این پیک نمی‌تواند سفارش این رستوران را برساند", courier_has_active_order: "پیک سفارش دیگری دارد",
    courier_not_active: "پیک فعال نیست", offer_expired: "مهلت پیشنهاد به پیک تمام شد", courier_cash_limit_reached: "پول نقد همراه پیک بیش از حد است",
    invalid_transition: "این کار اکنون ممکن نیست", order_not_assignable: "پیک را فقط پیش از تحویل سفارش به پیک می‌توان عوض کرد",
    not_delivery_order: "این سفارش تحویل حضوری است", store_required: "رستوران را انتخاب کنید", order_changed_concurrently: "سفارش تغییر کرد، صفحه را تازه کنید",
    user_has_other_role: "کاربر نقش دیگری دارد (پیک یا مدیر)", amount_exceeds_balance: "مبلغ بیشتر از بدهی است",
    no_open_cash: "پول نقدی برای تحویل نیست", amount_mismatch: "مبلغ با بدهی پیک برابر نیست", mixed_currencies: "پول نقد با ارزهای مختلف",
    cash_changed_concurrently: "اطلاعات تغییر کرد، صفحه را تازه کنید",
  },
  status: {
    awaiting_payment: "در انتظار پرداخت", placed: "تازه", cooking: "در حال آماده‌سازی", ready: "آماده", picked_up: "نزد پیک",
    delivered: "تحویل شد", failed_delivery: "تحویل نشد", rejected: "رد شد", cancelled: "لغو شد", active: "فعال",
  },
  dashboard: {
    today: "امروز", orders: "سفارش‌ها", delivered: "تحویل‌شده", revenue: "درآمد", noOrders: "امروز هنوز سفارشی نیست",
    active: "سفارش‌های در جریان", couriersOnline: "پیک‌های آنلاین", couriersPending: "در انتظار بررسی",
    storesOpen: "رستوران‌های باز", courierCash: "پول نقد نزد پیک‌های زریفای", noCash: "همه پول نقد تحویل شده", open: "باز کردن",
  },
  orders: {
    heading: "سفارش شماره {{n}}", title: "سفارش‌ها", searchHint: "شماره، تلفن یا نام مشتری", store: "رستوران", number: "شماره", created: "ثبت", customer: "مشتری",
    courier: "پیک", total: "مبلغ", empty: "سفارشی نیست", page: "صفحه {{page}} از {{pages}}", prev: "قبلی", next: "بعدی",
    delivery: "ارسال", pickup: "تحویل حضوری", own: "پیک رستوران", platform: "پیک زریفای", cash: "نقد", card: "کارت",
    items: "اقلام", subtotal: "اقلام", deliveryFee: "هزینه ارسال", serviceFee: "هزینه خدمات", discount: "تخفیف", tip: "انعام",
    changeFrom: "باقی‌مانده از {{amount}}", promo: "کد تخفیف", comment: "توضیحات", address: "نشانی", scheduled: "برای ساعت",
    entrance: "ورودی {{v}}", floor: "طبقه {{v}}", flat: "واحد {{v}}", intercom: "آیفون {{v}}",
    timeline: "تاریخچه", ledger: "تسویه", rating: "امتیاز", ratingFood: "غذا", ratingCourier: "پیک", cancelReason: "دلیل لغو",
    actors: { customer: "مشتری", store: "رستوران", courier: "پیک", admin: "مدیر", system: "سیستم" },
    cancel: "لغو سفارش", cancelTitle: "سفارش شماره {{n}} لغو شود؟", reason: "دلیل", cancelled: "سفارش لغو شد",
    assign: "تعیین پیک", reassign: "تغییر پیک", unassign: "برداشتن پیک", assignTitle: "پیک برای سفارش شماره {{n}}",
    noCandidates: "پیک آزاد آنلاینی نیست", assigned: "پیک تعیین شد", unassigned: "پیک برداشته شد", noCourier: "تعیین نشده",
  },
  parties: { customer: "مشتری", store: "رستوران", courier: "پیک", platform: "زریفای" },
  reasons: {
    cash_collected: "پول نقد نزد پیک", platform_fees: "ارسال و کارمزد زریفای", store_payout: "قابل پرداخت به رستوران",
    commission: "کمیسیون زریفای", courier_pay: "دستمزد پیک", tip: "انعام", payout_paid: "پرداخت به رستوران", store_payment_received: "پرداخت از رستوران",
  },
  couriers: {
    approved: "پیک تأیید شد", title: "پیک‌ها", add: "افزودن پیک", edit: "پیک", name: "نام", phone: "تلفن", kind: "نوع", platform: "زریفای", store: "پیک رستوران",
    storeLabel: "رستوران", status: "وضعیت", statuses: { pending: "در حال بررسی", active: "فعال", blocked: "مسدود" },
    vehicles: { foot: "پیاده", bike: "دوچرخه", scooter: "موتور / اسکوتر", car: "خودرو" }, vehicle: "وسیله نقلیه", cashLimit: "سقف پول نقد", online: "آنلاین", offline: "آفلاین", cash: "نقد", activeOrders: "سفارش‌ها",
    approve: "تأیید", block: "مسدود کردن", unblock: "رفع مسدودی", handIn: "دریافت پول نقد", noCash: "—",
    handInTitle: "{{amount}} از {{name}} دریافت شود؟", handInText: "تأیید کنید که پیک کل این مبلغ را نقد تحویل داده است. سفارش‌ها: {{n}}.",
    handInDone: "{{amount}} دریافت شد", onlyPlatform: "پیک‌های رستوران پول نقد را به رستوران خود می‌دهند.", empty: "پیکی نیست",
    filter: { all: "همه", pending: "در حال بررسی", platform: "زریفای", store: "رستوران‌ها" },
  },
  stores: {
    title: "رستوران‌ها و فروشگاه‌ها", name: "نام", type: { restaurant: "رستوران", shop: "فروشگاه" }, open: "باز", closed: "بسته",
    deliveryMode: "ارسال", modes: { platform: "پیک‌های زریفای", own: "پیک‌های خودی" }, fallback: "اگر پیک خودی آزاد نبود، پیک زریفای خبر شود",
    minOrder: "حداقل سفارش", commission: "کمیسیون، ٪", rating: "امتیاز", staff: "کارکنان", couriers: "پیک‌های خودی", balance: "تسویه",
    owesStore: "زریفای به رستوران بدهکار است", storeOwes: "رستوران به زریفای بدهکار است", settled: "تسویه کامل است",
    settings: "تنظیمات", addStaff: "افزودن کارمند", roles: { owner: "مالک", manager: "مدیر", cashier: "صندوق‌دار" }, role: "نقش",
    remove: "حذف", removeConfirm: "{{name}} از کارکنان حذف شود؟", noStaff: "کارمندی نیست",
    payment: "ثبت پرداخت", paymentTo: "زریفای به رستوران پرداخت کرد", paymentFrom: "رستوران به زریفای پرداخت کرد", amount: "مبلغ",
    paymentDone: "پرداخت ثبت شد", ledger: "گردش تسویه", noLedger: "گردشی نیست", date: "تاریخ", order: "سفارش", reason: "بابت",
    address: "نشانی", empty: "رستورانی نیست",
  },
  promos: {
    title: "کدهای تخفیف", add: "کد تخفیف تازه", code: "کد", codeHint: "۳ تا ۲۰ حرف لاتین و رقم", name: "عنوان (روسی)",
    nameEn: "عنوان (انگلیسی)", nameUz: "عنوان (ازبکی)", nameFa: "عنوان (فارسی)",
    kind: "نوع", kinds: { percent: "تخفیف درصدی", free_delivery: "ارسال رایگان" }, percent: "تخفیف، ٪", maxDiscount: "سقف تخفیف",
    maxDiscountHint: "۰ یعنی بدون سقف؛ به ارز سفارش", weekday: "روز هفته", anyDay: "هر روز", active: "فعال", empty: "کد تخفیفی نیست", created: "کد تخفیف ساخته شد",
  },
  weekdays: ["یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه", "شنبه"],
  partner,
};
export default fa;
