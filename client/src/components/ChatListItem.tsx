import type { ChatSummary } from "../types";

interface Props {
  chat: ChatSummary;
  active: boolean;
  onSelect: () => void;
}

export function ChatListItem({ chat, active, onSelect }: Props) {
  const online = !chat.isGroup && chat.members.some((m) => m.online);

  return (
    <li className={`chat-list-item ${active ? "active" : ""}`} onClick={onSelect}>
      <div className="avatar">
        {chat.name.charAt(0).toUpperCase()}
        {online && <span className="online-dot" />}
      </div>
      <div className="chat-list-item-body">
        <div className="chat-list-item-top">
          <span className="chat-name">{chat.name}</span>
          {chat.lastMessage && (
            <span className="chat-time">
              {new Date(chat.lastMessage.createdAt).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>
          )}
        </div>
        <div className="chat-list-item-bottom">
          <span className="chat-preview">
            {chat.lastMessage ? chat.lastMessage.content : "Нет сообщений"}
          </span>
          {chat.unread && <span className="unread-dot" />}
        </div>
      </div>
    </li>
  );
}
