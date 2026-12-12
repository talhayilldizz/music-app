import { Ionicons } from "@react-native-vector-icons/ionicons";
import { LinearGradient } from "expo-linear-gradient";
import { useState } from "react";
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { useSpotifyConnection } from "../../hooks/useSpotifyConnection";
import { palette } from "../../lib/palette";

export default function SpotifyConnectionCard({ token, onSessionExpired, onConnected }: {
  token?: string;
  onSessionExpired?: () => void;
  onConnected?: () => void;
}) {
  const spotify = useSpotifyConnection(token, onSessionExpired, onConnected);
  const [confirming, setConfirming] = useState(false);
  const connected = spotify.connection?.connected === true;
  const busy = spotify.action !== null;
  const disabled = !token || !spotify.connection || busy || spotify.checking;
  const pending = !!spotify.pendingUntil && !connected;
  const label = spotify.action === "connect" ? "Açılıyor…"
    : spotify.action === "disconnect" ? "Kaldırılıyor…"
    : connected ? "Bağlantıyı kaldır"
    : pending ? "Yeniden bağlan" : "Spotify ile bağlan";
  const connectionDate = spotify.connection?.connected_at
    ? new Date(spotify.connection.connected_at) : null;
  const dateLabel = connectionDate && Number.isFinite(connectionDate.getTime())
    ? connectionDate.toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" })
    : null;
  const stateLabel = !token ? "Giriş gerekli"
    : spotify.checking ? "Kontrol ediliyor"
    : spotify.error && !spotify.connection ? "Durum alınamadı"
    : connected ? "Hesap bağlı"
    : pending ? "Onay bekleniyor" : "Bağlı değil";

  return (
    <LinearGradient
      colors={connected ? ["#195044", "#22443F", palette.surface] : ["#2A3A55", palette.surface, palette.surface]}
      start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
      style={[styles.card, connected && styles.connectedCard]}
    >
      <View style={styles.header}>
        <View style={styles.brand}>
          <View style={styles.logoFrame}>
            <Image source={require("../../../assets/spotify_logo.png")}
              style={styles.logo} resizeMode="contain" accessibilityLabel="Spotify" />
          </View>
          <View style={styles.brandCopy}>
            <Text style={styles.brandName}>Spotify</Text>
            <Text style={styles.eyebrow}>MÜZİK HESABIN</Text>
          </View>
        </View>
        {!!token && <Pressable accessibilityRole="button"
          accessibilityLabel="Spotify bağlantı durumunu yenile"
          accessibilityState={{ disabled: busy || spotify.checking, busy: spotify.checking }}
          disabled={busy || spotify.checking}
          style={({ pressed }) => [styles.refreshButton, (busy || spotify.checking) && styles.disabled, pressed && styles.pressed]}
          onPress={() => { void spotify.refresh(); }}>
          {spotify.checking ? <ActivityIndicator size="small" color={palette.mint} />
            : <Ionicons name="refresh-outline" size={18} color={palette.mint} />}
        </Pressable>}
      </View>

      <View style={styles.copy}>
        <View style={[styles.badge, connected && styles.connectedBadge]}>
          <View style={[styles.dot, connected && styles.connectedDot, pending && styles.pendingDot]} />
          <Text accessibilityLiveRegion="polite" style={[styles.badgeText, connected && styles.connectedBadgeText]}>{stateLabel}</Text>
        </View>
        <Text style={styles.title}>{connected ? "Senin hesabın, senin ritmin." : pending ? "Son bir adım kaldı." : "Müziğini yanında getir."}</Text>
        <Text style={styles.description}>
          {!token ? "Spotify hesabını bağlamak için uygulamaya giriş yap."
            : connected ? "Spotify hesabınla bağlantın hazır. Hesabını buradan yönetebilirsin."
            : pending ? "Spotify’da izni tamamlayıp buraya dön. Bağlantın otomatik kontrol edilecek."
            : "En çok dinlediğin şarkı ve sanatçılara erişmek için hesabını bağla."}
        </Text>
      </View>

      {connected && <View style={styles.accountDetail}>
        <View style={styles.accountIcon}>
          <Ionicons name="checkmark-done-outline" size={20} color={palette.mint} />
        </View>
        <View style={styles.detailCopy}>
          <Text style={styles.detailTitle}>Hesabın eşleştirildi</Text>
          <Text style={styles.detailText}>{dateLabel ? `${dateLabel} tarihinde bağlandı` : "Spotify bağlantısı etkin"}</Text>
        </View>
        <Ionicons name="shield-checkmark-outline" size={18} color={palette.muted} />
      </View>}

      {connected && !spotify.connection?.spotify_profile_url && <View style={styles.feedback}>
        <View style={styles.detailCopy}>
          <Text style={styles.description}>{spotify.pendingUntil
            ? "Spotify’daki izni tamamla. Profil bağlantın burada güncellenecek."
            : "Spotify profilinin diğer kullanıcılara açılabilmesi için bağlantını bir kez güncelle."}</Text>
          <Pressable accessibilityRole="button" disabled={disabled}
            accessibilityState={{ disabled, busy }}
            style={({ pressed }) => [styles.button, styles.secondary, disabled && styles.disabled, pressed && styles.pressed]}
            onPress={() => { void spotify.connect(); }}>
            <Text style={styles.secondaryText}>{spotify.action === "connect" ? "Açılıyor…" : "Profil bağlantısını güncelle"}</Text>
          </Pressable>
        </View>
      </View>}

      {!!spotify.error && <View style={[styles.feedback, styles.errorFeedback]}>
        <Ionicons name="alert-circle-outline" size={18} color={palette.error} />
        <Text accessibilityRole="alert" style={styles.error}>{spotify.error}</Text>
      </View>}
      {!!spotify.notice && <View style={styles.feedback}>
        <Ionicons name="information-circle-outline" size={18} color={palette.mint} />
        <Text accessibilityLiveRegion="polite" style={styles.notice}>{spotify.notice}</Text>
      </View>}

      {confirming && connected ? <View style={styles.confirm}>
        <Text style={styles.confirmTitle}>Bağlantı kaldırılsın mı?</Text>
        <Text style={styles.description}>Spotify hesabın uygulamadan ayrılacak. İstediğinde tekrar bağlayabilirsin.</Text>
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" disabled={busy} accessibilityState={{ disabled: busy }}
            style={[styles.button, styles.secondary, busy && styles.disabled]} onPress={() => setConfirming(false)}>
            <Text style={styles.secondaryText}>Vazgeç</Text>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={busy} accessibilityState={{ disabled: busy, busy }}
            style={[styles.button, styles.removeButton, busy && styles.disabled]}
            onPress={() => { setConfirming(false); void spotify.disconnect(); }}>
            <Text style={styles.removeText}>Evet, kaldır</Text>
          </Pressable>
        </View>
      </View> : <View style={styles.footer}>
        <Pressable accessibilityRole="button" accessibilityLabel={label}
          accessibilityState={{ disabled, busy }} disabled={disabled}
          style={({ pressed }) => [styles.button, connected ? styles.disconnectButton : styles.connectButton, disabled && styles.disabled, pressed && styles.pressed]}
          onPress={() => {
            if (connected) setConfirming(true);
            else { setConfirming(false); void spotify.connect(); }
          }}>
          {busy ? <ActivityIndicator size="small" color={connected ? palette.muted : palette.charcoal} />
            : <Ionicons name={connected ? "unlink-outline" : "link-outline"} size={18} color={connected ? palette.muted : palette.charcoal} />}
          <Text style={connected ? styles.secondaryText : styles.buttonText}>{label}</Text>
          {!connected && !busy && <Ionicons name="arrow-forward" size={17} color={palette.charcoal} />}
        </Pressable>
        {!connected && <Text style={styles.footnote}>Bağlantını istediğin zaman kaldırabilirsin.</Text>}
      </View>}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: 16, padding: 20, borderRadius: 24, gap: 20, borderWidth: 1, borderColor: palette.border, overflow: "hidden" },
  connectedCard: { borderColor: "#3E997D" },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  brand: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
  logoFrame: { width: 48, height: 48, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  // Kaynak PNG'nin kendi boşluğunu hesaba katar; logo oranını korur.
  logo: { width: 94, height: 94 },
  brandCopy: { gap: 3, flexShrink: 1 },
  brandName: { color: palette.text, fontSize: 20, fontWeight: "700", letterSpacing: -0.5 },
  eyebrow: { color: palette.subtle, fontSize: 9, fontWeight: "600", letterSpacing: 1.8 },
  refreshButton: { width: 42, height: 42, borderRadius: 14, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: palette.border, backgroundColor: "#FFFFFF0A" },
  copy: { gap: 10 },
  title: { color: palette.text, fontSize: 22, lineHeight: 29, fontWeight: "700", letterSpacing: -0.5 },
  description: { color: palette.muted, fontSize: 13, lineHeight: 21, flexShrink: 1 },
  badge: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20, backgroundColor: "#FFFFFF08" },
  connectedBadge: { backgroundColor: "#1ED76014" },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: palette.subtle },
  connectedDot: { backgroundColor: "#1ED760" },
  pendingDot: { backgroundColor: palette.accent },
  badgeText: { color: palette.muted, fontSize: 11, fontWeight: "600" },
  connectedBadgeText: { color: "#93E7AF" },
  accountDetail: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 16, backgroundColor: "#FFFFFF05", borderWidth: 1, borderColor: "#FFFFFF0D" },
  accountIcon: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "#72E9C121" },
  detailCopy: { flex: 1, gap: 4 },
  detailTitle: { color: palette.text, fontSize: 12, fontWeight: "600" },
  detailText: { color: palette.subtle, fontSize: 11, lineHeight: 17 },
  footer: { gap: 10 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  button: { minHeight: 48, paddingHorizontal: 16, paddingVertical: 13, borderRadius: 14, flexDirection: "row", gap: 9, alignItems: "center", justifyContent: "center" },
  connectButton: { backgroundColor: "#1ED760" },
  disconnectButton: { borderWidth: 1, borderColor: palette.border, backgroundColor: "#FFFFFF08" },
  buttonText: { color: palette.charcoal, fontSize: 13, fontWeight: "700" },
  secondary: { backgroundColor: "transparent", borderWidth: 1, borderColor: palette.border },
  secondaryText: { color: palette.muted, fontSize: 12, fontWeight: "600" },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.75 },
  footnote: { color: palette.subtle, fontSize: 10, lineHeight: 16, textAlign: "center" },
  feedback: { flexDirection: "row", alignItems: "flex-start", gap: 8, padding: 12, borderRadius: 12, backgroundColor: "#72E9C117" },
  errorFeedback: { backgroundColor: "#FFACA10A" },
  error: { color: palette.error, fontSize: 12, lineHeight: 19, flex: 1 },
  notice: { color: palette.mint, fontSize: 12, lineHeight: 19, flex: 1 },
  confirm: { gap: 12, borderTopWidth: 1, borderTopColor: "#FFFFFF0D", paddingTop: 16 },
  confirmTitle: { color: palette.text, fontSize: 14, fontWeight: "600" },
  removeButton: { backgroundColor: "#FFACA114", borderWidth: 1, borderColor: "#FFACA133" },
  removeText: { color: palette.error, fontSize: 12, fontWeight: "700" },
});
