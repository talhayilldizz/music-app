import ProfileScreen from "./ProfileScreen";
import { palette } from "../lib/palette";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { ApiError } from "../lib/auth";
import type { ChatUser } from "../lib/messages";
import {
  getPublicProfile,
  setFollowing,
  type FollowListKind,
  type PublicUserProfileRead,
} from "../lib/follow";
import {
  BackButton,
  SocialStatus,
  socialStyles as s,
} from "../components/SocialUI";

export default function PublicProfileScreen({
  token,
  postsRevision,
  userId,
  currentUserId,
  onBack,
  onList,
  onSendMessage,
  onChanged,
  onSessionExpired,
}: {
  token: string;
  postsRevision: number;
  userId: string;
  currentUserId: string;
  onBack: () => void;
  onList: (id: string, kind: FollowListKind) => void;
  onSendMessage: (peer: ChatUser) => void;
  onChanged: (profile: PublicUserProfileRead) => void;
  onSessionExpired: () => void;
}) {
  const [profile, setProfile] = useState<PublicUserProfileRead | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 2000);
    return () => clearTimeout(timer);
  }, [notice]);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const lifetime = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    getPublicProfile(token, userId, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setProfile(data);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && err.status === 401) onSessionExpired();
        else
          setError(err instanceof Error ? err.message : "Profil yüklenemedi.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [token, userId, attempt, onSessionExpired]);
  const toggle = async () => {
    if (!profile || busy.current) return;
    const signal = lifetime.current?.signal;
    busy.current = true;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      try {
        await setFollowing(token, userId, !profile.is_following, signal);
      } catch (err) {
        if (!(err instanceof ApiError && err.status === 409)) throw err;
      }
      // Always reconcile with server, including duplicate follow responses.
      const updated = await getPublicProfile(token, userId, signal);
      if (!signal?.aborted) {
        onChanged(updated);
        setProfile(updated);
        setNotice(updated.is_following ? "Takip ediyorsun." : "Takipten çıktın.");
      }
    } catch (err) {
      if (signal?.aborted) return;
      if (err instanceof ApiError && err.status === 401) onSessionExpired();
      else {
        setError(err instanceof Error ? err.message : "İşlem tamamlanamadı.");

      }
    } finally {
      busy.current = false;
      if (!signal?.aborted) setSaving(false);
    }
  };
  const retry = () => {
    setLoading(true);
    setError("");
    setAttempt((value) => value + 1);
  };

  if (!profile) {
    return (
      <View style={s.container}>
        <BackButton onPress={onBack} />
        <SocialStatus loading={loading} error={error} retry={retry} />
      </View>
    );
  }

  const following = profile.is_following;
  return (
    <ProfileScreen
      profile={{
        username: profile.username,
        bio: profile.bio,
        avatarUrl: profile.profile_image_url,
        followerCount: profile.followers_count,
        followingCount: profile.following_count,
        posts: [],
      }}
      userId={userId}
      postsToken={token}
      postsViewerId={currentUserId}
      postsRevision={postsRevision}
      onPostsSessionExpired={onSessionExpired}
      publicSpotify={profile}
      publicBadges={profile.badges}
      publicMusicProfile={saving || loading || error ? null : profile.music_profile}
      musicCompatibility={saving || loading || error ? null : profile.music_compatibility}
      onBack={onBack}
      onList={onList}
      listsDisabled={saving || loading || !!error}
      notice={notice}
      action={error || loading ? (
        <SocialStatus loading={loading} error={error} retry={retry} />
      ) : userId !== currentUserId && (
        <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: saving, busy: saving }}
          disabled={saving}
          onPress={toggle}
          style={({ pressed }) => [
            styles.follow, following && styles.following,
            (pressed || saving) && { opacity: 0.7 },
          ]}
        >
          {saving && <ActivityIndicator size="small" color={following ? palette.text : palette.charcoal} />}
          <Text style={[styles.label, following && { color: palette.accent }]}>
            {saving ? "İşleniyor…" : following ? "Takipten Çık" : "Takip Et"}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => onSendMessage(profile)}
          style={({ pressed }) => [styles.follow, styles.following, pressed && { opacity: 0.7 }]}
        >
          <Text style={styles.songLabel}>Mesaj gönder</Text>
        </Pressable>
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  actions: { gap: 8, flexDirection: "row", flexWrap: "wrap" },
  songLabel: { color: palette.accent, fontSize: 14, fontWeight: "700" },
  follow: { minHeight: 44, paddingHorizontal: 20, borderRadius: 12, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: palette.accent, borderWidth: 1, borderColor: palette.accent },
  following: { backgroundColor: palette.surfaceAccent, borderColor: palette.accent },
  label: { color: palette.charcoal, fontSize: 14, fontWeight: "700" },
});
