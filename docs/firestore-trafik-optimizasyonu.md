# Firestore trafik optimizasyonu

| İşlem | Değişiklik | Korunan davranış |
|---|---|---|
| Tek iş emri otomatik hesaplama | Üretim geçmişi için dört sorgu yerine tek `OR` sorgusu; aynı belge bir defa döner. | İki kimlik ve iki alan kapsanır; tarih/adet sınırı yoktur. Üretim formülleri ve revizyon kontrolü değişmedi. |
| İş Emirleri → Yeniden Hesapla | Değişmeyen toplam yazılmaz. İş emri listesi canlı abonelikten güncellenir; son üretim listesi gereksiz yere okunmaz. | Tam geçmiş hesaplanır. Seçili iş emri tarih filtresi korunur. Eşzamanlı üretim revizyonu farklıysa eski sonuç yazılmaz. |
| Kalite Veri Girişi otomatik kayıt | Mevcut belge için iki yazma işlemi yerine tek alan güncellemesi. | Sunucu belgesi transaction içinde okunur; ölçüm, saat, personel, ek ve şablon alanları korunur. İlk kayıt ve tekrar deneme davranışı aynı. |
| Son üretim kayıtları | Filtresiz 15 satırlık görünümde en fazla 15 belge okunur (önce 50). | Makine/bölüm/hat/kategori filtreli listelerin mevcut 50 belgeli aday kapsamı korunur. |
| Cup-Örs menü rozeti | Menü erişimi olmayan kullanıcı için global rozet sorgusu başlatılmaz. | Yetkili kullanıcıların dört onay sayısı ve 45 günlük tarih kapsamı değişmez. |

Azalan sorgu sayısı, toplam belge okumasının aynı oranda düştüğü anlamına gelmez. Proje toplamındaki tasarruf canlıda karşılaştırılabilir kullanım üzerinden ayrıca ölçülmelidir. Cup-Örs yetkili rozetinin 45 günlük sorgusu ve manuel yeniden hesaplamanın tam geçmiş okuması bu sürümde korunur.

Canlı kayıt yazma/silme, güvenlik kuralı, giriş yöntemi veya indeks değişikliği yapılmadı. Deploy yapılmadı.
