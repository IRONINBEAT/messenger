import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import { wsClient } from "../wsClient";
import type { ChatSummary, Message } from "../types";

interface Props {
  chat: ChatSummary;
  currentUserId: string;
  onMessagesRead: (chatId: string) => void;
}

export function ChatWindow({ chat, currentUserId, onMessagesRead }: Props) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [typingUserIds, setTypingUserIds] = useState<Set<string>>(new Set());
  const bottomRef = useRef<HTMLDivElement>(null);
  const typingTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;
    api.getMessages(chat.id).then((res) => {
      if (!cancelled) setMessages(res.messages);
    });
    api.markRead(chat.id).then(() => onMessagesRead(chat.id));

    return () => {
      cancelled = true;
    };
  }, [chat.id]);

  useEffect(() => {
    const unsubscribe = wsClient.subscribe((event) => {
      if (event.type === "message:new" && event.chatId === chat.id) {
        setMessages((prev) => [...prev, event.message]);
        if (event.message.sender.id !== currentUserId) {
          api.markRead(chat.id).then(() => onMessagesRead(chat.id));
        }
      }
      if (event.type === "typing" && event.chatId === chat.id && event.userId !== currentUserId) {
        setTypingUserIds((prev) => new Set(prev).add(event.userId));
        setTimeout(() => {
          setTypingUserIds((prev) => {
            const next = new Set(prev);
            next.delete(event.userId);
            return next;
          });
        }, 3000);
      }
    });
    return unsubscribe;
  }, [chat.id, currentUserId, onMessagesRead]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  function handleDraftChange(value: string) {
    setDraft(value);
    if (typingTimeout.current) return;
    wsClient.send({ type: "typing", chatId: chat.id });
    typingTimeout.current = setTimeout(() => {
      typingTimeout.current = null;
    }, 1500);
  }

  async function sendMessage() {
    const content = draft.trim();
    if (!content) return;
    setDraft("");
    await api.sendMessage(chat.id, content);
  }

  const typingNames = chat.members
    .filter((m) => typingUserIds.has(m.id))
    .map((m) => m.displayName)
    .join(", ");

  return (
    <div className="chat-window">
      <div className="chat-window-header">
        <h2>{chat.name}</h2>
        <span className="muted">
          {chat.isGroup
            ? `${chat.members.length} участников`
            : chat.members.find((m) => m.id !== currentUserId)?.online
              ? "онлайн"
              : "не в сети"}
        </span>
      </div>

      <div className="messages">
        {messages.map((m) => (
          <div key={m.id} className={`message ${m.sender.id === currentUserId ? "own" : ""}`}>
            {chat.isGroup && m.sender.id !== currentUserId && (
              <div className="message-sender">{m.sender.displayName}</div>
            )}
            <div className="message-bubble">{m.content}</div>
            <div className="message-time">
              {new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      <div className="typing-indicator">{typingNames && `${typingNames} печатает...`}</div>

      <form
        className="message-input"
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage();
        }}
      >
        <input
          value={draft}
          onChange={(e) => handleDraftChange(e.target.value)}
          placeholder="Напишите сообщение..."
          autoFocus
        />
        <button type="submit">Отправить</button>
      </form>
    </div>
  );
}
