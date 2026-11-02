import { authPalette as palette } from "../constants/authPalette";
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
    onSubmit: (credentials: LoginCredentials) => Promise<void>;
    onGoToRegister: () => void;
}

export default function LoginScreen({
    onSubmit,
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
            await onSubmit({ email: normalizedEmail, password });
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
                <View style={styles.logoShadow} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                    <View style={styles.recordGroove}>
                        <View style={styles.recordLabel}>
                            <Ionicons name="musical-note" size={30} color={palette.charcoal} />
                        </View>
                    </View>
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
    logoShadow: {
        width: 96, height: 96, borderRadius: 48, backgroundColor: "#10120F",
        borderWidth: 1, borderColor: palette.border, alignItems: "center",
        justifyContent: "center", marginBottom: 28,
    },
    recordGroove: {
        width: 78, height: 78, borderRadius: 39, borderWidth: 1,
        borderColor: palette.border, alignItems: "center", justifyContent: "center",
    },
    recordLabel: {
        width: 48, height: 48, borderRadius: 24, backgroundColor: palette.accent,
        alignItems: "center", justifyContent: "center",
    },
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
