import { ApiError } from "./auth";
import type { CatalogTrack } from "./posts";

export interface ChatUser {
  id: string;
  username: string;
  profile_image_url: string | null;
}

export interface SongMessage {
  id: string;
  sender_id: string;
  sent_at: string;
  track: CatalogTrack;
}

export interface Conversation {
  peer: ChatUser;
  last_message: SongMessage;
  unread_count: number;
}

export interface SongRequest {
  id: string;
  sender: ChatUser;
  created_at: string;
  track: CatalogTrack;
}

interface OffsetPage<T> {
  items: T[];
  next_offset: number | null;
}

export interface SongHistory {
  peer: ChatUser;
  items: SongMessage[];
  next_before: string | null;
}

export type RequestDecision = "accepted" | "rejected";
export type MessageSection = "chats" | "requests";
interface SendResult {
  id: string;
  status: "sent" | "pending" | RequestDecision;
}

async function request<T>(token: string, path: string, signal?: AbortSignal, method = "GET", body?: object): Promise<T> {
  const base = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, "");
  if (!base) throw new Error("API adresi tanımlı değil.");
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener("abort", abort);
  if (signal?.aborted) abort();
  const timeout = setTimeout(abort, 35000);
  try {
    const response = await fetch(`${base}/messages${path}`, {
      method,
      signal: controller.signal,
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
        ...(body && { "Content-Type": "application/json" }),
      },
      ...(body && { body: JSON.stringify(body) }),
    });
    if (response.status === 204) return undefined as T;
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const detail = response.status === 401 ? "Oturumun sona erdi. Tekrar giriş yap."
        : typeof data?.detail === "string" ? data.detail : "Mesaj işlemi tamamlanamadı.";
      throw new ApiError(detail, response.status);
    }
    if (!data) throw new Error("Sunucudan geçersiz yanıt alındı.");
    return data as T;
  } catch (reason) {
    if (signal?.aborted || reason instanceof ApiError) throw reason;
    if (controller.signal.aborted) throw new Error("Sunucu yanıtı gecikti. Tekrar dene.");
    if (reason instanceof TypeError) throw new Error("Bağlantı kurulamadı. Tekrar dene.");
    throw reason;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abort);
  }
}

export const getConversations = (token: string, offset: number, signal?: AbortSignal) =>
  request<OffsetPage<Conversation>>(token, `?offset=${offset}`, signal);

export const getSongRequests = (token: string, offset: number, signal?: AbortSignal) =>
  request<OffsetPage<SongRequest>>(token, `/requests?offset=${offset}`, signal);

export const getMessageCounts = (token: string, signal?: AbortSignal) =>
  request<{ pending_requests: number; unread_messages: number }>(token, "/counts", signal);

export const getSongHistory = (token: string, peerId: string, before: string | null, signal?: AbortSignal) =>
  request<SongHistory>(token, `/with/${encodeURIComponent(peerId)}${before ? `?before=${encodeURIComponent(before)}` : ""}`, signal);

export const markSongHistoryRead = (token: string, peerId: string, through: string, signal?: AbortSignal) =>
  request<void>(token, `/with/${encodeURIComponent(peerId)}/read`, signal, "PATCH", { through });

export const sendSong = (token: string, receiverId: string, trackId: string, requestId: string, signal?: AbortSignal) =>
  request<SendResult>(token, "", signal, "POST", {
    receiver_id: receiverId, spotify_track_id: trackId, request_id: requestId,
  });

export const decideSongRequest = (token: string, id: string, status: RequestDecision, signal?: AbortSignal) =>
  request<SendResult>(token, `/requests/${encodeURIComponent(id)}`, signal, "PATCH", { status });
