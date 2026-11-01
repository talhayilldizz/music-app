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
          <Ionicons name="chevron-back" size={24} color="#EEEAF8" />
        </Pressable>
        <View style={styles.wordmark}>
          <LinearGradient
            colors={["#8C5CEC", "#4F92E7"]}
            style={styles.wordmarkIcon}
          >
            <Ionicons name="pulse" size={17} color="#FFFFFF" />
          </LinearGradient>
          <Text style={styles.wordmarkText}>MUSIC APP</Text>
        </View>
        <View style={styles.barSpacer} />
      </View>

      {isRegistered ? (
        <LinearGradient colors={["#262039", "#171722", "#14151F"]} style={styles.successCard}>
          <View style={styles.successIconRing}>
            <LinearGradient colors={["#DCC4FF", "#9B72F8"]} style={styles.successIcon}>
              <Ionicons name="checkmark" size={44} color="#291C43" />
            </LinearGradient>
          </View>
          <Text style={styles.successEyebrow}>KAYIT TAMAMLANDI</Text>
          <Text style={styles.successTitle} accessibilityRole="header">İyi ki geldin!</Text>
          <Text style={styles.successDescription}>
            Hesabın hazır. Giriş yap, müziğinle kendini anlat.
          </Text>
          <View style={styles.successAccount}>
            <View style={styles.successAvatar}>
              <Ionicons name="musical-notes-outline" size={23} color="#CDB6FF" />
            </View>
            <View style={styles.successAccountText}>
              <Text style={styles.successUsername}>@{username.trim().toLowerCase()}</Text>
              <Text style={styles.successEmail}>{email.trim().toLowerCase()}</Text>
            </View>
            <Ionicons name="checkmark-circle" size={21} color="#B9A1ED" />
          </View>
          <View style={styles.successAction}>
            <AuthButton title="Giriş Yap" onPress={onGoToLogin} variant="register" />
          </View>
          <Text style={styles.successFootnote}>Bir sonraki favori şarkın seni bekliyor.</Text>
        </LinearGradient>
      ) : (
        <>
          <Text style={styles.heading}>Aramıza Katıl</Text>
          <Text style={styles.subtitle}>
            Kendi müzik zevkini keşfet ve topluluğa dahil ol.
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
              <Ionicons name="headset-outline" size={15} color="#FFC27A" />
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
    marginBottom: 20,
  },
  backButton: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: "#22232D",
    alignItems: "center",
    justifyContent: "center",
  },
  barSpacer: { width: 46 },
  wordmark: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 18,
    backgroundColor: "#20212D",
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: "#333146",
  },
  wordmarkIcon: {
    width: 25,
    height: 25,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 8,
  },
  wordmarkText: {
    color: "#C8B6FF",
    letterSpacing: 0.8,
    fontWeight: "800",
    fontSize: 11,
  },
  eyebrow: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    backgroundColor: "#241F21",
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    alignSelf: "flex-start",
    marginBottom: 15,
  },
  eyebrowText: {
    color: authColors.gold,
    letterSpacing: 0.7,
    fontSize: 11,
    fontWeight: "700",
  },
  heading: {
    color: authColors.text,
    fontSize: 32,
    letterSpacing: -0.7,
    fontWeight: "800",
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 23,
    color: "#B8B4C6",
    marginBottom: 21,
  },
  infoCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#22232D",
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
    backgroundColor: "#33304A",
  },
  infoBody: { flex: 1 },
  infoTitle: { color: "#EEEAF7", fontSize: 13, fontWeight: "700" },
  infoSubtitle: {
    color: "#A9A5B7",
    fontSize: 11,
    lineHeight: 16,
    marginTop: 3,
  },
  optional: { color: "#BCA6FF", fontSize: 11, fontWeight: "600" },
  form: { marginTop: 12 },
  passwordInfo: {
    flexDirection: "row",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 9,
  },
  passwordHint: { color: "#8E8C9F", fontSize: 12 },
  passwordStrength: { color: "#C3A9FF", fontSize: 12, fontWeight: "700" },
  legal: {
    textAlign: "center",
    color: "#A6A0B2",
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
    backgroundColor: "#1C1B25",
    borderRadius: 20,
    marginTop: 15,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  footerBadgeText: { color: "#A49EB3", fontSize: 11 },
  successCard: {
    paddingHorizontal: 22, paddingVertical: 36, marginVertical: 24,
    alignItems: "center", borderRadius: 28, borderWidth: 1, borderColor: "#3C3151",
  },
  successIconRing: {
    padding: 12, borderRadius: 60, borderWidth: 1, borderColor: "#504065",
    backgroundColor: "#30253F", marginBottom: 28,
  },
  successIcon: { width: 80, height: 80, borderRadius: 40, alignItems: "center", justifyContent: "center" },
  successEyebrow: { color: "#BCA4E5", fontSize: 10, fontWeight: "700", letterSpacing: 2, marginBottom: 12 },
  successTitle: { color: authColors.text, fontSize: 32, fontWeight: "800", textAlign: "center", letterSpacing: -0.7 },
  successDescription: { color: "#B8B1C9", fontSize: 15, lineHeight: 23, textAlign: "center", marginTop: 12 },
  successAccount: {
    width: "100%", flexDirection: "row", alignItems: "center", gap: 12,
    padding: 14, borderRadius: 16, backgroundColor: "#242131", marginTop: 28,
    borderWidth: 1, borderColor: "#363044",
  },
  successAvatar: { width: 42, height: 42, borderRadius: 13, backgroundColor: "#39304D", alignItems: "center", justifyContent: "center" },
  successAccountText: { flex: 1, minWidth: 0 },
  successUsername: { color: "#F2EBFF", fontSize: 14, fontWeight: "700" },
  successEmail: { color: "#A7A0B7", fontSize: 12, marginTop: 4 },
  successAction: { width: "100%" },
  successFootnote: { color: "#8E879F", fontSize: 11, lineHeight: 17, textAlign: "center", marginTop: 18 },
});
