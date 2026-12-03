import { apiFetch } from "./api";

export type Role = "PASSENGER" | "ADMIN";

export interface PublicUser {
  id: string;
  fullName: string;
  email: string;
  phone?: string | null;
  role: Role;
  createdAt?: string;
}

export interface AuthResponse {
  token: string;
  user: PublicUser;
}

const SESSION_KEY = "skybook.session";

export function getStoredToken(): string | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { token?: unknown };
    return typeof parsed.token === "string" && parsed.token.length > 0
      ? parsed.token
      : null;
  } catch {
    return null;
  }
}

export function setStoredToken(token: string): void {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ token }));
  } catch {
    /* ignore */
  }
}

export function clearStoredToken(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    /* ignore */
  }
}

export function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "===".slice((base64.length + 3) % 4);
    const json = atob(padded);
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export const authApi = {
  register(payload: { fullName: string; email: string; password: string }) {
    return apiFetch<AuthResponse>("/auth/register", {
      method: "POST",
      body: payload,
    });
  },
  login(payload: { email: string; password: string }) {
    return apiFetch<AuthResponse>("/auth/login", {
      method: "POST",
      body: payload,
    });
  },
  me(token: string) {
    return apiFetch<PublicUser>("/auth/me", { token });
  },
  adminCheck(token: string) {
    return apiFetch<{ ok: boolean; user: PublicUser }>("/auth/admin-check", {
      token,
    });
  },
};
