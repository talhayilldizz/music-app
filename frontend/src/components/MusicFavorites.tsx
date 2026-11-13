import { Ionicons } from "@react-native-vector-icons/ionicons";
import { LinearGradient } from "expo-linear-gradient";
import { useContext, useRef, useState } from "react";
import { Image, Linking, Pressable, StyleSheet, Text, View } from "react-native";

import { palette } from "../lib/palette";
import type { MusicProfile } from "../lib/musicProfile";
import { TabSwipeContext } from "../lib/TabSwipeContext";
import FavoriteScrollView, { type FavoriteScrollHandle } from "./FavoriteScrollView";

interface FavoriteItem {
  id: string;
  title: string;
  subtitle: string;
  image?: string | null;
  url: string;
}

function FavoriteRail({ title, kind, items, onOpen }: {
  title: string;
  kind: "artist" | "track";
  items: FavoriteItem[];
  onOpen: (url: string) => void;
}) {
  const scroll = useRef<FavoriteScrollHandle>(null);
  const [offset, setOffset] = useState(0);
  const [viewport, setViewport] = useState(0);
  const artist = kind === "artist";
  const cardWidth = artist ? 158 : 196;
  const step = cardWidth + 12;
  const maxOffset = Math.max(0, items.length * cardWidth + (items.length - 1) * 12 - viewport);
  const previousDisabled = offset <= 1;
  const nextDisabled = viewport === 0 || offset >= maxOffset - 1;

  const move = (direction: number) => {
    scroll.current?.scrollTo(Math.max(0, Math.min(maxOffset, offset + direction * step)));
  };

  if (!items.length) return null;

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <Text style={styles.heading}>{title}</Text>
          <Text style={styles.hint}>{items.length} {artist ? "sanatçı" : "şarkı"} · Kaydırarak keşfet</Text>
        </View>
        <View style={styles.controls}>
          <Pressable accessibilityRole="button" accessibilityLabel={`${title}, önceki kart`}
            accessibilityState={{ disabled: previousDisabled }} disabled={previousDisabled}
            onPress={() => move(-1)}
            style={({ pressed }) => [styles.arrow, previousDisabled && styles.disabled, pressed && styles.pressed]}>
            <Ionicons name="chevron-back" size={17} color={palette.mint} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`${title}, sonraki kart`}
            accessibilityState={{ disabled: nextDisabled }} disabled={nextDisabled}
            onPress={() => move(1)}
            style={({ pressed }) => [styles.arrow, nextDisabled && styles.disabled, pressed && styles.pressed]}>
            <Ionicons name="chevron-forward" size={17} color={palette.mint} />
          </Pressable>
        </View>
      </View>
      <FavoriteScrollView ref={scroll} label={title} snapInterval={step}
        onWidthChange={setViewport} onOffsetChange={setOffset}>
        {items.map((item, index) => (
          <Pressable key={item.id} accessibilityRole="link"
            accessibilityLabel={`${index + 1}. ${item.title}, Spotify’da aç`}
            onPress={() => onOpen(item.url)}
            style={({ pressed }) => [styles.card, { width: cardWidth }, pressed && styles.pressed]}>
            <View style={styles.cardTop}>
              <Text style={styles.rank}>{String(index + 1).padStart(2, "0")}</Text>
              <Ionicons name={artist ? "person-outline" : "musical-note-outline"} size={14} color={palette.subtle} />
            </View>
            {artist ? <LinearGradient colors={["#4D6042", "#29352B", "#222A24"]}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.artistArt}>
              <View style={styles.outerRing} />
              <View style={styles.innerRing} />
              <View style={styles.initialsCircle}>
                <Text style={styles.initials}>{item.title.split(/\s+/).filter(Boolean).slice(0, 2)
                  .map(word => word[0]).join("").toLocaleUpperCase("tr-TR")}</Text>
              </View>
            </LinearGradient> : item.image ? <Image source={{ uri: item.image }} resizeMode="contain"
              style={styles.cover} accessibilityLabel={`${item.title} albüm kapağı`} />
              : <View style={[styles.cover, styles.emptyCover]}>
                <Ionicons name="musical-notes-outline" size={42} color={palette.mint} />
              </View>}
            <View style={[styles.cardCopy, artist && styles.artistCopy]}>
              <Text numberOfLines={2} style={[styles.title, artist && styles.artistTitle]}>{item.title}</Text>
              <Text numberOfLines={1} style={styles.subtitle}>{item.subtitle}</Text>
            </View>
            <View style={styles.source}>
              <View style={styles.spotifyFrame}>
                <Image source={require("../../assets/spotify_logo.png")} style={styles.spotifyLogo}
                  resizeMode="contain" accessibilityLabel="Spotify" />
              </View>
              <Text style={styles.sourceText}>Spotify’da aç</Text>
              <Ionicons name="open-outline" size={13} color={palette.mint} />
            </View>
          </Pressable>
        ))}
      </FavoriteScrollView>
    </View>
  );
}

export default function MusicFavorites({ artists, tracks }: {
  artists: MusicProfile["favorite_artists"];
  tracks: MusicProfile["favorite_tracks"];
}) {
  const [error, setError] = useState("");
  const blockTabSwipe = useContext(TabSwipeContext);
  const open = async (url: string) => {
    setError("");
    try {
      await Linking.openURL(url);
    } catch {
      setError("Spotify açılamadı. Tekrar dene.");
    }
  };

  if (!artists.length && !tracks.length) return null;

  return (
    <View style={styles.favorites} onTouchStart={blockTabSwipe}>
      <FavoriteRail title="Favori sanatçılar" kind="artist" onOpen={url => { void open(url); }}
        items={artists.map(artist => ({
          id: artist.id, title: artist.name, subtitle: "Sanatçı",
          url: `https://open.spotify.com/artist/${encodeURIComponent(artist.id)}`,
        }))} />
      <FavoriteRail title="Favori şarkılar" kind="track" onOpen={url => { void open(url); }}
        items={tracks.map(track => ({
          id: track.id, title: track.title,
          subtitle: track.artists.map(artist => artist.name).join(", "),
          image: track.cover_image_url,
          url: `https://open.spotify.com/track/${encodeURIComponent(track.id)}`,
        }))} />
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  favorites: { paddingTop: 20, borderTopWidth: 1, borderTopColor: palette.border, gap: 24 },
  section: { gap: 12 },
  header: { flexDirection: "row", alignItems: "center", gap: 8 },
  headerCopy: { flex: 1, gap: 5 },
  heading: { color: palette.text, fontSize: 14, fontWeight: "700" },
  hint: { color: palette.subtle, fontSize: 10, lineHeight: 15 },
  controls: { flexDirection: "row", gap: 4 },
  arrow: { width: 44, height: 44, borderRadius: 14, borderWidth: 1, borderColor: palette.border, alignItems: "center", justifyContent: "center" },
  disabled: { opacity: 0.3 },
  pressed: { opacity: 0.65 },
  card: { padding: 12, borderRadius: 18, backgroundColor: "#2A3027", borderWidth: 1, borderColor: "#414A3B", gap: 12 },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  rank: { color: palette.subtle, fontSize: 10, fontWeight: "600", letterSpacing: 2 },
  artistArt: { width: 108, height: 108, borderRadius: 54, alignSelf: "center", alignItems: "center", justifyContent: "center", marginVertical: 4 },
  outerRing: { position: "absolute", width: 94, height: 94, borderRadius: 47, borderWidth: 1, borderColor: "#C6D6BA22" },
  innerRing: { position: "absolute", width: 80, height: 80, borderRadius: 40, borderWidth: 1, borderColor: "#C6D6BA18" },
  initialsCircle: { width: 60, height: 60, borderRadius: 30, alignItems: "center", justifyContent: "center", backgroundColor: "#C6D6BA17" },
  initials: { color: palette.mint, fontSize: 26, fontWeight: "600", letterSpacing: 1 },
  cover: { width: "100%", aspectRatio: 1 },
  emptyCover: { backgroundColor: palette.surfaceAccent, alignItems: "center", justifyContent: "center" },
  cardCopy: { gap: 4, flex: 1 },
  artistCopy: { alignItems: "center" },
  title: { color: palette.text, fontSize: 13, fontWeight: "700", lineHeight: 19, minHeight: 38 },
  artistTitle: { textAlign: "center" },
  subtitle: { color: palette.muted, fontSize: 11, lineHeight: 17 },
  source: { paddingTop: 10, borderTopWidth: 1, borderTopColor: "#C6D6BA17", flexDirection: "row", alignItems: "center", gap: 6 },
  spotifyFrame: { width: 16, height: 16, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  spotifyLogo: { width: 32, height: 32 },
  sourceText: { color: palette.mint, fontSize: 10, flex: 1 },
  error: { color: palette.error, fontSize: 12, lineHeight: 18 },
});
