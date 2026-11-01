# Frontend klasör yapısı

Bu hazırlık yalnız klasörleri oluşturur; yeni ekran veya navigasyon eklemez. Mevcut başlangıç ekranı `App.tsx` içinde, uygulama girişi `index.ts` dosyasındadır.

```text
src/
  app/             # İleride yazılacak sayfalar ve navigasyon layout dosyaları
  components/
    ui/            # Ortak buton, input, kart gibi arayüz bileşenleri
  hooks/           # Tekrar kullanılabilir React hook'ları
  services/        # Backend API ve dış servis istekleri
  constants/       # Renkler, tema ve sabit değerler
  types/           # Ortak TypeScript tipleri
  utils/           # Tarih, biçimlendirme ve yardımcı fonksiyonlar
```

Boş klasörlerdeki `.gitkeep` dosyaları klasörlerin Git'te paylaşılması içindir. İlk gerçek dosyayı eklediğinizde kaldırabilirsiniz.

## Sayfaları yazarken

Projenin geliştirme kuralına göre navigasyonda Expo Router kullanılacak. Henüz kurulup etkinleştirilmedi. Ekran geliştirmesine başlarken Expo sürümüne uyumlu Router kurulumu yapılmalı, giriş `expo-router/entry` olarak ayarlanmalı ve `src/app/_layout.tsx` oluşturulmalıdır. O zamana kadar mevcut `App.tsx` çalışır.

- `src/app/index.tsx`: ileride açılış sayfası.
- `src/app/_layout.tsx`: ortak navigasyon ve provider'lar.
- `(auth)` route grubu: giriş ve kayıt sayfaları için önerilir.
- `(main)` route grubu: akış, keşfet, mesajlar, profil, streak, rozetler ve Spotify bağlantısı sayfaları için önerilir.
- `[id].tsx`: profil veya mesaj gibi kimliğe göre açılan detay sayfaları için kullanılabilir.

Bunlar dosya ve klasör önerileridir; şimdilik oluşturulmadı. Parantezli gruplar URL'ye eklenmez ve kendi başına yetkilendirme sağlamaz. Her sayfa default export edilen bir React bileşeni olmalıdır. Ortak bileşenleri ve yardımcı kodları `app` içine koymayın; Router onları sayfa olarak yorumlar. Navigasyon için `expo-router` paketindeki `Link`, `router` ve parametreler için `useLocalSearchParams` kullanılır.

API istekleri `services`, ortak API tipleri `types`, ekranlardan bağımsız hook'lar `hooks` altında tutulur. Ekranlara iş mantığı ve sabit API adresleri yaymak yerine bu ortak dosyalar kullanılır. API adresi `.env` içindeki `EXPO_PUBLIC_API_URL` üzerinden okunur; bu değişkene gizli bilgi yazılmaz.

## Çalıştırma ve kontrol

Backend kurulumu proje kökündeki README'dedir. Bu klasörde:

```powershell
npm ci
npm run android
npm run lint
npm run typecheck
```

Standart Android emülatör adresi `http://10.0.2.2:8000` değeridir. Yerel `.env` içinde `http://127.0.0.1:8000` kullanılıyorsa önce `adb reverse tcp:8000 tcp:8000` çalıştırılır; cihaz yeniden bağlandığında tekrarlamak gerekebilir.

Eski frontend Dockerfile kaldırıldı; frontend bilgisayarda çalışır. `assets` içindeki kullanılan ikonlar, lisans, geliştirme kuralları, `.env` ve bağımlılık dosyaları korunur. `node_modules`, `.expo` ve `.env` Git'e eklenmez.

Router kurulumu için resmi rehber: https://docs.expo.dev/router/installation/

## Auth entegrasyonu

- Kayıt `POST /auth/register`, giriş `POST /auth/login` ve kullanıcı bilgisi `GET /auth/me` uçlarına bağlıdır. Başarılı kayıt sonrası giriş yapılır; başarılı giriş gerçek kullanıcı profilini açar.
- Çıkış `POST /auth/logout` ile sunucu oturumunu iptal eder. Bağlantı hatasında tekrar denemek için oturum korunur. Token süresi bitince giriş ekranı açılır.
- Token yalnız uygulama belleğindedir; uygulama yeniden başlatılınca tekrar giriş gerekir. Kalıcı oturum saklama henüz eklenmedi.
- Profil düzenleme `PATCH /users/me` kullanır. Fotoğraf yükleme backend'de yoktur; cihazın yerel fotoğraf URI'si gönderilmez.
- `frontend/.env.example` dosyasını `frontend/.env` olarak kopyalayın. `EXPO_PUBLIC_API_URL` Android emülatörü için `http://10.0.2.2:8000`, fiziksel cihaz için bilgisayarın yerel ağ IP adresi olmalıdır. Backend'in cihazdan erişilebilir olması gerekir. Ortam değişkeni değişince Expo'yu yeniden başlatın.
- Bu entegrasyon mobil içindir; tarayıcıdan farklı origin ile API erişimi için backend CORS yapılandırması ayrıca gerekir.
- API istemcisi testleri: proje kökünde `node --test frontend/tests/auth.test.cjs`.
