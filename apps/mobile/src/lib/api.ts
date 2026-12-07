import * as SecureStore from "expo-secure-store";

// The MacBook's LAN address — the phone reaches the API over Wi-Fi.
// Re-check with `ipconfig getifaddr en0` if it ever stops connecting.
export const API_BASE_URL = "http://10.0.0.35:3001";

const TOKEN_KEY = "fha.session-token";

export type AuthUser = { id: number; email: string; hasPasskey: boolean };

export async function saveToken(token: string): Promise<void> {
  await SecureStore.setItemAsync(TOKEN_KEY, token);
}

export async function getToken(): Promise<string | null> {
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function clearToken(): Promise<void> {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}

async function parse(res: Response) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { message?: string }).message ?? `Request failed (${res.status}).`);
  }
  return data;
}

export async function signup(email: string, password: string): Promise<{ token: string; user: AuthUser }> {
  const res = await fetch(`${API_BASE_URL}/auth/signup`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  return parse(res);
}

export async function login(email: string, password: string): Promise<{ token: string; user: AuthUser }> {
  const res = await fetch(`${API_BASE_URL}/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  return parse(res);
}

export async function fetchMe(token: string): Promise<AuthUser> {
  const res = await fetch(`${API_BASE_URL}/auth/me`, {
    headers: { authorization: `Bearer ${token}` },
  });
  const data = await parse(res);
  return data.user as AuthUser;
}

export async function logout(token: string): Promise<void> {
  await fetch(`${API_BASE_URL}/auth/logout`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
  });
}

export async function fetchHealth(): Promise<{ status: string; db: { totalPings: number } }> {
  const res = await fetch(`${API_BASE_URL}/health`);
  return res.json();
}
