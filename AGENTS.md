# Ekip çalışma kuralları

Bu dosya proje kökündeki ortak geliştirme kurallarını tanımlar. Alt klasörlerdeki `AGENTS.md` dosyaları ilgili bölümün ek kurallarını içerir.

## Değişiklik günlüğü

- Her geliştirici commit oluşturmadan önce kökteki `CHANGELOG.md` dosyasına yaptığı işi ekler.
- Günlük kaydı ilgili kod değişikliğiyle aynı commit içinde bulunur.
- Aynı gün aynı geliştiricinin işleri CHANGELOG içinde tek tarih/isim başlığı altında biriktirilir; her değişiklik için ayrı başlık açılmaz. Başka geliştiricilerin kayıtları korunur.
- Kayıtta tarih, geliştiricinin adı, değişiklik özeti ve gerçekten yapılan kontroller belirtilir.
- Migration, yeni bağımlılık veya ortam değişkeni varsa ekip arkadaşının uygulaması gereken adımlar da yazılır.
- Henüz yapılmayan testler başarılı gösterilmez. Çalıştırılmayan kontroller açıkça belirtilir.
- Gerçek parola, token, SECRET_KEY veya kişisel kullanıcı verisi günlüğe yazılmaz.
- Başkasının kaydı silinmez. Çakışmada her iki geçerli kayıt korunur.
- Commit hash'i günlüğe yazılmak zorunda değildir; Git geçmişinden bulunur.

## Veritabanı değişiklikleri

- Paylaşılmış veya uygulanmış migration dosyalarını geçmişi değiştirmek için düzenlemeyin; yeni migration ekleyin.
- Migration ve model değişikliklerini birlikte paylaşın. Veri kaybı yaratabilecek işlemleri ayrıca belirtin.
- Yerel veritabanını veya Docker volume'ünü ekip adına sıfırlamayın.

## Paylaşım

- Commit öncesinde `git diff --staged` ve `git status` ile içeriği kontrol edin.
- `.env`, `node_modules`, cache ve gerçek gizli anahtarları Git'e eklemeyin.
- Kurulum adımları değişirse ilgili README'yi de güncelleyin.
