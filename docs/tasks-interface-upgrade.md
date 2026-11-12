# Görevlerim düzenlemesi — 12 Kasım 2026

- Eski tamamlananlar kapalıysa bugün dahil son 7 Kıbrıs takvim günü gösterilir. Arşiv silinmez; tarihsiz eski tamamlananlar arşivden açılır.
- Pano ve liste görevi doğrudan bilgi penceresinde açar. Kart içi çekmece kaldırılmıştır. Sürükleme, durum, düzenle/sil kontrolleri ayrı çalışır.
- Yeni görevde yapılacaklar hazırlanabilir. Liste, görevle aynı batch içinde kaydedilir; madde sınırı 100, metin sınırı 300 karakterdir. Oluşturan/tarih/işaretleme alanları uygulama tarafından üretilir. Daha sonraki işaretlemeler mevcut işlem geçmişine yazılır.
- Oluşturma formunda tarih üstte; gruplar solda ve atananlar yanında yer alır. Gruplarım / Grupları düzenle modları kişisel grupları korur. Ekler telefonda 2, geniş ekranda 3 sütundur.
- Her dosya türü en fazla 20 MB olmak üzere başlangıçta ve yorumlarda eklenebilir. Resimler önceki küçültme akışından geçer. Diğer dosyaların içeriği dönüştürülmez; `application/octet-stream` ve attachment olarak saklanır. SVG/HTML vb. aktif içerikler resim olarak önizlenmez.
- Dosya kartları küçüktür; sağ altta indirme bulunur. İndirme servisi sadece bu projede `task-images/` altında, zaten geçerli indirme tokenı olan dosyaları kabul eder. Yönetici kimliği veya kuralları aşan özel erişim kullanılmaz; yönlendirme kapalıdır ve akış 20 MB ile sınırlıdır. İndirme URLsi istek gövdesindedir, loglanmaz.
- Yeni yorumlar altta gösterilir. Tüm Dosyalar alanı başlangıç ve tüm katılımcıların yorum eklerini birleştirir; eski yorumlar 50'li gruplarla getirilebilir. Görüntüleme ve indirme mevcut dosya yetkilerini kullanır.
- Görev ve arşiv araması dosya adını içerir. Eski yorum eklerinin adları yalnız arama yazılınca, geciktirilmiş 50'li sorgularla okunur; sayfa açılışında taranmaz. Oturum/izin kontrolü, iptal koruması ve sayfa içi önbellek vardır. Görseller arama için indirilmez. Eski kayıtlara toplu indeks yazılmaz.
- Görev düzenlemesinin gerçekten değişen alanları eski → yeni olarak olay kaydına yazılır. İkon/telefon/e-posta mevcut `assignment` tercihini kullanır; ayarda adı “Görev atama / düzenleme” olarak görünür. Kişisel tercihler değiştirilmez. Alıcılar güncel atananlardır, işlemi yapan hariçtir. Atamadan çıkarılan kişiye düzenleme gönderilmez.
- Düzenleme bildirimi ve görev güncellemesi aynı transaction içinde oluşur. Başarısız transaction bildirim göndermez; değişmeyen kayıt veya aynı takvim gününün farklı ISO yazımı bildirim üretmez. Telefon tekrarları cihaz teslim kaydıyla, SMTP tekrarları mevcut tek gönderim kilidiyle korunur. Belirsiz SMTP sonucunda otomatik tekrar gönderim yoktur.
- Atama e-postasında son tarih yalnız `gg.aa.yyyy` biçimindedir; saat gösterilmez.

Giriş yöntemleri, Firebase/Storage güvenlik kuralları, kişisel bildirim tercihleri ve eski kayıt biçimleri değiştirilmedi. Canlı veri migrasyonu, silme veya test bildirimi gönderimi yapılmadı. Mevcut açık veritabanı kuralları konusunda daha önce belirtilen güvenlik sınırı devam eder.
