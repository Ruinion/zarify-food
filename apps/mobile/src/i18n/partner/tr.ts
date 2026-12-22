import type { PartnerDict } from "./ru";

// Draft translation: to be reviewed by a native speaker.
const tr: PartnerDict = {
  tabs: { orders: "Siparişler", menu: "Stok dışı", couriers: "Kuryeler", profile: "İşletme" },
  common: { call: "Ara", cancel: "İptal", retry: "Tekrar dene", items: "Ürün: {{n}}", minAgo: "{{n}} dk önce" },
  stores: { title: "İşletme seçin", none: "Hiçbir işletmeye bağlı değilsiniz", noneHint: "Sahibinden sizi çalışan olarak eklemesini isteyin." },
  venue: { state: { draft: "Başvuruyu doldurun", pending: "Başvuru inceleniyor", changes: "Birkaç şeyin düzeltilmesi gerekiyor", rejected: "Başvuru reddedildi" }, hint: { draft: "Bilgiler, fotoğraflar, belgeler, banka bilgileri ve menü web sitesindeki iş ortağı panelinde doldurulur. Siparişler onaydan sonra burada görünür.", pending: "İnceleme genellikle 1–2 iş günü sürer. Size bildirim göndereceğiz.", changes: "Notları web sitesindeki iş ortağı panelinde görün ve başvuruyu yeniden gönderin.", rejected: "Nedeni web sitesindeki iş ortağı panelinde. Katılmıyorsanız desteğe yazın." }, open: "Başvuruyu web sitesinde aç" },
  orders: {
    customer: "Müşteri",
    docsSoon: "Mekan belgelerinin bazılarının süresi yakında doluyor ({{n}}). Yenilerini web'deki mekan paneline yükleyin: incelenirken mekan çalışmaya devam eder.", docsExpired: "Mekan belgelerinin bazılarının süresi doldu ({{n}}). Yenilerini web'deki mekan paneline yükleyin: incelenirken mekan çalışmaya devam eder.",
    noShow: "Müşteri gelmedi", noShowTitle: "Sipariş №{{n}} hiç alınmadı mı?", noShowText: "Sipariş teslim edilmedi olarak kapanır ve müşterinin nakit ödemelerinde sayılır.", noShowConfirm: "Evet, gelmedi", noShowReason: "Müşteri siparişi almaya gelmedi",
    open: "Açık", closed: "Kapalı", closedHint: "İşletme kapalı: müşteriler sipariş veremez",
    tabs: { new: "Yeni", work: "Hazırlanıyor", workShop: "Toplanıyor", ready: "Hazır", done: "Geçmiş" },
    empty: "Burası henüz boş", newAlert: "Yeni sipariş №{{n}}",
    accept: "Kabul et", reject: "Reddet", ready: "Hazır, kurye çağır", readyPickup: "Teslime hazır", readyOwn: "Hazır",
    handover: "Müşteriye verildi", cancel: "Siparişi iptal et", assign: "Kurye ata", reassign: "Kurye: {{name}}",
    courierWaiting: "Kurye aranıyor", courierOnWay: "Kurye {{name}} size geliyor", courierArrived: "Kurye {{name}} geldi",
    pickup: "Gel al", delivery: "Teslimat", ownDelivery: "Kendi teslimatı", cash: "Nakit", card: "Kart",
    scheduled: "Saat {{time}} için", preorders: "Ön siparişler: {{n}}", preordersHint: "Hazırlama zamanı gelince sesli olarak «Yeni»de görünür. Daha önce de kabul edilebilir.", releaseAt: "{{time}}'da «Yeni»ye", back: "Siparişlere dön", changeFrom: "{{amount}} için para üstü", comment: "Not",
    rejectTitle: "Neden reddediyorsunuz?", cancelTitle: "Neden iptal ediyorsunuz?",
    reasons: { busy: "Hazırlamaya yetişemiyoruz", closing: "Birazdan kapanıyoruz", noItems: "Ürünler tükendi", other: "Başka bir neden" },
    statuses: { picked_up: "Kuryeye verildi", delivered: "Teslim edildi", failed_delivery: "Teslim edilemedi", rejected: "Reddedildi", cancelled: "İptal edildi" },
    assignTitle: "Kurye seçin", noCouriers: "İşletmenin kendi kuryesi yok", online: "çevrimiçi", offline: "çevrimdışı",
    cashOnHand: "elde {{amount}}",
  },
  menu: {
    hint: "Biten ürünü kapatın: müşteriler «Stokta yok» görür.", search: "Menüde ara",
    inStock: "Stokta", outOfStock: "Stokta yok", outCount: "Stok dışı: {{n}}",
  },
  couriers: {
    hint: "İşletme kuryeleri müşterilerden aldıkları nakdi size teslim eder. Aldığınız tutarı onaylayın.",
    platform: "Bu işletmenin siparişlerini Shaeen Adolt kuryeleri teslim eder.", none: "İşletmenin kendi kuryesi yok",
    online: "Çevrimiçi", offline: "Çevrimdışı", openCash: "Teslim edilecek: {{amount}}", noCash: "Teslim edilecek nakit yok",
    accept: "Nakdi teslim al", confirmTitle: "{{amount}} teslim alınsın mı?", confirmText: "{{name}} bu tutarı size nakit olarak verdiğini onaylayın.", confirm: "Evet, aldım",
    done: "{{name}} kişisinden {{amount}} alındı",
  },
  profile: {
    switchStore: "İşletme değiştir", today: "Bugün", orders: "Sipariş", revenue: "Ciro", avg: "Ortalama sepet", rating: "Puan",
    balance: "Shaeen Adolt ile hesaplaşma", owesYou: "Shaeen Adolt'un size borcu", youOwe: "Shaeen Adolt'a borcunuz", settled: "Hesaplar denk",
    orderFood: "Kendime yemek sipariş et", logout: "Çıkış yap",
  },
};
export default tr;
