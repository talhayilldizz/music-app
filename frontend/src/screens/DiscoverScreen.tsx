import { useEffect, useRef, useState } from "react";
import { FlatList, Pressable, Text, TextInput, View } from "react-native";
import { ApiError } from "../lib/auth";
import { getUserSuggestions, searchUsers, type PublicUserRead } from "../lib/follow";
import { palette } from "../lib/palette";
import {
  SocialStatus,
  UserRow,
  socialStyles as s,
} from "../components/SocialUI";

type DiscoverUser = PublicUserRead & { common_connections_count?: number; music_match?: boolean };
interface DiscoverResult {
  key: string;
  items: DiscoverUser[];
  next_offset: number | null;
  error?: string;
}

export default function DiscoverScreen({
  token,
  revision,
  followStates,
  onOpenProfile,
  onSessionExpired,
}: {
  followStates: Readonly<Record<string, boolean>>;

  token?: string;
  revision: number;
  onOpenProfile: (id: string) => void;
  onSessionExpired: () => void;
}) {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<DiscoverResult | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [pagingKey, setPagingKey] = useState<string | null>(null);
  const [pageError, setPageError] = useState<{ key: string; message: string } | null>(null);
  const lifetime = useRef<AbortController | null>(null);
  const pageInFlight = useRef(false);
  const q = query.trim();
  const suggestions = q.length === 0;
  const requestKey = JSON.stringify([q, suggestions ? revision : 0, attempt]);
  const canLoad = !!token && (suggestions || q.length >= 2);
  const current = result?.key === requestKey ? result : null;
  const loading = canLoad && current === null;
  const error = current?.error ?? "";
  const users = (current?.items ?? []).filter(user => !suggestions || !followStates[user.id]);
  const paging = pagingKey === requestKey;

  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    if (!token || !canLoad) return;
    const timer = setTimeout(() => {
      const fetchUsers = suggestions
        ? getUserSuggestions(token, 0, controller.signal)
        : searchUsers(token, q, controller.signal).then(items => ({ items, next_offset: null }));
      fetchUsers.then((data) => {
          if (!controller.signal.aborted) setResult({ key: requestKey, ...data });
        })
        .catch((err) => {
          if (controller.signal.aborted) return;
          if (err instanceof ApiError && err.status === 401) onSessionExpired();
          else
            setResult({ key: requestKey, items: [], next_offset: null,
              error: err instanceof Error ? err.message : "Kişiler yüklenemedi." });
        });
    }, suggestions ? 0 : 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
      pageInFlight.current = false;
    };
  }, [token, q, canLoad, suggestions, requestKey, onSessionExpired]);

  const loadMore = async () => {
    const signal = lifetime.current?.signal;
    if (!token || !signal || signal.aborted || !current
      || current.next_offset === null || pageInFlight.current) return;
    pageInFlight.current = true;
    setPagingKey(requestKey);
    setPageError(null);
    try {
      const data = await getUserSuggestions(token, current.next_offset, signal);
      if (signal.aborted) return;
      setResult(previous => {
        if (!previous || previous.key !== requestKey) return previous;
        const items = [...new Map([...previous.items, ...data.items].map(item => [item.id, item])).values()];
        return { ...previous, items, next_offset: data.next_offset };
      });
    } catch (caught) {
      if (signal.aborted) return;
      if (caught instanceof ApiError && caught.status === 401) onSessionExpired();
      else setPageError({ key: requestKey, message: caught instanceof Error ? caught.message : "Kişiler yüklenemedi." });
    } finally {
      if (!signal.aborted) {
        pageInFlight.current = false;
        setPagingKey(null);
      }
    }
  };
  return (
    <View style={s.container}>
      <Text style={s.title} accessibilityRole="header">
        Keşfet
      </Text>
      <TextInput
        accessibilityLabel="Kullanıcı adı ara"
        placeholder="Kullanıcı adı ara (en az 2 karakter)"
        placeholderTextColor={palette.subtle}
        value={query}
        onChangeText={setQuery}
        maxLength={30}
        autoCapitalize="none"
        autoCorrect={false}
        style={{
          color: palette.text,
          backgroundColor: palette.surface,
          borderColor: palette.border,
          borderWidth: 1,
          borderRadius: 14,
          padding: 16,
          marginBottom: 16,
        }}
      />
      {suggestions && !!token && <View style={{ marginBottom: 16, gap: 6 }}>
        <Text style={s.name}>Senin için öneriler</Text>
        <Text style={s.muted}>Müzik DNA’na ve ortak bağlantılarına göre yeni kişiler keşfet.</Text>
        <Pressable accessibilityRole="button" disabled={loading} onPress={() => setAttempt(value => value + 1)}
          style={{ alignSelf: "flex-start", minHeight: 44, justifyContent: "center" }}>
          <Text style={{ color: palette.mint }}>Önerileri yenile</Text>
        </Pressable>
      </View>}
      <FlatList
        data={users}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        refreshing={loading}
        onRefresh={canLoad ? () => setAttempt(value => value + 1) : undefined}
        renderItem={({ item }) => (
          <UserRow user={{ ...item, is_following: followStates[item.id] ?? item.is_following }}
            subtitle={suggestions ? [
              item.music_match ? "Benzer müzik zevki" : null,
              item.common_connections_count ? `${item.common_connections_count} ortak bağlantı` : null,
            ].filter(Boolean).join(" · ") : undefined}
            onPress={() => onOpenProfile(item.id)} />
        )}
        ListFooterComponent={suggestions && current?.next_offset != null ? (
          pageError?.key === requestKey
            ? <SocialStatus error={pageError.message} retry={() => { void loadMore(); }} />
            : <Pressable accessibilityRole="button" disabled={paging}
              accessibilityState={{ disabled: paging, busy: paging }}
              onPress={() => { void loadMore(); }}
              style={{ minHeight: 48, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ color: palette.mint }}>{paging ? "Yükleniyor…" : "Daha fazla göster"}</Text>
            </Pressable>
        ) : undefined}
        ListEmptyComponent={
          <SocialStatus
            loading={loading}
            error={error}
            retry={() => setAttempt((v) => v + 1)}
            message={
              !token
                ? "Kullanıcı aramak için giriş yap."
                : suggestions
                  ? "Henüz öneri yok. Müzik DNA’nı oluşturabilir veya kullanıcı adıyla arayabilirsin."
                  : q.length < 2
                  ? "Aramak için en az iki karakter yaz."
                  : "Kullanıcı bulunamadı."
            }
          />
        }
      />
    </View>
  );
}
