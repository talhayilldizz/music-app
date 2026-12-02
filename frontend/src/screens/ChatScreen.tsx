import { useCallback, useEffect, useRef, useState } from "react";
import {
  AppState, FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from "react-native";
import { Ionicons } from "@react-native-vector-icons/ionicons";

import SongPicker from "../components/messages/SongPicker";
import TrackCard from "../components/posts/TrackCard";
import { BackButton, SocialButton, SocialStatus, socialStyles as s } from "../components/SocialUI";
import { ApiError } from "../lib/auth";
import { getChatHistory, markChatRead, sendMessage, type ChatUser, type ChatMessage, type ChatStreak } from "../lib/messages";
import { palette } from "../lib/palette";
import { newRequestId, type CatalogTrack } from "../lib/posts";

export default function ChatScreen({ token, viewerId, peer, fromProfile, unreadMessages, onBack, onMessagesRead, onSessionExpired }: {
  token: string;
  viewerId: string;
  peer: ChatUser;
  fromProfile: boolean;
  unreadMessages: number;
  onBack: () => void;
  onMessagesRead: () => void;
  onSessionExpired: () => void;
}) {
  const [showPicker, setShowPicker] = useState(false);
  const [draft, setDraft] = useState<{ track: CatalogTrack; id: string } | null>(null);
  const [text, setText] = useState("");
  const [isTextFocused, setIsTextFocused] = useState(false);
  const [items, setItems] = useState<ChatMessage[]>([]);
  const [streak, setStreak] = useState<ChatStreak | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [receipt, setReceipt] = useState<{ title: string; detail?: string; rejected?: boolean } | null>(null);
  const [error, setError] = useState("");
  const [sendError, setSendError] = useState("");
  const request = useRef<AbortController | null>(null);
  const submission = useRef<AbortController | null>(null);
  const textOperation = useRef<{ content: string; id: string } | null>(null);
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
      const page = await getChatHistory(token, peer.id, before, controller.signal);
      if (controller.signal.aborted) return;
      setStreak(page.streak ?? null);
      setItems((current) => before === null ? page.items : [...current, ...page.items]);
      setNext(page.next_before);
      if (before === null && page.items.length && AppState.currentState === "active") {
        await markChatRead(token, peer.id, page.items[0].id, controller.signal);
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
  }, [token, peer.id, onMessagesRead, onSessionExpired]);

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
    if (!hasNewMessages || AppState.currentState !== "active") return;
    const timer = setTimeout(() => void load(null), 0);
    return () => clearTimeout(timer);
  }, [load, unreadMessages]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void load(null);
    });
    return () => subscription.remove();
  }, [load]);

  useEffect(() => {
    if (!streak) return;
    const timer = setTimeout(() => {
      if (AppState.currentState === "active") void load(null);
    }, (streak.seconds_until_reset + 1) * 1000);
    return () => clearTimeout(timer);
  }, [load, streak]);

  useEffect(() => {
    if (!receipt) return;
    const timer = setTimeout(() => {
      if (fromProfile) onBack();
      else setReceipt(null);
    }, 1600);
    return () => clearTimeout(timer);
  }, [receipt, fromProfile, onBack]);

  async function send(type: "song" | "text") {
    if (submission.current) return;
    const song = type === "song" ? draft : null;
    const content = text.trim();
    if (type === "song" ? !song : !content) return;
    const existingText = textOperation.current?.content === content ? textOperation.current : null;
    const operationId = song?.id ?? existingText?.id ?? newRequestId();
    if (!song) textOperation.current = { content, id: operationId };
    const controller = new AbortController();
    submission.current = controller;
    setSending(true);
    setSendError("");
    try {
      const result = await sendMessage(token, peer.id, song
        ? { message_type: "song", spotify_track_id: song.track.id }
        : { message_type: "text", text_content: content }, operationId, controller.signal);
      if (controller.signal.aborted) return;
      if (song) {
        setDraft(null);
        setShowPicker(false);
      } else {
        textOperation.current = null;
        setText("");
      }
      if (result.status === "pending") setReceipt({ title: "Mesaj isteği gönderildi", detail: "Alıcının yanıtı bekleniyor." });
      else if (result.status === "rejected") setReceipt({ title: "Mesaj isteği reddedildi", rejected: true });
      else {
        if (song) setReceipt({ title: "Şarkı gönderildi" });
        if (!song || !fromProfile) void load(null);
      }
    } catch (reason) {
      if (controller.signal.aborted) return;
      if (reason instanceof ApiError && reason.status === 401) onSessionExpired();
      else setSendError(reason instanceof Error ? reason.message : "Mesaj gönderilemedi. Tekrar dene.");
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
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={styles.header}>
        <BackButton onPress={onBack} />
        <Text accessibilityRole="header" numberOfLines={1} style={styles.title}>@{peer.username}</Text>
      </View>
      {streak && (
        <View style={styles.streakCard}>
          <View style={styles.streakHeader}>
            <Ionicons name="flame-outline" size={19} color={palette.accent} />
            <Text style={styles.streakTitle}>Şarkı serisi · {streak.current_streak} gün</Text>
            <Text style={styles.streakRecord}>En uzun {streak.longest_streak} gün</Text>
          </View>
          <Text style={s.muted}>
            Bugün · Sen {streak.viewer_sent_today ? "gönderdin" : "henüz göndermedin"} · Karşı taraf {streak.peer_sent_today ? "gönderdi" : "henüz göndermedi"}
          </Text>
        </View>
      )}
      <FlatList
        style={styles.history}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        inverted={items.length > 0}
        data={items}
        keyExtractor={(item) => item.id}
        ListEmptyComponent={!loading && !error ? <SocialStatus message="Bu sohbette henüz mesaj yok." /> : undefined}
        ListFooterComponent={loading || error ? (
          <SocialStatus loading={loading} error={error} retry={() => void load(retryBefore.current)} />
        ) : next ? (
          <SocialButton label="Önceki mesajları yükle" onPress={() => void load(next)} />
        ) : undefined}
        renderItem={({ item }) => {
          const own = item.sender_id === viewerId;
          return (
            <View style={[styles.bubble, own && styles.own, item.message_type === "song" && styles.songBubble]}>
              {item.message_type === "song" ? <TrackCard track={item.track} compact /> : (
                <Text selectable style={styles.messageText}>{item.text_content}</Text>
              )}
              <Text style={[styles.time, own && styles.ownTime]}>
                {new Date(item.sent_at).toLocaleString("tr-TR")}
              </Text>
            </View>
          );
        }}
      />
      <View style={styles.composer}>
        {showPicker && (
          <ScrollView keyboardShouldPersistTaps="handled" style={styles.picker} contentContainerStyle={styles.pickerContent}>
            <View style={styles.header}>
              <Text style={[s.name, styles.pickerTitle]}>Spotify’dan şarkı seç</Text>
              <Pressable accessibilityRole="button" disabled={sending} style={styles.textButton} onPress={() => {
                setShowPicker(false);
                setDraft(null);
                setSendError("");
              }}><Text style={s.muted}>Vazgeç</Text></Pressable>
            </View>
            {draft ? (
              <>
                <TrackCard track={draft.track} compact />
                <SocialButton label="Şarkıyı gönder" disabled={sending} onPress={() => void send("song")} />
                <Pressable accessibilityRole="button" disabled={sending} style={styles.textButton} onPress={() => {
                  setDraft(null);
                  setSendError("");
                }}><Text style={styles.accent}>Başka şarkı seç</Text></Pressable>
              </>
            ) : (
              <SongPicker token={token} onSessionExpired={onSessionExpired} onSelect={(track) => setDraft({ track, id: newRequestId() })} />
            )}
          </ScrollView>
        )}
        {!!sendError && <Text accessibilityRole="alert" style={s.error}>{sendError}</Text>}
        <View style={styles.composeRow}>
          <Pressable accessibilityRole="button" accessibilityLabel="Spotify şarkısı ekle"
            accessibilityState={{ expanded: showPicker, disabled: sending }} style={styles.addButton} disabled={sending}
            onPress={() => setShowPicker((open) => !open)}>
            <Ionicons name={showPicker ? "remove" : "add"} size={24} color={palette.accent} />
          </Pressable>
          <TextInput
            accessibilityLabel="Mesaj yaz"
            multiline
            value={text}
            maxLength={2000}
            editable={!sending}
            placeholder="Mesaj yaz…"
            placeholderTextColor={palette.subtle}
            selectionColor={palette.accent}
            underlineColorAndroid="transparent"
            onFocus={() => setIsTextFocused(true)}
            onBlur={() => setIsTextFocused(false)}
            onChangeText={(value) => {
              if (value.trim() !== textOperation.current?.content) textOperation.current = null;
              setText(value);
              setSendError("");
            }}
            style={[styles.input, isTextFocused && styles.inputFocused, Platform.OS === "web" && styles.webInput]}
          />
          <Pressable accessibilityRole="button" accessibilityLabel="Mesaj gönder"
            accessibilityState={{ disabled: sending || !text.trim() }}
            disabled={sending || !text.trim()} onPress={() => void send("text")}
            style={[styles.sendButton, (sending || !text.trim()) && styles.disabled]}>
            <Ionicons name="send" size={20} color={palette.charcoal} />
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: 20, gap: 12 },
  header: { flexDirection: "row", alignItems: "center", gap: 10 },
  title: { flex: 1, fontSize: 22, fontWeight: "700", color: palette.text },
  streakCard: { gap: 5, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: palette.surface },
  streakHeader: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  streakTitle: { color: palette.text, fontWeight: "700", flexGrow: 1 },
  streakRecord: { color: palette.mint, fontSize: 12 },
  textButton: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start", paddingHorizontal: 8 },
  accent: { color: palette.accent, fontWeight: "700" },
  history: { flex: 1 },
  list: { gap: 10, paddingVertical: 8 },
  bubble: { alignSelf: "flex-start", maxWidth: "84%", paddingHorizontal: 13, paddingVertical: 10, gap: 6, borderRadius: 16, borderBottomLeftRadius: 4, backgroundColor: palette.surface },
  own: { alignSelf: "flex-end", borderBottomLeftRadius: 16, borderBottomRightRadius: 4, backgroundColor: palette.surfaceAccent },
  songBubble: { width: "84%", maxWidth: 400 },
  messageText: { color: palette.text, fontSize: 15, lineHeight: 22 },
  time: { color: palette.subtle, fontSize: 11 },
  ownTime: { alignSelf: "flex-end" },
  composer: { gap: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: palette.border },
  composeRow: { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  addButton: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: palette.surface },
  sendButton: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: palette.accent },
  disabled: { opacity: 0.42 },
  input: { flex: 1, minHeight: 44, maxHeight: 112, borderRadius: 14, borderWidth: 1, borderColor: palette.border, paddingHorizontal: 12, paddingVertical: 10, color: palette.text, backgroundColor: palette.surface, fontSize: 15 },
  inputFocused: { borderColor: palette.accent },
  webInput: { outlineWidth: 0 },
  picker: { maxHeight: 260, flexGrow: 0, backgroundColor: palette.surface, borderRadius: 16 },
  pickerContent: { padding: 12, gap: 8 },
  pickerTitle: { flex: 1 },
  receiptScreen: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24 },
  receipt: { width: "100%", maxWidth: 360, borderRadius: 18, alignItems: "center", gap: 10, padding: 24, backgroundColor: palette.surface },
  receiptTitle: { textAlign: "center", fontSize: 20, fontWeight: "700", color: palette.text },
});
