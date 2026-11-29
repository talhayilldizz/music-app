import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useContext, useState } from "react";
import { Image, Linking, Pressable, StyleSheet, Text, View } from "react-native";

import type { MusicProfile } from "../lib/musicProfile";
import { palette } from "../lib/palette";
import { TabSwipeContext } from "../lib/TabSwipeContext";

interface FavoriteItem {
  id: string;
  title: string;
  subtitle?: string;
  image?: string | null;
}

function FavoriteList({ title, kind, items, onOpen }: {
  title: string;
  kind: "artist" | "track";
  items: FavoriteItem[];
  onOpen: (url: string) => void;
}) {
  if (!items.length) return null;

  const artist = kind === "artist";

  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.heading}>{title}</Text>
      {items.map((item, index) => (
        <Pressable
          key={item.id}
          accessibilityRole="link"
          accessibilityLabel={`${item.title}, Spotify’da aç`}
          onPress={() => onOpen(`https://open.spotify.com/${kind}/${encodeURIComponent(item.id)}`)}
          style={({ pressed }) => [styles.row, index > 0 && styles.divider, pressed && styles.pressed]}
        >
          {item.image ? (
            <Image source={{ uri: item.image }} style={styles.artwork} />
          ) : (
            <View style={[styles.artwork, styles.placeholder, artist && styles.artistAvatar]}>
              {artist ? (
                <Text style={styles.initial}>{item.title.trim().charAt(0).toLocaleUpperCase("tr-TR")}</Text>
              ) : <Ionicons name="musical-note-outline" size={18} color={palette.mint} />}
            </View>
          )}
          <View style={styles.copy}>
            <Text numberOfLines={2} style={styles.title}>{item.title}</Text>
            {!!item.subtitle && <Text numberOfLines={1} style={styles.subtitle}>{item.subtitle}</Text>}
          </View>
          <View style={styles.spotifyIcon}>
            <Image source={require("../../assets/spotify_logo.png")} style={styles.spotifyLogo} resizeMode="contain" />
          </View>
        </Pressable>
      ))}
    </View>
  );
}

export default function MusicFavorites({ artists, tracks }: {
  artists: MusicProfile["favorite_artists"];
  tracks: MusicProfile["favorite_tracks"];
}) {
  const [error, setError] = useState("");
  const blockTabSwipe = useContext(TabSwipeContext);

  async function open(url: string) {
    setError("");
    try {
      await Linking.openURL(url);
    } catch {
      setError("Spotify açılamadı. Tekrar dene.");
    }
  }

  if (!artists.length && !tracks.length) return null;

  return (
    <View style={styles.favorites} onTouchStart={blockTabSwipe}>
      <View style={styles.groups}>
        <FavoriteList
          title="Favori sanatçılar"
          kind="artist"
          onOpen={open}
          items={artists.map(({ id, name }) => ({ id, title: name }))}
        />
        <FavoriteList
          title="Favori şarkılar"
          kind="track"
          onOpen={open}
          items={tracks.map(track => ({
            id: track.id,
            title: track.title,
            subtitle: track.artists.map(artist => artist.name).join(", "),
            image: track.cover_image_url,
          }))}
        />
      </View>
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  favorites: { gap: 8 },
  groups: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  section: {
    flexBasis: 240,
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 0,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 4,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 16,
    backgroundColor: palette.surface,
  },
  heading: { color: palette.text, fontSize: 15, fontWeight: "700", marginBottom: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 56, paddingVertical: 8 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.border },
  artwork: { width: 38, height: 38, borderRadius: 8 },
  placeholder: { backgroundColor: palette.surfaceAccent, alignItems: "center", justifyContent: "center" },
  artistAvatar: { borderRadius: 19 },
  initial: { color: palette.mint, fontSize: 15, fontWeight: "700" },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  title: { color: palette.text, fontSize: 13, fontWeight: "700", lineHeight: 18 },
  subtitle: { color: palette.muted, fontSize: 12, lineHeight: 16 },
  spotifyIcon: { width: 22, height: 22, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  spotifyLogo: { width: 31, height: 31 },
  pressed: { opacity: 0.6 },
  error: { color: palette.error, fontSize: 12, lineHeight: 18 },
});
