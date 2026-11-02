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
