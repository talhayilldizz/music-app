import { Ionicons } from "@react-native-vector-icons/ionicons";
import { LinearGradient } from "expo-linear-gradient";
import { useState } from "react";
import { Image, Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { palette } from "../../lib/palette";
import { getSpotifyProfileUrl } from "../../lib/spotifyLinks";

export default function PublicSpotifyCard({ connected, profileUrl, username }: {
  connected: boolean;
  profileUrl: string | null;
  username: string;
}) {
  const [error, setError] = useState("");
  const url = connected ? getSpotifyProfileUrl(profileUrl) : null;
  const openProfile = async () => {
    if (!url) return;
    setError("");
    try {
      await Linking.openURL(url);
    } catch {
      setError("Spotify profili açılamadı. Tekrar deneyebilirsin.");
    }
  };

  return (
    <LinearGradient colors={connected ? ["#195044", palette.surface] : ["#2A3A55", palette.surface]}
      start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.card}>
      <View style={styles.header}>
        <View style={[styles.logoFrame, !connected && styles.muted]}>
          <Image source={require("../../../assets/spotify_logo.png")} style={styles.logo}
            resizeMode="contain" accessibilityLabel="Spotify" />
        </View>
        <View style={styles.copy}>
          <Text style={styles.title}>Spotify</Text>
          <View style={styles.status}>
            <View style={[styles.dot, connected && styles.connectedDot]} />
            <Text style={[styles.statusText, connected && styles.connectedText]}>
              {connected ? "Hesap bağlı" : "Bağlı değil"}
            </Text>
          </View>
        </View>
        {connected && <Ionicons name="checkmark-circle-outline" size={23} color={palette.mint} />}
      </View>
      <Text style={styles.description}>
        {connected ? `${username} Spotify hesabını bağladı.` : "Bu kullanıcı henüz Spotify hesabını bağlamadı."}
      </Text>
      {url ? <Pressable accessibilityRole="link" accessibilityLabel={`${username} adlı kullanıcının Spotify profilini aç`}
        onPress={() => { void openProfile(); }}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
        <Text style={styles.buttonText}>Spotify’da aç</Text>
        <Ionicons name="open-outline" size={17} color={palette.charcoal} />
      </Pressable> : connected && <Text style={styles.unavailable}>Spotify profil bağlantısı henüz eklenmemiş.</Text>}
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: 16, padding: 20, borderRadius: 24, gap: 14, borderWidth: 1, borderColor: palette.border },
  header: { flexDirection: "row", alignItems: "center", gap: 10 },
  logoFrame: { width: 48, height: 48, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  logo: { width: 94, height: 94 },
  muted: { opacity: 0.45 },
  copy: { flex: 1, gap: 7 },
  title: { color: palette.text, fontSize: 19, fontWeight: "700", letterSpacing: -0.4 },
  status: { flexDirection: "row", alignItems: "center", gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: palette.subtle },
  connectedDot: { backgroundColor: "#1ED760" },
  statusText: { color: palette.subtle, fontSize: 11 },
  connectedText: { color: "#93E7AF" },
  description: { color: palette.muted, fontSize: 13, lineHeight: 21 },
  button: { minHeight: 46, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 14, backgroundColor: "#1ED760", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9 },
  buttonText: { color: palette.charcoal, fontSize: 13, fontWeight: "700" },
  pressed: { opacity: 0.75 },
  unavailable: { color: palette.subtle, fontSize: 11, lineHeight: 18 },
  error: { color: palette.error, fontSize: 12, lineHeight: 19 },
});
