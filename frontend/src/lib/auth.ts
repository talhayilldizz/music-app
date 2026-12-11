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

export const getAccount = (token: string) => requestAccount<AuthUser>(token, "/auth/me", "GET");

export const logoutAccount = (token: string) => requestAccount<void>(token, "/auth/logout", "POST");

export const changeAccountPassword = (token: string, currentPassword: string, newPassword: string) =>
  requestAccount<void>(token, "/auth/change-password", "POST", {
    current_password: currentPassword,
    new_password: newPassword,
  });

export const deleteAccount = (token: string, currentPassword: string) =>
  requestAccount<void>(token, "/auth/delete-account", "POST", {
    current_password: currentPassword,
    confirm: true,
  });

async function requestAccount<T>(token: string, path: string, method: "GET" | "POST", body?: object): Promise<T> {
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
        Authorization: `Bearer ${token}`,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
      cache: "no-store",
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
