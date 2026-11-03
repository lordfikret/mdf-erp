# IMG_3785 — onaylı kısmi defter aktarımı

Kullanıcı 3 Kasım 2026 tarihinde görseli gönderip mevcut üretim girişine kaydetmemizi istedi. Yeni fotoğraf yükleme özelliği istenmedi ve eklenmedi.

İş emri `260201`, makine `Paketleme 1 (9mm)` (kullanıcının P1 tanımı), bölüm `Paketleme Bölümü (9mm)`. İş emri devam ediyor. Aktarım öncesinde bu iş emrinde ve 21–28 Ekim dönemindeki P1 kayıtlarında tekrar eşleşmesi bulunmadı. Dönem için 552 mevcut üretim belgesi read-only kontrol edildi.

Yalnız net okunan ve alt kalem/toplamları tutan üç satır işlendi:

| Tarih | Vardiya | Takip | Lot | Paketleme | Hurda | B kalite |
|---|---|---|---|---:|---:|---:|
| 22.10.2026 | 08:00–16:00 | 4X160929 | 11161024 | 9.000 | 103 | 102 |
| 26.10.2026 | 08:00–16:00 | 3X161024 | 11161023 | 4.000 | 611 | 70 |
| 27.10.2026 | 08:00–16:00 | 3X161024 | 11161023 | 7.000 | 738 | 89 |
| Toplam | | | | 20.000 | 1.452 | 261 |

Operatör alanı defterden `SANDEEP / RABİA` olarak geçirildi; kaynak ve kullanıcı onaylı aktarım bilgisi ayrıca kaydedildi. Fotoğrafta kayıt saati yok: 08:00 yalnız vardiya başlangıcını temsil eder, gerçek giriş saati olduğu iddia edilmez. Kıbrıs yaz/kış saati geçişine göre queryTimestamp üretildi; ithal zamanı ayrı sourceTranscription.importedAt alanında. Bu ayrım kayıt notunda da yazılıdır.

Kaynak fotoğraf yüklenmedi; dosya adı ve SHA256 özeti kayıtlara eklendi. Fotoğraf ve tam kayıt/yapılandırma yedeği kullanıcının yerel diskindedir. Kullanılan doğrulanmış yedek: `/Users/fikretimurge/Downloads/MEDEF-ERP-Yedekler/notebook-p1-260201-Ugnfr9` (özel izinli dizin ve dosyalar). Önceki `...9mkNz1` dizini uygulanmamış hazırlık planıdır.

Aktarım `scripts/import-notebook-p1-260201.cjs` ile yalnız bu dosya/iş emri/üç satır kapsamına kilitli yapıldı. Üretim ve dolum kayıtları çift yönlü bağlandı; makine metrikleri/yapılandırma değiştirilmedi. `buildFillingProductionMetrics`, `packagingReportSummary` ve `calculateWorkOrderProductionTotals` kullanıldı. Kaynak konfigürasyonu ve iş emri değişmişse işlem durur; deterministik belge kimlikleri ve aynı gün/lot/adet tekrar kontrolü vardır. Altı yeni belge ve iş emri toplamları tek transaction ile yazılır. Kapsül stok metrikleri bu satırlarda yoktur; kapsül stoğuna yazılmadı.

Uygulama sonucu `created`: üç productionEntries ve üç fillingLineRecords; bunlar üç fiziksel üretim satırının senkron bağlı karşılıklarıdır, iki kez üretim sayılmaz. Readback altı belgenin tüm içeriğini ve iş emri toplamlarını doğruladı: 20.000 üretim / 1.452 hurda / 261 B kalite. İş emri productionRevision 166 oldu. Tahmini kalan süre mevcut uygulama fonksiyonundan hesaplandı.

Fotoğrafın diğer görünür sekiz satırı silinti, takip numarası veya toplam uyuşmazlığı nedeniyle işlenmedi. Örneğin 21 Ekim hurda alt kalemleri 10 gibi görünürken toplam 7; 26 Ekim ise büyütülmüş görselde çekirdek hurda **609**, toplam **611** olarak netleşti. Bekleyen satırlarda sayı tahmin edilmedi. Kullanıcıdan doğrulama veya daha net görüntü gerekir.

Üretim veritabanına yapılan bu işlem localhost/canlı uygulamanın ortak verisidir; yalnız yerel test verisi değildir. Deploy, güvenlik kuralı veya giriş yöntemi değişikliği yapılmadı. Geri alma gerekirse ayrı kullanıcı onayı ve kaydedilmiş belge yolları/yedek üzerinden işlem gerekir.
