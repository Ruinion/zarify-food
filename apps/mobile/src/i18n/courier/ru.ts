/** Courier section texts, under the `courier.` key. */
const ru = {
  tabs: { work: "Работа", cash: "Наличные", earnings: "Заработок", profile: "Профиль" },
  common: {
    back: "Назад", close: "Закрыть", retry: "Повторить", cancel: "Отмена", loading: "Загрузка…", error: "Что-то пошло не так",
    call: "Позвонить", route: "Маршрут", km: "{{n}} км", min: "мин",
  },
  vehicles: { foot: "Пешком", bike: "Велосипед", scooter: "Мопед / скутер", car: "Автомобиль" },
  location: { notifTitle: "Вы на линии", notifBody: "Zarify передаёт ваше местоположение, пока вы на линии", foregroundOnly: "Местоположение передаётся, только пока приложение открыто. Разрешите доступ «Всегда», чтобы клиенты видели вас и при закрытом приложении" },
  work: {
    online: "На линии", offline: "Не на линии", goOnline: "Выйти на линию", goOffline: "Уйти с линии",
    offlineHint: "Выйдите на линию, чтобы получать заказы", skip: "Пропустить", offerFor: "Для вас · {{s}} с", waiting: "Ищем заказы рядом…", waitingHint: "Новые заказы появятся здесь автоматически",
    offers: "Доступные заказы", accept: "Взять заказ", toStore: "до заведения", items: "Позиций: {{n}}",
    collect: "Получить с клиента", tip: "чаевые {{amount}}", earn: "Ваш доход", cashOnHand: "Наличные на руках", cashLimit: "лимит {{amount}}",
    limitReached: "Лимит наличных исчерпан. Сдайте наличные, чтобы брать новые заказы с оплатой наличными.",
    activeOrder: "Текущий заказ", open: "Открыть", locationOff: "Геолокация выключена: заказы показываются без расстояния",
    pending: "Ваш аккаунт ещё не активирован", pendingHint: "Мы сообщим, когда можно будет выходить на линию.",
    storeCourier: "Курьер заведения «{{name}}»",
  },
  order: {
    you: "Вы",
    title: "Заказ №{{n}}",
    stepStore: "В заведение", stepCustomer: "К клиенту", stepDone: "Доставлено",
    arrived: "Я на месте", pickedUp: "Забрал заказ", delivered: "Заказ передан", problem: "Проблема с доставкой",
    cooking: "Заказ готовится", ready: "Заказ готов, можно забирать", waitHint: "Сообщите заведению, что вы на месте",
    arrivedAt: "Вы отметились в {{time}}",
    store: "Заведение", customer: "Клиент", items: "Состав заказа",
    entrance: "подъезд {{v}}", floor: "этаж {{v}}", flat: "кв. {{v}}", intercom: "домофон {{v}}",
    leaveAtDoor: "Оставить у двери", comment: "Комментарий",
    collect: "Получить наличными", changeFrom: "Клиент платит с {{from}}: сдача {{change}}", noChange: "Без сдачи",
    tipIncluded: "включая чаевые {{amount}}",
    confirmTitle: "Заказ передан?", confirmText: "Подтвердите, что получили {{amount}} наличными.", confirm: "Да, получил",
    failTitle: "Что случилось?", failText: "Заказ будет закрыт как недоставленный. Заведение и поддержка получат уведомление.",
    reasons: { noAnswer: "Клиент не отвечает", wrongAddress: "Неверный адрес", refused: "Клиент отказался", other: "Другое" },
    doneTitle: "Готово!", doneText: "Заказ №{{n}} доставлен. Спасибо!", toWork: "К заказам",
    failedText: "Заказ №{{n}} закрыт как недоставленный.",
  },
  cash: {
    title: "Наличные", toStore: "Сдать в заведение «{{name}}»", toPlatform: "Сдать в офис Zarify",
    hint: "Принятие наличных подтверждает сотрудник. После этого сумма обнулится.",
    open: "К сдаче", onHand: "На руках сейчас", limit: "Лимит", byOrder: "По заказам", history: "Сдано ранее", empty: "Нет несданных наличных",
    order: "Заказ №{{n}}",
  },
  earnings: {
    title: "Заработок", today: "Сегодня", week: "7 дней", all: "Всего", deliveries: "Доставок", pay: "За доставку", tip: "Чаевые",
    empty: "Здесь появятся выполненные доставки", order: "№{{n}} · {{store}}",
  },
  profile: {
    orderFood: "Заказать еду себе",
    kind: "Тип", kindPlatform: "Курьер Zarify", kindStore: "Курьер заведения «{{name}}»", vehicle: "Транспорт",
    language: "Язык", theme: "Оформление", logout: "Выйти", themes: { registan: "Регистан", emerald: "Изумруд", garnet: "Гранат" },
  },
};
export default ru;
export type CourierDict = typeof ru;
