import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Keyboard,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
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
      style={s.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Text accessibilityRole="header" style={s.title}>
        Bir şarkı paylaş
      </Text>
      {!token ? (
        <SocialStatus message="Şarkı paylaşmak için giriş yap." />
      ) : published ? (
        <ScrollView contentContainerStyle={{ gap: 20, paddingBottom: 24 }}>
          <Text accessibilityRole="alert" style={[s.name, { color: palette.mint }]}>Şarkın paylaşıldı</Text>
          <View style={{ padding: 18, backgroundColor: palette.surface, borderRadius: 16, gap: 16 }}>
            <TrackCard track={published.track} />
            {!!published.caption && <Text style={{ color: palette.text, lineHeight: 23 }}>{published.caption}</Text>}
          </View>
          <SocialButton label="Profilimde gör" onPress={onOpenProfile} />
          <Pressable accessibilityRole="button" onPress={() => setPublished(null)}
            style={({ pressed }) => ({ alignSelf: "center", minHeight: 44, paddingHorizontal: 12, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>
            <Text style={{ color: palette.accent }}>Yeni şarkı paylaş</Text>
          </Pressable>
        </ScrollView>
      ) : selected ? (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: 24 }}
        >
          <TrackCard track={selected} />
          <Pressable
            accessibilityRole="button"
            disabled={publishing}
            onPress={() => {
              setSelected(null);
              setLoading(q.length >= 2);
              setPublishError("");
            }}
            style={({ pressed }) => ({ alignSelf: "flex-start", minHeight: 44, justifyContent: "center", opacity: pressed || publishing ? 0.6 : 1 })}
          >
            <Text style={{ color: palette.accent }}>Şarkıyı değiştir</Text>
          </Pressable>
          <Text style={[s.muted, { marginTop: 20 }]}>
            Açıklama · isteğe bağlı
          </Text>
          <TextInput
            accessibilityLabel="Gönderi açıklaması"
            value={caption}
            onChangeText={setCaption}
            editable={!publishing}
            maxLength={500}
            multiline
            placeholder="Bu şarkı sana ne hissettiriyor?"
            placeholderTextColor={palette.subtle}
            style={{
              color: palette.text,
              backgroundColor: palette.surface,
              padding: 16,
              minHeight: 120,
              textAlignVertical: "top",
              borderRadius: 14,
              marginTop: 8,
            }}
          />
          <Text style={[s.muted, { alignSelf: "flex-end", marginVertical: 8 }]}>
            {caption.length}/500
          </Text>
          {!!publishError && (
            <Text
              accessibilityRole="alert"
              style={[s.error, { marginBottom: 12 }]}
            >
              {publishError}
            </Text>
          )}
          <SocialButton
            label={
              publishing
                ? "Paylaşılıyor…"
                : publishError
                  ? "Paylaşmayı tekrar dene"
                  : "Paylaş"
            }
            onPress={() => {
              void publish();
            }}
            disabled={publishing}
          />
          {publishing && (
            <ActivityIndicator
              style={{ marginTop: 12 }}
              color={palette.accent}
            />
          )}
        </ScrollView>
      ) : (
        <>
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
            style={{
              color: palette.text,
              backgroundColor: palette.surface,
              padding: 16,
              borderRadius: 14,
              marginBottom: 16,
            }}
          />
          <FlatList
            data={tracks}
            keyExtractor={(track) => track.id}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => (
              <View
                style={[
                  s.row,
                  {
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "stretch",
                  },
                ]}
              >
                <TrackCard
                  track={item}
                  onSelect={() => {
                    setSelected(item);
                    setPublishError("");
                    setLoading(false);
                  }}
                />
              </View>
            )}
            ListEmptyComponent={
              !loading && !error ? (
                <SocialStatus
                  message={
                    q.length < 2
                      ? "Aramak için en az 2 karakter yaz."
                      : "Şarkı bulunamadı. Başka bir arama dene."
                  }
                />
              ) : undefined
            }
            ListFooterComponent={
              loading || error ? (
                <SocialStatus
                  loading={loading}
                  error={error}
                  retry={() => {
                    if (tracks.length) {
                      void more();
                    } else {
                      setError("");
                      setLoading(true);
                      setAttempt((value) => value + 1);
                    }
                  }}
                />
              ) : next !== null ? (
                <SocialButton
                  label="Daha fazla şarkı"
                  onPress={() => {
                    void more();
                  }}
                />
              ) : undefined
            }
          />
        </>
      )}
    </KeyboardAvoidingView>
  );
}
