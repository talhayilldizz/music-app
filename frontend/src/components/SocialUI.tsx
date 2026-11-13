import { Ionicons } from "@react-native-vector-icons/ionicons";
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { palette } from "../lib/palette";
import type { PublicUserRead } from "../lib/follow";

export function BackButton({ onPress, disabled }: { onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Geri"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [socialStyles.back, pressed && { backgroundColor: palette.surfaceAccent }, disabled && { opacity: 0.5 }]}
    >
      <Ionicons name="chevron-back" size={22} color={palette.text} />
    </Pressable>
  );
}

export function SuccessNotice({ message }: { message: string }) {
  return (
    <View pointerEvents="none" style={socialStyles.notice}>
      <Ionicons name="checkmark-circle-outline" size={20} color={palette.mint} />
      <Text accessibilityRole="alert" style={{ color: palette.text, flexShrink: 1, fontWeight: "600" }}>{message}</Text>
    </View>
  );
}

export function SocialButton({
  label,
  onPress,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[socialStyles.button, disabled && { opacity: 0.5 }]}
    >
      <Text style={socialStyles.buttonText}>{label}</Text>
    </Pressable>
  );
}
export function SocialStatus({
  loading,
  error,
  message,
  retry,
}: {
  loading?: boolean;
  error?: string;
  message?: string;
  retry?: () => void;
}) {
  return (
    <View style={socialStyles.status}>
      {loading ? (
        <ActivityIndicator
          color={palette.accent}
          accessibilityLabel="Yükleniyor"
        />
      ) : (
        <>
          <Text
            accessibilityRole={error ? "alert" : undefined}
            style={error ? socialStyles.error : socialStyles.muted}
          >
            {error || message}
          </Text>
          {error && retry && (
            <SocialButton label="Tekrar dene" onPress={retry} />
          )}
        </>
      )}
    </View>
  );
}
export function UserAvatar({
  user,
  large = false,
}: {
  user: Pick<PublicUserRead, "username" | "profile_image_url">;
  large?: boolean;
}) {
  const size = large ? 96 : 48;
  return user.profile_image_url ? (
    <Image
      accessibilityLabel={`${user.username} profil fotoğrafı`}
      source={{ uri: user.profile_image_url }}
      style={{ width: size, height: size, borderRadius: size / 2 }}
    />
  ) : (
    <View
      style={[
        socialStyles.avatar,
        { width: size, height: size, borderRadius: size / 2 },
      ]}
    >
      <Text style={[socialStyles.buttonText, { color: palette.mint }]}>
        {user.username.charAt(0).toUpperCase()}
      </Text>
    </View>
  );
}
export function UserRow({
  user,
  onPress,
  subtitle,
}: {
  user: PublicUserRead;
  onPress: () => void;
  subtitle?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${user.username} profilini aç`}
      onPress={onPress}
      style={socialStyles.row}
    >
      <UserAvatar user={user} />
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={socialStyles.name}>
          @{user.username}
        </Text>
        {!!subtitle && <Text style={socialStyles.muted}>{subtitle}</Text>}
        {!!user.bio && (
          <Text numberOfLines={2} style={socialStyles.muted}>
            {user.bio}
          </Text>
        )}
        {user.is_following && (
          <Text style={socialStyles.muted}>Takip ediyorsun</Text>
        )}
      </View>
      <Text style={socialStyles.muted}>›</Text>
    </Pressable>
  );
}
export const socialStyles = StyleSheet.create({
  back: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border, alignSelf: "flex-start" },
  notice: {
    position: "absolute",
    bottom: 14,
    alignSelf: "center",
    maxWidth: "90%",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: palette.mint,
    backgroundColor: palette.charcoal,
    boxShadow: "0px 4px 16px rgba(0, 0, 0, 0.35)",
    zIndex: 1,
  },

  container: {
    flex: 1,
    backgroundColor: palette.charcoal,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    padding: 20,
  },
  title: {
    color: palette.text,
    fontSize: 26,
    fontWeight: "700",
    marginVertical: 16,
  },
  name: { color: palette.text, fontSize: 17, fontWeight: "700" },
  muted: { color: palette.muted, lineHeight: 21 },
  error: { color: palette.error, lineHeight: 22 },
  status: { paddingVertical: 24, gap: 16, alignItems: "center" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 16,
    marginBottom: 10,
    borderRadius: 18,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
  },
  avatar: {
    backgroundColor: palette.surfaceAccent,
    alignItems: "center",
    justifyContent: "center",
  },
  button: {
    backgroundColor: palette.accent,
    minHeight: 48,
    padding: 14,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { color: palette.charcoal, fontWeight: "700", fontSize: 14 },
});
