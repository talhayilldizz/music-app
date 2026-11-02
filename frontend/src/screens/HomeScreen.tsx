import BrandLogo from "../components/BrandLogo";
import { StyleSheet, Text, View } from "react-native";
import { palette } from "../lib/palette";

export default function HomeScreen() {
  return (
    <View style={styles.container}>
      <BrandLogo />
      <Text accessibilityRole="header" style={styles.title}>Music App</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: palette.charcoal, padding: 24, gap: 20 },
  title: { color: palette.text, fontSize: 32, fontWeight: "700", letterSpacing: -1 },
});
