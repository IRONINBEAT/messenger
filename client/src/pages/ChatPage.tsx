import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../AuthContext";
import { api } from "../api";
import { wsClient } from "../wsClient";
import type { ChatSummary } from "../types";
import { ChatListItem } from "../components/ChatListItem";
import { ChatWindow } from "../components/ChatWindow";
import { NewChatModal } from "../components/NewChatModal";

export function ChatPage() {
  const { user, logout } = useAuth();
  const [chats, setChats] = useState<ChatSummary[]>([]);
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
  const [showNewChat, setShowNewChat] = useState(false);

  const refreshChats = useCallback(() => {
    api.getChats().then((res) => setChats(res.chats));
  }, []);

  useEffect(() => {
    refreshChats();
  }, [refreshChats]);

  useEffect(() => {
    return wsClient.subscribe((event) => {
      if (event.type === "message:new" || event.type === "chat:new" || event.type === "chat:read") {
        refreshChats();
      }
      if (event.type === "presence") {
        setChats((prev) =>
          prev.map((c) => ({
            ...c,
            members: c.members.map((m) =>
              m.id === event.userId ? { ...m, online: event.online } : m
            ),
          }))
        );
      }
    });
  }, [refreshChats]);

  function handleMessagesRead(chatId: string) {
    setChats((prev) => prev.map((c) => (c.id === chatId ? { ...c, unread: false } : c)));
  }

  const selectedChat = chats.find((c) => c.id === selectedChatId) ?? null;

  return (
    <div className="chat-page">
      <aside className="sidebar">
        <div className="sidebar-header">
          <span>{user?.displayName}</span>
          <div>
            <button onClick={() => setShowNewChat(true)}>+ Чат</button>
            <button onClick={logout}>Выйти</button>
          </div>
        </div>
        <ul className="chat-list">
          {chats.map((chat) => (
            <ChatListItem
              key={chat.id}
              chat={chat}
              active={chat.id === selectedChatId}
              onSelect={() => setSelectedChatId(chat.id)}
            />
          ))}
          {chats.length === 0 && <li className="muted empty-state">Нет чатов пока</li>}
        </ul>
      </aside>

      <main className="chat-main">
        {selectedChat ? (
          <ChatWindow
            key={selectedChat.id}
            chat={selectedChat}
            currentUserId={user!.id}
            onMessagesRead={handleMessagesRead}
          />
        ) : (
          <div className="empty-state-main">Выберите чат или создайте новый</div>
        )}
      </main>

      {showNewChat && (
        <NewChatModal
          onClose={() => setShowNewChat(false)}
          onCreated={(chatId) => {
            setShowNewChat(false);
            refreshChats();
            setSelectedChatId(chatId);
          }}
        />
      )}
    </div>
  );
}
