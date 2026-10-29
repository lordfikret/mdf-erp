# Üretim kayıtları senkronizasyon incelemesi — 29.10.2026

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
- Mevcut canlı belgelerde eksik eş, yanlış miktar, personel hatası veya gerçek mükerrer kayıt taraması yapılmadı. Canlı belge silinmedi, taşınmadı veya topluca yeniden yazılmadı. Özellikle eski eksik dolum bağlantıları ayrıca salt okunur kayıt karşılaştırması gerektirir.
- Firestore güvenlik kuralları değiştirilmedi. Tarayıcı/gerçek hesap üzerinden uçtan uca işlem yapılmadı; yerel kaynak, taklit transaction testleri ve TypeScript doğrulaması kullanıldı.
- Kapsül stoklarının düzenleme sırasında miktar farkı ile güncellenmesi bu incelemede değiştirilmedi; stok mutabakatı ayrıca incelenmelidir.
- Deploy yapılmadı. Git uzak deposu tanımlı olmadığından değişiklikler yalnız yerel commit ile kaydedilebilir.

## Doğrulama

`npm run typecheck`

`node --test tests/*.test.cjs`

Yeni regresyonlar: metrik sırası, açık bağlantı, belirsizlik, binlik ayraç, B Kalite/hurda ayrımı, ikincil üretim, tanım görüntüsü, iş emri kimliği/tekilleştirme, eşli kaydetme/başarısızlık, idempotence, stok okuma sırası, eşli düzenleme/silme, yetki sınırı ve eşzamanlı yeniden hesaplama.
