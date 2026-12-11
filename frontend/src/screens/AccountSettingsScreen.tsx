import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import { BackHandler, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { BackButton, SocialButton, SuccessNotice } from "../components/SocialUI";
import { AuthField, PasswordToggle } from "../components/ui/AuthUI";
import { ApiError, changeAccountPassword, deleteAccount, logoutAccount, type AuthSession } from "../lib/auth";
import { palette } from "../lib/palette";

export type AccountSettingsSection = "menu" | "password" | "delete";

const titles = {
  menu: "Ayarlar",
  password: "Şifreyi değiştir",
  delete: "Hesabı sil",
};

interface Props {
  section: AccountSettingsSection;
  session: AuthSession;
  notice?: string;
  onBack: () => void;
  onEditProfile: () => void;
  onOpen: (section: "password" | "delete") => void;
  onSessionEnded: () => void;
}

export default function AccountSettingsScreen({ section, session, notice, onBack, onEditProfile, onOpen, onSessionEnded }: Props) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [repeatPassword, setRepeatPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submitting = useRef(false);
  const canSubmit = section === "menu" || (currentPassword.length > 0 &&
    (section === "delete" || (newPassword.length >= 8 && repeatPassword.length > 0)));

  useEffect(() => {
    if (!busy) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => true);
    return () => subscription.remove();
  }, [busy]);

  async function submit() {
    if (submitting.current || !canSubmit) return;
    setError("");
    if (section === "password" && newPassword !== repeatPassword) {
      setError("Yeni şifreler eşleşmiyor.");
      return;
    }
    submitting.current = true;
    setBusy(true);
    try {
      if (section === "menu") await logoutAccount(session.token);
      else if (section === "password") await changeAccountPassword(session.token, currentPassword, newPassword);
      else await deleteAccount(session.token, currentPassword);
      onSessionEnded();
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) onSessionEnded();
      else setError(reason instanceof Error ? reason.message : "İşlem tamamlanamadı. Tekrar dene.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <BackButton onPress={onBack} disabled={busy} />
          <Text accessibilityRole="header" style={styles.title}>{titles[section]}</Text>
        </View>
        {section === "menu" ? (
          <>
            <View style={styles.card}>
              <SettingRow icon="person-outline" label="Hesap bilgileri" onPress={onEditProfile} disabled={busy}
                detail={`@${session.user.username} · ${session.user.email}`} />
              <View style={styles.divider} />
              <SettingRow icon="lock-closed-outline" label={titles.password} onPress={() => onOpen("password")} disabled={busy} />
            </View>
            <View style={styles.card}>
              <SettingRow icon="log-out-outline" label={busy ? "Çıkış yapılıyor…" : "Çıkış yap"} onPress={() => void submit()} disabled={busy} />
              <View style={styles.divider} />
              <SettingRow icon="trash-outline" label={titles.delete} onPress={() => onOpen("delete")} disabled={busy} danger />
            </View>
          </>
        ) : (
          <>
            <Text style={styles.description}>
              {section === "delete"
                ? "Hesabın, gönderilerin, yorumların ve iki taraflı sohbetlerin kalıcı olarak silinir. Gönderilerine gelen yorum ve beğeniler de kaldırılır."
                : "Şifren değişince tüm açık oturumların kapanır. Yeni şifrenle tekrar giriş yapabilirsin."}
            </Text>
            <PasswordField label="Mevcut şifre" value={currentPassword} onChange={setCurrentPassword} editable={!busy} />
            {section === "password" && (
              <>
                <PasswordField label="Yeni şifre" value={newPassword} onChange={setNewPassword} editable={!busy} isNew />
                <PasswordField label="Yeni şifre tekrar" value={repeatPassword} onChange={setRepeatPassword} editable={!busy} isNew />
              </>
            )}
            {section === "password" ? (
              <SocialButton label={busy ? "Kaydediliyor…" : "Şifreyi kaydet"} disabled={busy || !canSubmit} onPress={() => void submit()} />
            ) : (
              <Pressable
                accessibilityRole="button"
                disabled={busy || !canSubmit}
                onPress={() => void submit()}
                style={[styles.deleteButton, (busy || !canSubmit) && styles.disabled]}
              >
                <Text style={styles.dangerText}>{busy ? "Hesap siliniyor…" : "Hesabımı kalıcı olarak sil"}</Text>
              </Pressable>
            )}
          </>
        )}
        {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      </ScrollView>
      {section === "menu" && !!notice && <SuccessNotice message={notice} />}
    </KeyboardAvoidingView>
  );
}

function PasswordField({ label, value, onChange, editable, isNew = false }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  editable: boolean;
  isNew?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <AuthField
      label={label}
      accessibilityLabel={label}
      icon="lock-closed-outline"
      value={value}
      onChangeText={onChange}
      editable={editable}
      autoCapitalize="none"
      autoComplete={isNew ? "new-password" : "current-password"}
      secureTextEntry={!visible}
      maxLength={128}
      helper={label === "Yeni şifre" ? "En az 8 karakter." : undefined}
      accessory={<PasswordToggle visible={visible} onToggle={() => setVisible((old) => !old)} disabled={!editable} />}
    />
  );
}

function SettingRow({ icon, label, detail, onPress, disabled, danger = false }: {
  icon: ComponentProps<typeof Ionicons>["name"];
  label: string;
  detail?: string;
  onPress: () => void;
  disabled: boolean;
  danger?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.row, pressed && styles.pressed, disabled && styles.disabled]}
    >
      <Ionicons name={icon} size={22} color={danger ? palette.error : palette.accent} />
      <View style={styles.rowText}>
        <Text style={[styles.rowLabel, danger && styles.error]}>{label}</Text>
        {detail && <Text numberOfLines={1} style={styles.detail}>{detail}</Text>}
      </View>
      <Ionicons name="chevron-forward" size={18} color={palette.subtle} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { width: "100%", maxWidth: 560, alignSelf: "center", padding: 20, gap: 16 },
  header: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 6 },
  title: { flex: 1, color: palette.text, fontSize: 24, fontWeight: "700" },
  card: { backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border, borderRadius: 16, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", minHeight: 58, paddingHorizontal: 16, paddingVertical: 12, gap: 12 },
  rowText: { flex: 1, minWidth: 0, gap: 4 },
  rowLabel: { color: palette.text, fontSize: 16, fontWeight: "600" },
  detail: { color: palette.subtle, fontSize: 13 },
  description: { color: palette.muted, fontSize: 15, lineHeight: 22 },
  divider: { height: StyleSheet.hairlineWidth, marginHorizontal: 16, backgroundColor: palette.border },
  pressed: { backgroundColor: palette.surfaceAccent },
  disabled: { opacity: 0.55 },
  error: { color: palette.error },
  dangerText: { color: palette.error, fontWeight: "700", textAlign: "center" },
  deleteButton: { minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: palette.error, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
});
