import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { SocialStatus, UserAvatar } from "../components/SocialUI";
import { ApiError } from "../lib/auth";
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type Notification,
} from "../lib/notifications";
import { palette } from "../lib/palette";
import type { ChatUser } from "../lib/messages";

const notificationMessages: Record<Notification["type"], string> = {
  follow: "seni takip etti.",
  spotify_connected: "Spotify hesabını bağladı.",
  post_like: "gönderini beğendi.",
  post_comment: "gönderine yorum yaptı.",
  song_request: "sana bir mesaj isteği gönderdi.",
  song_message: "sana bir şarkı gönderdi.",
  conversation_started: "seninle bir sohbet başlattı.",
};

const notificationIcons = {
  follow: "person-add-outline",
  spotify_connected: "musical-notes-outline",
  post_like: "heart-outline",
  post_comment: "chatbubble-ellipses-outline",
  song_request: "mail-unread-outline",
  song_message: "musical-note-outline",
  conversation_started: "chatbubbles-outline",
} as const;

type Props = {
  token: string;
  onOpenProfile: (id: string) => void;
  onOpenPost: (id: string) => void;
  onOpenSongRequests: () => void;
  onOpenSongChat: (peer: ChatUser) => void;
  onUnreadChanged: () => void;
  onSessionExpired: () => void;
};

export default function NotificationsScreen({
  token, onOpenPost, onOpenProfile, onOpenSongRequests, onOpenSongChat, onUnreadChanged, onSessionExpired,
}: Props) {
  const [items, setItems] = useState<Notification[]>([]);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [busy, setBusy] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  const unreadCount = items.filter((item) => !item.read_at).length;

  const showError = useCallback((reason: unknown) => {
    if (reason instanceof ApiError && reason.status === 401) {
      onSessionExpired();
      return;
    }
    setError(reason instanceof Error ? reason.message : "Bildirim işlemi tamamlanamadı.");
  }, [onSessionExpired]);

  const load = useCallback(async (offset: number, signal?: AbortSignal) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const page = await getNotifications(token, offset, signal);
      if (signal?.aborted) return;
      setItems((current) => {
        if (offset === 0) return page.items;
        const seen = new Set(current.map((item) => item.id));
        return [...current, ...page.items.filter((item) => !seen.has(item.id))];
      });
      setNextOffset(page.next_offset);
      setLoaded(true);
    } catch (reason) {
      if (!signal?.aborted) showError(reason);
    } finally {
      if (!signal?.aborted) {
        pending.current = false;
        setBusy(false);
      }
    }
  }, [showError, token]);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => {
      if (!controller.signal.aborted) return load(0, controller.signal);
    });
    return () => {
      controller.abort();
      pending.current = false;
    };
  }, [load]);

  async function read(item?: Notification) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      if (item) {
        if (!item.read_at) {
          await markNotificationRead(token, item.id);
          setItems((current) => current.map((row) => row.id === item.id
            ? { ...row, read_at: new Date().toISOString() } : row));
          onUnreadChanged();
        }
        if (item.type === "post_like" || item.type === "post_comment") {
          if (item.post_id) onOpenPost(item.post_id);
          else setError("Bu bildirimin bağlı olduğu gönderi artık açılamıyor.");
        }
        else if (item.type === "song_request") onOpenSongRequests();
        else if (item.type === "song_message" || item.type === "conversation_started") {
          onOpenSongChat({ id: item.actor_id, username: item.username, profile_image_url: item.profile_image_url });
        }
        else onOpenProfile(item.actor_id);
      } else {
        await markAllNotificationsRead(token);
        const readAt = new Date().toISOString();
        setItems((current) => current.map((row) => ({ ...row, read_at: row.read_at ?? readAt })));
        onUnreadChanged();
      }
    } catch (reason) {
      showError(reason);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <View style={styles.heading}>
          <View style={styles.headingIcon}><Ionicons name="notifications-outline" size={23} color={palette.accent} /></View>
          <View style={styles.headingCopy}>
            <Text accessibilityRole="header" style={styles.title}>Bildirimler</Text>
            <Text style={styles.subtitle}>{!loaded ? "Bildirimler yükleniyor" : unreadCount > 0 ? "Yeni bildirimlerin var" : "Son etkinliklerini burada görebilirsin"}</Text>
          </View>
        </View>
        {unreadCount > 0 && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Tüm bildirimleri okundu işaretle"
            accessibilityState={{ disabled: busy }}
            disabled={busy}
            onPress={() => void read()}
            style={({ pressed }) => [styles.markAll, (pressed || busy) && styles.pressed]}
          >
            <Ionicons name="checkmark-done-outline" size={17} color={palette.mint} />
            <Text style={styles.markAllText}>Tümünü okundu yap</Text>
          </Pressable>
        )}
      </View>
      {error ? <SocialStatus error={error} retry={() => void load(0)} /> : null}
      {!loaded && busy ? <SocialStatus loading /> : null}
      {loaded && (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          onRefresh={() => void load(0)}
          refreshing={busy}
          ListHeaderComponent={items.length > 0 ? <Text style={styles.sectionLabel}>SON ETKİNLİKLER</Text> : undefined}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <View style={styles.emptyIcon}><Ionicons name="notifications-off-outline" size={27} color={palette.mint} /></View>
              <Text style={styles.emptyTitle}>Henüz bildirimin yok</Text>
              <Text style={styles.emptyCopy}>Takip, beğeni ve mesajlar burada görünecek.</Text>
            </View>
          }
          ListFooterComponent={nextOffset !== null ? (
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => void load(nextOffset)}
              style={({ pressed }) => [styles.moreButton, (pressed || busy) && styles.pressed]}>
              <Text style={styles.moreText}>Daha fazla göster</Text>
              <Ionicons name="chevron-down" size={16} color={palette.accent} />
            </Pressable>
          ) : undefined}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={item.read_at ? undefined : `Okunmamış bildirim, ${item.username}`}
              disabled={busy}
              onPress={() => void read(item)}
              style={({ pressed }) => [styles.row, !item.read_at && styles.unread, pressed && styles.pressed]}
            >
              <View style={styles.avatarWrap}>
                <UserAvatar user={item} />
                <View style={[styles.typeIcon, item.type === "post_like" && styles.likeIcon]}>
                  <Ionicons name={notificationIcons[item.type]} size={12} color={item.type === "post_like" ? palette.accent : palette.mint} />
                </View>
              </View>
              <View style={styles.text}>
                <Text style={styles.message}>
                  <Text style={styles.username}>{item.username}</Text> {notificationMessages[item.type]}
                </Text>
                <Text style={styles.date}>{new Date(item.created_at).toLocaleString("tr-TR")}</Text>
              </View>
              {!item.read_at ? <View accessibilityLabel="Okunmamış" style={styles.unreadDot} />
                : <Ionicons name="chevron-forward" size={16} color={palette.subtle} />}
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, width: "100%", maxWidth: 680, alignSelf: "center", paddingHorizontal: 16 },
  header: { paddingTop: 24, paddingBottom: 18, gap: 16 },
  heading: { flexDirection: "row", alignItems: "center", gap: 12 },
  headingIcon: { width: 48, height: 48, borderRadius: 15, backgroundColor: palette.surfaceAccent, alignItems: "center", justifyContent: "center" },
  headingCopy: { flex: 1, gap: 3 },
  title: { color: palette.text, fontWeight: "700", fontSize: 25 },
  subtitle: { color: palette.muted, fontSize: 13 },
  markAll: { alignSelf: "flex-start", minHeight: 42, paddingHorizontal: 13, flexDirection: "row", alignItems: "center", gap: 7, borderWidth: 1, borderColor: palette.border, borderRadius: 12, backgroundColor: palette.surface },
  markAllText: { color: palette.mint, fontSize: 13, fontWeight: "600" },
  list: { gap: 10, paddingBottom: 30, flexGrow: 1 },
  sectionLabel: { color: palette.subtle, fontSize: 11, letterSpacing: 1.4, fontWeight: "700", marginBottom: 3 },
  row: { flexDirection: "row", alignItems: "center", gap: 13, minHeight: 78, padding: 13, borderRadius: 16, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.surface },
  unread: { backgroundColor: palette.surfaceAccent, borderColor: palette.accent },
  avatarWrap: { width: 50, height: 50 },
  typeIcon: { position: "absolute", right: -4, bottom: -4, width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: palette.surface, backgroundColor: palette.surfaceAccent, alignItems: "center", justifyContent: "center" },
  likeIcon: { backgroundColor: palette.surface },
  text: { flex: 1, minWidth: 0, gap: 5 },
  message: { color: palette.text, fontSize: 14, lineHeight: 20 },
  username: { fontWeight: "700" },
  date: { color: palette.subtle, fontSize: 11 },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: palette.accent },
  emptyState: { flex: 1, minHeight: 280, alignItems: "center", justifyContent: "center", gap: 10, padding: 28, borderWidth: 1, borderColor: palette.border, borderRadius: 18, backgroundColor: palette.surface },
  emptyIcon: { width: 58, height: 58, borderRadius: 18, backgroundColor: palette.surfaceAccent, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  emptyTitle: { color: palette.text, fontSize: 17, fontWeight: "700" },
  emptyCopy: { color: palette.muted, fontSize: 13, textAlign: "center", lineHeight: 20 },
  moreButton: { minHeight: 44, alignSelf: "center", paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 8 },
  moreText: { color: palette.accent, fontSize: 13, fontWeight: "600" },
  pressed: { opacity: 0.65 },
});
