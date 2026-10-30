# Üretim kayıtları senkronizasyon incelemesi — 29.10.2026

## Birim çarpanı açıklaması / metrik uyumu

Doğrudan Üretim Girişi ekranındaki çarpan bilinçli bir birim dönüşümüdür; kaldırılmadı. Örneğin çarpan 1000 ise `1` (JavaScript sayısı olarak `1.000` da 1) girildiğinde 1000 adet saklanır. Dolum tablosunda gerçek adet girilir; `1.000` binlik gösterimdir ve 1000 adet saklanır, tekrar 1000 ile çarpılmaz. Önceki "1 veya 1000" bulgusu dolum tablosunun kendi grup hesapları arasındaki farklılıkla ilgilidir; doğrudan girişin bilinçli çarpan davranışı bir hata değildir. Çarpan 500 olan makineyle de eşdeğer miktarlar test edilir.

Paketleme makinelerinin etkin tanımlarında B Kalite bulunur; eksikse eklenir. Yeni makine, kopyalama ve düzenleme kaydında bu koşul korunur. Eski `2. Kalite` anahtarları ve çarpanları geçmiş kayıtları bozmamak için yeniden adlandırılmaz; B Kalite olarak gösterilir/eşleştirilir. Mevcut makinelerde okuma sırasında veritabanına otomatik yazım yapılmaz; kalıcı tanım makine kaydedildiğinde güncellenir. Tablo yapılandırması metrik seçeneklerini bağlı ERP bölümündeki makinelerden alır. B Kalite toplamı hesaplanan bir sütundur ve makineye tek kez aktarılır.

## Kodda doğrulanan nedenler ve düzeltmeler

- İş emri yeniden hesaplanırken Firestore belge kimliği hesaba aktarılmıyordu. Belge kimliği, iş emri numarası ve eski numara alanı birlikte değerlendirilir; aynı belge iki kez toplanmaz.
- Dolum ve üretim belgeleri ayrı isteklerle yazılıyordu. Ekleme, Excel aktarımı, düzenleme ve bağlı kayıt silme artık eşli transaction kullanır. Dolum bağlantısı eksikse başarı bildirilmez.
- Dolumun metrik eşleştirmesi tanım sırasına bağlıydı; ikincil alan üretim miktarını alabiliyor, birebir eşleşen değer tekrar dağıtılabiliyordu. Önce ad/anahtar/açık metrik bağlantısı değerlendirilir; yalnız kalan miktar atanır. Belirsiz eşleştirme kayıt yapmadan hata verir. Tablo yapılandırmasında isteğe bağlı Makine Metriği alanı vardır.
- Adet ayracı farklı okunuyordu: bazı dolum toplamlarında `1.000`, `1` sayılıyordu. Giriş, grup toplamı ve paketleme sonuçları aynı sayı ayrıştırıcısını kullanır.
- Paketleme B Kalite ve optik İkincil Üretim ayrı alanlardır. B Kalite hurdaya eklenmez; optik ikincil üretim birincil üretime tekrar eklenmez. Paketleme OK adedinden hurda ikinci kez düşülmez.
- Yeni kayıtlarda metrik tanımları saklanır; sonraki ad/rol değişiklikleri geçmiş miktarları yeniden yorumlamaz. Bu güvence geçmişte tanım görüntüsü saklanmamış kayıtlara geriye dönük uygulanamaz.
- Detaylı rapor kendi sorgu sonucunu saklar. Başka ekranların son kayıt listesini yenilemesi açık raporu değiştirmez. Eski metrik anahtarları da görünür; B Kalite ve İkincil Üretim Excel/yazdırma dahil ayrı gösterilir.
- Düzenleme üretim saatini yeniden yazmaz. İş emri toplam farkları kayıtla aynı transaction içinde uygulanır; revizyon kontrolü eski hesaplamanın yeni toplamı ezmesini engeller. Genel yeniden hesaplama tek bir 500 yazımlık batch sınırına bağlı değildir.
- Kapsül paketleme stok okuması transaction yazımlarından önce yapılır. Tekrarlanan istek aynı kayıt kimliğiyle yeniden üretim eklemez. Dolum ekranında hata sonrası aynı taslak tekrar gönderilirse aynı kimlik korunur.

## Kullanım / sınırlar

- Dolumdan gelen bağlı bir kaydın adetleri Dolum Hattı Verileri ekranından düzenlenir; üretim ekranından bağımsız değişiklik engellenir. Üretim ekranından silme bağlı dolum satırını da siler.
- İş emri toplamı, o iş emrine bağlanan tüm tarihlerin kayıtlarını içerir. Farklı operasyonların üretim toplamı nihai paketli ürün adedi anlamına gelmez.
- İlk inceleme kod ve yerel testlerle sınırlıydı. Daha sonra 260201 iş emrinin 26–29 Ekim tarihli 8 paketleme satırı canlı veriden karşılaştırıldı ve kullanıcı onayıyla aşağıdaki sınırlı düzeltme yapıldı. Diğer eski kayıtlar için toplu bir mutabakat yapılmadı.
- Firestore güvenlik kuralları değiştirilmedi. Tarayıcı/gerçek hesap üzerinden uçtan uca işlem yapılmadı; yerel kaynak, taklit transaction testleri ve TypeScript doğrulaması kullanıldı.
- Kapsül paketleme düzenlemesinde stok miktar farkı artık üretim ve iş emriyle aynı transaction içinde uygulanır. Geçmişte oluşmuş olabilecek stok farkları kendiliğinden düzeltilmez; canlı stok mutabakatı ayrıca gerekir.
- Deploy yapılmadı. Git uzak deposu tanımlı olmadığından değişiklikler yalnız yerel commit ile kaydedilebilir.

## Doğrulama

`npm run typecheck`

`node --test tests/*.test.cjs`

Yeni regresyonlar: metrik sırası, açık bağlantı, belirsizlik, binlik ayraç, B Kalite/hurda ayrımı, ikincil üretim, tanım görüntüsü, iş emri kimliği/tekilleştirme, eşli kaydetme/başarısızlık, idempotence, stok okuma sırası, eşli düzenleme/silme, yetki sınırı ve eşzamanlı yeniden hesaplama.

## Paketleme kapsamı ve ek kayıt kontrolleri

Haftalık raporda 9mm varsayılan kalır. 5.56 ve özel dolum yapılandırmaları ile bölüm/makine tanımlarındaki diğer paketlemeler (kapsül dahil) seçim listesinde keşfedilir. Mevcut isim anahtarları veya canlı belgeler topluca değiştirilmez. Sonradan eklenen paketlemeler tanımları yüklerken listeye alınır.

Rapor hem tarih aralığındaki dolum satırlarını hem doğrudan üretim kayıtlarını okur. Eşi bulunan dolum/üretim belgeleri bir kez sayılır; hata ayrıntısı dolum satırından alınır. Eşsiz doğrudan üretimin miktarları saklanan metrik tanımlarıyla hesaplanır; birim çarpanı tekrar uygulanmaz. Bağlı kayıtlarda miktar uyuşmazlığı veya aralıkta bulunamayan eş varsa uyarı gösterilir. Birden fazla dolum satırı aynı üretime bağlanmışsa rapor hata verir. Kapsamlar önbellekte ayrıdır. Tarih sınırları KKTC yaz/kış saatine göre kurulur. Sorgular aralıkla sınırlıdır; her kaynakta 5000 kayıt sınırı aşılırsa kısmi rapor gösterilmez.

İş emrinde paketlemenin net adedinden hurda tekrar düşülmez. İş emri silme kontrolü belge kimliği, eski iş emri numarası ve dolum bağlantılarını kapsar; kontrol sırasında yeni üretim varsa revizyon kontrolü silmeyi durdurur. Aynı üretim kayıt kimliği farklı miktarla tekrar kullanılamaz. Güvenli tamsayı sınırını aşan miktarlar reddedilir. Sadece miktar düzenlenirken queryTimestamp yeniden oluşturulmaz.

Son doğrulama: 267 otomatik test, TypeScript ve localhost HTTP kontrolü geçti. Gerçek hesapla tarayıcıdan canlı üretim ekleme/silme testi yapılmadı. Firestore kuralları ve ilgisiz GKK değişikliği korunmuştur.

## Onaylı 8 kayıt düzeltmesi

`packaging-260201-20261029` işlemi öncesinde 8 dolum, 8 bağlı üretim, makine/metrik tanımları, tablo yapılandırması, iş emri ve iş emrinin 14 üretim belgesi yerel yedeğe alındı. Yedek Git'e eklenmedi. `before.json` SHA-256: `99e1d00ed915f8eb5203e0325824b5ca7f9c38b33f65480922396baacf99aa0f`.

Yazma öncesi tüm ilgili belgeler yedekle karşılaştırıldı. Tek transaction ile yalnız 8 bağlı üretim kaydının metrikleri, 8 dolum kaydının senkronizasyon bilgisi, ilgili makinenin tanımları ve iş emri toplamları güncellendi. Kaynak dolum değerleri, üretim tarih/saatleri ve kayıt yapan kişi korunmuştur. Tablo yapılandırması, diğer üretim belgeleri ve güvenlik kuralları değiştirilmemiştir.

Düzeltilen 8 kaydın toplamları: paketlenen 75.000, B Kalite 1.068, hurda 2.031. Üretim tarafında önceden hurda 2.233 ve B Kalite 0 hesaplanıyordu. İş emrinin tamamında üretim 125.000 olarak korunmuş, hurda 2.771'den 2.569'a gelmiştir. Diğer 6 üretim kaydına dokunulmamıştır. Son okumada hem bağlı belgeler hem haftalık rapor hesabı için uyuşmazlık sayısı 0'dır.

Giriş kodu eş anlamlı metrikleri bağlar; eksik makine alanları yetkili tablo yapılandırma kaydıyla atomik tamamlanır. B Kalite ayrıntısı ve toplamı iki kez sayılmaz; farklı toplam veya yanlış metrik rolü kaydı durdurur. Mevcut adlar, sıralama ve çarpanlar korunur. 274 test ve TypeScript kontrolü geçti. Yeni giriş koruması yerel koddadır; canlı siteye aktarılması için ayrıca deploy onayı gereklidir.

## Metrik değişiklikleri ve B Kalite raporları — 30 Ekim 2026

- Metrikler sabit kimlikle, tablo alanları makine başına metrik kimliğiyle bağlanır. Eski kimliksiz tanımlar için deterministik kimlik kullanılır. İsim değişse de alan anahtarı korunur; bilinçli birim çarpanları değiştirilmez.
- Makine düzenlemesi bağlı dolum yapılandırmalarını aynı transaction içinde günceller. Bağlı varsayılan yapılandırma henüz belge olarak kaydedilmemişse aynı işlemde oluşturulur. Yeni metrik sadece ilgili makineye uygulanır. Ortak tabloyu kullanan makinelerde çelişkili rol/tip değişikliği ve bağlı B Kalite toplamının anlamını kaybetmesi engellenir. Bölüm taşınırken mevcut tablo bağlantısının önce düzenlenmesi gerekir.
- Revizyon kontrolü eski makine düzenleme ekranının yeni şemayı ezmesini önler. Yapılandırma kaydı da açıldığı tarihten sonra değişmiş yapılandırmayı ezmez. Makine kaydı çift tıklamaya karşı kilitlenir ve başarı bildirimi gerçekten tamamlanan transaction sonrasında gösterilir.
- Yeni dolum satırları alan ve metrik tanımlarını saklar; Excel aktarımı da aynı yolu kullanır. Önceki satırlar için ilk şema değişikliğinde eski alanlar `legacyFields` olarak dondurulur. Mevcut tanım görüntülü satırlar ve geçmiş üretim düzenleme formları kayıt anındaki tanımlarla hesaplanır. Daha eski, tanım görüntüsüz kayıtların önceden kaybolmuş şema geçmişi yeniden oluşturulmaz.
- Yeni üretim kaydında form şeması güncel makineyle karşılaştırılır; transaction içinde makine tekrar okunur. İşlem sırasında şema değişmişse dolum ve üretim belgelerinden hiçbiri yazılmaz. Seçili makineye ait olmayan dolu sayısal alanlar sessizce atılmak yerine hata verir.
- Haftalık paketleme raporu satırın kendi alan gruplarını korur; eski hurda yeni B Kalite olarak tekrar sınıflandırılmaz. Senkronize yapılandırmalardan kaldırılan eski varsayılan sütunlar okuma sırasında geri eklenmez.
- Detaylı raporun kalite grafiği ortak, kayıt anındaki tanımları kullanan hesaplamaya bağlandı; B Kalite ayrı dilimdir. Üretim Adetleri ekranında toplam B Kalite adedi ve makine bazında B Kalite çubuğu bulunur. Tablolardaki B Kalite adetleri korunur.

287 otomatik test ve `npm run typecheck` geçti. Gerçek hesapla uçtan uca kayıt işlemi veya bu turda canlı veri değişikliği yapılmadı. Önceki 8 kayıt onarımı tekrarlanmadı. Güvenlik kuralları değiştirilmedi; deploy yapılmadı. Uzak Git deposu tanımlı olmadığından Git kaydı yereldir.

## Tek metrik kaynağı: makineler

Dolum tablosunun sütunları artık mevcut makine metriklerinin adını, veri tipini, zorunluluğunu ve rolünü esas alır. Sabit hücre anahtarı ve görsel genişlik tabloda kalır; ayrı bir hesap tanımı tutulmaz. Okuma sırasında güncel makine tanımlarına göre alanlar projekte edilir. Bağlı metriklerde ad/tip/toplam grubu tablo editöründe değiştirilemez; bu düzenlemeler Makineler ekranından yapılır.

Dolum yapılandırmasından eklenen yeni sayı, metin ve toplama girmeyen bilgi alanları bağlı bölümün makinelerinde metrik olarak oluşturulur. Bu işlem makine düzenleme yetkisi gerektirir. Mevcut makine tanımları ve bilinçli çarpanlar korunur. Yeni özel üretim alanı mevcut tek üretim metriğine sessizce eşlenmez. Aynı metriğe iki sütun bağlanamaz. Aynı bölümdeki diğer dolum yapılandırmaları da aynı transaction içinde güncellenir; alan/metrik görüntüleri geçmiş kayıtları korur. Tanım görüntüsünde bulunmayan yeni alanı eski kayda ekleme girişimi sessizce yok sayılmaz, açık hata verir.

Hat adını değiştirirken diğer tabloların bütün eski nesnesini yazmak yerine sadece hat adı güncellenir; böylece güncel alan düzeni eski kopyayla ezilmez. 293 otomatik test ve TypeScript kontrolü geçti. Testler gerçek yapılandırma kaydetme fonksiyonunun taklit transaction üzerinde yeni metriği makine ve diğer tabloya eşli yazmasını, makine düzenleme yetkisi yokken hiçbir belgeyi değiştirmemesini de kapsar. Canlı veri değişikliği/deploy yapılmadı.

Tarama sınırları ve açık bulgular:

- Yerel `firestore.rules`, `allow read, write: if true` içeriyor. Bu dosya etkinse istemci tarafındaki yetki kontrolleri veritabanını korumaz. Canlıda etkin kural bu turda okunmadı; kullanıcı talimatıyla kurallara dokunulmadı.
- Dolum ekranı iş emirlerini en fazla 300 kayıtla getiriyor; eski iş emri listede olmayabilir. Bu sınır veya tarihli arama akışı bu görevde değiştirilmedi.
- Tanım görüntüsü olmayan eski kayıtlar için daha önce kaybedilmiş metrik şema geçmişi geri oluşturulamaz. Önceki 8 kayıt dışındaki eski verilerin tamamına canlı mutabakat yapılmış sayılmaz.
- Bu bir üretim/veri hattı kod taramasıdır; tüm ERP modüllerinin gerçek kullanıcıyla uçtan uca denendiği anlamına gelmez.
