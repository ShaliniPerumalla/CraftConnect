import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import * as member3Service from "../services/member3Service";
import { uploadMarketplaceImage } from "../services/marketplaceService";
import useAuth from "../hooks/useAuth";

const ChatContext = createContext(null);

function formatMessageTime(isoString) {
  if (!isoString) {
    return new Date().toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
    });
  }
  try {
    const d = new Date(isoString);
    const now = new Date();
    if (d.toDateString() === now.toDateString()) {
      return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    }
    return d.toLocaleDateString([], { month: "short", day: "numeric" });
  } catch {
    return String(isoString);
  }
}

export function ChatProvider({ children }) {
  const { user, isAuthenticated } = useAuth() || {};

  const [conversations, setConversations] = useState([]);
  const [messages, setMessages] = useState({});
  const [activeConversationId, setActiveConversationId] = useState(null);
  const [loadingConversations, setLoadingConversations] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [conversationsError, setConversationsError] = useState(null);
  const [messagesError, setMessagesError] = useState(null);

  const mapBackendConversation = useCallback(
    (conv) => {
      const isUserCreator = user?.role === "creator";
      const displayName = isUserCreator
        ? conv.customer_name || conv.customer_username || conv.customer_email || "Customer"
        : conv.creator_name || conv.creator_username || conv.creator_email || "Creator";
      const avatar = isUserCreator ? conv.customer_avatar || "" : conv.creator_avatar || "";

      const lastMsgText = conv.last_message?.body || "Conversation started";
      const lastMsgTime = conv.last_message?.timestamp
        ? formatMessageTime(conv.last_message.timestamp)
        : formatMessageTime(conv.updated_at);

      return {
        id: conv.id,
        backendId: conv.id,
        name: displayName,
        avatar,
        specialty: conv.creator_specialty || "",
        customer: conv.customer,
        creator: conv.creator,
        requirement: conv.requirement,
        requirementTitle: conv.requirement_title || "",
        lastMessage: lastMsgText,
        lastMessageTime: lastMsgTime,
        unread: conv.unread_count || 0,
      };
    },
    [user]
  );

  const loadConversations = useCallback(
    async ({ silent = false } = {}) => {
      const token = localStorage.getItem("access_token");
      if (!token || !isAuthenticated) {
        setConversations([]);
        return;
      }

      if (!silent) setLoadingConversations(true);
      setConversationsError(null);

      try {
        const data = await member3Service.fetchConversations();
        const list = Array.isArray(data) ? data : data?.results || [];
        const mapped = list.map(mapBackendConversation);
        setConversations(mapped);
        setActiveConversationId((prev) =>
          prev && mapped.some((c) => c.id === prev) ? prev : mapped[0]?.id ?? null
        );
      } catch (err) {
        if (!silent) {
          setConversationsError(
            err?.response?.data?.detail || "Could not load conversations from server."
          );
        }
      } finally {
        if (!silent) setLoadingConversations(false);
      }
    },
    [isAuthenticated, mapBackendConversation]
  );

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) || null,
    [conversations, activeConversationId]
  );

  const activeMessages = useMemo(
    () => messages[activeConversationId] || [],
    [messages, activeConversationId]
  );

  const loadMessagesForConversation = useCallback(
    async (convId, { silent = false } = {}) => {
      const token = localStorage.getItem("access_token");
      if (!token || !convId) return;

      if (!silent) setLoadingMessages(true);
      setMessagesError(null);

      try {
        const backendMessages = await member3Service.fetchMessages(convId);
        const list = Array.isArray(backendMessages)
          ? backendMessages
          : backendMessages?.results || [];
        const mapped = list.map((msg) => ({
          id: msg.id,
          senderId: msg.sender,
          senderName: msg.sender_name || msg.sender_username || "",
          isMe: Number(msg.sender) === Number(user?.id),
          text: msg.body,
          attachment: msg.attachment_url
            ? {
                name: msg.attachment_url.split("/").pop() || "Attachment",
                url: msg.attachment_url,
              }
            : null,
          time: formatMessageTime(msg.timestamp),
        }));

        setMessages((current) => ({
          ...current,
          [convId]: mapped,
        }));

        await member3Service.markMessagesAsRead(convId).catch(() => {});
        setConversations((current) =>
          current.map((c) => (c.id === convId ? { ...c, unread: 0 } : c))
        );
      } catch (err) {
        if (!silent) {
          setMessagesError(
            err?.response?.data?.detail || "Could not load messages from server."
          );
        }
      } finally {
        if (!silent) setLoadingMessages(false);
      }
    },
    [user?.id]
  );

  const selectConversation = useCallback(
    (id) => {
      setActiveConversationId(id);
      setConversations((current) =>
        current.map((c) => (c.id === id ? { ...c, unread: 0 } : c))
      );
      loadMessagesForConversation(id);
    },
    [loadMessagesForConversation]
  );

  // Poll active conversation & list every 4 seconds for real-time updates
  useEffect(() => {
    if (!isAuthenticated) return;
    const interval = setInterval(() => {
      loadConversations({ silent: true });
      if (activeConversationId) {
        loadMessagesForConversation(activeConversationId, { silent: true });
      }
    }, 4000);
    return () => clearInterval(interval);
  }, [isAuthenticated, activeConversationId, loadConversations, loadMessagesForConversation]);

  const sendMessage = useCallback(
    async (text, attachmentFile = null) => {
      if (!activeConversationId) return;

      let attachmentUrl = null;
      if (attachmentFile?.file) {
        const uploaded = await uploadMarketplaceImage(attachmentFile.file, {
          folder: "chat",
        });
        attachmentUrl = uploaded?.url || null;
      } else if (attachmentFile?.url && !attachmentFile.url.startsWith("blob:")) {
        attachmentUrl = attachmentFile.url;
      }

      const payload = {
        body: text || (attachmentUrl ? "Sent an image attachment" : ""),
        attachment_url: attachmentUrl,
      };

      const savedMsg = await member3Service.sendMessage(activeConversationId, payload);
      const formatted = {
        id: savedMsg.id,
        senderId: savedMsg.sender,
        senderName: savedMsg.sender_name || user?.name || "",
        isMe: true,
        text: savedMsg.body,
        attachment: savedMsg.attachment_url
          ? {
              name: savedMsg.attachment_url.split("/").pop() || "Attachment",
              url: savedMsg.attachment_url,
            }
          : null,
        time: formatMessageTime(savedMsg.timestamp),
      };

      setMessages((current) => ({
        ...current,
        [activeConversationId]: [...(current[activeConversationId] || []), formatted],
      }));

      setConversations((current) =>
        current.map((c) =>
          c.id === activeConversationId
            ? {
                ...c,
                lastMessage: formatted.text,
                lastMessageTime: formatted.time,
              }
            : c
        )
      );
      return formatted;
    },
    [activeConversationId, user]
  );

  const startOrOpenConversation = useCallback(
    async ({ customerId, creatorId, requirementId } = {}) => {
      const existing = conversations.find(
        (c) =>
          (requirementId && String(c.requirement) === String(requirementId) && (!creatorId || String(c.creator) === String(creatorId))) ||
          (!requirementId && creatorId && String(c.creator) === String(creatorId) && !c.requirement) ||
          (!requirementId && customerId && String(c.customer) === String(customerId) && !c.requirement)
      );

      if (existing) {
        selectConversation(existing.id);
        return existing.id;
      }

      const res = await member3Service.startConversation({
        customer: customerId || undefined,
        creator: creatorId || undefined,
        requirement: requirementId || undefined,
      });

      if (res?.id) {
        const mapped = mapBackendConversation(res);
        setConversations((prev) => [mapped, ...prev.filter((c) => c.id !== mapped.id)]);
        selectConversation(res.id);
        return res.id;
      }
      return null;
    },
    [conversations, mapBackendConversation, selectConversation]
  );

  const totalUnreadCount = useMemo(
    () => conversations.reduce((sum, c) => sum + Number(c.unread || 0), 0),
    [conversations]
  );

  const value = {
    conversations,
    activeConversation,
    activeConversationId,
    activeMessages,
    totalUnreadCount,
    loadingConversations,
    loadingMessages,
    conversationsError,
    messagesError,
    refreshConversations: loadConversations,
    selectConversation,
    sendMessage,
    startOrOpenConversation,
  };

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export function useChat() {
  const context = useContext(ChatContext);
  if (!context) {
    throw new Error("useChat must be used inside ChatProvider");
  }
  return context;
}
