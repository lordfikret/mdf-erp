# Genel okuma düzenlemesi — 2 Kasım 2026

## Uygulananlar

| Alan | Değişiklik | Eksiksizlik koruması |
|---|---|---|
| Kovan Pres, Cup, Örs, Leadcore, FMJ Pres, Tırnak Açma kalıp/zımba geçmişi | `createdAt` gün/aralık filtresi doğrudan Firestore sorgusuna taşındı. Tarih yoksa bütün koleksiyon okunmaz. | Sorguya limit konmadı; seçilen aralıktaki tüm kayıtlar gelir. Makine, marka kataloğu ve parça referans yükleyicileri korundu. |
| Kalıp/zımba ömür analizi | Beş koleksiyon seçili tarih aralığıyla okunur; bütün geçmiş önce indirilmez. | Hesabın eski kodu zaten aynı `createdAt` aralığına göre süzüyordu. Hesap formülleri değişmedi; bütün gerekli okumalar bitmeden veya hata varken analiz durdurulur. |
| Geçmiş dinleyicileri | Aynı kapsam ilk cevap öncesinde de paylaşılır. Tarih değişince ve son sahibi ayrılınca eski dinleyici kapanır. | Geç gelen callback yeni kapsamı ezmez. Async effect cleanup ve provider kapanışı ele alındı. |
| İş emri listesi | Aynı sorguya tekrar listener açılmaz; kapsam değişince eski listener kapanır. | Mevcut filtre/limit/sıralama anlamı korundu. Yeniden hesaplama ve üretim toplamlarına yazan kodlar değişmedi. |
| Üretim raporları | Eski/yeni iş emri kimlikleri için dört ayrı sorgu yerine aynı koşulların birleştiği bir `OR` sorgusu. | Bütün kimlik alanları korunur; limit yoktur. Üretim hesaplaması değişmedi. |
| Raporların boş kapsamı | Tarih de iş emri de yoksa tüm üretim koleksiyonu indirilmez. | İş emri seçiliyse tüm geçmişi görebilme davranışı korunur. |
| Rapor yarışları | Geç gelen eski rapor yeni raporun global durumunu ezmez. | Okuma hatasında son veriler boş diziyle silinmez. Hata çağırana başarısızlık olarak döner. |
| Eşzamanlı rapor/kalite form okumaları | Yalnız aynı anda bekleyen aynı istekler paylaşılır. | Tamamlanmış sonuçları saklayan bir cache yoktur; sonraki okuma güncel sunucu verisini ister. Hatalı istek cache olmaz. |
| Kalite form kayıtları | Mevcut günlük kapsam ve ertesi gün gece vardiyası desteği aynen korundu. | Otomatik kayıt, ölçüm verileri, saat/personel, PDF ve yedekleme işlemleri değişmedi. |

## Gerçek veri kontrolleri — sadece okuma

`Asia/Famagusta` takviminde 2 Kasım günü salt-okunur toplulaştırma/projeksiyon kontrolleri yapıldı; bu denetim sorguları da kendi sınırlı okuma maliyetini oluşturur.

| Kalıp koleksiyonu | Eski sorgunun bütün geçmiş boyutu | Varsayılan son 7 güne eşleşen belge |
|---|---:|---:|
| Kovan Pres | 1.673 | 0 |
| Cup | 2.061 | 21 |
| Örs | 1.097 | 0 |

Sıfır, seçili aralıkta kayıt bulunmadığı anlamına gelir; geçmiş silinmedi. Eski tarih seçilince o kayıtlar okunabilir. Ömür analizinin varsayılanı ayrı olarak 30 gündür; bu tablo onun 30 günlük hacmi değildir.

| İş emri raporu | Önce / sonra sorgu sayısı | Önce / sonra benzersiz kayıt | Eksilen / eklenen |
|---|---|---|---|
| 260150 | 4 / 1 | 57 / 57 | 0 / 0 |
| 260201 | 4 / 1 | 37 / 37 | 0 / 0 |

Kimlikler birebir karşılaştırıldı. Bu iki örnekte eski sorguların döndürdüğü toplam belge de 57/37 idi; dolayısıyla bu örneklerden belge okumasının dörtte bire düştüğü sonucu çıkarılmaz. Tek sorgu boş sorgu/istek tekrarını ve diğer kayıtlarda oluşabilecek sorgular arası çakışmayı azaltır. Tüm proje tasarruf yüzdesi yayın sonrası eşdeğer kullanım ölçülmeden verilemez.

Üretim OR sorgusu mevcut tek alanlı indekslerle çalıştı. Yeni indeks, güvenlik kuralı, IAM değişikliği veya veri migrasyonu yapılmadı.

## Değiştirilmeyen kritik yollar

Önceki Git sürümüyle 30 fonksiyon karşılaştırıldı: e-posta/ID giriş/çıkış, üretim ekleme/düzenleme/silme, iş emri ekleme/düzenleme/silme/yeniden hesaplama, Cup onayı ve altı kalıp grubunun kayıt yazmaları birebir aynı. `production-calculations.ts`, metrik senkronizasyonu, kalite veri girişinin otomatik kaydı ve Firestore/Storage kuralları değişmedi. Canlı kayıt yazılmadı/silinmedi. Deploy yapılmadı.

## Test ve kullanım

- 11 yeni regresyon testi: sorgu kapsamı, aynı anda paylaşım, cleanup, başarısız sorgunun yeniden denenmesi, 1.000 üstü raporun eksiksiz kalması, alias kapsamı ve yarış/hata koruması.
- 345 testin tamamı ve TypeScript doğrulaması başarılı; HTTP smoke testinde kalıp Cup/Örs, ömür analizi, üretim adetleri, kalite kayıtları ve iş emirleri sayfaları 200 döndü. Bu HTTP kontrolleri telefonda gerçek kullanıcıyla veri girişi testi yerine geçmez.
- Kalıp geçmişinde tarih temizlenirse kayıt sorgusu yapılmaz. Varsayılan mevcut 7 günlük / analizde 30 günlük seçim korunur; ayrıca manuel bir rapor düğmesi zorunlu hale getirilmedi.
- Çok geniş tarih aralığında o aralığın tüm belgeleri okunur. Eksik Excel, yanlış toplam veya eksik ömür analizi oluşturmamak için sessiz kayıt kesmesi uygulanmadı.

## Kalan maliyetler ve sonraki seçenekler

- İş emri yeniden hesaplama halen eksiksiz geçmişi okuyabilir. Sırf hız için kısmi veriyle toplam yazdırılmadı. Fark-toplam/özet mimarisi ayrı güvenlik ve eşzamanlılık çalışması gerektirir.
- Üretim raporlarının tarihli tabanı daraltıldı/korundu; bölüm/makine süzmelerinin bazıları hâlâ istemcidedir. İlave sunucu filtreleri mevcut olmayan birleşik indeksler gerektirebilir; onaysız canlı indeks oluşturulmadı.
- Cup rozetinin önceki 45 günlük tek alanlı çözümü ve ayrı kayıt dinleyicileri çalışmaya devam eder. Bildirim/role/makine referans yüklemeleri keyfi olarak ertelenmedi.
- Eski üretim yardımcı-tarih uyumluluk taraması veri görünürlüğünü riske atmamak için kaldırılmadı. Bir defalık kalıcı migrasyon ayrıca yedekli doğrulama gerektirir.
- Görevler, arşivleme işleyişi değiştirilmeden limitsiz kapsam taşımaya devam eder; önceki ölçümde toplam 29 görev bulunduğu için bu tur önceliklendirilmedi. Her sayfanın bütün okumalarının kaldırıldığı iddia edilmez.
