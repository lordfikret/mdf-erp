# Üretim Asistanı — sohbet

Sayfa `/production-assistant`, menüde Doküman Asistanı'nın hemen altındadır. Ayrı yetkiler: `view_production_assistant`, `ask_production_assistant`, `export_production_assistant`. Sunucu mevcut e-posta tokenını ve profil/rol/kişisel izinleri doğrular. Giriş yöntemleri veya Firestore/Storage kuralları değiştirilmez; sunucu yetki kontrolü mevcut kuralların yerine geçmez.

## Doğrudan soru-cevap

- Kullanıcı soruyu yazar; `askAssistant` kapsamı modelle çözer, kayıtları sunucuda getirir, ortak ERP fonksiyonlarıyla hesaplar ve hesaplanmış sonuçları modele verip yazılı cevap üretir. Kullanıcıya Rapor Kapsamı/filtre ekranı veya ikinci bir onay sunulmaz.
- Model `gemini-2.5-flash-lite`, düşünme bütçesi 0. Kapsam çıktısı 3.000 token, serbest metin yanıtı 2.500 token ile sınırlı. Soru, sınırlı sohbet bağlamı, aynı kullanıcıya ait sunucu rapor kapsamı ve ID/ad/bölüm içeren makine kataloğu ilk model çağrısına gider. Model serbest sorgu/SQL/araç çalıştıramaz, kayıt yazamaz/silemez. Makine IDleri katalogdan doğrulanır.
- Bir aylık soru son 30 gün; geçen ay önceki takvim ayı olarak yorumlanır. Tarih ve makineler netse kayıtlar otomatik okunur. Gerçek belirsizlikte sohbet içinde tek soru sorulur; üretim okunmaz. Son altı mesajdan en fazla 800'er karakter takip sorularına bağlam olur. Sohbet yalnız tarayıcı belleğindedir, kalıcı kaydı yoktur.
- Doğal dil yanıtı yalnız sunucuda hesaplanmış sonuçları, oranları ve dönem bilgisini kullanır. Üretim, sağlam, hurda, B kalite ve optik ikincil üretim ayrıdır. Model yanıtı başarısız olursa hesaplanan adetler yazılı olarak sunulur; sonucun kaybolmasına yol açılmaz.
- Doğal dil cevabında JSON zorunluluğu yoktur; doğrudan modelin metni kullanılır. Kapsam için iç yapılandırılmış çıktı korunur; yalnız format hatasında, üretim verisi okunmadan önce bir kez tekrar denenir. Kota/erişim hatası otomatik tekrarlanmaz. Tüm makineler isteğinde model uzun ID listesi yerine boolean döndürür; sunucu katalogdan 500'e kadar doğrulanmış makineyi açar. Önceki rapor kapsamı sahiplik kontrolüyle taşınır; bilinmeyen iş emri numarası uydurulmaz.
- Her cevabın altında isteğe bağlı kapalı **Tablo ve grafikler** alanı vardır. Excel; kapsam/toplam/makine/bölüm/günlük sayfalarını içerir. Makine grafiği ilk 15'i gösterirse belirtilir; tablo/Excel tümünü içerir. Kullanıcı raporu **Yenile** ile güncelleyebilir.

## Doğruluk ve okuma sınırları

- Aynı `calculateProductionEntryTotals` ve `calculateGoodProduction` kullanılır. Çarpan, metrik snapshotları, dolum bağlantıları veya diğer sayfaların hesaplamaları değiştirilmedi. Dolum satırları ayrıca ikinci kez okunmaz. Tanımı eksik kayıt sessizce sıfır sayılmaz.
- Saat dilimi Asia/Famagusta; DST dahil yerel gün başlangıcından sonraki gün başlangıcına (hariç) tarih sorgusu. Aralık en fazla 93 gün.
- Mevcut `productionEntries` birleşik indeks listesi read-only metadata kontrolünde boştu. Yeni indeks deploy edilmedi. `queryTimestamp` tek alanlı indeksiyle **seçili dönemin bütün kayıtları** okunur; makine/iş emri filtresi sunucuda uygulanır. Bu nedenle okuma yalnız seçilen makinenin belge sayısı kadar değildir. En fazla 10.001 belge; 10.000 üzerindeyse eksik toplam verilmez. Tarih alanı olmayan eski kayıtlar, mevcut rapor sorgularında olduğu gibi bu sorguya girmez; migrasyon değiştirilmedi.
- Farklı bölümler birlikteyse toplamlar nihai ürün adedi değil işlem toplamıdır; uyarı hem modele hem kullanıcıya iletilir. Oran paydası sağlam + hurda + B kalitedir.
- Rapor sahibi+tarih+makineler+iş emri anahtarıyla beş dakika önbellek, en fazla 100 rapor. Katalog beş dakika; Yenile ikisini de atlar. Yetki her sunucu işleminde yeniden doğrulanır. Üretilmiş cevaplar rapor + soru bazında en fazla beş adet önbelleklenir, farklı sorular birbirine karışmaz.
- Kullanıcı başına eşzamanlı tek iç işlem ve dakikada 24 iç işlem; normal sohbet sorusu en fazla üç iç işlem kullanır. Bu koruma/önbellek süreç içidir, çoklu instance genelinde dağıtık kota değildir. Sayfanın kendi açılışında üretim/model sorgusu yoktur; ortak dashboard yükleyicileri değiştirilmedi.
- Üretim veya sohbet için yeni veritabanı yazımı yoktur. Veri tablosu oluşturma, güncelleme, silme, indeks/rule deploy yapılmadı.

## Yerel doğrulama

Saat dilimi, B kalite/optik ayrımı, toplam tekilleştirme, eski/yeni iş emri kimlikleri, yetki, sorgu sınırı, önbellek/yenileme, yazılı sohbet ve belirsizlikte soru sorma testleri bulunur. `scripts/test-production-assistant-model.cjs` gerçek Flash-Lite çağrısını yalnız sentetik katalog/kayıtlarla sınar; canlı üretim veritabanına erişmez. Localhost HTTP kontrolü yapılır; gerçek kullanıcıyla UI/Excel denemesi ayrıca gereklidir. Deploy yapılmadı.

Son kontrol: 386 test ve TypeScript geçti. Gerçek Flash-Lite ile sentetik iş emri sorusundan sonra tam “BU İŞ EMRİNDEKİ TÜM MAKİNELER” devam sorusu denendi; iş emri korunarak yazılı cevap geldi. 130 makinenin tümünü açma, biçim hatasını bir kez tekrarlama ve kotayı tekrarlamama regresyonları eklendi. İlk kullanıcı hatasının ham kaydı olmadığı için tam sağlayıcı nedeni kesinleştirilmedi; kırılgan biçim sınırları ve bağlam aktarımı iyileştirildi.
