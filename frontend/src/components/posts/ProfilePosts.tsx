import { useCallback, useEffect, useRef, useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import { ApiError } from "../../lib/auth";
import { deletePost, getLikedPosts, getPosts, type MusicPost, type PostEngagement } from "../../lib/posts";
import { palette } from "../../lib/palette";
import { SocialButton, SocialStatus, socialStyles as s } from "../SocialUI";
import PostCard from "./PostCard";

export default function ProfilePosts({
  token,
  userId,
  viewerId,
  own,
  liked = false,
  revision,
  onSessionExpired,
  onTotal,
}: {
  token: string;
  userId: string;
  viewerId: string;
  own: boolean;
  liked?: boolean;
  revision: number;
  onSessionExpired: () => void;
  onTotal?: (total: number) => void;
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
  const engagementRevision = useRef(0);
  const engagementUpdates = useRef(new Map<string, { revision: number; state: PostEngagement }>());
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
      const requestRevision = engagementRevision.current;
      const request = liked
        ? getLikedPosts(token, offset.current, abort.signal)
        : getPosts(token, userId, offset.current, abort.signal);
      request
        .then((page) => {
          if (abort.signal.aborted) return;
          // Preserve engagement responses that arrived after this page request began.
          const incoming = page.items.map((post) => {
            const update = engagementUpdates.current.get(post.id);
            return update && update.revision > requestRevision ? { ...post, ...update.state } : post;
          });
          setPosts((old) =>
            reset
              ? incoming
              : [
                  ...old,
                  ...incoming.filter(
                    (post) => !old.some((item) => item.id === post.id),
                  ),
                ],
          );
          offset.current = page.next_offset ?? offset.current + page.items.length;
          setNext(page.next_offset);
          onTotal?.(page.total);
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
    [token, userId, liked, onSessionExpired, onTotal],
  );
  const updateEngagement = useCallback((postId: string, state: PostEngagement) => {
    engagementUpdates.current.set(postId, { revision: ++engagementRevision.current, state });
    if (liked && !state.is_liked) {
      setPosts((items) => items.filter((post) => post.id !== postId));
      // The server's offsets shift when a like is removed.
      load(true);
      return;
    }
    setPosts((items) => items.map((post) => post.id === postId ? { ...post, ...state } : post));
  }, [liked, load]);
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
        <Text style={s.muted}>{liked ? "Beğenilen şarkılar" : "Müzik paylaşımları"}</Text>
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
        <PostCard
          key={post.id}
          post={post}
          token={token}
          viewerId={viewerId}
          onSessionExpired={onSessionExpired}
          onEngagementChange={updateEngagement}
          deleting={deleting}
          onDelete={own && !liked ? () => {
            setDeleteError("");
            setSelected(post.id);
          } : undefined}
        />
      ))}
      {!posts.length && !loading && !error && (
        <SocialStatus
          message={
            liked ? "Henüz gönderi beğenmedin. Beğendiğin şarkı paylaşımları burada görünecek."
              : own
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
