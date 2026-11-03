import { useCallback, useEffect, useRef, useState } from "react";
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { palette } from "../lib/palette";
import { FlatList, Platform, Pressable, RefreshControl, Text, View } from "react-native";
import { ApiError } from "../lib/auth";
import {
  getFollowList,
  PAGE_SIZE,
  type FollowListKind,
  type PublicUserRead,
} from "../lib/follow";
import {
  BackButton,
  SocialButton,
  SocialStatus,
  UserRow,
  socialStyles as s,
} from "../components/SocialUI";

export default function FollowListScreen({
  token,
  followStates,
  ownFollowing,
  revision,
  userId,
  kind,
  onBack,
  onOpenProfile,
  onSessionExpired,
}: {
  ownFollowing: boolean;
  revision: number;
  followStates: Readonly<Record<string, boolean>>;
  token: string;
  userId: string;
  kind: FollowListKind;
  onBack: () => void;
  onOpenProfile: (id: string) => void;
  onSessionExpired: () => void;
}) {
  const [users, setUsers] = useState<PublicUserRead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [hasMore, setHasMore] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const retryRefresh = useRef(false);
  const loadedRevision = useRef(revision);
  const offset = useRef(0);
  const busy = useRef(false);
  const controller = useRef<AbortController | null>(null);
  const load = useCallback((refresh = false) => {
    if (busy.current) return;
    refresh = refresh || loadedRevision.current !== revision;
    busy.current = true;
    retryRefresh.current = refresh;
    setRefreshing(refresh);
    const pageOffset = refresh ? 0 : offset.current;
    setLoading(true);
    setError("");
    const abort = new AbortController();
    controller.current = abort;
    getFollowList(token, userId, kind, pageOffset, abort.signal)
      .then((data) => {
        if (abort.signal.aborted) return;
        loadedRevision.current = revision;
        offset.current = pageOffset + data.length;
        setUsers((old) => refresh ? data : [
          ...old,
          ...data.filter(
            (user) => !old.some((existing) => existing.id === user.id),
          ),
        ]);
        setHasMore(data.length === PAGE_SIZE);
      })
      .catch((err) => {
        if (abort.signal.aborted) return;
        if (err instanceof ApiError && err.status === 401) onSessionExpired();
        else
          setError(err instanceof Error ? err.message : "Liste yüklenemedi.");
      })
      .finally(() => {
        if (!abort.signal.aborted) {
          busy.current = false;
          setLoading(false);
          setRefreshing(false);
        }
      });
  }, [token, userId, kind, onSessionExpired, revision]);
  useEffect(() => {
    offset.current = 0;
    busy.current = false;
    let active = true;
    void Promise.resolve().then(() => {
      if (active) load(loadedRevision.current !== revision);
    });
    return () => {
      active = false;
      controller.current?.abort();
      busy.current = false;
    };
  }, [load, revision]);
  return (
    <View style={s.container}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <BackButton onPress={onBack} />
        {Platform.OS === "web" && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Listeyi yenile"
            accessibilityState={{ disabled: loading, busy: refreshing }}
            disabled={loading}
            onPress={() => load(true)}
            style={({ pressed }) => [s.back, (pressed || loading) && { opacity: 0.55 }]}
          >
            <Ionicons name="refresh" size={20} color={palette.accent} />
          </Pressable>
        )}
      </View>
      <Text style={s.title} accessibilityRole="header">
        {kind === "followers" ? "Takipçiler" : "Takip edilenler"}
      </Text>
      <FlatList
        data={ownFollowing ? users.filter(user => followStates[user.id] !== false) : users}
        refreshControl={Platform.OS !== "web" ? (
          <RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={palette.accent} colors={[palette.accent]} />
        ) : undefined}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <UserRow user={{ ...item, is_following: followStates[item.id] ?? item.is_following }} onPress={() => onOpenProfile(item.id)} />
        )}
        ListEmptyComponent={
          !loading && !error ? (
            <SocialStatus message="Henüz kimse yok." />
          ) : undefined
        }
        ListFooterComponent={
          (loading && (!refreshing || Platform.OS === "web")) || error ? (
            <SocialStatus loading={loading} error={error} retry={() => load(retryRefresh.current)} />
          ) : !loading && hasMore ? (
            <SocialButton label="Daha fazla yükle" onPress={() => load()} />
          ) : undefined
        }
      />
    </View>
  );
}
