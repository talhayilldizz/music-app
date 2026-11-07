import { useCallback, useEffect, useRef, useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import { ApiError } from "../../lib/auth";
import { deletePost, getPosts, type MusicPost } from "../../lib/posts";
import { palette } from "../../lib/palette";
import { SocialButton, SocialStatus, socialStyles as s } from "../SocialUI";
import TrackCard from "./TrackCard";

export default function ProfilePosts({
  token,
  userId,
  own,
  revision,
  onSessionExpired,
  onTotal,
}: {
  token: string;
  userId: string;
  own: boolean;
  revision: number;
  onSessionExpired: () => void;
  onTotal: (total: number) => void;
}) {
  const [posts, setPosts] = useState<MusicPost[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const active = useRef(true);
  const generation = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const busy = useRef(false);
  const deleteBusy = useRef(false);
  const offset = useRef(0);
  const load = useCallback(
    (reset = false) => {
      if (busy.current && !reset) return;
      if (reset) {
        controller.current?.abort();
        offset.current = 0;
      }
      const abort = new AbortController();
      controller.current = abort;
      busy.current = true;
      setLoading(true);
      setError("");
      getPosts(token, userId, offset.current, abort.signal)
        .then((page) => {
          if (abort.signal.aborted) return;
          setPosts((old) =>
            reset
              ? page.items
              : [
                  ...old,
                  ...page.items.filter(
                    (post) => !old.some((item) => item.id === post.id),
                  ),
                ],
          );
          offset.current += page.items.length;
          setNext(page.next_offset);
          onTotal(page.total);
        })
        .catch((err) => {
          if (abort.signal.aborted) return;
          if (err instanceof ApiError && err.status === 401) onSessionExpired();
          else
            setError(
              err instanceof Error ? err.message : "Gönderiler yüklenemedi.",
            );
        })
        .finally(() => {
          if (!abort.signal.aborted) {
            busy.current = false;
            setLoading(false);
          }
        });
    },
    [token, userId, onSessionExpired, onTotal],
  );
  useEffect(() => {
    active.current = true;
    const currentGeneration = ++generation.current;
    void Promise.resolve().then(() => {
      if (active.current && generation.current === currentGeneration)
        load(true);
    });
    return () => {
      active.current = false;
      controller.current?.abort();
    };
  }, [load, revision, attempt]);
  const remove = async () => {
    if (!selected || deleteBusy.current) return;
    deleteBusy.current = true;
    setDeleting(true);
    setDeleteError("");
    try {
      await deletePost(token, selected);
      if (active.current) {
        setSelected(null);
        load(true);
      }
    } catch (err) {
      if (!active.current) return;
      if (err instanceof ApiError && err.status === 401) onSessionExpired();
      else
        setDeleteError(
          err instanceof Error ? err.message : "Gönderi silinemedi.",
        );
    } finally {
      deleteBusy.current = false;
      if (active.current) setDeleting(false);
    }
  };
  return (
    <View style={{ gap: 14 }}>
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <Text style={s.muted}>Müzik paylaşımları</Text>
        <Pressable
          accessibilityRole="button"
          disabled={loading || deleting}
          onPress={() => load(true)}
          style={{ minHeight: 44, justifyContent: "center" }}
        >
          <Text style={{ color: palette.accent }}>Yenile</Text>
        </Pressable>
      </View>
      {posts.map((post) => (
        <View
          key={post.id}
          style={{
            padding: 18,
            gap: 14,
            borderWidth: 1,
            borderColor: palette.border,
            borderRadius: 18,
            backgroundColor: palette.surface,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
            }}
          >
            <View style={{ flex: 1 }}>
              <Text style={s.name}>@{post.username}</Text>
              <Text style={[s.muted, { fontSize: 11 }]}>
                {new Date(post.created_at).toLocaleString("tr-TR")}
              </Text>
            </View>
            {own && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${post.track.title} gönderisini sil`}
                disabled={deleting}
                onPress={() => {
                  setDeleteError("");
                  setSelected(post.id);
                }}
                style={{
                  minHeight: 44,
                  paddingHorizontal: 12,
                  justifyContent: "center",
                }}
              >
                <Text style={{ color: palette.error }}>Sil</Text>
              </Pressable>
            )}
          </View>
          <TrackCard track={post.track} />
          {!!post.caption && (
            <Text style={{ color: palette.text, lineHeight: 23 }}>
              {post.caption}
            </Text>
          )}
        </View>
      ))}
      {!posts.length && !loading && !error && (
        <SocialStatus
          message={
            own
              ? "Henüz gönderin yok. Paylaş sekmesinden ilk şarkını seç."
              : "Henüz müzik paylaşımı yok."
          }
        />
      )}
      {(loading || !!error) && (
        <SocialStatus
          loading={loading}
          error={error}
          retry={() => {
            setAttempt((value) => value + 1);
          }}
        />
      )}
      {!loading && !error && next !== null && (
        <SocialButton label="Daha fazla gönderi" onPress={() => load()} />
      )}
      <Modal
        visible={selected !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!deleting) setSelected(null);
        }}
      >
        <View
          style={{
            flex: 1,
            padding: 24,
            backgroundColor: "rgba(0,0,0,0.6)",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <View
            accessibilityViewIsModal
            style={{
              width: "100%",
              maxWidth: 380,
              padding: 24,
              gap: 18,
              backgroundColor: palette.surface,
              borderRadius: 20,
            }}
          >
            <Text style={s.name}>Gönderiyi sil?</Text>
            <Text style={s.muted}>
              Gönderin ve ona ait yorumlar ile beğeniler kaldırılacak.
            </Text>
            {!!deleteError && (
              <Text style={s.error} accessibilityRole="alert">
                {deleteError}
              </Text>
            )}
            <SocialButton
              disabled={deleting}
              label={deleting ? "Siliniyor…" : "Gönderiyi sil"}
              onPress={() => {
                void remove();
              }}
            />
            <SocialButton
              disabled={deleting}
              label="Vazgeç"
              onPress={() => setSelected(null)}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}
