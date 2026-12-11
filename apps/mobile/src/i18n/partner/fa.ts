import type { PartnerDict } from "./ru";

// Draft translation: to be reviewed by a native speaker.
const fa: PartnerDict = {
  tabs: { orders: "سفارش‌ها", menu: "ناموجودها", couriers: "پیک‌ها", profile: "رستوران" },
  common: { call: "تماس", cancel: "لغو", retry: "تلاش دوباره", items: "تعداد اقلام: {{n}}", minAgo: "{{n}} دقیقه پیش" },
  stores: { title: "رستوران را انتخاب کنید", none: "شما به هیچ رستورانی وصل نیستید", noneHint: "از مالک بخواهید شما را به‌عنوان کارمند اضافه کند." },
  venue: { state: { draft: "درخواست را پر کنید", pending: "درخواست در حال بررسی است", changes: "چند مورد باید اصلاح شود", rejected: "درخواست رد شد" }, hint: { draft: "اطلاعات، عکس‌ها، مدارک، اطلاعات بانکی و منو در پنل شریک در وب‌سایت پر می‌شود. پس از تأیید، سفارش‌ها اینجا نمایش داده می‌شوند.", pending: "بررسی معمولاً ۱ تا ۲ روز کاری طول می‌کشد. به شما اطلاع می‌دهیم.", changes: "ایرادها را در پنل شریک در وب‌سایت ببینید و درخواست را دوباره بفرستید.", rejected: "دلیل در پنل شریک در وب‌سایت است. اگر موافق نیستید، به پشتیبانی پیام دهید." }, open: "باز کردن درخواست در وب‌سایت" },
  orders: {
    noShow: "مشتری نیامد", noShowTitle: "سفارش شماره {{n}} تحویل گرفته نشد؟", noShowText: "سفارش به‌عنوان تحویل‌نشده بسته می‌شود و در پرداخت‌های نقدی مشتری شمرده می‌شود.", noShowConfirm: "بله، نیامد", noShowReason: "مشتری برای گرفتن سفارش نیامد",
    open: "باز", closed: "بسته", closedHint: "رستوران بسته است: مشتریان نمی‌توانند سفارش دهند",
    tabs: { new: "تازه", work: "در حال پخت", workShop: "در حال بسته‌بندی", ready: "آماده", done: "تاریخچه" },
    empty: "فعلاً چیزی نیست", newAlert: "سفارش تازه شماره {{n}}",
    accept: "قبول", reject: "رد", ready: "آماده است — پیک بخواهید", readyPickup: "آماده تحویل حضوری", readyOwn: "آماده است",
    handover: "به مشتری تحویل شد", cancel: "لغو سفارش", assign: "تعیین پیک", reassign: "پیک: {{name}}",
    courierWaiting: "در جست‌وجوی پیک", courierOnWay: "پیک {{name}} در راه است", courierArrived: "پیک {{name}} رسیده است",
    pickup: "تحویل حضوری", delivery: "ارسال", ownDelivery: "ارسال با پیک خودی", cash: "نقد", card: "کارت",
    scheduled: "برای ساعت {{time}}", preorders: "پیش‌سفارش‌ها: {{n}}", preordersHint: "وقتِ پخت که برسد با صدا به «تازه» می‌روند. زودتر هم می‌توانید بپذیرید.", releaseAt: "ساعت {{time}} به «تازه» می‌رود", back: "بازگشت به سفارش‌ها", changeFrom: "باقی‌مانده از {{amount}}", comment: "توضیحات",
    rejectTitle: "چرا رد می‌کنید؟", cancelTitle: "چرا لغو می‌کنید؟",
    reasons: { busy: "به موقع آماده نمی‌شود", closing: "به‌زودی می‌بندیم", noItems: "اقلام تمام شده", other: "دلیل دیگر" },
    statuses: { picked_up: "نزد پیک", delivered: "تحویل شد", failed_delivery: "تحویل نشد", rejected: "رد شد", cancelled: "لغو شد" },
    assignTitle: "پیک را انتخاب کنید", noCouriers: "رستوران پیک خودی ندارد", online: "آنلاین", offline: "آفلاین",
    cashOnHand: "همراه: {{amount}}",
  },
  menu: {
    hint: "وقتی چیزی تمام شد خاموشش کنید: مشتریان «ناموجود» می‌بینند.", search: "جست‌وجو در منو",
    inStock: "موجود", outOfStock: "ناموجود", outCount: "ناموجود: {{n}}",
  },
  couriers: {
    hint: "پیک‌های رستوران پول نقدی را که از مشتریان گرفته‌اند به شما تحویل می‌دهند. مبلغ دریافتی را تأیید کنید.",
    platform: "سفارش‌های این رستوران را پیک‌های زریفای می‌رسانند.", none: "رستوران پیک خودی ندارد",
    online: "آنلاین", offline: "آفلاین", openCash: "برای تحویل: {{amount}}", noCash: "پول نقدی برای تحویل نیست",
    accept: "دریافت پول نقد", confirmTitle: "{{amount}} را دریافت می‌کنید؟", confirmText: "تأیید کنید که {{name}} این مبلغ را نقد به شما داده است.", confirm: "بله، دریافت کردم",
    done: "{{amount}} از {{name}} دریافت شد",
  },
  profile: {
    switchStore: "تغییر رستوران", today: "امروز", orders: "سفارش‌ها", revenue: "درآمد", avg: "میانگین سفارش", rating: "امتیاز",
    balance: "تسویه با زریفای", owesYou: "زریفای به شما بدهکار است", youOwe: "شما به زریفای بدهکارید", settled: "تسویه کامل است",
    orderFood: "سفارش غذا برای خودتان", logout: "خروج",
  },
};
export default fa;
