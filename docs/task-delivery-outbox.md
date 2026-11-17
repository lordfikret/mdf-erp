# Kalıcı görev gönderim kuyruğu

## Kapsam ve garanti sınırı

Görev atama, düzenleme ve yorum e-posta/telefon gönderimleri tarayıcıdan bağımsız sunucu işi olarak işlensin diye eklenmiştir. Son tarih hatırlatmalarının mevcut ayrı sunucu zamanlayıcısı korunur; Cup/GKK/karantina iş akışı kuyrukları bu değişiklikle topluca taşınmaz.

- Görev veya yorum kaydı, mevcut ikon bildirimleri, e-posta atama olayı ve `taskDeliveryOutbox/{taskId--kind--sourceId}` aynı Firestore batch/transaction içinde yazılır. Görev başarıyla kaydolduğunda kalıcı gönderim işi de vardır. Yalnız düzenleme gerçekten değiştiyse ve alıcı varsa iş oluşur.
- Eski hızlı e-posta/push uçları yeni kaynakta `deliveryJobId` gördüğünde aynı sunucu işlemcisini kullanır. Tarayıcı bu istekleri hiç göndermese bile zamanlayıcı bekleyen işi alır. Eski kayıtlar eski yolu kullanır; geçmiş görevler taranıp tekrar mail yağmuru başlatılmaz.
- İşlemci kaynak görevi/olayı, aktörün güncel görev yetkisini, alıcının güncel üyeliğini ve kanal tercihini tekrar denetler. Mailde mevcut e-posta oturumuyla oluşturma şartı korunur; giriş yöntemleri değiştirilmez. Oturumun daha sonra kapanması kuyruktaki işin işlenmesini engellemez. JWT, SMTP şifresi ve cihaz anahtarları kuyrukta saklanmaz.
- Mail işi kaydedilmeden önce mevcut doğrulanmış oturumla `/api/tasks/delivery-permit` üzerinden göreve/olaya/aktöre/alıcı kimliklerine ve adreslerine özel imza alınır. İmza mevcut sunucu bildirim anahtarıyla, ortam bilgisi dahil 7 gün süreli üretilir; anahtar istemciye çıkmaz. Onay alınamazsa görev/yorum başarıyla kaydedilmiş sayılmaz ve gönderim işi oluşmaz; form tekrar denenebilir. Alıcılar işlem sırasında değişirse yorum kaydı da iptal edilir. Alıcının adresi onaydan sonra değişmişse yeni adrese izinsiz mail gönderilmez; kişi ve adresiyle açıklanır. Anahtar değişimi mevcut cihazlar gibi bekleyen mail onaylarını da geçersiz kılacağı için rutin deployda anahtar döndürülmez.
- Her iş için 120 saniyelik transaction kilidi, her mail adresi/cihaz için ayrı teslim defteri vardır. Paralel tetikleme veya tekrar denemede kabul edilen hedef tekrar gönderilmez. Aynı e-posta adresi tekilleştirilir; geçersiz adresler ilgili kişi adı/adresiyle raporlanır ve diğer alıcıları engellemez.
- Uzun listelerde tamamlanan alıcılar ve hedefler kalıcı kontrol noktalarıyla atlanır. Kalan kişiler arasında dönen imleç ve kişi başına sırayla değişen mail/telefon önceliği, yavaş bir kanalın listenin sonunu aç bırakmasını önler. Süre bütçesi nedeniyle kalan işler bir dakika sonra devam eder; bu durum servis hatası gibi saatlik geri çekilmeye sokulmaz. Kesin SMTP bağlantı hatasında aynı çalışma içinde diğer kişiler için tekrar tekrar bağlantı açılmaz.
- SMTP: mesaj gönderilmeden önceki kesin bağlantı/kimlik doğrulama hataları ve kesin geçici 4xx retler yeniden denenebilir. Telefon: açık 429/5xx servis retleri yeniden denenebilir. Sağlayıcının kabul edip etmediği belirsizse veya kabul sonrası veritabanı yazısı kesilirse `unconfirmed` kaydı tekrar gönderilmez. Sonuç `attention` olarak kalır ve insan kontrolü gerekir. SMTP ve Web Push uçtan uca idempotent olmadığı için hem koşulsuz teslim hem mutlak exactly-once garanti edilmez. Sabit Message-ID / push tag ek korumadır; kesin teslim kanıtı değildir.
- Kesin yeniden denemeler 1 dakikadan 1 saate kadar artan aralıklarla 7 güne kadar sürer. Süresi geçen iş `failed` kalır, sessizce silinmez. Normal akışta başarılı iş `complete`, sorunlu/belirsiz sonuç `attention`, geçersiz/silinmiş kaynak `cancelled` olur.

## Okuma maliyeti

Dakikada bir yalnız `nextAttemptAt <= şimdi` tek alanlı sorgusuyla en fazla 20 iş alınır. Tarihçe/görev/yorum koleksiyonları taranmaz. Tamamlanan işlerin `nextAttemptAt` alanı kaldırılır, sonraki taramalara girmez. Boş kuyrukta yalnız sınırlı boş sorgu yapılır. Her iş kaynak ve hedef doğrulaması için ek küçük okumalar ve hedef başına teslim kayıtları kullanır.

## Bildirim tercihi ve cihazlar

Kaydedilmiş kanal seçimleri ve açık/kapalı hesap tercihi değiştirilmez. Tarayıcı izni önceden verilmiş yeni cihaz, aynı hesapla girişte mevcut otomatik abonelik onarımıyla bağlanır; otomatik izin penceresi açılmaz. Başka hesaba geçiş o cihazdaki eski hesabı güvenlik için susturur, eski hesabın genel tercihini kapatmaz.

Eski cihazın kaydı hesabın opt-in bilgisi için tek kanıtsa, geçersiz cihazı temizlemeden önce açık tercih aynı transaction içinde hesapta korunur. Açıkça `false` kaydı asla `true` yapılmaz. Çevrimdışı Kapat talimatı cihazda kalır ve ağ döndüğünde hesap tercihine tekrar iletilir. Tarayıcı/işletim sistemi izni engeller veya temizlerse sistem bunu aşamaz; yeniden izin gerekir.

## Yerel test ve canlıya alma

- Development işler `taskDeliveryOutboxLocal`, production işler `taskDeliveryOutbox` koleksiyonundadır. Canlı zamanlayıcı yerel kuyruğu işlemez. Mevcut SMTP yerel alıcı kısıtı korunur. Otomatik testler mock Firestore, mock SMTP ve mock push kullanır; gerçek personele gönderim yapmaz.
- `node --test tests/task-delivery-queue.test.cjs tests/push-subscription-persistence.test.cjs tests/push-legacy-opt-in.test.cjs` tarayıcısız işleme, paralel tekrar, geçici hata, belirsiz kabul, kabul sonrası kayıt kesintisi, tercih ve cihaz değişimini sınar.
- `node scripts/configure-task-deliveries.cjs` varsayılan olarak yalnız çevrimdışı yapılandırmayı gösterir; hiçbir canlı ayarı değiştirmez.
- Kullanıcının açık deploy onayından sonra: `prepare` zamanlayıcıyı yalnız yeni görev gönderim işi için hazırlar ve PAUSED bırakır; App Hosting kodu deploy edilir; sonra `activate` kimliksiz endpoint'in 401 döndüğünü kontrol edip işi açar. Mevcut günlük hatırlatma/kalite yedeği değiştirilmez.
- Hedef `/api/notifications/task-deliveries`, OIDC audience tam hosted.app URL'si, doğrulanmış hesap `medef-drive@retim-takip.iam.gserviceaccount.com`, sıklık her dakika, saat dilimi `Asia/Famagusta`. Endpoint anonim çağrıda hiçbir kuyruk işlemi yapmaz.
- Kodun localde hazır olması canlı zamanlayıcının aktif olduğu anlamına gelmez. Bu çalışma sırasında deploy, Scheduler prepare/activate, toplu veri taşıma ve gerçek mail/push testi yapılmaz. Firestore/Storage güvenlik kuralları ve giriş yöntemleri değiştirilmez; mevcut doğrudan veritabanı güvenlik modeli bu kapsamda sertleştirilmemiştir.
