import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { ApiError } from "../../lib/auth";
import { setPostLike, type MusicPost, type PostEngagement } from "../../lib/posts";
import { palette } from "../../lib/palette";
import { UserAvatar, socialStyles as s } from "../SocialUI";
import PostComments from "./PostComments";
import TrackCard, { TrackSourceLink } from "./TrackCard";

interface PostCardProps {
  post: MusicPost;
  token: string;
  viewerId: string;
  onSessionExpired: () => void;
  onEngagementChange: (postId: string, engagement: PostEngagement) => void;
  onOpen?: () => void;
  onOpenAuthor?: () => void;
  detail?: boolean;
  onDelete?: () => void;
  deleting?: boolean;
}

export default function PostCard({
  post,
  token,
  viewerId,
  onSessionExpired,
  onEngagementChange,
  onOpen,
  onOpenAuthor,
  detail = false,
  onDelete,
  deleting,
}: PostCardProps) {
  const [likePending, setLikePending] = useState(false);
  const [likeError, setLikeError] = useState("");
  const [commentsOpen, setCommentsOpen] = useState(false);
  const likeRequest = useRef<AbortController | null>(null);
  useEffect(() => () => {
    likeRequest.current?.abort();
    likeRequest.current = null;
  }, [post.id, token]);

  async function toggleLike() {
    if (likeRequest.current) return;
    const request = new AbortController();
    likeRequest.current = request;
    setLikePending(true);
    setLikeError("");
    try {
      const state = await setPostLike(token, post.id, !post.is_liked, request.signal);
      if (!request.signal.aborted) onEngagementChange(post.id, state);
    } catch (error) {
      if (request.signal.aborted) return;
      if (error instanceof ApiError && error.status === 401) onSessionExpired();
      else setLikeError(error instanceof Error ? error.message : "Beğeni güncellenemedi.");
    } finally {
      if (likeRequest.current === request) {
        likeRequest.current = null;
        setLikePending(false);
      }
    }
  }

  const author = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`@${post.username} profilini aç`}
      onPress={onOpenAuthor}
      style={({ pressed }) => [styles.author, pressed && styles.dim]}
    >
      <UserAvatar user={post} />
      <View style={styles.authorText}>
        <Text style={styles.authorName} numberOfLines={1}>@{post.username}</Text>
        <Text style={styles.timestamp}>
          {new Date(post.created_at).toLocaleString("tr-TR", { dateStyle: "medium", timeStyle: "short" })}
        </Text>
      </View>
      {detail && <Ionicons name="chevron-forward" size={18} color={palette.mint} />}
    </Pressable>
  );

  const body = (
    <>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={s.name}>@{post.username}</Text>
          <Text style={[s.muted, { fontSize: 11 }]}>
            {new Date(post.created_at).toLocaleString("tr-TR")}
          </Text>
        </View>
        {onDelete && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${post.track.title} gönderisini sil`}
            disabled={deleting}
            onPress={onDelete}
            style={styles.action}
          >
            <Text style={{ color: palette.error }}>Sil</Text>
          </Pressable>
        )}
      </View>
      <TrackCard track={post.track} />
      {!!post.caption && <Text style={styles.caption}>{post.caption}</Text>}
    </>
  );

  return (
    <View style={detail ? styles.detail : [styles.card, onOpen && styles.feedCard]}>
      {detail ? (
        <>
          {author}
          {!!post.caption && <Text style={styles.detailCaption}>{post.caption}</Text>}
          <View style={styles.trackTile}>
            <TrackCard track={post.track} />
          </View>
        </>
      ) : onOpen ? (
        <>
          {author}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`@${post.username}: ${post.track.title} gönderisini aç`}
            onPress={onOpen}
            style={({ pressed }) => [styles.feedBody, pressed && styles.dim]}
          >
            {!!post.caption && <Text style={styles.caption}>{post.caption}</Text>}
            <View style={styles.feedTrack}>
              <View style={styles.trackPreview}>
                <TrackCard track={post.track} showSource={false} compact />
              </View>
              <Ionicons name="chevron-forward" size={18} color={palette.mint} />
            </View>
          </Pressable>
        </>
      ) : body}
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${post.is_liked ? "Beğeniyi geri al" : "Beğen"}, ${post.like_count} beğeni`}
          accessibilityState={{ selected: post.is_liked, disabled: likePending, busy: likePending }}
          disabled={likePending}
          onPress={() => {
            void toggleLike();
          }}
          style={({ pressed }) => [styles.action, (pressed || likePending) && styles.dim]}
        >
          <Ionicons
            name={post.is_liked ? "heart" : "heart-outline"}
            size={21}
            color={post.is_liked ? palette.accent : palette.muted}
          />
          <Text style={post.is_liked ? styles.liked : s.muted}>{post.like_count}</Text>
        </Pressable>
        {!detail ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Yorumları aç, ${post.comment_count} yorum`}
            accessibilityState={{ disabled: likePending }}
            disabled={likePending}
            onPress={() => {
              setLikeError("");
              setCommentsOpen(true);
            }}
            style={({ pressed }) => [styles.action, pressed && styles.dim]}
          >
            <Ionicons name="chatbubble-outline" size={19} color={palette.muted} />
            <Text style={s.muted}>{post.comment_count}</Text>
          </Pressable>
        ) : (
          <View accessible accessibilityLabel={`${post.comment_count} yorum`} style={styles.action}>
            <Ionicons name="chatbubble-outline" size={19} color={palette.muted} />
            <Text style={s.muted}>{post.comment_count}</Text>
          </View>
        )}
        {!!onOpen && (
          <View style={styles.spotifyAction}>
            <TrackSourceLink trackId={post.track.id} compact />
          </View>
        )}
      </View>
      {!!likeError && (
        <Text accessibilityRole="alert" style={s.error}>
          {likeError} Tekrar dene.
        </Text>
      )}
      {commentsOpen && (
        <PostComments
          token={token}
          postId={post.id}
          viewerId={viewerId}
          onClose={() => setCommentsOpen(false)}
          onSessionExpired={onSessionExpired}
          onEngagementChange={onEngagementChange}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 18,
    gap: 14,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 18,
    backgroundColor: palette.surface,
  },
  feedCard: { paddingHorizontal: 14, paddingTop: 14, paddingBottom: 4, gap: 12 },
  detail: { gap: 16 },
  author: { flexDirection: "row", alignItems: "center", gap: 12 },
  authorText: { flex: 1, minWidth: 0, gap: 4 },
  authorName: { color: palette.text, fontSize: 17, fontWeight: "700" },
  timestamp: { color: palette.muted, fontSize: 12 },
  detailCaption: { color: palette.text, fontSize: 17, lineHeight: 26 },
  trackTile: {
    padding: 12,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 16,
    backgroundColor: palette.surface,
  },
  feedBody: { gap: 10 },
  feedTrack: {
    flexDirection: "row",
    alignItems: "center",
    padding: 8,
    gap: 8,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 12,
    backgroundColor: palette.charcoal,
  },
  trackPreview: { flex: 1, minWidth: 0 },
  spotifyAction: { marginLeft: "auto", flexShrink: 1 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  caption: { color: palette.text, lineHeight: 23 },
  actions: { flexDirection: "row", gap: 8, borderTopWidth: 1, borderTopColor: palette.border, paddingTop: 4 },
  action: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  liked: { color: palette.accent, fontWeight: "700" },
  dim: { opacity: 0.55 },
});
