import BottomNav, { type MainTab } from "./src/components/BottomNav";
import HomeScreen from "./src/screens/HomeScreen";
import ComingSoonScreen from "./src/screens/ComingSoonScreen";
import { palette } from "./src/lib/palette";

import { useCallback, useEffect, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { type AuthSession, type AuthUser } from "./src/lib/auth";
import {
  SafeAreaProvider,
  SafeAreaView,
} from "react-native-safe-area-context";

import ProfileScreen, {
  type ProfileData,
} from "./src/screens/ProfileScreen";

import EditProfileScreen, {
  type EditProfileValues,
} from "./src/screens/EditProfileScreen";

import LoginScreen from "./src/screens/LoginScreen";
import RegisterScreen from "./src/screens/RegisterScreen";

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

  const [activeTab, setActiveTab] = useState<MainTab>("home");
  const [isEditing, setIsEditing] = useState(false);
  const [session, setSession] = useState<AuthSession | null>(null);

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

  const sessionToken = session?.token;
  const handleProfileLoaded = useCallback((user: AuthUser) => {
    setSession((current) => current && current.token === sessionToken ? { ...current, user } : current);
  }, [sessionToken]);

  const handleSave = async (
    updatedProfile: EditProfileValues
  ): Promise<void> => {
    setProfile(updatedProfile);
    setIsEditing(false);
  };

  const handleLogin = (authenticated: AuthSession): void => {
    setSession(authenticated);
    setActiveTab("home");
    setIsEditing(false);
  };

  const handleLogout = () => {
    setSession(null);
    setIsEditing(false);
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

        {session || (screen === "profile-preview" && __DEV__) ? (
          <View style={{ flex: 1 }}>
            {isEditing ? (
              <EditProfileScreen
                initialValues={displayedProfile}
                token={session?.token}
                onSave={handleSave}
                onAvatarUpdated={(user) => {
                  setSession((current) => current && current.token === session?.token ? { ...current, user } : current);
                }}
                onUpdated={(user) => {
                  setSession((current) => current && current.token === session?.token ? { ...current, user } : current);
                  setIsEditing(false);
                }}
                onSessionExpired={handleLogout}
                onCancel={() => setIsEditing(false)}
              />
            ) : activeTab === "home" ? (
              <HomeScreen />
            ) : activeTab === "profile" ? (
              <ProfileScreen
                profile={profileData}
                onEdit={() => setIsEditing(true)}
                onLogout={handleLogout}
                onProfileLoaded={handleProfileLoaded}
                token={session?.token}
              />
            ) : (
              <ComingSoonScreen title={activeTab === "discover" ? "Keşfet" : activeTab === "share" ? "Şarkı paylaş" : "Bildirimler"} />
            )}
            {!isEditing && (
              <BottomNav activeTab={activeTab} onSelect={setActiveTab} />
            )}
            {!session && !isEditing && (
              <Pressable onPress={handleLogout} accessibilityRole="button" style={{ alignItems: "center", padding: 8 }}>
                <Text style={{ color: palette.muted, fontSize: 11 }}>Önizlemeden çık</Text>
              </Pressable>
            )}
          </View>
        ) : screen === "login" ? (
          <View style={{ flex: 1 }}>
            <LoginScreen
              onSuccess={handleLogin}
              onGoToRegister={() => setScreen("register")}
            />

            {__DEV__ && (
              <Pressable
                onPress={() => { setActiveTab("home"); setScreen("profile-preview"); }}
                accessibilityRole="button"
                style={{ alignItems: "center", paddingVertical: 14 }}
              >
                <Text style={{ color: palette.muted }}>
                  Geliştirici: Uygulama önizlemesi
                </Text>
              </Pressable>
            )}
          </View>
        ) : screen === "register" ? (
          <RegisterScreen
            onGoToLogin={() => setScreen("login")}
          />
        ) : null}

      </SafeAreaView>
    </SafeAreaProvider>
  );
}
