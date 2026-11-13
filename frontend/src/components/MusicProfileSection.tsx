import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

import { ApiError } from "../lib/auth";
import { analyzeMusicProfile, getMusicProfile, musicGenres, type MusicProfile } from "../lib/musicProfile";
import { palette } from "../lib/palette";
import { getSpotifyStatus } from "../lib/spotify";

import SpotifyFavoritePicker, { type FavoriteOption } from "./spotify/SpotifyFavoritePicker";
import MusicFavorites from "./MusicFavorites";

export function MusicProfileScores({ profile }: { profile: MusicProfile }) {
  return (
    <View style={styles.card}>
      {(Object.keys(musicGenres) as (keyof typeof musicGenres)[]).map(genre => (
        <View key={genre} style={styles.row}>
          <Text style={styles.genre}>{musicGenres[genre]}</Text>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${profile.scores[genre] * 10}%` }]} />
          </View>
          <Text style={styles.score}>{profile.scores[genre]}/10</Text>
        </View>
      ))}
      <Text style={styles.copy}>{profile.comment}</Text>
      <MusicFavorites artists={profile.favorite_artists ?? []} tracks={profile.favorite_tracks ?? []} />
    </View>
  );
}

export default function MusicProfileSection({ token, onSessionExpired }: {
  token?: string;
  onSessionExpired?: () => void;
}) {
  const [profile, setProfile] = useState<MusicProfile | null>(null);
  const [loading, setLoading] = useState(!!token);
  const [busy, setBusy] = useState(false);
  const [manual, setManual] = useState(false);
  const [artists, setArtists] = useState<FavoriteOption[]>([]);
  const [songs, setSongs] = useState<FavoriteOption[]>([]);
  const [message, setMessage] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const lifetime = useRef<AbortController | null>(null);
  const activeAnalysis = useRef(false);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    lifetime.current = controller;
    getMusicProfile(token, controller.signal)
      .then(result => {
        if (!controller.signal.aborted) setProfile(result);
      })
      .catch(error => {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && error.status === 401) onSessionExpired?.();
        else setMessage(error instanceof Error ? error.message : "Müzik profili yüklenemedi.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [token, onSessionExpired, loadAttempt]);

  const analyze = async (useManual: boolean) => {
    const signal = lifetime.current?.signal;
    if (!token || !signal || signal.aborted || activeAnalysis.current) return;

    const favorite_artist_ids = artists.map(item => item.id);
    const favorite_track_ids = songs.map(item => item.id);
    if (useManual && (artists.length < 3 || songs.length < 3)) {
      setMessage("Spotify önerilerinden en az 3 sanatçı ve 3 şarkı seç.");
      return;
    }

    activeAnalysis.current = true;
    setBusy(true);
    setMessage("");
    try {
      if (!useManual) {
        const spotify = await getSpotifyStatus(token, signal);
        if (signal.aborted) return;
        if (!spotify.connected) {
          setManual(true);
          return;
        }
      }

      const result = await analyzeMusicProfile(
        token,
        useManual ? { source: "manual", favorite_artist_ids, favorite_track_ids } : { source: "spotify" },
        signal,
      );
      if (signal.aborted) return;
      if (result.status === "needs_more_info") {
        setManual(true);
        setMessage(result.question);
        return;
      }
      setProfile(result);
      setManual(false);
      setMessage("Müzik profilin güncellendi.");
    } catch (error) {
      if (signal.aborted) return;
      if (error instanceof ApiError && error.status === 401) onSessionExpired?.();
      else {
        if (!useManual && error instanceof ApiError && error.status === 409) setManual(true);
        setMessage(error instanceof Error ? error.message : "Analiz tamamlanamadı.");
      }
    } finally {
      activeAnalysis.current = false;
      if (!signal.aborted) setBusy(false);
    }
  };

  return (
    <View style={styles.section}>
      <Text style={styles.heading}>Müzik DNA’sı</Text>
      {loading && <ActivityIndicator color={palette.mint} accessibilityLabel="Müzik profili yükleniyor" />}
      {!!message && <View style={styles.feedback}>
        <Text accessibilityRole="alert" style={styles.copy}>{message}</Text>
      </View>}
      {profile && <MusicProfileScores profile={profile} />}
      {!token && <Text style={styles.copy}>Müzik profilini oluşturmak için giriş yap.</Text>}
      {!!token && !loading && <>
        <Text style={styles.copy}>
          {manual
            ? "Spotify’da ara ve önerilerden 3–5 sanatçı ile 3–5 şarkı seç."
            : "Spotify hesabın bağlıysa yaklaşık son 6 ayın en fazla 10 sanatçı ve 10 şarkı adı OpenAI’a gönderilir. Dilersen favorilerini arayarak seçebilirsin."}
        </Text>
        {manual && <>
          <SpotifyFavoritePicker kind="artist" token={token} selected={artists}
            onChange={setArtists} disabled={busy} onSessionExpired={onSessionExpired} />
          <SpotifyFavoritePicker kind="track" token={token} selected={songs}
            onChange={setSongs} disabled={busy} onSessionExpired={onSessionExpired} />
          <Text style={styles.copy}>Analiz için seçtiğin adlar OpenAI’a gönderilir.</Text>
        </>}
        <Pressable accessibilityRole="button" disabled={busy}
          accessibilityState={{ disabled: busy, busy }}
          style={[styles.button, busy && styles.disabled]}
          onPress={() => { void analyze(manual); }}>
          <Text style={styles.buttonText}>
            {busy ? "Analiz hazırlanıyor…" : manual ? "Favorilerimi analiz et"
              : profile ? "Müzik profilimi güncelle" : "Müzik profilimi oluştur"}
          </Text>
        </Pressable>
        {!busy && <Pressable accessibilityRole="button" style={styles.secondary}
          onPress={() => { setManual(!manual); setMessage(""); }}>
          <Text style={styles.copy}>{manual ? "Geri dön" : "Favorilerimi seçeyim"}</Text>
        </Pressable>}
      </>}
      {!!message && !!token && !loading && !busy && <Pressable accessibilityRole="button"
        style={styles.secondary} onPress={() => {
          setMessage("");
          setLoading(true);
          setLoadAttempt(attempt => attempt + 1);
        }}>
        <Text style={styles.copy}>Kayıtlı profili yenile</Text>
      </Pressable>}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 24, gap: 12 },
  heading: { color: palette.text, fontSize: 16, fontWeight: "700" },
  card: { backgroundColor: palette.surface, padding: 16, borderRadius: 18, gap: 12 },
  feedback: { backgroundColor: palette.surfaceAccent, padding: 12, borderRadius: 12 },
  copy: { color: palette.muted, fontSize: 13, lineHeight: 20 },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  genre: { color: palette.muted, width: 100, fontSize: 12 },
  track: { flex: 1, height: 6, borderRadius: 4, backgroundColor: palette.surfaceAccent, overflow: "hidden" },
  fill: { height: "100%", backgroundColor: palette.mint },
  score: { color: palette.text, width: 40, textAlign: "right", fontSize: 12 },
  button: { minHeight: 46, justifyContent: "center", alignItems: "center", padding: 10, borderRadius: 12, backgroundColor: palette.accent },
  buttonText: { color: palette.charcoal, fontWeight: "700" },
  secondary: { minHeight: 44, justifyContent: "center", alignItems: "center" },
  disabled: { opacity: 0.6 },
});
