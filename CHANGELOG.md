# Ekip değişiklik günlüğü

Her geliştirici, yaptığı değişikliği commit öncesinde bu dosyaya ekler. Yeni kayıtlar en üste, bu açıklamanın altına yazılır. Aynı gün aynı geliştiricinin değişiklikleri tek tarih/isim başlığı altında biriktirilir; her iş için yeni başlık açılmaz. Bu günlük Git commit mesajının yerine geçmez.


## 2026-12-17 — Codex

- Spotify token şifreleme anahtarı örnek ortam dosyasından ve Git dal geçmişinden kaldırıldı. Spotify bağlantısı için yerel .env dosyasında yeni bir Fernet anahtarı ayarlama adımı README'ye eklendi. Mevcut Spotify bağlantıları yeni anahtarla yeniden kurulmalıdır.
- Yeniden yazılan Git nesnelerinde eski değerin bulunmadığı ve dal uçlarında örnek alanın boş olduğu doğrulandı. Uygulama testleri çalıştırılmadı. Yeni bağımlılık veya migration gerekmiyor.

## 2026-12-14 — Emir Peker

### Hesap silme testi

- Hesap silme testindeki yazılı mesajlar, testin ürettiği geçici anahtarla şifreleniyor. Test, silinen hesapla ilgili mesajların kaldırıldığını ve diğer kullanıcılar arasındaki mesajın okunabildiğini doğruluyor.
- Geçici PostgreSQL’de 13 hesap ve oturum testi, yerel mesaj anahtarı boş bırakılarak geçti. 16 mesajlaşma testi de geçti. Bu test düzenlemesi ek migration veya ortam değişkeni gerektirmiyor.

### Silinen gönderilerin bildirimleri

- Gönderi silindiğinde bağlı beğeni ve yorum bildirimleri aynı işlemde kaldırılıyor. Bildirim listesi ve okunmamış sayaç güncelleniyor. Gönderisi belirlenemeyen eski kayıtlarda mevcut bilgilendirme davranışı sürüyor.
- Beğenilenler isteği, tek gönderi detayından önce eşleştiriliyor. Beğenilen gönderiler listesi yeniden açılıyor.
- `6e9f420b1cd7` migration’ı, `71ad9e405bc2` ile eklenen gönderi bağlantısının silme davranışını güncelliyor. Migration yerelde uygulandı. Beş mevcut bildirim korundu ve `alembic check` temiz çıktı. Ekip güncel kodu aldıktan sonra `docker compose exec backend alembic upgrade head` çalıştırmalı. Yeni bağımlılık veya ortam değişkeni gerekmiyor.
- 77 backend testi, 33 frontend testi, TypeScript, ESLint ve Expo web, iOS ve Android derlemeleri geçti. Geçici hesaplarla tarayıcıda iki bildirimin doğru gönderileri açtığı, silinen gönderinin bildirimlerinin kalktığı ve sayacın 2’den 1’e düştüğü doğrulandı. Beğenilenler, paylaşım, takip, mesaj isteği, şarkı serisi, profil ve Müzik DNA’sı tekrar denendi. Beş uçtan uca API senaryosu, canlı Spotify araması ve OpenAI analizi geçti. Spotify hesap bağlantısı ile fotoğraf depolama temsili servislerle sınandı. Bu turda fiziksel cihaz testi yapılmadı.

## 2026-12-13 — erd6mtopcu0 — Bildirimden gönderi ve yorumları açma

- Bildirim modeline ve yanıtına nullable post_id eklendi. Beğeni/yorum bildirimleri ilgili gönderi kimliğini saklar.
- JWT korumalı tek gönderi API'si ve mevcut PostComments/PostCard bileşenlerini kullanan gönderi ekranı eklendi. Bildirimden doğru gönderi ve yorumlar açılır; profil, mesaj ve takip yönlendirmeleri korunur.
- Gönderi silinince bağlantı boşaltılır. Eski yorum bildirimleri mevcut yorumlardan tamamlanır. Eski beğeni olaylarının gönderi eşlemesi saklanmadığı için bu kayıtlar uygun bilgilendirme mesajı gösterir.
- 17 backend gönderi/etkileşim testi, 33 frontend testi, TypeScript ve ESLint başarılı. Alembic şema kontrolü başarılı. Web ve Android JavaScript paketleri derlendi. Tarayıcıda yerel test hesaplarıyla beğeni ve yorum bildiriminden doğru gönderiyi açma, yorumlar, okunma sayacı, profile geçiş ve geri dönüş doğrulandı. Android cihazda ekran testi yapılmadı.
- Ekip, güncellemeyi alınca docker compose exec backend alembic upgrade head çalıştırmalı. Yeni migration 71ad9e405bc2. Yeni bağımlılık veya ortam değişkeni yok.

## 2026-12-11 — Emir Peker

### Hesap ayarları ve yönetimi

- Profil menüsüne Ayarlar eklendi. Hesap bilgileri mevcut profil formundan güncelleniyor. Çıkış açık oturumu, şifre değişikliği bütün oturumları kapatıyor.
- Şifre değiştirme ve hesap silme mevcut şifreyi doğruluyor. Silme ekranı kalıcı işlem için onay istiyor. Hesabın gönderi ve etkileşimleri, mesaj istekleri ve iki taraflı sohbetleri dahil bağlı veritabanı kayıtları tek işlemde kaldırılıyor. Bağımsız içerik ve ortak müzik kataloğu korunuyor. Supabase dosya temizliği depolama tarafında ayrıca yönetiliyor.
- `f51bb8c9140a` migration’ı yerel veritabanına uygulandı. Kullanıcı sayısı uygulama öncesi ve sonrasında aynıydı. `alembic check` temiz. Ekip proje kökünde `docker compose exec backend alembic upgrade head` çalıştırmalı. Yeni bağımlılık veya ortam değişkeni gerekmiyor.
- Geçici PostgreSQL’de 13 hesap ve oturum testi geçti. Şifre değişikliği, oturum iptali, silme onayı ve bağlı verilerin kaldırılması doğrulandı. TypeScript, ESLint, 33 frontend testi ve Expo web derlemesi geçti. Tarayıcıda deneme hesabıyla Ayarlar, bilgi güncelleme, şifre formu, silme onayı ve çıkış kontrol edildi. Fiziksel cihaz testi yapılmadı.

## 2026-12-02 — Talha Yıldız

### Karşılıklı şarkı serisi

- İstanbul saatine göre aynı takvim gününde iki taraf da en az bir şarkı gönderdiğinde seri bir gün artıyor. Bekleyen şarkı isteği kabul edildiği gün sayılıyor. Sohbet ekranında mevcut seri, en uzun seri ve iki tarafın bugünkü gönderim durumu gösteriliyor.
- `a6c4b2e98d31` migration’ı mevcut şarkı geçmişinden günlük alışverişleri ve seri değerlerini hesaplıyor. Yerel veritabanına uygulandı. Ekip proje kökünde `docker compose exec backend alembic upgrade head` çalıştırmalı. Yeni bağımlılık veya ortam değişkeni gerekmiyor.
- Geçici PostgreSQL’de 15 mesajlaşma testi geçti. Gece yarısı, atlanan gün, korunan en uzun seri, eşzamanlı gönderim, geçmiş şarkıların aktarımı ve metin mesajlarının seri dışında kalması doğrulandı. TypeScript, ESLint, 33 frontend testi ve Expo web derlemesi geçti. Sohbet ekranı cihazda veya tarayıcıda denenmedi.

### Profil rozetleri

- Plak Beşlisi beş kayıtlı şarkı gönderisinde, Yeşil Işık başarılı Spotify bağlantısında, Ritmimi Buldum ilk tamamlanan Müzik DNA’sı analizinde veriliyor. Rozetler `user_badges` tablosuna bir kez yazılıyor ve gönderi silme veya bağlantıyı kaldırma sonucunda geri alınmıyor.
- Profil başlığında kullanıcı adının yanında sadece kazanılmış rozetlerin Supabase görselleri eşit boyutlu çerçeveler içinde gösteriliyor. Dar ekranda rozetler alt satıra geçebiliyor. Görsele dokununca rozetin adı ve açıklaması açılıyor.
- Spotify ve Müzik DNA’sı bölümlerine ayrı React anahtarları verildi. Profil verisi yüklenirken Spotify kartının tekrarlanmasına yol açan anahtar çakışması giderildi. Rozet verisi gelmeden önce ve geldikten sonra profil bileşenlerinin tekil anahtarları doğrulandı.
- Mevcut başarıları `user_badges` tablosuna yazan `2c7f149de603` migration’ı yerelde uygulandı. Ekip `docker compose exec backend alembic upgrade head` çalıştırmalı. Yeni bağımlılık veya ortam değişkeni gerekmiyor.
- Geçici PostgreSQL’de 3 gönderi, 12 takip/Spotify ve 5 Müzik DNA’sı testi geçti. TypeScript, ESLint, 33 frontend testi ve Expo web derlemesi geçti. Profilin görsel kontrolü tarayıcıda veya cihazda yapılmadı.

## 2026-12-01 — Emir Peker

### Mesajlaşma revizesi

- Yazılı mesaj ve Spotify şarkısı aynı sohbet ekranından gönderiliyor. Profildeki Mesaj gönder sohbeti, sohbetin altındaki **+** ise Spotify aramasını açıyor. Gelen mesajlar solda, gidenler sağda, iki içerik türü aynı sayfalı geçmişte gösteriliyor.
- Karşılıklı takibi veya kabul edilmiş isteği olan kullanıcılar doğrudan mesajlaşabiliyor. Diğer ilk gönderimler alıcının kararını bekliyor. Yeni istek ve ilk doğrudan gönderim Bildirimler’e düşüyor. Mevcut sohbette yeni gönderimler Mesajlar sayacında ve sohbet satırında görünüyor.
- `b72e48a1c930` migration’ı iki mesaj tablosuna içerik türü ve metin alanlarını ekliyor. PostgreSQL kısıtı her kayıtta tek içerik türüne izin veriyor. Yerelde önceki şarkı mesajları ve istekler aynı kayıtlarla korundu. `alembic check` şema farkı bulmadı. Ekip proje kökünden `docker compose exec backend alembic upgrade head` çalıştırmalı. Yeni bağımlılık veya ortam değişkeni gerekmiyor.
- 11 mesajlaşma testi, 12 takip ve bildirim testi, 33 frontend testi, TypeScript, ESLint ve Expo web export geçti. Geçici hesaplarla tarayıcıda ilk yazılı mesaj bildirimi, mevcut sohbete şarkı gönderimi, sayaçlar, mesaj sırası ve hizası, yazılı isteğe bildirimden ulaşıp kabul etme doğrulandı. Tarayıcı testi temsili Spotify verisi kullandı. Fiziksel cihaz testi yapılmadı.
- Mesajlar sayacı her okunmamış sohbeti bir kez sayıyor ve bekleyen istekleri de ekliyor. Sohbet satırında **Yeni** işareti gösteriliyor. Mesajlar ve sohbet ekranlarından Yenile düğmesi kaldırıldı. Bu düzenleme ek migration gerektirmiyor.
- Son sayaç düzenlemesinden sonra 12 mesajlaşma testi, 33 frontend testi, TypeScript, ESLint ve Expo web export geçti. Tarayıcıda aynı sohbete dört yazı ve bir şarkı gönderildiğinde Mesajlar ve Bildirimler’in birer göstermesi, sohbet açıldığında işaretin kalkması ve açık sohbete yeni mesajın otomatik gelmesi doğrulandı.
- Sohbet satırı okunmamış mesaj sayısını gösteriyor. 9'u aşan sayılar **9+** olarak görünürken ana sayfadaki sayaç okunmamış sohbetleri sayıyor. Tarayıcıda iki sohbet için ana sayfada **2**, listede **9** ve **9+**, bir sohbet açılınca ana sayfada **1** doğrulandı. 33 frontend testi, TypeScript, ESLint ve Expo web export tekrar geçti.
- Mesaj yazma alanı odaklanınca turuncu kenarlık gösteriyor ve odak ayrılınca normal rengine dönüyor. Tarayıcıda iki durum da doğrulandı. Paylaşım öncesinde 12 mesajlaşma testi, 12 takip ve bildirim testi, 33 frontend testi, TypeScript, ESLint, Expo web export ve yerel `alembic check` geçti.


## 2026-11-29 — Emir Peker

### Şarkı mesajı gönderme ve sohbet geçmişi

- Herkese açık profilden Spotify şarkısı gönderme, ana sayfaya Mesajlar girişi, gelen istekleri kabul veya reddetme ve sayfalı sohbet geçmişi eklendi. Karşılıklı takipte veya daha önce kabul edilmiş bir istek varsa şarkı doğrudan gönderiliyor. Diğer gönderimler alıcıya bekleyen istek olarak ulaşıyor.
- Kabul edilen şarkı mevcut `song_messages` tablosuna sohbet mesajı olarak yazılıyor. JWT, sohbet geçmişini iki katılımcıyla ve istek kararını alıcıyla sınırlandırıyor. Gönderim kimliği aynı işlemin tekrarında ikinci kayıt oluşmasını önlüyor. Bekleyen istekler `song_message_requests` tablosunda tutuluyor.
- Geçici PostgreSQL’de 6 mesaj entegrasyon testi ve 12 takip/bildirim testi geçti. Gönderi regresyonunda 13 testin 12’si geçti. Tek başarısız test, bildirimleri boş bekleyen `test_comment_pagination_counts_and_post_deletion` senaryosu. Aynı sonuç mesaj geliştirmelerinin öncesindeki `7333af2` sürümünde tekrarlandı.
- TypeScript, ESLint, 31 frontend testi ve Expo web export geçti. İki geçici hesap ve temsili Spotify yanıtlarıyla tarayıcıda mesaj isteği, kabul, şarkıyla yanıt ve sohbet listesi doğrulandı. Canlı Spotify kataloğunda örnek arama sonuç verdi. Gerçek hesaplarla uçtan uca kabul ve fiziksel mobil cihaz testi yapılmadı.
- `f3b2a7936e14`, mesaj istekleri (`2e31d85c907a`) ve rozet kataloğu (`62ed4e7a19f0`) migration’larını birleştiriyor. Yerel veritabanında tek migration ucu ve üç rozet kaydı doğrulandı. `alembic check` şema farkı bulmadı. Birleşmeden sonra 6 mesaj entegrasyon testi, TypeScript, ESLint ve 31 frontend testi tekrar geçti. Ekip proje kökünden `docker compose exec backend alembic upgrade head` çalıştırmalı. Yeni bağımlılık veya ortam değişkeni gerekmiyor.
- Başarılı şarkı gönderimi 1,6 saniyelik bir onay gösteriyor. Profilden başlatılan akış aynı profile, sohbet içindeki gönderim ise sohbet geçmişine dönüyor. Ana sayfadaki Mesajlar düğmesi bekleyen istek sayısını gösteriyor. Şarkı isteği bildirimi Gelen isteklere açılıyor. Kabul ve ret bekleyen sayısını düşürüyor.
- `39d13a1d08ec` migration’ı yerelde uygulandı. Daha önce bekleyen isteklerin bildirime eklendiği ve `alembic check` sonucunun temiz olduğu doğrulandı. Ekip aynı `alembic upgrade head` komutunu kullanabilir.
- Son düzeltmelerden sonra 7 mesaj entegrasyon testi, 12 takip ve bildirim testi, 32 frontend testi, TypeScript, ESLint ve Expo web export geçti. İki geçici hesapla tarayıcıda kısa onay, profile dönüş, iki sayaç, bildirimden Gelen isteklere geçiş ve ret sonrası sayaç güncellemesi doğrulandı.
- Doğrudan gönderilen şarkılar alıcıya bildirim oluşturuyor. Ana sayfadaki Mesajlar sayacı bekleyen istekleri ve okunmamış şarkı mesajlarını topluyor. Sohbet satırında yeni mesaj sayısı görünüyor. Şarkı bildirimine dokununca sohbet açılıyor ve yüklenen mesajlar okundu sayılıyor.
- `27df19ab436e` migration’ı yerel PostgreSQL’e uygulandı. Okunma geçmişi bulunmayan önceki doğrudan gönderiler bir kez okunmamış olarak gösteriliyor ve Bildirimler’e ekleniyor. `alembic check` şema farkı bulmadı. Ekip proje kökünden `docker compose exec backend alembic upgrade head` çalıştırmalı.
- 8 mesaj entegrasyon testi, 12 takip ve bildirim testi, 33 frontend testi, TypeScript, ESLint ve Expo web export geçti. İki geçici hesapla tarayıcıda önceki şarkının yeni olarak görünmesi, yeni gönderimin alıcının açık ana sayfasındaki iki sayaca yansıması, bildirimden sohbete geçiş ve sohbet açıldıktan sonra sayaçların temizlenmesi doğrulandı. Fiziksel mobil cihazda denenmedi.
- Sonraki iş olarak kayıt ekranındaki şifre gücü tahmininin ardışık sayıları değerlendirmesi not edildi.

## 2026-11-29 — Talha Yıldız

### Gönderi etkileşim bildirimleri

- Başka bir kullanıcı gönderiyi beğendiğinde veya yorum yaptığında gönderi sahibine uygulama içi bildirim kaydediliyor. Bildirimler ekranında beğeni ve yorum için ayrı metinler gösteriliyor.
- Kendi gönderisine etkileşim bildirim oluşturmuyor. Aynı beğeni isteğinin veya aynı işlem kimliğiyle gönderilen yorumun tekrarı ikinci bildirim oluşturmuyor.
- TypeScript kontrolü ve 27 frontend testi geçti. Talha, bildirimlerin uygulamada çalıştığını doğruladı. Gönderi bildirimlerine özel otomatik backend senaryoları çalıştırılmadı.
- Ekip, yeni bildirim türlerini etkinleştiren `84d2f6a91c3b` migration'ı için `docker compose exec backend alembic upgrade head` çalıştırmalı. Yeni bağımlılık veya ortam değişkeni gerekmiyor.

### Ana sayfa ve gönderi detayı

- Ana sayfanın üstüne `logo3.png` eklendi ve akış sekmeleri yeniden düzenlendi. Gönderi kartlarında yazarın fotoğrafı, paylaşım metni ve albüm kapaklı şarkı önizlemesi gösteriliyor. Beğeni, yorum ve Spotify bağlantısı aynı satırda yer alıyor.
- Gönderi kartından detay açılıyor. Akışta ve detayda yazarın adına veya fotoğrafına dokununca profili açılıyor. Detaydaki yorum yazarları da kendi profillerine bağlanıyor. Profilden geri dönünce aynı gönderi açık kalıyor. Fotoğrafı olmayan yazarlarda baş harf gösteriliyor.
- Gönderi API yanıtlarına `profile_image_url` eklendi. Geçici PostgreSQL veritabanında akış ve sayfalama testi, yazarın fotoğraf URL’sinin ve fotoğraf yoksa `null` değerinin döndüğünü doğruladı. Talha, gönderi detayının açıldığını doğruladı. Son tasarım için cihazda görsel test yapılmadı.

### Profil ve Beğenilenler

- Müzik DNA’sında tür puanları yüksekten düşüğe sıralanıyor ve en yüksek puan vurgulanıyor. Analiz özeti ayrı başlık altında, favori sanatçı ve şarkılar kompakt Spotify bağlantılı listelerde gösteriliyor.
- `GET /posts/liked` oturum sahibinin beğendiği şarkı gönderilerini en yeni beğeniden başlayarak sayfalı döndürüyor. Profildeki Beğenilenler sekmesi bu listeyi gösteriyor ve beğeni geri alındığında gönderiyi kaldırıyor. Talha, sekmenin uygulamada çalıştığını doğruladı. Yeni endpoint için otomatik backend entegrasyon testi çalıştırılmadı.
- TypeScript, ESLint, 27 frontend testi ve Expo web derlemesi geçti. Web derlemesi Müzik DNA’sı tasarımıyla doğrulandı. Ana sayfa ve profil değişiklikleri ek migration, bağımlılık veya ortam değişkeni gerektirmiyor.

### Rozet kataloğu

- `62ed4e7a19f0` migration’ı Plak Beşlisi, Yeşil Işık ve Ritmimi Buldum rozetlerini Supabase görsel URL’leriyle `badges` tablosuna ekliyor. Aynı adla kayıt varsa mevcut rozet kimliği korunuyor.
- Üç görsel URL’si HTTP 200 ve `image/png` döndürdü. Migration dosyasının Python sözdizimi kontrol edildi. Docker çalışmadığı için migration veritabanına uygulanmadı.
- Ekip yerel Docker servisleri çalışırken `docker compose exec backend alembic upgrade head` komutunu uygulamalı. Yeni bağımlılık veya ortam değişkeni gerekmiyor.

## 2026-11-28 — erd6mtopcu0 — Ana sayfa akışı

- Takip Ettiklerin ve Sana Özel sekmeleri, JWT korumalı akış, sayfalama, yenileme ve hata/boş durumları eklendi.
- Popülerlik için beğeni 1, yorum 2 ağırlığı ve saat bazında güncellik azalması seçildi. Mevcut PostCard ve beğeni/yorum işlemleri kullanıldı.
- TypeScript, ESLint ve 27 frontend testi başarılı. 13 gönderi/etkileşim/akış entegrasyon testi gerçek geçici PostgreSQL ile başarılı. Web ve Android JavaScript paketleri derlendi. Tarayıcıda yerel test hesabıyla giriş, boş takip akışı, keşif gönderileri ve takip sonrası sekmeler arasında doğru filtreleme doğrulandı. Android cihaz üzerinde ekran testi yapılmadı.
- Yeni bağımlılık veya migration eklenmedi. Güncel main kodunun bağımlılıkları için backend Docker imajı yeniden oluşturuldu.

## 2026-11-28 — Emir Peker

### Gönderi beğenileri ve yorumları

- JWT ile beğenme, beğeniyi geri alma, yorumları sayfalı listeleme, yorum ekleme ve kendi yorumunu silme işlemleri eklendi. Profil gönderileri gerçek beğeni ve yorum sayıları ile oturum sahibinin beğeni durumunu döndürüyor. Tekrar ve eşzamanlı beğeni istekleri tek kayıt oluşturuyor.
- Ortak `PostCard`, kendi profilinde ve diğer profillerde kullanılıyor. Yorumlar 20’şer yükleniyor. Kırpılmış yorumlar 1–500 karakter olmalı. Silme onayı yalnız yorumun yazarına sunuluyor. README dosyalarına API sözleşmesi ve ekip entegrasyon noktaları eklendi.
- Geçici PostgreSQL’de 12 gönderi ve etkileşim, 12 takip ve bildirim, 11 oturum güvenliği, 5 müzik profili, 10 Spotify ve 3 müzik uyumu testi geçti. `alembic check` şema farkı bulmadı. Psycopg kapanış uyarısının Alembic’in test kurulumu sırasında SQLAlchemy havuzunda bıraktığı bağlantıdan geldiği, API çağrısı yapılmadan da doğrulandı.
- TypeScript, ESLint, 27 frontend testi ve Expo web export geçti. Tarayıcıda gerçek API ile beğeni ve geri alma, yorum sayfalama, yorum ekleme, kendi yorumunu silme ve sayaç güncellemeleri doğrulandı. iOS ve Android cihazlarında test yapılmadı.
- Kullanıcı, beğeni ve yorum için manuel web kabul testlerinin tamamını başarıyla tamamladığını bildirdi.
- Ekip mevcut `e6b1937a42c0` şemasıyla backend’i çalıştırıp Expo’yu yenileyebilir. Yeni migration, bağımlılık veya ortam değişkeni yok.

### Müzik DNA’sı favori seçimi

- Sanatçı ve şarkı listelerinde beş seçim yapıldığında ilgili arama alanı ve öneriler kaldırılıyor. Bir seçim kaldırıldığında boş arama alanı yeniden açılıyor. Arama kapandığında bekleyen istek iptal ediliyor.
- TypeScript, ESLint, 27 frontend testi, 12 gönderi API testi, Expo web export ve `git diff --check` tekrar geçti. Web önizlemesinde temsili Spotify sonuçlarıyla iki liste için 5/5 ve 4/5 geçişleri, önerilerin kapanması ve kapatılan aramanın eski sonuçlarının geri gelmemesi doğrulandı.

## 2026-11-13 — Talha — Bildirim ve müzik profili birleştirmesi

- Profil favorileri sanatçı ve albüm kartlarıyla yatay kaydırmalı gösteriliyor; önceki/sonraki okları ve Spotify bağlantıları eklendi. Web'de iç içe ScrollView dokunma çakışmasını gidermek için favoriler tarayıcının overflow alanını kullanıyor; mobilde native ScrollView korunuyor. Favorilerde başlayan dokunma ana menü sekmelerini değiştirmiyor; olay yayılımı durdurulmuyor.
- Kaydırma düzeltmesinde TypeScript, ESLint ve Expo web export başarılı. Canlı tarayıcı/cihaz etkileşiminde uyarının giderildiği henüz doğrulanmadı. Yeni bağımlılık, migration veya ortam değişkeni gerekmiyor.
- DNA analizinde kullanılan şarkı ve sanatçılar mevcut katalog tablolarına Spotify ID'siyle kaydediliyor; mevcut kayıtlar yeniden kullanılıyor. Gönderi ve DNA kayıtları ortak `catalog_controller.py` SQL kodunu kullanıyor. Form artık seçilen Spotify ID'lerini gönderiyor; eksik katalog kayıtları backend'de Spotify'dan doğrulanıyor.
- `music_profile_artists` ve `music_profile_tracks` modelleri ile `e6b1937a42c0` migration'ı eklendi. İlk üç sanatçı ve şarkı, sıra bilgisiyle `music_profiles`, `artists` ve `tracks` kayıtlarına foreign key üzerinden bağlanıyor. Analiz puanları, katalog ve favoriler aynı transaction'da güncelleniyor. Profilde favoriler ve Spotify bağlantıları gösteriliyor; diğer profillerde karşılıklı takip kuralı sürüyor.
- Favoriler için TypeScript, lint, 23 frontend testi, 7 Spotify katalog testi ve Expo web export geçti. Geçici PostgreSQL'de 5 yeni favori testi, 6 gönderi ve 12 takip/profil testi geçti. ID ile eşleştirme, katalog tekrar kullanımı, ilk üç sırası, hata halinde rollback, karşılıklı takip ve eşzamanlı güncellemeler doğrulandı. Bu testlerde Spotify/OpenAI yanıtları taklit edildi. Canlı analiz ve cihaz etkileşimi denenmedi.
- Yeni favori migration'ı yerel DB'ye uygulandı; `alembic check` temiz. Ekip `docker compose exec backend alembic upgrade head` çalıştırmalı. Yeni bağımlılık veya ortam değişkeni yok. Eski DNA'lar puanlarını korur; favori listeleri kullanıcı DNA'sını bir kez güncellediğinde dolar.
- Keşfet'e ortak çevre önerileri eklendi. `GET /users/suggestions` giriş yapan kullanıcının takip ettiklerinin takip ettiği hesapları, bağlantı sayısına göre sıralar; kendisini ve zaten takip ettiklerini dışlar. Mevcut `follows` tablosu kullanılır. Yeni migration, bağımlılık veya ortam değişkeni gerekmiyor.
- Keşfet'te boş arama önerileri gösterir; kullanıcı araması korunur. Öneriler ortak bağlantı sayısıyla, sayfalama ve yenileme seçenekleriyle sunulur. Profil üzerinden takip değiştiğinde öneriler yeniden yüklenir.
- TypeScript, lint, 21 frontend testi ve geçici PostgreSQL veritabanında 12 API testi başarılı. Öneri sıralaması, kendi hesabını/mevcut takipleri dışlama, takip sonrası yeniden hesaplama, sayfalama, yetkilendirme ve özel alanların paylaşılmaması doğrulandı. İlk TypeScript kontrolündeki liste altı bileşen tipi düzeltildi ve kontrol yeniden geçti. Cihaz/tarayıcı etkileşimi denenmedi.
- Profil/takip listesi detaylarında alt ana menü gizlendi. Başka kullanıcının profilindeki geri oku kaydırmadan bağımsız üst başlığa taşındı; önceki ekrana dönüş mevcut ekran yığını üzerinden yapılır. TypeScript ve lint başarılı. Cihaz/tarayıcı etkileşimi denenmedi.
- Karşılıklı takip edilen profillerde giriş yapan kullanıcıya özel **Seninle müzik uyumu** puanı eklendi. Yedi türün mutlak puan farklarının ortalaması kullanılır: `100 - 10 × ortalama fark`, en yakın tam sayıya yuvarlanır. Her iki kullanıcının tamamlanmış analizi gerekir. Hesap her profil isteğinde güncel puanlarla yapılır; ayrı bir DB kaydı, migration, bağımlılık veya ortam ayarı gerekmez.
- Uyum için TypeScript, lint, 3 formül testi ve geçici PostgreSQL veritabanında 11 API testi başarılı. Farklı ziyaretçilerin aynı profilde farklı uyum alması, DNA eksikliği, güncel puanların hesaba yansıması ve takipten çıkınca gizlenme doğrulandı. Tarayıcı/cihaz üzerinde görsel kontrol yapılmadı.
- Güncel origin/main bildirim değişiklikleri, yerel müzik profili çalışması korunarak birleştirildi. API cache koruması iki router için birlikte korundu; her iki geliştiricinin günlük kayıtları saklandı.
- Mevcut migration dosyaları değiştirilmeden iki dalı bağlayan `d82e41b90c73` merge migration'ı eklendi. Veri veya tablo silmez.
- TypeScript, ESLint ve 20 frontend testi başarılı. 72 Python dosyasının sözdizimi ve migration grafiğinin tek head olması kontrol edildi. Docker servisi çalışmadığından backend entegrasyon testleri ve veritabanına migration uygulaması çalıştırılmadı; yerel Python ortamında Alembic kurulu değil.
- Ekip için adım: Docker başladıktan sonra `docker compose exec backend alembic upgrade head` çalıştırın. Yeni head `d82e41b90c73`. Push veya yeni commit yapılmadı.

## 2026-11-13 — erd6mtopcu0 — Kullanıcı bildirimleri

- Yeni takip ve Spotify bağlantıları için uygulama içi bildirimler eklendi. Spotify bağlantısı ve bildirimler aynı veritabanı işlemiyle kaydedilir. Aynı hesabın yeniden yetkilendirilmesi ve token yenileme bildirim oluşturmaz.
- Bildirim listesi, okunmamış sayaç, tek ve toplu okundu işlemleri oturum sahibine göre sınırlandı. Mobil sekme, profil yönlendirmesi, sayfalama ve ekran durumları eklendi.
- Yerel migration ve Alembic şema kontrolü başarılı. 34 backend testi ayrı gruplarda, 20 frontend testi, TypeScript, ESLint, Expo web ve Android JavaScript paketleme kontrolleri başarılı. Spotify callback testleri kontrollü yanıtlarla çalıştırıldı. Android cihaz üzerinde ekran testi yapılmadı.
- Güncellemeyi aldıktan sonra `docker compose exec backend alembic upgrade head` çalıştırın. Yeni migration `ae63b7d491c2`.

## 2026-11-10 — Talha — Müzik profili oluşturma

- Diğer kullanıcıların profilinde **Müzik DNA’sı** yalnız karşılıklı takip varsa ve tamamlanmış bir analiz bulunuyorsa gösteriliyor. Profil API'si iki takip yönünü aynı sorguda kontrol ediyor. Takipten çıkma sonrası gelen profil yanıtı müzik puanlarını içermez. Yeni migration veya ortam ayarı gerekmiyor.
- TypeScript, lint ve geçici PostgreSQL'deki 9 takip/profil entegrasyon testi geçti. Karşılıklı takip, tek yönlü takip ve iki taraftan da takipten çıkma durumları doğrulandı. Cihaz etkileşimi denenmedi.

- Müzik profili formunda Spotify sanatçı ve şarkı önerileri eklendi. İki karakterden sonra arama yapılır, sonuçlardan her grupta 3–5 öğe seçilir. Şarkı önerileri mevcut katalog aramasını kullanır. Yeni bağımlılık, migration veya ortam değişkeni gerekmiyor.
- TypeScript, lint, sanatçı endpoint kaydı ve sahte katalog yanıtı kontrolü geçti. Canlı Spotify kataloğunda örnek sanatçı ve şarkı aramaları sonuç döndürdü. Tarayıcı ve cihaz etkileşimi denenmedi.

- Analizin puan üretmeden bitmesi düzeltildi. Spotify listesinde en az üç farklı ad varsa modelden doğrudan yedi puan ve yorum isteniyor. Daha az veri varsa formun üstünde elle giriş mesajı gösteriliyor.
- Düzeltme sonrası TypeScript ve lint geçti. Örnek isimlerle gerçek OpenAI çağrısı yedi geçerli puan döndürdü. Spotify controller'ının puan yazma ve yetersiz veri yolları sahte yanıtlarla doğrulandı. Gerçek Spotify hesabıyla tarayıcı testi yapılmadı.

- Profildeki örnek puanların yerine kayıtlı müzik analizi gösteriliyor. Spotify hesabı bağlıysa yaklaşık son altı ayın şarkı ve sanatçı adları, elle girişte her gruptan 3–5 ad analiz ediliyor. Yedi tür puanı ve yorum doğrulandıktan sonra controller tarafından kaydediliyor. Eksik bilgi yanıtı önceki profili koruyor.
- Ekip kurulumu için backend `.env` dosyasında `OPENAI_API_KEY` ve isteğe bağlı `OPENAI_MODEL` ayarlayın. `docker compose up --build -d backend` ve `docker compose exec backend alembic upgrade head` çalıştırın. OpenAI Python bağımlılığı ve `5c7437e84d04` migration'ı gerekir.
- TypeScript ve lint başarılı. Geçici PostgreSQL veritabanında taklit Spotify ve OpenAI yanıtlarıyla iki analiz yolu, giriş doğrulama, kullanıcı ayrımı, kayıt, boş Spotify listesi ve önceki sonucun korunması kontrol edildi. Yerel migration ve `alembic check` başarılı. Canlı OpenAI çağrısı ve tarayıcı etkileşimi denenmedi.

## 2026-11-07 — Emir Peker — Spotify şarkı arama ve müzik gönderileri

### Yapılan değişiklikler
- Talha’nın güncel Spotify hesap bağlantısı üzerine JWT korumalı şarkı arama, gönderi oluşturma, profil gönderilerini listeleme ve yalnız sahibinin gönderisini silmesi geliştirildi.
- Backend mevcut Spotify uygulama kimlik bilgileriyle Client Credentials kullanır. Arama TR pazarı, 2–100 karakter ve 10 sonuçluk sayfalar kullanır. Spotify token yenileme, 404/429/5xx, ağ ve geçersiz yanıt durumları işlendi.
- Şarkı bilgileri backend’de Spotify’dan doğrulanır. Mevcut `tracks`, `artists`, `track_artists` ve `posts` tabloları transaction içinde kullanılır; benzersiz Spotify kimlikleri tekrar kayıt oluşmasını engeller.
- İstemci işlem UUID’siyle aynı içerikte tekrar deneme ve eşzamanlı istekler aynı gönderiyi döndürür. Aynı kimlikle farklı içerik 409 alır. Açıklama isteğe bağlı ve en fazla 500 karakterdir.
- Paylaş sekmesine 350 ms debounce, iptal/eski yanıt koruması, sayfalama, seçim, açıklama, işlem kilidi ve tekrar deneme eklendi. Başarı görünümünde gönderi özeti, Profilimde gör ve Yeni şarkı paylaş seçenekleri bulunur. Şarkıyı değiştir düğmesinin dokunma alanı kendi genişliğiyle sınırlandı.
- Kendi ve herkese açık profilde 20’şer gönderi yüklenir. Kartlarda kapak, şarkı, sanatçı, albüm, açıklama, kullanıcı, zaman ve Spotify kaynak/açma bağlantısı gösterilir. Silme onayı ve sahiplik kontrolü eklendi. Silinen gönderinin yorum ve beğenileri de kaldırılır.
- README’ler API sözleşmesi, kurulum ve test adımlarıyla güncellendi. Yeni bağımlılık, ortam değişkeni veya migration eklenmedi. Mevcut `backend/.env.example` yerel değişikliği paylaşım dışında tutuldu.

### Yapılan kontroller
- TypeScript, ESLint ve `node --test tests/*.test.cjs` 20/20 başarılı (5 yeni gönderi API testi).
- Docker’da ayrı geçici PostgreSQL DB’leriyle 6 gönderi entegrasyon testi, 8 takip/Spotify profil entegrasyon testi ve 11 auth güvenlik testi başarılı. Spotify katalog testleri 5/5, mevcut profil URL testleri 3/3 başarılı. Test DB’leri temizlendi. Otomatik testlerin Spotify yanıtları mock edildi.
- Tarayıcı otomasyonunda geçici PostgreSQL/JWT backend’i ve kontrollü Spotify katalog verisiyle giriş, arama, ikinci sayfadan seçim, açıklamalı paylaşım, profilde görünme ve silme onayından vazgeçme doğrulandı.
- Yerel mevcut Spotify migration’ları `c7e2a1049b63` head’ine uygulandı. `alembic check`, HTTP 200 sağlık kontrolü, JWT olmadan 401 ve profil DB sorgusu başarılı oldu.
- Gerçek Spotify kimlik bilgileri tanımlanıp backend yeniden oluşturulduktan sonra canlı katalog araması başarılı oldu. Emir, gerçek Spotify hesabının bağlandığını ve gerçek şarkılarla açıklamalı/açıklamasız paylaşımı ekran görüntüleriyle doğruladı. Son başarı akışı, silme, diğer hesaptan görünüm ve mobil kabul kontrollerini tamamladığını bildirdi; cihaz/ortam ayrıntıları ayrıca kaydedilmedi.
- Expo web ve Android JavaScript export (`--no-bytecode`) başarılı. iOS ve Hermes/native derleme çalıştırılmadı.
- Test çıktılarında FastAPI/TestClient httpx deprecation ve Psycopg ResourceWarning uyarıları görüldü; testler başarılı tamamlandı.

### Ekip için uygulanacak adımlar
- Yerel backend `.env` içinde mevcut `SPOTIFY_CLIENT_ID` ve `SPOTIFY_CLIENT_SECRET` değerlerini tanımlayın. OAuth için Redirect URI ve token şifreleme anahtarını Talha’nın aşağıdaki kurulum adımlarına göre ayarlayın. Gerçek anahtarları Git’e veya frontend’e eklemeyin.
- `docker compose up --build -d backend`, `docker compose exec backend alembic upgrade head` ve `docker compose exec backend alembic check` çalıştırın. Mevcut head `c7e2a1049b63`; bu özellik ek migration gerektirmez.
- Mevcut `EXPO_PUBLIC_API_URL` ile Expo’yu çalıştırın. Telefon üzerinden OAuth için telefondan erişilebilir HTTPS callback adresi kullanın.


## 2026-11-07 — Talha — Spotify hesap bağlama

### Yapılan değişiklikler
- Diğer kullanıcıların profiline Spotify bağlantı durumu ve gerçek profil URL'si varsa “Spotify’da aç” kartı eklendi. Profil API'si yalnız bağlantı durumu ve URL döndürür; token veya hesap eşleştirme kimliği paylaşmaz. URL'ler backend/frontend üzerinde Spotify kullanıcı profili adresi olarak doğrulanır.
- Yeni `c7e2a1049b63` migration'ı nullable `spotify_profile_url` sütununu ekler. OAuth callback'i Spotify'ın verdiği profil adresini kaydeder; mevcut hesaplar için kendi profillerine tek seferlik “Profil bağlantısını güncelle” işlemi eklendi. SQL controller'larda tutuldu; README'ler güncellendi.
- Spotify kartının bağlı/bağlı olmayan görünümleri kullanıcının eklediği `spotify_logo.png`, koyu yeşil geçiş, durum rozeti, bağlanma tarihi, üstte yenileme düğmesi ve yeniden düzenlenen bağlantı kaldırma onayı ile güncellendi.
- Spotify token yönetimindeki SQL, kilit ve transaction işlemleri mevcut proje düzenine uygun olarak `spotify_controller.py` içine taşındı; DB işlemi yapan `services/spotify/connection.py` kaldırıldı. Fonksiyonun davranışı korundu ve tekrarlanan controller import'u temizlendi.
- Profildeki pasif Spotify kartı backend'e bağlandı: bağlantı durumunu okuma, Spotify izin ekranını açma, elle yenileme ve kart içi onayla bağlantı kaldırma eklendi.
- API işlemleri `frontend/src/lib/spotify.ts`, durum/istek yönetimi `frontend/src/hooks/useSpotifyConnection.ts`, arayüz `frontend/src/components/spotify/SpotifyConnectionCard.tsx` altında ayrıldı. Oturum değişiminde kart yeniden oluşturulur; ayrılırken istekler iptal edilir.
- Web'de popup engeli geri bildirimi, mobilde sistem tarayıcısı, uygulamaya/sekme odağına dönüşte durum sorgulama ve bekleyen isteğin süresi boyunca yalnız ön planda beş saniyelik kontrol eklendi. İzin bağlantısının Spotify origin'ine ait olduğu doğrulanır.
- Hata/yeniden deneme, yükleme, giriş gerekliliği ve 401 sonrası mevcut oturum kapatma davranışları eklendi. Spotify token'ları frontend'e taşınmaz.
- Frontend README güncellendi. ESLint, üretilmiş `.expo` ve `dist` çıktıları yerine kaynak dosyalarını denetleyecek şekilde düzenlendi.

### Yapılan kontroller
- Herkese açık Spotify profili için TypeScript, lint, 15 frontend testi, 3 backend URL testi ve geçici PostgreSQL'de 8 API entegrasyon testi başarılı. Callback, token gizliliği, URL'siz eski kayıt ve bağlantı kaldırma doğrulandı; Spotify HTTP yanıtları callback testinde mock edildi. Expo web export başarılı. Gerçek Spotify yönlendirmesi ve cihaz/tarayıcı etkileşimi denenmedi.
- Yeni migration yerel veritabanına uygulandı; `alembic check` şema uyumunu doğruladı. Mevcut kullanıcı/bağlantı verileri silinmedi.
- Spotify kartı tasarım güncellemesinden sonra TypeScript, lint ve Spotify logo asset'ini içeren Expo web export başarılı. Tarayıcı/cihaz üzerinde görsel etkileşim kontrolü yapılmadı.
- Backend düzenlemesinde taşınan fonksiyonun AST karşılaştırması aynı kaldı; Python sözdizimi ve Spotify servislerinde SQL/transaction çağrısı bulunmadığı doğrulandı. Docker içinde controller import'u ve OpenAPI üzerinden dört Spotify endpoint'i kontrol edildi. Gerçek token yenileme veya DB yazma testi bu taşıma için çalıştırılmadı.
- `npm run typecheck` ve `npm run lint` başarılı. İlk lint kontrolünde üretilmiş Expo dosyaları ve yeni hook'un başlangıç yüklemesi hata verdi; lint kapsamı ve yükleme akışı düzeltilince kontrol geçti.
- Takip ve Spotify API mock testleri 14/14 başarılı (8 yeni Spotify testi): Bearer/durum sorgusu, izin adresi ve süre doğrulaması, boş 204, HTTP hata durumları, istek iptali ve ağ/yanıt hataları.
- Expo web export ve Android JavaScript export (`--no-bytecode`) başarılı. Hermes bytecode/native derleme, iOS ve canlı tarayıcı/cihaz OAuth etkileşimi çalıştırılmadı.

### Ekip için uygulanacak adımlar
- Diğer profil Spotify bağlantıları için `docker compose exec backend alembic upgrade head` gerekir (yeni sürüm: `c7e2a1049b63`). Eski hesap sahibi profil bağlantısını kendi kartından bir kez güncellemelidir. Profil URL'si eklemesi ilave bağımlılık veya ortam değişkeni gerektirmez; ilk Spotify kurulumu aşağıda açıklanmıştır.
- Yeni frontend bağımlılığı, ortam değişkeni veya migration yok. Kullanıcının geliştirdiği Spotify backend endpoint'leri ve ayarları hazır olmalı.
- Mevcut `EXPO_PUBLIC_API_URL` ile Expo çalıştırılır. Mobil OAuth testi için backend callback'i telefondan erişilebilir HTTPS adresine ayarlanmalı ve aynı adres Spotify Dashboard'a eklenmelidir; bilgisayardaki loopback callback telefon için kullanılamaz.

#### Spotify anahtarlarını alma ve backend ortam ayarları

1. [Spotify Developer Dashboard](https://developer.spotify.com/dashboard) üzerinden giriş yapın. Ekipçe kullanılan bir uygulama varsa onun ayarlarını kullanın; ayrı bir yerel uygulama kuracaksanız **Create app** ile oluşturup API olarak **Web API** seçin. Android uygulaması da Spotify verilerini backend üzerinden bu API ile alır.
2. Uygulamanın **Settings** bölümünde **Redirect URI** olarak bilgisayar tarayıcısında test için `http://127.0.0.1:8000/spotify/callback` ekleyip kaydedin. `localhost` kullanmayın. Telefon testi için telefondan erişilebilir HTTPS backend adresini kullanın. Dashboard ve `.env` içindeki URI birebir aynı olmalıdır.
3. **Settings** bölümündeki **Client ID** ve **Client Secret** değerlerini alın. **Users Management** bölümünde test yapacak Spotify hesaplarını izin listesine ekleyin. [Development Mode](https://developer.spotify.com/documentation/web-api/concepts/quota-modes) için uygulama sahibinin Premium hesabı gerekir; en fazla 5 izinli kullanıcı desteklenir.
4. Mevcut `backend/.env` dosyasını koruyarak aşağıdaki alanları ekleyin. Bu örnek temsili yer tutucular içerir; gerçek değerleri yalnız kendi ortam dosyanıza yazın:

```dotenv
SPOTIFY_CLIENT_ID=BURAYA_DASHBOARD_CLIENT_ID
SPOTIFY_CLIENT_SECRET=BURAYA_DASHBOARD_CLIENT_SECRET
SPOTIFY_REDIRECT_URI=http://127.0.0.1:8000/spotify/callback
SPOTIFY_TOKEN_ENCRYPTION_KEY=BURAYA_URETTIGINIZ_ANAHTAR
```

5. `SPOTIFY_TOKEN_ENCRYPTION_KEY` Spotify'dan alınmaz; DB'ye kaydedilen access/refresh token'ları şifrelemek içindir. Anahtar henüz yoksa yerel PowerShell'de aşağıdaki komutla üretip çıktıyı ilgili `.env` alanına koyun. Kendi yerel DB'sini kullanan her geliştirici kendi anahtarını üretebilir. Mevcut anahtarı yeniden üretmeyin/değiştirmeyin; eski token'lar eski anahtar olmadan çözülemez. Ortak backend/DB kullanılıyorsa tüm backend örnekleri aynı şifreleme anahtarını kullanmalıdır.

```powershell
python -c "import base64,secrets; print(base64.urlsafe_b64encode(secrets.token_bytes(32)).decode())"
```

6. Client secret, şifreleme anahtarı ve Spotify token'larını `frontend/.env` veya `EXPO_PUBLIC_` değişkenlerine yazmayın; Git'e ve CHANGELOG'a eklemeyin. Frontend yalnız `EXPO_PUBLIC_API_URL` kullanır. Mevcut uygulama JWT'si için kullanılan `SECRET_KEY` ile Spotify token şifreleme anahtarı ayrı tutulur.
7. Ortam değişkenleri ve Python bağımlılıklarının (`httpx`, `cryptography`) yüklenmesi için proje kökünden backend'i yeniden oluşturun. Ardından migration'ları uygulayın. Yalnız `docker compose restart`, değişen Compose ortam değişkenlerini yüklemez.

```powershell
docker compose up --build -d backend
docker compose exec backend alembic upgrade head
docker compose exec backend alembic check
```

8. Uygulamaya giriş yapıp **Profil → Spotify ile bağlan** üzerinden deneyin. İstenen Spotify izni `user-top-read` olur. Mevcut bağlantıda profil adresi eksikse **Profil bağlantısını güncelle** seçeneğini kullanın. Gerçek izin ekranı testini her geliştirici kendi izinli hesabıyla yapmalıdır.

## 2026-11-03 — Emir Peker — Arkadaş takip sistemi backend ve frontend

### Yapılan değişiklikler
- Frontend Keşfet sekmesine 2–30 karakter kullanıcı araması, 350 ms debounce, istek iptali ve eski yanıtları yok sayma, yükleme/boş/hata/tekrar deneme durumları eklendi.
- Herkese açık profil, avatar/biyografi, gerçek takip sayıları, backend’e bağlı takip et/çık ve 20 kayıtlık limit/offset takipçi/takip edilen listeleri eklendi. Liste kullanıcılarından profil açılır; ekran yığını ve Android geri tuşu desteklenir.
- Kendi profilindeki sahte takip sayıları GET /users/{id} ile değiştirildi ve listeler bağlandı. Auth/me, profil düzenleme, avatar ve geliştirici önizleme akışları korundu.
- Tip güvenli follow.ts API modülü mevcut EXPO_PUBLIC_API_URL ve Bearer JWT kullanır. 401 mevcut çıkış akışına bağlandı; eşzamanlı takip istekleri kilitlenir, 409 sonrası profil yeniden okunur, belirsiz hata sonrası yeniden yükleme istenir.
- Frontend README ve 6 mock API testi eklendi. Backend kodu, migration, bağımlılık ve ortam değişkeni değişmedi; backend/.env.example içindeki önceden mevcut değişiklik korunmuştur.
- Kullanıcı arama, takip etme ve takipten çıkma API'leri geliştirildi.
- Herkese açık kullanıcı profilini görüntüleme endpoint'i eklendi.
- Takipçi ve takip edilen listeleri ile takip sayıları geliştirildi.
- JWT doğrulaması ve parametreli PostgreSQL sorguları kullanıldı.
- Kendini takip etme, tekrar takip etme ve geçersiz kullanıcı kontrolleri eklendi.
- Mevcut follows tablosu kullanıldı; yeni migration oluşturulmadı.

- Arama metninde yalnız baştaki veya sondaki boşluklar değiştiğinde mevcut sonuç ve yükleme durumu korunur.

- Profil ve liste ekranlarında küçük geri butonu, ortak profil kartı ve fotoğraf önizlemesi, nötr sayaçlar ve kaydetme/takip geri bildirimleri eklendi. Herkese açık profil ortak gönderi alanını kullanır. Gönderi API’si henüz yoktur.

- Kaydet düğmesinin turuncu vurgusu geri getirildi. Başarı mesajları 2 saniye sonra kapanır. Ana sekmeler yatay dokunma hareketiyle değişir. Giriş ve kayıt alanlarının dış çerçevesi Tab sırasından çıkarıldı.

- Profil işlem onayları alt menünün üstünde beliren iki saniyelik toast olarak gösterilir. Profil yerleşimi sabit kalır.

- Profil fotoğrafı için Ekle ve Düzenle akışları ayrıldı. Değiştir ve Kaldır seçimleri Kaydet ile uygulanır.

- Profil ve liste arasında geri dönüşte arama ve liste durumu korunur. Takip sayaçlarına ok eklendi. Takip hatası profili kapatmadan yeniden durum sorgulama seçeneği gösterir.

- Takip listelerine mobilde aşağı çekerek, web’de düğmeyle yenileme eklendi. Başarılı yenileme sayfalamayı baştan başlatır.

- Sunucunun doğruladığı takip durumu Keşfet ve takip listelerine yansıtılır. Profil düzenleme ekranından kaydedilmemiş değişikliklerle çıkarken onay gösterilir.

- Kendi takip edilen listesi takip değişikliğinden sonra ilk sayfadan yeniden eşitlenir. Android sistem geri tuşu profil düzenlemedeki çıkış onayını kullanır.

### Yapılan kontroller
- Commit öncesi son kontrolde TypeScript, lint ve 6 mock API testi yeniden geçti. Canlı mobil takip akışı ve 21’den fazla hesapla sayfalama doğrulaması sonraya bırakıldı.
- Sayfalama ve sistem geri tuşu değişikliklerinden sonra TypeScript, lint ve 6 mock API testi geçti. Android cihaz ve canlı sayfalama senaryosu denenmedi.
- TypeScript, lint ve 6 mock API testi geçti. Yeni arayüz davranışları cihazda veya tarayıcıda denenmedi.
- Liste yenileme sonrası TypeScript, lint ve 6 mock API testi geçti. Mobil ve tarayıcı etkileşimi denenmedi.
- Son takip UX düzenlemelerinde TypeScript, lint ve 6 mock API testi geçti. Kaydırma konumu tarayıcı veya cihazda denenmedi.
- Fotoğraf seçenekleri sonrası TypeScript ve lint geçti. Canlı fotoğraf yükleme ve kaldırma denenmedi.
- Toast değişikliği için TypeScript ve lint geçti. Tarayıcıda görsel kontrol yapılmadı.
- Son UX düzeltmeleri için TypeScript, lint ve 6 mock takip API testi geçti. Safari klavye ve cihaz kaydırma etkileşimi denenmedi.
- Profil UX değişikliği sonrası TypeScript, lint, 6 takip API testi ve Expo web export başarılı. Tarayıcı ve cihaz etkileşim kontrolü yapılmadı.
- Commit öncesi tekrar kontrolünde TypeScript, lint ve 6 mock API testi geçti. Frontend web API origin’i localhost:8000 olarak doğrulandı. Docker daemon erişilemediği ve yerel API yanıt vermediği için canlı API ve tarayıcı akışı çalıştırılmadı.
- Docker üzerinde 6 otomatik API entegrasyon testi başarılı.
- Kullanıcı arama, takip işlemleri, JWT, sayfalama ve profil sayıları doğrulandı.
- Testler ayrı PostgreSQL veritabanında çalıştırıldı ve test veritabanı silindi.
- Frontend: npm run typecheck ve npm run lint başarılı; node --test tests/follow.test.cjs: 6/6 başarılı (Bearer/arama kodlama, 204 takip işlemleri, profil/sayfalama, 401/404/409, iptal ve ağ hatası).
- git diff --check -- frontend CHANGELOG.md temiz; korunmuş backend/.env.example değişikliği bu kontrol kapsamına alınmadı.
- Expo web export başarılı; Android JavaScript export --no-bytecode ile başarılı. Hermes bytecode/native derleme ve iOS paketleme çalıştırılmadı.
- İlk kontrollerde eksik yerel expo-file-system kurulumu ve yeni kodda tip/lint hataları görüldü; npm ci ile kilitli kurulum yenilendi, kod hataları düzeltildi ve son kontroller geçti. İlk sandbox npm ci DNS hatası verdi; ağ erişimli tekrar kurulum başarılı oldu.
- Gerçek backend ile frontend UI üzerinden takip senaryoları, tarayıcı görsel kontrolü ve fiziksel cihaz/emülatör etkileşim testleri çalıştırılmadı.

### Ekip için uygulanacak adımlar
- Yeni Python bağımlılığı veya migration gerekmiyor.
- Güncel backend koduyla Docker servisleri çalıştırılmalı.
- Frontend için npm ci sonrası mevcut EXPO_PUBLIC_API_URL ile Expo çalıştırılmalı; yeni kurulum ayarı yok.


## 2026-11-02 — Talha

### Yapılan değişiklikler

- Mobil avatar yüklemesindeki Expo 58 uyumsuzluğu düzeltildi: expo/fetch tarafından desteklenmeyen URI nesnesi yerine expo-file-system File nesnesi gönderilir. Dosyanın varlığı ve boyutu yüklemeden önce kontrol edilir. expo-file-system doğrudan bağımlılık olarak eklendi; ekip npm ci sonrası Expo’yu yeniden başlatmalı, özel native geliştirme derlemesi kullanılıyorsa yeniden derlemeli. README güncellendi.
- Profil açıldığında GET /auth/me ile oturumdaki kullanıcı bilgisi yenilenir; Swagger veya başka istemciden kaydedilen profile_image_url de avatar ve fotoğraf önizlemesinde gösterilir. Fotoğraf bulunmadığında harf görünümü korunur; ağ hatasında mevcut profil kalır.
- Frontend profil fotoğrafı yükleme POST /users/me/avatar endpoint’ine bağlandı. Seçilen görsel önizlenir ve Kaydet sırasında file alanıyla multipart gönderilir; JSON profil güncellemesi yerel fotoğraf URI’sini göndermez. 5 MB ön kontrolü, 45 saniye yükleme zaman aşımı, yükleme göstergesi ve tekrarlı kaydetme engeli eklendi. Yüklenen kullanıcı bilgisi oturuma aktarılır; sonraki profil güncellemesi başarısız olsa da fotoğraf korunur ve kısmi başarı açıklanır. API işlemleri ekran dosyasında kalır. README güncellendi; yeni frontend bağımlılığı veya ortam değişkeni yok.
- Profil bannerındaki çizim plak ve nota ikonu yerine assets/logo3.png eklendi; biyografi alanı korundu, görsele ek zemin uygulanmadı.
- Ortak logo görseli logo2.png ile değiştirildi; tüm ekranlarda logonun krem zemini ve dış çerçevesi kaldırıldı.
- Assets içindeki logo.png ortak BrandLogo bileşeniyle giriş, kayıt, profil başlığı ve ana sayfaya eklendi. Yatay oranı korunur; koyu logo yazılarının okunması için krem zemin kullanılır.
- Alt menüde ikon arkasındaki dikdörtgen seçim zemini kaldırıldı. Hover, klavye odağı, dokunma ve seçili durumda ikon yay animasyonuyla büyür ve vurgu rengine geçer; üstteki kayan gösterge korundu.
- Alt menünün yalnız üst köşelerine hafif yuvarlaklık eklendi. Seçili sekmenin üstündeki turuncu gösterge, sekme değişimlerinde yay animasyonuyla kayar; konumu menünün ölçülen genişliğine göre hesaplanır.
- Kullanıcı isteğiyle alt menünün oval dış çerçevesi ve dış boşlukları kaldırıldı; menü alt alanı kenardan kenara kaplar. İkonlar ve vurgulu Paylaş butonu korundu.
- Alt menü kenarlardan boşluklu, yuvarlatılmış yüzen bar olarak yeniden tasarlandı. İkonlar ve yazılar dengelendi; aktif sekmeye hafif turuncu zemin, ortadaki Paylaş butonuna sıcak gradyan ve basılma efekti eklendi.
- Ana sayfa yalnız Music App başlığıyla eklendi; giriş sonrası bu ekran açılır. Ana Sayfa, Keşfet, ortada büyük turuncu Paylaş, Bildirimler ve Profil sekmelerinden oluşan alt menü eklendi. Profil mevcut ekrana bağlandı; diğer yeni bölümler şimdilik Yakında ekranı gösterir. Profil düzenlenirken menü gizlenir. Geliştirici önizlemesi yeni menüyü de gösterir.
- Kullanıcı isteğiyle frontend src yapısı components, lib ve screens olarak sadeleştirildi. API istekleri ilgili ekran dosyalarına taşındı; App.tsx oturum ve ekran geçişlerini yönetir. services ve boş hooks/types/utils klasörleri ile frontend test dosyası kaldırıldı. Renkler ve ortak oturum tipleri lib içine taşındı; README güncellendi. Yeni bağımlılık, migration veya ortam değişkeni gerekmiyor.
- Yerel frontend/.env API adresi Android emülatörü için http://10.0.2.2:8000 olarak ayarlandı. Ortam değişikliğinin uygulanması için Expo yeniden başlatılmalı. Dosyadaki adres doğrulandı; emülatörden bağlantı testi yapılmadı.
- Çıkış yap butonu sabit alt alandan profilin ScrollView içeriğinin sonuna taşındı; sayfa aşağı kaydırıldığında görünür. Mevcut buton tasarımı ve çıkış işlemi korundu.
- Çıkış yap butonu profil paletine uygun çerçeveli, yuvarlatılmış ve ikonlu tasarımla yenilendi. Basılma geri bildirimi, işlem sırasında yükleme göstergesi ve erişilebilir meşgul durumu eklendi; çıkış akışı korundu.
- Profil kapağındaki slogan kullanıcının biyografisiyle değiştirildi, alttaki tekrar kaldırıldı. Kapak uzun biyografilerde büyür; boş biyografi için açıklama gösterilir.
- Profil ekranı plak temalı gradyan kapak, belirgin avatar, turuncu düzenleme butonu, madalyon rozetler ve müzik türü puan çubuklarıyla yenilendi. Fotoğraf önizlemesi, profil işlemleri ve örnek veri etiketleri korundu.
- Kullanıcı isteğiyle son Android/web API adresi ayrımı geri alındı; istemci tekrar yalnız EXPO_PUBLIC_API_URL kullanıyor. Backend ayarları korunuyor.
- Kullanıcı isteğiyle otomatik emülatör/API yönlendirme başlatıcısı, ilgili testler ve README açıklamaları kaldırıldı; npm start ve npm run android standart Expo komutlarına döndürüldü.
- Profil ve profil düzenleme ekranlarının ortak renkleri giriş/kayıt paletine bağlandı: sıcak antrasit yüzeyler, krem metinler, turuncu vurgular ve adaçayı ikincil renkleri. Ekranların yerleşimi, ölçüleri ve bileşenleri korundu.
- Login ve kayıt ekranları sıcak antrasit, krem, turuncu ve adaçayı renkleriyle yenilendi. Auth paleti ayrı dosyada tanımlandı.
- Giriş ekranına plak simgesi ve yeni başlık düzeni eklendi; mor gradyan butonlar düz turuncu butonlarla değiştirildi. Form alanları, odak renkleri ve kayıt başarı görünümü aynı tasarıma uyarlandı.
- Mevcut form doğrulamaları, oturum işlemleri ve şifre görünürlüğü korundu.

### Yapılan kontroller

- Mobil yükleme düzeltmesi sonrası npm run typecheck ve npm run lint başarılı. Android JavaScript paketi --no-bytecode ile oluşturuldu; standart export Hermes bytecode üretiminde exit code 6 ile başarısız oldu. Emülatörde gerçek yükleme henüz denenmedi.
- Frontend fotoğraf entegrasyonu sonrası npm run typecheck ve npm run lint başarılı; git diff --check temiz. Android emülatörden gerçek fotoğraf yükleme ve web uçtan uca kontrolü yapılmadı.
- Logo entegrasyonunda kaynak görsel incelendi; npm run typecheck ve npm run lint başarılı, git diff --check temiz. Emülatörde görsel kontrol yapılmadı.
- Alt menü tasarım yenilemesi sonrası npm run typecheck ve npm run lint başarılı. Emülatörde görsel kontrol yapılmadı.
- Ana sayfa ve alt menü sonrası npm run typecheck ve npm run lint başarılı; git diff --check temiz. Emülatörde görsel/etkileşim kontrolü yapılmadı. Yeni bağımlılık, migration veya ortam değişkeni yok.
- Frontend klasör/istek düzenlemesi sonrası npm run typecheck ve npm run lint başarılı. Kullanıcı isteğiyle frontend testleri kaldırıldı; API/emülatör uçtan uca kontrolü yapılmadı.
- Profil tasarımı sonrası npm run typecheck ve npm run lint başarılı. Yeni tasarımın tarayıcı/emülatörde görsel kontrolü yapılmadı. Yeni bağımlılık, migration veya ortam değişkeni yok.
- Frontend: npm run typecheck ve npm run lint başarılı.
- node --test tests/auth.test.cjs: 8 test başarılı.
- Emülatör veya tarayıcıda görsel kontrol yapılmadı.
- Yeni bağımlılık, migration veya ortam değişkeni gerekmiyor.

## 2026-11-01 — Emir Peker

### Yapılan değişiklikler

- Kullanıcı isteğiyle palet denemeleri geri alındı; ilk koyu zeminli mor/lavanta tasarım ve giriş butonunun mor gradyanı geri yüklendi. Ekran ve auth işlevleri korundu.
- Kullanıcının paylaştığı palete göre lila (#EEDFF5), mint (#CEE7E4), şeftali (#FFE2B5) ve antrasit (#303030) renkleri ortak constants/palette.ts dosyasına alındı. Giriş, kayıt/başarı, profil ve profil düzenleme ekranlarına uygulandı; pastel yüzeylerde koyu metin kullanıldı. TypeScript ve lint kontrolleri başarılı; cihazda görsel doğrulama yapılmadı.
- Kayıt başarılı ekranı gradyan kart, başarı simgesi, kullanıcı özeti ve tam genişlikte giriş butonuyla yenilendi; başarı sonrası klavye kapatılıyor. Profildeki 18 günlük paylaşım serisi ve örnek uyum kaldırıldı; Spotify Bağla kartı (Yakında, devre dışı) eklendi. Spotify OAuth entegrasyonu bu değişiklikte yapılmadı.
- Mobil auth entegrasyonu: kayıt, giriş, Bearer ile kullanıcı bilgisi, çıkış, oturum süresi ve gerçek profil güncelleme bağlandı. Token yalnız bellekte tutulur; yeniden açılışta giriş gerekir. API hataları ve 15 saniye zaman aşımı işlendi.
- Frontend README kurulum ve EXPO_PUBLIC_API_URL bilgileriyle güncellendi. Yeni bağımlılık veya migration yok; mevcut backend erişilebilir olmalı. Yerel fotoğraf yükleme henüz desteklenmez.
- Ortak AuthField bileşeninde kutunun tamamına dokunulduğunda TextInput odağı verilmesi sağlandı; dış input referansı korundu. Login ve kayıt ekranlarına uygulanır.
- Login ekranındaki Apple ve Google giriş butonları, VEYA ayıracı ve sosyal giriş açıklaması kaldırıldı; kullanılmayan import ve stiller temizlendi.

### Yapılan kontroller

- API istemcisinin 8 otomatik testi başarılı: giriş/me, kayıt, API ve ağ hataları, doğrulama, çıkış, başarısız giriş temizliği ve profil güncelleme. Gerçek backend ile uçtan uca cihaz testi yapılmadı.
- Frontend: npm run typecheck ve npm run lint başarılı.
- Emülatörde görsel kontrol yapılmadı.
- Yeni bağımlılık, ortam değişkeni veya migration gerekmiyor.

## 2026-11-01 — Emir Peker — Auth ekranlarının tasarlanması

### Yapılan değişiklikler

- React Native ve TypeScript ile `LoginScreen.tsx` ve `RegisterScreen.tsx` geliştirildi.
- Login ekranına e-posta, şifre, şifre göster/gizle, hata mesajları ve yüklenme durumu eklendi.
- Register ekranına kullanıcı adı, e-posta, şifre, şifre tekrarı ve form doğrulamaları eklendi.
- Ortak tasarım bileşenleri `AuthUI.tsx` dosyasında toplandı.
- Mor/lavanta renk paleti, gradyan butonlar ve ikonlu giriş alanları oluşturuldu.
- Textbox odaklanma görünümü web ve mobil platformlar dikkate alınarak düzenlendi.
- `App.tsx` üzerinden Login, Register ve geliştirici profil önizlemesi arasında geçiş sağlandı.
- Gerçek backend bağlantısı yapılmadı; `onSubmit` callback arayüzleri entegrasyona hazır bırakıldı.
- Apple/Google ile giriş ve şifre sıfırlama özellikleri henüz aktif değildir.

### Yapılan kontroller

- `npm run typecheck`: PASS.
- `npm run lint`: PASS.
- Safari üzerinde 393 × 852 px mobil görünüm kontrol edildi.
- Login ve Register ekranları arasındaki geçişler doğrulandı.
- Boş alan, geçersiz e-posta, kısa şifre ve eşleşmeyen şifre senaryoları test edildi.
- API bağlantısı bulunmadığında uygun hata mesajlarının gösterildiği doğrulandı.
- Fiziksel Android/iOS cihazında klavye davranışı henüz test edilmedi.

### Ekip için uygulanacak adımlar

- Frontend bağımlılıklarını `cd frontend && npm ci` ile kurun.
- Auth tasarımında `expo-linear-gradient` ve `@react-native-vector-icons/ionicons` kullanılıyor.
- Gerçek kayıt ve giriş API entegrasyonu, JWT saklama ve oturum yönetimi ayrı görev kapsamında yapılacak.
- Backend şemaları veya veritabanı için yeni migration gerekmiyor.
- Apple/Google girişi ve şifre sıfırlama özellikleri ayrıca geliştirilmelidir.


## 2026-10-31 — Emir Peker — Profil ekranları, Expo Web ve profil güncelleme API'si

### Yapılan değişiklikler

- `PATCH /users/me` kullanıcı profili güncelleme API'si geliştirildi. `UserUpdate` Pydantic şeması, `user_controller.py` ve `user_router.py` eklendi. `main.py` dosyasına yalnızca router import'u ve kaydı eklendi.
- Mevcut `CurrentUser` JWT/oturum doğrulaması ve Psycopg parametreli SQL bağlantısı kullanıldı. Kısmi güncelleme, kullanıcı adı/e-posta doğrulaması, benzersizlik hatalarında 409 yanıtı ve güvenli `UserRead` yanıtı sağlandı.
- Profil fotoğrafı için HTTP/HTTPS URL doğrulaması eklendi; gerçek dosya yükleme henüz uygulanmadı.

- React Native üzerinde kullanıcı profilini görüntüleme ekranı (`ProfileScreen.tsx`) geliştirildi. Profil fotoğrafı, kullanıcı adı, biyografi, takipçi/takip edilen sayıları ve şarkı gönderileri eklendi.
- Profil fotoğrafı için bulanık arka planlı, yuvarlak ve kapatılabilir büyük önizleme eklendi.
- `EditProfileScreen.tsx` ile kullanıcı adı, e-posta, biyografi ve profil fotoğrafı düzenleme formu oluşturuldu. Alan doğrulamaları, karakter sınırı, kaydetme/iptal ve yüklenme durumları eklendi.
- `App.tsx` üzerinden profil görüntüleme ve düzenleme ekranları arasında geçiş sağlandı. Değişiklikler şimdilik yalnızca React state içinde tutuluyor; backend veya veritabanına kaydedilmiyor.
- Tasarım önizlemesi için rozetler, müzik türleri, paylaşım serisi ve gönderi sekmeleri eklendi. Backend'i bulunmayan özelliklerde örnek veriler kullanılıyor.
- Expo Web desteği için `react-dom`, `react-native-web` ve `@expo/metro-runtime` bağımlılıkları kuruldu. Profil fotoğrafı seçimi için `expo-image-picker`, bulanıklık için `expo-blur` kullanıldı.

### Yapılan kontroller

- Backend Python dosyalarının sözdizimi kontrolü geçti.
- Yerel Docker PostgreSQL üzerinde mevcut migration'lar `b91d62f083a4 (head)` sürümüne kadar uygulandı. `alembic check` başarılı oldu.
- Swagger ve terminal testleri: JWT olmadan 401, geçerli JWT ile profil güncelleme 200, kalıcı biyografi kaydı 200, geçersiz kullanıcı adı 422, kullanıcı adı ve e-posta çakışmaları 409 sonuçları doğrulandı.
- Pydantic doğrulama senaryoları geçti. Çakışma sonrası mevcut e-posta bilgisinin korunduğu doğrulandı.
- Kalıcı otomatik API regresyon testleri henüz eklenmedi.

- `npm run typecheck`: PASS.
- `npm run lint`: PASS.
- Expo Web uygulaması Safari üzerinde başarıyla açıldı.
- Safari Hassas Tasarım Modu'nda 393 × 852 px mobil yerleşim kontrol edildi; belirgin taşma görülmedi.
- Profil düzenleme ekranında kullanıcı adı ve biyografi değişikliklerinin kaydetme sonrasında profil ekranına yansıdığı doğrulandı.
- Önceki cihaz testlerinde fotoğraf seçme, iptal ve kullanıcı adı doğrulama davranışları kontrol edildi.
- Frontend'in gerçek API entegrasyonu ve UI üzerinden PostgreSQL'e kalıcı kayıt işlemi henüz test edilmedi. Backend API'sinin veritabanına kalıcı kayıt yaptığı doğrulandı.
- Paket kurulumu sırasında 25 npm audit bulgusu raporlandı (1 düşük, 22 orta, 2 yüksek); güvenlik değerlendirmesi henüz tamamlanmadı.

### Ekip için uygulanacak adımlar

- Yeni migration gerekmiyor. Mevcut migration'ların uygulanmış olması gerekli.
- Backend için her geliştirici kendi `SECRET_KEY` değerini yerel `backend/.env` dosyasında tanımlamalı; gizli anahtar Git'e eklenmemeli.
- `PATCH /users/me` endpoint'i Bearer JWT gerektirir. Frontend entegrasyonu ve kalıcı profil fotoğrafı yükleme henüz tamamlanmadı.

- Frontend bağımlılıklarını `cd frontend && npm ci` ile kurun.
- Web sürümünü `npm run web` ile başlatabilirsiniz.
- Bu frontend değişiklikleri için yeni veritabanı migration'ı veya ortam değişkeni gerekmiyor.
- Profil verileri mock/state tabanlıdır. Gerçek kullanıcı bilgileri için auth ve profil API entegrasyonu ayrıca yapılmalıdır.

## 2026-10-31 — Talha — Auth akışı ve güvenlik düzenlemeleri

### Yapılan değişiklikler

- Pydantic kayıt/giriş ve yanıt şemaları, auth controller/router ve `current_user` dependency'si tamamlandı. API sorguları Psycopg üzerinden elle yazılmış parametreli SQL kullanır. Kullanıcı kimliği korumalı işlemlerde token'dan alınır; parola/hash yanıtlara eklenmez.
- Model tabanlı Alembic düzeni korundu. `Base.metadata`, modeller, `session.py` engine/SessionLocal ve otomatik migration şablonu kullanılmaya devam eder. Yeni `connection.py` ise Psycopg bağlantısı verir; bu iki bağlantı tipi birbirinin yerine kullanılmaz. ORM'den tamamen ayrılmak için yapılan commit edilmemiş düzenleme geri alındı.
- JWT `jti` ile sunucuda oturum kontrolü, `/auth/logout` ve `/auth/logout-all` eklendi. Eski, DB oturum kaydı olmayan tokenlar geçersizdir. Token süresi config, yerel `.env` ve `.env.example` içinde 60 dakikaya çıkarıldı; önceden üretilen tokenların süresi değişmez.
- Kayıt parolası 8–128 karakter olarak ayarlandı. Girişte mevcut parolanın doğrulanması sürer.
- PostgreSQL tabanlı atomik IP/hesap deneme sınırları ve `429`/`Retry-After` yanıtları eklendi. Deneme penceresi 15 dakika kaldı: IP başına 10 kayıt, IP başına 30 giriş ve hesap başına 10 giriş. Başarılı girişler de sayılır. Ham IP/e-posta yerine HMAC sayaç anahtarları tutulur.
- `b91d62f083a4` migration'ı `auth_sessions`, `auth_rate_limits` ve lower(email)/lower(username) benzersiz indekslerini ekler. Kullanıcı verileri korunur; harf duyarsız çakışma varsa migration durur. İlk 15 iş tablosuna iki auth teknik tablosu eklenmiştir.
- Son kayıt davranışı: başarılı kayıtta **201**, kullanılan e-posta veya kullanıcı adında **409** ve anlaşılır uyarı döner. `INSERT ... ON CONFLICT DO NOTHING RETURNING id` eşzamanlı çakışmaları da ele alır. Kullanıcı isteğiyle önceki ortak 202 yanıtı kaldırıldı; bu tercih hesap varlığının anlaşılmasına izin verir. Deneme sınırları korunur.
- Auth yanıtlarına `no-store`, doğrulama hatalarında ham girdinin çıkarılması, isteğe bağlı HTTPS zorunluluğu ve Docker'da güvenilmeyen forwarded başlıklarını kapatan ayar eklendi. Refresh token, e-posta doğrulama, parola sıfırlama ve MFA henüz yoktur.
- README'ye iki teknik tablonun alanları/mantığı, kayıt-giriş-current_user-çıkış akışı, bağlantı türleri, kurulum ve Swagger Authorize adımları eklendi. CHANGELOG'daki bugüne ait ayrı kayıtlar bu günlük başlıkta birleştirildi.

### Yapılan kontroller

- Ayrı, geçici PostgreSQL DB'sinde 11 entegrasyon testi geçti: kayıt/giriş, Argon2 hash, geçersiz/süresi dolmuş/kayıtsız JWT, logout sonrası replay reddi, tüm oturumların iptali, IP/hesap ve eşzamanlı sayaç sınırları, harf duyarsız kayıt, parola girdisinin hata yanıtından çıkarılması ve HTTPS kapısı doğrulandı. Test DB'si kaldırıldı; uygulama DB'sine test kullanıcısı yazılmadı.
- Son kayıt davranışı için testler güncellenip tekrar geçti: aynı bilgi, yalnız e-posta ve yalnız kullanıcı adı çakışmaları 409 döndü; eşzamanlı iki kayıtta yalnız biri 201, diğeri 409 oldu.
- Migration sırasında mevcut kullanıcı kaydının korunduğu test edildi. Migration yerel DB'ye uygulandı; `alembic check` model/DB farkı bulmadı. Çalışan API'de OpenAPI 200 ve kimliksiz `/auth/me` için 401/no-store doğrulandı.
- Parola sınır testinde 7 karakter reddedildi, 8 kabul edildi. Backend yeniden oluşturulduktan sonra JWT exp-iat farkı 3600 saniye olarak doğrulandı; anahtar/token çıktıya yazılmadı.
- README açıklamaları kod ve doğrulama sonuçlarıyla karşılaştırıldı. Yalnız dokümantasyon düzenlemeleri için uygulama testleri tekrar çalıştırılmadı.

### Ekip için uygulanacak adımlar

- Güncel kodla `docker compose up --build -d`, ardından `docker compose exec backend alembic upgrade head` çalıştırın. Yeni head `b91d62f083a4`; `alembic current` ve `alembic check` ile kontrol edin. Veritabanını sıfırlamayın veya aynı değişiklik için tekrar revision üretmeyin.
- Yerel backend `.env` dosyanızda `ACCESS_TOKEN_EXPIRE_MINUTES=60` kullanın. Ortam değişiklikleri için `docker compose up -d --force-recreate backend` çalıştırın. Gerçek `SECRET_KEY` paylaşmayın; herkes kendi anahtarını üretmeli. Yeni token süresi için tekrar giriş yapın.
- Frontend'de kayıt için 201 başarı, 409 ise `detail` uyarısı olarak gösterilmeli; eski 202 beklentisi kaldırılmalı. Swagger'da login sonrası access_token'ı Authorize alanına girin. `/me` için 200, logout için 204, aynı token ile tekrar `/me` için 401 beklenir.
- Yeni sorgularda `app.database.connection.get_db` kullanın. Şema değişikliklerini modellerde yapıp `alembic revision --autogenerate -m "açıklama"` ile üretin ve uygulamadan önce inceleyin.
- Testler için `requirements-dev.txt` ve test dosyasındaki ayrı DB talimatını izleyin. Üretimde TLS kurulup `REQUIRE_HTTPS=true` yapılmalı; yerel HTTP ayarı üretime doğrudan taşınmamalı.

## 2026-10-30 — Talha — Primary key adlarının id olarak düzenlenmesi

- Değişiklik: `artists`, `badges`, `tracks`, `posts`, `comments`, `song_messages`, `streaks` ve `daily_exchanges` tablolarının tekil primary key alanları `id` olarak değiştirildi. Foreign key alan adları ve birleşik primary key'ler korundu; FK hedefleri yeni adlara uyarlandı. İlk migration değiştirilmeden, `377e7021c7c0` sürümünü izleyen `a83c19e04d52` migration'ı eklendi. Migration yalnız sütun adlarını değiştirir; tablo veya sütun silmez ve UUID değerlerini korur.
- Kontrol: Docker ortamında 15 tablo, 20 FK ve 40 karşılıklı ORM ilişkisi doğrulandı; PostgreSQL tablo tanımları derlendi. Migration'ın SQL çıktısında sekiz sütun yeniden adlandırma işlemi bulunduğu kontrol edildi. Canlı veritabanına bu migration'ın uygulandığı henüz doğrulanmadı.
- Ekip için adım: Güncel kodu aldıktan ve Docker servislerini başlattıktan sonra proje kökünde `docker compose exec backend alembic upgrade head` çalıştırın. Ardından `docker compose exec backend alembic current` ile `a83c19e04d52 (head)` sürümünü, `docker compose exec backend alembic check` ile model/DB uyumunu kontrol edin. Bu değişiklik için yeniden revision üretmeyin veya veritabanını sıfırlamayın. Kodda doğrudan kullanılan `Track.track_id`, `Artist.artist_id` gibi eski model PK erişimlerini `.id` olarak güncelleyin; `Post.track_id` gibi FK alanları aynı kalır.

## 2026-10-30 — Talha — Auth ayarları, parola hashleme ve JWT yardımcıları

- Değişiklik: `core/config.py` ile ortam değişkenlerini okuyan ve doğrulayan ayarlar eklendi. `SECRET_KEY`, `SecretStr` ile maskelenir ve en az 32 karakter gerektirir; JWT algoritması HS256 ile sınırlıdır. `core/security.py` içinde Argon2 parola hashleme/doğrulama ve varsayılan 15 dakikalık JWT access token üretme/doğrulama fonksiyonları eklendi. Token imzası, süresi, issuer, audience, zorunlu claim'leri, access türü ve kullanıcı UUID'si kontrol edilir. `pwdlib[argon2]`, `PyJWT` ve ileride şemalarda kullanılacak `email-validator` bağımlılıkları eklendi. Kayıt/giriş endpoint'leri, refresh token ve çıkışta token iptali henüz uygulanmadı; `jti` tek başına iptal sağlamaz.
- Kontrol: Kod ve bağımlılıklar incelendi. Geliştirici, Docker'da config yükleme, doğru/yanlış parola doğrulama, token üretme/doğrulama ve geçersiz token reddetme kontrollerini çalıştırıp başarılı olduğunu bildirdi. Tam auth akışı ve refresh/logout testleri henüz yoktur.
- Ekip için adım: `backend/.env` içine her geliştirici kendi rastgele `SECRET_KEY` değerini yazmalı; anahtar üretmek için `docker compose exec backend python -c "import secrets; print(secrets.token_urlsafe(48))"` kullanılabilir. `ALGORITHM=HS256`, `ACCESS_TOKEN_EXPIRE_MINUTES=15`, `JWT_ISSUER=music-app-api`, `JWT_AUDIENCE=music-app-mobile` ayarlarını örnek dosyadan alın. `DATABASE_URL` Compose üzerinden sağlanır. Yeni bağımlılıkları kurmak ve ortam değişkenlerini yüklemek için proje kökünde `docker compose up --build -d --force-recreate backend` çalıştırın. Gerçek anahtarı Git'e eklemeyin; `.env.example` içindeki `SECRET_KEY` alanı boş kalmalı. Bu değişiklik için migration gerekmez.

## Kayıt şablonu

Aşağıdaki şablonu kopyalayıp doldurun. Aynı gün kendi adınıza açılmış bir kayıt varsa yeni başlık açmak yerine o kaydı güncelleyin.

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
