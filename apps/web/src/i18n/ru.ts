import partner from "./partner/ru";

const ru = {
  app: { edit: "Изменить", title: "Zarify — админка", loading: "Загрузка…", retry: "Повторить", save: "Сохранить", cancel: "Отмена", close: "Закрыть", saved: "Сохранено", search: "Поиск", all: "Все", none: "—", yes: "Да", no: "Нет", back: "Назад", language: "Язык" },
  nav: { partners: "Партнёры", dashboard: "Сводка", orders: "Заказы", couriers: "Курьеры", stores: "Заведения", promos: "Промокоды", support: "Поддержка", logout: "Выйти", cities: "Города", users: "Пользователи", audit: "Журнал действий" },
  support: {
    filter: "Показать", filters: { all: "Все", mine: "Мои", unassigned: "Без ответственного" }, noneHere: "Здесь нет разговоров", take: "Взять себе", assignee: "Ответственный", nobody: "Никто", me: "{{name}} (я)",
    replies: "Шаблоны ответов", repliesHint: "Общие для всех администраторов. Нажмите на шаблон под перепиской, чтобы вставить его в ответ.", noReplies: "Шаблонов пока нет", replyTitle: "Название", replyBody: "Текст", addReply: "Добавить шаблон", deleteReply: "Удалить",
    photo: "Фото", attach: "Прикрепить фото",
    title: "Поддержка", empty: "Обращений пока нет", threads: "Обращения", pick: "Выберите обращение слева", reply: "Ответ (Ctrl+Enter, чтобы отправить)", send: "Отправить",
    roles: { customer: "Клиент", courier: "Курьер", staff: "Заведение" },
  },
  login: {
    title: "Вход в Zarify", phone: "Телефон", phoneHint: "В международном формате, например +998901234567",
    getCode: "Получить код", code: "Код из SMS", codeSent: "Код отправлен на {{phone}}", signIn: "Войти", changePhone: "Другой номер",
    notAdmin: "У этого номера нет доступа: войдите как сотрудник заведения или администратор.",
  },
  errors: {
    city_exists: "Город с таким кодом уже есть", city_currency_locked: "В городе уже есть заказы: валюту сменить нельзя", slug_taken: "Такой адрес в ссылке уже занят", partner_required: "Выберите партнёра или создайте нового", city_not_found: "Город не найден", cannot_change_self: "Нельзя заблокировать себя или снять с себя права администратора", store_not_found: "Заведение не найдено",
    category_not_empty: "Сначала удалите или перенесите блюда из категории", category_not_found: "Категория не найдена", item_not_found: "Позиция не найдена", hours_overlap: "Интервалы пересекаются", hours_invalid: "Неверное время (ЧЧ:ММ, начало ≠ конец)", last_owner: "У заведения должен остаться владелец", range_invalid: "Период — не больше 92 дней", not_store_staff: "Вы не сотрудник этого заведения", not_own_delivery_order: "Этот заказ везёт курьер Zarify", courier_not_in_store: "Это не курьер вашего заведения", generic: "Что-то пошло не так", network: "Нет связи с сервером", not_found: "Не найдено", already_exists: "Уже существует",
    invalid_reference: "Неверная ссылка на запись", phone_invalid: "Неверный номер телефона", otp_invalid: "Неверный код",
    otp_expired: "Код устарел, запросите новый", rate_limited: "Слишком много запросов. Попробуйте через несколько минут", otp_daily_limit: "Лимит кодов на сегодня исчерпан. Попробуйте завтра", already_has_role: "У пользователя уже другая роль", no_pending_application: "Нет заявки на проверке", chat_closed: "Чат закрыт", not_an_admin: "Вести поддержку может только администратор", chat_not_found: "Чат не найден", file_too_large: "Файл больше 10 МБ", file_type_not_allowed: "Можно только JPEG, PNG или WebP", file_required: "Выберите файл", otp_too_soon: "Подождите перед повторной отправкой", user_blocked: "Пользователь заблокирован",
    role_not_allowed: "Нет доступа", unauthorized: "Войдите снова", invalid_token: "Войдите снова", validation_error: "Проверьте поля",
    code_invalid: "Код: 3–20 латинских букв и цифр", percent_required: "Укажите процент скидки",
    courier_not_eligible: "Этот курьер не может везти заказ этого заведения", courier_has_active_order: "У курьера уже есть заказ",
    courier_not_active: "Курьер не активен", offer_expired: "Предложение курьеру истекло", courier_cash_limit_reached: "У курьера на руках слишком много наличных",
    invalid_transition: "Сейчас это действие недоступно", order_not_assignable: "Курьера можно менять только до передачи заказа курьеру",
    not_delivery_order: "Это заказ на самовывоз", store_required: "Выберите заведение", order_changed_concurrently: "Заказ изменился, обновите страницу",
    user_has_other_role: "У пользователя другая роль (курьер или админ)", amount_exceeds_balance: "Сумма больше долга",
    no_open_cash: "Нет наличных к сдаче", amount_mismatch: "Сумма не совпадает с долгом курьера", mixed_currencies: "Наличные в разных валютах",
    cash_changed_concurrently: "Данные изменились, обновите страницу",
  },
  status: {
    awaiting_payment: "Ждёт оплаты", placed: "Новый", cooking: "Готовится", ready: "Готов", picked_up: "У курьера",
    delivered: "Доставлен", failed_delivery: "Не доставлен", rejected: "Отклонён", cancelled: "Отменён", active: "Активные",
  },
  dashboard: {
    today: "Сегодня", orders: "Заказов", delivered: "Доставлено", revenue: "Выручка", noOrders: "Сегодня заказов пока нет",
    active: "Заказы в работе", couriersOnline: "Курьеров на линии", couriersPending: "Ждут проверки",
    storesOpen: "Заведений открыто", courierCash: "Наличные у курьеров Zarify", noCash: "Все наличные сданы", open: "Открыть",
  },
  orders: {
    heading: "Заказ № {{n}}", title: "Заказы", searchHint: "Номер, телефон или имя клиента", store: "Заведение", number: "№", created: "Создан", customer: "Клиент",
    courier: "Курьер", total: "Сумма", empty: "Заказов нет", page: "Стр. {{page}} из {{pages}}", prev: "Назад", next: "Дальше",
    delivery: "Доставка", pickup: "Самовывоз", own: "свой курьер", platform: "курьер Zarify", cash: "Наличные", card: "Карта",
    items: "Состав", subtotal: "Товары", deliveryFee: "Доставка", serviceFee: "Сервисный сбор", discount: "Скидка", tip: "Чаевые",
    changeFrom: "Сдача с {{amount}}", promo: "Промокод", comment: "Комментарий", address: "Адрес", scheduled: "Ко времени",
    entrance: "подъезд {{v}}", floor: "этаж {{v}}", flat: "кв. {{v}}", intercom: "домофон {{v}}",
    timeline: "История", ledger: "Расчёты", rating: "Оценка", ratingFood: "Еда", ratingCourier: "Курьер", cancelReason: "Причина отмены",
    actors: { customer: "клиент", store: "заведение", courier: "курьер", admin: "админ", system: "система" },
    cancel: "Отменить заказ", cancelTitle: "Отменить заказ №{{n}}?", reason: "Причина", cancelled: "Заказ отменён",
    assign: "Назначить курьера", reassign: "Сменить курьера", unassign: "Снять курьера", assignTitle: "Курьер для заказа №{{n}}",
    noCandidates: "Нет свободных курьеров на линии", assigned: "Курьер назначен", unassigned: "Курьер снят", noCourier: "Не назначен",
  },
  parties: { customer: "Клиент", store: "Заведение", courier: "Курьер", platform: "Zarify" },
  reasons: {
    cash_collected: "Наличные у курьера", platform_fees: "Доставка и сбор Zarify", store_payout: "К выплате заведению",
    commission: "Комиссия Zarify", courier_pay: "Оплата курьеру", tip: "Чаевые", payout_paid: "Выплата заведению", store_payment_received: "Оплата от заведения",
  },
  couriers: {
    approved: "Курьер одобрен", title: "Курьеры", add: "Добавить курьера", edit: "Курьер", name: "Имя", phone: "Телефон", kind: "Тип", platform: "Zarify", store: "Свой у заведения",
    city: "Город", cityHint: "Заказы предлагаются только в этом городе", anyCity: "Любой город",
    storeLabel: "Заведение", status: "Статус", statuses: { pending: "На проверке", active: "Активен", blocked: "Заблокирован" },
    vehicles: { foot: "Пешком", bike: "Велосипед", scooter: "Мопед / скутер", car: "Автомобиль" }, vehicle: "Транспорт", cashLimit: "Лимит наличных", online: "На линии", offline: "Не на линии", cash: "Наличные", activeOrders: "Заказы",
    approve: "Одобрить", block: "Заблокировать", unblock: "Разблокировать", handIn: "Принять наличные", noCash: "—",
    handInTitle: "Принять {{amount}} от {{name}}?", handInText: "Подтвердите, что курьер сдал всю эту сумму наличными. Заказов: {{n}}.",
    handInDone: "Принято {{amount}}", onlyPlatform: "Наличные своих курьеров принимает заведение.", empty: "Курьеров нет",
    filter: { all: "Все", pending: "На проверке", platform: "Zarify", store: "Заведений" },
  },
  stores: {
    title: "Заведения", name: "Название", type: { restaurant: "Ресторан", shop: "Магазин" }, open: "Открыто", closed: "Закрыто",
    deliveryMode: "Доставка", modes: { platform: "Курьеры Zarify", own: "Свои курьеры" }, fallback: "Если своих нет — звать курьеров Zarify",
    minOrder: "Мин. заказ", commission: "Комиссия, %", rating: "Рейтинг", staff: "Сотрудники", couriers: "Свои курьеры", balance: "Расчёт",
    owesStore: "Zarify должен заведению", storeOwes: "Заведение должно Zarify", settled: "Расчёт закрыт",
    settings: "Настройки", addStaff: "Добавить сотрудника", roles: { owner: "Владелец", manager: "Менеджер", cashier: "Кассир" }, role: "Роль",
    remove: "Убрать", removeConfirm: "Убрать {{name}} из сотрудников?", noStaff: "Сотрудников нет",
    payment: "Записать платёж", paymentTo: "Zarify выплатил заведению", paymentFrom: "Заведение заплатило Zarify", amount: "Сумма",
    paymentDone: "Платёж записан", ledger: "Движения по расчёту", noLedger: "Движений нет", date: "Дата", order: "Заказ", reason: "Основание",
    address: "Адрес", empty: "Заведений нет",
    add: "Новое заведение", created: "Заведение создано. Оно закрыто, пока сотрудники не заполнят меню и не откроют его", slug: "Адрес в ссылке", slugHint: "Латиница, цифры и дефисы, например plov-house", city: "Город", partner: "Партнёр (юрлицо)", newPartner: "+ Новый партнёр", partnerName: "Название партнёра", partnerNameHint: "Пусто — как у заведения", kind: "Тип", cuisine: "Кухня или категория", create: "Создать", ownerHint: "Владелец сможет сразу войти в кабинет заведения по этому номеру. Можно добавить позже.", ownerPhone: "Телефон владельца", ownerName: "Имя владельца", profile: "Карточка заведения", promoText: "Акция", promoTextHint: "Короткий текст на карточке, например «Плов в подарок от 300 000»", image: "Фото", priceLevel: "Уровень цен", discount: "Скидка на меню, %", discountHint: "0 — без скидки", freeDelivery: "Бесплатная доставка", halal: "Халяль", halalCertUntil: "Сертификат халяль действует до", halalCertHint: "Необязательно", halalUntil: "Халяль, сертификат до {{date}}", noImage: "Нет фото: клиенты увидят заглушку",
  },
  promos: {
    title: "Промокоды", add: "Новый промокод", code: "Код", codeHint: "3–20 латинских букв и цифр", name: "Название (рус.)",
    nameEn: "Название (англ.)", nameUz: "Название (узб.)", nameFa: "Название (фарси)",
    kind: "Тип", kinds: { percent: "Скидка %", free_delivery: "Бесплатная доставка" }, percent: "Скидка, %", maxDiscount: "Макс. скидка",
    maxDiscountHint: "0 — без ограничения; в валюте заказа", weekday: "День недели", anyDay: "Любой день", active: "Активен", empty: "Промокодов нет", created: "Промокод создан",
  },
  cities: { courierBasePay: "Курьеру за доставку", courierPerKm: "Курьеру за каждый км", courierPayHint: "Курьерам Zarify; своим курьерам платит заведение", courierShort: "курьеру {{base}} + {{perKm}}/км", tariff: "Тариф доставки", tariffShort: "{{base}} до {{km}} км, далее {{perKm}}/км", freeFromShort: "бесплатно от {{amount}}", neverFree: "без бесплатной доставки", serviceShort: "сервисный сбор {{amount}}", noTariff: "Тариф не задан", tariffHint: "В валюте города. Цена доставки = базовая цена + цена за каждый км сверх включённых.", baseFee: "Базовая цена", includedKm: "Включено км", perKm: "За каждый следующий км", serviceFee: "Сервисный сбор", serviceFeeHint: "С каждого заказа с доставкой", freeFrom: "Бесплатная доставка от суммы", freeFromHint: "0 — не делать доставку бесплатной по сумме заказа", title: "Города", add: "Новый город", edit: "Изменить город", empty: "Городов нет", name: "Название", id: "Код города", "idHint": "Латиница, например tashkent; потом не меняется", currency: "Валюта", "currencyHint": "Нельзя сменить, если в городе уже были заказы", timezone: "Часовой пояс", "timezoneHint": "IANA, например Asia/Tashkent или Europe/Moscow", "phoneCode": "Код телефона", lat: "Широта", lng: "Долгота", stores: "Заведений", active: "Работает", inactive: "выключен", hint: "Выключенный город не показывается клиентам; его заведения и заказы сохраняются." },
  partners: { title: "Партнёры", add: "Новый партнёр", edit: "Партнёр", searchHint: "Партнёр или заведение", empty: "Партнёров нет", name: "Название", type: "Тип", commission: "Комиссия, %", commissionHint: "Для всех заведений партнёра, со следующего заказа", venues: "Заведения", noVenues: "Заведений пока нет", hint: "Партнёр — компания, с которой Zarify ведёт расчёты. У одного партнёра может быть несколько заведений с общей комиссией." },
  users: { title: "Пользователи", "searchHint": "Телефон или имя", role: "Роль", roles: { customer: "Клиент", courier: "Курьер", store_staff: "Сотрудник заведения", admin: "Администратор" }, "onlyBlocked": "Только заблокированные", empty: "Никого не нашли", name: "Имя", phone: "Телефон", orders: "Заказов", since: "С нами с", blocked: "Заблокирован", "blockConfirm": "Заблокировать {{name}}? Пользователь не сможет войти и делать заказы." },
  audit: { title: "Журнал действий", hint: "Все изменения, сделанные администраторами. Хранится без срока.", empty: "Записей пока нет", when: "Когда", who: "Кто", what: "Что сделано", details: "Подробнее", hide: "Скрыть", other: "Другое действие: {{action}}", actions: { "POST /admin/cities": "Добавлен город", "PATCH /admin/cities/:id": "Изменён город", "POST /admin/partners": "Добавлен партнёр", "PATCH /admin/partners/:id": "Изменён партнёр", "POST /admin/stores": "Создано заведение", "PATCH /admin/stores/:id": "Изменены настройки заведения", "PATCH /admin/stores/:id/profile": "Изменена карточка заведения", "POST /admin/stores/:storeId/staff": "Добавлен сотрудник заведения", "DELETE /admin/stores/:storeId/staff/:userId": "Удалён сотрудник заведения", "POST /admin/stores/:storeId/settlements": "Записан платёж заведению или от него", "POST /admin/orders/:id/cancel": "Отменён заказ", "POST /admin/orders/:id/assign": "Назначен курьер на заказ", "POST /admin/couriers": "Добавлен курьер", "PATCH /admin/couriers/:userId": "Изменён курьер", "POST /admin/couriers/:courierId/hand-in": "Принята наличность от курьера", "POST /admin/promos": "Создан промокод", "PATCH /admin/promos/:code": "Изменён промокод", "PATCH /admin/users/:id": "Изменён пользователь" } },
  weekdays: ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"],
  partner,
};
export default ru;

type Widen<T> = { [K in keyof T]: T[K] extends string ? string : T[K] extends readonly string[] ? string[] : Widen<T[K]> };
export type Dict = Widen<typeof ru>;
export type PartnerDict = Widen<typeof partner>;
