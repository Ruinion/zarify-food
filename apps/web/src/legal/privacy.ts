/**
 * The privacy policy shown at /privacy (linked from the store listings and the apps). English and Russian;
 * other languages show the English text. {{operator}} and {{email}} come from the server's settings
 * (LEGAL_OPERATOR, SUPPORT_EMAIL). Change UPDATED when the text changes.
 */
export const UPDATED = "2026-12-28";

export interface PolicySection {
  h: string;
  p?: string[];
  list?: string[];
}
export interface Policy {
  heading: string;
  updated: string;
  intro: string[];
  sections: PolicySection[];
  deleteLink: string;
}

export const POLICY: { en: Policy; ru: Policy } = {
  en: {
    heading: "Shaeen Adolt privacy policy",
    updated: "Last updated: 28 December 2026",
    intro: [
      "Shaeen Adolt is a food and grocery delivery service: the Shaeen Adolt app for customers and couriers, and the website for venues and administrators. It is run by {{operator}} (\"we\"). This policy explains what we collect, why, who we share it with, how long we keep it and how you can delete it.",
      "Questions or requests: {{email}}.",
    ],
    sections: [
      {
        h: "What we collect",
        list: [
          "Account: your phone number, the name you enter, your language and your role (customer, courier, venue staff).",
          "Delivery addresses you save or type at checkout, with their map point, entrance, floor, flat and comments.",
          "Location: when you tap \"use my location\", the app reads your device's position once to fill in the address. Couriers: while you are online, the app sends your position about every 30 seconds or 50 metres, also when the app is in the background (Android shows a notification while it does, iPhone shows the location sign at the top of the screen). It stops when you go offline or sign out.",
          "Orders: what you ordered, from which venue, prices, payment method (cash), tips, promo codes, delivery times, comments, ratings and reviews.",
          "Messages and photos you send in order chats and support chats.",
          "Couriers: photos of the documents you send for checking (ID card or passport, selfie, driving licence, vehicle registration), your vehicle, city, payout details (bank account or phone number for transfers) and your delivery and cash records.",
          "Venues: the business's legal name, tax number, bank details and the documents sent with the application.",
          "Device and technical data: a push notification token, the app's platform (Android or iOS), your IP address and browser or app version in our server logs and sign-in checks.",
        ],
        p: ["We don't collect card numbers: card payment is not available in the app. We don't use advertising or analytics tools, and we don't sell personal data."],
      },
      {
        h: "Why we use it",
        list: [
          "To sign you in with a one-time code and keep your account secure.",
          "To take, prepare and deliver orders: the venue sees what you ordered; the courier sees the address, your name and can call or write to you through the app.",
          "To show customers where their courier is and to offer couriers nearby orders.",
          "To check couriers and venues before they start, pay couriers and venues, and keep accounting records.",
          "To send notifications about your orders and messages.",
          "To answer support requests, prevent fraud and abuse, and fix problems.",
        ],
      },
      {
        h: "Who we share it with",
        list: [
          "The venue and the courier of your order, only what they need for it. A customer sees their courier's name and position during the delivery.",
          "Our administrators, who handle support, checks and payouts.",
          "Service providers that work for us: Selectel (servers and backups, data centres in Russia and Uzbekistan), Prelude (sends sign-in codes by Telegram, WhatsApp, Viber or SMS; it receives your phone number and sign-in signals such as IP address and platform), Twilio (connects calls between customer and courier; it receives both phone numbers), Expo, Google Firebase Cloud Messaging and Apple Push Notification service (deliver notifications), and map providers OpenStreetMap and Yandex (your device loads map pictures from them, and addresses are looked up through our server).",
          "Authorities, when the law requires it.",
        ],
        p: ["Some of these providers are outside your country. They process the data only to provide their service to us."],
      },
      {
        h: "How long we keep it",
        list: [
          "Your account data, addresses and favourites: until you delete your account.",
          "A courier's position: only the latest position is kept on the account; it is erased when the account is deleted.",
          "Orders, payments, payouts and cash records: as long as accounting and tax law requires, usually up to 5 years, also after the account is deleted, but without your name, phone number, delivery address or comments.",
          "Server logs and sign-in records: for a limited time, for security and fraud prevention.",
          "Backups are overwritten within 30 days.",
        ],
      },
      {
        h: "Deleting your account",
        p: [
          "In the app: open Profile and tap Delete account. On the web: the account deletion page (link below), where you confirm your phone number with a code. We delete your phone number, name, addresses, favourites, notification tokens, messages and photos, courier documents and payout details at once. Records we must keep for accounting stay as described above, without anything that identifies you.",
          "If you have an order in progress, money in hand as a courier, or own a venue, finish or settle that first, or write to {{email}} and we will help.",
        ],
      },
      {
        h: "Your choices and rights",
        list: [
          "You can see and change your name, language and addresses in the app.",
          "You can turn off location access or notifications in your phone's settings; some features (address by location, courier work) then won't work.",
          "You can ask us for a copy of your data, to correct it or to delete it by writing to {{email}}. We answer within 30 days.",
        ],
      },
      {
        h: "Security",
        p: ["Connections to our servers are encrypted (HTTPS). Sign-in codes are stored only as hashes, document photos are private files available only to administrators through short-lived links, and access to the servers is limited to the people who run them."],
      },
      {
        h: "Children",
        p: ["Shaeen Adolt is not meant for children under 16, and couriers must be adults. We don't knowingly collect data from children; if you think a child has given us data, write to us and we will delete it."],
      },
      {
        h: "Changes",
        p: ["When this policy changes we update the date above, and for important changes we tell you in the app."],
      },
      {
        h: "Contact",
        p: ["{{operator}}. Email: {{email}}."],
      },
    ],
    deleteLink: "Delete your account",
  },
  ru: {
    heading: "Политика конфиденциальности Shaeen Adolt",
    updated: "Обновлено: 28 декабря 2026 г.",
    intro: [
      "Shaeen Adolt — сервис доставки еды и продуктов: приложение Shaeen Adolt для клиентов и курьеров и сайт для заведений и администраторов. Сервисом управляет {{operator}} («мы»). Здесь написано, какие данные мы собираем, зачем, кому передаём, сколько храним и как их удалить.",
      "Вопросы и запросы: {{email}}.",
    ],
    sections: [
      {
        h: "Что мы собираем",
        list: [
          "Аккаунт: номер телефона, имя, которое вы указали, язык и роль (клиент, курьер, сотрудник заведения).",
          "Адреса доставки, которые вы сохраняете или вводите при заказе, с точкой на карте, подъездом, этажом, квартирой и комментарием.",
          "Местоположение: когда вы нажимаете «моё местоположение», приложение один раз читает положение телефона, чтобы заполнить адрес. Курьеры: пока вы на линии, приложение отправляет ваше положение примерно каждые 30 секунд или 50 метров, в том числе в фоне (Android при этом показывает уведомление, а iPhone — значок геопозиции вверху экрана). Отправка прекращается, когда вы уходите с линии или выходите из аккаунта.",
          "Заказы: что заказано, в каком заведении, цены, способ оплаты (наличные), чаевые, промокоды, время доставки, комментарии, оценки и отзывы.",
          "Сообщения и фото в чатах заказов и поддержки.",
          "Курьеры: фото документов для проверки (удостоверение личности или паспорт, селфи, водительское удостоверение, техпаспорт), транспорт, город, реквизиты для выплат (счёт или номер телефона для переводов), записи о доставках и наличных.",
          "Заведения: юридическое название, ИНН, банковские реквизиты и документы из заявки.",
          "Устройство и технические данные: токен push-уведомлений, платформа (Android или iOS), IP-адрес и версия браузера или приложения в журналах сервера и проверках при входе.",
        ],
        p: ["Мы не собираем номера карт: оплата картой в приложении недоступна. Мы не используем рекламные и аналитические инструменты и не продаём персональные данные."],
      },
      {
        h: "Зачем мы их используем",
        list: [
          "Чтобы вы входили по одноразовому коду и аккаунт был защищён.",
          "Чтобы принять, приготовить и доставить заказ: заведение видит состав заказа, курьер — адрес, ваше имя и может позвонить или написать вам через приложение.",
          "Чтобы показывать клиенту, где курьер, а курьерам — заказы рядом.",
          "Чтобы проверять курьеров и заведения перед началом работы, делать выплаты и вести учёт.",
          "Чтобы присылать уведомления о заказах и сообщениях.",
          "Чтобы отвечать в поддержке, предотвращать мошенничество и исправлять ошибки.",
        ],
      },
      {
        h: "Кому мы их передаём",
        list: [
          "Заведению и курьеру вашего заказа — только то, что нужно для него. Клиент видит имя курьера и где он во время доставки.",
          "Нашим администраторам, которые ведут поддержку, проверки и выплаты.",
          "Поставщикам услуг, которые работают на нас: Selectel (серверы и резервные копии, дата-центры в России и Узбекистане), Prelude (отправляет коды входа через Telegram, WhatsApp, Viber или SMS; получает номер телефона и сигналы входа, например IP-адрес и платформу), Twilio (соединяет звонки клиента и курьера; получает оба номера), Expo, Google Firebase Cloud Messaging и Apple Push Notification service (доставляют уведомления), картографические сервисы OpenStreetMap и Яндекс (телефон загружает у них изображения карты, а адреса ищутся через наш сервер).",
          "Государственным органам, когда этого требует закон.",
        ],
        p: ["Некоторые из этих поставщиков находятся за пределами вашей страны. Они обрабатывают данные только для того, чтобы оказывать нам свою услугу."],
      },
      {
        h: "Сколько мы храним данные",
        list: [
          "Данные аккаунта, адреса и избранное — пока вы не удалите аккаунт.",
          "Местоположение курьера — хранится только последнее положение; оно стирается при удалении аккаунта.",
          "Заказы, платежи, выплаты и записи о наличных — столько, сколько требует закон о бухгалтерском учёте и налогах, обычно до 5 лет, в том числе после удаления аккаунта, но без вашего имени, телефона, адреса доставки и комментариев.",
          "Журналы сервера и записи о входе — ограниченное время, для безопасности и защиты от мошенничества.",
          "Резервные копии перезаписываются в течение 30 дней.",
        ],
      },
      {
        h: "Удаление аккаунта",
        p: [
          "В приложении: откройте Профиль и нажмите «Удалить аккаунт». На сайте: страница удаления аккаунта (ссылка ниже), где вы подтверждаете номер кодом. Мы сразу удаляем номер телефона, имя, адреса, избранное, токены уведомлений, сообщения и фото, документы и реквизиты курьера. Записи, которые мы обязаны хранить для учёта, остаются, как описано выше, без данных, по которым вас можно узнать.",
          "Если у вас есть незавершённый заказ, наличные на руках (для курьеров) или вы владелец заведения, сначала завершите или закройте это, либо напишите на {{email}}, и мы поможем.",
        ],
      },
      {
        h: "Ваши возможности и права",
        list: [
          "Имя, язык и адреса можно посмотреть и изменить в приложении.",
          "Доступ к местоположению и уведомления можно выключить в настройках телефона; часть функций (адрес по местоположению, работа курьера) тогда не будет работать.",
          "Можно запросить копию своих данных, их исправление или удаление, написав на {{email}}. Мы отвечаем в течение 30 дней.",
        ],
      },
      {
        h: "Безопасность",
        p: ["Соединение с нашими серверами зашифровано (HTTPS). Коды входа хранятся только в виде хэшей, фото документов — закрытые файлы, доступные только администраторам по временным ссылкам, доступ к серверам есть только у тех, кто их обслуживает."],
      },
      {
        h: "Дети",
        p: ["Shaeen Adolt не предназначен для детей младше 16 лет, курьеры должны быть совершеннолетними. Мы сознательно не собираем данные детей; если вы считаете, что ребёнок передал нам данные, напишите нам, и мы их удалим."],
      },
      {
        h: "Изменения",
        p: ["Когда политика меняется, мы обновляем дату выше, а о важных изменениях сообщаем в приложении."],
      },
      {
        h: "Контакты",
        p: ["{{operator}}. Эл. почта: {{email}}."],
      },
    ],
    deleteLink: "Удалить аккаунт",
  },
};
