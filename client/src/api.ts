import type { ChatSummary, Message, User } from "./types";

const BASE = "/api";

function getToken(): string | null {
  return localStorage.getItem("token");
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(body?.error ?? `Request failed: ${res.status}`);
  }
  return body as T;
}

export const api = {
  register: (username: string, password: string, displayName?: string) =>
    request<{ token: string; user: User }>("/auth/register", {
      method: "POST",
      body: JSON.stringify({ username, password, displayName }),
    }),

  login: (username: string, password: string) =>
    request<{ token: string; user: User }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    }),

  me: () => request<{ user: User }>("/users/me"),

  searchUsers: (q: string) => request<{ users: User[] }>(`/users/search?q=${encodeURIComponent(q)}`),

  getChats: () => request<{ chats: ChatSummary[] }>("/chats"),

  createChat: (memberIds: string[], isGroup?: boolean, name?: string) =>
    request<{ chat: { id: string } }>("/chats", {
      method: "POST",
      body: JSON.stringify({ memberIds, isGroup, name }),
    }),

  markRead: (chatId: string) => request<{ ok: true }>(`/chats/${chatId}/read`, { method: "POST" }),

  getMessages: (chatId: string, before?: string) =>
    request<{ messages: Message[] }>(
      `/chats/${chatId}/messages${before ? `?before=${encodeURIComponent(before)}` : ""}`
    ),

  sendMessage: (chatId: string, content: string) =>
    request<{ message: Message }>(`/chats/${chatId}/messages`, {
      method: "POST",
      body: JSON.stringify({ content }),
    }),
};
