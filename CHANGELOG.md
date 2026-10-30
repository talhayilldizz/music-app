# Ekip değişiklik günlüğü

Her geliştirici, yaptığı değişikliği commit öncesinde bu dosyaya ekler. Yeni kayıtlar en üste, bu açıklamanın altına yazılır. Her iş/commit için kısa bir kayıt yeterlidir. Bu günlük Git commit mesajının yerine geçmez.

## 2026-10-30 — Talha — Primary key adlarının id olarak düzenlenmesi

- Değişiklik: `artists`, `badges`, `tracks`, `posts`, `comments`, `song_messages`, `streaks` ve `daily_exchanges` tablolarının tekil primary key alanları `id` olarak değiştirildi. Foreign key alan adları ve birleşik primary key'ler korundu; FK hedefleri yeni adlara uyarlandı. İlk migration değiştirilmeden, `377e7021c7c0` sürümünü izleyen `a83c19e04d52` migration'ı eklendi. Migration yalnız sütun adlarını değiştirir; tablo veya sütun silmez ve UUID değerlerini korur.
- Kontrol: Docker ortamında 15 tablo, 20 FK ve 40 karşılıklı ORM ilişkisi doğrulandı; PostgreSQL tablo tanımları derlendi. Migration'ın SQL çıktısında sekiz sütun yeniden adlandırma işlemi bulunduğu kontrol edildi. Canlı veritabanına bu migration'ın uygulandığı henüz doğrulanmadı.
- Ekip için adım: Güncel kodu aldıktan ve Docker servislerini başlattıktan sonra proje kökünde `docker compose exec backend alembic upgrade head` çalıştırın. Ardından `docker compose exec backend alembic current` ile `a83c19e04d52 (head)` sürümünü, `docker compose exec backend alembic check` ile model/DB uyumunu kontrol edin. Bu değişiklik için yeniden revision üretmeyin veya veritabanını sıfırlamayın. Kodda doğrudan kullanılan `Track.track_id`, `Artist.artist_id` gibi eski model PK erişimlerini `.id` olarak güncelleyin; `Post.track_id` gibi FK alanları aynı kalır.

## 2026-10-30 — Talha — Auth ayarları, parola hashleme ve JWT yardımcıları

- Değişiklik: `core/config.py` ile ortam değişkenlerini okuyan ve doğrulayan ayarlar eklendi. `SECRET_KEY`, `SecretStr` ile maskelenir ve en az 32 karakter gerektirir; JWT algoritması HS256 ile sınırlıdır. `core/security.py` içinde Argon2 parola hashleme/doğrulama ve varsayılan 15 dakikalık JWT access token üretme/doğrulama fonksiyonları eklendi. Token imzası, süresi, issuer, audience, zorunlu claim'leri, access türü ve kullanıcı UUID'si kontrol edilir. `pwdlib[argon2]`, `PyJWT` ve ileride şemalarda kullanılacak `email-validator` bağımlılıkları eklendi. Kayıt/giriş endpoint'leri, refresh token ve çıkışta token iptali henüz uygulanmadı; `jti` tek başına iptal sağlamaz.
- Kontrol: Kod ve bağımlılıklar incelendi. Geliştirici, Docker'da config yükleme, doğru/yanlış parola doğrulama, token üretme/doğrulama ve geçersiz token reddetme kontrollerini çalıştırıp başarılı olduğunu bildirdi. Tam auth akışı ve refresh/logout testleri henüz yoktur.
- Ekip için adım: `backend/.env` içine her geliştirici kendi rastgele `SECRET_KEY` değerini yazmalı; anahtar üretmek için `docker compose exec backend python -c "import secrets; print(secrets.token_urlsafe(48))"` kullanılabilir. `ALGORITHM=HS256`, `ACCESS_TOKEN_EXPIRE_MINUTES=15`, `JWT_ISSUER=music-app-api`, `JWT_AUDIENCE=music-app-mobile` ayarlarını örnek dosyadan alın. `DATABASE_URL` Compose üzerinden sağlanır. Yeni bağımlılıkları kurmak ve ortam değişkenlerini yüklemek için proje kökünde `docker compose up --build -d --force-recreate backend` çalıştırın. Gerçek anahtarı Git'e eklemeyin; `.env.example` içindeki `SECRET_KEY` alanı boş kalmalı. Bu değişiklik için migration gerekmez.

## Kayıt şablonu

Aşağıdaki şablonu kopyalayıp doldurun. Aynı gün yapılan işler için ayrı kayıt açabilirsiniz.

```markdown
## YYYY-AA-GG — Ad Soyad — Kısa başlık

- Değişiklik: Ne eklendi/düzeltildi ve neden?
- Kontrol: Hangi komut veya senaryo denendi, sonucu neydi? Denenmediyse belirtin.
- Ekip için adım: Migration, paket kurulumu veya ayar değişikliği gerekiyorsa komutu yazın; gerekmiyorsa "Yok" yazın.
```

### Yazım örneği (gerçek çalışma kaydı değildir)

```markdown
## YYYY-AA-GG — Ad Soyad — Kullanıcı giriş ekranı

- Değişiklik: Giriş formu ve hata mesajları eklendi.
- Kontrol: TypeScript kontrolü geçti; cihaz üzerinde henüz denenmedi.
- Ekip için adım: Yok.
```

Geçmiş commit'ler bu dosyaya otomatik aktarılmadı. Gerçek kayıtları yeni değişikliklerle birlikte ekleyin. Gizli anahtar veya parola yazmayın.
