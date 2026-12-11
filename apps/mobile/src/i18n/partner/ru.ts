/** Partner (venue staff) section texts, under the `partner.` key. */
const ru = {
  tabs: { orders: "Заказы", menu: "Стоп-лист", couriers: "Курьеры", profile: "Заведение" },
  common: { call: "Позвонить", cancel: "Отмена", retry: "Повторить", items: "Позиций: {{n}}", minAgo: "{{n}} мин назад" },
  stores: { title: "Выберите заведение", none: "Вы не привязаны ни к одному заведению", noneHint: "Попросите владельца добавить вас в сотрудники." },
  venue: { state: { draft: "Заполните заявку", pending: "Заявка на проверке", changes: "Нужно кое-что исправить", rejected: "Заявка отклонена" }, hint: { draft: "Данные, фото, документы, реквизиты и меню заполняются в кабинете партнёра на сайте. Заказы появятся здесь после одобрения.", pending: "Обычно проверка занимает 1–2 рабочих дня. Мы пришлём уведомление.", changes: "Посмотрите замечания в кабинете партнёра на сайте и отправьте заявку снова.", rejected: "Причина — в кабинете партнёра на сайте. Если вы не согласны, напишите в поддержку." }, open: "Открыть заявку на сайте" },
  orders: {
    noShow: "Клиент не пришёл", noShowTitle: "Клиент не забрал заказ №{{n}}?", noShowText: "Заказ закроется как невыданный, а клиенту это учтётся при оплате наличными.", noShowConfirm: "Да, не пришёл", noShowReason: "Клиент не пришёл за заказом",
    open: "Открыто", closed: "Закрыто", closedHint: "Заведение закрыто: клиенты не могут сделать заказ",
    tabs: { new: "Новые", work: "Готовятся", workShop: "Собираются", ready: "Готовы", done: "История" },
    empty: "Здесь пока пусто", newAlert: "Новый заказ №{{n}}",
    accept: "Принять", reject: "Отклонить", ready: "Готово — вызвать курьера", readyPickup: "Готово к выдаче", readyOwn: "Готово",
    handover: "Выдан клиенту", cancel: "Отменить заказ", assign: "Назначить курьера", reassign: "Курьер: {{name}}",
    courierWaiting: "Ищем курьера", courierOnWay: "Курьер {{name}} едет к вам", courierArrived: "Курьер {{name}} на месте",
    pickup: "Самовывоз", delivery: "Доставка", ownDelivery: "Своя доставка", cash: "Наличные", card: "Карта",
    scheduled: "Ко времени {{time}}", preorders: "Предзаказы: {{n}}", preordersHint: "Появятся в «Новых» со звуком, когда пора готовить. Принять можно и раньше.", releaseAt: "В «Новые» в {{time}}", back: "Назад к заказам", changeFrom: "Сдача с {{amount}}", comment: "Комментарий",
    rejectTitle: "Почему отклоняете?", cancelTitle: "Почему отменяете?",
    reasons: { busy: "Не успеваем приготовить", closing: "Скоро закрываемся", noItems: "Закончились позиции", other: "Другая причина" },
    statuses: { picked_up: "Передан курьеру", delivered: "Выдан", failed_delivery: "Не доставлен", rejected: "Отклонён", cancelled: "Отменён" },
    assignTitle: "Выберите курьера", noCouriers: "У заведения нет своих курьеров", online: "на линии", offline: "не на линии",
    cashOnHand: "на руках {{amount}}",
  },
  menu: {
    hint: "Выключите позицию, если она закончилась: клиенты увидят «Нет в наличии».", search: "Поиск по меню",
    inStock: "В наличии", outOfStock: "Нет в наличии", outCount: "В стоп-листе: {{n}}",
  },
  couriers: {
    hint: "Курьеры заведения сдают вам наличные, полученные от клиентов. Подтвердите сумму, которую получили.",
    platform: "Заказы этого заведения доставляют курьеры Zarify.", none: "У заведения нет своих курьеров",
    online: "На линии", offline: "Не на линии", openCash: "К сдаче: {{amount}}", noCash: "Нет наличных к сдаче",
    accept: "Принять наличные", confirmTitle: "Принять {{amount}}?", confirmText: "Подтвердите, что {{name}} передал вам эту сумму наличными.", confirm: "Да, получил",
    done: "Принято {{amount}} от {{name}}",
  },
  profile: {
    switchStore: "Сменить заведение", today: "Сегодня", orders: "Заказов", revenue: "Выручка", avg: "Средний чек", rating: "Рейтинг",
    balance: "Расчёты с Zarify", owesYou: "Zarify должен вам", youOwe: "Вы должны Zarify", settled: "Расчёты сведены",
    orderFood: "Заказать еду себе", logout: "Выйти",
  },
};
export default ru;
export type PartnerDict = typeof ru;
