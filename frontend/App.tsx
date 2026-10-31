
import { useState } from "react";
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

const initialProfile: EditProfileValues = {
  username: "musiclover",
  email: "musiclover@example.com",
  bio: "Rock, alternatif müzik ve yeni şarkılar keşfetmeyi seviyorum.",
  avatarUrl: null,
};

export default function App() {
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

  return (
    <SafeAreaProvider>
      <SafeAreaView
        style={{
          flex: 1,
          backgroundColor: "#101116",
        }}
      >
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
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
