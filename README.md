# Music App — ekip kurulum rehberi

## Spotify token şifreleme

Spotify hesabı bağlamak için yalnızca backend'in yerel .env dosyasında SPOTIFY_TOKEN_ENCRYPTION_KEY değerini ayarlayın. Fernet anahtarı üretmek için şu komutu çalıştırın.

    docker compose exec backend python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"

Çıktıyı .env dosyasına koyun. backend/.env.example içindeki alanı boş bırakın. Önceden bağlantı kurmuş hesaplar varsa yeni anahtarla Spotify bağlantılarını yeniden kurun.

## Sohbet metinlerini şifreleme

Yazılı mesajlar ve bekleyen yazılı mesaj istekleri artık veritabanında Fernet ile şifreli saklanır. Şarkı kimlikleri, gönderici/alıcı ve zaman bilgileri şifrelenmez. Backend'in `.env` dosyasında `MESSAGE_ENCRYPTION_KEY` için Spotify token anahtarından farklı, kalıcı bir Fernet anahtarı ayarlayın. Yeni anahtar üretmek için: `docker compose exec backend python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"`. Anahtarı Git'e eklemeyin ve kaybetmeyin; kaybolursa eski mesaj metinleri okunamaz.

Mevcut mesajları dönüştürmek için anahtarı ayarladıktan sonra `docker compose exec backend alembic upgrade head` çalıştırın. `d4e8c21f9a70` migration'ı iki mesaj tablosundaki düz metinleri aynı işlem içinde şifreler. Dönüşüm sırasında tablolar kilitlenir; büyük veritabanlarında bakım zamanı ayırın. Anahtarı değiştirmek için eski metinlerin önce eski anahtarla çözülüp yeni anahtarla yeniden şifrelenmesi gerekir; yalnız ortam değişkenini değiştirmeyin. Şifreli metinler varken bu migration geri alınamaz.

## Müzik profilini oluşturma

Backend'in `.env` dosyasında `OPENAI_API_KEY` ve isteğe bağlı `OPENAI_MODEL` (varsayılan `gpt-4o-mini`) ayarlanır. Anahtarı Git'e eklemeyin. Proje kökünde `docker compose up --build -d backend` ve ardından `docker compose exec backend alembic upgrade head` çalıştırılır. Analiz alanlarını ekleyen migration sürümü `5c7437e84d04`.

Profilde **Müzik profilimi oluştur** düğmesi bağlı Spotify hesabı varsa yaklaşık son altı ayın en fazla 10 şarkı ve 10 sanatçı adını analiz eder. Hesap bağlı değilse kullanıcı Spotify kataloğunda arama yaparak 3–5 sanatçı ve 3–5 şarkı seçer. Katalog araması mevcut Spotify uygulama kimlik bilgileriyle çalışır. Bağlı hesaplarda da **Favorilerimi seçeyim** kullanılabilir. İstek analiz için adları OpenAI'a gönderir. Doğrulanmış yedi tür puanı ve yorum, tamamlanan analizde `music_profiles` tablosuna kaydedilir.

JWT ile korunan `GET /music-profile/me` kayıtlı analizi, `POST /music-profile/analyze` ise `source` alanına göre Spotify veya elle giriş analizini döndürür. Spotify analizinde gövde `{"source":"spotify"}` olur. Form seçiminde `source` değeri `manual` olur ve `favorite_artist_ids` ile `favorite_track_ids` dizileri, seçilen Spotify ID'leriyle gönderilir. İsim ve kapak bilgileri backend tarafından mevcut katalogdan okunur; eksik kayıtlar Spotify'dan doğrulanır.

Başarılı DNA analizinde kullanılan şarkı/sanatçılar `tracks`, `artists` ve `track_artists` tablolarına kaydedilir. Spotify ID'si zaten varsa aynı kayıt kullanılır. `music_profile_artists` ve `music_profile_tracks` tabloları, `music_profiles.id` üzerinden ilk üç sanatçı ve ilk üç şarkıyı yerel katalog ID'lerine bağlar. Spotify sırası veya formdaki seçim sırası korunur. Puanlar, katalog ve favori bağlantıları aynı transaction'da güncellenir. Hata veya yetersiz veri eski favorileri değiştirmez.

Favoriler kendi profiline, ayrıca mevcut karşılıklı takip kuralıyla diğer profillere eklenir. Yeni migration `e6b1937a42c0` için `docker compose exec backend alembic upgrade head` çalıştırın. Önceki DNA kayıtlarında favori bilgisi yoktur; kullanıcı DNA'sını bir kez güncellediğinde üçlü listeler oluşur. Test komutu `docker compose exec -e PYTHONPATH=/code backend python tests/test_music_profile_favorites.py` geçici bir PostgreSQL veritabanında çalışır, Spotify ve OpenAI çağrılarını taklit eder.

## Spotify bağlantısının diğer profillerde gösterilmesi

`GET /users/{user_id}` profil yanıtı `spotify_visible`, `spotify_connected` ve `spotify_profile_url` alanlarını içerir. Spotify kartı ve bağlantı bilgisi yalnız karşılıklı takipte veya hesap sahibine gösterilir; diğer ziyaretçilere bağlantı durumu `false`, adres `null` döner. Token'lar ve hesap eşleştirme kimliği bu yanıta eklenmez. Spotify'ın `/me` yanıtındaki `external_urls.spotify` adresi varsa “Spotify’da aç” düğmesi görüntülenir. Hesap eşleştirmede kullanılan `account_id` değeriyle profil URL'si üretilmez.

Yeni `c7e2a1049b63` migration'ı `spotify_accounts.spotify_profile_url` alanını ekler; mevcut hesap ve token kayıtları korunur. Ekip üyeleri güncel kodu aldıktan sonra `docker compose exec backend alembic upgrade head` çalıştırmalıdır. Yeni bağımlılık veya ortam değişkeni yoktur.

Önceden bağlanan hesaplarda profil adresi kayıtlı değildir. Kullanıcı kendi profilindeki **Profil bağlantısını güncelle** düğmesiyle aynı hesabı yeniden yetkilendirebilir; bağlantıyı kaldırması gerekmez. Bu işlem tamamlanana kadar diğer profiller bağlantının varlığını gösterir, açma düğmesi göstermez. Spotify adres göndermiyorsa da yanlış bir adres tahmin edilmez.

Kontroller: `docker compose exec -e PYTHONPATH=/code backend python tests/test_follow.py` geçici PostgreSQL veritabanında profil görünürlüğü, callback kayıt/güncelleme ve bağlantı kaldırmayı test eder; uygulama veritabanına test kaydı yazmaz. `docker compose exec backend python -m unittest discover -s tests -p test_spotify_profile.py -v` URL ayrıştırmasını gerçek Spotify isteği yapmadan kontrol eder.

Spotify entegrasyonlu sosyal müzik eşleştirme uygulaması. MVP tasarımı kullanıcı hesabı, müzik analizi ve uyumu, takip, şarkı gönderileri, beğeni, yorum, şarkı mesajları, günlük streak ve rozetleri kapsar. Spotify bağlantısı isteğe bağlıdır. Müzik uyumu, yapay zekâ (AI) destekli müzik analizi sonucunda oluşturulan 0–10 arası tür puanlarından hesaplanacaktır. Çalma listeleri MVP kapsamı dışındadır.

## Mevcut durum

Docker üzerinde FastAPI ve PostgreSQL ile Expo/React Native başlangıç ekranı hazırdır. 15 uygulama tablosunun modelleri, ilişkileri ve ilk Alembic migration dosyası hazırdır. Yeni kurulumda tablolar aşağıdaki migration adımıyla oluşturulur. Kayıt/giriş, current_user ve token iptali hazırdır. Auth güvenliği için ayrıca iki teknik tablo kullanılır. Spotify entegrasyonu ve sosyal API özellikleri henüz uygulanmadı.

## Gereksinimler

- Git, Docker Desktop (Linux containers / WSL 2 motoru açık).
- Frontend için Node.js 24 ve npm.
- Android Studio, Android SDK ve Device Manager'da oluşturulmuş Android emülatörü.

Backend için bilgisayara ayrıca Python veya PostgreSQL kurmak gerekmez. Backend ve DB Docker'da; Expo ve Android emülatörü bilgisayarda çalışır. Compose frontend'i başlatmaz.

## 1. Projeyi alın

GitHub deposunu klonlayın veya ekipten proje klasörünü alın. Terminali `docker-compose.yml` dosyasının bulunduğu proje kökünde açın. Komutlar Windows PowerShell içindir.

**Depo yapısı hakkında:** Bu rehber hazırlanırken `.git` yalnızca `frontend/` altındaydı. Yalnız bu depoyu paylaşmak backend, Compose ve kökteki README'yi paylaşmaz. Tam kurulumun ekipte paylaşılması için proje kökünü kapsayan depo düzeni gerekir. Mevcut frontend geçmişi korunarak ayrıca düzenlenmelidir; bu çalışma Git deposunu taşımadı veya yeni depo oluşturmadı.

```text
music-app/
  docker-compose.yml
  README.md
  .gitignore
  backend/
    Dockerfile
    .dockerignore
    .env.example
    requirements.txt
    app/main.py
    app/database/session.py
  frontend/
    .env.example
    .gitignore
    App.tsx
    package.json
    package-lock.json
```

## 2. Ortam dosyalarını hazırlayın

İlk kurulumda proje kökünde çalıştırın. Dosyalar zaten varsa üzerlerine kopyalamayın; eksik alanları örneklerden ekleyin.

```powershell
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
```

`frontend/.env` Android Studio emülatörü için şu değeri içermeli:

```dotenv
EXPO_PUBLIC_API_URL=http://10.0.2.2:8000
```

Bu değişken ileride API isteklerinde kullanılmak üzere hazırlanmıştır. `EXPO_PUBLIC_` değerleri uygulamaya gömülür; parola, Spotify client secret veya özel token yazmayın. Şarkı arama ve paylaşma için backend’de Spotify uygulama kimlik bilgileri gerekir.

## 3. Backend ve PostgreSQL

Docker Desktop'ı açıp motor hazır olana kadar bekleyin. Proje kökünde:

```powershell
docker compose up --build -d
docker compose ps
```

İlk çalıştırmada imajlar ve Python bağımlılıkları indirilir. Bir süre sonra iki servis için `Up`, yalnız `music_db` için ayrıca `(healthy)` beklenir.

| Servis | Bilgisayardan | Docker ağı içinde |
| --- | --- | --- |
| API | http://localhost:8000 | backend:8000 |
| PostgreSQL | 127.0.0.1:5433 | db:5432 |

DB istemcisi (ör. pgAdmin) için mevcut yerel geliştirme bilgileri:

| Alan | Değer |
| --- | --- |
| Host | 127.0.0.1 |
| Port | 5433 |
| Database | music_app |
| Username | music_user |
| Password | music_dev_2026 |

Bilgisayardaki başka PostgreSQL kurulumu ile çakışmaması için host portu 5433 seçildi. Backend Docker içinde `db:5432` kullanır. Compose'daki `DATABASE_URL`, backend `.env` değerine önceliklidir. Yukarıdaki bilgiler Compose'da bulunan ortak yerel geliştirme değerleridir; gerçek ortam parolaları değildir. Üretim dağıtımı ve gerçek sırların ortam değişkenlerine taşınması ayrıca yapılandırılmalıdır.

### Tabloları ilk kurulumda oluşturun

Servisler açıldıktan sonra proje kökünde çalıştırın:

```powershell
docker compose exec backend alembic upgrade head
docker compose exec backend alembic current
docker compose exec backend alembic check
```

İlk migration `377e7021c7c0` sürümüdür. Daha yeni migration yoksa `current` çıktısında `377e7021c7c0 (head)` görünür. `check` çıktısında `No new upgrade operations detected.` beklenir. Ekip üyeleri yeniden `alembic init` veya ilk migration için `revision` çalıştırmaz; depodaki dosyaları kullanır.

### pgAdmin ile tabloları ve verileri görüntüleme

Bu adımlar bilgisayara kurulu pgAdmin içindir. Veritabanı Docker'da, pgAdmin yalnız yönetim istemcisi olarak çalışır.

1. **Servers → sağ tık → Register → Server** seçin.
2. **General → Name:** `Music App (Docker)` yazın; bu yalnız bağlantının görünen adıdır.
3. **Connection** sekmesine aşağıdaki bilgileri girip kaydedin.

| Alan | Değer |
| --- | --- |
| Host name/address | 127.0.0.1 |
| Port | 5433 |
| Maintenance database | music_app |
| Username | music_user |
| Password | music_dev_2026 |

4. **Music App (Docker) → Databases → music_app → Schemas → public → Tables** yolunu açın. Gerekirse **Tables → Refresh** seçin.
5. Sütunları görmek için tablo altındaki **Columns** bölümünü açın. Veriler için tabloya sağ tıklayıp **View/Edit Data → All Rows** seçin.

Güncel migration'lardan sonra 15 iş tablosu, 2 auth teknik tablosu ve sürüm kaydını tutan `alembic_version` görünür. Henüz kayıt eklenmediyse uygulama tablolarının boş olması normaldir.

pgAdmin'deki `PostgreSQL 18` gibi başka bir bağlantı, bilgisayara ayrıca kurulmuş farklı bir PostgreSQL sunucusu olabilir. Biz Docker'daki PostgreSQL 17'yi kullanıyoruz. **Register Server yeni veritabanı sunucusu kurmaz; mevcut sunucuya bağlantı kaydeder.**

### Docker kapanınca bağlantı ve veriler

- Docker Desktop veya `music_db` konteyneri kapanırsa pgAdmin bağlantısı kesilir; backend de DB'ye erişemez. pgAdmin'i açık tutmak veritabanını çalışır tutmaz.
- Tablolar ve veriler Docker'ın `postgres_data` named volume'ünde saklanır. Normal kapatma ve `docker compose down` bunları silmez.
- Yeniden çalışmak için Docker Desktop'ı açın, proje kökünde `docker compose up -d` çalıştırın. DB hazır olduktan sonra pgAdmin'den yeniden bağlanın.
- **`docker compose down -v` veya DB volume'ünü Docker Desktop'tan silmek verileri siler.**
- Her ekip üyesinin yerel Docker veritabanı ve kayıtları ayrıdır. GitHub kodu ve migration dosyalarını paylaşır; başka bir geliştiricinin DB kayıtlarını taşımaz. Migration'lar aynı tablo yapısını oluşturur, aynı verileri değil.

Parola hatasında önce bağlantı bilgilerini kontrol edin. Gerekirse proje kökünde:

```powershell
docker compose exec db psql -U music_user -d music_app
```

PostgreSQL terminalinde `\password music_user` çalıştırıp yerel geliştirme parolasını `music_dev_2026` olarak iki kez girin; karakterler görünmez. `\q` ile çıkıp pgAdmin'deki kayıtlı parolayı da güncelleyin. Bu işlem tabloları/verileri silmez. Compose'daki parola değerini değiştirmek, daha önce oluşturulmuş volume'deki kullanıcı parolasını otomatik değiştirmez.

## 4. Bağlantıyı test edin

Tarayıcıda açın:

- http://localhost:8000/ → API başlangıç mesajı
- http://localhost:8000/docs → Swagger; endpoint seçip **Try it out → Execute** ile deneyin.

Bu kontrol yalnız API'nin çalıştığını gösterir; DB bağlantısını test etmez. PostgreSQL ilk açılışta boş `music_app` veritabanını oluşturur; uygulama tabloları `alembic upgrade head` ile oluşturulur.

## 5. Android uygulaması

Android Studio → Device Manager üzerinden emülatörü açın. Yeni terminalde proje kökünden:

```powershell
cd frontend
npm ci
npm run android
```

`npm ci`, depodaki `package-lock.json` dosyasına göre bağımlılıkları kurar. `node_modules` GitHub'a gönderilmez; her geliştiricide yerel oluşturulur. Expo CLI bir istemci kurulumu isterse yönlendirmesini izleyin. Mevcut uygulama yalnız **Music App** başlangıç yazısını gösterir; otomatik API isteği göndermez.

| Cihaz | EXPO_PUBLIC_API_URL |
| --- | --- |
| Android Studio emülatörü | http://10.0.2.2:8000 |
| Aynı Wi-Fi ağındaki fiziksel telefon | http://BILGISAYARIN_YEREL_IP_ADRESI:8000 |

Emülatörde `localhost` emülatörün kendisidir. Telefon için `ipconfig` ile aktif ağın IPv4 adresini bulun ve `.env` değerini değiştirin. Bilgisayar ve telefon aynı ağda olmalı; gerekirse Windows Güvenlik Duvarı'nda özel ağ için backend ve Expo erişimine izin verin. Bu rehber Android içindir; web kullanımı için ayrıca web bağımlılıkları ve backend CORS ayarları gerekebilir.

`.env` değişince Expo'yu `Ctrl+C` ile durdurup yeniden açın. Eski değer kalırsa:

```powershell
npm start -- --clear
```

Sonra terminalde `a` tuşuyla Android'i açın.

## Günlük çalışma ve veriler

Proje kökünde `docker compose up -d`, frontend klasöründe `npm run android` çalıştırın. Bağımlılıklar/lockfile değişmedikçe tekrar `npm ci` gerekmez. Backend kodu volume ile bağlanır ve reload açıktır. Python bağımlılıkları veya Dockerfile değişirse `docker compose up --build -d` kullanın.

```powershell
docker compose logs -f backend
docker compose logs --tail 50 backend db
docker compose down
```

Log takibinden `Ctrl+C` ile çıkın. `docker compose down` PostgreSQL verilerini korur. **`docker compose down -v` volume'ü ve yerel veritabanını siler.**

## Model ve migration geliştirme planı

Tasarımın 15 tablosu: `users`, `spotify_accounts`, `music_profiles`, `tracks`, `artists`, `track_artists`, `follows`, `posts`, `post_likes`, `comments`, `song_messages`, `streaks`, `daily_exchanges`, `badges`, `user_badges`.

Hedef istek akışı: Router → Controller → gerektiğinde Service → SQLAlchemy Model/Session → PostgreSQL. `schemas` istek/yanıt doğrulamasını, `core` ortak ayarları yönetir. Bu klasörler henüz tam olarak oluşturulmadı; çalışan giriş dosyası `backend/app/main.py`.

Base, modeller ve Alembic yapılandırması hazırdır. Aşağıdaki revision komutu yalnız yeni bir şema değişikliği geliştirildiğinde kullanılır. Yeni kurulumda tekrar revision üretmeyin; yalnız mevcut migration için `upgrade head` çalıştırın:

```powershell
docker compose exec backend alembic revision --autogenerate -m "describe schema change"
# Üretilen migration dosyasını kontrol ettikten sonra:
docker compose exec backend alembic upgrade head
```

Migration dosyalarını Git'e ekleyin. Ekip arkadaşları yeni migration'ı aldıktan sonra `upgrade head` çalıştırır; aynı değişiklik için yeniden revision üretmez.

## GitHub paylaşım kuralları

- Ekleyin: kaynak kod, README, Compose/Dockerfile, `.env.example`, `package.json`, **`package-lock.json`**, `requirements.txt` ve ileride migration dosyaları.
- Eklemeyin: `node_modules`, `.env`, `.expo`, Python cache/venv, build çıktıları, yerel DB ve imzalama anahtarları.

`.gitignore` zaten takip edilen dosyaları kendiliğinden kaldırmaz. Paylaşmadan önce ilgili depo kökünde `git status --short` ve `git ls-files` ile kontrol edin. Gerçek bir anahtar daha önce paylaşılmışsa yenileyin.

## Sorun giderme

| Sorun | Kontrol |
| --- | --- |
| Docker engine / named pipe hatası | Docker Desktop'ı açıp Linux motorunun hazır olmasını bekleyin. |
| Port kullanımda | DB için host portu 5433. Doluysa Compose'da yalnız soldaki host portunu değiştirin; backend `db:5432` kalır. |
| Backend açılmıyor | `docker compose ps` ve `docker compose logs --tail 50 backend db` çıktısını inceleyin. |
| Network request failed | Önce bilgisayarda `http://localhost:8000/` açılıyor mu bakın; frontend `.env`, emülatör IP'si ve ağ erişimini kontrol edin. |
| API adresi undefined | `frontend/.env` içine `EXPO_PUBLIC_API_URL` yazıp Expo'yu yeniden başlatın. |
| npm ci başarısız | Node/npm ve package.json/lockfile uyumunu kontrol edin; lockfile'ı silmeden ekip ile çözün. |
| DB başlangıç parolası değişti ama giriş olmuyor | Başlangıç değişkenleri yalnız ilk boş volume'de uygulanır. Mevcut DB kullanıcısının parolası ayrıca güncellenmelidir. |


## Modeller ve elle SQL sorguları

SQLAlchemy modelleri `app/models` altında şema tanımı olarak kullanılır. Alembic `Base.metadata` üzerinden `revision --autogenerate` ve `alembic check` çalıştırmaya devam eder; otomatik üretilen migration mutlaka incelenir.

Elle SQL yazılan API/controller işlemlerinde `app.database.connection.get_db` kullanılır; bu dependency Psycopg bağlantısı verir. `app.database.session.get_db` ise SQLAlchemy Session verir. İki bağlantı tipi birbirinin yerine kullanılmaz. Psycopg sorgularında kullanıcı girdileri `%s` parametreleriyle ayrı gönderilir. Böylece şema model tabanlı yönetilirken API sorguları elle yazılabilir.


## Auth güvenlik akışı

Kayıt/giriş ve current_user akışı Psycopg ile elle yazılmış parametreli SQL kullanır; şema ve migration'lar SQLAlchemy modelleriyle yönetilmeye devam eder.

- `POST /auth/register`: Yeni hesapta **201** ve kayıt başarılı mesajı, kullanılan e-posta veya kullanıcı adında **409** ve anlaşılır uyarı döner. Kullanıcı/ID döndürmez. Bu kullanıcı deneyimi tercihi, hesap varlığının anlaşılmasına izin verir; deneme sınırları uygulanmaya devam eder. E-posta doğrulama henüz uygulanmadı.
- `POST /auth/login`: Başarılı girişte 60 dakikalık JWT verir ve `auth_sessions` kaydı oluşturur.
- `GET /auth/me`: İmzayı, claim'leri, kullanıcıyı ve iptal edilmemiş DB oturumunu doğrular.
- `POST /auth/logout`: Bearer token'a ait oturumu hemen iptal eder.
- `POST /auth/logout-all`: Giriş yapmış kullanıcının mevcut tüm oturumlarını iptal eder. Daha sonra yapılan yeni bir giriş yeni oturum açabilir.
- `POST /auth/change-password` oturum sahibinin `current_password` ve `new_password` alanlarını alır. Başarılı değişiklik 204 döndürür ve tüm oturumları kapatır.
- `POST /auth/delete-account` oturum sahibinin `current_password` alanını ve `confirm: true` onayını alır. Başarılı silme 204 döndürür. Yanlış mevcut şifre iki işlemde de 403 döndürür.

Token'ın yalnız cihazdan silinmesi yerine logout endpoint'i çağrılmalıdır. İptal, sonraki isteklerde geçerlidir; halihazırda işlemekte olan bir isteği geri alamaz. Eski, oturum kaydı olmadan üretilmiş JWT'ler reddedilir; tekrar giriş gerekir. Refresh token henüz yoktur, token süresi dolunca tekrar giriş yapılır. Frontend token'ı cihazın güvenli saklama alanında tutmalı, loglamamalıdır.

`b91d62f083a4` migration'ı iki teknik tablo (`auth_sessions`, `auth_rate_limits`) ekler; toplam 17 uygulama/teknik tablo olur (ayrıca alembic_version). Kullanıcı e-postası ve adı için lower(...) benzersiz indeksleri eklenir. Harf farkıyla çakışan mevcut kullanıcılar varsa migration durur; kayıtları silmez veya birleştirmez. Eski migration'ları düzenlemeyin.

### İki teknik tablo neden var?

Bu tablolar sosyal özelliklerin verilerini değil, auth güvenliğinin durumunu tutar. Kayıt/giriş yapmak için teknik olarak zorunlu değiller; ancak mevcut token iptali ve deneme sınırı uygulaması bunlara bağlıdır.

#### auth_sessions — Bu oturum hâlâ geçerli mi?

| Alan | Anlamı |
| --- | --- |
| `id` | JWT içindeki benzersiz `jti` ile eşleşen oturum kimliği |
| `user_id` | Oturumun sahibi; `users.id` foreign key'i |
| `created_at` | Oturumun açıldığı zaman |
| `expires_at` | Oturumun biteceği zaman |
| `revoked_at` | İptal edilmediyse NULL, çıkış yapıldıysa iptal zamanı |

Başarılı her giriş ayrı JWT ve oturum kaydı oluşturur. JWT'nin tamamı, düz parola veya parola hash'i bu tabloda tutulmaz. Korumalı istekte önce JWT doğrulanır; ardından `sub` ile kullanıcı ve `jti` ile aktif oturum bulunur. Süresi dolan veya iptal edilmiş oturum 401 döndürür.

`logout` yalnız kullanılan token'ın oturumunu, `logout-all` ise kullanıcının mevcut tüm oturumlarını iptal eder. Satır hemen silinmez; `revoked_at` doldurulur. Bu kontrol olmadan token'ı telefondan silmek, ele geçirilmiş kopyasını sunucuda geçersiz kılmaz; token süresi dolana kadar kullanılabilir.

#### auth_rate_limits — Çok fazla deneme yapıldı mı?

| Alan | Anlamı |
| --- | --- |
| `key` | İşlem türü ve IP/e-posta üzerinden üretilen HMAC kimliği; ham IP/e-posta veya token değildir |
| `attempts` | İlgili zaman penceresindeki deneme sayısı |
| `reset_at` | Sayacın yeni pencere için sıfırlanabileceği zaman |

Kayıtta ayrı bir IP sayacı; girişte hem IP hem e-posta sayacı kontrol edilir. Tek bir giriş bu nedenle birden fazla sayaç satırını etkileyebilir. `attempts=2` iki yanlış parola demek değildir; başarılı girişler de sayılır. Sayaç sınırı aşılırsa parola doğrulamasına geçmeden 429 ve `Retry-After` döner. IP sınırı önce aşılırsa hesap sayacı o istekte artırılmaz.

Sayaçlar PostgreSQL'de tutulduğu için backend yeniden başlatıldığında kaybolmaz ve farklı worker'lar aynı sınırları paylaşır. Bu tablo kaldırılacaksa Redis veya API gateway gibi başka bir deneme sınırı mekanizması kurulmalıdır. Token'ın 60 dakikalık süresiyle deneme sayacının 15 dakikalık penceresi farklı ayarlardır.

### Kısa işlem akışı

```text
Kayıt → IP limiti → Pydantic doğrulaması → Argon2 hash → SQL INSERT
      → Yeni hesapsa 201; e-posta/kullanıcı adı kullanımda ise 409

Giriş → IP ve hesap limiti → Kullanıcı sorgusu → Parola doğrulama
      → auth_sessions kaydı + 60 dakikalık JWT

Korumalı istek → Bearer JWT doğrulama → Kullanıcı + aktif oturum kontrolü
              → current_user veya 401

Çıkış → JWT ve oturum kontrolü → revoked_at güncellenir → 204
      → Aynı token ile sonraki korumalı istek 401
```

Swagger'da login yanıtındaki token otomatik uygulanmaz. **Authorize** alanına yeni access_token değerini tırnaksız ve başına Bearer yazmadan girin. `/auth/me` için 200, ardından `/auth/logout` için 204 ve aynı token ile tekrar `/auth/me` için 401 beklenir.

Güncelleme/kurulum sırası:

```powershell
docker compose up --build -d
docker compose exec backend alembic upgrade head
docker compose exec backend alembic check
```

Migration tamamlanmadan auth istekleri göndermeyin. Yeni ayarlar config varsayılanlarıyla çalışır; `.env.example` bunları gösterir. Gerçek SECRET_KEY yalnız backend `.env` içinde kalır.

Deneme sınırları PostgreSQL'de atomik sayaçlarla tutulur; backend worker'ları ve yeniden başlatmalar arasında paylaşılır. Varsayılan 15 dakikalık pencerede IP başına 10 kayıt, 30 giriş ve e-posta başına 10 giriş denemesi vardır. Başarılı girişler de sayılır; limit dolunca `429` ve `Retry-After` döner. Sayaç anahtarlarında ham IP/e-posta yerine HMAC tutulur. Süresi dolan sayaçlar aralıklı ve sınırlı sayıda temizlenir. Süresi dolan oturumlar kullanıcının sonraki başarılı girişinde temizlenir; büyük dağıtımlarda periyodik temizlik ayrıca planlanmalıdır.

Yerel HTTP geliştirmede `REQUIRE_HTTPS=false` kalır. **Gerçek dağıtımda TLS/HTTPS kurulmalı ve REQUIRE_HTTPS=true yapılmalıdır; bu ayar tek başına sertifika veya TLS sunucusu kurmaz.** Varsayılan Docker komutu `--no-proxy-headers` ile dışarıdan gelen forwarded başlıklarına güvenmez. TLS bir reverse proxy'de sonlandırılıyorsa yalnız gerçekten kullanılan proxy IP'lerini güvenilir kılacak Uvicorn ayarını deployment'a özel yapılandırın ve backend'e doğrudan dış erişimi kapatın. Her IP'ye (`*`) güvenmeyin. Proxy yanlış yapılandırılırsa istemci IP'si ortak görünür ve kullanıcılar aynı limiti paylaşır.

Auth yanıtları `no-store` ile döner; doğrulama hataları ham parola girdisini içermez. E-posta doğrulama, parola sıfırlama, MFA ve refresh token bu değişikliğin parçası değildir.

### Auth testleri

Testler `backend/tests/test_auth_security.py` dosyasındadır. `requirements-dev.txt` bağımlılıklarını yüklemiş backend ortamında `python tests/test_auth_security.py` çalıştırılır. Test DB rolü CREATEDB yetkisi gerektirir. Script benzersiz isimli ayrı test DB'si oluşturur, mevcut migration'ları orada uygular, test sonunda yalnız bu DB'yi siler. Gerçek uygulama verileri üzerinde test kayıtları oluşturmaz.


## Hesap ayarları

**Profil → Ayarlar** üzerinden hesap bilgileri düzenlenebilir, şifre değiştirilebilir, oturum kapatılabilir ve hesap silinebilir. Şifre değiştirme ve hesap silme mevcut şifreyle doğrulanır. Silme ekranı işlemin kapsamını gösterir ve kullanıcıdan kalıcı silmeyi onaylamasını ister.

Silme, hesabın uygulama veritabanındaki oturumlarını, profilini, Spotify bağlantısını, gönderilerini, yorumlarını, beğenilerini, takiplerini, mesaj isteklerini ve iki taraflı sohbetlerini tek işlemde kaldırır. Hesaba ait gönderilere yapılan yorum ve beğeniler de kaldırılır. Hesapla bağlantılı seri, rozet ve bildirim kayıtları temizlenir. Spotify şarkı kataloğu ve diğer kullanıcıların bağımsız gönderileri korunur. Supabase profil görsellerinin dosya temizliği depolama tarafında ayrıca yönetilir.

`f51bb8c9140a` migration’ını uygulamak için proje kökünden `docker compose exec backend alembic upgrade head` çalıştırın. Migration yalnızca yabancı anahtarların silme davranışını değiştirir. Silinen hesap ve içerik bu migration geri alınarak kurtarılamaz. Yeni bağımlılık veya ortam değişkeni gerekmez.

## Spotify şarkı arama ve müzik gönderileri

JWT ile giriş yapan kullanıcı Paylaş sekmesinde Spotify kataloğunu arar, bir şarkı seçer ve en fazla 500 karakterlik isteğe bağlı açıklamayla paylaşır. Arama 2–100 karakter, 350 ms debounce ve 10 sonuçluk sayfalar kullanır. Profilde kapak, şarkı, sanatçı, albüm, açıklama ve paylaşım zamanı gösterilir. Gönderi sahibi onay vererek kendi gönderisini silebilir. Silme işlemi gönderiye ait yorum ve beğenileri de kaldırır.

Backend API sözleşmesi

| Endpoint | İşlem |
| --- | --- |
| `GET /spotify/tracks/search?q=...&limit=10&offset=0` | `{items, next_offset}` ile katalog araması |
| `POST /posts` | `{request_id, spotify_track_id, caption}` ile paylaşım |
| `GET /users/{user_id}/posts?limit=20&offset=0` | `{items, total, next_offset}` ile profil gönderileri |
| `DELETE /posts/{post_id}` | Sahibi için silme, 204; başkası için 403 |

Bütün uçlar uygulama Bearer JWT’sini gerektirir. `request_id` istemcinin ürettiği UUID’dir. Aynı kimlik ve aynı içerikle yeniden deneme aynı gönderiyi döndürür. Aynı kimlikle farklı içerik 409 alır. Yeni bir paylaşım için yeni kimlik kullanılır. Arka arkaya aynı şarkıyı bilinçli paylaşmak mümkündür. İstemciden şarkı başlığı veya sanatçı bilgisi kabul edilmez. Backend, Spotify’dan şarkıyı doğrular ve mevcut `tracks`, `artists`, `track_artists`, `posts` tablolarına transaction içinde yazar. Spotify kimliklerindeki mevcut benzersiz indeksler tekrar kayıt oluşturulmasını engeller.

Spotify katalog erişimi Client Credentials kullanır. Backend’in yerel `.env` dosyasında mevcut `SPOTIFY_CLIENT_ID` ve `SPOTIFY_CLIENT_SECRET` alanları doldurulmalı ve backend yeniden oluşturulmalıdır. Anahtarlar frontend’e eklenmez. Katalog erişimi kişisel Spotify hesap bağlantısını gerektirmez. Aramalar Türkiye pazarı (`TR`) için yapılır. Spotify geliştirme modu ve uygulama erişim kısıtları canlı API sonucunu etkileyebilir. Kaynak ve bağlantı sözleşmeleri [Spotify arama referansı](https://developer.spotify.com/documentation/web-api/reference/search) ve [Client Credentials rehberi](https://developer.spotify.com/documentation/web-api/tutorials/client-credentials-flow) üzerinden kontrol edildi.

Bu özellik yeni bağımlılık, ortam değişkeni veya migration eklemez. Talha’nın Spotify bağlantı değişiklikleri güncel olmalı ve mevcut migration’lar `c7e2a1049b63` sürümüne uygulanmış olmalıdır. Kendi yerel ortamınızda proje kökünden `docker compose up --build -d`, ardından `docker compose exec backend alembic upgrade head` çalıştırın. Veritabanını sıfırlamayın.

Kontroller

```bash
# backend ortamında; script kendi geçici test DB’sini oluşturup siler
python tests/test_posts.py
python -m unittest discover -s tests -p test_spotify_catalog.py
# frontend klasöründe
npm run typecheck
npm run lint
node --test tests/*.test.cjs
```

Spotify HTTP testlerde mock edilir. `test_posts.py` gerçek PostgreSQL ve JWT kullanır, DB rolünde CREATEDB yetkisi gerekir. Canlı kabul kontrolünde iki farklı hesapla açıklamalı/açıklamasız paylaşım, profil görünümü, yalnız sahibin silmesi, boş arama ve Spotify erişim hatası denenmelidir.

### Gönderi beğenileri ve yorumları

`POST /posts` yanıtı ve `GET /users/{user_id}/posts` listesindeki her gönderi `like_count`, `comment_count` ve `is_liked` alanlarını döndürür. `is_liked`, JWT’deki kullanıcının beğeni durumudur. Aynı alanlar aşağıdaki sözleşmede `engagement` olarak geçer.

| Endpoint | İstek ve başarı yanıtı |
| --- | --- |
| `PUT /posts/{post_id}/like` | 200, engagement. Tekrarlamak sayacı artırmaz. |
| `DELETE /posts/{post_id}/like` | 200, engagement. Beğeni yoksa durum aynı kalır. |
| `GET /posts/{post_id}/comments?limit=20&offset=0` | 200, `{items, next_offset, engagement}`. Sınır 1–50, sıra `created_at DESC, id DESC`. |
| `POST /posts/{post_id}/comments` | `{content, request_id?}` → 201, `{comment, engagement}`. |
| `DELETE /posts/{post_id}/comments/{comment_id}` | 200, engagement. Yalnız yorumun yazarı silebilir. |

Her uç uygulamanın Bearer JWT’sini kullanır. Yorum metni kırpıldıktan sonra 1–500 karakter olmalıdır. İsteğe bağlı `request_id` bir UUID’dir. Aynı gönderi, yazar, kimlik ve içerikle yeniden deneme aynı yorumu döndürür. Aynı kimliğin başka bir yorum için kullanılması 409 döndürür. Yorum kaydı `id`, `user_id`, `username`, `profile_image_url`, `content` ve `created_at` alanlarını içerir. Oturum yoksa 401, başkasının yorumunu silme isteğinde 403, eksik gönderi veya yorumda 404, geçersiz UUID veya istek gövdesinde 422 döner.

Profil ve akış kartları frontend’deki ortak `PostCard` bileşenini kullanabilir. Bildirim entegrasyonu için backend’de `post_controller.py` içindeki `like_post`, `unlike_post`, `create_comment` ve `delete_comment` işlemleri hazırdır. Yeni bir beğeniyi tekrar istekten ayırmak için `like_post` içindeki `INSERT` sonrasında `cursor.rowcount == 1` kontrol edilebilir. `create_comment` aynı ayrımı mevcut `inserted` sonucuyla yapar.

Mevcut `e6b1937a42c0` şeması yeterlidir. Proje kökünde `docker compose up -d backend` ile backend’i başlatın ve Expo’yu yenileyin. Çalışan geliştirme servisi kodu otomatik yeniden yükler. Yeni migration, paket veya ortam değişkeni gerekmez. `docker compose run --rm --no-deps -T backend python tests/test_posts.py` beğeni ve yorum senaryolarını ayrı geçici PostgreSQL veritabanında çalıştırır.

### Mesajlaşma

Başka bir kullanıcının profilindeki **Mesaj gönder** düğmesi sohbeti açar. Alttaki alan yazılı mesaj göndermek için kullanılır. **+** düğmesi Spotify şarkı aramasını açar. Karşılıklı takip veya kabul edilmiş bir mesaj isteği varsa içerik doğrudan sohbet geçmişine eklenir. Diğer durumlarda ilk içerik **Ana Sayfa → Mesajlar → Gelen istekler** ekranında alıcının kararını bekler. Alıcı isteği kabul ettiğinde içerik geçmişe girer ve iki taraf mesajlaşabilir. Ret kararı sohbet açmaz.

Yeni istek Bildirimler’den Gelen istekler’e açılır. İlk doğrudan mesaj için **Sohbet başlattı** bildirimi sohbete açılır. Sohbet satırı o sohbetteki okunmamış mesaj sayısını gösterir. 9'u aşan sayılar **9+** olarak görünür. Ana sayfadaki Mesajlar sayacı her okunmamış sohbeti bir kez sayar ve bekleyen istekleri de ekler. Uygulama açıkken sayaçlar yaklaşık 10 saniyede bir güncellenir. Sohbet açılıp geçmiş yüklenince okunmamış mesajlar ve ilgili bildirimler okundu işaretlenir.

| JWT gerektiren uç | Sözleşme |
| --- | --- |
| `POST /messages` | `receiver_id`, UUID `request_id` ve `message_type` alır. `song` için `spotify_track_id`, `text` için kırpıldığında 1–2000 karakter olan `text_content` gönderilir. Tür belirtilmezse eski şarkı istekleri `song` olarak işlenir. Yanıt `id` ve `status` döndürür. |
| `GET /messages` | Son mesaja göre sıralı, `limit`, `offset` ve `next_offset` ile sayfalı sohbet listesi. Her sohbet kendi `unread_count` alanını döndürür. |
| `GET /messages/requests` | Aynı sayfalama ile oturum sahibine gelen bekleyen istekler. |
| `GET /messages/requests/count` | Oturum sahibinin bekleyen istek sayısını `count` alanında döndürür. |
| `GET /messages/counts` | `pending_requests`, `unread_messages` ve `unread_conversations` sayaçları. |
| `PATCH /messages/requests/{request_id}` | Alıcı `status` alanında `accepted` veya `rejected` gönderir. Aynı karar güvenle tekrarlanabilir. |
| `GET /messages/with/{peer_id}` | Oturum sahibi ile belirtilen kişi arasındaki metin ve şarkılar, en yeniden eskiye. Önceki sayfa için yanıttaki `next_before` değeri `before` olarak gönderilir. `streak` alanı mevcut ve en uzun seriyi, iki tarafın bugünkü gönderim durumunu ve gece yarısına kalan saniyeyi döndürür. |
| `PATCH /messages/with/{peer_id}/read` | `through` mesajına kadar o kişiden gelen mesajları ve ilgili bildirimleri okundu işaretler. Daha yeni mesajlar okunmamış kalır. |

Gönderim durumu `sent`, `pending`, `accepted` veya `rejected` olabilir. Aynı içerik ve işlem kimliğiyle yapılan tekrar aynı sonucu döndürür. Aynı alıcıya ikinci bir bekleyen istek veya farklı bir işlemde aynı kimlik 409 döndürür. Kendine gönderim 422, alıcıya ait olmayan bir istek kimliği 404 döndürür. Şarkı bilgisi backend’de Spotify’dan doğrulanır. Okuma yanıtları `message_type`, `track` ve `text_content` alanlarını döndürür. İçeriğin türüne göre `track` veya `text_content` değerlerinden biri doludur.

Proje kökünde `docker compose exec backend alembic upgrade head` çalıştırın. `b72e48a1c930`, `song_messages` ve `song_message_requests` tablolarına metin desteği ile içerik kısıtını, bildirimlere `conversation_started` türünü ekler. Önceki kayıtlar `song` türüyle korunur. Yazılı mesaj veya istek varsa önceki şemaya geri dönüş veri kaybını önlemek için durdurulur. Yeni ortam değişkeni veya bağımlılık gerekmez.

`docker compose run --rm --no-deps -T backend python tests/test_messages.py` ayrı geçici PostgreSQL veritabanında mesaj ve istek senaryolarını çalıştırır. Spotify yanıtları testte temsili verilerle sağlanır.

### Karşılıklı şarkı serisi

İki kullanıcı `Europe/Istanbul` saatine göre aynı takvim gününde birbirine en az bir şarkı gönderirse o gün tamamlanır. Şarkı isteği kabul edildiği gün sayılır. Seri, bir gün tamamlanmadan geçtiğinde sıfırlanır ve sonraki tamamlanan gün yeniden 1’den başlar. Sohbet ekranı iki tarafın bugünkü durumunu ve en uzun seriyi gösterir.

Proje kökünde `docker compose exec backend alembic upgrade head` çalıştırın. `a6c4b2e98d31` migration’ı daha önce gönderilmiş şarkılardan günlük alışverişleri ve seri değerlerini hesaplar. Yeni bağımlılık veya ortam değişkeni gerekmez.

### Bildirim ve müzik profili migration birleştirmesi

Bildirim (`ae63b7d491c2`) ve müzik profili (`5c7437e84d04`) migration dalları `d82e41b90c73` ile birleşir. Docker servisleri çalışırken `docker compose exec backend alembic upgrade head` komutunu uygulayın. Her iki özellik korunur; veritabanını sıfırlamayın.

### Rozet kataloğu

`docker compose exec backend alembic upgrade head` komutu, `62ed4e7a19f0` migration’ı ile **Plak Beşlisi**, **Yeşil Işık** ve **Ritmimi Buldum** rozetlerini `badges` tablosuna ekler. Aynı komut yeni bir veritabanında kataloğu kurar. Görseller ortak Supabase Storage projesinin public `badges` bucket’ından okunur.

**Plak Beşlisi** profilinde beş yayımlanmış şarkı gönderisi olduğunda, **Yeşil Işık** Spotify hesabını bağladığında, **Ritmimi Buldum** ise ilk Müzik DNA’sı analizini tamamladığında kazanılır. Her rozet kullanıcıya bir kez verilir. Kazanılan rozet, bir gönderi silindiğinde veya Spotify bağlantısı kaldırıldığında profilde kalır.

Profil başlığı kazanılmış rozetlerin görsellerini gösterir. Görsele dokununca rozetin adı ve açıklaması açılır. `GET /users/{user_id}` yanıtındaki `badges` alanı kendi profilinde katalog ve kazanma durumunu, diğer profillerde kazanılmış rozetleri döndürür. `2c7f149de603` migration’ı kayıtlardaki mevcut başarılara rozet verir. Ekip güncel kodu aldıktan sonra proje kökünde `docker compose exec backend alembic upgrade head` çalıştırmalı.

## Ana sayfa akışı

JWT korumalı GET /posts/feed isteği tab=following ile yalnız takip edilen kişilerin gönderilerini yeniden eskiye getirir. tab=for-you kendi gönderilerini ve takip edilen yazarları dışarıda bırakır. Mevcut veri modelindeki gönderiler herkese açıktır.

Sana Özel puanı (1 + beğeni sayısı + 2 × yorum sayısı) / (2 + yaş_saat)^1.5 olarak hesaplanır. Eşit puanlar tarih ve kimlikle sıralanır. limit 1–50 (varsayılan 20), offset sıfır veya pozitif olabilir. Yanıt mevcut PostPage yapısını kullanır. Yeni tablo veya migration gerekmez.

Mobil ana sayfa iki sekme, yenileme, sayfalama, yüklenme, boş liste ve tekrar deneme durumlarını içerir. Beğeni ve yorum işlemleri mevcut PostCard bileşenini kullanır.

## Beğeni ve yorum bildirimlerinden gönderi açma

Bildirim listesi boş olabilen `post_id` alanını döndürür. Yeni `post_like` ve `post_comment` bildirimleri gönderiye bağlanır. Uygulama JWT korumalı `GET /posts/{post_id}` isteğiyle gönderiyi ve yorumlarını açar. Gönderi silindiğinde bağlı bildirimler de silinir ve okunmamış sayaçtan çıkar.

Güncel kodu aldıktan sonra `docker compose exec backend alembic upgrade head` çalıştırın. `71ad9e405bc2` mevcut yorumlardan gönderi bağlantısını doldurur. `6e9f420b1cd7` bağlı bildirimlerin gönderiyle birlikte silinmesini sağlar. Gönderi kimliği eksik olan geçmiş kayıtlar önceki bilgilendirme davranışını sürdürür.
