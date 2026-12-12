import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { LinearGradient } from "expo-linear-gradient";
import PostCard from "../components/posts/PostCard";
import PostComments from "../components/posts/PostComments";
import { SocialButton, SocialStatus } from "../components/SocialUI";
import { ApiError } from "../lib/auth";
import { getFeed, type FeedTab, type MusicPost, type PostEngagement } from "../lib/posts";
import { palette } from "../lib/palette";

type Props = {
  active: boolean;
  token?: string;
  viewerId?: string;
  onOpenProfile: (userId: string) => void;
  onSessionExpired: () => void;
};

export default function HomeScreen(props: Props & { pendingRequests: number; unreadConversations: number; onOpenMessages?: () => void }) {
  const [tab, setTab] = useState<FeedTab>("following");
  const { pendingRequests, unreadConversations, onOpenMessages } = props;
  const messageBadge = pendingRequests + unreadConversations;
  const messagesLabel = ["Mesajlar"];
  if (unreadConversations) messagesLabel.push(`${unreadConversations} okunmamış sohbet`);
  if (pendingRequests) messagesLabel.push(`${pendingRequests} bekleyen istek`);
  return (
    <View style={styles.screen}>
      <LinearGradient colors={["#2D3959", "#1A2941", palette.charcoal]} style={styles.header}>
        <View style={[styles.headerRow, !onOpenMessages && styles.centerHeader]}>
          <Image
            source={require("../../assets/logo3.png")}
            accessible
            accessibilityLabel="Music App"
            resizeMode="contain"
            style={styles.logo}
          />
          {onOpenMessages && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={messagesLabel.join(", ")}
              onPress={onOpenMessages}
              style={({ pressed }) => [styles.messages, pressed && styles.pressed]}
            >
              <Ionicons name="chatbubbles-outline" size={20} color={palette.accent} />
              <Text style={styles.activeLabel}>Mesajlar</Text>
              {messageBadge > 0 && <Text style={styles.requestBadge}>{messageBadge > 99 ? "99+" : messageBadge}</Text>}
            </Pressable>
          )}
        </View>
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
              style={({ pressed }) => [styles.tab, tab === key && styles.selected, pressed && styles.pressed]}
            >
              <Text style={[styles.label, tab === key && styles.activeLabel]}>{label}</Text>
            </Pressable>
          ))}
        </View>
        {tab === "for-you" && <Text style={styles.feedHint}>Müzik uyumu ve gönderi etkileşimlerine göre sıralandı</Text>}
      </LinearGradient>
      {props.token && props.viewerId ? (
        <FeedList
          key={`${props.token}:${tab}`}
          active={props.active}
          token={props.token}
          viewerId={props.viewerId}
          tab={tab}
          onOpenProfile={props.onOpenProfile}
          onSessionExpired={props.onSessionExpired}
        />
      ) : <SocialStatus message="Paylaşımları görmek için giriş yap." />}
    </View>
  );
}

function FeedList({ active, token, viewerId, tab, onOpenProfile, onSessionExpired }: Required<Props> & { tab: FeedTab }) {
  const [posts, setPosts] = useState<MusicPost[]>([]);
  const [openedPost, setOpenedPost] = useState<MusicPost | null>(null);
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
    setOpenedPost((post) => post?.id === id ? { ...post, ...state } : post);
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
    <>
      <FlatList
        data={posts}
        keyExtractor={(post) => post.id}
        contentContainerStyle={styles.list}
        refreshing={loading}
        onRefresh={() => load(0)}
        renderItem={({ item }) => (
          <PostCard
            post={item}
            token={token}
            viewerId={viewerId}
            onOpen={() => setOpenedPost(item)}
            onOpenAuthor={() => onOpenProfile(item.user_id)}
            onSessionExpired={onSessionExpired}
            onEngagementChange={updateEngagement}
          />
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
      {openedPost && (
        <PostComments
          visible={active}
          postId={openedPost.id}
          token={token}
          viewerId={viewerId}
          onClose={() => setOpenedPost(null)}
          onOpenProfile={onOpenProfile}
          onSessionExpired={onSessionExpired}
          onEngagementChange={updateEngagement}
          postHeader={(
            <PostCard
              post={openedPost}
              token={token}
              viewerId={viewerId}
              onSessionExpired={onSessionExpired}
              onEngagementChange={updateEngagement}
              onOpenAuthor={() => onOpenProfile(openedPost.user_id)}
              detail
            />
          )}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    width: "100%",
    maxWidth: 680,
    alignSelf: "center",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 12,
    gap: 8,
  },
  logo: { width: 76, height: 68 },
  headerRow: { width: "100%", flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  centerHeader: { justifyContent: "center" },
  messages: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 10, borderRadius: 12, backgroundColor: palette.surface },
  requestBadge: { minWidth: 22, paddingHorizontal: 5, borderRadius: 12, textAlign: "center", lineHeight: 22, fontSize: 12, fontWeight: "700", backgroundColor: palette.accent, color: palette.charcoal },
  tabs: {
    width: "100%",
    flexDirection: "row",
    padding: 4,
    gap: 4,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 16,
    backgroundColor: palette.surface,
  },
  tab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderRadius: 12,
  },
  selected: { backgroundColor: palette.surfaceAccent },
  pressed: { opacity: 0.72 },
  label: { color: palette.muted, fontSize: 14, fontWeight: "600", textAlign: "center" },
  activeLabel: { color: palette.accent, fontWeight: "700" },
  feedHint: { color: palette.muted, fontSize: 12, textAlign: "center" },
  list: { width: "100%", maxWidth: 680, alignSelf: "center", padding: 16, gap: 14, paddingBottom: 32 },
});
