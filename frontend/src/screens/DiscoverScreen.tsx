import { useEffect, useState } from "react";
import { FlatList, Text, TextInput, View } from "react-native";
import { ApiError } from "../lib/auth";
import { searchUsers, type PublicUserRead } from "../lib/follow";
import { palette } from "../lib/palette";
import {
  SocialStatus,
  UserRow,
  socialStyles as s,
} from "../components/SocialUI";

export default function DiscoverScreen({
  token,
  followStates,
  onOpenProfile,
  onSessionExpired,
}: {
  followStates: Readonly<Record<string, boolean>>;

  token?: string;
  onOpenProfile: (id: string) => void;
  onSessionExpired: () => void;
}) {
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState<PublicUserRead[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const q = query.trim();
  useEffect(() => {
    const controller = new AbortController();
    if (!token || q.length < 2) return;
    const timer = setTimeout(() => {
      searchUsers(token, q, controller.signal)
        .then((data) => {
          if (!controller.signal.aborted) setUsers(data);
        })
        .catch((err) => {
          if (controller.signal.aborted) return;
          if (err instanceof ApiError && err.status === 401) onSessionExpired();
          else
            setError(err instanceof Error ? err.message : "Arama yapılamadı.");
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [token, q, attempt, onSessionExpired]);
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
        onChangeText={(value) => {
          setQuery(value);
          const nextQuery = value.trim();
          if (nextQuery === q) return;
          setUsers([]);
          setError("");
          setLoading(!!token && nextQuery.length >= 2);
        }}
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
      <FlatList
        data={users}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <UserRow user={{ ...item, is_following: followStates[item.id] ?? item.is_following }} onPress={() => onOpenProfile(item.id)} />
        )}
        ListEmptyComponent={
          <SocialStatus
            loading={loading}
            error={error}
            retry={() => {
              setLoading(true);
              setError("");
              setAttempt((v) => v + 1);
            }}
            message={
              !token
                ? "Kullanıcı aramak için giriş yap."
                : q.length < 2
                  ? "Arkadaşlarını kullanıcı adıyla bul."
                  : "Kullanıcı bulunamadı."
            }
          />
        }
      />
    </View>
  );
}
