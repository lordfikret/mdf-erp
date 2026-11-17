# Görev anketleri, mesai e-postaları ve cihaz bildirimleri

## Görev anketi

- Yeni görev oluştururken **Anket ekle** seçilerek 2–10 seçenekli bir anket görevle aynı atomik kayıt içinde eklenebilir. Görev bilgileri içindeki Anketler alanından da ekleme yapılır. Görev başına en fazla 10 anket vardır.
- Yalnızca görev sahibi ve `manage_task_polls` yetkisi olan kişi anket ekler/açar/kapatır/kaldırır. `vote_task_polls` yetkili görev katılımcısı tek oy kullanır ve oyunu değiştirebilir.
- Görevi Düzenle ekranından anket kaldırılabilir. Bu işlem anketi gizleyip kapatır; soru, seçenekler ve oy belgeleri silinmez. Oy verme, oy değiştirme ve kaldırma da kişi/tarih bilgisiyle işlem geçmişine yazılır. Kaldırılan anket yeniden oylamaya açılamaz. Görev başına 10 anket sınırı kaldırılan geçmiş anketleri de içerir.
- Oy, önceki oy ve sayaçlar transaction içinde birlikte güncellenir. Aynı oy tekrarı sayacı artırmaz. Başkalarının oy belgeleri indirilmez.
- Eski görev yönetimi izinlerinin uyumluluk varsayılanları korunur. Kişisel açık ret üstün gelir; görevle ilgisi olmayan Admin bile o görevin anketini değiştiremez.

## Mesai bildirimleri

- Bildirim Ayarları → Mesailer → Mesai onay/red sonucu: ikon, telefon ve e-posta ayrı ayrı seçilir.
- Yeni bildirim türü varsayılan kapalıdır; mevcut kullanıcı tercihleri hiçbir geçişle değiştirilmez.
- Talep sahibi ve kararı verilen satırlardaki ERP hesabı olan personel hedeflenir. Hesapsız personel yalnızca açık onaylı hesap eşleştirmesi varsa kişisel bildirim alır; ada göre eşleştirme yapılmaz.
- Personelin bildirimi başka personellerin adlarını veya saatlerini içermez. Kendi kaydını Mesailerim üzerinden açar. Yetkili talep sahibi ayrıntıya gider.
- Onay ve bildirim olayı aynı transaction içinde kaydolur. Mevcut gönderim kuyruğu 30 dakika boyunca çevrimiçi/odak olaylarında tekrar dener; alıcı cihazının açık oturumda olması gerekmez. Bu istemci kuyruğu, gönderen onaydan hemen sonra tamamen çevrimdışı kalırsa sınırsız süre teslim garantisi sağlamaz.

## Rapor e-postası

- Mesai onayı kaydedildikten sonra otomatik rapor için ayrıca kimliği doğrulanmış `/api/overtime/email/automatic` isteği yapılır. Telefon bildirimi izni, tarayıcının bildirim kapasitesi veya bildirim olayının oluşması bu isteğin ön koşulu değildir. Sunucu güncel yetkileri, kayıtlı kararları ve son onay geçmişinin revizyonunu yeniden doğrular; istemciden gelen satır/adres verileriyle rapor üretmez.
- Talep detayında otomatik mail durumu gösterilir ve tekrar açıldığında yalnız ilgili teslimat kaydı okunur. Gönderim sürüyorsa en fazla beş sınırlı durum kontrolü yapılır. Başlamayan veya SMTP öncesi hazırlıkta başarısız olan gönderim, onay/gönderim yetkisiyle yeniden denenebilir. `sending`/`unconfirmed` kayıtlarında otomatik tekrar yoktur; SMTP kabulü kesin teslimat anlamına gelmez. Ağ hatası, onay hatası olarak gösterilmez ve tekrar onay istenmez.
- Doğrudan gönderim ve mevcut bildirim yolu aynı `auto-{talepId}` anahtarını paylaşır. Yerel test ayrı `local-auto-` anahtarı kullanır. Otomatik mail kapalıysa veya bekleyen satır varsa gönderim yapılmaz. Sunucuya ulaşmadan tarayıcı tamamen kapatılırsa bağımsız zamanlanmış bir iş olmadığı için arka planda teslim garantisi yoktur; talepte gönderilmeyen durum görünür ve güvenli tekrar seçeneği sunulur.
- Mesai Talepleri → Onaylananlar / Raporlar → Rapor e-postası alanında Alıcı ve CC listeleri yönetilir. Toplam 30 adres sınırı vardır; yinelenen adresler kaldırılır.
- Alıcı ve CC ayrı ayrı veya birlikte boş kaydedilebilir; otomatik gönderim tercihi zorla değiştirilmez. İki alan da boşsa PDF/SMTP işlemi başlatılmaz, `no_recipients` durumu gösterilir. Yalnız CC adresiyle de rapor gönderilebilir; yerel test teslimat kısıtlaması aynen korunur.

- `manage_overtime_email`: otomatik gönderimi ve dağıtım adreslerini yönetir. `send_overtime_email`: seçili aylık raporu elle gönderir. Her ikisinde de tüm mesaileri görme izni gerekir. Mevcut SMTP göndericisi kullanılır; parola veya giriş yöntemi değiştirilmez.
- Otomatik gönderim varsayılan kapalıdır. Açıldığında talepte bekleyen satır kalmayınca yalnız onaylı satırlar PDF olarak gönderilir. Tümü reddedilen talep için rapor gönderilmez.
- Elle gönderimde ay, personel ve ad-soyad filtresi sunucuda yeniden uygulanır. En fazla 1.000 satır; fazla olursa eksik rapor gönderilmez. Alıcı/CC ayar sürümü değişmişse eski onayla yeni adreslere gönderilmez.
- SMTP sonucu belirsizse tekrar gönderip çift e-posta riski alınmaz; teslimat `unconfirmed` olarak saklanır. Başarılı gönderimler teslimat kaydıyla tekilleştirilir. SMTP kabulü, alıcının gelen kutusuna kesin ulaşım garantisi değildir.
- Yerelde mevcut SMTP güvenlik filtresi korunur: yalnızca tanımlı test adresine gerçek gönderim yapılabilir. Geliştirme testleri SMTP'yi taklit eder ve canlı personele e-posta göndermez.
- Mesai e-postası bağlantıları `https://medeferp.com` alan adını kullanır. Yerel testte Alıcı/CC başlıkları yapılandırılmış adresleri gösterir; SMTP zarfı yalnız test adresine teslim eder. Konu ve metin YEREL TEST olarak işaretlenir; yerel gönderim anahtarı canlı otomatik rapor anahtarından ayrıdır.
- E-posta PDF'sinde giriş ekranı logosu sol üstte, gömülü Türkçe Noto Sans fontu, hafta içi/sonu ve toplam süre özeti bulunur. Personel listeleri A4 yatay hazırlanır; açıklamalar kesilmeden devam sayfalarına aktarılır.

## Personel grupları ve çalışma saatleri

- Mesai personel dizini Hat/Departman (`department`), Kısım (`section`) ve Görev (`job`) alanlarını saklar. Kısım eski kayıtlarda boş kabul edilir; personel düzenleme/import eski mesai anlık görüntülerini değiştirmez. Kısım, mevcut kişi revizyon korumalarına da dahildir. Boş personel şablonu dört sütunludur; eski Birim/Görev dosyaları da kabul edilir.
- Yeni satırlar iş başlangıcı ve iş bitişini saklar. `regularMinutes: 480` alanı ile sekiz saat normal çalışma ve satırdaki mola düşülür; sonuç negatif olmaz. Sabah 08:00-20:00 ve akşam 20:00-08:00, 30 dakika mola ile 210 dakika fazla mesaidir. Alanı olmayan geçmiş satırlar önceki hesapla okunur. Kişisel görünüm, aylık toplamlar, Excel, tarayıcı PDF ve e-posta PDF aynı hesap fonksiyonunu kullanır.
- Yeni talep numaraları, oluşturma gününe göre `overtimeNumberCounters/{YYYYMMDD}` belgesinden kayıtla aynı transaction içinde alınır: `MS-YYYYMMDD-01`. Ağ tekrarı yeni numara tüketmez. Geçmiş talep numaraları ve belge kimlikleri değiştirilmez.
- Talep listesi önce KKTC yerel oluşturulma günü ve hazırlayanın hesap kimliğine göre birleşir. Aynı isimli iki hesap veya kimliği olmayan iki eski kayıt birleştirilmez. Bekleyen, onaylı ve reddedilen talepler aynı günlük listede kalır; içinde bekleyen varsa günlük liste üst grupta görünür. Arama/durum filtresi günlük listeyi seçer, içindeki diğer talepleri düşürmez.
- Tarih sorgusu `createdAt` alanında KKTC yerel gece yarılarıyla, bitiş günü dahil/ertesi gün hariç UTC sınırlarıyla çalışır. Yaz/kış saati korunur. Mevcut 50 kayıtlık sayfalama devam eder; tablo seçimi ek sorgu açmaz. Mesai tarihleri satırda, günlük PDF başlığında ise gerçek mesai tarih aralığı gösterilir.
- Birleşim yalnızca görünüm/rapor içindir. Her talebin onayı, silme yetkisi, revizyonu ve e-postası ayrı kalır. Birleşik tablodaki Talebi Aç düğmesi özgün belgeyi açar; sentetik rapor kimliğiyle değişiklik yapılmaz. Günlük PDF için sayfalamanın tamamı yüklenmelidir.
- PDF indirme ve e-posta ekleri tek `overtime-pdf` düzeninden üretilir. Liste Hat/Departman, Kısım, Ad Soyad sırasındadır. A4 yatay standart sayfada 20 kişi bulunur. Uzun hücreler okunabilirliği korumak için daha erken sayfa bölebilir; uzun not ve farklı onay zamanları kesilmeden açıklama sayfasına aktarılır.
## Cihaz bildirimleri

- Kayıtlı, önceden etkin ve tarayıcı izni verilmiş cihazda kaybolmuş worker/abonelik oturumla otomatik onarılır. Beş dakikalık deneme sınırı ve günlük kayıt yenilemesi korunur.
- Telefon etkinliği kullanıcı belgesinin ayrı `pushDevicePreference` alanında saklanır. Bildirim türleri/kanalları değişmez. İlk geçişte mevcut kayıtlı cihaz eski etkinlik kanıtı sayılır; toplu profil güncellemesi yapılmaz. Site verileri silinince aynı e-posta hesabıyla oturum açıldıktan sonra yalnızca geçerli tarayıcı izni varsa cihaz tekrar kurulur. Sunucuda açıkça kapatılan hesap otomatik onarımla yeniden açılmaz.
- Profil yükleniyor durumu artık çıkış kabul edilmez. Abonelikler yalnızca 90 gün geçti diye silinmez; sağlayıcı 404/410 ile iptal etmişse temizlenir.
- Bir kez etkinleştirilen cihaz, **Bildirimleri kapat** düğmesine basılana kadar çıkıştan ve deploy'dan sonra da açık kalır. Ayrı çıkış-sonrası anahtarı gerekmez. Paylaşılan cihazdan ayrılmadan önce bildirimler açıkça kapatılmalıdır. Başka hesaba geçişte önceki hesabın bağı güvenlik için susturulur/iptal edilir.
- Bilerek kapatılan abonelik otomatik açılmaz. Kapat düğmesi hesabın telefon tercihini de kapatır; diğer cihazlara telefon gönderimi de sunucuda durur. E-posta ve bildirim ikonu etkilenmez. Kapatma isteği sunucuda başarısız olsa bile yerel kapalı tercihi önce saklanır; sunucuya kaydetme tamamlanmadı uyarısı dikkate alınmalıdır.
- Tarayıcı izni silinmiş/engellenmişse, kullanıcı yeniden giriş yapmamışsa, işletim sistemi uygulamayı sınırlandırmışsa veya abonelik sağlayıcı tarafından iptal edilmişse uygulama teslimatı mutlak garanti edemez. Daha önce etkinlik kanıtı olmayan hesapta sırf tarayıcı izni var diye kişisel tercih varsayılmaz. Hesap başına 10 cihaz sınırı korunur.
- Giriş/çıkış yöntemleri, Firebase güvenlik kuralları ve kullanıcıların mevcut bildirim seçimleri değiştirilmemiştir.
