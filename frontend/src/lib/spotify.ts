import { ApiError } from "./auth";

export interface SpotifyConnection {
  connected: boolean;
  spotify_user_id: string | null;
  spotify_profile_url: string | null;
  connected_at: string | null;
}

export interface SpotifyAuthorization {
  authorization_url: string;
  expires_at: string;
}

async function request<T>(
  token: string,
  path: string,
  method: "GET" | "POST" | "DELETE",
  signal?: AbortSignal,
): Promise<T> {
  const base = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, "");
  if (!base) throw new Error("API adresi tanımlı değil. EXPO_PUBLIC_API_URL ayarını kontrol et.");

  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener("abort", abort);
  if (signal?.aborted) abort();
  const timer = setTimeout(abort, 15000);

  try {
    let response: Response;
    try {
      response = await fetch(`${base}/spotify/${path}`, {
        method,
        headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
        signal: controller.signal,
        cache: "no-store",
      });
    } catch (error) {
      if (signal?.aborted) throw error;
      throw new Error(controller.signal.aborted
        ? "Sunucu yanıt vermedi. Bağlantı durumunu yeniden kontrol et."
        : "Sunucuya bağlanılamadı. Bağlantını kontrol et.");
    }

    if (response.ok && response.status === 204) return undefined as T;
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      throw new ApiError(
        response.status === 401 ? "Oturumun sona erdi. Tekrar giriş yap."
          : response.status === 429 ? "Çok fazla istek. Bir süre sonra tekrar dene."
          : typeof data?.detail === "string" ? data.detail
          : "Spotify işlemi tamamlanamadı. Tekrar dene.",
        response.status,
      );
    }
    if (data === null) throw new Error("Sunucudan geçersiz Spotify yanıtı alındı.");
    return data as T;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}

export const getSpotifyStatus = (token: string, signal?: AbortSignal) =>
  request<SpotifyConnection>(token, "status", "GET", signal);

export const disconnectSpotify = (token: string, signal?: AbortSignal) =>
  request<void>(token, "disconnect", "DELETE", signal);

export async function connectSpotify(token: string, signal?: AbortSignal) {
  const data = await request<SpotifyAuthorization>(token, "connect", "POST", signal);
  // Yalnız Spotify'ın izin ekranını aç; hatalı bir API yanıtına yönlendirme yapma.
  let url: URL;
  try {
    url = new URL(data.authorization_url);
  } catch {
    throw new Error("Spotify izin bağlantısı geçersiz. Tekrar dene.");
  }
  if (url.origin !== "https://accounts.spotify.com"
    || url.pathname !== "/authorize" || url.username || url.password || url.hash
    || !Number.isFinite(Date.parse(data.expires_at))
    || Date.parse(data.expires_at) <= Date.now()) {
    throw new Error("Spotify izin bağlantısı geçersiz veya süresi dolmuş. Tekrar dene.");
  }
  return data;
}
