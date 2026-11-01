
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import {
  SafeAreaProvider,
  SafeAreaView,
} from "react-native-safe-area-context";

import ProfileScreen, {
  type ProfileData,
} from "./src/app/ProfileScreen";

import EditProfileScreen, {
  type EditProfileValues,
} from "./src/app/EditProfileScreen";

import LoginScreen from "./src/app/LoginScreen";
import RegisterScreen from "./src/app/RegisterScreen";

type AppScreen = "login" | "register" | "profile-preview";

const initialProfile: EditProfileValues = {
  username: "musiclover",
  email: "musiclover@example.com",
  bio: "Rock, alternatif müzik ve yeni şarkılar keşfetmeyi seviyorum.",
  avatarUrl: null,
};

export default function App() {
  const [screen, setScreen] = useState<AppScreen>("login");
  const [profile, setProfile] =
    useState<EditProfileValues>(initialProfile);

  const [isEditing, setIsEditing] = useState(false);

  const profileData: ProfileData = {
    username: profile.username,
    bio: profile.bio,
    avatarUrl: profile.avatarUrl,
    followerCount: 128,
    followingCount: 84,
    posts: [],
  };

  const handleSave = async (
    updatedProfile: EditProfileValues
  ): Promise<void> => {
    // Geçici kayıt: yalnızca uygulama belleğini günceller.
    setProfile(updatedProfile);
    setIsEditing(false);
  };

  const handleLogin = async (): Promise<void> => {
    throw new Error("Giriş API bağlantısı henüz yapılmadı.");
  };

  const handleRegister = async (): Promise<void> => {
    throw new Error("Kayıt API bağlantısı henüz yapılmadı.");
  };

  return (
    <SafeAreaProvider>
      <SafeAreaView
        style={{
          flex: 1,
          backgroundColor: "#101116",
        }}
      >

        {screen === "login" ? (
          <View style={{ flex: 1 }}>
            <LoginScreen
              onSubmit={handleLogin}
              onGoToRegister={() => setScreen("register")}
            />

            {__DEV__ && (
              <Pressable
                onPress={() => setScreen("profile-preview")}
                accessibilityRole="button"
                style={{ alignItems: "center", paddingVertical: 14 }}
              >
                <Text style={{ color: "#A4A6B0" }}>
                  Geliştirici: Profil önizlemesi
                </Text>
              </Pressable>
            )}
          </View>
        ) : screen === "register" ? (
          <RegisterScreen
            onSubmit={handleRegister}
            onGoToLogin={() => setScreen("login")}
          />
        ) : screen === "profile-preview" && __DEV__ ? (
          <View style={{ flex: 1 }}>
            {isEditing ? (
              <EditProfileScreen
                initialValues={profile}
                onSave={handleSave}
                onCancel={() => setIsEditing(false)}
              />
            ) : (
              <ProfileScreen
                profile={profileData}
                onEdit={() => setIsEditing(true)}
              />
            )}

            <Pressable
              onPress={() => {
                setIsEditing(false);
                setScreen("login");
              }}
              accessibilityRole="button"
              style={{ alignItems: "center", paddingVertical: 14 }}
            >
              <Text style={{ color: "#A4A6B0" }}>
                Önizlemeden çık
              </Text>
            </Pressable>
          </View>
        ) : null}

      </SafeAreaView>
    </SafeAreaProvider>
  );
}
