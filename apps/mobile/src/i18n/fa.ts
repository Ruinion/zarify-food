import type { Dict } from "./ru";

// Draft translation — needs review by a native speaker before launch.
const fa: Dict = {
  tabs: { home: "خانه", search: "جستجو", cart: "سبد خرید", orders: "سفارش‌ها", profile: "پروفایل" },
  common: {
    back: "بازگشت", close: "بستن", retry: "تلاش دوباره", save: "ذخیره", cancel: "لغو", min: "دقیقه",
    free: "رایگان", halal: "حلال", noAlcohol: "بدون الکل", outOfStock: "ناموجود", add: "افزودن",
    loading: "در حال بارگذاری…", error: "مشکلی پیش آمد", ratings: "امتیاز", all: "همه",
  },
  home: {
    deliverTo: "ارسال به", chooseAddress: "آدرس تحویل را انتخاب کنید", searchPlaceholder: "پلو، سمبوسه، Korzinka…",
    restaurants: "رستوران‌ها", shops: "فروشگاه‌ها", allRestaurants: "همه رستوران‌ها", shopsNearby: "فروشگاه‌های نزدیک",
    fast: "تحویل سریع", nothing: "چیزی پیدا نشد", nothingHint: "فیلترها را بردارید",
    bannerIftar: "بسته‌های افطار", bannerIftarSub: "از قبل سفارش دهید — سر وقت می‌رسانیم",
    bannerShop: "خواربار در ۳۰ دقیقه", bannerShopSub: "مواد تازه تا درِ خانه",
    bannerFirst: "۱۰٪ تخفیف اولین سفارش", bannerFirstSub: "کد تخفیف ZARIFY10",
    bannerJuma: "جمعه‌ها ۱۵٪ تخفیف", bannerJumaSub: "کد تخفیف JUMA15",
    activeOrder: "سفارش شماره {{n}}", closed: "بسته",
  },
  cats: { plov: "پلو", shashlik: "کباب", somsa: "سمبوسه", soup: "سوپ", burger: "برگر", pizza: "پیتزا", bake: "نان و شیرینی", dessert: "دسر", coffee: "قهوه", iftar: "افطار" },
  filters: { top: "★ 4.6+", fast: "⚡ سریع", free: "ارسال رایگان", cheap: "$ ارزان", sort: "مرتب‌سازی", rec: "پیشنهادی", rating: "بر اساس امتیاز", time: "بر اساس زمان تحویل", price: "ارزان‌ترین‌ها" },
  store: {
    delivery: "تحویل", deliveryFee: "هزینه ارسال", minOrder: "حداقل سفارش", freeFrom: "ارسال رایگان از {{amount}}",
    swapTitle: "سبد جدید شروع شود؟", swapText: "هر بار فقط از یک مکان می‌توان سفارش داد. سبد شما اقلامی از «{{name}}» دارد.",
    swapConfirm: "خالی کن و اضافه کن", swapKeep: "نگه دار", perKg: "/کیلو", toCart: "رفتن به سبد · {{amount}}",
  },
  search: { placeholder: "غذا، رستوران، کالا", popular: "جستجوهای پرطرفدار", places: "مکان‌ها", empty: "چیزی پیدا نشد" },
  cart: {
    title: "سبد خرید", empty: "سبد خرید خالی است", emptyHint: "از رستوران غذا یا از فروشگاه کالا اضافه کنید", choose: "انتخاب",
    clear: "خالی کردن", addMore: "+ افزودن بیشتر", items: "اقلام", delivery: "ارسال", next: "ادامه",
    freeHint: "برای ارسال رایگان {{amount}} دیگر اضافه کنید", minHint: "حداقل سفارش {{min}} است — {{missing}} کم است",
  },
  checkout: {
    title: "ثبت سفارش", delivery: "ارسال", pickup: "تحویل حضوری", leaveAtDoor: "پشت در بگذارید", leaveAtDoorHint: "پیک تماس می‌گیرد و سفارش را می‌گذارد",
    addressDetails: "ورودی، طبقه و واحد را وارد کنید", when: "زمان", asap: "در سریع‌ترین زمان · {{eta}} دقیقه",
    ifMissing: "اگر کالایی نبود", call: "با من تماس بگیرید", replace: "با مشابه جایگزین شود", remove: "حذف شود",
    payment: "پرداخت", cash: "نقدی به پیک", cashPickup: "پرداخت هنگام تحویل", card: "پرداخت با کارت", soon: "به‌زودی",
    changeFrom: "از چه مبلغی باقی‌مانده لازم است؟", noChange: "مبلغ دقیق", promo: "کد تخفیف", promoEnter: "کد تخفیف را وارد کنید", apply: "اعمال",
    tip: "انعام پیک", tipHint: "۱۰۰٪ انعام به پیک می‌رسد", noTip: "بدون انعام", comment: "توضیحات سفارش", commentPh: "مثلاً: بدون پیاز، ۵ دقیقه قبل تماس بگیرید",
    serviceFee: "هزینه خدمات", discount: "تخفیف", total: "جمع کل", place: "ثبت سفارش", byCash: "نقدی", readyIn: "حدود {{min}} دقیقه دیگر آماده است",
  },
  order: {
    placed: "در انتظار تأیید", placedSub: "سفارش به فروشنده ارسال شد", cooking: "در حال آماده‌سازی", cookingShop: "در حال جمع‌آوری سفارش",
    ready: "سفارش آماده است", readyPickup: "آماده است — می‌توانید تحویل بگیرید", picked_up: "پیک در راه است", delivered: "تحویل داده شد",
    deliveredPickup: "تحویل گرفته شد", cancelled: "سفارش لغو شد", rejected: "فروشنده سفارش را رد کرد", failed_delivery: "تحویل انجام نشد",
    awaiting_payment: "در انتظار پرداخت", eta: "زمان تقریبی: {{time}}", number: "سفارش شماره {{n}}", totalCash: "جمع کل، نقدی",
    courier: "پیک زریفای فود", cancel: "لغو سفارش", cancelTitle: "سفارش لغو شود؟", cancelText: "آماده‌سازی هنوز شروع نشده — لغو رایگان است.",
    cancelOnlyBefore: "سفارش فقط پیش از شروع آماده‌سازی قابل لغو است", reasons: { changed: "منصرف شدم", long: "انتظار طولانی", mistake: "اشتباه سفارش دادم", other: "دیگر" },
    rate: "امتیاز به سفارش", rateTitle: "سفارش چطور بود؟", rateCourier: "پیک", send: "ارسال", thanks: "از امتیاز شما سپاسگزاریم!", yourRating: "امتیاز شما",
    repeat: "سفارش دوباره", support: "پشتیبانی", history: "سفارش‌های من", noOrders: "هنوز سفارشی ندارید", noOrdersHint: "وقت امتحان پلوی سمرقندی است",
    toRestaurants: "رفتن به رستوران‌ها", tags: { tasty: "خوشمزه", hot: "داغ", fast: "سریع", polite: "پیک مؤدب", pack: "بسته‌بندی تمیز" },
    steps: { placed: "ارسال شد", cooking: "آماده‌سازی", ready: "آماده", picked_up: "در راه", delivered: "تحویل" },
  },
  address: {
    title: "آدرس تحویل", street: "خیابان و پلاک", entrance: "ورودی", floor: "طبقه", flat: "واحد", intercom: "آیفون",
    comment: "توضیح برای پیک", commentPh: "نشانی: روبه‌روی مسجد", saveHome: "ذخیره به‌عنوان «خانه»", saveWork: "«محل کار»",
    deliverHere: "به این آدرس ارسال شود", myLocation: "موقعیت من", home: "خانه", work: "محل کار", saved: "آدرس‌های من", locationDenied: "دسترسی به موقعیت مکانی وجود ندارد",
  },
  login: {
    title: "ورود با شماره تلفن", subtitle: "کد تأیید را پیامک می‌کنیم", getCode: "دریافت کد", terms: "با ادامه، شرایط استفاده را می‌پذیرید",
    codeTitle: "کد را وارد کنید", codeSent: "پیامک به {{phone}} ارسال شد", resend: "ارسال دوباره کد", resendIn: "ارسال دوباره تا {{s}} ثانیه دیگر",
    nameTitle: "شما را چه صدا کنیم؟", nameHint: "پیک نام شما را می‌بیند", name: "نام", continue: "ادامه", devHint: "حالت آزمایشی: کد 1234",
  },
  profile: {
    partnerMode: "حالت رستوران",
    courierMode: "حالت پیک",
    guest: "مهمان", guestHint: "برای ثبت سفارش وارد شوید", signIn: "ورود با شماره تلفن", orders: "سفارش‌های من", addresses: "آدرس‌های من",
    payment: "روش پرداخت", paymentValue: "نقدی به پیک", language: "زبان", theme: "ظاهر", support: "پشتیبانی", logout: "خروج",
    themes: { registan: "ریگستان", emerald: "زمرد", garnet: "انار" },
  },
  errors: {
    generic: "مشکلی پیش آمد. دوباره تلاش کنید.", network: "اتصال به سرور برقرار نیست", otp_invalid: "کد نادرست است", otp_expired: "کد منقضی شده، کد جدید بگیرید",
    rate_limited: "درخواست‌ها زیاد است. چند دقیقه دیگر دوباره امتحان کنید", otp_daily_limit: "سقف کدهای امروز پر شده است. فردا دوباره امتحان کنید", otp_too_soon: "یک دقیقه صبر کنید و دوباره درخواست دهید", store_closed: "این مکان اکنون بسته است", item_unavailable: "برخی اقلام ناموجودند",
    below_minimum_order: "مبلغ کمتر از حداقل سفارش است", promo_not_found: "کد تخفیف پیدا نشد", promo_not_today: "این کد امروز معتبر نیست",
    address_required: "آدرس تحویل را وارد کنید", change_from_less_than_total: "مبلغ کمتر از جمع سفارش است", invalid_transition: "این کار اکنون ممکن نیست",
    card_payments_not_available: "پرداخت با کارت به‌زودی",
    courier_offline: "ابتدا آنلاین شوید", courier_not_active: "حساب پیک فعال نیست", courier_has_active_order: "ابتدا سفارش فعلی را تمام کنید", courier_cash_limit_reached: "سقف پول نقد پر شده: پول را تحویل دهید", order_already_taken: "پیک دیگری این سفارش را گرفته است", offer_expired: "مهلت پیشنهاد تمام شد و به پیک دیگری رسید", order_not_offered: "این سفارش برای شما در دسترس نیست",
    courier_not_in_store: "این پیک برای رستوران کار نمی‌کند", order_not_assignable: "دیگر نمی‌توان برای این سفارش پیک تعیین کرد", not_own_delivery_order: "این سفارش را زریفای می‌رساند", amount_mismatch: "مبلغ با مبلغ قابل تحویل یکی نیست", no_open_cash: "پول نقدی برای تحویل نیست",
  },
};
export default fa;
