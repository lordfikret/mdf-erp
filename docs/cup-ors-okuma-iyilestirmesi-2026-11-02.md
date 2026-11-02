# Cup/Örs okuma iyileştirmesi — 2 Kasım 2026

## Kapsam ve korunanlar

Yalnız Cup/Örs okuma sorguları, rozet/liste aboneliği ve artık gerekmeyen Cup yardımcı-tarih taraması değişti. İş emirleri, yeniden hesaplama, üretim ekleme/düzenleme/silme, giriş yöntemleri, Cup onay/red/geri alma, QR ve kayıt yazma fonksiyonları değiştirilmedi. Firestore/Storage kuralları ve canlı indeksler değiştirilmedi. Hiçbir canlı üretim/sevkiyat kaydı yazılmadı veya silinmedi. Deploy yapılmadı.

## Değişiklikler

- **Liste:** seçilen gün/aralık, `submissionTimestamp` üzerinden doğrudan sunucuda sorgulanıyor. Ekranın zaten göstermediği, başka tarihlerdeki bütün bekleyen kayıtları okuyan ek sorgu kaldırıldı.
- **Geçmiş:** `queryTimestamp` yardımcı alanı zorunluluğu kaldırıldı. Asıl kayıt tarihi mevcut eski kayıtlar, yardımcı alan eksik olsa da sorguya dahil olur. Seçili aralıktaki bütün kayıtlar korunur; eski gizli `limit(1000)` kaldırıldı. Görsel 50 satırlık sayfalama aynı.
- **Hızlı tarih değişimi:** önceki dinleyici kapanıyor. Geç gelen eski snapshot yeni kapsamı ezemiyor. Async effect tamamlanmadan sayfadan çıkılırsa da abonelik kapanıyor.
- **Hata:** okuma hatasında son yüklenen kayıtlar boş diziyle ezilmiyor; hata bildiriliyor. Başarıyla yüklenen boş aralık ise gerçekten boş gösteriliyor.
- **Rozetler:** yalnız son 45 günlük tarih penceresi sorgulanıyor. Var olan dört onay sayısı ve 45 günlük kural aynı. Sorgu sahipleri ilk snapshot öncesinde de tek abonelik paylaşır; son sahibi ayrılınca/QR ekranına geçince abonelik kapanır. Rozet verisi, liste yüklenmiş gibi işaretlenmez.
- **Uzun açık sekme:** 45 günlük kesin sayaç sınırı dakikada bir bellekte güncellenir; bu dakikalık sorgu değildir. Sorgunun alt sınırı yeni takvim gününde ilerletilir, eski geçmiş süresiz birikmez. Bu günlük kapsam yenilemesi sunucu okumalarını yeniden oluşturabilir.
- **Migrasyon:** yeni tarayıcı başına Cup'tan 500 belge okuyup `queryTimestamp` ekleyen arka plan taraması kaldırıldı; liste artık bu alana bağımlı değil. Üretim kayıtlarının ayrı mevcut taraması değiştirilmedi.

## Neden durum+tarih birleşik sorgusu kullanılmadı?

Salt-okunur kontrolde Cup için birleşik indeks bulunmadı. `status not-in` + `submissionTimestamp >=` sorgusu mevcut ortamda indeks gerektiren `FAILED_PRECONDITION` verdi. Kullanıcı onayı olmadan indeks/deploy yapılmadığı için bu ilk adım var olan tek alanlı indeksle çalışır.

Rozet sorgusu son 45 gündeki onaylı/reddedilmiş belgeleri de okuyabilir; bu belgeler sayılara dahil edilmez. Dolayısıyla bu birinci adım en küçük teorik sorgu değildir. İkinci aşamada açıkça onaylanmış birleşik indeks veya güvenli atomik özet sistemiyle daha da küçültülebilir. Yapılandırılmamış indekse dayanan ve çalışmayan bir sorguya geçilmedi.

## Gerçek veri kontrolü — salt okunur

2 Kasım 2026 22:30 civarı `Asia/Famagusta`, toplulaştırma ve sınırlı alan projeksiyonuyla kontrol edildi. Tüm kayıt belgeleri indirilmedi; kontrol sorguları da kendi küçük okuma maliyetini oluşturur.

| Sorgu/kontrol | Eski | Yeni |
|---|---:|---:|
| Rozetin ilk sorgusuna eşleşen belge | 3.798 | 1.584 |
| Listeye eklenen bütün-tarih bekleyen sorgusu | 3.798 | Yok |
| Varsayılan son 3 günlük kapsam | 75 | 75 |
| 1–3 Ağustos örnek geçmiş aralığı | 81 | 81 |

Son 3 gün ve Ağustos örneği **belge kimlikleriyle** karşılaştırıldı; önce görünen kayıtlar içinde eksilen sıfır, örneklerde eklenen sıfır. Bu iki örnek bütün tarihler için canlı uçtan uca test yapıldığı anlamına gelmez.

Rozet sorgusunun eşleştiği belge sayısında yaklaşık **%58,3** azalma vardır. Bu tüm proje/fatura tasarruf oranı değildir. Aynı sorguya bağlı eski dinleyiciler SDK tarafından paylaşılabildiği için eski rozet+bekleyen sorgusunu ayrıca toplayıp iki kat ücret varsayılmadı. Gerçek toplam tasarruf, yayın sonrası aynı iş yükünde ölçülmelidir.

## Doğrulama

- 334 otomatik test ve TypeScript kontrolü başarılı.
- 9 yeni test: rozet politikası ve sınırları, eşzamanlı sahiplik, cleanup/StrictMode, günlük pencere, 1.000 üstü sonuç, eksik yardımcı tarih, tarih yarışı, hata koruması, boş tarih, QR sorgusu ve migrasyon kapsamı.
- Giriş, iş emri/yeniden hesaplama, üretim yazmaları ve Cup onay/QR/yazmalarını kapsayan 17 fonksiyonun kaynakları önceki Git sürümüyle aynı. Güvenlik kuralları birebir aynı.
- Localhost:3000 Cup sayfası ve ilgili dashboard/layout JavaScript dosyaları HTTP 200. Gerçek telefonda kamera/onay denemesi bu kontrolde yapılmadı.

## İş emirlerinde sonraki adım

Bu tur iş emri okuması veya yeniden hesaplama butonu değiştirilmedi. Sonraki adımda bütün üretim geçmişinin ve eski/yeni kimlik alanlarının kapsandığı korunmalı; sadece aynı kapsamın gereksiz tekrar okunması/dinlenmesi azaltılmalıdır. Limit koyarak veya sorgu hata verdiğinde boş sonuçla toplamları yeniden yazarak hızlandırma yapılmamalıdır. Önce salt-okunur eski/yeni toplam karşılaştırması, eşleşmeyen metrik kaydı/hata durumunda yazmayı durdurma ve eşzamanlı işlem testleri gereklidir. Üretim toplamlarını güncelleyen hesaplama için ayrı onay ve doğrulama gerekir.
