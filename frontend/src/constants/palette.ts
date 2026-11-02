import { authPalette } from "./authPalette";

// Profil ekranları da giriş/kayıt ile aynı renk kaynağını kullanır.
export const palette = {
  ...authPalette,
  lilac: authPalette.accent,
  mintSurface: authPalette.surfaceAccent,
  quiet: authPalette.subtle,
} as const;
