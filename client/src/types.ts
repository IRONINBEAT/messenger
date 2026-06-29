export interface User {
  id: string;
  username: string;
  displayName: string;
  online?: boolean;
  lastSeenAt?: string;
}

export interface ChatMemberView {
  id: string;
  username: string;
  displayName: string;
  online: boolean;
}

export interface ChatSummary {
  id: string;
  isGroup: boolean;
  name: string;
  members: ChatMemberView[];
  lastMessage: Message | null;
  unread: boolean;
  lastReadAt: string;
}

export interface Message {
  id: string;
  chatId: string;
  content: string;
  createdAt: string;
  sender: { id: string; username: string; displayName: string };
}
