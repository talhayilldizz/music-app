import { useEffect, useState } from "react";
import { StyleSheet, Text, TextInput } from "react-native";

import { ApiError } from "../../lib/auth";
import { palette } from "../../lib/palette";
import { searchTracks, type CatalogTrack } from "../../lib/posts";
import TrackCard from "../posts/TrackCard";
import { SocialStatus, socialStyles as s } from "../SocialUI";

export default function SongPicker({ token, onSelect, onSessionExpired }: {
  token: string;
  onSelect: (track: CatalogTrack) => void;
  onSessionExpired: () => void;
}) {
  const [text, setText] = useState("");
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<{ query: string; tracks: CatalogTrack[]; error?: string }>();
  const query = text.trim();
  const current = result?.query === query ? result : undefined;

  useEffect(() => {
    if (query.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const page = await searchTracks(token, query, 0, controller.signal);
        if (!controller.signal.aborted) setResult({ query, tracks: page.items });
      } catch (error) {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && error.status === 401) onSessionExpired();
        else setResult({ query, tracks: [], error: error instanceof Error ? error.message : "Arama yapılamadı." });
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, retry, token, onSessionExpired]);

  return (
    <>
      <TextInput
        accessibilityLabel="Spotify’da şarkı ara"
        placeholder="Şarkı veya sanatçı adı"
        placeholderTextColor={palette.subtle}
        style={styles.input}
        value={text}
        maxLength={100}
        onChangeText={(value) => {
          if (value.trim() !== query) setResult(undefined);
          setText(value);
        }}
      />
      {query.length >= 2 && (!current ? <SocialStatus loading /> : current.error ? (
        <SocialStatus error={current.error} retry={() => {
          setResult(undefined);
          setRetry((value) => value + 1);
        }} />
      ) : current.tracks.length > 0 ? current.tracks.map((track) => (
        <TrackCard key={track.id} compact track={track} showSource={false} onSelect={() => onSelect(track)} />
      )) : <Text style={s.muted}>Şarkı bulunamadı.</Text>)}
    </>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 46, paddingHorizontal: 12, borderRadius: 12,
    backgroundColor: palette.charcoal, color: palette.text,
    borderWidth: 1, borderColor: palette.border,
  },
});
