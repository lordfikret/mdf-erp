# Görev e-posta alıcı sonuçları

- `skipped` artık uyarı ölçütü değildir: alıcının e-postayı kapatması, aynı adresin tekilleştirilmesi, local test adres kısıtı hatalı adres/yetki gibi gösterilmez. Bildirim tercihleri değiştirilmez.
- Gerçek sorunlar `issues` ile kişi kimliği, adı, kayıtlı adresi ve neden olarak döner. E-posta boş/geçersiz, kullanıcı bulunamadı, görev görüntüleme yetkisi yok ayrı belirtilir. İstemci yalnız bu sorunlarda uyarı gösterir.
- Görev atama/düzenleme/yorum e-postası aynı uçtan yararlanır. Görev kaydı mailden bağımsız korunur. Yetkisiz profillere görev içeriği gönderilmez; alıcılar hâlâ sunucuda gerçek göreve göre doğrulanır.
- SMTP atama gönderimi isteğe bağlı alıcı bazlı sonuç ister. Kesin reddedilen adres ilgili kişiyle gösterilir; kabul edilenlere yeniden gönderim yapılmaz. `sent`, `partial`, `rejected`, ağ belirsizliğinde `unconfirmed` kilidi korunur. Diğer SMTP bildirim çağrılarının eski davranışı değişmez.
- Bir adresin sözdiziminin geçerli olması posta kutusunun varlığını kanıtlamaz. Sunucunun gönderim anında kabul ettiği ama sonradan geri dönen maili bu değişiklik saptamaz; bounce altyapısı eklenmemiştir.
- Gerçek SMTP gönderilmeden mock alıcı/SMTP sonuçlarıyla test edilir. Giriş yöntemleri, güvenlik kuralları ve mevcut bildirim izinleri değiştirilmez.
