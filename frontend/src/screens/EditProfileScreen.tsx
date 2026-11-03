import { BackButton } from "../components/SocialUI";
import { File } from "expo-file-system";
import { fetch as expoFetch } from "expo/fetch";
import { ApiError, type AuthUser } from "../lib/auth";
import { palette } from "../lib/palette";

import { useCallback, useEffect, useRef, useState } from "react";
import * as ImagePicker from "expo-image-picker";
import {
  ActivityIndicator,
  BackHandler,
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

export interface EditProfileValues {
  username: string;
  email: string;
  bio: string;
  avatarUrl: string | null;
}

interface EditProfileScreenProps {
  initialValues: EditProfileValues;
  token?: string;
  onUpdated?: (user: AuthUser) => void;
  onAvatarUpdated?: (user: AuthUser) => void;
  onSessionExpired?: () => void;
  onCancel: () => void;
  onSave: (values: EditProfileValues) => Promise<void>;
}

export default function EditProfileScreen({
  initialValues,
  token,
  onUpdated,
  onAvatarUpdated,
  onSessionExpired,
  onCancel,
  onSave,
}: EditProfileScreenProps) {
  const [username, setUsername] = useState(initialValues.username);
  const [email, setEmail] = useState(initialValues.email);
  const [bio, setBio] = useState(initialValues.bio);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(
    initialValues.avatarUrl
  );

  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [photoOptions, setPhotoOptions] = useState(false);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [selectedPhoto, setSelectedPhoto] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const savingRef = useRef(false);

  const [isSaving, setIsSaving] = useState(false);
  const [isPickingImage, setIsPickingImage] = useState(false);

  const requestCancel = useCallback(() => {
    if (isSaving || isPickingImage) return;
    const dirty = username !== initialValues.username || email !== initialValues.email
      || bio !== initialValues.bio || !!selectedPhoto || removePhoto;
    if (dirty) setConfirmDiscard(true);
    else onCancel();
  }, [isSaving, isPickingImage, username, email, bio, selectedPhoto, removePhoto, initialValues, onCancel]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      requestCancel();
      return true;
    });
    return () => subscription.remove();
  }, [requestCancel]);

  // Telefonda fotoğraf arşivini açar.
  const pickImage = async () => {
    if (isSaving || isPickingImage) return;

    setPhotoOptions(false);
    setIsPickingImage(true);

    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });

      if (!result.canceled && result.assets.length > 0) {
        const photo = result.assets[0];
        if ((photo.fileSize ?? photo.file?.size ?? 0) > 5 * 1024 * 1024) {
          Alert.alert("Fotoğraf çok büyük", "En fazla 5 MB boyutunda bir fotoğraf seç.");
          return;
        }
        setRemovePhoto(false);
        setSelectedPhoto(photo);
        setAvatarUrl(photo.uri);
      }
    } catch {
      Alert.alert(
        "Fotoğraf seçilemedi",
        "Fotoğraf arşivini tekrar açmayı deneyebilirsin."
      );
    } finally {
      setIsPickingImage(false);
    }
  };

  // Kullanıcı bilgilerini doğrular ve kaydeder.
  const handleSave = async () => {
    if (savingRef.current || isSaving || isPickingImage) return;

    const normalizedUsername = username.trim();
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedBio = bio.trim();

    // Kullanıcı adı doğrulaması
    if (!/^[a-zA-Z0-9_]{3,30}$/.test(normalizedUsername)) {
      Alert.alert(
        "Geçersiz kullanıcı adı",
        "3-30 karakter kullan. Yalnızca harf, rakam ve alt çizgi kabul edilir."
      );
      return;
    }

    // E-posta doğrulaması
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      Alert.alert(
        "Geçersiz e-posta",
        "Geçerli bir e-posta adresi gir."
      );
      return;
    }

    // Biyografi uzunluğu
    if (normalizedBio.length > 160) {
      Alert.alert(
        "Biyografi çok uzun",
        "En fazla 160 karakter kullanabilirsin."
      );
      return;
    }

    setPhotoOptions(false);
    savingRef.current = true;
    setIsSaving(true);
    let photoSaved = false;

    try {
      const values = {
        username: normalizedUsername,
        email: normalizedEmail,
        bio: normalizedBio,
        avatarUrl,
      };
      if (token) {
        if (selectedPhoto) {
          setIsUploading(true);
          const body = new FormData();
          if (Platform.OS === "web") {
            if (!selectedPhoto.file) throw new Error("Fotoğrafı tekrar seçip yeniden dene.");
            body.append("file", selectedPhoto.file);
          } else {
            const file = new File(selectedPhoto.uri);
            if (!file.exists) throw new Error("Seçilen fotoğraf bulunamadı. Fotoğrafı tekrar seç.");
            if (file.size > 5 * 1024 * 1024) {
              throw new Error("Fotoğraf en fazla 5 MB olabilir.");
            }
            // Expo 58 fetch URI nesnesi yerine File/Blob içeriği bekler.
            body.append("file", file);
          }
          const uploadedUser = await request<AuthUser>("/users/me/avatar", "POST", body, token);
          setAvatarUrl(uploadedUser.profile_image_url);
          setSelectedPhoto(null);
          photoSaved = true;
          onAvatarUpdated?.(uploadedUser);
          setIsUploading(false);
        }
        const user = await request<AuthUser>("/users/me", "PATCH", {
          username: values.username,
          email: values.email,
          bio: values.bio,
          ...(removePhoto ? { profile_image_url: null } : {}),
        }, token);
        onUpdated?.(user);
      } else {
        await onSave(values);
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) onSessionExpired?.();
      Alert.alert(
        "Güncelleme başarısız",
        `${photoSaved ? "Fotoğrafın kaydedildi; diğer bilgiler kaydedilemedi. " : ""}${error instanceof Error ? error.message : "Bilgilerin kaydedilemedi. Tekrar deneyebilirsin."}`
      );
    } finally {
      savingRef.current = false;
      setIsUploading(false);
      setIsSaving(false);
    }
  };

  const avatarLetter =
    username.trim().charAt(0).toUpperCase() || "?";

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <BackButton onPress={requestCancel} disabled={isSaving || isPickingImage} />
          <Text accessibilityRole="header" style={[styles.heading, { flex: 1, marginBottom: 0 }]}>Profili Düzenle</Text>
        </View>

        {/* Profil fotoğrafı */}
        <View style={styles.avatarSection}>
          {avatarUrl ? (
            <Image
              source={{ uri: avatarUrl }}
              style={styles.avatar}
              accessibilityLabel="Seçilen profil fotoğrafı"
            />
          ) : (
            <View style={styles.avatarPlaceholder}>
              <Text style={styles.avatarLetter}>
                {avatarLetter}
              </Text>
            </View>
          )}

          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: avatarUrl ? photoOptions : undefined }}
            disabled={isSaving || isPickingImage}
            onPress={() => avatarUrl ? setPhotoOptions(!photoOptions) : void pickImage()}
            style={styles.photoPressable}
          >
            {isPickingImage ? (
              <ActivityIndicator color={palette.lilac} />
            ) : (
              <Text style={styles.photoButton}>
                {avatarUrl ? "Fotoğrafı düzenle" : "Fotoğraf ekle"}
              </Text>
            )}
          </Pressable>
          {photoOptions && avatarUrl && (
            <View style={styles.photoOptions}>
              <Pressable accessibilityRole="button" onPress={pickImage} style={styles.photoOption}>
                <Text style={styles.photoButton}>Değiştir</Text>
              </Pressable>
              <Pressable accessibilityRole="button" style={styles.photoOption} onPress={() => {
                setSelectedPhoto(null);
                setRemovePhoto(!!initialValues.avatarUrl);
                setAvatarUrl(null);
                setPhotoOptions(false);
              }}>
                <Text style={[styles.photoButton, { color: palette.error }]}>Kaldır</Text>
              </Pressable>
            </View>
          )}
          <Text style={styles.photoHint}>
            {removePhoto ? "Kaydettiğinde profil fotoğrafın kaldırılacak." : selectedPhoto ? "Yeni fotoğrafı yüklemek için değişiklikleri kaydet." : "JPEG, PNG veya WebP · En fazla 5 MB"}
          </Text>
        </View>

        {/* Kullanıcı adı */}
        <Text style={styles.label}>Kullanıcı Adı</Text>
        <TextInput
          style={styles.input}
          value={username}
          onChangeText={setUsername}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={30}
          editable={!isSaving}
          placeholder="Kullanıcı adı"
          placeholderTextColor={palette.subtle}
          accessibilityLabel="Kullanıcı adı"
        />

        {/* E-posta */}
        <Text style={styles.label}>E-posta Adresi</Text>
        <TextInput
          style={styles.input}
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          editable={!isSaving}
          placeholder="E-posta"
          placeholderTextColor={palette.subtle}
          accessibilityLabel="E-posta adresi"
        />

        {/* Biyografi */}
        <Text style={styles.label}>Biyografi</Text>
        <TextInput
          style={[styles.input, styles.bioInput]}
          value={bio}
          onChangeText={setBio}
          multiline
          maxLength={160}
          editable={!isSaving}
          textAlignVertical="top"
          placeholder="Kendinden bahset..."
          placeholderTextColor={palette.subtle}
          accessibilityLabel="Biyografi"
        />

        <Text style={styles.counter}>
          {bio.length}/160
        </Text>

        {/* Kaydet */}
        <Pressable
          style={[
            styles.saveButton,
            (isSaving || isPickingImage) && styles.disabled,
          ]}
          disabled={isSaving || isPickingImage}
          onPress={handleSave}
          accessibilityRole="button"
          accessibilityLabel={isUploading ? "Fotoğraf yükleniyor" : "Değişiklikleri kaydet"}
          accessibilityState={{ disabled: isSaving || isPickingImage, busy: isSaving }}
        >
          {isSaving ? (
            <View style={styles.savingContent}>
              <ActivityIndicator color={palette.charcoal} />
              <Text style={styles.buttonText}>{isUploading ? "Fotoğraf yükleniyor…" : "Kaydediliyor…"}</Text>
            </View>
          ) : (
            <Text style={styles.buttonText}>
              Değişiklikleri Kaydet
            </Text>
          )}
        </Pressable>

        {/* İptal */}
        <Pressable
          style={styles.cancelButton}
          disabled={isSaving || isPickingImage}
          onPress={requestCancel}
          accessibilityRole="button"
          accessibilityLabel="Düzenlemeyi iptal et"
        >
          <Text style={styles.cancelText}>İptal</Text>
        </Pressable>
      </ScrollView>
      <Modal transparent visible={confirmDiscard} animationType="fade" onRequestClose={() => setConfirmDiscard(false)}>
        <View style={styles.confirmBackdrop}>
          <View accessibilityViewIsModal style={styles.confirmCard}>
            <Text accessibilityRole="header" style={styles.label}>Kaydedilmemiş değişiklikler</Text>
            <Text style={styles.photoHint}>Çıkarsan bu değişiklikler kaybolacak.</Text>
            <Pressable accessibilityRole="button" style={styles.saveButton} onPress={() => setConfirmDiscard(false)}>
              <Text style={styles.buttonText}>Düzenlemeye devam et</Text>
            </Pressable>
            <Pressable accessibilityRole="button" style={styles.cancelButton} onPress={onCancel}>
              <Text style={{ color: palette.error }}>Değişiklikleri at</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  confirmBackdrop: { flex: 1, justifyContent: "center", alignItems: "center", padding: 20, backgroundColor: "rgba(0,0,0,0.6)" },
  confirmCard: { width: "100%", maxWidth: 360, padding: 20, gap: 12, borderRadius: 18, backgroundColor: palette.surface },

  photoHint: { color: palette.subtle, fontSize: 12, textAlign: "center", marginTop: 8, lineHeight: 18 },
  savingContent: { flexDirection: "row", alignItems: "center", gap: 10 },
  container: {
    flex: 1,
    backgroundColor: palette.charcoal,
  },
  content: {
    padding: 20,
    paddingBottom: 48,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
  },
  heading: {
    color: palette.text,
    fontSize: 28,
    fontWeight: "700",
    marginBottom: 25,
  },
  avatarSection: {
    alignItems: "center",
    marginBottom: 30,
  },
  avatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
  },
  avatarPlaceholder: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: palette.surfaceAccent,
    justifyContent: "center",
    alignItems: "center",
  },
  avatarLetter: {
    color: palette.mint,
    fontSize: 40,
    fontWeight: "700",
  },
  photoOptions: { flexDirection: "row", gap: 8 },
  photoOption: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: palette.surface,
  },
  photoPressable: {
    marginTop: 14,
    minHeight: 34,
    justifyContent: "center",
    alignItems: "center",
  },
  photoButton: {
    color: palette.lilac,
    fontWeight: "600",
    fontSize: 14,
  },
  label: {
    color: palette.muted,
    fontSize: 14,
    fontWeight: "600",
    marginBottom: 8,
  },
  input: {
    backgroundColor: palette.surface,
    borderRadius: 12,
    paddingHorizontal: 15,
    paddingVertical: 14,
    color: palette.text,
    fontSize: 15,
    marginBottom: 22,
    borderWidth: 1,
    borderColor: palette.border,
  },
  bioInput: {
    minHeight: 110,
  },
  counter: {
    color: palette.subtle,
    fontSize: 12,
    textAlign: "right",
    marginTop: -14,
    marginBottom: 28,
  },
  saveButton: {
    backgroundColor: palette.accent,
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: "center",
  },
  disabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: palette.charcoal,
    fontWeight: "700",
    fontSize: 15,
  },
  cancelButton: {
    paddingVertical: 18,
    alignItems: "center",
  },
  cancelText: {
    color: palette.muted,
    fontSize: 15,
  },
});

async function request<T>(path: string, method: string, body?: unknown, token?: string): Promise<T> {
  const baseUrl = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, "");
  if (!baseUrl) throw new Error("API adresi tanımlı değil. EXPO_PUBLIC_API_URL ayarını kontrol et.");
  const controller = new AbortController();
  const isUpload = body instanceof FormData;
  const timeout = setTimeout(() => controller.abort(), isUpload ? 45000 : 15000);
  try {
    const response = await expoFetch(`${baseUrl}${path}`, {
      method,
      headers: {
        Accept: "application/json",
        ...(body !== undefined && !isUpload ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: isUpload ? body : body === undefined ? undefined : JSON.stringify(body),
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
