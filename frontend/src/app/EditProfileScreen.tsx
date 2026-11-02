import { palette } from "../constants/palette";

import { useState } from "react";
import * as ImagePicker from "expo-image-picker";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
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
  onCancel: () => void;
  onSave: (values: EditProfileValues) => Promise<void>;
}

export default function EditProfileScreen({
  initialValues,
  onCancel,
  onSave,
}: EditProfileScreenProps) {
  const [username, setUsername] = useState(initialValues.username);
  const [email, setEmail] = useState(initialValues.email);
  const [bio, setBio] = useState(initialValues.bio);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(
    initialValues.avatarUrl
  );

  const [isSaving, setIsSaving] = useState(false);
  const [isPickingImage, setIsPickingImage] = useState(false);

  // Telefonda fotoğraf arşivini açar.
  const pickImage = async () => {
    if (isSaving || isPickingImage) return;

    setIsPickingImage(true);

    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });

      if (!result.canceled && result.assets.length > 0) {
        setAvatarUrl(result.assets[0].uri);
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
    if (isSaving || isPickingImage) return;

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

    setIsSaving(true);

    try {
      await onSave({
        username: normalizedUsername,
        email: normalizedEmail,
        bio: normalizedBio,
        avatarUrl,
      });
    } catch (error) {
      Alert.alert(
        "Güncelleme başarısız",
        error instanceof Error ? error.message : "Bilgilerin kaydedilemedi. Tekrar deneyebilirsin."
      );
    } finally {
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
        <Text style={styles.heading}>Profili Düzenle</Text>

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
            accessibilityLabel="Profil fotoğrafını değiştir"
            disabled={isSaving || isPickingImage}
            onPress={pickImage}
            style={styles.photoPressable}
          >
            {isPickingImage ? (
              <ActivityIndicator color={palette.lilac} />
            ) : (
              <Text style={styles.photoButton}>
                Profil Fotoğrafını Değiştir
              </Text>
            )}
          </Pressable>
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
          accessibilityLabel="Değişiklikleri kaydet"
        >
          {isSaving ? (
            <ActivityIndicator color={palette.text} />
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
          onPress={onCancel}
          accessibilityRole="button"
          accessibilityLabel="Düzenlemeyi iptal et"
        >
          <Text style={styles.cancelText}>İptal</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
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
    backgroundColor: palette.lilac,
    justifyContent: "center",
    alignItems: "center",
  },
  avatarLetter: {
    color: palette.charcoal,
    fontSize: 40,
    fontWeight: "700",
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
    backgroundColor: palette.lilac,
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
