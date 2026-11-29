import ProfilePosts from "../components/posts/ProfilePosts";
import MusicProfileSection, { MusicProfileScores } from "../components/MusicProfileSection";
import { getPublicProfile, type FollowListKind, type PublicUserProfileRead } from "../lib/follow";
import { BackButton, SocialStatus, SuccessNotice } from "../components/SocialUI";
import BrandLogo from "../components/BrandLogo";
import SpotifyConnectionCard from "../components/spotify/SpotifyConnectionCard";
import PublicSpotifyCard from "../components/spotify/PublicSpotifyCard";
import { ApiError, type AuthUser } from "../lib/auth";
import { palette } from "../lib/palette";

import { useEffect, useState } from "react";
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import {
  ActivityIndicator,
  Alert,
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
  followerCount: number | null;
  followingCount: number | null;
  posts: ProfilePost[];
}

interface ProfileScreenProps {
  profile: ProfileData;
  onEdit?: () => void;
  onBack?: () => void;
  action?: React.ReactNode;
  notice?: string;
  listsDisabled?: boolean;
  onLogout?: () => void;
  onProfileLoaded?: (user: AuthUser) => void;
  token?: string;
  postsToken?: string;
  postsViewerId?: string;
  postsRevision?: number;
  onPostsSessionExpired?: () => void;
  userId?: string;
  socialRevision?: number;
  onList?: (id: string, kind: FollowListKind) => void;
  publicSpotify?: Pick<PublicUserProfileRead, "spotify_connected" | "spotify_profile_url">;
  publicMusicProfile?: PublicUserProfileRead["music_profile"];
  musicCompatibility?: PublicUserProfileRead["music_compatibility"];
}

type ProfileTab = "posts" | "series" | "likes";

const TABS: { key: ProfileTab; label: string }[] = [
  { key: "posts", label: "Gönderiler" },
  { key: "series", label: "Seriler" },
  { key: "likes", label: "Beğenilenler" },
];

const DEMO_BADGES = [
  { symbol: "✦", label: "7 Gün Serisi" },
  { symbol: "♫", label: "İlk Parça" },
  { symbol: "★", label: "Trend Avcısı" },
];

export default function ProfileScreen({
  profile,
  onEdit, onBack, action, notice, listsDisabled,
  onLogout,
  onProfileLoaded,
  postsToken, postsViewerId, postsRevision = 0, onPostsSessionExpired,
  token, userId, socialRevision, onList,
  publicSpotify,
  publicMusicProfile,
  musicCompatibility,
}: ProfileScreenProps) {
  const [postTotal, setPostTotal] = useState<number | null>(null);
  const isPublic = !!onBack;
  const [counts, setCounts] = useState<PublicUserProfileRead | null>(null);
  const [countsError, setCountsError] = useState("");
  const [countsAttempt, setCountsAttempt] = useState(0);
  useEffect(() => {
    if (!token || !userId) return;
    const controller = new AbortController();
    getPublicProfile(token, userId, controller.signal).then(data => {
      if (!controller.signal.aborted) { setCounts(data); setCountsError(""); }
    }).catch(error => {
      if (controller.signal.aborted) return;
      if (error instanceof ApiError && error.status === 401) onLogout?.();
      else setCountsError(error instanceof Error ? error.message : "Takip sayıları yüklenemedi.");
    });
    return () => controller.abort();
  }, [token, userId, socialRevision, countsAttempt, onLogout]);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<ProfileTab>("posts");

  useEffect(() => {
    if (!token || !onProfileLoaded) return;
    let active = true;
    request<AuthUser>("/auth/me", "GET", undefined, token)
      .then((user) => { if (active) onProfileLoaded(user); })
      .catch((error) => {
        if (active && error instanceof ApiError && error.status === 401) onLogout?.();
      });
    return () => { active = false; };
  }, [token, onProfileLoaded, onLogout]);

  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const previewSize = Math.min(
    320,
    width - 48,
    height * 0.48
  );

  const avatarLetter =
    profile.username.trim().charAt(0).toUpperCase() || "?";

  const handleLogout = async () => {
    if (!token || isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      await request("/auth/logout", "POST", undefined, token);
      onLogout?.();
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        onLogout?.();
      } else {
        Alert.alert("Çıkış yapılamadı", error instanceof Error ? error.message : "Tekrar dene.");
      }
    } finally {
      setIsLoggingOut(false);
    }
  };

  const closePreview = () => setIsPreviewOpen(false);

  return (
    <>
      {onBack && <View style={[styles.header, styles.publicHeader]}>
        <BackButton onPress={onBack} />
        <View style={styles.headerTag}>
          <Text style={styles.headerTagText}>PROFİL</Text>
        </View>
      </View>}
      <ScrollView
        style={styles.container}
        contentContainerStyle={[styles.content, isPublic && styles.publicContent]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* UST BASLIK */}
        {!isPublic && <View style={styles.header}>
          <View style={styles.brand}><BrandLogo compact /></View>

          <View style={styles.headerTag}>
            <Text style={styles.headerTagText}>
              PROFİLİM
            </Text>
          </View>
        </View>}

        {/* PROFIL KARTI */}
        <View style={styles.profileCard}>
          <LinearGradient
            colors={["#454B34", "#282D23", "#22251F"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.cover}
          >
            <View style={styles.coverCopy}>
              <Text style={styles.coverEyebrow}>HER PROFİL BİR PLAK.</Text>
              <Text style={styles.coverTitle}>
                {profile.bio?.trim() || "Henüz biyografi eklenmedi."}
              </Text>
            </View>
            <Image
              source={require("../../assets/logo3.png")}
              style={styles.bannerLogo}
              resizeMode="contain"
              pointerEvents="none"
              accessible={false}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            />
          </LinearGradient>
          <View style={styles.profileBody}>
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
                    resizeMode="cover"
                    accessibilityLabel="Profil fotoğrafı"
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
                  MÜZİKLE KENDİN OL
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

            {/* ISTATISTIKLER */}
            <View style={styles.stats}>
              <Pressable accessibilityRole="button" accessibilityLabel="Takipçileri aç" disabled={!userId || listsDisabled} onPress={() => userId && onList?.(userId, "followers")} style={({ pressed }) => [styles.statItem, pressed && { opacity: 0.65 }]}>
                <Text style={styles.statNumber}>
                  {counts?.followers_count ?? profile.followerCount ?? "—"}
                </Text>
                <Text style={styles.statLabel}>Takipçi{userId ? " ›" : ""}</Text>
              </Pressable>

              <View style={styles.statSeparator} />

              <Pressable accessibilityRole="button" accessibilityLabel="Takip edilenleri aç" disabled={!userId || listsDisabled} onPress={() => userId && onList?.(userId, "following")} style={({ pressed }) => [styles.statItem, pressed && { opacity: 0.65 }]}>
                <Text style={styles.statNumber}>
                  {counts?.following_count ?? profile.followingCount ?? "—"}
                </Text>
                <Text style={styles.statLabel}>
                  Takip Edilen{userId ? " ›" : ""}
                </Text>
              </Pressable>

              <View style={styles.statSeparator} />

              <View style={styles.statItem}>
                <Text style={styles.statNumber}>
                  {postTotal ?? ((token || postsToken) ? "—" : profile.posts.length)}
                </Text>
                <Text style={styles.statLabel}>
                  Paylaşım
                </Text>
              </View>
            </View>

            {!!countsError && <SocialStatus error={countsError} retry={() => setCountsAttempt(v => v + 1)} />}
            {/* PROFIL ISLEMLERI */}
            {(onEdit || action) && <View style={styles.actionRow}>
              {action || (
              <Pressable
                style={styles.editButton}
                onPress={onEdit}
                accessibilityRole="button"
                accessibilityLabel="Profili düzenle"
              >
                <Ionicons name="create-outline" size={18} color={palette.charcoal} />
                <Text style={styles.editButtonText}>Profili düzenle</Text>
              </Pressable>
              )}
            </View>}
          </View>
        </View>

        {isPublic && publicSpotify && <PublicSpotifyCard
          key={userId}
          username={profile.username}
          connected={publicSpotify.spotify_connected}
          profileUrl={publicSpotify.spotify_profile_url}
        />}
        {isPublic && publicMusicProfile && <>
          {musicCompatibility != null && <View style={styles.compatibilityCard}>
            <View style={styles.compatibilityHeader}>
              <View style={styles.compatibilityCopy}>
                <Text style={styles.sectionTitle}>Seninle müzik uyumu</Text>
                <Text style={styles.compatibilityDescription}>Yedi müzik türündeki tercihlerinize göre</Text>
              </View>
              <Text style={styles.compatibilityScore}>%{musicCompatibility}</Text>
            </View>
            <View style={styles.compatibilityTrack}>
              <View style={[styles.compatibilityFill, { width: `${musicCompatibility}%` }]} />
            </View>
          </View>}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Müzik DNA’sı</Text>
          </View>
          <MusicProfileScores profile={publicMusicProfile} />
        </>}
        {!isPublic && <>
        <SpotifyConnectionCard key={token ?? "preview"} token={token} onSessionExpired={onLogout} />
        {/* ROZETLER */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            Küçük başarılar, büyük ritimler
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
              <View style={styles.badgeMedallion}>
                <Text style={styles.badgeSymbol}>{badge.symbol}</Text>
              </View>
              <Text
                style={styles.badgeLabel}
                numberOfLines={1}
              >
                {badge.label}
              </Text>
            </View>
          ))}
        </View>

        <MusicProfileSection key={token ?? "preview"} token={token} onSessionExpired={onLogout} />

        </>}

        {/* GONDERI SEKMELERI */}
        <View style={styles.tabs}>
          {(isPublic ? TABS.slice(0, 1) : TABS).map((tab) => {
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
        {activeTab === "posts" && ((token || postsToken) && userId ? (
          <ProfilePosts token={(token || postsToken)!} userId={userId} viewerId={postsViewerId ?? userId} own={!isPublic} revision={postsRevision}
            onSessionExpired={(onLogout || onPostsSessionExpired)!} onTotal={setPostTotal} />
        ) : (profile.posts.length === 0 ? (
            <View style={styles.emptyState}>
              <View style={styles.emptyIconCircle}>
                <Text style={styles.emptyIcon}>♫</Text>
              </View>

              <Text style={styles.emptyTitle}>
                {isPublic ? "Gönderiler henüz kullanılamıyor" : "Henüz gönderin yok"}
              </Text>

              <Text style={styles.emptyDescription}>
                {isPublic ? "Paylaşımlar açıldığında burada görünecek." : "Paylaştığın şarkılar burada görünecek."}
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
          )))}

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
              Şarkıların bir hikâyeye dönüşsün. Seriler yakında burada.
            </Text>
          </View>
        )}

        {/* BEGENILENLER */}
        {activeTab === "likes" && (token && userId && onLogout ? (
          <ProfilePosts token={token} userId={userId} viewerId={userId} own={false} liked
            revision={postsRevision} onSessionExpired={onLogout} />
        ) : (
          <View style={styles.emptyState}>
            <View style={styles.emptyIconCircle}>
              <Text style={styles.emptyIcon}>♡</Text>
            </View>

            <Text style={styles.emptyTitle}>
              Beğenilen şarkılar
            </Text>

            <Text style={styles.emptyDescription}>
              Beğendiğin gönderileri görmek için giriş yap.
            </Text>
          </View>
        ))}
        {token && onLogout && (
          <View style={styles.logoutFooter}>
                <Pressable
                  onPress={() => void handleLogout()}
                  disabled={isLoggingOut}
                  accessibilityRole="button"
                  accessibilityLabel={isLoggingOut ? "Çıkış yapılıyor" : "Çıkış yap"}
                  accessibilityState={{ disabled: isLoggingOut, busy: isLoggingOut }}
                  style={({ pressed }) => [
                    styles.logoutButton,
                    pressed && styles.logoutButtonPressed,
                    isLoggingOut && styles.logoutButtonDisabled,
                  ]}
                >
                  {isLoggingOut ? (
                    <ActivityIndicator size="small" color={palette.accent} />
                  ) : (
                    <Ionicons name="log-out-outline" size={20} color={palette.accent} />
                  )}
                  <Text style={styles.logoutText}>
                    {isLoggingOut ? "Çıkış yapılıyor…" : "Çıkış yap"}
                  </Text>
                </Pressable>
          </View>
        )}
      </ScrollView>
      {!!notice && <SuccessNotice message={notice} />}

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
  compatibilityCard: { marginTop: 22, padding: 18, borderRadius: 18, gap: 14, backgroundColor: palette.surfaceAccent, borderWidth: 1, borderColor: palette.border },
  compatibilityHeader: { flexDirection: "row", alignItems: "center", gap: 12 },
  compatibilityCopy: { flex: 1, gap: 6 },
  compatibilityDescription: { color: palette.muted, fontSize: 12, lineHeight: 18 },
  compatibilityScore: { color: palette.mint, fontSize: 28, fontWeight: "700" },
  compatibilityTrack: { height: 6, borderRadius: 3, backgroundColor: palette.surface, overflow: "hidden" },
  compatibilityFill: { height: "100%", borderRadius: 3, backgroundColor: palette.mint },
  logoutFooter: { marginTop: 28 },
  logoutButton: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: palette.surface,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  logoutButtonPressed: {
    backgroundColor: palette.surfaceAccent,
    borderColor: palette.accent,
  },
  logoutButtonDisabled: { opacity: 0.6 },
  logoutText: {
    color: palette.accent,
    fontSize: 14,
    fontWeight: "600",
  },

  cover: { minHeight: 164, padding: 22, paddingBottom: 40, overflow: "hidden", justifyContent: "center" },
  coverCopy: { zIndex: 1, maxWidth: "65%" },
  coverEyebrow: { color: palette.mint, fontSize: 9, letterSpacing: 1.7, fontWeight: "700", marginBottom: 10 },
  coverTitle: { color: palette.text, fontSize: 18, lineHeight: 26, letterSpacing: -0.3, fontWeight: "600" },
  bannerLogo: { position: "absolute", right: 12, top: 10, width: "30%", height: 144 },
  profileBody: { padding: 20 },
  badgeMedallion: { width: 40, height: 40, borderRadius: 20, backgroundColor: palette.surfaceAccent, alignItems: "center", justifyContent: "center" },
  container: {
    flex: 1,
    backgroundColor: palette.charcoal,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 50,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
  },

  // UST BASLIK
  publicHeader: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
    marginBottom: 0,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    backgroundColor: palette.charcoal,
  },
  publicContent: { paddingTop: 0 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 20,
  },
  brand: { flex: 1, maxWidth: 210, marginRight: 12 },
  headerTag: {
    backgroundColor: palette.surface,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
  },
  headerTagText: {
    color: palette.lilac,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1,
  },

  // PROFIL KARTI
  profileCard: {
    backgroundColor: palette.surface,
    borderRadius: 26,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: palette.border,
  },
  profileIdentity: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    marginTop: -44,
  },
  avatar: {
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 5,
    borderColor: palette.surface,
  },
  avatarPlaceholder: {
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 5,
    borderColor: palette.surface,
    backgroundColor: palette.surfaceAccent,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarLetter: {
    color: palette.mint,
    fontSize: 32,
    fontWeight: "700",
  },
  identityText: {
    flex: 1,
    paddingTop: 46,
  },
  identityCaption: {
    color: palette.lilac,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.2,
    marginBottom: 5,
  },
  username: {
    color: palette.text,
    fontSize: 25,
    letterSpacing: -0.8,
    fontWeight: "700",
  },
  handle: {
    color: palette.muted,
    fontSize: 13,
    marginTop: 3,
  },

  // ISTATISTIKLER
  stats: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 20,
    paddingVertical: 15,
    backgroundColor: palette.surface,
    borderRadius: 14,
  },
  statItem: {
    flex: 1,
    alignItems: "center",
  },
  statNumber: {
    color: palette.text,
    fontSize: 17,
    fontWeight: "700",
  },
  statLabel: {
    color: palette.muted,
    fontSize: 11,
    marginTop: 5,
  },
  statSeparator: {
    width: 1,
    height: 26,
    backgroundColor: palette.surfaceAccent,
  },

  // PROFIL ISLEMLERI
  actionRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 15,
  },
  editButton: {
    flex: 1,
    backgroundColor: palette.accent,
    borderRadius: 14,
    flexDirection: "row",
    gap: 8,
    minHeight: 48,
    paddingVertical: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  editButtonText: {
    color: palette.charcoal,
    fontSize: 13,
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
    color: palette.text,
    fontSize: 15,
    fontWeight: "700",
    flex: 1,
  },
  demoLabel: {
    color: palette.subtle,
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
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 18,
    paddingVertical: 18,
    paddingHorizontal: 5,
    alignItems: "center",
    gap: 7,
  },
  badgeSymbol: {
    color: palette.peach,
    fontSize: 20,
  },
  badgeLabel: {
    color: palette.muted,
    fontSize: 10,
    textAlign: "center",
  },

  // GONDERI SEKMELERI
  tabs: {
    flexDirection: "row",
    gap: 5,
    backgroundColor: palette.surface,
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
    backgroundColor: palette.surfaceAccent,
  },
  tabText: {
    color: palette.muted,
    fontSize: 12,
    fontWeight: "600",
  },
  activeTabText: {
    color: palette.accent,
  },

  // BOS DURUM
  emptyState: {
    borderWidth: 1,
    borderColor: palette.border,
    borderStyle: "dashed",
    borderRadius: 20,
    padding: 30,
    alignItems: "center",
    minHeight: 185,
    justifyContent: "center",
  },
  emptyIconCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: palette.surfaceAccent,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 14,
  },
  emptyIcon: {
    color: palette.lilac,
    fontSize: 28,
  },
  emptyTitle: {
    color: palette.text,
    fontSize: 15,
    fontWeight: "700",
  },
  emptyDescription: {
    color: palette.muted,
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
    backgroundColor: palette.surface,
    padding: 13,
    borderRadius: 14,
    gap: 13,
  },
  albumPlaceholder: {
    width: 54,
    height: 54,
    backgroundColor: palette.surfaceAccent,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  albumIcon: {
    color: palette.lilac,
    fontSize: 26,
  },
  postDetails: {
    flex: 1,
  },
  trackTitle: {
    color: palette.text,
    fontSize: 14,
    fontWeight: "700",
  },
  artistName: {
    color: palette.muted,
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
    backgroundColor: palette.surface,
  },
  previewPlaceholder: {
    backgroundColor: palette.surfaceAccent,
    justifyContent: "center",
    alignItems: "center",
  },
  previewLetter: {
    color: palette.mint,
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
    color: palette.text,
    fontSize: 30,
    fontWeight: "300",
    lineHeight: 34,
  },
});

async function request<T>(path: string, method: string, body?: unknown, token?: string): Promise<T> {
  const baseUrl = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, "");
  if (!baseUrl) throw new Error("API adresi tanımlı değil. EXPO_PUBLIC_API_URL ayarını kontrol et.");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        Accept: "application/json",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
    if (response.status === 204) return undefined as T;
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const detail = data?.detail;
      const message = typeof detail === "string" ? detail
        : response.status === 422 ? "Bilgilerin biçimini ve uzunluğunu kontrol et."
        : response.status === 429 ? "Çok fazla deneme yaptın. Bir süre sonra tekrar dene."
        : response.status === 401 ? "Oturumun sona erdi. Tekrar giriş yap."
        : "İşlem tamamlanamadı. Tekrar dene.";
      throw new ApiError(message, response.status);
    }
    if (data === null) throw new Error("Sunucudan geçersiz yanıt alındı.");
    return data as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (controller.signal.aborted) throw new Error("Sunucu yanıt vermedi. Tekrar dene.");
    throw new Error("Sunucuya bağlanılamadı. API adresini ve bağlantını kontrol et.");
  } finally {
    clearTimeout(timeout);
  }
}
