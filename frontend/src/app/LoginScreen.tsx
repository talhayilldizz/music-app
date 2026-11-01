import { useRef, useState, type ComponentRef } from "react";
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { LinearGradient } from "expo-linear-gradient";
import {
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
                <View style={styles.logoShadow}>
                    <LinearGradient
                        colors={["#372150", "#171D37", "#131322"]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.logoOuter}
                    >
                        <LinearGradient
                            colors={["#633D90", "#1A2960", "#211A44"]}
                            style={styles.logoInner}
                        >
                            <Ionicons name="pulse" size={55} color="#BA9BFF" />
                        </LinearGradient>
                    </LinearGradient>
                </View>

                <Text style={styles.eyebrowText}>
                    Müzik ortak noktamız.
                </Text>

                <Text style={styles.title}>Music App</Text>
                <Text style={styles.subtitle}>
                    Müziğin ritmini arkadaşlarınla paylaş, ortak dinleme odalarında buluş.
                </Text>
            </View>

            <View style={styles.form}>
                <View style={styles.rowLabel}>
                    <Text style={styles.label}>E-posta Adresi</Text>
                    <Text style={styles.required}>Gerekli</Text>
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
                    <Text style={styles.unavailable}>Şifremi unuttum? · Yakında</Text>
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

                <View style={styles.divider}>
                    <View style={styles.dividerLine} />
                    <Text style={styles.dividerText}>VEYA</Text>
                    <View style={styles.dividerLine} />
                </View>

                <View style={styles.socialRow}>
                    <Pressable
                        disabled
                        accessibilityRole="button"
                        accessibilityState={{ disabled: true }}
                        style={styles.socialButton}
                    >
                        <Ionicons name="logo-apple" size={22} color="#F6F6FA" />
                        <Text style={styles.socialText}>Apple</Text>
                    </Pressable>
                    <Pressable
                        disabled
                        accessibilityRole="button"
                        accessibilityState={{ disabled: true }}
                        style={styles.socialButton}
                    >
                        <Ionicons name="logo-google" size={20} color="#F6F6FA" />
                        <Text style={styles.socialText}>Google</Text>
                    </Pressable>
                </View>
                <Text style={styles.socialNote}>Sosyal giriş seçenekleri yakında</Text>

                <AuthSwitch
                    text="Henüz bir hesabın yok mu?"
                    link="Kayıt Ol"
                    onPress={onGoToRegister}
                    disabled={isSubmitting}
                />
                <View style={styles.privacyRow}>
                    <Ionicons name="lock-closed-outline" size={13} color="#88869A" />
                    <Text style={styles.privacyText}>
                        Spotify bağlantısı olmadan bağımsız oturum
                    </Text>
                </View>
            </View>
        </AuthShell>
    );
}

const styles = StyleSheet.create({
    hero: { alignItems: "center", paddingTop: 10 },
    logoShadow: {
        width: 110,
        height: 110,
        borderRadius: 24,
        overflow: "hidden",
        marginBottom: 22,
    },
    logoOuter: {
        width: 110,
        height: 110,
        borderWidth: 1,
        borderColor: "#504068",
        borderRadius: 24,
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
    },
    logoInner: {
        height: 87,
        width: 87,
        borderRadius: 19,
        borderWidth: 1,
        borderColor: "#6D518F",
        justifyContent: "center",
        alignItems: "center",
    },
    logoDot: {
        position: "absolute",
        right: -6,
        bottom: 4,
        height: 13,
        width: 13,
        borderRadius: 7,
        backgroundColor: "#FFC879",
        borderWidth: 2,
        borderColor: "#33233C",
    },
    eyebrowText: {
        fontSize: 13,
        fontWeight: "500",
        letterSpacing: 0,
        color: "#A9A2BC",
        textAlign: "center",
        marginBottom: 16,

    },
    title: {
        fontSize: 36,
        fontWeight: "800",
        letterSpacing: -0.8,
        color: authColors.text,
        marginBottom: 9,
    },
    subtitle: {
        fontSize: 15,
        lineHeight: 23,
        color: "#BBB6C9",
        textAlign: "center",
        maxWidth: 350,
    },
    form: { marginTop: 28 },
    rowLabel: { flexDirection: "row", justifyContent: "space-between" },
    rowLabelPassword: {
        marginTop: 17,
        flexDirection: "row",
        justifyContent: "space-between",
    },
    label: { color: "#F2F0F9", fontSize: 14, fontWeight: "700" },
    required: { color: "#89869B", fontSize: 12 },
    unavailable: { color: "#8F82AB", fontSize: 12 },
    divider: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        marginTop: 27,
        marginBottom: 18,
    },
    dividerLine: { height: 1, flex: 1, backgroundColor: "#292A36" },
    dividerText: {
        color: "#9290A3",
        fontWeight: "700",
        fontSize: 12,
        letterSpacing: 1,
    },
    socialRow: { flexDirection: "row", gap: 12 },
    socialButton: {
        flex: 1,
        minHeight: 51,
        flexDirection: "row",
        justifyContent: "center",
        alignItems: "center",
        gap: 9,
        borderRadius: 13,
        backgroundColor: "#22232D",
        opacity: 0.68,
    },
    socialText: { color: "#F6F6FA", fontWeight: "700", fontSize: 15 },
    socialNote: {
        marginTop: 8,
        textAlign: "center",
        color: "#777387",
        fontSize: 11,
    },
    privacyRow: {
        marginTop: 20,
        alignSelf: "center",
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: 14,
        paddingVertical: 8,
        gap: 7,
        borderRadius: 18,
        backgroundColor: "#1B1B24",
    },
    privacyText: { fontSize: 11, color: "#89879A" },
});
