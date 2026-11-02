import { StyleSheet, Text, View } from "react-native";
import { palette } from "../lib/palette";

export default function ComingSoonScreen({ title }: { title: string }) {
  return (
    <View style={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>{title}</Text>
      <Text style={styles.description}>Yakında burada.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: palette.charcoal, padding: 24 },
  title: { color: palette.text, fontSize: 26, fontWeight: "700" },
  description: { color: palette.muted, fontSize: 14, marginTop: 10 },
});
