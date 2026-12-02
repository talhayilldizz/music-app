import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useState } from "react";
import { Image, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import type { ProfileBadge } from "../lib/follow";
import { palette } from "../lib/palette";

function BadgeImage({ url, size }: { url: string | null; size: number }) {
  const [failed, setFailed] = useState(false);
  return url && !failed ? (
    <Image source={{ uri: url }} style={{ width: size, height: size }} resizeMode="contain" onError={() => setFailed(true)} />
  ) : <Ionicons name="ribbon-outline" size={size} color={palette.mint} />;
}

export default function ProfileBadges({ badges = [] }: { badges?: ProfileBadge[] }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const earnedBadges = badges.filter(badge => badge.earned_at !== null);
  const selected = earnedBadges.find(badge => badge.id === selectedId);
  const close = () => setSelectedId(null);

  if (earnedBadges.length === 0) return null;

  return (
    <View style={styles.row}>
      {earnedBadges.map(badge => (
        <Pressable
          key={badge.id}
          accessibilityRole="button"
          accessibilityLabel={`${badge.name} rozetinin açıklamasını aç`}
          onPress={() => setSelectedId(badge.id)}
          style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
        >
          <View style={styles.medallion}>
            <BadgeImage key={badge.icon_url} url={badge.icon_url} size={34} />
          </View>
        </Pressable>
      ))}
      {selected && (
        <Modal visible transparent animationType="fade" onRequestClose={close}>
          <View style={styles.backdrop}>
            <View accessibilityViewIsModal style={styles.panel}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Rozet açıklamasını kapat"
                onPress={close}
                style={({ pressed }) => [styles.iconButton, styles.closeButton, pressed && styles.pressed]}
              >
                <Ionicons name="close" size={22} color={palette.muted} />
              </Pressable>
              <BadgeImage key={selected.icon_url} url={selected.icon_url} size={72} />
              <Text accessibilityRole="header" style={styles.name}>{selected.name}</Text>
              {!!selected.description && <Text style={styles.description}>{selected.description}</Text>}
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", maxWidth: "100%" },
  iconButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  medallion: { width: 38, height: 38, alignItems: "center", justifyContent: "center", borderRadius: 12, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.surfaceAccent },
  pressed: { opacity: 0.65 },
  backdrop: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: "rgba(0,0,0,0.65)" },
  panel: { width: "100%", maxWidth: 320, alignItems: "center", gap: 8, padding: 20, borderRadius: 18, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.surface },
  closeButton: { position: "absolute", top: 4, right: 4 },
  name: { color: palette.text, fontSize: 17, fontWeight: "700", textAlign: "center" },
  description: { color: palette.muted, fontSize: 14, lineHeight: 20, textAlign: "center" },
});
