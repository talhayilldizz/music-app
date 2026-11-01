export interface AuthUser {
  id: string;
  username: string;
  email: string;
  bio: string | null;
  profile_image_url: string | null;
  created_at: string;
}

export interface AuthSession {
  token: string;
  expiresAt: number;
  user: AuthUser;
}

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

async function request<T>(path: string, method: string, body?: unknown, token?: string): Promise<T> {
  const baseUrl = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, "");
  if (!baseUrl) throw new Error("API adresi tanımlı değil. EXPO_PUBLIC_API_URL ayarını kontrol et.");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        Accept: "application/json",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
    if (response.status === 204) return undefined as T;
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const detail = data?.detail;
      const message = typeof detail === "string" ? detail
        : response.status === 422 ? "Bilgilerin biçimini ve uzunluğunu kontrol et."
        : response.status === 429 ? "Çok fazla deneme yaptın. Bir süre sonra tekrar dene."
        : response.status === 401 ? "Oturumun sona erdi. Tekrar giriş yap."
        : "İşlem tamamlanamadı. Tekrar dene.";
      throw new ApiError(message, response.status);
    }
    if (data === null) throw new Error("Sunucudan geçersiz yanıt alındı.");
    return data as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (controller.signal.aborted) throw new Error("Sunucu yanıt vermedi. Tekrar dene.");
    throw new Error("Sunucuya bağlanılamadı. API adresini ve bağlantını kontrol et.");
  } finally {
    clearTimeout(timeout);
  }
}

export async function register(credentials: { username: string; email: string; password: string }): Promise<void> {
  await request("/auth/register", "POST", credentials);
}

export async function login(credentials: { email: string; password: string }): Promise<AuthSession> {
  const result = await request<{ access_token: string; expires_in: number }>("/auth/login", "POST", credentials);
  const expiresAt = Date.now() + result.expires_in * 1000;
  try {
    const user = await request<AuthUser>("/auth/me", "GET", undefined, result.access_token);
    return { token: result.access_token, expiresAt, user };
  } catch (error) {
    await logout(result.access_token).catch(() => undefined);
    throw error;
  }
}

export async function logout(token: string): Promise<void> {
  await request("/auth/logout", "POST", undefined, token);
}

export function updateProfile(token: string, values: {
  username: string; email: string; bio: string; profile_image_url: string | null;
}): Promise<AuthUser> {
  if (values.profile_image_url && !/^https?:\/\//i.test(values.profile_image_url)) {
    throw new Error("Fotoğraf yükleme henüz desteklenmiyor. Mevcut fotoğrafı koru veya kaldır.");
  }
  return request("/users/me", "PATCH", values, token);
}
