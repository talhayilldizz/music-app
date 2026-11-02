import { Image, StyleSheet, View } from "react-native";

export default function BrandLogo({ compact = false }: { compact?: boolean }) {
  return (
    <View style={[styles.container, compact && styles.compact]}>
      <Image
        source={require("../../assets/logo2.png")}
        style={styles.image}
        resizeMode="contain"
        accessibilityLabel="Ritim Arkadaşı logosu"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
    maxWidth: 290,
    aspectRatio: 3,
  },
  compact: { maxWidth: 210 },
  image: { width: "100%", height: "100%" },
});
