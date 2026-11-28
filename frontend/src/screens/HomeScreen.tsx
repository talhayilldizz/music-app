import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import PostCard from "../components/posts/PostCard";
import { SocialButton, SocialStatus } from "../components/SocialUI";
import { ApiError } from "../lib/auth";
import { getFeed, type FeedTab, type MusicPost, type PostEngagement } from "../lib/posts";
import { palette } from "../lib/palette";

type Props = {
  token?: string;
  viewerId?: string;
  onSessionExpired: () => void;
};

export default function HomeScreen(props: Props) {
  const [tab, setTab] = useState<FeedTab>("following");
  return (
    <View style={styles.screen}>
      <View accessibilityRole="tablist" style={styles.tabs}>
        {([
          ["following", "Takip Ettiklerin"],
          ["for-you", "Sana Özel"],
        ] as const).map(([key, label]) => (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === key }}
            onPress={() => setTab(key)}
            style={[styles.tab, tab === key && styles.selected]}
          >
            <Text style={[styles.label, tab === key && styles.activeLabel]}>{label}</Text>
          </Pressable>
        ))}
      </View>
      {props.token && props.viewerId ? (
        <FeedList
          key={`${props.token}:${tab}`}
          token={props.token}
          viewerId={props.viewerId}
          tab={tab}
          onSessionExpired={props.onSessionExpired}
        />
      ) : <SocialStatus message="Paylaşımları görmek için giriş yap." />}
    </View>
  );
}

function FeedList({ token, viewerId, tab, onSessionExpired }: Required<Props> & { tab: FeedTab }) {
  const [posts, setPosts] = useState<MusicPost[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);
  const busy = useRef(false);
  const retryOffset = useRef(0);
  const updates = useRef(new Map<string, { revision: number; state: PostEngagement }>());
  const revision = useRef(0);

  const updateEngagement = useCallback((id: string, state: PostEngagement) => {
    updates.current.set(id, { revision: ++revision.current, state });
    setPosts((old) => old.map((post) => post.id === id ? { ...post, ...state } : post));
  }, []);

  const load = useCallback((offset: number) => {
    if (busy.current && offset !== 0) return;
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    busy.current = true;
    retryOffset.current = offset;
    setLoading(true);
    setError("");
    const requestRevision = revision.current;
    void getFeed(token, tab, offset, request.signal).then((page) => {
      if (request.signal.aborted) return;
      const incoming = page.items.map((post) => {
        const update = updates.current.get(post.id);
        return update && update.revision > requestRevision ? { ...post, ...update.state } : post;
      });
      setPosts((old) => offset === 0 ? incoming : [
        ...old, ...incoming.filter((post) => !old.some((item) => item.id === post.id)),
      ]);
      setNext(page.next_offset);
    }).catch((reason) => {
      if (request.signal.aborted) return;
      if (reason instanceof ApiError && reason.status === 401) onSessionExpired();
      else setError(reason instanceof Error ? reason.message : "Akış yüklenemedi.");
    }).finally(() => {
      if (!request.signal.aborted) {
        busy.current = false;
        setLoading(false);
      }
    });
  }, [token, tab, onSessionExpired]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => { if (active) load(0); });
    return () => {
      active = false;
      controller.current?.abort();
    };
  }, [load]);

  return (
    <FlatList
      data={posts}
      keyExtractor={(post) => post.id}
      contentContainerStyle={styles.list}
      refreshing={loading}
      onRefresh={() => load(0)}
      renderItem={({ item }) => (
        <PostCard post={item} token={token} viewerId={viewerId}
          onSessionExpired={onSessionExpired} onEngagementChange={updateEngagement} />
      )}
      ListEmptyComponent={!loading && !error ? (
        <SocialStatus message={tab === "following"
          ? "Takip ettiklerin henüz paylaşım yapmamış. Keşfet sekmesinden yeni kişiler bulabilirsin."
          : "Şu an keşfedilecek yeni paylaşım yok."} />
      ) : undefined}
      ListFooterComponent={
        loading || error ? (
          <SocialStatus loading={loading} error={error} retry={() => load(retryOffset.current)} />
        ) : next !== null ? (
          <SocialButton label="Daha fazla gönderi" onPress={() => load(next)} />
        ) : undefined
      }
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  tabs: { flexDirection: "row", paddingHorizontal: 16, paddingTop: 12, gap: 12 },
  tab: { flex: 1, alignItems: "center", paddingVertical: 16, borderBottomWidth: 2, borderBottomColor: "transparent" },
  selected: { borderBottomColor: palette.accent },
  label: { color: palette.muted, fontSize: 16, fontWeight: "600" },
  activeLabel: { color: palette.accent },
  list: { padding: 16, gap: 14, paddingBottom: 32 },
});
