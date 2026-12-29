import type { Locale } from "@zarify/shared";

/**
 * What a notification is about. Each kind has a title and body in every language, with `{{n}}` (order
 * number), `{{store}}` (venue name) and `{{amount}}` (money, written the reader's way) filled in.
 */
export type PushKind =
  | "store_new_order"
  | "store_order_waiting"
  | "admin_order_unanswered"
  | "order_unanswered"
  | "staff_invite"
  | "courier_offer"
  | "courier_assigned"
  | "order_cooking"
  | "order_ready_pickup"
  | "order_on_the_way"
  | "order_delivered"
  | "order_cancelled"
  | "order_rejected"
  | "order_failed"
  | "courier_unassigned"
  | "courier_approved"
  | "courier_document_rejected"
  | "courier_payout"
  | "courier_payout_failed"
  | "courier_weather_bonus"
  | "chat_from_courier"
  | "chat_from_customer"
  | "chat_from_support"
  | "venue_approved"
  | "venue_changes"
  | "venue_document_rejected"
  | "venue_documents_due"
  | "venue_rejected"
  | "test";

export type Text = Record<Locale, string>;
const TEXT: Text = { ru: "{{text}}", en: "{{text}}", uz: "{{text}}", fa: "{{text}}", tg: "{{text}}", tr: "{{text}}" };
export const MESSAGES: Record<PushKind, { title: Text; body: Text }> = {
  test: {
    title: { ru: "Проверка уведомлений", en: "Notification test", uz: "Bildirishnomalar sinovi", fa: "آزمایش اعلان", tg: "Санҷиши огоҳиномаҳо", tr: "Bildirim testi" },
    body: { ru: "Уведомления на этом телефоне работают", en: "Notifications work on this phone", uz: "Bu telefonda bildirishnomalar ishlayapti", fa: "اعلان‌ها در این گوشی کار می‌کنند", tg: "Огоҳиномаҳо дар ин телефон кор мекунанд", tr: "Bu telefonda bildirimler çalışıyor" },
  },
  chat_from_courier: { title: { ru: "Курьер · заказ №{{n}}", en: "Courier · order #{{n}}", uz: "Kuryer · №{{n}} buyurtma", fa: "پیک · سفارش شماره {{n}}", tg: "Курер · фармоиши №{{n}}", tr: "Kurye · sipariş №{{n}}" }, body: TEXT },
  chat_from_customer: { title: { ru: "Клиент · заказ №{{n}}", en: "Customer · order #{{n}}", uz: "Mijoz · №{{n}} buyurtma", fa: "مشتری · سفارش شماره {{n}}", tg: "Мизоҷ · фармоиши №{{n}}", tr: "Müşteri · sipariş №{{n}}" }, body: TEXT },
  chat_from_support: { title: { ru: "Поддержка Shaeen Adolt", en: "Shaeen Adolt support", uz: "Shaeen Adolt qo'llab-quvvatlash", fa: "پشتیبانی شاهین ادولت", tg: "Дастгирии Shaeen Adolt", tr: "Shaeen Adolt destek" }, body: TEXT },
  courier_approved: {
    title: { ru: "Вы курьер Shaeen Adolt!", en: "You're a Shaeen Adolt courier!", uz: "Siz Shaeen Adolt kuryerisiz!", fa: "شما پیک شاهین ادولت هستید!", tg: "Шумо курери Shaeen Adolt ҳастед!", tr: "Artık Shaeen Adolt kuryesisiniz!" },
    body: { ru: "Заявка одобрена. Выходите на линию, чтобы получать заказы", en: "Your application is approved. Go online to get orders", uz: "Ariza tasdiqlandi. Buyurtma olish uchun liniyaga chiqing", fa: "درخواست شما تأیید شد. برای گرفتن سفارش آنلاین شوید", tg: "Ариза тасдиқ шуд. Барои гирифтани фармоиш ба хат бароед", tr: "Başvurunuz onaylandı. Sipariş almak için çevrimiçi olun" },
  },
  courier_document_rejected: {
    title: { ru: "Документ не принят", en: "Document not accepted", uz: "Hujjat qabul qilinmadi", fa: "مدرک پذیرفته نشد", tg: "Ҳуҷҷат қабул нашуд", tr: "Belge kabul edilmedi" },
    body: { ru: "Причина — в приложении. Загрузите документ ещё раз", en: "Open the app to see why, and upload it again", uz: "Sababini ilovada ko'ring va hujjatni qaytadan yuklang", fa: "دلیل را در برنامه ببینید و مدرک را دوباره بارگذاری کنید", tg: "Сабабашро дар барнома бинед ва ҳуҷҷатро аз нав бор кунед", tr: "Nedenini uygulamada görün ve belgeyi yeniden yükleyin" },
  },
  courier_payout: {
    title: { ru: "Выплата от Shaeen Adolt", en: "Payout from Shaeen Adolt", uz: "Shaeen Adolt to'lovi", fa: "پرداخت از شاهین ادولت", tg: "Пардохт аз Shaeen Adolt", tr: "Shaeen Adolt ödemesi" },
    body: { ru: "Вам выплачено {{amount}}", en: "You were paid {{amount}}", uz: "Sizga {{amount}} to'landi", fa: "{{amount}} به شما پرداخت شد", tg: "Ба шумо {{amount}} пардохт шуд", tr: "Size {{amount}} ödendi" },
  },
  courier_payout_failed: {
    title: { ru: "Выплата не прошла", en: "Payout not sent", uz: "To'lov o'tmadi", fa: "پرداخت انجام نشد", tg: "Пардохт нагузашт", tr: "Ödeme gönderilemedi" },
    body: { ru: "{{amount}}: {{text}}. Проверьте реквизиты и запросите снова", en: "{{amount}}: {{text}}. Check your payout details and ask again", uz: "{{amount}}: {{text}}. Rekvizitlarni tekshirib, qaytadan so'rang", fa: "{{amount}}: {{text}}. مشخصات حساب را بررسی کنید و دوباره درخواست دهید", tg: "{{amount}}: {{text}}. Маълумоти ҳисобро санҷед ва аз нав дархост кунед", tr: "{{amount}}: {{text}}. Ödeme bilgilerinizi kontrol edip yeniden isteyin" },
  },
  courier_weather_bonus: {
    title: { ru: "Бонус за непогоду", en: "Bad weather bonus", uz: "Yomon ob-havo bonusi", fa: "پاداش هوای بد", tg: "Мукофот барои ҳавои бад", tr: "Kötü hava primi" },
    body: { ru: "+{{amount}} за каждую доставку. Выходите на линию", en: "+{{amount}} for every delivery. Go online", uz: "Har bir yetkazish uchun +{{amount}}. Liniyaga chiqing", fa: "+{{amount}} برای هر تحویل. آنلاین شوید", tg: "+{{amount}} барои ҳар як расонидан. Ба хат бароед", tr: "Her teslimat için +{{amount}}. Çevrimiçi olun" },
  },
  store_new_order: {
    title: { ru: "Новый заказ №{{n}}", en: "New order #{{n}}", uz: "Yangi buyurtma №{{n}}", fa: "سفارش جدید شماره {{n}}", tg: "Фармоиши нав №{{n}}", tr: "Yeni sipariş №{{n}}" },
    body: { ru: "{{store}}: примите заказ", en: "{{store}}: please accept it", uz: "{{store}}: buyurtmani qabul qiling", fa: "{{store}}: سفارش را بپذیرید", tg: "{{store}}: фармоишро қабул кунед", tr: "{{store}}: siparişi kabul edin" },
  },
  store_order_waiting: {
    title: { ru: "Заказ №{{n}} ждёт ответа", en: "Order #{{n}} is waiting", uz: "№{{n}} buyurtma javob kutmoqda", fa: "سفارش شماره {{n}} منتظر پاسخ است", tg: "Фармоиши №{{n}} мунтазири ҷавоб аст", tr: "Sipariş №{{n}} yanıt bekliyor" },
    body: { ru: "{{store}}: примите или отклоните его, иначе он отменится", en: "{{store}}: accept or decline it, or it will be cancelled", uz: "{{store}}: qabul qiling yoki rad eting, aks holda u bekor bo'ladi", fa: "{{store}}: آن را بپذیرید یا رد کنید، وگرنه لغو می‌شود", tg: "{{store}}: онро қабул ё рад кунед, вагарна бекор мешавад", tr: "{{store}}: kabul edin ya da reddedin, yoksa iptal olacak" },
  },
  admin_order_unanswered: {
    title: { ru: "{{store}} не отвечает", en: "{{store}} is not answering", uz: "{{store}} javob bermayapti", fa: "{{store}} پاسخ نمی‌دهد", tg: "{{store}} ҷавоб намедиҳад", tr: "{{store}} yanıt vermiyor" },
    body: { ru: "Заказ №{{n}} ещё не принят. Позвоните в заведение", en: "Order #{{n}} has not been accepted yet. Call the venue", uz: "№{{n}} buyurtma hali qabul qilinmadi. Muassasaga qo'ng'iroq qiling", fa: "سفارش شماره {{n}} هنوز پذیرفته نشده است. با رستوران تماس بگیرید", tg: "Фармоиши №{{n}} ҳоло қабул нашудааст. Ба муассиса занг занед", tr: "Sipariş №{{n}} henüz kabul edilmedi. İşletmeyi arayın" },
  },
  order_unanswered: {
    title: { ru: "Заказ №{{n}} отменён", en: "Order #{{n}} cancelled", uz: "№{{n}} buyurtma bekor qilindi", fa: "سفارش شماره {{n}} لغو شد", tg: "Фармоиши №{{n}} бекор шуд", tr: "Sipariş №{{n}} iptal edildi" },
    body: { ru: "{{store}} не ответило вовремя. Платить ничего не нужно, выберите другое заведение", en: "{{store}} did not answer in time. There is nothing to pay: try another place", uz: "{{store}} o'z vaqtida javob bermadi. Hech narsa to'lash shart emas, boshqa muassasani tanlang", fa: "{{store}} به موقع پاسخ نداد. لازم نیست چیزی بپردازید، جای دیگری را انتخاب کنید", tg: "{{store}} сари вақт ҷавоб надод. Чизе пардохтан лозим нест, муассисаи дигарро интихоб кунед", tr: "{{store}} zamanında yanıt vermedi. Ödeme yapmanız gerekmiyor, başka bir yer seçin" },
  },
  staff_invite: {
    title: { ru: "Вас приглашают в команду", en: "You're invited to a team", uz: "Sizni jamoaga taklif qilishmoqda", fa: "به یک تیم دعوت شده‌اید", tg: "Шуморо ба даста даъват мекунанд", tr: "Bir ekibe davet edildiniz" },
    body: { ru: "{{store}} приглашает вас работать в заведении. Ответьте в профиле", en: "{{store}} invites you to work there. Answer in your profile", uz: "{{store}} sizni ishga taklif qilmoqda. Profilda javob bering", fa: "{{store}} شما را به کار دعوت می‌کند. در پروفایل پاسخ دهید", tg: "{{store}} шуморо ба кор даъват мекунад. Дар профил ҷавоб диҳед", tr: "{{store}} sizi çalışmaya davet ediyor. Profilinizden yanıtlayın" },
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
  order_rejected: {
    title: { ru: "Заказ №{{n}} не принят", en: "Order #{{n}} was declined", uz: "№{{n}} buyurtma qabul qilinmadi", fa: "سفارش شماره {{n}} پذیرفته نشد", tg: "Фармоиши №{{n}} қабул нашуд", tr: "Sipariş №{{n}} kabul edilmedi" },
    body: { ru: "{{store}} сейчас не может его приготовить. Выберите другое заведение", en: "{{store}} can't make it right now. Try another place", uz: "{{store}} hozir uni tayyorlay olmaydi. Boshqa muassasani tanlang", fa: "{{store}} الان نمی‌تواند آن را آماده کند. جای دیگری را انتخاب کنید", tg: "{{store}} ҳоло онро тайёр карда наметавонад. Муассисаи дигарро интихоб кунед", tr: "{{store}} şu anda hazırlayamıyor. Başka bir yer seçin" },
  },
  order_failed: {
    title: { ru: "Заказ №{{n}} закрыт", en: "Order #{{n}} is closed", uz: "№{{n}} buyurtma yopildi", fa: "سفارش شماره {{n}} بسته شد", tg: "Фармоиши №{{n}} баста шуд", tr: "Sipariş №{{n}} kapatıldı" },
    body: { ru: "{{store}}: заказ не удалось вам передать. Если это ошибка, напишите в поддержку", en: "{{store}}: it could not be handed to you. If this is a mistake, write to support", uz: "{{store}}: buyurtmani sizga topshirib bo'lmadi. Xato bo'lsa, qo'llab-quvvatlashga yozing", fa: "{{store}}: سفارش به شما تحویل داده نشد. اگر اشتباه است، به پشتیبانی پیام دهید", tg: "{{store}}: фармоишро ба шумо супурда нашуд. Агар ин хато бошад, ба дастгирӣ нависед", tr: "{{store}}: sipariş size teslim edilemedi. Bir yanlışlık varsa destek ekibine yazın" },
  },
  courier_unassigned: {
    title: { ru: "Заказ №{{n}} передан другому курьеру", en: "Order #{{n}} went to another courier", uz: "№{{n}} buyurtma boshqa kuryerga berildi", fa: "سفارش شماره {{n}} به پیک دیگری سپرده شد", tg: "Фармоиши №{{n}} ба курери дигар дода шуд", tr: "Sipariş №{{n}} başka bir kuryeye verildi" },
    body: { ru: "{{store}}: забирать его не нужно", en: "{{store}}: you don't need to pick it up", uz: "{{store}}: uni olish shart emas", fa: "{{store}}: لازم نیست آن را بگیرید", tg: "{{store}}: онро гирифтан лозим нест", tr: "{{store}}: teslim almanıza gerek yok" },
  },
  venue_approved: {
    title: { ru: "Заведение одобрено", en: "Your venue is approved", uz: "Muassasa tasdiqlandi", fa: "مکان شما تأیید شد", tg: "Муассиса тасдиқ шуд", tr: "İşletmeniz onaylandı" },
    body: { ru: "«{{store}}» прошло проверку. Включите приём заказов в кабинете партнёра", en: "{{store}} passed the check. Turn on orders in the partner dashboard", uz: "«{{store}}» tekshiruvdan o'tdi. Hamkor kabinetida buyurtma qabul qilishni yoqing", fa: "«{{store}}» بررسی را گذراند. پذیرش سفارش را در پنل شریک روشن کنید", tg: "«{{store}}» аз санҷиш гузашт. Қабули фармоишҳоро дар кабинети шарик фаъол кунед", tr: "{{store}} incelemeyi geçti. Sipariş almayı iş ortağı panelinden açın" },
  },
  venue_document_rejected: {
    title: { ru: "Документ не принят", en: "Document not accepted", uz: "Hujjat qabul qilinmadi", fa: "مدرک پذیرفته نشد", tg: "Ҳуҷҷат қабул нашуд", tr: "Belge kabul edilmedi" },
    body: { ru: "{{store}}: новый документ вернули. Причина — в кабинете заведения", en: "{{store}}: the new document was sent back. See why in the venue dashboard", uz: "{{store}}: yangi hujjat qaytarildi. Sababini muassasa kabinetida ko'ring", fa: "{{store}}: مدرک جدید برگردانده شد. دلیل را در پنل رستوران ببینید", tg: "{{store}}: ҳуҷҷати нав баргардонида шуд. Сабабашро дар кабинети муассиса бинед", tr: "{{store}}: yeni belge geri gönderildi. Nedenini mekan panelinde görün" },
  },
  venue_documents_due: {
    title: { ru: "Обновите документы заведения", en: "Renew your venue's documents", uz: "Muassasa hujjatlarini yangilang", fa: "مدارک رستوران را تمدید کنید", tg: "Ҳуҷҷатҳои муассисаро нав кунед", tr: "Mekan belgelerini yenileyin" },
    body: { ru: "{{store}}: срок документа заканчивается. Загрузите новый в кабинете заведения", en: "{{store}}: a document is running out. Upload a new one in the venue dashboard", uz: "{{store}}: hujjat muddati tugayapti. Yangisini muassasa kabinetiga yuklang", fa: "{{store}}: اعتبار یک مدرک رو به پایان است. مدرک جدید را در پنل رستوران بارگذاری کنید", tg: "{{store}}: мӯҳлати ҳуҷҷат ба охир мерасад. Ҳуҷҷати навро дар кабинети муассиса бор кунед", tr: "{{store}}: bir belgenin süresi doluyor. Yenisini mekan paneline yükleyin" },
  },
  venue_changes: {
    title: { ru: "Нужны исправления", en: "Changes needed", uz: "Tuzatishlar kerak", fa: "اصلاحات لازم است", tg: "Ислоҳ лозим аст", tr: "Düzeltme gerekiyor" },
    body: { ru: "Посмотрите замечания к заявке «{{store}}» и отправьте её снова", en: "See the notes on the application for {{store}} and send it again", uz: "«{{store}}» arizasiga izohlarni ko'ring va uni qayta yuboring", fa: "یادداشت‌های درخواست «{{store}}» را ببینید و دوباره ارسال کنید", tg: "Эзоҳҳоро ба аризаи «{{store}}» бинед ва онро аз нав фиристед", tr: "{{store}} başvurusundaki notlara bakın ve yeniden gönderin" },
  },
  venue_rejected: {
    title: { ru: "Заявка отклонена", en: "Application declined", uz: "Ariza rad etildi", fa: "درخواست رد شد", tg: "Ариза рад шуд", tr: "Başvuru reddedildi" },
    body: { ru: "Заявка «{{store}}» не прошла проверку. Причина — в кабинете партнёра", en: "The application for {{store}} didn't pass the check. The reason is in the partner dashboard", uz: "«{{store}}» arizasi tekshiruvdan o'tmadi. Sababi hamkor kabinetida", fa: "درخواست «{{store}}» بررسی را نگذراند. دلیل در پنل شریک است", tg: "Аризаи «{{store}}» аз санҷиш нагузашт. Сабаб дар кабинети шарик аст", tr: "{{store}} başvurusu incelemeyi geçemedi. Nedeni iş ortağı panelinde" },
  },
};
