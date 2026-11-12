# Bildirim aboneliklerinin korunması

## Bulgu ve sınır

Eski kodda `isLoading` kapandığında henüz ERP profili bulunmasa da `currentUser=null` çıkış kabul edilip `synchronizePushAccount(null)` çağrılıyordu. Store'un 15 saniyelik yükleme zaman aşımı veya profil okuma hatası bu durumu oluşturabiliyordu. Eski eşitleme tarayıcı aboneliğini iptal ediyor ve sunucu cihaz kaydını siliyordu. Ayrıca aç düğmesi her seferinde önce mevcut aboneliği kaldırıyor, POST hatasında da aboneliği iptal ediyordu. Bunlar sahte tarayıcı/oturumlarla test edilmiştir; önceki canlı olayın cihaz günlüğü bulunmadığından o olayın kesin nedeni olduğu iddia edilmez.

12 Kasım 2026 salt okunur kontrolde iki canlı alan adında bildirim servisi aktif ve genel VAPID anahtarı parmak izi aynıydı. `apphosting.yaml` sabit `WEB_PUSH_*@1` sürümlerini kullanıyor. Anahtarlar, servis hesabı ve güvenlik kuralları değiştirilmedi.

## Yeni davranış

- Firebase oturumu yalnız okunur; giriş, ID ile giriş, oturum kalıcılığı veya çıkış yöntemleri değiştirilmez.
- Profil/oturum yüklenirken ve çıkışta worker sessize alınır; kaydedilmiş cihaz tercihi ve abonelik silinmez. Aynı hesaba dönüşte tekrar izin penceresi açılmadan mevcut worker bağlanır.
- Başka bir ERP hesabına geçişte eski cihaz bağlantısı kaldırılır; eski hesaba ait bildirim yeni hesapta gösterilmez.
- Bildirimleri açıkça kapatmak aboneliği ve sunucu kaydını kaldırır; sonraki otomatik eşitleme yeniden açmaz.
- Aç düğmesi mevcut aboneliği ve iptal anahtarını yeniden kullanır. Geçici HTTP hatası veya anahtar uyuşmazlığı çalışan aboneliği iptal etmez.
- Mevcut e-posta oturumu ile sunucu cihaz kaydı en fazla günde bir yenilenir. Hata halinde en erken 5 dakika sonra yeniden denenir; her odak olayında istek yapılmaz. Kanal tercihleri yazılmaz.
- Yeni izin istemi yalnız kullanıcının aç düğmesine basmasıyla başlar. Tarayıcı verileri silinmiş, izin geri alınmış veya eski kodla aboneliği zaten silinmiş cihazlarda yeniden etkinleştirme gerekebilir.

## Varsayılan tercihler

Hiç tercih kaydetmemiş kişiler için:

| Bildirim | İkon | Telefon | E-posta |
| --- | --- | --- | --- |
| Bana görev atandı | Açık | Açık | Açık |
| Görevime yorum eklendi | Açık | Açık | Kapalı |
| Diğer tüm bildirimler | Kapalı | Kapalı | Kapalı |

Kayıtlı boolean seçimler değiştirilmez. Kısmi eski tercih belgelerinin eski varsayılan davranışı da korunur. Hiçbir kullanıcı belgesine toplu güncelleme veya tercih göçü yapılmaz.

Kaynak: [Firebase oturumun başlangıç durumunu gözlemleme](https://firebase.google.com/docs/auth/web/manage-users), [Mevcut push aboneliğini alma](https://developer.mozilla.org/en-US/docs/Web/API/PushManager/getSubscription).
