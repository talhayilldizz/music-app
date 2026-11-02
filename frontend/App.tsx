import { palette } from "./src/constants/palette";

import { useEffect, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { ApiError, login, logout, register, updateProfile, type AuthSession } from "./src/services/auth";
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

import LoginScreen, { type LoginCredentials } from "./src/app/LoginScreen";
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
  const [session, setSession] = useState<AuthSession | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  useEffect(() => {
    if (!session) return;
    const timer = setTimeout(() => {
      setSession(null);
      setIsEditing(false);
      setScreen("login");
      Alert.alert("Oturum sona erdi", "Tekrar giriş yapabilirsin.");
    }, Math.max(0, session.expiresAt - Date.now()));
    return () => clearTimeout(timer);
  }, [session]);

  const displayedProfile = session ? {
    username: session.user.username,
    email: session.user.email,
    bio: session.user.bio ?? "",
    avatarUrl: session.user.profile_image_url,
  } : profile;

  const profileData: ProfileData = {
    username: displayedProfile.username,
    bio: displayedProfile.bio,
    avatarUrl: displayedProfile.avatarUrl,
    followerCount: session ? 0 : 128,
    followingCount: session ? 0 : 84,
    posts: [],
  };

  const handleSave = async (
    updatedProfile: EditProfileValues
  ): Promise<void> => {
    if (session) {
      try {
        const user = await updateProfile(session.token, {
          username: updatedProfile.username,
          email: updatedProfile.email,
          bio: updatedProfile.bio,
          profile_image_url: updatedProfile.avatarUrl,
        });
        setSession((current) => current?.token === session.token ? { ...current, user } : current);
        setIsEditing(false);
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          setSession(null);
          setScreen("login");
          setIsEditing(false);
        }
        throw error;
      }
      return;
    }
    setProfile(updatedProfile);
    setIsEditing(false);
  };

  const handleLogin = async (credentials: LoginCredentials): Promise<void> => {
    const authenticated = await login(credentials);
    setSession(authenticated);
    setIsEditing(false);
  };

  const handleLogout = async (): Promise<void> => {
    if (!session || isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      await logout(session.token);
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401)) {
        Alert.alert("Çıkış yapılamadı", error instanceof Error ? error.message : "Tekrar dene.");
        return;
      }
    } finally {
      setIsLoggingOut(false);
    }
    setSession(null);
    setScreen("login");
  };

  return (
    <SafeAreaProvider>
      <SafeAreaView
        style={{
          flex: 1,
          backgroundColor: palette.charcoal,
        }}
      >

        {session ? (
          <View style={{ flex: 1 }}>
            {isEditing ? (
              <EditProfileScreen initialValues={displayedProfile} onSave={handleSave} onCancel={() => setIsEditing(false)} />
            ) : (
              <ProfileScreen profile={profileData} onEdit={() => setIsEditing(true)} />
            )}
            {!isEditing && (
            <Pressable
              onPress={() => void handleLogout()}
              disabled={isLoggingOut}
              accessibilityRole="button"
              style={{ alignItems: "center", paddingVertical: 14 }}
            >
              <Text style={{ color: palette.muted }}>{isLoggingOut ? "Çıkış yapılıyor…" : "Çıkış Yap"}</Text>
            </Pressable>
            )}
          </View>
        ) : screen === "login" ? (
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
                <Text style={{ color: palette.muted }}>
                  Geliştirici: Profil önizlemesi
                </Text>
              </Pressable>
            )}
          </View>
        ) : screen === "register" ? (
          <RegisterScreen
            onSubmit={register}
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
              <Text style={{ color: palette.muted }}>
                Önizlemeden çık
              </Text>
            </Pressable>
          </View>
        ) : null}

      </SafeAreaView>
    </SafeAreaProvider>
  );
}
