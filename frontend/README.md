# Frontend klasör yapısı

Uygulama girişi `index.ts`, oturum durumu ve ekran geçişleri `App.tsx` içindedir.

```text
src/
  components/
    ui/            # Ortak butonlar, form alanları ve auth yerleşimi
    spotify/       # Spotify bağlantı kartı
    posts/         # Şarkı ve gönderi kartları
  hooks/           # Spotify bağlantı durumu ve tarayıcıdan dönüş akışı
  lib/             # Renk paletleri, oturum tipleri, takip ve Spotify API modülleri
  screens/         # Auth, profil, keşfet ve takip listesi ekranları
```

Auth ve profil düzenleme API istekleri ilgili ekran dosyasının içinde yönetilir. Kullanıcı arama, herkese açık profil ve takip istekleri tekrar kullanılabilir `src/lib/follow.ts` modülündedir. Giriş ve kullanıcı bilgisi `LoginScreen`, kayıt `RegisterScreen`, çıkış `ProfileScreen`, profil güncelleme `EditProfileScreen` içindedir. Her ekran kendi istek, hata ve yükleme durumunu yönetir; JSON isteklerinde 15, fotoğraf yüklemede 45 saniye zaman aşımı uygulanır. `App.tsx` sonuçları alıp ortak oturum durumunu günceller.

API adresi `.env` içindeki `EXPO_PUBLIC_API_URL` üzerinden okunur; bu değişkene gizli bilgi yazılmaz. Proje React Native kullandığı için stiller ekranlardaki ve ortak bileşenlerdeki `StyleSheet` tanımlarıyla yönetilir. Global CSS dosyası kullanılmaz. Statik kontroller ve takip API modülünün mock fetch testleri aşağıdaki komutlarla çalıştırılır.

## Çalıştırma ve kontrol

Backend kurulumu proje kökündeki README'dedir. Bu klasörde:

```powershell
npm ci
npm run android
npm run lint
npm run typecheck
node --test tests/follow.test.cjs
node --test tests/spotify.test.cjs
node --test tests/posts.test.cjs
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

## Kullanıcı keşfetme ve takip

Keşfet sekmesinde kullanıcı adı en az 2 karakterle aranır (350 ms debounce, en fazla 30 karakter). Sonuçtan açılan profilde gerçek takip sayıları ve takip işlemleri bulunur; kendi profilindeki sayılar da backend’den okunur. Takipçi/takip edilen listeleri 20 kayıtlık sayfalarla, “Daha fazla yükle” üzerinden açılır. Profil ve listeler arasında Geri butonu veya Android geri tuşuyla dönülür. Önizleme modunda kullanıcı araması giriş gerektirir; örnek profil korunur.

Tüm takip istekleri mevcut oturum token’ını kullanır; 401 yanıtı giriş ekranına döndürür. Takip isteği sırasında buton kilitlenir, 409 dahil başarılı/uzlaştırılabilir sonuçlardan sonra profil yeniden okunur. Ağ hatasında kesinleşmemiş durum gösterilmez; tekrar yükleme sunucudaki son durumu getirir. Yeni bağımlılık, ortam değişkeni veya migration gerekmez. Mock testleri gerçek backend veya cihaz etkileşim testinin yerine geçmez.

## Spotify hesabını bağlama

Kendi profilindeki Spotify kartı `GET /spotify/status`, `POST /spotify/connect` ve `DELETE /spotify/disconnect` uçlarını kullanır. API isteklerinde uygulamanın mevcut JWT'si gönderilir; Spotify token'ları ve client secret frontend'e gelmez. Önizleme modunda bağlantı için giriş yapılması istenir. Yeni frontend bağımlılığı veya ortam değişkeni gerekmez.

Bağla düğmesi web'de yeni sekmeyi kullanıcı tıklaması sırasında açar, backend'den gelen Spotify izin adresine yönlendirir. Açılır pencere engelliyse kullanıcıya izin vermesi söylenir. Mobilde sistem tarayıcısı açılır. Callback backend'de tamamlandığında kullanıcı uygulamaya/önceki sekmeye döner. Odak veya ön plan değişiminde durum yeniden okunur; bekleyen bağlantı süresince yalnız ön planda beş saniyede bir kontrol edilir. “Durumu yenile” ile elle de sorgulanabilir. Süre dolarsa yeniden bağlantı başlatılabilir; iptal veya hata ayrıntısı backend callback sayfasında gösterilir. Aynı düğmeye tekrar basmak önceki bekleyen bağlantıyı geçersiz kılar.

Bağlantı kaldırma kart içindeki onayla yapılır. Ağ hatası sonrası durum kesinleştirilmez; yeniden sorgulama istenir. Uygulama oturumu geçersizse mevcut giriş akışına dönülür. Bağlı durumu backend'deki kayıt durumudur; Spotify yetkisinin hâlâ geçerli olduğunu tek başına kanıtlamaz.

Backend Spotify ayarları ve migration'ı hazır olmalıdır. `SPOTIFY_REDIRECT_URI` Developer Dashboard'daki adresle eşleşmelidir. Bilgisayar tarayıcısındaki ilk testte `http://127.0.0.1:8000/spotify/callback` kullanılabilir. Telefonda bu adres telefonu gösterir; mobil OAuth testi için telefondan erişilebilir HTTPS backend callback adresi yapılandırılmalıdır. `EXPO_PUBLIC_API_URL` frontend API adresidir ve Spotify callback adresinden bağımsızdır. Mevcut backend CORS listesi yerel web için `http://localhost:8081` ve `http://127.0.0.1:8081` adreslerini kabul eder.

Manuel kontrol: giriş yap → Profil → Spotify Bağla → Spotify iznini onayla → uygulamaya dön → “Bağlı” durumunu doğrula → bağlantıyı kaldırmayı onayla → bağlı olmadığını doğrula. İzni reddetme, popup engeli ve ağ hatası da ayrıca denenmelidir. API mock testleri canlı OAuth ve cihaz etkileşimini doğrulamaz.

Diğer kullanıcıların profilinde Spotify bağlantı durumu ve geçerli bir profil adresi varsa “Spotify’da aç” düğmesi gösterilir. Düğme Spotify profilini sistemin URL yönlendirmesiyle açar; mobil işletim sistemi ayarına göre Spotify uygulaması veya tarayıcı kullanılabilir. Bağlantı kurulmamışsa “Bağlı değil” görünür. Eski hesaplarda profil adresi eksikse hesap sahibi kendi kartındaki “Profil bağlantısını güncelle” düğmesiyle tekrar izin verebilir. Durum kontrolü bu güncelleme sırasında eski bağlantıyı başarı saymaz; profil adresi gelene veya istek süresi dolana kadar bekler.


## Şarkı paylaşma

`ShareScreen` Paylaş sekmesinden açılır. `lib/posts.ts` JWT ile backend’e bağlanır, Spotify client secret veya Spotify token’ı taşımaz. Arama 350 ms bekler, önceki istekleri iptal eder ve 10 sonuçluk sayfalar yükler. Seçilen şarkıya 500 karaktere kadar açıklama eklenebilir. Ağ hatasından sonra aynı gönderi aynı işlem kimliğiyle tekrar gönderilir. Gönderi isteklerinin 35 saniye zaman aşımı vardır. Başarıda Paylaş sekmesinde gönderi özeti gösterilir. Profilimde gör ile profile gidilebilir veya Yeni şarkı paylaş ile devam edilebilir. Profil gönderileri yenilenir.

`ProfilePosts` hem kendi hem herkese açık profilde 20’şer kayıt yükler. Yalnız kendi profilinde silme onayı bulunur. Silme veya yenilemeden sonra sayfalama ilk sayfaya döner. Spotify kapak görselleri kırpılmadan gösterilir ve Spotify’da aç bağlantısı kaynak belirtimiyle birlikte sunulur. Mevcut `EXPO_PUBLIC_API_URL` kullanılır. Yeni paket kurulumu veya ortam değişkeni gerekmez.

Profil gönderileri ortak `PostCard` ile gösterilir. Kart, oturum token’ını, etkin kullanıcı UUID’sini ve `MusicPost` verisini alır. `onEngagementChange(postId, engagement)` ile sunucunun döndürdüğü `like_count`, `comment_count` ve `is_liked` alanlarını listeye bildirir. Aynı kart akışta da kullanılabilir. Yorumlar 20’şer yüklenir, yorum alanı 500 karakterle sınırlıdır ve silme onayı yalnız yorumun yazarına gösterilir. `node --test tests/posts.test.cjs` gönderi ve etkileşim API istemcilerini kapsar.
