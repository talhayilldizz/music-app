// Hesap bağlama kimliği bir profil URL'si değildir; API'nin verdiği adresi doğrula.
export function getSpotifyProfileUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value) return null;
  try {
    const url = new URL(value);
    if (url.origin !== "https://open.spotify.com" || url.username || url.password
      || !/^\/user\/[A-Za-z0-9._~%+-]+$/.test(url.pathname)) return null;
    return `${url.origin}${url.pathname}`;
  } catch {
    return null;
  }
}
