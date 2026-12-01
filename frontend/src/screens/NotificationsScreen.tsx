import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { SocialButton, SocialStatus, UserAvatar } from "../components/SocialUI";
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

type Props = {
  token: string;
  onOpenProfile: (id: string) => void;
  onOpenSongRequests: () => void;
  onOpenSongChat: (peer: ChatUser) => void;
  onUnreadChanged: () => void;
  onSessionExpired: () => void;
};

export default function NotificationsScreen({
  token, onOpenProfile, onOpenSongRequests, onOpenSongChat, onUnreadChanged, onSessionExpired,
}: Props) {
  const [items, setItems] = useState<Notification[]>([]);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [busy, setBusy] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);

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
          onUnreadChanged();
        }
        if (item.type === "song_request") onOpenSongRequests();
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
        <Text accessibilityRole="header" style={styles.title}>Bildirimler</Text>
        {items.length > 0 && (
          <SocialButton label="Tümünü okundu işaretle" disabled={busy} onPress={() => void read()} />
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
          ListEmptyComponent={<SocialStatus message="Henüz bildirimin yok." />}
          ListFooterComponent={nextOffset !== null ? (
            <SocialButton label="Daha fazla göster" disabled={busy} onPress={() => void load(nextOffset)} />
          ) : undefined}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={item.read_at ? undefined : `Okunmamış bildirim, ${item.username}`}
              disabled={busy}
              onPress={() => void read(item)}
              style={[styles.row, !item.read_at && styles.unread]}
            >
              <UserAvatar user={item} />
              <View style={styles.text}>
                <Text style={styles.message}>
                  {item.username} {notificationMessages[item.type]}
                </Text>
                <Text style={styles.date}>{new Date(item.created_at).toLocaleString("tr-TR")}</Text>
              </View>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 16 },
  header: { paddingVertical: 16, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12 },
  title: { color: palette.text, fontWeight: "700", fontSize: 24, flexGrow: 1 },
  list: { gap: 8, paddingBottom: 16 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 14 },
  unread: { backgroundColor: palette.surfaceAccent },
  text: { flex: 1, gap: 4 },
  message: { color: palette.text, fontSize: 15 },
  date: { color: palette.muted, fontSize: 12 },
});
