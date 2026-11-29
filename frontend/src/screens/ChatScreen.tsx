import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@react-native-vector-icons/ionicons";

import SongPicker from "../components/messages/SongPicker";
import TrackCard from "../components/posts/TrackCard";
import { BackButton, SocialButton, SocialStatus, socialStyles as s } from "../components/SocialUI";
import { ApiError } from "../lib/auth";
import { getSongHistory, markSongHistoryRead, sendSong, type ChatUser, type SongMessage } from "../lib/messages";
import { palette } from "../lib/palette";
import { newRequestId, type CatalogTrack } from "../lib/posts";

export default function ChatScreen({ token, viewerId, peer, startComposing, unreadMessages, onBack, onMessagesRead, onSessionExpired }: {
  token: string;
  viewerId: string;
  peer: ChatUser;
  startComposing: boolean;
  unreadMessages: number;
  onBack: () => void;
  onMessagesRead: () => void;
  onSessionExpired: () => void;
}) {
  const [composing, setComposing] = useState(startComposing);
  const [draft, setDraft] = useState<{ track: CatalogTrack; id: string } | null>(null);
  const [items, setItems] = useState<SongMessage[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [receipt, setReceipt] = useState<{ title: string; detail?: string; rejected?: boolean } | null>(null);
  const [error, setError] = useState("");
  const [sendError, setSendError] = useState("");
  const request = useRef<AbortController | null>(null);
  const submission = useRef<AbortController | null>(null);
  const retryBefore = useRef<string | null>(null);
  const lastUnread = useRef(unreadMessages);

  const load = useCallback(async (before: string | null) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    retryBefore.current = before;
    setLoading(true);
    setError("");
    try {
      const page = await getSongHistory(token, peer.id, before, controller.signal);
      if (controller.signal.aborted) return;
      setItems((current) => before === null ? page.items : [...current, ...page.items]);
      setNext(page.next_before);
      if (before === null && page.items.length && !startComposing && AppState.currentState === "active") {
        await markSongHistoryRead(token, peer.id, page.items[0].id, controller.signal);
        if (!controller.signal.aborted) onMessagesRead();
      }
    } catch (reason) {
      if (controller.signal.aborted) return;
      if (reason instanceof ApiError && reason.status === 401) onSessionExpired();
      else setError(reason instanceof Error ? reason.message : "Sohbet yüklenemedi.");
    } finally {
      if (request.current === controller) {
        request.current = null;
        setLoading(false);
      }
    }
  }, [token, peer.id, startComposing, onMessagesRead, onSessionExpired]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) void load(null);
    });
    return () => {
      active = false;
      request.current?.abort();
      request.current = null;
      submission.current?.abort();
    };
  }, [load]);

  useEffect(() => {
    const hasNewMessages = unreadMessages > lastUnread.current;
    lastUnread.current = unreadMessages;
    if (!hasNewMessages || startComposing || AppState.currentState !== "active") return;
    const timer = setTimeout(() => void load(null), 0);
    return () => clearTimeout(timer);
  }, [load, startComposing, unreadMessages]);

  useEffect(() => {
    if (startComposing) return;
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void load(null);
    });
    return () => subscription.remove();
  }, [load, startComposing]);

  useEffect(() => {
    if (!receipt) return;
    const timer = setTimeout(() => {
      if (startComposing) onBack();
      else setReceipt(null);
    }, 1600);
    return () => clearTimeout(timer);
  }, [receipt, startComposing, onBack]);

  async function send() {
    if (!draft || submission.current) return;
    const controller = new AbortController();
    submission.current = controller;
    setSending(true);
    setSendError("");
    try {
      const result = await sendSong(token, peer.id, draft.track.id, draft.id, controller.signal);
      if (controller.signal.aborted) return;
      setDraft(null);
      setComposing(false);
      if (result.status === "pending") setReceipt({ title: "Mesaj isteği gönderildi", detail: "Alıcının yanıtı bekleniyor." });
      else if (result.status === "rejected") setReceipt({ title: "Mesaj isteği reddedildi", rejected: true });
      else {
        setReceipt({ title: "Şarkı gönderildi" });
        if (!startComposing) void load(null);
      }
    } catch (reason) {
      if (controller.signal.aborted) return;
      if (reason instanceof ApiError && reason.status === 401) onSessionExpired();
      else setSendError(reason instanceof Error ? reason.message : "Şarkı gönderilemedi. Tekrar dene.");
    } finally {
      submission.current = null;
      if (!controller.signal.aborted) setSending(false);
    }
  }

  if (receipt) {
    return (
      <View style={styles.receiptScreen}>
        <View style={styles.receipt} accessibilityRole="alert">
          <Ionicons
            name={receipt.rejected ? "close-circle-outline" : "checkmark-circle-outline"}
            size={48}
            color={receipt.rejected ? palette.error : palette.mint}
          />
          <Text style={styles.receiptTitle}>{receipt.title}</Text>
          {receipt.detail && <Text style={s.muted}>{receipt.detail}</Text>}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <BackButton onPress={onBack} />
        <Text accessibilityRole="header" numberOfLines={1} style={styles.title}>@{peer.username}</Text>
        <Pressable accessibilityRole="button" disabled={loading || sending} onPress={() => void load(null)} style={styles.textButton}>
          <Text style={styles.accent}>Yenile</Text>
        </Pressable>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.list}>
        {composing ? (
          <View style={styles.card}>
            <View style={styles.header}>
              <Text style={[s.name, { flex: 1 }]}>Şarkı seç</Text>
              <Pressable accessibilityRole="button" disabled={sending} style={styles.textButton} onPress={() => {
                if (startComposing) {
                  onBack();
                  return;
                }
                setComposing(false);
                setDraft(null);
                setSendError("");
              }}><Text style={s.muted}>Vazgeç</Text></Pressable>
            </View>
            {draft ? (
              <>
                <TrackCard track={draft.track} compact />
                {!!sendError && <Text accessibilityRole="alert" style={s.error}>{sendError}</Text>}
                <SocialButton label={sending ? "Gönderiliyor…" : "Gönder"} disabled={sending} onPress={() => void send()} />
                <Pressable accessibilityRole="button" disabled={sending} style={styles.textButton} onPress={() => {
                  setDraft(null);
                  setSendError("");
                }}><Text style={styles.accent}>Başka şarkı seç</Text></Pressable>
              </>
            ) : (
              <SongPicker token={token} onSessionExpired={onSessionExpired} onSelect={(track) => setDraft({ track, id: newRequestId() })} />
            )}
          </View>
        ) : <SocialButton label="Şarkı gönder" onPress={() => setComposing(true)} />}
        {!items.length && !loading && !error && <SocialStatus message="Bu sohbette henüz şarkı yok." />}
        {items.map((item) => (
          <View key={item.id} style={[styles.card, item.sender_id === viewerId && styles.own]}>
            <Text style={styles.time}>
              {item.sender_id === viewerId ? "Sen" : `@${peer.username}`} · {new Date(item.sent_at).toLocaleString("tr-TR")}
            </Text>
            <TrackCard track={item.track} compact />
          </View>
        ))}
        {loading || error ? <SocialStatus loading={loading} error={error} retry={() => void load(retryBefore.current)} /> : next && (
          <SocialButton label="Önceki mesajları yükle" onPress={() => void load(next)} />
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: 20, gap: 12 },
  header: { flexDirection: "row", alignItems: "center", gap: 10 },
  title: { flex: 1, fontSize: 22, fontWeight: "700", color: palette.text },
  textButton: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start", paddingHorizontal: 8 },
  accent: { color: palette.accent, fontWeight: "700" },
  list: { gap: 12, paddingBottom: 16 },
  card: { padding: 14, gap: 8, borderRadius: 16, backgroundColor: palette.surface },
  own: { backgroundColor: palette.surfaceAccent },
  time: { color: palette.subtle, fontSize: 12 },
  receiptScreen: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24 },
  receipt: { width: "100%", maxWidth: 360, borderRadius: 18, alignItems: "center", gap: 10, padding: 24, backgroundColor: palette.surface },
  receiptTitle: { textAlign: "center", fontSize: 20, fontWeight: "700", color: palette.text },
});
