import { useCallback, useEffect, useRef, useState, type ReactElement } from "react";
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
import { BackButton, SocialButton, SocialStatus, socialStyles as s } from "../SocialUI";

interface PostCommentsProps {
  visible?: boolean;
  token: string;
  postId: string;
  viewerId: string;
  onClose: () => void;
  onOpenProfile?: (userId: string) => void;
  onSessionExpired: () => void;
  onEngagementChange: (postId: string, engagement: PostEngagement) => void;
  postHeader?: ReactElement;
}

export default function PostComments({
  visible = true,
  token,
  postId,
  viewerId,
  onClose,
  onOpenProfile,
  onSessionExpired,
  onEngagementChange,
  postHeader,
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

  const canSubmit = !loading && !pending && !!draft.trim();
  const submitComment = () => { void changeComment(); };

  return (
    <Modal visible={visible} transparent={!postHeader} animationType="fade" onRequestClose={close}>
      <SafeAreaView style={postHeader ? styles.detailBackdrop : styles.backdrop}>
        <KeyboardAvoidingView style={[styles.keyboard, postHeader && styles.detailKeyboard]} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <View accessibilityViewIsModal style={[styles.panel, postHeader ? styles.detailPanel : styles.commentPanel]}>
            {postHeader ? (
              <View style={styles.detailHeader}>
                <BackButton onPress={close} disabled={pending} />
                <Text accessibilityRole="header" style={styles.detailTitle}>Gönderi</Text>
              </View>
            ) : (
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
            )}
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
                  ListHeaderComponent={postHeader ? (
                    <View style={styles.postHeader}>
                      {postHeader}
                      <Text accessibilityRole="header" style={styles.commentsTitle}>Yorumlar</Text>
                    </View>
                  ) : undefined}
                  renderItem={({ item }) => {
                    const avatar = item.profile_image_url ? (
                      <Image source={{ uri: item.profile_image_url }} style={styles.avatar} />
                    ) : (
                      <View style={[styles.avatar, styles.initial]}>
                        <Text style={styles.actionText}>{item.username.slice(0, 1).toUpperCase()}</Text>
                      </View>
                    );
                    const author = (
                      <>
                        {avatar}
                        <View style={styles.commentIdentity}>
                          <Text style={s.name} numberOfLines={1}>@{item.username}</Text>
                          <Text style={styles.date}>
                            {new Date(item.created_at).toLocaleString("tr-TR", { dateStyle: "medium", timeStyle: "short" })}
                          </Text>
                        </View>
                      </>
                    );
                    return (
                      <View style={styles.row}>
                        <View style={styles.comment}>
                          {onOpenProfile ? (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`@${item.username} profilini aç`}
                              onPress={() => {
                                Keyboard.dismiss();
                                onOpenProfile(item.user_id);
                              }}
                              style={({ pressed }) => [styles.commentAuthor, pressed && styles.pressed]}
                            >
                              {author}
                            </Pressable>
                          ) : <View style={styles.commentAuthor}>{author}</View>}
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
                    );
                  }}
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
                <View style={[styles.form, postHeader && styles.detailForm]}>
                  {!!actionError && <Text accessibilityRole="alert" style={s.error}>{actionError}</Text>}
                  <View style={postHeader && styles.composer}>
                    <TextInput
                      accessibilityLabel="Yorum metni"
                      value={draft}
                      onChangeText={setDraft}
                      maxLength={COMMENT_LIMIT}
                      editable={!pending}
                      placeholder="Yorum yaz…"
                      placeholderTextColor={palette.subtle}
                      multiline
                      style={[styles.input, postHeader && styles.detailInput]}
                    />
                    {!!postHeader && (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={pending ? "Gönderiliyor" : "Yorumu gönder"}
                        accessibilityState={{ disabled: !canSubmit, busy: pending }}
                        disabled={!canSubmit}
                        onPress={submitComment}
                        style={({ pressed }) => [styles.sendButton, (!canSubmit || pressed) && styles.pressed]}
                      >
                        <Ionicons name="arrow-up" size={21} color={palette.charcoal} />
                      </Pressable>
                    )}
                  </View>
                  {(!postHeader || draft.length > 0) && (
                    <Text style={styles.characterCount}>{draft.length}/{COMMENT_LIMIT}</Text>
                  )}
                  {!postHeader && (
                    <SocialButton label={pending ? "Gönderiliyor…" : "Yorumu gönder"} disabled={!canSubmit} onPress={submitComment} />
                  )}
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
  detailBackdrop: { flex: 1, backgroundColor: palette.charcoal },
  keyboard: { flex: 1, alignItems: "center", justifyContent: "center", padding: 12 },
  detailKeyboard: { padding: 0 },
  panel: { width: "100%", padding: 16 },
  commentPanel: {
    maxWidth: 560,
    height: "92%",
    maxHeight: 720,
    borderRadius: 20,
    backgroundColor: palette.surface,
  },
  detailPanel: { flex: 1, maxWidth: 680 },
  detailHeader: { flexDirection: "row", alignItems: "center", gap: 12, paddingBottom: 12, marginBottom: 16, borderBottomWidth: 1, borderBottomColor: palette.border },
  detailTitle: { color: palette.text, fontSize: 20, fontWeight: "700" },
  postHeader: { gap: 16, paddingBottom: 4 },
  commentsTitle: { color: palette.text, fontSize: 16, fontWeight: "700" },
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
  comment: { flex: 1, minWidth: 0, gap: 2 },
  commentAuthor: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", minHeight: 44, maxWidth: "100%", gap: 10 },
  commentIdentity: { flexShrink: 1, gap: 3 },
  date: { color: palette.muted, fontSize: 11 },
  content: { color: palette.text, lineHeight: 22, paddingLeft: 46 },
  form: { paddingTop: 12, gap: 8 },
  detailForm: { borderTopWidth: 1, borderTopColor: palette.border },
  composer: { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  detailInput: { flex: 1, minHeight: 44, backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border },
  sendButton: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: palette.accent },
  pressed: { opacity: 0.55 },
  characterCount: { color: palette.muted, fontSize: 11, textAlign: "right" },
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
