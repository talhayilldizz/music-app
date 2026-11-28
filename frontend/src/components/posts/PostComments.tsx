import { useCallback, useEffect, useRef, useState } from "react";
import {
  FlatList,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { ApiError } from "../../lib/auth";
import {
  COMMENT_LIMIT,
  createPostComment,
  deletePostComment,
  getPostComments,
  newRequestId,
  type PostComment,
  type PostEngagement,
} from "../../lib/posts";
import { palette } from "../../lib/palette";
import { SocialButton, SocialStatus, socialStyles as s } from "../SocialUI";

interface PostCommentsProps {
  token: string;
  postId: string;
  viewerId: string;
  onClose: () => void;
  onSessionExpired: () => void;
  onEngagementChange: (postId: string, engagement: PostEngagement) => void;
}

export default function PostComments({
  token,
  postId,
  viewerId,
  onClose,
  onSessionExpired,
  onEngagementChange,
}: PostCommentsProps) {
  const [comments, setComments] = useState<PostComment[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [actionError, setActionError] = useState("");
  const [pending, setPending] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  const mutation = useRef<AbortController | null>(null);
  const retryOffset = useRef(0);
  const submission = useRef<{ content: string; id: string } | null>(null);

  const load = useCallback(async (offset: number) => {
    if (request.current || mutation.current) return;
    const controller = new AbortController();
    request.current = controller;
    retryOffset.current = offset;
    setLoading(true);
    setListError("");
    try {
      const page = await getPostComments(token, postId, offset, controller.signal);
      if (controller.signal.aborted) return;
      setComments((old) => offset === 0 ? page.items : [
        ...old,
        ...page.items.filter((item) => !old.some(({ id }) => id === item.id)),
      ]);
      setNext(page.next_offset);
      onEngagementChange(postId, page.engagement);
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof ApiError && error.status === 401) onSessionExpired();
      else setListError(error instanceof Error ? error.message : "Yorumlar yüklenemedi.");
    } finally {
      if (request.current === controller) {
        request.current = null;
        setLoading(false);
      }
    }
  }, [token, postId, onSessionExpired, onEngagementChange]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) void load(0);
    });
    return () => {
      active = false;
      request.current?.abort();
      request.current = null;
      mutation.current?.abort();
      mutation.current = null;
    };
  }, [load]);

  function close() {
    if (mutation.current) return;
    if (confirmId) {
      setConfirmId(null);
      setActionError("");
    } else onClose();
  }

  async function changeComment(commentId?: string) {
    const content = draft.trim();
    if (mutation.current || request.current || (!commentId && !content)) return;
    if (!commentId && submission.current?.content !== content) {
      submission.current = { content, id: newRequestId() };
    }
    const controller = new AbortController();
    mutation.current = controller;
    setPending(true);
    setActionError("");
    let refresh = false;
    try {
      if (commentId) {
        const state = await deletePostComment(token, postId, commentId, controller.signal);
        if (controller.signal.aborted) return;
        setComments((items) => items.filter(({ id }) => id !== commentId));
        setConfirmId(null);
        onEngagementChange(postId, state);
      } else {
        const result = await createPostComment(
          token, postId, content, submission.current!.id, controller.signal,
        );
        if (controller.signal.aborted) return;
        Keyboard.dismiss();
        submission.current = null;
        setDraft("");
        setComments((items) => [result.comment, ...items.filter(({ id }) => id !== result.comment.id)]);
        onEngagementChange(postId, result.engagement);
      }
      refresh = true;
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof ApiError && error.status === 401) {
        onSessionExpired();
      } else if (commentId && error instanceof ApiError && error.status === 404) {
        // The comment may have been removed after this list was loaded.
        setConfirmId(null);
        refresh = true;
      } else {
        setActionError(error instanceof Error ? error.message : "Yorum işlemi tamamlanamadı.");
      }
    } finally {
      if (mutation.current === controller) {
        mutation.current = null;
        setPending(false);
        if (refresh) void load(0);
      }
    }
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <SafeAreaView style={styles.backdrop}>
        <KeyboardAvoidingView style={styles.keyboard} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <View accessibilityViewIsModal style={styles.panel}>
            <View style={styles.header}>
              <Text accessibilityRole="header" style={s.name}>Yorumlar</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Yorumları kapat"
                disabled={pending}
                onPress={onClose}
                style={styles.iconButton}
              >
                <Ionicons name="close" size={24} color={palette.text} />
              </Pressable>
            </View>
            {confirmId ? (
              <View style={styles.confirm}>
                <Text style={s.name}>Yorumu sil?</Text>
                <Text style={s.muted}>Yorum gönderiden kaldırılacak.</Text>
                {!!actionError && <Text accessibilityRole="alert" style={s.error}>{actionError}</Text>}
                <SocialButton
                  label={pending ? "Siliniyor…" : "Yorumu sil"}
                  disabled={pending}
                  onPress={() => {
                    void changeComment(confirmId);
                  }}
                />
                <Pressable accessibilityRole="button" disabled={pending} onPress={close} style={styles.textButton}>
                  <Text style={styles.actionText}>Vazgeç</Text>
                </Pressable>
              </View>
            ) : (
              <>
                <FlatList
                  data={comments}
                  keyExtractor={(item) => item.id}
                  keyboardShouldPersistTaps="handled"
                  renderItem={({ item }) => (
                    <View style={styles.row}>
                      {item.profile_image_url ? (
                        <Image source={{ uri: item.profile_image_url }} style={styles.avatar} />
                      ) : (
                        <View style={[styles.avatar, styles.initial]}>
                          <Text style={styles.actionText}>{item.username.slice(0, 1).toUpperCase()}</Text>
                        </View>
                      )}
                      <View style={styles.comment}>
                        <Text style={s.name}>@{item.username}</Text>
                        <Text style={styles.date}>{new Date(item.created_at).toLocaleString("tr-TR")}</Text>
                        <Text style={styles.content}>{item.content}</Text>
                      </View>
                      {item.user_id === viewerId && (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Yorumu sil"
                          disabled={pending || loading}
                          onPress={() => {
                            Keyboard.dismiss();
                            setConfirmId(item.id);
                            setActionError("");
                          }}
                          style={styles.iconButton}
                        >
                          <Ionicons name="trash-outline" size={18} color={palette.error} />
                        </Pressable>
                      )}
                    </View>
                  )}
                  ListEmptyComponent={!loading && !listError ? <SocialStatus message="Henüz yorum yok." /> : undefined}
                  ListFooterComponent={loading || listError ? (
                    <SocialStatus
                      loading={loading}
                      error={listError}
                      retry={() => {
                        void load(retryOffset.current);
                      }}
                    />
                  ) : next !== null ? (
                    <Pressable
                      accessibilityRole="button"
                      disabled={pending}
                      onPress={() => {
                        void load(next);
                      }}
                      style={styles.textButton}
                    >
                      <Text style={styles.actionText}>Daha fazla yorum</Text>
                    </Pressable>
                  ) : undefined}
                />
                <View style={styles.form}>
                  {!!actionError && <Text accessibilityRole="alert" style={s.error}>{actionError}</Text>}
                  <TextInput
                    accessibilityLabel="Yorum metni"
                    value={draft}
                    onChangeText={setDraft}
                    maxLength={COMMENT_LIMIT}
                    editable={!pending}
                    placeholder="Yorum yaz…"
                    placeholderTextColor={palette.subtle}
                    multiline
                    style={styles.input}
                  />
                  <Text style={[styles.date, { textAlign: "right" }]}>{draft.length}/{COMMENT_LIMIT}</Text>
                  <SocialButton
                    label={pending ? "Gönderiliyor…" : "Yorumu gönder"}
                    disabled={loading || pending || !draft.trim()}
                    onPress={() => {
                      void changeComment();
                    }}
                  />
                </View>
              </>
            )}
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.65)" },
  keyboard: { flex: 1, alignItems: "center", justifyContent: "center", padding: 12 },
  panel: {
    width: "100%",
    maxWidth: 560,
    height: "92%",
    maxHeight: 720,
    padding: 16,
    borderRadius: 20,
    backgroundColor: palette.surface,
  },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  iconButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderColor: palette.border,
  },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: palette.surfaceAccent },
  initial: { alignItems: "center", justifyContent: "center" },
  comment: { flex: 1, minWidth: 0, gap: 3 },
  date: { color: palette.muted, fontSize: 11 },
  content: { color: palette.text, lineHeight: 20 },
  form: { paddingTop: 12, gap: 8 },
  input: {
    minHeight: 64,
    maxHeight: 120,
    padding: 12,
    borderRadius: 12,
    color: palette.text,
    backgroundColor: palette.charcoal,
    textAlignVertical: "top",
  },
  textButton: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  actionText: { color: palette.accent, fontWeight: "600" },
  confirm: { paddingVertical: 16, gap: 16 },
});
