"use client";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

export type SessionUser = { id: string; name: string; email: string; role: string; status?: string };

export function getToken() {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem("oftp_token");
}

export function setSession(token: string, user: SessionUser) {
  window.localStorage.setItem("oftp_token", token);
  window.localStorage.setItem("oftp_user", JSON.stringify(user));
}

export function getUser(): SessionUser | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem("oftp_user");
  return raw ? JSON.parse(raw) : null;
}

export function logout() {
  window.localStorage.removeItem("oftp_token");
  window.localStorage.removeItem("oftp_user");
  window.location.href = "/";
}

function clearSession() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem("oftp_token");
  window.localStorage.removeItem("oftp_user");
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers = new Headers(options.headers);
  if (!(options.body instanceof FormData)) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(`${API_URL}${path}`, { ...options, headers });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    if (response.status === 401 && path !== "/auth/login") {
      clearSession();
      window.location.href = "/";
      throw new Error("Sessao expirada. Entre novamente.");
    }
    throw new Error(body.message ?? "Erro inesperado.");
  }
  return response.json();
}
