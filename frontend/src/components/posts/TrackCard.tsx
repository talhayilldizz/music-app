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
}: {
  track: CatalogTrack;
  onSelect?: () => void;
}) {
  const [error, setError] = useState("");
  const open = async () => {
    try {
      await Linking.openURL(
        `https://open.spotify.com/track/${encodeURIComponent(track.id)}`,
      );
    } catch {
      setError("Spotify açılamadı. Tekrar dene.");
    }
  };
  const content = (
    <>
      {track.cover_image_url ? (
        <Image
          source={{ uri: track.cover_image_url }}
          style={styles.cover}
          accessibilityLabel={`${track.album_name ?? track.title} albüm kapağı`}
          resizeMode="contain"
        />
      ) : (
        <View style={[styles.cover, styles.placeholder]}>
          <Ionicons name="musical-note" size={26} color={palette.mint} />
        </View>
      )}
      <View style={styles.copy}>
        <Text style={styles.title}>{track.title}</Text>
        <Text style={styles.detail}>
          {track.artists.map((artist) => artist.name).join(", ") ||
            "Sanatçı bilgisi yok"}
        </Text>
        {!!track.album_name && (
          <Text style={styles.detail}>{track.album_name}</Text>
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
      <Pressable
        accessibilityRole="link"
        onPress={() => {
          void open();
        }}
        style={styles.source}
      >
        <Image
          source={require("../../../assets/spotify_logo.png")}
          resizeMode="contain"
          style={styles.logo}
          accessibilityLabel="Spotify"
        />
        <Text style={styles.link}>Spotify’da aç</Text>
        <Ionicons name="open-outline" size={14} color={palette.mint} />
      </Pressable>
      {!!error && (
        <Text accessibilityRole="alert" style={{ color: palette.error }}>
          {error}
        </Text>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  container: { gap: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: 14 },
  cover: { width: 72, height: 72 },
  placeholder: {
    backgroundColor: palette.surfaceAccent,
    alignItems: "center",
    justifyContent: "center",
  },
  copy: { flex: 1, gap: 4 },
  title: { color: palette.text, fontSize: 16, fontWeight: "700" },
  detail: { color: palette.muted, fontSize: 12, lineHeight: 18 },
  source: {
    minHeight: 36,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    alignSelf: "flex-start",
  },
  logo: { width: 30, height: 30 },
  link: { color: palette.mint, fontSize: 12, fontWeight: "600" },
});
