import type { CourierDict } from "./ru";

// Draft translation: to be reviewed by a native speaker.
const tr: CourierDict = {
  tabs: { work: "İş", cash: "Nakit", earnings: "Kazanç", profile: "Profil" },
  common: {
    back: "Geri", close: "Kapat", retry: "Tekrar dene", cancel: "İptal", loading: "Yükleniyor…", error: "Bir şeyler ters gitti",
    call: "Ara", route: "Yol tarifi", km: "{{n}} km", min: "dk",
  },
  vehicles: { foot: "Yaya", bike: "Bisiklet", scooter: "Moped / skuter", car: "Otomobil" },
  location: { notifTitle: "Çevrimiçisiniz", notifBody: "Çevrimiçi olduğunuz sürece Shaeen Adolt konumunuzu paylaşır", foregroundOnly: "Konum yalnızca uygulama açıkken paylaşılıyor. Uygulama kapalıyken de müşterilerin sizi görmesi için «Her zaman» iznini verin" },
  work: {
    online: "Çevrimiçi", offline: "Çevrimdışı", goOnline: "Çevrimiçi ol", goOffline: "Çevrimdışı ol",
    offlineHint: "Sipariş almak için çevrimiçi olun", skip: "Geç", offerFor: "Size özel · {{s}} sn", waiting: "Yakındaki siparişler aranıyor…", waitingHint: "Yeni siparişler burada otomatik olarak görünecek",
    offers: "Açık siparişler", accept: "Siparişi al", toStore: "işletmeye", items: "Ürün: {{n}}",
    collect: "Müşteriden alınacak", tip: "bahşiş {{amount}}", earn: "Kazancınız", cashOnHand: "Eldeki nakit", cashLimit: "limit {{amount}}",
    limitReached: "Nakit limiti doldu. Nakit ödemeli yeni siparişler almak için nakdi teslim edin.",
    activeOrder: "Mevcut sipariş", open: "Aç", locationOff: "Konum kapalı: siparişler mesafesiz gösteriliyor",
    pending: "Hesabınız henüz etkinleştirilmedi", pendingHint: "Çevrimiçi olabileceğiniz zaman size haber vereceğiz.",
    storeCourier: "«{{name}}» işletmesinin kuryesi",
  },
  order: {
    calling: "Şimdi sizi arıyoruz: açın, sizi müşteriye bağlayalım. Birbirinizin numarasını görmezsiniz.",
    you: "Siz",
    title: "Sipariş №{{n}}",
    stepStore: "İşletmeye", stepCustomer: "Müşteriye", stepDone: "Teslim edildi",
    arrived: "Vardım", pickedUp: "Siparişi aldım", delivered: "Sipariş teslim edildi", problem: "Teslimatta sorun",
    cooking: "Sipariş hazırlanıyor", ready: "Sipariş hazır, alabilirsiniz", waitHint: "İşletmeye vardığınızı bildirin",
    arrivedAt: "Saat {{time}}'da geldiğinizi bildirdiniz",
    store: "İşletme", customer: "Müşteri", items: "Sipariş içeriği",
    entrance: "giriş {{v}}", floor: "kat {{v}}", flat: "daire {{v}}", intercom: "diafon {{v}}",
    leaveAtDoor: "Kapıya bırak", comment: "Not",
    collect: "Nakit alınacak", changeFrom: "Müşteri {{from}} ile ödüyor: para üstü {{change}}", noChange: "Para üstü yok",
    tipIncluded: "{{amount}} bahşiş dahil",
    confirmTitle: "Sipariş teslim edildi mi?", confirmText: "{{amount}} nakit aldığınızı onaylayın.", confirm: "Evet, aldım",
    failTitle: "Ne oldu?", failText: "Sipariş teslim edilemedi olarak kapatılacak. İşletmeye ve desteğe bildirim gidecek.",
    reasons: { noAnswer: "Müşteri yanıt vermiyor", wrongAddress: "Yanlış adres", refused: "Müşteri reddetti", other: "Diğer" },
    doneTitle: "Tamam!", doneText: "Sipariş №{{n}} teslim edildi. Teşekkürler!", toWork: "Siparişlere",
    failedText: "Sipariş №{{n}} teslim edilemedi olarak kapatıldı.",
  },
  cash: {
    title: "Nakit", toStore: "«{{name}}» işletmesine teslim edin", toPlatform: "Shaeen Adolt ofisine teslim edin",
    hint: "Nakdin teslim alındığını bir çalışan onaylar. Ardından tutar sıfırlanır.",
    open: "Teslim edilecek", onHand: "Şu an elde", limit: "Limit", byOrder: "Siparişlere göre", history: "Daha önce teslim edilen", empty: "Teslim edilmemiş nakit yok",
    order: "Sipariş №{{n}}",
  },
  earnings: {
    available: "İstenebilir: {{amount}}", request: "Ödeme iste", requestTitle: "Hesabınıza ödeme", requestHint: "Shaeen Adolt tutarı {{account}} hesabına gönderir. Gönderildiğinde bildirim alırsınız.", amount: "Tutar", max: "En fazla {{amount}}", send: "İste", requested: "Talep gönderildi", account: "Ödeme bilgileri", accountAdd: "Ödeme bilgisi ekle", accountNeeded: "Transfer almak için ödeme bilgilerinizi ekleyin", requests: "Ödeme talepleri", cancel: "Geri çek", statuses: { requested: "Bekliyor", sending: "Bankaya gönderildi", paid: "Ödendi", failed: "Başarısız", cancelled: "Geri çekildi" }, accountForm: { title: "Ödeme bilgileri", lead: "Shaeen Adolt kazancınızı buraya gönderir. Bu bilgileri yalnızca siz ve Shaeen Adolt yöneticileri görür.", kindBank: "Banka hesabı", kindPhone: "Telefon numarasıyla", holder: "Hesap sahibi, bankadaki gibi", bank: "Banka", bankPhone: "Banka veya cüzdan", account: "Hesap numarası veya IBAN", bankCode: "Banka kodu: BIK, MFO veya SWIFT, gerekirse", phone: "Telefon numarası", phoneHint: "Ülke koduyla, örneğin +998 90 123 45 67", invalid: "Bilgileri kontrol edin: hesap numarası 6-34 harf ve rakamdır", note: "Daha önce istenen ödemeler eski bilgilere gider", save: "Kaydet", saved: "Ödeme bilgileri kaydedildi" },
    bonus: "Prim", owed: "Shaeen Adolt'un size borcu", owedHint: "Henüz ödenmemiş teslimat ücreti, primler ve kartla gelen bahşişler. Ofisten veya havaleyle alabilirsiniz.", methods: { cash: "nakit", transfer: "havale", from_cash: "teslim edilen nakitten" },
    title: "Kazanç", today: "Bugün", week: "7 gün", all: "Toplam", deliveries: "Teslimat", pay: "Teslimat ücreti", tip: "Bahşiş",
    empty: "Tamamlanan teslimatlar burada görünecek", order: "№{{n}} · {{store}}",
  },
  docs: { title: "Belgeler", hint: "Her belgeyi metin okunacak ve hiçbir yeri kesilmeyecek şekilde fotoğraflayın. Yönetici bunları genellikle bir gün içinde kontrol eder.", waiting: "Belgeleriniz inceleniyor. Çevrimiçi olabileceğinizde size haber vereceğiz.", allApproved: "Tüm belgeler onaylandı.", privacy: "Bu fotoğrafları yalnızca Shaeen Adolt yöneticileri görür.", kinds: { id_card: "Kimlik kartı veya pasaport", selfie: "Özçekim", driver_license: "Sürücü belgesi", vehicle_registration: "Araç ruhsatı" }, how: { id_card: "Fotoğraflı ve isimli sayfa", selfie: "Yüzünüz, iyi ışıkta, güneş gözlüğü olmadan", driver_license: "Belgenin ön yüzü", vehicle_registration: "Aracın tescil belgesi" }, statuses: { missing: "Gönderilmedi", pending: "İnceleniyor", approved: "Onaylandı", rejected: "Geri gönderildi", expired: "Süresi doldu" }, until: "{{date}} tarihine kadar geçerli", reason: "Neden: {{reason}}", take: "Fotoğraf çek", retake: "Yeniden çek", choose: "Fotoğraf seç", needed: "Bir belge daha veya yeni bir fotoğraf gerekiyor. Profilinizdeki Belgeler bölümünden gönderin.", renew: "Bir belgenin süresi doldu. Yeni fotoğrafı profilinizdeki Belgeler bölümünden gönderin.", pendingTodo: "Belgelerinizin fotoğraflarını gönderin: işe başlamadan önce kontrol ediyoruz.", pendingReview: "Belgeleriniz inceleniyor. Çevrimiçi olabileceğinizde size haber vereceğiz.", upload: "Belgeleri gönder", open: "Belgeler", someRejected: "Bazıları geri gönderildi: yeniden çekin", someMissing: "Hepsi gönderilmedi" },
  bonus: { peak: "Yoğun saatler: teslimat başına +{{amount}}", weather: "Kötü hava: teslimat başına +{{amount}}", until: "{{time}} saatine kadar", hint: "Prim, geçerli olduğu sürede aldığınız siparişler için geçerlidir.", onOffer: "prim +{{amount}}" },
  profile: {
    zone: "Çalışma bölgesi", zoneHint: "buradaki siparişler önce size sunulur",
    orderFood: "Kendime yemek sipariş et",
    kind: "Tür", kindPlatform: "Shaeen Adolt kuryesi", kindStore: "«{{name}}» işletmesinin kuryesi", vehicle: "Araç",
    language: "Dil", theme: "Görünüm", logout: "Çıkış yap", themes: { registan: "Registan", emerald: "Zümrüt", garnet: "Lal" },
  },
};
export default tr;
