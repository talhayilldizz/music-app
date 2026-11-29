import { useState } from "react";
import {
  Image,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { palette } from "../../lib/palette";
import type { CatalogTrack } from "../../lib/posts";

export default function TrackCard({
  track,
  onSelect,
  showSource = true,
  compact = false,
}: {
  track: CatalogTrack;
  onSelect?: () => void;
  showSource?: boolean;
  compact?: boolean;
}) {
  const coverStyle = [styles.cover, compact && styles.compactCover];
  const content = (
    <>
      {track.cover_image_url ? (
        <Image
          source={{ uri: track.cover_image_url }}
          style={coverStyle}
          accessibilityLabel={`${track.album_name ?? track.title} albüm kapağı`}
          resizeMode="contain"
        />
      ) : (
        <View style={[coverStyle, styles.placeholder]}>
          <Ionicons name="musical-note" size={26} color={palette.mint} />
        </View>
      )}
      <View style={styles.copy}>
        <Text style={styles.title} numberOfLines={compact ? 1 : undefined}>{track.title}</Text>
        <Text style={styles.detail} numberOfLines={compact ? 1 : undefined}>
          {track.artists.map((artist) => artist.name).join(", ") ||
            "Sanatçı bilgisi yok"}
        </Text>
        {!!track.album_name && (!compact || track.album_name !== track.title) && (
          <Text style={styles.detail} numberOfLines={compact ? 1 : undefined}>{track.album_name}</Text>
        )}
      </View>
      {!!onSelect && (
        <Ionicons name="add-circle-outline" size={24} color={palette.accent} />
      )}
    </>
  );
  return (
    <View style={styles.container}>
      {onSelect ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${track.title} şarkısını seç`}
          onPress={onSelect}
          style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
        >
          {content}
        </Pressable>
      ) : (
        <View style={styles.row}>{content}</View>
      )}
      {showSource && <TrackSourceLink trackId={track.id} />}
    </View>
  );
}

export function TrackSourceLink({ trackId, compact = false }: { trackId: string; compact?: boolean }) {
  const [error, setError] = useState("");

  async function open() {
    try {
      await Linking.openURL(`https://open.spotify.com/track/${encodeURIComponent(trackId)}`);
    } catch {
      setError("Spotify açılamadı. Tekrar dene.");
    }
  }

  return (
    <>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel="Spotify’da aç"
        onPress={() => {
          void open();
        }}
        style={({ pressed }) => [styles.source, compact && styles.compactSource, pressed && styles.pressed]}
      >
        <Image
          source={require("../../../assets/spotify_logo.png")}
          resizeMode="contain"
          style={[styles.logo, compact && styles.compactLogo]}
          accessibilityLabel="Spotify"
        />
        <Text style={styles.link}>{compact ? "Spotify" : "Spotify’da aç"}</Text>
        <Ionicons name="open-outline" size={14} color={palette.mint} />
      </Pressable>
      {!!error && (
        <Text accessibilityRole="alert" style={{ color: palette.error }}>
          {error}
        </Text>
      )}
    </>
  );
}
const styles = StyleSheet.create({
  container: { gap: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: 14 },
  cover: { width: 72, height: 72 },
  compactCover: { width: 54, height: 54, borderRadius: 8 },
  placeholder: {
    backgroundColor: palette.surfaceAccent,
    alignItems: "center",
    justifyContent: "center",
  },
  copy: { flex: 1, minWidth: 0, gap: 4 },
  title: { color: palette.text, fontSize: 16, fontWeight: "700" },
  detail: { color: palette.muted, fontSize: 12, lineHeight: 18 },
  source: {
    minHeight: 36,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    alignSelf: "flex-start",
  },
  compactSource: { minHeight: 44, gap: 5, alignSelf: "flex-end", paddingHorizontal: 8 },
  pressed: { opacity: 0.6 },
  logo: { width: 30, height: 30 },
  compactLogo: { width: 25, height: 25 },
  link: { color: palette.mint, fontSize: 12, fontWeight: "600" },
});
