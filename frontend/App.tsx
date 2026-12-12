import ShareScreen from "./src/screens/ShareScreen";
import BottomNav, { mainTabs, type MainTab } from "./src/components/BottomNav";
import DiscoverScreen from "./src/screens/DiscoverScreen";
import PublicProfileScreen from "./src/screens/PublicProfileScreen";
import FollowListScreen from "./src/screens/FollowListScreen";
import { type FollowListKind } from "./src/lib/follow";
import PostDetailScreen from "./src/screens/PostDetailScreen";
import NotificationsScreen from "./src/screens/NotificationsScreen";
import { getUnreadCount } from "./src/lib/notifications";
import HomeScreen from "./src/screens/HomeScreen";
import ComingSoonScreen from "./src/screens/ComingSoonScreen";
import MessagesScreen from "./src/screens/MessagesScreen";
import ChatScreen from "./src/screens/ChatScreen";
import AccountSettingsScreen, { type AccountSettingsSection } from "./src/screens/AccountSettingsScreen";
import { getMessageCounts, type ChatUser, type MessageSection } from "./src/lib/messages";
import { palette } from "./src/lib/palette";
import { TabSwipeContext } from "./src/lib/TabSwipeContext";

import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, AppState, BackHandler, Pressable, Text, View, type GestureResponderEvent } from "react-native";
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

type SocialRoute =
  | { kind: "post"; postId: string }
  | { kind: "profile"; userId: string }
  | { kind: "list"; userId: string; list: FollowListKind }
  | { kind: "messages"; section: MessageSection }
  | { kind: "settings"; section: AccountSettingsSection }
  | { kind: "chat"; peer: ChatUser; fromProfile: boolean };
type AppScreen = "login" | "register" | "profile-preview";

const initialProfile: EditProfileValues = {
  username: "musiclover",
  email: "musiclover@example.com",
  bio: "Rock, alternatif müzik ve yeni şarkılar keşfetmeyi seviyorum.",
  avatarUrl: null,
};

export default function App() {
  const [routes, setRoutes] = useState<SocialRoute[]>([]);
  const [postsRevision, setPostsRevision] = useState(0);
  const [socialRevision, setSocialRevision] = useState(0);
  const route = routes[routes.length - 1];
  const openProfile = (userId: string) => setRoutes(old => [...old, { kind: "profile", userId }]);
  const openPost = (postId: string) => setRoutes(old => [...old, { kind: "post", postId }]);
  const openList = (userId: string, list: FollowListKind) => setRoutes(old => [...old, { kind: "list", userId, list }]);
  const openMessages = (section: MessageSection) => setRoutes(old => [...old, { kind: "messages", section }]);
  const openChat = (peer: ChatUser, fromProfile = false) => setRoutes(old => [...old, { kind: "chat", peer, fromProfile }]);
  const openSettings = (section: AccountSettingsSection) => setRoutes(old => [...old, { kind: "settings", section }]);
  const goBack = useCallback(() => setRoutes(old => old.slice(0, -1)), []);
  useEffect(() => {
    if (!routes.length) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      setRoutes(old => old.slice(0, -1)); return true;
    });
    return () => subscription.remove();
  }, [routes.length]);
  const [screen, setScreen] = useState<AppScreen>("login");
  const [profile, setProfile] =
    useState<EditProfileValues>(initialProfile);

  const [activeTab, setActiveTab] = useState<MainTab>("home");
  const [followStates, setFollowStates] = useState<Record<string, boolean>>({});
  const [profileNotice, setProfileNotice] = useState("");
  useEffect(() => {
    if (!profileNotice) return;
    const timer = setTimeout(() => setProfileNotice(""), 2000);
    return () => clearTimeout(timer);
  }, [profileNotice]);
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
    followerCount: session ? null : 128,
    followingCount: session ? null : 84,
    posts: [],
  };

  const swipeStart = useRef<{ x: number; y: number } | null>(null);
  const swipeBlocked = useRef(false);
  const blockTabSwipe = useCallback(() => { swipeBlocked.current = true; }, []);
  const selectTab = (tab: MainTab) => {
    setRoutes([]);
    setActiveTab(tab);
  };
  const startSwipe = ({ nativeEvent }: GestureResponderEvent) => {
    if (swipeBlocked.current) {
      swipeBlocked.current = false;
      swipeStart.current = null;
      return;
    }
    swipeStart.current = nativeEvent.touches.length === 1
      ? { x: nativeEvent.touches[0].pageX, y: nativeEvent.touches[0].pageY }
      : null;
  };
  const endSwipe = ({ nativeEvent }: GestureResponderEvent) => {
    const start = swipeStart.current;
    swipeStart.current = null;
    if (!start || nativeEvent.touches.length > 0) return;
    const end = nativeEvent.changedTouches[0];
    if (!end) return;
    const dx = end.pageX - start.x;
    const dy = end.pageY - start.y;
    if (Math.abs(dx) < 64 || Math.abs(dx) < 1.5 * Math.abs(dy)) return;
    const index = mainTabs.findIndex(({ key }) => key === activeTab);
    const next = mainTabs[index + (dx < 0 ? 1 : -1)];
    if (next) selectTab(next.key);
  };

  const sessionToken = session?.token;
  const [unread, setUnread] = useState(0);
  const [pendingRequests, setPendingRequests] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [unreadConversations, setUnreadConversations] = useState(0);
  const [notificationRevision, setNotificationRevision] = useState(0);
  const refreshUnread = useCallback(() => setNotificationRevision((old) => old + 1), []);

  useEffect(() => {
    if (!sessionToken) return;
    const controller = new AbortController();
    void getUnreadCount(sessionToken, controller.signal)
      .then(({ count }) => {
        if (!controller.signal.aborted) setUnread(count);
      })
      .catch(() => {
        // A temporary request failure keeps the last known count.
      });
    void getMessageCounts(sessionToken, controller.signal)
      .then(({ pending_requests, unread_messages, unread_conversations }) => {
        if (!controller.signal.aborted) {
          setPendingRequests(pending_requests);
          setUnreadMessages(unread_messages);
          setUnreadConversations(unread_conversations);
        }
      })
      .catch(() => {
        // A temporary request failure keeps the last known count.
      });
    return () => controller.abort();
  }, [sessionToken, activeTab, notificationRevision]);

  useEffect(() => {
    if (!sessionToken) return;
    const timer = setInterval(refreshUnread, 10000);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") refreshUnread();
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [refreshUnread, sessionToken]);
  const handleProfileLoaded = useCallback((user: AuthUser) => {
    setSession((current) => current && current.token === sessionToken ? { ...current, user } : current);
  }, [sessionToken]);

  const handleSave = async (
    updatedProfile: EditProfileValues
  ): Promise<void> => {
    setProfile(updatedProfile);
    setProfileNotice("Önizleme profili güncellendi.");
    setIsEditing(false);
  };

  const handleLogin = (authenticated: AuthSession): void => {
    setRoutes([]);
    setProfileNotice("");
    setFollowStates({});
    setUnread(0);
    setPendingRequests(0);
    setUnreadMessages(0);
    setUnreadConversations(0);
    setSession(authenticated);
    setActiveTab("home");
    setIsEditing(false);
  };

  const handleLogout = useCallback(() => {
    setRoutes([]);
    setSession(null);
    setIsEditing(false);
    setScreen("login");
  }, []);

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
            <TabSwipeContext.Provider value={!isEditing && !route ? blockTabSwipe : undefined}>
            <View
              style={{ flex: 1 }}
              onTouchStart={!isEditing && !route ? startSwipe : undefined}
              onTouchEnd={!isEditing && !route ? endSwipe : undefined}
              onTouchCancel={() => { swipeStart.current = null; }}
            >
              {session && (
                <View style={{ flex: 1, display: activeTab === "share" && !route && !isEditing ? "flex" : "none" }}>
                  <ShareScreen key={session.token} token={session.token} onSessionExpired={handleLogout}
                    onPublished={() => setPostsRevision(value => value + 1)}
                    onOpenProfile={() => selectTab("profile")} />
                </View>
              )}
              {activeTab === "discover" && (
                <View style={{ flex: 1, display: route ? "none" : "flex" }}>
                  <DiscoverScreen revision={socialRevision} followStates={followStates} token={session?.token} onOpenProfile={openProfile} onSessionExpired={handleLogout} />
                </View>
              )}
              {activeTab === "home" && !isEditing && (
                <View style={{ flex: 1, display: route ? "none" : "flex" }}>
                  <HomeScreen
                    active={!route}
                    token={session?.token}
                    viewerId={session?.user.id}
                    onOpenProfile={openProfile}
                    onSessionExpired={handleLogout}
                    pendingRequests={pendingRequests}
                    unreadConversations={unreadConversations}
                    onOpenMessages={session ? () => openMessages(!unreadConversations && pendingRequests ? "requests" : "chats") : undefined}
                  />
                </View>
              )}
              {session && !isEditing && routes.map((entry, index) => (
                <View key={index} style={{ flex: 1, display: index === routes.length - 1 ? "flex" : "none" }}>
                  {entry.kind === "post" ? (
                    <PostDetailScreen key={entry.postId} active={index === routes.length - 1} token={session.token} viewerId={session.user.id} postId={entry.postId}
                      onBack={goBack} onOpenProfile={openProfile} onSessionExpired={handleLogout} />
                  ) : entry.kind === "profile" ? (
                    <PublicProfileScreen postsRevision={postsRevision} token={session.token} userId={entry.userId} currentUserId={session.user.id} onBack={goBack} onList={openList} onSendMessage={(peer) => openChat(peer, true)} onChanged={(updated) => {
                      setFollowStates(old => ({ ...old, [updated.id]: updated.is_following }));
                      setSocialRevision(v => v + 1);
                    }} onSessionExpired={handleLogout} />
                  ) : entry.kind === "list" ? (
                    <FollowListScreen revision={entry.userId === session.user.id && entry.list === "following" ? socialRevision : 0} followStates={followStates} ownFollowing={entry.userId === session.user.id && entry.list === "following"} token={session.token} userId={entry.userId} kind={entry.list} onBack={goBack} onOpenProfile={openProfile} onSessionExpired={handleLogout} />
                  ) : entry.kind === "messages" ? (
                    <MessagesScreen token={session.token} viewerId={session.user.id} active={index === routes.length - 1} initialSection={entry.section} pendingRequests={pendingRequests} unreadMessages={unreadMessages} onBack={goBack} onOpenChat={openChat} onRequestsChanged={refreshUnread} onSessionExpired={handleLogout} />
                  ) : entry.kind === "settings" ? (
                    <AccountSettingsScreen section={entry.section} session={session} onBack={goBack} notice={profileNotice}
                      onOpen={openSettings} onEditProfile={() => { setProfileNotice(""); setIsEditing(true); }}
                      onSessionEnded={handleLogout} />
                  ) : (
                    <ChatScreen token={session.token} viewerId={session.user.id} peer={entry.peer} fromProfile={entry.fromProfile} unreadMessages={unreadMessages} onBack={goBack} onMessagesRead={refreshUnread} onSessionExpired={handleLogout} />
                  )}
                </View>
              ))}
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
                    setProfileNotice("Profilin güncellendi.");
                    setIsEditing(false);
                  }}
                  onSessionExpired={handleLogout}
                  onCancel={() => setIsEditing(false)}
                />
              ) : route ? null : activeTab === "profile" ? (
                <ProfileScreen
                  profile={profileData}
                  postsRevision={postsRevision}
                  notice={profileNotice}
                  onEdit={() => { setProfileNotice(""); setIsEditing(true); }}
                  onSettings={session ? () => openSettings("menu") : undefined}
                  onLogout={handleLogout}
                  onProfileLoaded={handleProfileLoaded}
                  token={session?.token}
                  userId={session?.user.id}
                  socialRevision={socialRevision}
                  onList={openList}
                />
              ) : activeTab === "home" || activeTab === "discover" || (activeTab === "share" && session) ? null : (
                activeTab === "notifications" && session ? (
                  <NotificationsScreen
                    key={session.token}
                    token={session.token}
                    onOpenProfile={openProfile}
                    onOpenPost={openPost}
                    onOpenSongRequests={() => openMessages("requests")}
                    onOpenSongChat={openChat}
                    onUnreadChanged={refreshUnread}
                    onSessionExpired={handleLogout}
                  />
                ) : <ComingSoonScreen title={activeTab === "share" ? "Şarkı paylaş" : "Bildirimler"} />
              )}
            </View>
            </TabSwipeContext.Provider>
            {!isEditing && !route && (
              <BottomNav activeTab={activeTab} onSelect={selectTab} unreadCount={session ? unread : 0} />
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
