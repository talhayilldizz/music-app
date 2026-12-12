import { ApiError } from "./auth";
import type { MusicProfile } from "./musicProfile";

export interface PublicUserRead {
  id: string;
  username: string;
  bio: string | null;
  profile_image_url: string | null;
  is_following: boolean;
}
export interface ProfileBadge {
  id: string;
  name: string;
  description: string | null;
  icon_url: string | null;
  earned_at: string | null;
}

export interface PublicUserProfileRead extends PublicUserRead {
  followers_count: number;
  following_count: number;
  spotify_connected: boolean;
  spotify_profile_url: string | null;
  spotify_visible: boolean;
  music_profile: MusicProfile | null;
  music_compatibility: number | null;
  badges?: ProfileBadge[];
}
export type FollowListKind = "followers" | "following";
export const PAGE_SIZE = 20;

export interface SuggestedUserRead extends PublicUserRead {
  common_connections_count: number;
  music_match: boolean;
}

export interface UserSuggestionsRead {
  items: SuggestedUserRead[];
  next_offset: number | null;
}

export async function request<T>(
  token: string,
  path: string,
  method = "GET",
  signal?: AbortSignal,
): Promise<T> {
  const base = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, "");
  if (!base)
    throw new Error(
      "API adresi tanımlı değil. EXPO_PUBLIC_API_URL ayarını kontrol et.",
    );
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener("abort", abort);
  if (signal?.aborted) controller.abort();
  const timer = setTimeout(abort, 15000);
  try {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
      signal: controller.signal,
    });
    if (response.ok && response.status === 204) return undefined as T;
    const data = await response.json().catch(() => null);
    if (!response.ok)
      throw new ApiError(
        response.status === 401
          ? "Oturumun sona erdi. Tekrar giriş yap."
          : response.status === 404
            ? (typeof data?.detail === "string" ? data.detail : "Kullanıcı bulunamadı.")
            : response.status === 429
              ? "Çok fazla istek. Bir süre sonra tekrar dene."
              : typeof data?.detail === "string"
                ? data.detail
                : "İşlem tamamlanamadı. Tekrar dene.",
        response.status,
      );
    if (data === null) throw new Error("Sunucudan geçersiz yanıt alındı.");
    return data as T;
  } catch (error) {
    if (signal?.aborted || error instanceof ApiError) throw error;
    throw new Error(
      controller.signal.aborted
        ? "Sunucu yanıt vermedi. Tekrar dene."
        : "Sunucuya bağlanılamadı. Bağlantını kontrol et.",
    );
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}
const userPath = (id: string) => `/users/${encodeURIComponent(id)}`;
export const getUserSuggestions = (token: string, offset: number, signal?: AbortSignal) =>
  request<UserSuggestionsRead>(token, `/users/suggestions?limit=${PAGE_SIZE}&offset=${offset}`, "GET", signal);
export const searchUsers = (
  token: string,
  query: string,
  signal?: AbortSignal,
) =>
  request<PublicUserRead[]>(
    token,
    `/users/search?q=${encodeURIComponent(query)}&limit=${PAGE_SIZE}`,
    "GET",
    signal,
  );
export const getPublicProfile = (
  token: string,
  id: string,
  signal?: AbortSignal,
) => request<PublicUserProfileRead>(token, userPath(id), "GET", signal);
export const getFollowList = (
  token: string,
  id: string,
  kind: FollowListKind,
  offset: number,
  signal?: AbortSignal,
) =>
  request<PublicUserRead[]>(
    token,
    `${userPath(id)}/${kind}?limit=${PAGE_SIZE}&offset=${offset}`,
    "GET",
    signal,
  );
export const setFollowing = (
  token: string,
  id: string,
  following: boolean,
  signal?: AbortSignal,
) =>
  request<void>(
    token,
    `${userPath(id)}/follow`,
    following ? "POST" : "DELETE",
    signal,
  );
