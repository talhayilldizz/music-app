import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { ApiError } from "../../lib/auth";
import { palette } from "../../lib/palette";
import { searchArtists, searchTracks } from "../../lib/posts";

export interface FavoriteOption {
  id: string;
  name: string;
  detail?: string;
}

interface PickerProps {
  kind: "artist" | "track";
  token: string;
  selected: FavoriteOption[];
  onChange: (items: FavoriteOption[]) => void;
  disabled: boolean;
  onSessionExpired?: () => void;
}

export default function SpotifyFavoritePicker(props: PickerProps) {
  const { kind, selected, onChange, disabled } = props;

  return (
    <View style={styles.group}>
      <Text style={styles.label}>{kind === "artist" ? "Favori sanatçılar" : "Favori şarkılar"} · {selected.length}/5</Text>
      {selected.map(item => (
        <Pressable key={item.id} accessibilityRole="button"
          accessibilityLabel={`${item.name} seçimini kaldır`} disabled={disabled}
          onPress={() => onChange(selected.filter(option => option.id !== item.id))}
          style={styles.selected}>
          <Text style={styles.label} numberOfLines={1}>{item.name}</Text>
          <Text style={styles.copy}>Kaldır</Text>
        </Pressable>
      ))}
      {selected.length < 5 && <FavoriteSearch {...props} />}
    </View>
  );
}

function FavoriteSearch({ kind, token, selected, onChange, disabled, onSessionExpired }: PickerProps) {
  const [text, setText] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ query: string; options: FavoriteOption[]; error?: string } | null>(null);
  const query = text.trim();
  const canSearch = query.length >= 2 && !disabled;
  const current = result?.query === query ? result : null;
  const options = current?.options.filter(option => !selected.some(item => item.id === option.id)) ?? [];
  const isArtist = kind === "artist";

  useEffect(() => {
    if (!canSearch) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const options: FavoriteOption[] = kind === "artist"
          ? await searchArtists(token, query, controller.signal)
          : (await searchTracks(token, query, 0, controller.signal)).items.slice(0, 6).map(track => ({
            id: track.id,
            name: track.title,
            detail: track.artists.map(artist => artist.name).join(", "),
          }));
        if (!controller.signal.aborted) setResult({ query, options });
      } catch (error) {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && error.status === 401) onSessionExpired?.();
        else setResult({
          query,
          options: [],
          error: error instanceof Error ? error.message : "Spotify araması tamamlanamadı.",
        });
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [attempt, canSearch, kind, onSessionExpired, query, token]);

  return (
    <>
      <TextInput accessibilityLabel={isArtist ? "Spotify’da sanatçı ara" : "Spotify’da şarkı ara"}
        placeholder={isArtist ? "Örn. Ati" : "Şarkı adı yaz"}
        placeholderTextColor={palette.subtle} value={text} onChangeText={setText}
        editable={!disabled} maxLength={100} style={styles.input} />
      {canSearch && (!current
        ? <ActivityIndicator color={palette.mint} accessibilityLabel="Spotify önerileri aranıyor" />
        : current.error
          ? <Pressable accessibilityRole="button" onPress={() => {
            setResult(null);
            setAttempt(value => value + 1);
          }}>
            <Text style={styles.copy}>{current.error} Tekrar dene</Text>
          </Pressable>
          : options.length ? <View style={styles.suggestions}>
            {options.map(option => (
              <Pressable key={option.id} accessibilityRole="button"
                accessibilityLabel={`${option.name}${option.detail ? `, ${option.detail}` : ""} ekle`}
                onPress={() => {
                  onChange([...selected, option]);
                  setText("");
                  setResult(null);
                }} style={styles.option}>
                <Text style={styles.label}>{option.name}</Text>
                {!!option.detail && <Text style={styles.copy}>{option.detail}</Text>}
              </Pressable>
            ))}
          </View> : <Text style={styles.copy}>Eklenebilecek sonuç bulunamadı.</Text>)}
    </>
  );
}

const styles = StyleSheet.create({
  group: { gap: 7 },
  label: { color: palette.text, fontSize: 13, fontWeight: "600", flexShrink: 1 },
  copy: { color: palette.muted, fontSize: 12, lineHeight: 18 },
  input: { minHeight: 46, color: palette.text, backgroundColor: palette.surface, borderColor: palette.border, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12 },
  suggestions: { backgroundColor: palette.surface, borderColor: palette.border, borderWidth: 1, borderRadius: 12 },
  option: { minHeight: 44, justifyContent: "center", paddingHorizontal: 12, paddingVertical: 8 },
  selected: { minHeight: 44, backgroundColor: palette.surfaceAccent, borderRadius: 10, paddingHorizontal: 12, alignItems: "center", flexDirection: "row", justifyContent: "space-between", gap: 8 },
});
