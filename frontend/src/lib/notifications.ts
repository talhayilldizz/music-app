import { request } from "./follow";

export interface Notification {
  id: string;
  actor_id: string;
  post_id: string | null;
  username: string;
  profile_image_url: string | null;
  type: "follow" | "spotify_connected" | "post_like" | "post_comment" | "song_request" | "song_message" | "conversation_started";
  created_at: string;
  read_at: string | null;
}

interface NotificationPage {
  items: Notification[];
  next_offset: number | null;
}

export const getNotifications = (token: string, offset: number, signal?: AbortSignal) =>
  request<NotificationPage>(token, `/notifications?offset=${offset}`, "GET", signal);

export const getUnreadCount = (token: string, signal?: AbortSignal) =>
  request<{ count: number }>(token, "/notifications/unread-count", "GET", signal);

export const markNotificationRead = (token: string, id: string) =>
  request<void>(token, `/notifications/${encodeURIComponent(id)}/read`, "PATCH");

export const markAllNotificationsRead = (token: string) =>
  request<void>(token, "/notifications/read-all", "PATCH");
