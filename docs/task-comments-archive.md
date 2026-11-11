# Görev yorumları, ekleri ve arşiv

- Görev oluşturma formundaki PDF/görsel ekleme korunur. Bu dosyalar görev detayında Başlangıç Dosyaları başlığı altında kalır; taşınmaz veya silinmez. Sonradan yeni dosya yükleme Yorum / Rapor Ekle alanından yapılır.
- Yorum yalnız metin, yalnız dosya veya ikisi birlikte olabilir. Her yorumda en fazla 10 dosya; orijinal dosya başına 20 MB kabul edilir. Görseller depolamadan önce mevcut 1600 px / 900 KB politikasıyla küçültülür. PDF değiştirilmez. Her dosyaya isteğe bağlı açıklama girilebilir.
- Yorum yazma, dosya görüntüleme ve Yorumlara PDF ve Görsel Ekle yetkileri ayrı kontrol edilir. Yalnız görev sahibi/atananlar yorum ekler; bu izin görevin kendisini veya başkasının başlangıç eklerini düzenleme hakkı vermez. Yeni dosya izni tanımsızsa yorum yazma iznini izler; açık ret korunur.
- Yeni yorumlar `tasks/{taskId}/comments/{commentId}` belgesine yazılır. Eski gömülü yorumlar korunur ve aynı listede gösterilir. Yorumlar 20'şer yüklenir; sadece açık görevde canlı dinleyici bulunur. Önceki yorumlar cursor ile istenir. Görseller lazy yüklenir, PDF içerikleri tıklanmadan indirilmez.
- `commentCount` yalnız yeni alt koleksiyondaki yorumları sayar. Kartta eski gömülü yorum sayısıyla toplanır; eski bir istemcinin eklediği yorum da sayımdan kaybolmaz. `commentAttachmentCount` yeni yorumların ek dosya sayısıdır.
- Yorum, sayaç, işlem geçmişi ve alıcı bildirimleri aynı transaction içindedir. İstek kimliğiyle tekrarında yorum/sayaç/bildirim çoğalmaz. Kesinleşmemiş hata yanıtında dosyalar otomatik silinmez; aynı açık taslak tekrarında yüklenmiş dosyalar kullanılır. Terk edilen kesinleşmemiş yüklemeler için toplu temizlik bu çalışma kapsamında yapılmaz.
- Telefon ve e-posta, yeni yorum belgesini veya eski gömülü yorumu okuyabilir. E-posta tercihi kapalıysa mail gönderilmez; e-postaya dosyanın kendisi veya adı eklenmez, görev bağlantısı ve ek dosya sayısı yazılır. Dosya içerikleri görev ekranındaki görüntüleme iznine bağlı kalır.

## Tamamlanan görevlere erişim

Görevlerim → Arşiv. Oluşturulan veya kişiye atanan tamamlanmış görevler tarih/arama filtresiyle ve 25 kayıtlık sayfalarla açılır. Başlangıçta tarih sınırı yoktur; tamamlanma tarihi bulunmayan eski görevler de dahil edilir. Eksik tarihler uydurulmaz. Görev detayları, başlangıç dosyaları, eski/yeni yorumlar ve işlem geçmişi buradan açılır.

Tamamlamak veya üç günlük pano filtresinin dışına çıkmak kaydı silmez. Arşiv ayrıca bir kopya/yedek oluşturmaz ve mevcut görev sorgularını değiştirmez; 25 kayıt sınırı arayüz sayfalamasıdır, Firestore okuma sınırı değildir. Manuel silme yetkisi ve onayı ayrı kalır. Önemli kayıtlar için bağımsız periyodik yedekleme ayrıca yapılandırılmalıdır.

Canlı kayıt veya dosya değiştirilmeden mock testlerle kontrol edilir. Deploy yapılmaz; giriş yöntemleri ve güvenlik kuralları değişmez. Mevcut açık Firestore kurallarına karşı uygulama kontrolleri tek başına tam güvenlik garantisi değildir.

Eski `comments` alanı dizi olmayabilir. Sayaç, yorum listesi, aynı yorumun tekrar kontrolü ve bildirimlerin eski kayıt okuması ortak `readTaskComments` dönüşümünü kullanır. Dizi/map/tek yorum nesnesi desteklenir; geçersiz değerler ekranı çökertmez. Bu yalnız okuma dönüşümüdür, ham yorum/dosya kayıtlarına toplu yazma veya silme yapmaz.

İşlem geçmişi durum adlarını Türkçe kaydeder ve eski İngilizce durumları yalnız gösterimde Türkçeleştirir. Ana görevdeki teknik durum kodları değişmez. İlk açılışta yalnız en yeni 5 hareket okunur. Tümünü göster'e tek basışta kalan kayıtlar cursor ile 50'şer parçalar halinde sonuna kadar yüklenir. Son 5 kaydı göster yüklemeyi durdurup görünümü daraltır; önceden yüklenen kayıtlar bellekte korunur. Sabit yükseklikte kaydırılır; canlı dinleyici veya kullanıcı istemeden arka plan taraması yoktur. Hareketler otomatik silinmez. Yenile son 5 kaydı tekrar getirir.
