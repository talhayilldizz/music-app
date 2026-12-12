import { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { BackButton, SocialStatus } from "../components/SocialUI";
import PostComments from "../components/posts/PostComments";
import PostCard from "../components/posts/PostCard";
import { ApiError } from "../lib/auth";
import { getPost, type MusicPost, type PostEngagement } from "../lib/posts";
import { palette } from "../lib/palette";

type Props = {
  active: boolean;
  token: string;
  viewerId: string;
  postId: string;
  onBack: () => void;
  onOpenProfile: (id: string) => void;
  onSessionExpired: () => void;
};

export default function PostDetailScreen({
  active, token, viewerId, postId, onBack, onOpenProfile, onSessionExpired,
}: Props) {
  const [post, setPost] = useState<MusicPost | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [missing, setMissing] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void getPost(token, postId, controller.signal).then((result) => {
      if (!controller.signal.aborted) setPost(result);
    }).catch((reason) => {
      if (controller.signal.aborted) return;
      if (reason instanceof ApiError && reason.status === 401) onSessionExpired();
      else if (reason instanceof ApiError && reason.status === 404) setMissing(true);
      else setError(reason instanceof Error ? reason.message : "Gönderi yüklenemedi.");
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [token, postId, onSessionExpired, attempt]);

  const updateEngagement = useCallback((id: string, state: PostEngagement) => {
    setPost((current) => current?.id === id ? { ...current, ...state } : current);
  }, []);

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <BackButton onPress={onBack} />
        <Text accessibilityRole="header" style={styles.title}>Gönderi</Text>
      </View>
      {loading ? <SocialStatus loading /> : missing ? (
        <SocialStatus message="Bu gönderi silinmiş veya artık erişilemiyor." />
      ) : error ? (
        <SocialStatus error={error} retry={() => {
          setLoading(true);
          setError("");
          setAttempt((old) => old + 1);
        }} />
      ) : post ? (
        <PostComments
          key={post.id} visible={active} postId={post.id} token={token} viewerId={viewerId}
          onClose={onBack} onOpenProfile={onOpenProfile}
          onEngagementChange={updateEngagement} onSessionExpired={onSessionExpired}
          postHeader={(
          <PostCard
            key={post.id}
            post={post}
            token={token}
            viewerId={viewerId}
            detail
            onOpenAuthor={() => onOpenProfile(post.user_id)}
            onEngagementChange={updateEngagement}
            onSessionExpired={onSessionExpired}
          />
          )}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, width: "100%", maxWidth: 680, alignSelf: "center" },
  header: { flexDirection: "row", alignItems: "center", gap: 12, padding: 16 },
  title: { color: palette.text, fontSize: 22, fontWeight: "700" },
});
