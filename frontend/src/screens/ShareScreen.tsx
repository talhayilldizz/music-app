import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { ApiError } from "../lib/auth";
import {
  createPost,
  newRequestId,
  searchTracks,
  type CatalogTrack,
  type MusicPost,
} from "../lib/posts";
import { palette } from "../lib/palette";
import {
  SocialButton,
  SocialStatus,
  socialStyles as s,
} from "../components/SocialUI";
import TrackCard from "../components/posts/TrackCard";

export default function ShareScreen({
  token,
  onPublished,
  onOpenProfile,
  onSessionExpired,
}: {
  token?: string;
  onPublished: () => void;
  onOpenProfile: () => void;
  onSessionExpired: () => void;
}) {
  const [published, setPublished] = useState<MusicPost | null>(null);
  const [query, setQuery] = useState("");
  const [tracks, setTracks] = useState<CatalogTrack[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState<CatalogTrack | null>(null);
  const [caption, setCaption] = useState("");
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState("");
  const searchController = useRef<AbortController | null>(null);
  const searchBusy = useRef(false);
  const publishBusy = useRef(false);
  const submission = useRef<{
    id: string;
    trackId: string;
    caption: string;
  } | null>(null);
  const q = query.trim();
  const sessionRef = useRef(token);
  useEffect(() => {
    sessionRef.current = token;
    return () => {
      sessionRef.current = undefined;
    };
  }, [token]);

  useEffect(() => {
    if (!token || q.length < 2 || selected) return;
    const controller = new AbortController();
    searchController.current = controller;
    const timer = setTimeout(() => {
      searchBusy.current = true;
      searchTracks(token, q, 0, controller.signal)
        .then((page) => {
          if (!controller.signal.aborted) {
            setTracks(page.items);
            setNext(page.next_offset);
          }
        })
        .catch((err) => {
          if (controller.signal.aborted) return;
          if (err instanceof ApiError && err.status === 401) onSessionExpired();
          else
            setError(err instanceof Error ? err.message : "Arama yapılamadı.");
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setLoading(false);
            searchBusy.current = false;
          }
        });
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
      searchBusy.current = false;
    };
  }, [token, q, attempt, selected, onSessionExpired]);

  const more = async () => {
    if (!token || next === null || searchBusy.current) return;
    const controller = searchController.current;
    if (!controller || controller.signal.aborted) return;
    searchBusy.current = true;
    setLoading(true);
    setError("");
    try {
      const page = await searchTracks(token, q, next, controller.signal);
      if (!controller.signal.aborted) {
        setTracks((old) => [
          ...old,
          ...page.items.filter(
            (track) => !old.some((item) => item.id === track.id),
          ),
        ]);
        setNext(page.next_offset);
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err instanceof ApiError && err.status === 401) onSessionExpired();
      else setError(err instanceof Error ? err.message : "Arama yapılamadı.");
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
        searchBusy.current = false;
      }
    }
  };
  const publish = async () => {
    if (!token || !selected || publishBusy.current) return;
    const text = caption.trim();
    if (
      !submission.current ||
      submission.current.trackId !== selected.id ||
      submission.current.caption !== text
    ) {
      submission.current = {
        id: newRequestId(),
        trackId: selected.id,
        caption: text,
      };
    }
    const pending = submission.current;
    publishBusy.current = true;
    setPublishing(true);
    setPublishError("");
    try {
      const post = await createPost(token, pending.id, pending.trackId, pending.caption);
      if (sessionRef.current !== token) return;
      Keyboard.dismiss();
      setPublished(post);
      submission.current = null;
      setSelected(null);
      setCaption("");
      setQuery("");
      setTracks([]);
      setNext(null);
      onPublished();
    } catch (err) {
      if (sessionRef.current !== token) return;
      if (err instanceof ApiError && err.status === 401) onSessionExpired();
      else
        setPublishError(
          err instanceof Error ? err.message : "Paylaşılamadı. Tekrar dene.",
        );
    } finally {
      publishBusy.current = false;
      setPublishing(false);
    }
  };
  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      {!token ? (
        <SocialStatus message="Şarkı paylaşmak için giriş yap." />
      ) : published ? (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.successIcon}><Ionicons name="checkmark" size={28} color={palette.charcoal} /></View>
          <Text accessibilityRole="alert" style={styles.title}>Şarkın paylaşıldı!</Text>
          <Text style={styles.subtitle}>Seçtiğin şarkı artık profilinde görünüyor.</Text>
          <View style={styles.card}>
            <TrackCard track={published.track} />
            {!!published.caption && <Text style={styles.publishedCaption}>{published.caption}</Text>}
          </View>
          <SocialButton label="Profilimde gör" onPress={onOpenProfile} />
          <Pressable accessibilityRole="button" onPress={() => setPublished(null)}
            style={({ pressed }) => [styles.secondaryAction, pressed && styles.pressed]}>
            <Text style={{ color: palette.accent }}>Yeni şarkı paylaş</Text>
          </Pressable>
        </ScrollView>
      ) : (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content}
        >
          <View style={styles.heading}>
            <View style={styles.headingIcon}><Ionicons name="musical-notes" size={24} color={palette.accent} /></View>
            <View style={styles.headingCopy}>
              <Text accessibilityRole="header" style={styles.title}>Bir şarkı paylaş</Text>
              <Text style={styles.subtitle}>Müziğini seç, hikâyeni ekle.</Text>
            </View>
          </View>

          <View style={styles.card}>
            <View style={styles.sectionHeader}>
              <View style={styles.step}><Text style={styles.stepText}>1</Text></View>
              <Text style={styles.sectionTitle}>Şarkı seç</Text>
            </View>
            {selected ? (
              <View style={styles.selection}>
                <TrackCard track={selected} />
                <Pressable
                  accessibilityRole="button"
                  disabled={publishing}
                  onPress={() => {
                    setSelected(null);
                    setLoading(q.length >= 2);
                    setPublishError("");
                  }}
                  style={({ pressed }) => [styles.changeButton, (pressed || publishing) && styles.pressed]}
                >
                  <Ionicons name="swap-horizontal" size={16} color={palette.accent} />
                  <Text style={styles.changeText}>Şarkıyı değiştir</Text>
                </Pressable>
              </View>
            ) : (
              <>
                <View style={styles.searchBox}>
                  <Ionicons name="search" size={20} color={palette.muted} />
                  <TextInput
                    accessibilityLabel="Spotify şarkı ara"
                    value={query}
                    maxLength={100}
                    autoCorrect={false}
                    placeholder="Şarkı veya sanatçı ara"
                    placeholderTextColor={palette.subtle}
                    onChangeText={(value) => {
                      setQuery(value);
                      if (value.trim() === q) return;
                      searchController.current?.abort();
                      setTracks([]);
                      setNext(null);
                      setError("");
                      setLoading(value.trim().length >= 2);
                    }}
                    style={styles.searchInput}
                  />
                </View>
                {tracks.length > 0 && <View style={styles.results}>
                  <Text style={styles.helper}>ARAMA SONUÇLARI</Text>
                  <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={styles.resultsScroller} contentContainerStyle={styles.resultsList}>
                    {tracks.map((track) => (
                      <View key={track.id} style={styles.result}>
                        <TrackCard track={track} onSelect={() => {
                          setSelected(track);
                          setPublishError("");
                          setLoading(false);
                          Keyboard.dismiss();
                        }} />
                      </View>
                    ))}
                  </ScrollView>
                </View>}
                {loading || error ? (
                  <SocialStatus loading={loading} error={error} retry={() => {
                    if (tracks.length) void more();
                    else {
                      setError("");
                      setLoading(true);
                      setAttempt((value) => value + 1);
                    }
                  }} />
                ) : next !== null ? (
                  <SocialButton label="Daha fazla şarkı" onPress={() => { void more(); }} />
                ) : q.length >= 2 && !tracks.length ? (
                  <Text style={styles.helper}>Şarkı bulunamadı. Başka bir arama dene.</Text>
                ) : <Text style={styles.helper}>Başlamak için en az 2 karakter yaz.</Text>}
              </>
            )}

            <View style={styles.divider} />
            <View style={styles.sectionHeader}>
              <View style={styles.step}><Text style={styles.stepText}>2</Text></View>
              <Text style={styles.sectionTitle}>Bir şeyler yaz</Text>
              <Text style={styles.optional}>İsteğe bağlı</Text>
            </View>
            <TextInput
              accessibilityLabel="Gönderi açıklaması"
              value={caption}
              onChangeText={setCaption}
              editable={!publishing}
              maxLength={500}
              multiline
              placeholder="Bu şarkı sana ne hissettiriyor?"
              placeholderTextColor={palette.subtle}
              style={styles.captionInput}
            />
            <Text style={styles.counter}>{caption.length}/500</Text>
            {!!publishError && <Text accessibilityRole="alert" style={s.error}>{publishError}</Text>}
            <SocialButton
              label={publishing ? "Paylaşılıyor…" : publishError ? "Paylaşmayı tekrar dene" : "Şarkıyı paylaş"}
              onPress={() => { void publish(); }}
              disabled={!selected || publishing}
            />
            {publishing && <ActivityIndicator color={palette.accent} />}
          </View>
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, width: "100%", maxWidth: 640, alignSelf: "center", backgroundColor: palette.charcoal },
  content: { padding: 20, paddingBottom: 40, gap: 20 },
  heading: { flexDirection: "row", alignItems: "center", gap: 14, paddingTop: 8 },
  headingIcon: { width: 54, height: 54, borderRadius: 18, backgroundColor: palette.surfaceAccent, alignItems: "center", justifyContent: "center" },
  headingCopy: { flex: 1 },
  title: { color: palette.text, fontSize: 26, fontWeight: "700" },
  subtitle: { color: palette.muted, fontSize: 14, lineHeight: 21, marginTop: 3 },
  card: { backgroundColor: palette.surface, borderRadius: 24, borderWidth: 1, borderColor: palette.border, padding: 18, gap: 16 },
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
  step: { width: 28, height: 28, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: palette.surfaceAccent },
  stepText: { color: palette.accent, fontWeight: "700", fontSize: 13 },
  sectionTitle: { color: palette.text, fontSize: 17, fontWeight: "700", flex: 1 },
  optional: { color: palette.subtle, fontSize: 11 },
  searchBox: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, borderRadius: 14, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.charcoal, paddingHorizontal: 14 },
  searchInput: { flex: 1, minWidth: 0, color: palette.text, fontSize: 15, paddingVertical: 12 },
  helper: { color: palette.subtle, fontSize: 12, lineHeight: 18 },
  results: { gap: 10 },
  resultsScroller: { maxHeight: 330 },
  resultsList: { gap: 10 },
  result: { borderRadius: 14, backgroundColor: palette.charcoal, borderWidth: 1, borderColor: palette.border, padding: 12 },
  selection: { gap: 10, padding: 14, backgroundColor: palette.charcoal, borderWidth: 1, borderColor: palette.border, borderRadius: 16 },
  changeButton: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, paddingHorizontal: 4 },
  changeText: { color: palette.accent, fontWeight: "600", fontSize: 13 },
  divider: { height: 1, backgroundColor: palette.border, marginVertical: 2 },
  captionInput: { color: palette.text, backgroundColor: palette.charcoal, borderWidth: 1, borderColor: palette.border, padding: 15, minHeight: 112, textAlignVertical: "top", borderRadius: 14, fontSize: 15, lineHeight: 22 },
  counter: { color: palette.subtle, alignSelf: "flex-end", fontSize: 12, marginTop: -10 },
  publishedCaption: { color: palette.text, lineHeight: 23 },
  successIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: palette.mint, alignItems: "center", justifyContent: "center", marginTop: 20 },
  secondaryAction: { alignSelf: "center", minHeight: 44, paddingHorizontal: 12, justifyContent: "center" },
  pressed: { opacity: 0.6 },
});
