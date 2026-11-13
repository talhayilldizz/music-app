import { ApiError } from "./auth";
import type { CatalogTrack } from "./posts";

export const musicGenres = {
  hip_hop: "Hip-Hop",
  pop: "Pop",
  rock: "Rock",
  trap: "Trap",
  drill: "Drill",
  alternative_rock: "Alternatif Rock",
  rb: "R&B",
} as const;

export interface MusicProfile {
  scores: Record<keyof typeof musicGenres, number>;
  comment: string;
  favorite_artists: CatalogTrack["artists"];
  favorite_tracks: CatalogTrack[];
}

type AnalysisRequest =
  | { source: "spotify" }
  | { source: "manual"; favorite_artist_ids: string[]; favorite_track_ids: string[] };

type AnalysisResult =
  | (MusicProfile & { status: "completed" })
  | { status: "needs_more_info"; question: string };

async function request<T>(
  token: string,
  signal: AbortSignal,
  analysis?: AnalysisRequest,
): Promise<T> {
  const base = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, "");
  if (!base) throw new Error("API adresi tanımlı değil.");

  const controller = new AbortController();
  const abort = () => controller.abort();
  signal.addEventListener("abort", abort);
  if (signal.aborted) abort();
  const timer = setTimeout(abort, analysis ? 65000 : 15000);

  try {
    const response = await fetch(`${base}/music-profile/${analysis ? "analyze" : "me"}`, {
      method: analysis ? "POST" : "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
        ...(analysis ? { "Content-Type": "application/json" } : {}),
      },
      body: analysis ? JSON.stringify(analysis) : undefined,
      signal: controller.signal,
    });
    if (response.ok) return await response.json() as T;

    const error = await response.json().catch(() => null);
    throw new ApiError(
      typeof error?.detail === "string" ? error.detail : "Müzik profili isteği tamamlanamadı.",
      response.status,
    );
  } catch (error) {
    if (error instanceof ApiError || signal.aborted) throw error;
    throw new Error(controller.signal.aborted
      ? "Sunucu zamanında yanıt vermedi. Profilini yenileyip sonucu kontrol et."
      : "Müzik profili alınamadı. Bağlantını kontrol et.");
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", abort);
  }
}

export const getMusicProfile = (token: string, signal: AbortSignal) =>
  request<MusicProfile | null>(token, signal);

export const analyzeMusicProfile = (token: string, input: AnalysisRequest, signal: AbortSignal) =>
  request<AnalysisResult>(token, signal, input);
