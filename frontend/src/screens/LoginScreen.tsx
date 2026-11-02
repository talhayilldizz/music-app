import BrandLogo from "../components/BrandLogo";
import { ApiError, type AuthSession, type AuthUser } from "../lib/auth";
import { authPalette as palette } from "../lib/authPalette";
import { useRef, useState, type ComponentRef } from "react";
import { Ionicons } from "@react-native-vector-icons/ionicons";
import {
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

export interface LoginCredentials {
    email: string;
    password: string;
}

interface LoginScreenProps {
    onSuccess: (session: AuthSession) => void;
    onGoToRegister: () => void;
}

export default function LoginScreen({
    onSuccess,
    onGoToRegister,
}: LoginScreenProps) {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const submittingRef = useRef(false);
    const passwordInputRef = useRef<ComponentRef<typeof TextInput>>(null);

    const handleSubmit = async () => {
        if (submittingRef.current) return;

        const normalizedEmail = email.trim().toLowerCase();
        setError(null);

        if (!normalizedEmail || !password) {
            setError("E-posta ve şifre alanlarını doldur.");
            return;
        }
        if (
            normalizedEmail.length > 255 ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
        ) {
            setError("Geçerli bir e-posta adresi gir.");
            return;
        }
        if (password.length > 128) {
            setError("Şifre en fazla 128 karakter olabilir.");
            return;
        }

        submittingRef.current = true;
        setIsSubmitting(true);
        try {
            const result = await request<{ access_token: string; expires_in: number }>(
                "/auth/login", "POST", { email: normalizedEmail, password }
            );
            const expiresAt = Date.now() + result.expires_in * 1000;
            try {
                const user = await request<AuthUser>("/auth/me", "GET", undefined, result.access_token);
                onSuccess({ token: result.access_token, expiresAt, user });
            } catch (error) {
                await request("/auth/logout", "POST", undefined, result.access_token).catch(() => undefined);
                throw error;
            }
        } catch (caughtError) {
            setError(
                caughtError instanceof Error
                    ? caughtError.message
                    : "Giriş yapılamadı. Tekrar dene."
            );
        } finally {
            submittingRef.current = false;
            setIsSubmitting(false);
        }
    };

    return (
        <AuthShell>
            <View style={styles.hero}>
                <View style={styles.logoContainer}>
                    <BrandLogo />
                </View>

                <Text style={styles.eyebrowText}>
                    MUSIC APP / BİRLİKTE DİNLE
                </Text>

                <Text style={styles.title} accessibilityRole="header">Kaldığın yerden,{"\n"}aynı ritimden.</Text>
                <Text style={styles.subtitle}>
                    Giriş yap, sevdiğin şarkıları paylaş.
                    Arkadaşlarınla aynı ritimde buluş.
                </Text>
            </View>

            <View style={styles.form}>
                <View style={styles.rowLabel}>
                    <Text style={styles.label}>E-posta Adresi</Text>
                </View>
                <AuthField
                    label=""
                    icon="mail-outline"
                    value={email}
                    onChangeText={(value) => {
                        setEmail(value);
                        setError(null);
                    }}
                    placeholder="ornek@eposta.com"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoComplete="email"
                    textContentType="emailAddress"
                    returnKeyType="next"
                    onSubmitEditing={() => passwordInputRef.current?.focus()}
                    maxLength={255}
                    editable={!isSubmitting}
                    accessibilityLabel="E-posta adresi"
                />

                <View style={styles.rowLabelPassword}>
                    <Text style={styles.label}>Şifre</Text>
                </View>
                <AuthField
                    label=""
                    icon="lock-closed-outline"
                    inputRef={passwordInputRef}
                    value={password}
                    onChangeText={(value) => {
                        setPassword(value);
                        setError(null);
                    }}
                    placeholder="Şifreni gir"
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    autoComplete="current-password"
                    textContentType="password"
                    returnKeyType="done"
                    onSubmitEditing={() => void handleSubmit()}
                    maxLength={128}
                    editable={!isSubmitting}
                    accessibilityLabel="Şifre"
                    accessory={
                        <PasswordToggle
                            visible={showPassword}
                            onToggle={() => setShowPassword((value) => !value)}
                            disabled={isSubmitting}
                        />
                    }
                />

                <AuthError message={error} />
                <AuthButton
                    title="Giriş Yap"
                    onPress={() => void handleSubmit()}
                    loading={isSubmitting}
                />

                <AuthSwitch
                    text="Henüz bir hesabın yok mu?"
                    link="Kayıt Ol"
                    onPress={onGoToRegister}
                    disabled={isSubmitting}
                />
                <View style={styles.privacyRow}>
                    <Ionicons name="lock-closed-outline" size={13} color={palette.subtle} />
                    <Text style={styles.privacyText}>
                        Spotify bağlantısı olmadan bağımsız oturum
                    </Text>
                </View>
            </View>
        </AuthShell>
    );
}

const styles = StyleSheet.create({
    hero: { alignItems: "flex-start", paddingTop: 8 },
    logoContainer: { width: "100%", marginBottom: 24 },
    eyebrowText: {
        fontSize: 10,
        fontWeight: "700",
        letterSpacing: 2,
        color: palette.muted,
        textAlign: "left",
        marginBottom: 16,

    },
    title: {
        fontSize: 38,
        fontWeight: "800",
        letterSpacing: -0.8,
        color: authColors.text,
        marginBottom: 9,
    },
    subtitle: {
        fontSize: 15,
        lineHeight: 23,
        color: palette.muted,
        textAlign: "left",
        maxWidth: 350,
    },
    form: { marginTop: 32 },
    rowLabel: { flexDirection: "row", justifyContent: "space-between" },
    rowLabelPassword: {
        marginTop: 17,
        flexDirection: "row",
        justifyContent: "space-between",
    },
    label: { color: palette.text, fontSize: 14, fontWeight: "700" },
    required: { color: palette.subtle, fontSize: 12 },
    unavailable: { color: palette.muted, fontSize: 12 },
    privacyRow: {
        marginTop: 20,
        alignSelf: "center",
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: 14,
        paddingVertical: 8,
        gap: 7,
        borderRadius: 18,
        backgroundColor: palette.surface,
    },
    privacyText: { fontSize: 11, color: palette.subtle },
});

async function request<T>(path: string, method: string, body?: unknown, token?: string): Promise<T> {
  const baseUrl = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, "");
  if (!baseUrl) throw new Error("API adresi tanımlı değil. EXPO_PUBLIC_API_URL ayarını kontrol et.");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        Accept: "application/json",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
    if (response.status === 204) return undefined as T;
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const detail = data?.detail;
      const message = typeof detail === "string" ? detail
        : response.status === 422 ? "Bilgilerin biçimini ve uzunluğunu kontrol et."
        : response.status === 429 ? "Çok fazla deneme yaptın. Bir süre sonra tekrar dene."
        : response.status === 401 ? "Oturumun sona erdi. Tekrar giriş yap."
        : "İşlem tamamlanamadı. Tekrar dene.";
      throw new ApiError(message, response.status);
    }
    if (data === null) throw new Error("Sunucudan geçersiz yanıt alındı.");
    return data as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (controller.signal.aborted) throw new Error("Sunucu yanıt vermedi. Tekrar dene.");
    throw new Error("Sunucuya bağlanılamadı. API adresini ve bağlantını kontrol et.");
  } finally {
    clearTimeout(timeout);
  }
}
