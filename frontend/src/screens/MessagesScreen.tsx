import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";

import TrackCard from "../components/posts/TrackCard";
import { BackButton, SocialButton, SocialStatus, UserAvatar, socialStyles as s } from "../components/SocialUI";
import { ApiError } from "../lib/auth";
import {
  decideSongRequest, getConversations, getSongRequests,
  type ChatUser, type Conversation, type MessageSection, type RequestDecision, type SongRequest,
} from "../lib/messages";
import { palette } from "../lib/palette";

type InboxRow = Conversation | SongRequest;
const rowId = (item: InboxRow) => "peer" in item ? item.peer.id : item.id;

export default function MessagesScreen({
  token, viewerId, active, initialSection, pendingRequests, unreadMessages,
  onBack, onOpenChat, onRequestsChanged, onSessionExpired,
}: {
  token: string;
  viewerId: string;
  active: boolean;
  initialSection: MessageSection;
  pendingRequests: number;
  unreadMessages: number;
  onBack: () => void;
  onOpenChat: (peer: ChatUser) => void;
  onRequestsChanged: () => void;
  onSessionExpired: () => void;
}) {
  const [section, setSection] = useState(initialSection);
  const [items, setItems] = useState<InboxRow[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [resolving, setResolving] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const request = useRef<AbortController | null>(null);
  const decision = useRef<AbortController | null>(null);
  const retryOffset = useRef(0);
  const sectionCount = section === "chats" ? unreadMessages : pendingRequests;

  const load = useCallback(async (offset: number) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    retryOffset.current = offset;
    setLoading(true);
    setError("");
    try {
      const fetchPage = section === "chats" ? getConversations : getSongRequests;
      const page = await fetchPage(token, offset, controller.signal);
      if (controller.signal.aborted) return;
      setItems((previous) => {
        if (offset === 0) return page.items;
        const existing = new Set(previous.map(rowId));
        return [...previous, ...page.items.filter((item) => !existing.has(rowId(item)))];
      });
      setNext(page.next_offset);
    } catch (reason) {
      if (controller.signal.aborted) return;
      if (reason instanceof ApiError && reason.status === 401) onSessionExpired();
      else setError(reason instanceof Error ? reason.message : "Mesajlar yüklenemedi.");
    } finally {
      if (request.current === controller) {
        request.current = null;
        setLoading(false);
      }
    }
  }, [section, token, onSessionExpired]);

  useEffect(() => {
    if (!active) return;
    let mounted = true;
    queueMicrotask(() => {
      if (mounted) void load(0);
    });
    return () => {
      mounted = false;
      request.current?.abort();
      request.current = null;
    };
  }, [active, load, sectionCount]);

  useEffect(() => () => decision.current?.abort(), []);

  async function resolve(item: SongRequest, status: RequestDecision) {
    if (decision.current) return;
    const controller = new AbortController();
    decision.current = controller;
    setResolving(item.id);
    setActionError("");
    try {
      await decideSongRequest(token, item.id, status, controller.signal);
      if (controller.signal.aborted) return;
      setItems((old) => (old.filter((row) => rowId(row) !== item.id)));
      onRequestsChanged();
      if (status === "accepted") onOpenChat(item.sender);
      else void load(0);
    } catch (reason) {
      if (controller.signal.aborted) return;
      if (reason instanceof ApiError && reason.status === 401) onSessionExpired();
      else setActionError(reason instanceof Error ? reason.message : "Mesaj isteği sonuçlandırılamadı.");
    } finally {
      decision.current = null;
      if (!controller.signal.aborted) setResolving(null);
    }
  }

  const busy = loading || resolving !== null;
  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <BackButton onPress={onBack} />
        <Text accessibilityRole="header" style={styles.title}>Mesajlar</Text>
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => { setActionError(""); void load(0); }} style={styles.textButton}>
          <Text style={styles.accent}>Yenile</Text>
        </Pressable>
      </View>
      <View style={styles.tabs}>
        {(["chats", "requests"] as const).map((tab) => (
          <Pressable
            key={tab}
            accessibilityRole="tab"
            accessibilityState={{ selected: section === tab }}
            disabled={resolving !== null}
            style={[styles.tab, section === tab && styles.activeTab]}
            onPress={() => {
              if (tab === section) return;
              setItems([]);
              setNext(null);
              setLoading(true);
              setError("");
              setActionError("");
              setSection(tab);
            }}
          >
            <Text style={section === tab ? styles.accent : s.muted}>{tab === "chats" ? "Sohbetler" : "Gelen istekler"}</Text>
          </Pressable>
        ))}
      </View>
      {!!actionError && <SocialStatus error={actionError} />}
      <FlatList
        data={items}
        keyExtractor={rowId}
        contentContainerStyle={styles.list}
        ListEmptyComponent={!error && !busy ? <SocialStatus message={section === "chats" ? "Bir profilden şarkı göndererek sohbet başlatabilirsin." : "Bekleyen mesaj isteğin yok."} /> : undefined}
        ListFooterComponent={loading || error ? <SocialStatus loading={loading} error={error} retry={() => void load(retryOffset.current)} /> : next !== null ? (
          <SocialButton label="Daha fazla göster" disabled={busy} onPress={() => void load(next)} />
        ) : undefined}
        renderItem={({ item }) => "peer" in item ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`@${item.peer.username}${item.unread_count ? `, ${item.unread_count} yeni mesaj` : ""}`}
            onPress={() => onOpenChat(item.peer)}
            style={[styles.card, styles.person, item.unread_count > 0 && styles.unread]}
          >
            <UserAvatar user={item.peer} />
            <View style={styles.details}>
              <Text numberOfLines={1} style={s.name}>@{item.peer.username}</Text>
              <Text numberOfLines={1} style={[s.muted, item.unread_count > 0 && styles.unreadTitle]}>
                {item.last_message.sender_id === viewerId ? "Sen: " : ""}{item.last_message.track.title}
              </Text>
              <Text style={styles.date}>{new Date(item.last_message.sent_at).toLocaleString("tr-TR")}</Text>
            </View>
            {item.unread_count > 0 && <Text style={styles.newBadge}>{item.unread_count > 99 ? "99+" : item.unread_count} yeni</Text>}
          </Pressable>
        ) : (
          <View style={styles.card}>
            <View style={styles.person}>
              <UserAvatar user={item.sender} />
              <View style={styles.details}>
                <Text style={s.name}>@{item.sender.username}</Text>
                <Text style={styles.date}>{new Date(item.created_at).toLocaleString("tr-TR")}</Text>
              </View>
            </View>
            <TrackCard track={item.track} compact />
            <View style={styles.person}>
              <View style={styles.details}>
                <SocialButton label="Kabul et" disabled={busy} onPress={() => void resolve(item, "accepted")} />
              </View>
              <Pressable accessibilityRole="button" disabled={busy} onPress={() => void resolve(item, "rejected")} style={styles.textButton}>
                <Text style={s.error}>Reddet</Text>
              </Pressable>
            </View>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: 20, gap: 12 },
  header: { flexDirection: "row", alignItems: "center", gap: 12 },
  title: { flex: 1, fontSize: 24, fontWeight: "700", color: palette.text },
  tabs: { flexDirection: "row", gap: 6, borderRadius: 12, padding: 4, backgroundColor: palette.surface },
  tab: { flex: 1, alignItems: "center", justifyContent: "center", minHeight: 44, borderRadius: 9 },
  activeTab: { backgroundColor: palette.surfaceAccent },
  accent: { color: palette.accent, fontWeight: "700" },
  list: { gap: 12, paddingBottom: 16 },
  card: { backgroundColor: palette.surface, padding: 14, borderRadius: 16, gap: 12 },
  unread: { backgroundColor: palette.surfaceAccent },
  unreadTitle: { color: palette.text, fontWeight: "700" },
  newBadge: { color: palette.charcoal, backgroundColor: palette.accent, fontWeight: "700", fontSize: 12, paddingVertical: 4, paddingHorizontal: 8, borderRadius: 10 },
  person: { flexDirection: "row", alignItems: "center", gap: 12 },
  details: { flex: 1, minWidth: 0, gap: 4 },
  date: { color: palette.subtle, fontSize: 11 },
  textButton: { minHeight: 44, justifyContent: "center", paddingHorizontal: 10 },
});
