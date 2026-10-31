
import { useState } from "react";
import { BlurView } from "expo-blur";
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export interface ProfilePost {
  id: string;
  trackTitle: string;
  artistName: string;
}

export interface ProfileData {
  username: string;
  bio: string | null;
  avatarUrl: string | null;
  followerCount: number;
  followingCount: number;
  posts: ProfilePost[];
}

interface ProfileScreenProps {
  profile: ProfileData;
  onEdit: () => void;
}

type ProfileTab = "posts" | "series" | "likes";

const TABS: { key: ProfileTab; label: string }[] = [
  { key: "posts", label: "Gönderiler" },
  { key: "series", label: "Seriler" },
  { key: "likes", label: "Beğenilenler" },
];

// Tasarım önizlemesi için örnek veriler.
// Gerçek API bağlantısı yapıldığında kaldırılacak.
const DEMO_GENRES = [
  { name: "Hip-Hop", score: 9.4 },
  { name: "Alternatif Rock", score: 8.8 },
  { name: "Trap", score: 8.5 },
  { name: "R&B", score: 8.0 },
  { name: "Pop", score: 6.5 },
];

const DEMO_BADGES = [
  { symbol: "✦", label: "7 Gün Serisi" },
  { symbol: "♫", label: "İlk Parça" },
  { symbol: "★", label: "Trend Avcısı" },
];

export default function ProfileScreen({
  profile,
  onEdit,
}: ProfileScreenProps) {
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<ProfileTab>("posts");

  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const previewSize = Math.min(
    320,
    width - 48,
    height * 0.48
  );

  const avatarLetter =
    profile.username.trim().charAt(0).toUpperCase() || "?";

  const closePreview = () => setIsPreviewOpen(false);

  return (
    <>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* UST BASLIK */}
        <View style={styles.header}>
          <View style={styles.brand}>
            <View style={styles.brandIcon}>
              <Text style={styles.brandIconText}>♫</Text>
            </View>

            <Text style={styles.brandName}>Music App</Text>
          </View>

          <View style={styles.headerTag}>
            <Text style={styles.headerTagText}>
              PROFİLİM
            </Text>
          </View>
        </View>

        {/* PROFIL KARTI */}
        <View style={styles.profileCard}>
          <View style={styles.profileIdentity}>
            <Pressable
              onPress={() => setIsPreviewOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Profil fotoğrafını büyüt"
            >
              {profile.avatarUrl ? (
                <Image
                  source={{ uri: profile.avatarUrl }}
                  style={styles.avatar}
                />
              ) : (
                <View style={styles.avatarPlaceholder}>
                  <Text style={styles.avatarLetter}>
                    {avatarLetter}
                  </Text>
                </View>
              )}
            </Pressable>

            <View style={styles.identityText}>
              <Text style={styles.identityCaption}>
                KULLANICI PROFİLİ
              </Text>

              <Text
                style={styles.username}
                numberOfLines={1}
              >
                {profile.username}
              </Text>

              <Text
                style={styles.handle}
                numberOfLines={1}
              >
                @{profile.username}
              </Text>
            </View>
          </View>

          <Text style={styles.bio}>
            {profile.bio?.trim() ||
              "Henüz biyografi eklenmedi."}
          </Text>

          {/* ISTATISTIKLER */}
          <View style={styles.stats}>
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>
                {profile.followerCount}
              </Text>
              <Text style={styles.statLabel}>Takipçi</Text>
            </View>

            <View style={styles.statSeparator} />

            <View style={styles.statItem}>
              <Text style={styles.statNumber}>
                {profile.followingCount}
              </Text>
              <Text style={styles.statLabel}>
                Takip Edilen
              </Text>
            </View>

            <View style={styles.statSeparator} />

            <View style={styles.statItem}>
              <Text style={styles.statNumber}>
                {profile.posts.length}
              </Text>
              <Text style={styles.statLabel}>
                Paylaşım
              </Text>
            </View>
          </View>

          {/* PROFIL ISLEMLERI */}
          <View style={styles.actionRow}>
            <Pressable
              style={styles.editButton}
              onPress={onEdit}
              accessibilityRole="button"
              accessibilityLabel="Profili düzenle"
            >
              <Text style={styles.editButtonText}>
                ✎  Profili Düzenle
              </Text>
            </Pressable>

            <View style={styles.compatibilityCard}>
              <Text style={styles.compatibilityLabel}>
                Örnek uyum
              </Text>
              <Text style={styles.compatibilityValue}>
                %84
              </Text>
            </View>
          </View>
        </View>

        {/* GUNLUK PAYLASIM SERISI */}
        <View style={styles.streakCard}>
          <View style={styles.streakIcon}>
            <Text style={styles.streakIconText}>⚡</Text>
          </View>

          <View style={styles.streakContent}>
            <Text style={styles.streakTitle}>
              18 Günlük Paylaşım Serisi
            </Text>
            <Text style={styles.streakDescription}>
              Düzenli paylaşım serin burada görünecek.
            </Text>
          </View>

          <Text style={styles.demoIndicator}>DEMO</Text>
        </View>

        {/* ROZETLER */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            Kazanılan Rozetler
          </Text>

          <Text style={styles.demoLabel}>
            Örnek veriler
          </Text>
        </View>

        <View style={styles.badgesRow}>
          {DEMO_BADGES.map((badge) => (
            <View
              key={badge.label}
              style={styles.badgeCard}
            >
              <Text style={styles.badgeSymbol}>
                {badge.symbol}
              </Text>
              <Text
                style={styles.badgeLabel}
                numberOfLines={1}
              >
                {badge.label}
              </Text>
            </View>
          ))}
        </View>

        {/* MUZIK TURLERI */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            Favori Müzik Türleri
          </Text>

          <Text style={styles.demoLabel}>
            Örnek puanlar
          </Text>
        </View>

        <View style={styles.genresContainer}>
          {DEMO_GENRES.map((genre) => (
            <View
              key={genre.name}
              style={styles.genreChip}
            >
              <Text style={styles.genreName}>
                {genre.name}
              </Text>

              <Text style={styles.genreScore}>
                {genre.score.toFixed(1)}/10
              </Text>
            </View>
          ))}
        </View>

        {/* GONDERI SEKMELERI */}
        <View style={styles.tabs}>
          {TABS.map((tab) => {
            const selected = activeTab === tab.key;

            return (
              <Pressable
                key={tab.key}
                style={[
                  styles.tab,
                  selected && styles.activeTab,
                ]}
                onPress={() => setActiveTab(tab.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
              >
                <Text
                  style={[
                    styles.tabText,
                    selected && styles.activeTabText,
                  ]}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* GONDERILER */}
        {activeTab === "posts" &&
          (profile.posts.length === 0 ? (
            <View style={styles.emptyState}>
              <View style={styles.emptyIconCircle}>
                <Text style={styles.emptyIcon}>♫</Text>
              </View>

              <Text style={styles.emptyTitle}>
                Henüz gönderin yok
              </Text>

              <Text style={styles.emptyDescription}>
                Paylaştığın şarkılar burada görünecek.
              </Text>
            </View>
          ) : (
            <View style={styles.postsContainer}>
              {profile.posts.map((post) => (
                <View
                  key={post.id}
                  style={styles.postCard}
                >
                  <View style={styles.albumPlaceholder}>
                    <Text style={styles.albumIcon}>♫</Text>
                  </View>

                  <View style={styles.postDetails}>
                    <Text
                      style={styles.trackTitle}
                      numberOfLines={1}
                    >
                      {post.trackTitle}
                    </Text>

                    <Text
                      style={styles.artistName}
                      numberOfLines={1}
                    >
                      {post.artistName}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          ))}

        {/* SERILER */}
        {activeTab === "series" && (
          <View style={styles.emptyState}>
            <View style={styles.emptyIconCircle}>
              <Text style={styles.emptyIcon}>♪</Text>
            </View>

            <Text style={styles.emptyTitle}>
              Seriler burada görünecek
            </Text>

            <Text style={styles.emptyDescription}>
              Bu bölüm backend entegrasyonuyla
              geliştirilecek.
            </Text>
          </View>
        )}

        {/* BEGENILENLER */}
        {activeTab === "likes" && (
          <View style={styles.emptyState}>
            <View style={styles.emptyIconCircle}>
              <Text style={styles.emptyIcon}>♡</Text>
            </View>

            <Text style={styles.emptyTitle}>
              Beğenilen şarkılar
            </Text>

            <Text style={styles.emptyDescription}>
              Beğendiğin gönderiler burada listelenecek.
            </Text>
          </View>
        )}
      </ScrollView>

      {/* MINIMAL PROFIL FOTOGRAFI ONIZLEMESI */}
      <Modal
        visible={isPreviewOpen}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={closePreview}
      >
        <View style={styles.modalContainer}>
          <BlurView
            intensity={65}
            tint="dark"
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />

          <View
            pointerEvents="none"
            style={styles.modalShade}
          />

          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={closePreview}
            accessibilityRole="button"
            accessibilityLabel="Fotoğraf önizlemesini kapat"
          />

          <View
            style={[
              styles.previewPhotoContainer,
              {
                width: previewSize,
                height: previewSize,
                borderRadius: previewSize / 2,
              },
            ]}
          >
            {profile.avatarUrl ? (
              <Image
                source={{ uri: profile.avatarUrl }}
                style={{
                  width: previewSize,
                  height: previewSize,
                  borderRadius: previewSize / 2,
                }}
                resizeMode="cover"
                accessibilityLabel="Büyük profil fotoğrafı"
              />
            ) : (
              <View
                style={[
                  styles.previewPlaceholder,
                  {
                    width: previewSize,
                    height: previewSize,
                    borderRadius: previewSize / 2,
                  },
                ]}
              >
                <Text style={styles.previewLetter}>
                  {avatarLetter}
                </Text>
              </View>
            )}
          </View>

          <Pressable
            style={[
              styles.closeButton,
              { top: insets.top + 16 },
            ]}
            onPress={closePreview}
            accessibilityRole="button"
            accessibilityLabel="Kapat"
          >
            <Text style={styles.closeButtonText}>×</Text>
          </Pressable>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0D0E16",
  },
  content: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 50,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
  },

  // UST BASLIK
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 20,
  },
  brand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },
  brandIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: "#292041",
    alignItems: "center",
    justifyContent: "center",
  },
  brandIconText: {
    color: "#B69AFF",
    fontSize: 19,
  },
  brandName: {
    color: "#FFFFFF",
    fontSize: 17,
    fontWeight: "700",
  },
  headerTag: {
    backgroundColor: "#1D1B2C",
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
  },
  headerTagText: {
    color: "#B69AFF",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1,
  },

  // PROFIL KARTI
  profileCard: {
    backgroundColor: "#1B1B2A",
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: "#302B44",
  },
  profileIdentity: {
    flexDirection: "row",
    alignItems: "center",
    gap: 15,
  },
  avatar: {
    width: 76,
    height: 76,
    borderRadius: 38,
  },
  avatarPlaceholder: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: "#7656E8",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarLetter: {
    color: "#FFFFFF",
    fontSize: 32,
    fontWeight: "700",
  },
  identityText: {
    flex: 1,
  },
  identityCaption: {
    color: "#B69AFF",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.2,
    marginBottom: 5,
  },
  username: {
    color: "#FFFFFF",
    fontSize: 22,
    fontWeight: "700",
  },
  handle: {
    color: "#9D9AAC",
    fontSize: 13,
    marginTop: 3,
  },
  bio: {
    color: "#C7C4D4",
    fontSize: 13,
    lineHeight: 20,
    marginTop: 18,
  },

  // ISTATISTIKLER
  stats: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 20,
    paddingVertical: 15,
    backgroundColor: "#242337",
    borderRadius: 14,
  },
  statItem: {
    flex: 1,
    alignItems: "center",
  },
  statNumber: {
    color: "#FFFFFF",
    fontSize: 17,
    fontWeight: "700",
  },
  statLabel: {
    color: "#A7A3B8",
    fontSize: 11,
    marginTop: 5,
  },
  statSeparator: {
    width: 1,
    height: 26,
    backgroundColor: "#403B55",
  },

  // PROFIL ISLEMLERI
  actionRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 15,
  },
  editButton: {
    flex: 1,
    backgroundColor: "#39344D",
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  editButtonText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  compatibilityCard: {
    minWidth: 100,
    borderRadius: 12,
    paddingHorizontal: 12,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#292041",
  },
  compatibilityLabel: {
    color: "#B69AFF",
    fontSize: 10,
  },
  compatibilityValue: {
    color: "#D4BDFF",
    fontSize: 17,
    fontWeight: "800",
    marginTop: 2,
  },

  // GUNLUK SERI
  streakCard: {
    marginTop: 14,
    borderRadius: 16,
    backgroundColor: "#292230",
    padding: 15,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderColor: "#493547",
  },
  streakIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "#493044",
    alignItems: "center",
    justifyContent: "center",
  },
  streakIconText: {
    fontSize: 23,
    color: "#FFBA6B",
  },
  streakContent: {
    flex: 1,
  },
  streakTitle: {
    color: "#F2B36C",
    fontWeight: "700",
    fontSize: 13,
  },
  streakDescription: {
    color: "#C2ACB4",
    fontSize: 11,
    marginTop: 5,
    lineHeight: 16,
  },
  demoIndicator: {
    color: "#9F8392",
    fontSize: 9,
    fontWeight: "700",
  },

  // BOLUM BASLIKLARI
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 27,
    marginBottom: 13,
  },
  sectionTitle: {
    color: "#FFFFFF",
    fontSize: 17,
    fontWeight: "700",
  },
  demoLabel: {
    color: "#858197",
    fontSize: 10,
  },

  // ROZETLER
  badgesRow: {
    flexDirection: "row",
    gap: 8,
  },
  badgeCard: {
    flex: 1,
    minWidth: 0,
    backgroundColor: "#20202E",
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 5,
    alignItems: "center",
    gap: 7,
  },
  badgeSymbol: {
    color: "#D8AB72",
    fontSize: 20,
  },
  badgeLabel: {
    color: "#CAC6D8",
    fontSize: 10,
    textAlign: "center",
  },

  // MUZIK TURLERI
  genresContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  genreChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 10,
    backgroundColor: "#292340",
    borderWidth: 1,
    borderColor: "#403354",
  },
  genreName: {
    color: "#E4D8FF",
    fontSize: 12,
    fontWeight: "600",
  },
  genreScore: {
    color: "#AD99D4",
    fontSize: 11,
  },

  // GONDERI SEKMELERI
  tabs: {
    flexDirection: "row",
    gap: 5,
    backgroundColor: "#1A1B28",
    borderRadius: 13,
    padding: 5,
    marginTop: 27,
    marginBottom: 14,
  },
  tab: {
    flex: 1,
    borderRadius: 9,
    paddingVertical: 11,
    alignItems: "center",
  },
  activeTab: {
    backgroundColor: "#8B62E9",
  },
  tabText: {
    color: "#AAA5BB",
    fontSize: 12,
    fontWeight: "600",
  },
  activeTabText: {
    color: "#FFFFFF",
  },

  // BOS DURUM
  emptyState: {
    backgroundColor: "#1B1B29",
    borderRadius: 18,
    padding: 30,
    alignItems: "center",
    minHeight: 185,
    justifyContent: "center",
  },
  emptyIconCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: "#302549",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 14,
  },
  emptyIcon: {
    color: "#B496FF",
    fontSize: 28,
  },
  emptyTitle: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  emptyDescription: {
    color: "#A6A2B5",
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
    marginTop: 8,
  },

  // SARKI KARTLARI
  postsContainer: {
    gap: 10,
  },
  postCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#1F1F2D",
    padding: 13,
    borderRadius: 14,
    gap: 13,
  },
  albumPlaceholder: {
    width: 54,
    height: 54,
    backgroundColor: "#352750",
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  albumIcon: {
    color: "#BD9CFF",
    fontSize: 26,
  },
  postDetails: {
    flex: 1,
  },
  trackTitle: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  artistName: {
    color: "#A6A2B5",
    fontSize: 12,
    marginTop: 5,
  },

  // FOTO ONIZLEMESI - ONCEDEN TEST EDILEN TASARIM
  modalContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  modalShade: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0, 0, 0, 0.38)",
  },
  previewPhotoContainer: {
    overflow: "hidden",
    backgroundColor: "#1D1F29",
  },
  previewPlaceholder: {
    backgroundColor: "#7656E8",
    justifyContent: "center",
    alignItems: "center",
  },
  previewLetter: {
    color: "#FFFFFF",
    fontSize: 100,
    fontWeight: "700",
  },
  closeButton: {
    position: "absolute",
    right: 24,
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "rgba(255,255,255,0.10)",
    justifyContent: "center",
    alignItems: "center",
  },
  closeButtonText: {
    color: "#FFFFFF",
    fontSize: 30,
    fontWeight: "300",
    lineHeight: 34,
  },
});
