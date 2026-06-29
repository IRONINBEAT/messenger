import { useState } from "react";
import { api } from "../api";
import type { User } from "../types";

interface Props {
  onClose: () => void;
  onCreated: (chatId: string) => void;
}

export function NewChatModal({ onClose, onCreated }: Props) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<User[]>([]);
  const [selected, setSelected] = useState<User[]>([]);
  const [groupName, setGroupName] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function search(q: string) {
    setQuery(q);
    if (q.trim().length === 0) {
      setResults([]);
      return;
    }
    const res = await api.searchUsers(q);
    setResults(res.users.filter((u) => !selected.some((s) => s.id === u.id)));
  }

  function toggleUser(user: User) {
    setSelected((prev) =>
      prev.some((u) => u.id === user.id) ? prev.filter((u) => u.id !== user.id) : [...prev, user]
    );
    setResults((prev) => prev.filter((u) => u.id !== user.id));
  }

  async function createChat() {
    if (selected.length === 0) {
      setError("Выберите хотя бы одного собеседника");
      return;
    }
    const isGroup = selected.length > 1;
    if (isGroup && groupName.trim().length === 0) {
      setError("Укажите название группы");
      return;
    }
    try {
      const res = await api.createChat(
        selected.map((u) => u.id),
        isGroup,
        isGroup ? groupName.trim() : undefined
      );
      onCreated(res.chat.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось создать чат");
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>Новый чат</h2>
        {error && <div className="error">{error}</div>}

        {selected.length > 0 && (
          <div className="selected-users">
            {selected.map((u) => (
              <span key={u.id} className="chip" onClick={() => toggleUser(u)}>
                {u.displayName} ×
              </span>
            ))}
          </div>
        )}

        {selected.length > 1 && (
          <input
            placeholder="Название группы"
            value={groupName}
            onChange={(e) => setGroupName(e.target.value)}
          />
        )}

        <input
          placeholder="Поиск по имени пользователя"
          value={query}
          onChange={(e) => search(e.target.value)}
          autoFocus
        />

        <ul className="user-results">
          {results.map((u) => (
            <li key={u.id} onClick={() => toggleUser(u)}>
              {u.displayName} <span className="muted">@{u.username}</span>
            </li>
          ))}
        </ul>

        <div className="modal-actions">
          <button onClick={onClose}>Отмена</button>
          <button onClick={createChat}>Создать</button>
        </div>
      </div>
    </div>
  );
}
