import type { PartnerDict } from "../ru";

// Draft translation: to be reviewed by a native speaker.
const partner: PartnerDict = {
  nav: { documents: "Belgeler", application: "Başvuru", orders: "Siparişler", menu: "Menü", hours: "Çalışma saatleri", staff: "Çalışanlar", couriers: "Kuryeler", reports: "Raporlar ve ödemeler" },
  store: { notVerified: "Müşteriler işletmeyi incelemeden sonra görür", choose: "İşletme", open: "Açık", closed: "Kapalı", closedHint: "Müşteriler sipariş veremez", none: "Hiçbir işletmeye bağlı değilsiniz", noneHint: "Sahibinden sizi çalışan olarak eklemesini isteyin." },
  roles: { owner: "Sahip", manager: "Müdür", cashier: "Kasiyer" },
  readOnly: "Değişiklikleri sahip veya müdür yapabilir.",
  orders: {
    customer: "Müşteri", callCustomer: "Ara", calling: "Şimdi telefonunuzu arıyoruz: açın, sizi müşteriye bağlayalım. Birbirinizin numarasını görmezsiniz.",
    noShow: "Müşteri gelmedi", noShowConfirm: "Müşteri №{{n}} siparişini hiç almadı mı? Sipariş teslim edilmedi olarak kapanacak.", noShowReason: "Müşteri siparişi almaya gelmedi",
    columns: { new: "Yeni", work: "Hazırlanıyor", workShop: "Toplanıyor", ready: "Hazır" }, history: "Geçmiş", preorders: "Ön siparişler", preordersHint: "Belirli saate siparişler. Hazırlama zamanı gelince kendiliğinden sesli olarak «Yeni»de görünürler; daha önce de kabul edilebilir.", releaseAt: "{{time}}'da «Yeni»ye", board: "Güncel",
    empty: "Boş", newAlert: "Yeni sipariş №{{n}}", soundOn: "Ses açık", soundOff: "Sesi aç",
    accept: "Kabul et", reject: "Reddet", ready: "Hazır, kurye çağır", readyPickup: "Teslime hazır", readyOwn: "Hazır",
    handover: "Müşteriye verildi", cancel: "İptal et", assign: "Kurye ata", reassign: "Kurye: {{name}}",
    courierWaiting: "Kurye aranıyor", courierOnWay: "Kurye {{name}} yolda", courierArrived: "Kurye {{name}} geldi",
    pickup: "Gel al", delivery: "Teslimat", ownDelivery: "Kendi kuryesi", cash: "Nakit", changeFrom: "{{amount}} için para üstü",
    scheduled: "Saat: {{time}}", rejectTitle: "Sipariş №{{n}} neden reddediliyor?", cancelTitle: "Sipariş №{{n}} neden iptal ediliyor?",
    reasons: { busy: "Hazırlamaya yetişemiyoruz", closing: "Birazdan kapanıyoruz", noItems: "Malzeme bitti", other: "Başka bir neden" },
    assignTitle: "Sipariş №{{n}} için kurye", noCouriers: "İşletmenin kendi kuryesi yok", online: "Çevrimiçi", offline: "Çevrimdışı",
    cashOnHand: "Elde: {{amount}}",
  },
  menu: {
    options: { title: "Boyutlar ve ekstralar", edit: "Ekstralar", hint: "Yemek için seçimler: boyut, ekstralar, sos. Seçeneğin fiyatı yemeğin fiyatına eklenir. Adları her dilde doldurun; çeviri yoksa Rusçası gösterilir.", group: "Grup adı", option: "Seçenek", price: "ek ücret", min: "En az", max: "En fazla", addGroup: "Grup", addOption: "Seçenek", removeGroup: "Grubu sil", removeOption: "Seçeneği sil", empty: "Henüz ekstra yok. Bir grup ekleyin: örneğin porsiyon boyutu veya ekstralar.", nameRequired: "Tüm adları Rusça doldurun: çeviri olmadığında bunlar gösterilir.", weightNote: "Tartıyla satılan ürünlerde ekstra olmaz: kaydedince silinir.", rule: { exactly: "Zorunlu, seçim: {{n}}", upTo: "İsteğe bağlı, en fazla {{n}}", range: "{{min}} ile {{max}} arası seçim" } },
    addCategory: "Yeni kategori", category: "Kategori", renameCategory: "Yeniden adlandır", deleteCategory: "Kategoriyi sil",
    deleteCategoryConfirm: "«{{name}}» kategorisi silinsin mi?", emptyCategory: "Kategoride yemek yok",
    addItem: "Ekle", newItem: "Yeni ürün", editItem: "Ürün", deleteItem: "Ürünü sil", deleteItemConfirm: "«{{name}}» menüden silinsin mi?",
    name: "Ad", description: "Açıklama", weight: "Ağırlık veya hacim", weightHint: "Örneğin: 450 g, 0,5 l", price: "Fiyat", unit: "Satış şekli",
    units: { pcs: "adet", kg: "tartıyla (kg fiyatı)" }, image: "Fotoğraf", upload: "Fotoğraf yükle", uploading: "Yükleniyor…", imageHint: "10 MB'a kadar JPEG, PNG veya WebP yükleyin ya da https://… bağlantısı yapıştırın",
    emoji: "Emoji", available: "Stokta", inStock: "Var", outOfStock: "Yok", moveUp: "Yukarı", moveDown: "Aşağı", search: "Menüde ara",
    required: "zorunlu", optional: "isteğe bağlı", empty: "Menü boş: bir kategori ekleyin",
    saved: "Kaydedildi", deleted: "Silindi",
  },
  hours: {
    title: "Çalışma saatleri", alwaysOpen: "7/24 açık", hint: "Yerel saat ({{tz}}). Bu saatler dışında müşteriler sipariş veremez. Mola, aynı gün içinde iki aralık demektir.",
    days: { mon: "Pazartesi", tue: "Salı", wed: "Çarşamba", thu: "Perşembe", fri: "Cuma", sat: "Cumartesi", sun: "Pazar" },
    opens: "{{day}}, {{n}}. aralık, başlangıç", closes: "{{day}}, {{n}}. aralık, bitiş", removeInterval: "Aralığı kaldır",
    closed: "Kapalı", addInterval: "+ aralık", copyToAll: "Tüm günler pazartesi gibi", fridayBreak: "Cuma namazı molası 12:30–13:30", saved: "Çalışma saatleri kaydedildi",
  },
  staff: { invited: "Davet gönderildi", waiting: "davete henüz yanıt vermedi", withdraw: "Geri çek", inviteHint: "Shaeen Adolt hesabı olan kişi bir davet alır; uygulamada ya da burada giriş yaparken kabul edince ekibe katılır.", add: "Çalışan ekle", phone: "Telefon", name: "Ad", role: "Rol", remove: "Çıkar", removeConfirm: "{{name}} çalışanlardan çıkarılsın mı?", you: "siz", onlyOwner: "Çalışanları yalnızca sahip ekleyip çıkarabilir.", added: "Çalışan eklendi" },
  couriers: {
    hint: "Kendi kuryeleriniz müşterilerden aldıkları nakdi size teslim eder. Aldığınız tutarı onaylayın.", platform: "Bu işletmenin siparişlerini Shaeen Adolt kuryeleri taşır.",
    none: "İşletmenin kendi kuryesi yok. Shaeen Adolt'tan eklemesini isteyin.", openCash: "Teslim edilecek: {{amount}}", noCash: "Teslim edilecek nakit yok",
    accept: "Nakdi teslim al", confirmTitle: "{{amount}} teslim alınsın mı?", confirmText: "{{name}} bu tutarı size nakit olarak verdiğini onaylayın.", done: "{{name}} kişisinden {{amount}} alındı",
  },
  reports: {
    today: "Bugün", week: "7 gün", month: "30 gün", from: "Başlangıç", to: "Bitiş", orders: "Sipariş", delivered: "Teslim edilen", cancelled: "İptal",
    revenue: "Ciro", commission: "Shaeen Adolt komisyonu (%{{p}})", payout: "Ödenecek", avg: "Ortalama sepet", byDay: "Günlere göre", date: "Tarih",
    topItems: "Popüler", quantity: "Adet", balance: "Shaeen Adolt ile hesap", owesYou: "Shaeen Adolt'un size borcu", youOwe: "Shaeen Adolt'a borcunuz", settled: "Hesap kapandı",
    ledger: "Hareketler", noLedger: "Hareket yok", order: "Sipariş", noData: "Bu dönemde sipariş yok", revenueHint: "Ciro, teslim edilen siparişlerdeki yemeklerin toplamıdır.",
  },
  application: { renewHint: "Bir belgenin süresi dolarken veya içinde bir şey değiştiğinde yenisini yükleyin. İncelenirken eskisi geçerli kalır.", title: "Katılım başvurusu", ownerOnly: "Başvuruyu yalnızca işletme sahibi değiştirebilir.", sentToast: "Başvuru incelemeye gönderildi", state: { draft: "Başvuruyu doldurun", pending: "Başvuru inceleniyor", changes: "Birkaç şeyin düzeltilmesi gerekiyor", approved: "İşletmeniz onaylandı", rejected: "Başvuru reddedildi" }, stateHint: { draft: "Tüm bölümler dolunca başvuruyu gönderin. Müşteriler işletmeyi henüz görmüyor.", pending: "İnceleme genellikle 1–2 iş günü sürer. Bu arada menüye ekleme yapabilirsiniz.", changes: "Notlu maddeleri düzeltin ve başvuruyu yeniden gönderin.", approved: "Müşteriler işletmeyi görüyor. Hazır olduğunuzda sipariş almayı açın.", rejected: "Katılmıyorsanız Shaeen Adolt desteğine yazın." }, fixN: "Notlu madde: {{n}}", send: "İncelemeye gönder", resend: "Yeniden gönder", fillIn: "Doldurulacak: {{list}}", name: "Ad", cuisine: "Mutfak", goods: "Ne satıyorsunuz", address: "Adres", point: "Haritadaki nokta", pointSet: "Nokta seçildi. Düzeltmek için haritayı kaydırın veya girişe tıklayın", pointHint: "Adresi bulun ya da işaret girişte duracak şekilde haritayı kaydırın; kuryeler nereye gideceğini bilsin", pointSearch: "Sokak ve bina no", notFound: "Bir şey bulunamadı, adresi netleştirin", phone: "İşletme telefonu", phoneHint: "Kuryeler ve destek için", cover: "Kapak fotoğrafı", coverHint: "Müşteriler bunu işletme listesinde görür. 10 MB'a kadar JPEG, PNG veya WebP", halal: "Helal", photosHint: "Fotoğraflar işletmenin çalıştığından emin olmamıza yardım eder. Müşteriler bunları görmez.", docsHint: "Metin okunabilsin diye her belgenin tamamını çekin veya tarayın. Bunları yalnızca Shaeen Adolt çalışanları görür.", dateFirst: "Önce geçerlilik tarihini girin", legalNameHint: "Kayıt belgesindeki gibi", taxIdHint: "9–12 hane", bankCodeHint: "IBAN için gerekmez", accountHint: "Shaeen Adolt kazancınızı bu hesaba aktarır", menuCount: "Fiyatlı ürün: {{n}}, en az {{min}} gerekli", menuHint: "Fiyatı ve fotoğrafı olan en az 3 ürün ekleyin. Onaydan sonra da menüye ekleme yapabilirsiniz.", openMenu: "Menüyü aç" },
};
export default partner;
