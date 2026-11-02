# Frontend klasör yapısı

Uygulama girişi `index.ts`, oturum durumu ve ekran geçişleri `App.tsx` içindedir.

```text
src/
  components/
    ui/            # Ortak butonlar, form alanları ve auth yerleşimi
  lib/             # Renk paletleri, ortak oturum tipleri ve hata sınıfı
  screens/         # Login, Register, Profile ve EditProfile ekranları
```

API istekleri doğrudan ilgili ekran dosyasının içinde yönetilir. Giriş ve kullanıcı bilgisi `LoginScreen`, kayıt `RegisterScreen`, çıkış `ProfileScreen`, profil güncelleme `EditProfileScreen` içindedir. Her ekran kendi istek, hata ve yükleme durumunu yönetir; JSON isteklerinde 15, fotoğraf yüklemede 45 saniye zaman aşımı uygulanır. `App.tsx` sonuçları alıp ortak oturum durumunu günceller.

API adresi `.env` içindeki `EXPO_PUBLIC_API_URL` üzerinden okunur; bu değişkene gizli bilgi yazılmaz. Proje React Native kullandığı için stiller ekranlardaki ve ortak bileşenlerdeki `StyleSheet` tanımlarıyla yönetilir. Global CSS dosyası kullanılmaz. Frontend test dosyaları bulunmaz; statik kontroller aşağıdaki komutlarla çalıştırılır.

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

## Auth entegrasyonu

- Kayıt `POST /auth/register`, giriş `POST /auth/login` ve kullanıcı bilgisi `GET /auth/me` uçlarına bağlıdır. Başarılı kayıt sonrası giriş yapılır; başarılı giriş gerçek kullanıcı profilini açar.
- Çıkış `POST /auth/logout` ile sunucu oturumunu iptal eder. Bağlantı hatasında tekrar denemek için oturum korunur. Token süresi bitince giriş ekranı açılır.
- Token yalnız uygulama belleğindedir; uygulama yeniden başlatılınca tekrar giriş gerekir. Kalıcı oturum saklama henüz eklenmedi.
- Profil bilgileri `PATCH /users/me`, seçilen profil fotoğrafı `POST /users/me/avatar` üzerinden kaydedilir. Fotoğraf `file` alanıyla multipart olarak gönderilir; 5 MB sınırı ve yükleme göstergesi vardır. Yükleme sonrası dönen kullanıcı bilgileri oturuma aktarılır. Fotoğraf kaydedilip diğer bilgiler güncellenemezse durum açıklanır; tekrar kaydederken aynı fotoğraf yeniden yüklenmez. Supabase gizli anahtarı yalnız backend içinde kalır.
- `frontend/.env.example` dosyasını `frontend/.env` olarak kopyalayın. `EXPO_PUBLIC_API_URL` Android emülatörü için `http://10.0.2.2:8000`, fiziksel cihaz için bilgisayarın yerel ağ IP adresi olmalıdır. Backend'in cihazdan erişilebilir olması gerekir. Ortam değişkeni değişince Expo'yu yeniden başlatın.
- Bu entegrasyon mobil içindir; tarayıcıdan farklı origin ile API erişimi için backend CORS yapılandırması ayrıca gerekir.

## Mobil fotoğraf yükleme

Expo 58 fotoğraf yüklemesinde `expo-file-system` paketinin `File` nesnesi ve `expo/fetch` kullanılır. Bağımlılıkları güncellemek için `npm ci` çalıştırın, ardından Expo geliştirme sunucusunu yeniden başlatın. Expo Go dışında özel geliştirme derlemesi kullanıyorsanız native bağımlılık değişiminden sonra uygulamayı yeniden derleyin.
