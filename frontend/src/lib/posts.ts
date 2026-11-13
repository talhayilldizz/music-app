import { ApiError } from "./auth";

export interface CatalogTrack {
  id: string;
  title: string;
  album_name: string | null;
  cover_image_url: string | null;
  spotify_url: string;
  artists: { id: string; name: string }[];
}
export interface MusicPost {
  id: string;
  user_id: string;
  username: string;
  caption: string | null;
  created_at: string;
  track: CatalogTrack;
}
export interface PostPage {
  items: MusicPost[];
  total: number;
  next_offset: number | null;
}
export interface SearchPage {
  items: CatalogTrack[];
  next_offset: number | null;
}

async function request<T>(
  token: string,
  path: string,
  method = "GET",
  body?: unknown,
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
  if (signal?.aborted) abort();
  // A publish can involve a Spotify token request followed by a track request.
  const timeout = setTimeout(abort, 35000);
  try {
    const response = await fetch(`${base}${path}`, {
      method,
      cache: "no-store",
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (response.ok && response.status === 204) return undefined as T;
    const data = await response.json().catch(() => null);
    if (!response.ok)
      throw new ApiError(
        response.status === 401
          ? "Oturumun sona erdi. Tekrar giriş yap."
          : response.status === 422
            ? "Şarkıyı ve açıklama uzunluğunu kontrol et."
            : typeof data?.detail === "string"
              ? data.detail
              : "İşlem tamamlanamadı. Tekrar dene.",
        response.status,
      );
    if (!data) throw new Error("Sunucudan geçersiz yanıt alındı.");
    return data as T;
  } catch (error) {
    if (signal?.aborted || error instanceof ApiError) throw error;
    throw new Error(
      controller.signal.aborted
        ? "Yanıt gecikti. Aynı paylaşımı güvenle tekrar deneyebilirsin."
        : "Bağlantı kurulamadı. Tekrar dene.",
    );
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abort);
  }
}
export const searchTracks = (
  token: string,
  query: string,
  offset: number,
  signal?: AbortSignal,
) =>
  request<SearchPage>(
    token,
    `/spotify/tracks/search?q=${encodeURIComponent(query)}&limit=10&offset=${offset}`,
    "GET",
    undefined,
    signal,
  );
export const searchArtists = (token: string, query: string, signal?: AbortSignal) =>
  request<CatalogTrack["artists"]>(
    token,
    `/spotify/artists/search?q=${encodeURIComponent(query)}`,
    "GET",
    undefined,
    signal,
  );
export const createPost = (
  token: string,
  requestId: string,
  trackId: string,
  caption: string,
) =>
  request<MusicPost>(token, "/posts", "POST", {
    request_id: requestId,
    spotify_track_id: trackId,
    caption: caption.trim() || null,
  });
export const getPosts = (
  token: string,
  userId: string,
  offset: number,
  signal?: AbortSignal,
) =>
  request<PostPage>(
    token,
    `/users/${encodeURIComponent(userId)}/posts?limit=20&offset=${offset}`,
    "GET",
    undefined,
    signal,
  );
export const deletePost = (token: string, postId: string) =>
  request<void>(token, `/posts/${encodeURIComponent(postId)}`, "DELETE");

// This identifier only deduplicates retries. Authorization always comes from JWT.
export function newRequestId(): string {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(
    /[xy]/g,
    (character) => {
      const value = Math.floor(Math.random() * 16);
      return (character === "x" ? value : (value & 3) | 8).toString(16);
    },
  );
}
