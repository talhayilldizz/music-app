import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Linking, Platform } from "react-native";
import { ApiError } from "../lib/auth";
import {
  connectSpotify,
  disconnectSpotify,
  getSpotifyStatus,
  type SpotifyConnection,
} from "../lib/spotify";

export function useSpotifyConnection(token?: string, onSessionExpired?: () => void, onConnected?: () => void) {
  const [connection, setConnection] = useState<SpotifyConnection | null>(null);
  const [checking, setChecking] = useState(!!token);
  const [action, setAction] = useState<"connect" | "disconnect" | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pendingUntil, setPendingUntil] = useState<number | null>(null);
  const pendingRef = useRef<number | null>(null);
  const previouslyConnected = useRef<boolean | null>(null);
  const statusRequest = useRef<AbortController | null>(null);
  const actionRequest = useRef<AbortController | null>(null);

  const updatePending = useCallback((value: number | null) => {
    pendingRef.current = value;
    setPendingUntil(value);
  }, []);

  const reportError = useCallback((caught: unknown) => {
    if (caught instanceof ApiError && caught.status === 401) {
      onSessionExpired?.();
      return;
    }
    setError(caught instanceof Error ? caught.message : "Spotify işlemi tamamlanamadı.");
  }, [onSessionExpired]);

  const refresh = useCallback(() => {
    if (!token || actionRequest.current || statusRequest.current) return;
    const controller = new AbortController();
    statusRequest.current = controller;
    return getSpotifyStatus(token, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      setError("");
      setConnection(result);
      if (result.connected && previouslyConnected.current !== true) onConnected?.();
      previouslyConnected.current = result.connected;
      if (result.connected && (!pendingRef.current || result.spotify_profile_url)) {
        if (pendingRef.current) setNotice("Spotify hesabın bağlandı.");
        updatePending(null);
      }
    }).catch(caught => {
      if (!controller.signal.aborted) {
        // Eski bir durumdan yeni bir işlem başlatma; önce yeniden sorgula.
        setConnection(null);
        reportError(caught);
      }
    }).finally(() => {
      if (statusRequest.current === controller) {
        statusRequest.current = null;
        setChecking(false);
      }
    });
  }, [token, reportError, updatePending, onConnected]);

  useEffect(() => {
    void refresh();

    const subscription = AppState.addEventListener("change", state => {
      if (state === "active") void refresh();
    });
    const onFocus = () => { void refresh(); };
    const onVisibility = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    if (Platform.OS === "web") {
      window.addEventListener("focus", onFocus);
      document.addEventListener("visibilitychange", onVisibility);
    }
    return () => {
      subscription.remove();
      if (Platform.OS === "web") {
        window.removeEventListener("focus", onFocus);
        document.removeEventListener("visibilitychange", onVisibility);
      }
      statusRequest.current?.abort();
      statusRequest.current = null;
      actionRequest.current?.abort();
      actionRequest.current = null;
    };
  }, [refresh]);

  // Callback açıkken yalnız ön planda kontrol et; süresi bitince dur.
  useEffect(() => {
    if (!pendingUntil) return;
    const timer = setInterval(() => {
      if (Date.now() >= pendingUntil) {
        updatePending(null);
        setNotice("Bağlama isteğinin süresi doldu. Durumu kontrol edip yeniden deneyebilirsin.");
      }
      const visible = Platform.OS === "web"
        ? document.visibilityState === "visible"
        : AppState.currentState === "active";
      if (visible) void refresh();
    }, 5000);
    return () => clearInterval(timer);
  }, [pendingUntil, refresh, updatePending]);

  const connect = async () => {
    if (!token || !connection || (connection.connected && connection.spotify_profile_url) || actionRequest.current) return;
    // Web'de kullanıcı tıklaması sırasında aç; await sonrası popup engellenebilir.
    const popup = Platform.OS === "web" ? window.open("", "_blank") : null;
    if (Platform.OS === "web" && !popup) {
      setError("Spotify izin ekranı açılamadı. Açılır pencerelere izin verip tekrar dene.");
      return;
    }
    if (popup) popup.opener = null;

    const controller = new AbortController();
    actionRequest.current = controller;
    statusRequest.current?.abort();
    statusRequest.current = null;
    setChecking(false);
    setAction("connect");
    setError("");
    setNotice("");
    try {
      const result = await connectSpotify(token, controller.signal);
      if (controller.signal.aborted) { popup?.close(); return; }
      updatePending(Date.parse(result.expires_at));
      if (popup) {
        if (popup.closed) throw new Error("İzin sekmesi kapatıldı. Yeniden bağlamayı deneyebilirsin.");
        popup.location.replace(result.authorization_url);
      } else {
        await Linking.openURL(result.authorization_url);
      }
    } catch (caught) {
      popup?.close();
      if (!controller.signal.aborted) {
        updatePending(null);
        reportError(caught);
      }
    } finally {
      if (actionRequest.current === controller) {
        actionRequest.current = null;
        setAction(null);
      }
    }
  };

  const disconnect = async () => {
    if (!token || !connection?.connected || actionRequest.current) return;
    const controller = new AbortController();
    actionRequest.current = controller;
    statusRequest.current?.abort();
    statusRequest.current = null;
    setChecking(false);
    setAction("disconnect");
    setError("");
    setNotice("");
    try {
      await disconnectSpotify(token, controller.signal);
      if (controller.signal.aborted) return;
      setConnection({ connected: false, spotify_user_id: null, spotify_profile_url: null, connected_at: null });
      previouslyConnected.current = false;
      updatePending(null);
      setNotice("Spotify bağlantın kaldırıldı.");
    } catch (caught) {
      if (!controller.signal.aborted) {
        setConnection(null);
        reportError(caught);
      }
    } finally {
      if (actionRequest.current === controller) {
        actionRequest.current = null;
        setAction(null);
      }
    }
  };

  const checkConnection = () => {
    if (!token || actionRequest.current) return;
    setChecking(true);
    void refresh();
  };

  return { connection, checking, action, error, notice, pendingUntil, refresh: checkConnection, connect, disconnect };
}
