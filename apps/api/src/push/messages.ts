import type { Locale } from "@zarify/shared";

/**
 * What a notification is about. Each kind has a title and body in every language, with `{{n}}` (order
 * number) and `{{store}}` (venue name) filled in.
 */
export type PushKind =
  | "store_new_order"
  | "courier_offer"
  | "courier_assigned"
  | "order_cooking"
  | "order_ready_pickup"
  | "order_on_the_way"
  | "order_delivered"
  | "order_cancelled"
  | "courier_approved"
  | "chat_from_courier"
  | "chat_from_customer"
  | "chat_from_support";

export type Text = Record<Locale, string>;
const TEXT: Text = { ru: "{{text}}", en: "{{text}}", uz: "{{text}}", fa: "{{text}}", tg: "{{text}}", tr: "{{text}}" };
export const MESSAGES: Record<PushKind, { title: Text; body: Text }> = {
  chat_from_courier: { title: { ru: "Курьер · заказ №{{n}}", en: "Courier · order #{{n}}", uz: "Kuryer · №{{n}} buyurtma", fa: "پیک · سفارش شماره {{n}}", tg: "Курер · фармоиши №{{n}}", tr: "Kurye · sipariş №{{n}}" }, body: TEXT },
  chat_from_customer: { title: { ru: "Клиент · заказ №{{n}}", en: "Customer · order #{{n}}", uz: "Mijoz · №{{n}} buyurtma", fa: "مشتری · سفارش شماره {{n}}", tg: "Мизоҷ · фармоиши №{{n}}", tr: "Müşteri · sipariş №{{n}}" }, body: TEXT },
  chat_from_support: { title: { ru: "Поддержка Zarify", en: "Zarify support", uz: "Zarify qo'llab-quvvatlash", fa: "پشتیبانی زریفای", tg: "Дастгирии Zarify", tr: "Zarify destek" }, body: TEXT },
  courier_approved: {
    title: { ru: "Вы курьер Zarify!", en: "You're a Zarify courier!", uz: "Siz Zarify kuryerisiz!", fa: "شما پیک زریفای هستید!", tg: "Шумо курери Zarify ҳастед!", tr: "Artık Zarify kuryesisiniz!" },
    body: { ru: "Заявка одобрена. Выходите на линию, чтобы получать заказы", en: "Your application is approved. Go online to get orders", uz: "Ariza tasdiqlandi. Buyurtma olish uchun liniyaga chiqing", fa: "درخواست شما تأیید شد. برای گرفتن سفارش آنلاین شوید", tg: "Ариза тасдиқ шуд. Барои гирифтани фармоиш ба хат бароед", tr: "Başvurunuz onaylandı. Sipariş almak için çevrimiçi olun" },
  },
  store_new_order: {
    title: { ru: "Новый заказ №{{n}}", en: "New order #{{n}}", uz: "Yangi buyurtma №{{n}}", fa: "سفارش جدید شماره {{n}}", tg: "Фармоиши нав №{{n}}", tr: "Yeni sipariş №{{n}}" },
    body: { ru: "{{store}}: примите заказ", en: "{{store}}: please accept it", uz: "{{store}}: buyurtmani qabul qiling", fa: "{{store}}: سفارش را بپذیرید", tg: "{{store}}: фармоишро қабул кунед", tr: "{{store}}: siparişi kabul edin" },
  },
  courier_offer: {
    title: { ru: "Заказ для вас", en: "An order for you", uz: "Siz uchun buyurtma", fa: "سفارشی برای شما", tg: "Фармоиш барои шумо", tr: "Size bir sipariş" },
    body: { ru: "{{store}} · №{{n}}. Успейте принять", en: "{{store}} · #{{n}}. Accept it before it goes", uz: "{{store}} · №{{n}}. Qabul qilishga ulguring", fa: "{{store}} · شماره {{n}}. پیش از پایان مهلت بپذیرید", tg: "{{store}} · №{{n}}. Қабул карданро улгуред", tr: "{{store}} · №{{n}}. Süre dolmadan kabul edin" },
  },
  courier_assigned: {
    title: { ru: "Вам назначен заказ №{{n}}", en: "Order #{{n}} is yours", uz: "Sizga №{{n}} buyurtma berildi", fa: "سفارش شماره {{n}} به شما سپرده شد", tg: "Ба шумо фармоиши №{{n}} таъин шуд", tr: "Sipariş №{{n}} size atandı" },
    body: { ru: "Заберите его в {{store}}", en: "Pick it up at {{store}}", uz: "Uni {{store}}dan oling", fa: "آن را از {{store}} بگیرید", tg: "Онро аз {{store}} гиред", tr: "Teslim alacağınız yer: {{store}}" },
  },
  order_cooking: {
    title: { ru: "Заказ принят", en: "Order accepted", uz: "Buyurtma qabul qilindi", fa: "سفارش پذیرفته شد", tg: "Фармоиш қабул шуд", tr: "Sipariş kabul edildi" },
    body: { ru: "{{store}} готовит заказ №{{n}}", en: "{{store}} is preparing order #{{n}}", uz: "{{store}} №{{n}} buyurtmani tayyorlamoqda", fa: "{{store}} در حال آماده‌کردن سفارش شماره {{n}} است", tg: "{{store}} фармоиши №{{n}}-ро тайёр мекунад", tr: "{{store}} sipariş №{{n}} hazırlıyor" },
  },
  order_ready_pickup: {
    title: { ru: "Заказ готов", en: "Your order is ready", uz: "Buyurtma tayyor", fa: "سفارش آماده است", tg: "Фармоиш тайёр аст", tr: "Siparişiniz hazır" },
    body: { ru: "Заберите заказ №{{n}} в {{store}}", en: "Pick up order #{{n}} at {{store}}", uz: "№{{n}} buyurtmani {{store}}dan oling", fa: "سفارش شماره {{n}} را از {{store}} بگیرید", tg: "Фармоиши №{{n}}-ро аз {{store}} гиред", tr: "Sipariş №{{n}} teslim almaya hazır: {{store}}" },
  },
  order_on_the_way: {
    title: { ru: "Курьер в пути", en: "On the way", uz: "Kuryer yo'lda", fa: "پیک در راه است", tg: "Курер дар роҳ аст", tr: "Kurye yolda" },
    body: { ru: "Заказ №{{n}} из {{store}} уже едет к вам", en: "Order #{{n}} from {{store}} is on its way", uz: "{{store}}dan №{{n}} buyurtma sizga kelmoqda", fa: "سفارش شماره {{n}} از {{store}} در راه شماست", tg: "Фармоиши №{{n}} аз {{store}} ба назди шумо меояд", tr: "{{store}} siparişi №{{n}} size doğru yolda" },
  },
  order_delivered: {
    title: { ru: "Приятного аппетита!", en: "Enjoy your meal!", uz: "Yoqimli ishtaha!", fa: "نوش جان!", tg: "Ош шавад!", tr: "Afiyet olsun!" },
    body: { ru: "Заказ №{{n}} доставлен. Оцените его", en: "Order #{{n}} is delivered. Rate it", uz: "№{{n}} buyurtma yetkazildi. Baholang", fa: "سفارش شماره {{n}} تحویل شد. به آن امتیاز دهید", tg: "Фармоиши №{{n}} расонида шуд. Ба он баҳо диҳед", tr: "Sipariş №{{n}} teslim edildi. Değerlendirin" },
  },
  order_cancelled: {
    title: { ru: "Заказ №{{n}} отменён", en: "Order #{{n}} cancelled", uz: "№{{n}} buyurtma bekor qilindi", fa: "سفارش شماره {{n}} لغو شد", tg: "Фармоиши №{{n}} бекор шуд", tr: "Sipariş №{{n}} iptal edildi" },
    body: { ru: "{{store}}", en: "{{store}}", uz: "{{store}}", fa: "{{store}}", tg: "{{store}}", tr: "{{store}}" },
  },
};
