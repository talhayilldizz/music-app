import { authPalette as palette } from "../constants/authPalette";
import { useRef, useState, type ComponentRef } from "react";
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { LinearGradient } from "expo-linear-gradient";
import {
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  AuthButton,
  AuthError,
  AuthField,
  AuthShell,
  AuthSwitch,
  PasswordToggle,
  authColors,
} from "../components/ui/AuthUI";

export interface RegisterCredentials {
  username: string;
  email: string;
  password: string;
}

interface RegisterScreenProps {
  onSubmit: (credentials: RegisterCredentials) => Promise<void>;
  onGoToLogin: () => void;
}

export default function RegisterScreen({
  onSubmit,
  onGoToLogin,
}: RegisterScreenProps) {
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isRegistered, setIsRegistered] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submittingRef = useRef(false);
  const emailRef = useRef<ComponentRef<typeof TextInput>>(null);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  const confirmPasswordRef = useRef<ComponentRef<typeof TextInput>>(null);

  const handleSubmit = async () => {
    if (submittingRef.current || isRegistered) return;

    const normalizedUsername = username.trim().toLowerCase();
    const normalizedEmail = email.trim().toLowerCase();
    setError(null);

    if (!normalizedUsername || !normalizedEmail || !password || !confirmPassword) {
      setError("Lütfen tüm alanları doldur.");
      return;
    }
    if (!/^[a-zA-Z0-9_]{3,30}$/.test(normalizedUsername)) {
      setError("Kullanıcı adı 3-30 karakter olmalı; harf, rakam ve _ kullanılabilir.");
      return;
    }
    if (
      normalizedEmail.length > 255 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
    ) {
      setError("Geçerli bir e-posta adresi gir.");
      return;
    }
    if (password.length < 8 || password.length > 128) {
      setError("Şifre 8-128 karakter arasında olmalıdır.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Şifreler eşleşmiyor.");
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      await onSubmit({
        username: normalizedUsername,
        email: normalizedEmail,
        password,
      });
      setIsRegistered(true);
      Keyboard.dismiss();
      setPassword("");
      setConfirmPassword("");
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Kayıt yapılamadı. Tekrar dene."
      );
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const passwordStrength =
    password.length === 0
      ? ""
      : password.length < 8
        ? "Kısa"
        : password.length >= 12 && /[0-9]/.test(password) && /[^\w]/.test(password)
          ? "Güçlü"
          : "Orta";

  return (
    <AuthShell>
      <View style={styles.topBar}>
        <Pressable
          onPress={onGoToLogin}
          disabled={isSubmitting}
          accessibilityRole="button"
          accessibilityLabel="Giriş ekranına geri dön"
          style={styles.backButton}
        >
          <Ionicons name="chevron-back" size={24} color={palette.text} />
        </Pressable>
        <View style={styles.wordmark}>
          <LinearGradient
            colors={[palette.accent, palette.accent]}
            style={styles.wordmarkIcon}
          >
            <Ionicons name="pulse" size={17} color={palette.charcoal} />
          </LinearGradient>
          <Text style={styles.wordmarkText}>MUSIC APP</Text>
        </View>
        <View style={styles.barSpacer} />
      </View>

      {isRegistered ? (
        <LinearGradient colors={[palette.surface, palette.charcoal, palette.charcoal]} style={styles.successCard}>
          <View style={styles.successIconRing}>
            <LinearGradient colors={[palette.mint, palette.mint]} style={styles.successIcon}>
              <Ionicons name="checkmark" size={44} color={palette.charcoal} />
            </LinearGradient>
          </View>
          <Text style={styles.successEyebrow}>KAYIT TAMAMLANDI</Text>
          <Text style={styles.successTitle} accessibilityRole="header">İyi ki geldin!</Text>
          <Text style={styles.successDescription}>
            Hesabın hazır. Giriş yap, müziğinle kendini anlat.
          </Text>
          <View style={styles.successAccount}>
            <View style={styles.successAvatar}>
              <Ionicons name="musical-notes-outline" size={23} color={palette.accent} />
            </View>
            <View style={styles.successAccountText}>
              <Text style={styles.successUsername}>@{username.trim().toLowerCase()}</Text>
              <Text style={styles.successEmail}>{email.trim().toLowerCase()}</Text>
            </View>
            <Ionicons name="checkmark-circle" size={21} color={palette.accent} />
          </View>
          <View style={styles.successAction}>
            <AuthButton title="Giriş Yap" onPress={onGoToLogin} variant="register" />
          </View>
          <Text style={styles.successFootnote}>Bir sonraki favori şarkın seni bekliyor.</Text>
        </LinearGradient>
      ) : (
        <>
          <Text style={styles.eyebrowText}>YENİ BİR HESAP, YENİ KEŞİFLER</Text>
          <Text style={styles.heading} accessibilityRole="header">Senin müziğin.{"\n"}Senin insanların.</Text>
          <Text style={styles.subtitle}>
            Hesabını oluştur, müziğin etrafında buluşalım.
          </Text>

          <View style={styles.form}>
            <AuthField
              label="Kullanıcı Adı"
              icon="at-outline"
              value={username}
              onChangeText={(value) => {
                setUsername(value);
                setError(null);
              }}
              placeholder="kullaniciadi"
              autoCapitalize="none"
              autoComplete="username"
              returnKeyType="next"
              maxLength={30}
              editable={!isSubmitting}
              onSubmitEditing={() => emailRef.current?.focus()}
              helper="Kullanıcı adın profilinde gösterilir."
              accessibilityLabel="Kullanıcı adı"
            />

            <AuthField
              label="E-posta Adresi"
              icon="mail-outline"
              inputRef={emailRef}
              value={email}
              onChangeText={(value) => {
                setEmail(value);
                setError(null);
              }}
              placeholder="ornek@email.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              textContentType="emailAddress"
              returnKeyType="next"
              maxLength={255}
              editable={!isSubmitting}
              onSubmitEditing={() => passwordRef.current?.focus()}
              accessibilityLabel="E-posta adresi"
            />

            <AuthField
              label="Şifre"
              icon="lock-closed-outline"
              inputRef={passwordRef}
              value={password}
              onChangeText={(value) => {
                setPassword(value);
                setError(null);
              }}
              placeholder="En az 8 karakter"
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoComplete="new-password"
              textContentType="newPassword"
              returnKeyType="next"
              maxLength={128}
              editable={!isSubmitting}
              onSubmitEditing={() => confirmPasswordRef.current?.focus()}
              accessibilityLabel="Şifre"
              accessory={
                <PasswordToggle
                  visible={showPassword}
                  onToggle={() => setShowPassword((value) => !value)}
                  disabled={isSubmitting}
                />
              }
            />
            <View style={styles.passwordInfo}>
              <Text style={styles.passwordHint}>En az 8 karakter olmalıdır.</Text>
              {passwordStrength ? (
                <Text style={styles.passwordStrength}>
                  {`Tahmini güç: ${passwordStrength}`}
                </Text>
              ) : null}
            </View>

            <AuthField
              label="Şifre Tekrarı"
              icon="refresh-outline"
              inputRef={confirmPasswordRef}
              value={confirmPassword}
              onChangeText={(value) => {
                setConfirmPassword(value);
                setError(null);
              }}
              placeholder="Şifreni tekrar gir"
              secureTextEntry={!showConfirmPassword}
              autoCapitalize="none"
              autoComplete="new-password"
              textContentType="newPassword"
              returnKeyType="done"
              maxLength={128}
              editable={!isSubmitting}
              onSubmitEditing={() => void handleSubmit()}
              accessibilityLabel="Şifre tekrarı"
              accessory={
                <PasswordToggle
                  visible={showConfirmPassword}
                  onToggle={() => setShowConfirmPassword((value) => !value)}
                  disabled={isSubmitting}
                />
              }
            />

            <AuthError message={error} />

            <Text style={styles.legal}>
              Kullanım şartları ve gizlilik bildirimi yayınlandığında burada gösterilecek.
            </Text>

            <AuthButton
              title="Hesap Oluştur"
              variant="register"
              onPress={() => void handleSubmit()}
              loading={isSubmitting}
            />

            <AuthSwitch
              text="Zaten bir hesabın var mı?"
              link="Giriş Yap"
              onPress={onGoToLogin}
              disabled={isSubmitting}
            />
            <View style={styles.footerBadge}>
              <Ionicons name="headset-outline" size={15} color={palette.peach} />
              <Text style={styles.footerBadgeText}>
                Müzik zevkini paylaşan insanlarla tanış
              </Text>
            </View>
          </View>
        </>
      )}
    </AuthShell>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 30,
  },
  backButton: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: palette.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  barSpacer: { width: 46 },
  wordmark: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 18,
    backgroundColor: palette.surface,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: palette.surfaceAccent,
  },
  wordmarkIcon: {
    width: 25,
    height: 25,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 8,
  },
  wordmarkText: {
    color: palette.accent,
    letterSpacing: 0.8,
    fontWeight: "800",
    fontSize: 11,
  },
  eyebrow: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    backgroundColor: palette.surface,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    alignSelf: "flex-start",
    marginBottom: 15,
  },
  eyebrowText: {
    color: palette.accent,
    letterSpacing: 0.7,
    fontSize: 11,
    fontWeight: "700",
  },
  heading: {
    color: authColors.text,
    fontSize: 34,
    letterSpacing: -0.7,
    fontWeight: "800",
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 23,
    color: palette.muted,
    marginBottom: 21,
  },
  infoCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: palette.surface,
    borderRadius: 16,
    padding: 13,
    gap: 11,
  },
  infoIconBox: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: palette.surfaceAccent,
  },
  infoBody: { flex: 1 },
  infoTitle: { color: palette.text, fontSize: 13, fontWeight: "700" },
  infoSubtitle: {
    color: palette.muted,
    fontSize: 11,
    lineHeight: 16,
    marginTop: 3,
  },
  optional: { color: palette.accent, fontSize: 11, fontWeight: "600" },
  form: { marginTop: 12 },
  passwordInfo: {
    flexDirection: "row",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 9,
  },
  passwordHint: { color: palette.subtle, fontSize: 12 },
  passwordStrength: { color: palette.accent, fontSize: 12, fontWeight: "700" },
  legal: {
    textAlign: "center",
    color: palette.muted,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 25,
    paddingHorizontal: 3,
  },
  footerBadge: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    alignSelf: "center",
    backgroundColor: palette.surface,
    borderRadius: 20,
    marginTop: 15,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  footerBadgeText: { color: palette.muted, fontSize: 11 },
  successCard: {
    paddingHorizontal: 22, paddingVertical: 36, marginVertical: 24,
    alignItems: "center", borderRadius: 28, borderWidth: 1, borderColor: palette.surfaceAccent,
  },
  successIconRing: {
    padding: 12, borderRadius: 60, borderWidth: 1, borderColor: palette.surfaceAccent,
    backgroundColor: palette.surface, marginBottom: 28,
  },
  successIcon: { width: 80, height: 80, borderRadius: 40, alignItems: "center", justifyContent: "center" },
  successEyebrow: { color: palette.accent, fontSize: 10, fontWeight: "700", letterSpacing: 2, marginBottom: 12 },
  successTitle: { color: authColors.text, fontSize: 32, fontWeight: "800", textAlign: "center", letterSpacing: -0.7 },
  successDescription: { color: palette.muted, fontSize: 15, lineHeight: 23, textAlign: "center", marginTop: 12 },
  successAccount: {
    width: "100%", flexDirection: "row", alignItems: "center", gap: 12,
    padding: 14, borderRadius: 16, backgroundColor: palette.surface, marginTop: 28,
    borderWidth: 1, borderColor: palette.surfaceAccent,
  },
  successAvatar: { width: 42, height: 42, borderRadius: 13, backgroundColor: palette.surfaceAccent, alignItems: "center", justifyContent: "center" },
  successAccountText: { flex: 1, minWidth: 0 },
  successUsername: { color: palette.text, fontSize: 14, fontWeight: "700" },
  successEmail: { color: palette.muted, fontSize: 12, marginTop: 4 },
  successAction: { width: "100%" },
  successFootnote: { color: palette.subtle, fontSize: 11, lineHeight: 17, textAlign: "center", marginTop: 18 },
});
