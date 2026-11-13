import { useEffect, useState } from "react";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { palette } from "../lib/palette";

export type MainTab = "home" | "discover" | "share" | "notifications" | "profile";

export const mainTabs = [
  { key: "home", label: "Ana Sayfa", icon: "home-outline", activeIcon: "home" },
  { key: "discover", label: "Keşfet", icon: "compass-outline", activeIcon: "compass" },
  { key: "share", label: "Paylaş", icon: "add", activeIcon: "add" },
  { key: "notifications", label: "Bildirimler", icon: "notifications-outline", activeIcon: "notifications" },
  { key: "profile", label: "Profil", icon: "person-outline", activeIcon: "person" },
] as const;

export default function BottomNav({ activeTab, onSelect, unreadCount }: {
  activeTab: MainTab;
  unreadCount: number;
  onSelect: (tab: MainTab) => void;
}) {
  const selectedIndex = mainTabs.findIndex((tab) => tab.key === activeTab);
  const [position] = useState(() => new Animated.Value(selectedIndex));
  const [barWidth, setBarWidth] = useState(0);
  const slotWidth = Math.max(0, barWidth - 12) / mainTabs.length;

  useEffect(() => {
    const animation = Animated.spring(position, {
      toValue: selectedIndex,
      damping: 22,
      stiffness: 220,
      mass: 0.8,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [position, selectedIndex]);

  return (
    <View style={styles.bar}>
      <View
        style={styles.items}
        onLayout={({ nativeEvent }) => setBarWidth(nativeEvent.layout.width)}
      >
        {barWidth > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.indicator,
              {
                transform: [{
                  translateX: position.interpolate({
                    inputRange: [0, mainTabs.length - 1],
                    outputRange: [6 + slotWidth / 2 - 14, 6 + slotWidth * (mainTabs.length - 0.5) - 14],
                  }),
                }],
              },
            ]}
          />
        )}
        {mainTabs.map((tab) => (
          <NavItem
            key={tab.key}
            tab={tab}
            selected={activeTab === tab.key}
            count={tab.key === "notifications" ? unreadCount : 0}
            onSelect={onSelect}
          />
        ))}
      </View>
    </View>
  );
}

function NavItem({ tab, selected, count, onSelect }: {
  tab: (typeof mainTabs)[number];
  selected: boolean;
  count: number;
  onSelect: (tab: MainTab) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pressed, setPressed] = useState(false);
  const highlighted = selected || hovered || focused || pressed;
  const share = tab.key === "share";
  const [scale] = useState(() => new Animated.Value(selected ? 1.15 : 1));

  useEffect(() => {
    const animation = Animated.spring(scale, {
      toValue: highlighted ? 1.15 : 1,
      damping: 16,
      stiffness: 240,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [highlighted, scale]);

  return (
    <Pressable
      onPress={() => onSelect(tab.key)}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      accessibilityRole="tab"
      accessibilityLabel={count > 0 ? `${tab.label}, ${count} okunmamış` : tab.label}
      accessibilityState={{ selected }}
      style={styles.item}
    >
      <Animated.View style={{ transform: [{ scale }] }}>
        {share ? (
          <LinearGradient
            colors={highlighted ? ["#FFD0A0", "#F4A261"] : ["#F6BA87", "#E99A59"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.shareIcon}
          >
            <Ionicons name="add" size={27} color={highlighted ? "#482B17" : palette.charcoal} />
          </LinearGradient>
        ) : (
          <View style={styles.icon}>
            <Ionicons
              name={highlighted ? tab.activeIcon : tab.icon}
              size={21}
              color={highlighted ? palette.accent : palette.muted}
            />
            {count > 0 && <Text style={styles.badge}>{count > 99 ? "99+" : count}</Text>}
          </View>
        )}
      </Animated.View>
      <Text numberOfLines={1} style={[styles.label, highlighted && styles.selectedLabel, share && styles.shareLabel]}>
        {tab.label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: "#252821",
    borderTopWidth: 1,
    borderTopColor: "#383D32",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    overflow: "hidden",
  },
  items: {
    flexDirection: "row",
    alignItems: "center",
    width: "100%",
    maxWidth: 540,
    alignSelf: "center",
    paddingHorizontal: 6,
    paddingVertical: 10,
  },
  indicator: {
    position: "absolute",
    left: 0,
    top: 0,
    width: 28,
    height: 3,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
    backgroundColor: palette.accent,
    boxShadow: "0px 2px 8px rgba(244, 162, 97, 0.35)",
  },
  item: {
    flex: 1,
    minWidth: 0,
    minHeight: 60,
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  icon: {
    width: 44,
    height: 34,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute", right: 0, top: 0, minWidth: 16, paddingHorizontal: 3,
    borderRadius: 8, backgroundColor: palette.accent, color: palette.charcoal,
    fontSize: 10, fontWeight: "700", textAlign: "center",
  },
  shareIcon: {
    width: 46,
    height: 46,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "0px 3px 10px rgba(244, 162, 97, 0.16)",
  },
  label: {
    color: palette.subtle,
    fontSize: 10,
    lineHeight: 13,
    fontWeight: "500",
  },
  selectedLabel: { color: palette.accent, fontWeight: "700" },
  shareLabel: { color: palette.accent, fontWeight: "600" },
});
