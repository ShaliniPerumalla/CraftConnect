import { useRef, useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { useChat } from "../../context/ChatContext";
import Navbar from "../Navbar";
import Footer from "../Footer";
import {
  MessageSquare,
  Send,
  Paperclip,
  X,
  AlertCircle,
  RefreshCw,
  Sparkles,
  ShieldCheck,
  CheckCheck,
  Loader2,
} from "lucide-react";
import "../../pages/chat.css";

function AvatarBadge({ name, avatar, sizeClass = "w-11 h-11" }) {
  const initials = name
    ? name
        .split(" ")
        .filter(Boolean)
        .map((w) => w[0])
        .join("")
        .slice(0, 2)
        .toUpperCase()
    : "CC";

  return (
    <div
      className={`${sizeClass} rounded-full bg-cream-dark/60 text-ink font-bold flex items-center justify-center text-xs border border-border overflow-hidden shrink-0`}
    >
      {avatar ? (
        <img src={avatar} alt={name} className="w-full h-full object-cover" />
      ) : (
        initials
      )}
    </div>
  );
}

export default function ChatWorkspace({ role = "customer", embedded = false }) {
  const [searchParams] = useSearchParams();
  const targetCreatorParam = searchParams.get("creator");
  const targetCustomerParam = searchParams.get("customer");
  const targetReqParam = searchParams.get("requirement");

  const {
    conversations,
    activeConversation,
    activeMessages,
    totalUnreadCount,
    loadingConversations,
    loadingMessages,
    conversationsError,
    messagesError,
    refreshConversations,
    selectConversation,
    sendMessage,
    startOrOpenConversation,
  } = useChat();

  const [message, setMessage] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);
  const initiatedRef = useRef("");

  useEffect(() => {
    const key = `${targetCreatorParam || ""}-${targetCustomerParam || ""}-${targetReqParam || ""}`;
    if ((targetCreatorParam || targetCustomerParam) && initiatedRef.current !== key) {
      initiatedRef.current = key;
      startOrOpenConversation({
        creatorId: targetCreatorParam ? Number(targetCreatorParam) || targetCreatorParam : undefined,
        customerId: targetCustomerParam ? Number(targetCustomerParam) || targetCustomerParam : undefined,
        requirementId: targetReqParam ? Number(targetReqParam) || targetReqParam : undefined,
      }).catch((err) => {
        setSendError(err?.response?.data?.error || "Could not open conversation.");
      });
    }
  }, [targetCreatorParam, targetCustomerParam, targetReqParam, startOrOpenConversation]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeMessages]);

  async function handleSend() {
    const trimmedMessage = message.trim();
    if ((!trimmedMessage && !selectedFile) || sending) return;

    setSending(true);
    setSendError("");
    try {
      await sendMessage(trimmedMessage, selectedFile);
      setMessage("");
      if (selectedFile?.previewUrl) {
        URL.revokeObjectURL(selectedFile.previewUrl);
      }
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch (err) {
      setSendError(
        err?.response?.data?.error || err?.message || "Failed to send message."
      );
    } finally {
      setSending(false);
    }
  }

  function handleKeyDown(event) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      handleSend();
    }
  }

  function handleFileChange(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setSelectedFile({
      file,
      name: file.name,
      type: file.type,
      size: file.size,
      previewUrl: URL.createObjectURL(file),
    });
  }

  function handleRemoveFile() {
    if (selectedFile?.previewUrl) {
      URL.revokeObjectURL(selectedFile.previewUrl);
    }
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  const isCreatorView = role === "creator";

  const content = (
    <div className={embedded ? "w-full" : "flex-1 py-8 sm:py-12 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full"}>
        <div className="mb-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber/15 text-amber-dark text-xs font-semibold uppercase tracking-wider mb-2">
              <Sparkles size={12} />
              {isCreatorView ? "Creator Studio Inbox" : "CraftConnect Customer Chat"}
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-ink">
              {isCreatorView ? "Customer Conversations" : "Message Creators"}
            </h1>
            <p className="text-xs sm:text-sm text-ink-soft mt-1 max-w-2xl">
              {isCreatorView
                ? "Respond to customer inquiries, share design ideas, and coordinate custom craft orders."
                : "Chat directly with artisans about craft details, customization, and order updates."}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {totalUnreadCount > 0 && (
              <span className="px-3 py-1.5 rounded-xl bg-amber-dark text-white text-xs font-semibold">
                {totalUnreadCount} unread
              </span>
            )}
            <button
              type="button"
              onClick={() => refreshConversations()}
              disabled={loadingConversations}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-border text-xs font-semibold text-ink-soft hover:text-ink hover:bg-cream transition-all shadow-2xs"
            >
              <RefreshCw size={13} className={loadingConversations ? "animate-spin" : ""} />
              Sync Messages
            </button>
            <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-forest/10 border border-forest/20 text-forest text-xs font-semibold">
              <ShieldCheck size={14} />
              Private & Verified
            </span>
          </div>
        </div>

        {(conversationsError || sendError) && (
          <div className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between text-xs text-rose-700">
            <div className="flex items-center gap-2">
              <AlertCircle size={15} />
              <span>{sendError || conversationsError}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setSendError("");
                refreshConversations();
              }}
              className="underline font-semibold"
            >
              Retry
            </button>
          </div>
        )}

        <div className="chat-container shadow-sm border border-border rounded-2xl overflow-hidden bg-white min-h-[640px]">
          {/* CONVERSATION LIST */}
          <aside className="conversation-panel border-r border-border bg-white flex flex-col">
            <div className="conversation-header p-4 border-b border-border bg-cream/30">
              <h2 className="font-display font-semibold text-base text-ink m-0">
                {isCreatorView ? "Customers" : "Creators"}
              </h2>
              <span className="text-xs text-ink-muted">
                {conversations.length} conversation{conversations.length === 1 ? "" : "s"}
              </span>
            </div>

            <div className="conversation-list flex-1 overflow-y-auto">
              {loadingConversations ? (
                <div className="p-6 text-center text-xs text-ink-muted">
                  <Loader2 size={20} className="animate-spin mx-auto mb-2 text-amber-dark" />
                  Loading conversations...
                </div>
              ) : conversations.length === 0 ? (
                <div className="p-8 text-center text-xs text-ink-muted">
                  <MessageSquare size={32} className="text-ink-muted/40 mx-auto mb-3" />
                  <p className="font-semibold text-ink">No conversations yet</p>
                  <p className="text-[11px] text-ink-soft mt-1">
                    {isCreatorView
                      ? "Conversations appear when customers message you or discuss requirements."
                      : "Open any craft or creator profile and click 'Message Creator' to start chatting."}
                  </p>
                </div>
              ) : (
                conversations.map((conv) => {
                  const isActive = activeConversation?.id === conv.id;
                  return (
                    <button
                      key={conv.id}
                      type="button"
                      className={`conversation-item flex items-center gap-3 w-full p-4 border-b border-border/60 text-left transition-colors ${
                        isActive
                          ? "bg-amber/10 border-l-4 border-l-amber-dark"
                          : "hover:bg-cream/50"
                      }`}
                      onClick={() => selectConversation(conv.id)}
                    >
                      <AvatarBadge name={conv.name} avatar={conv.avatar} />

                      <div className="conversation-info min-w-0 flex-1">
                        <div className="conversation-top flex items-center justify-between gap-2">
                          <strong className="text-xs font-semibold text-ink truncate block">
                            {conv.name}
                          </strong>
                          <span className="text-[10px] text-ink-muted shrink-0">
                            {conv.lastMessageTime}
                          </span>
                        </div>

                        {conv.requirementTitle && (
                          <p className="text-[10px] text-amber-dark font-medium truncate m-0">
                            Req: {conv.requirementTitle}
                          </p>
                        )}

                        <div className="conversation-bottom flex items-center justify-between gap-2 mt-1">
                          <p className="text-xs text-ink-soft truncate m-0">
                            {conv.lastMessage}
                          </p>
                          {conv.unread > 0 && (
                            <span className="unread-count shrink-0 bg-amber-dark text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                              {conv.unread}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* CHAT WINDOW */}
          <section className="chat-window flex-1 flex flex-col bg-white">
            {activeConversation ? (
              <>
                <header className="chat-window-header p-4 border-b border-border bg-cream/20 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <AvatarBadge
                      name={activeConversation.name}
                      avatar={activeConversation.avatar}
                    />
                    <div>
                      <h2 className="font-display font-semibold text-base text-ink m-0">
                        {activeConversation.name}
                      </h2>
                      <p className="text-[11px] text-forest font-medium m-0">
                        {activeConversation.specialty || (isCreatorView ? "Customer" : "Verified Creator")}
                      </p>
                    </div>
                  </div>

                  {activeConversation.requirementTitle && (
                    <div className="hidden sm:block text-right">
                      <span className="text-[10px] uppercase font-semibold text-ink-muted block">
                        Requirement
                      </span>
                      <span className="text-xs font-bold text-amber-dark">
                        {activeConversation.requirementTitle}
                      </span>
                    </div>
                  )}
                </header>

                {messagesError && (
                  <div className="p-2.5 bg-rose-50 border-b border-rose-200 text-xs text-rose-700 flex items-center justify-between">
                    <span>{messagesError}</span>
                    <button
                      type="button"
                      onClick={() => selectConversation(activeConversation.id)}
                      className="underline font-semibold"
                    >
                      Reload
                    </button>
                  </div>
                )}

                <div className="messages-area flex-1 p-5 overflow-y-auto space-y-3 bg-[#faf9f6]">
                  {loadingMessages ? (
                    <div className="py-12 text-center text-xs text-ink-muted space-y-2">
                      <RefreshCw size={20} className="animate-spin mx-auto text-amber-dark" />
                      <p>Loading messages...</p>
                    </div>
                  ) : activeMessages.length === 0 ? (
                    <div className="py-16 text-center text-xs text-ink-muted">
                      <MessageSquare size={36} className="text-amber-dark/40 mx-auto mb-2" />
                      <p className="font-semibold text-ink">No messages yet</p>
                      <p className="text-ink-soft text-[11px] mt-0.5">
                        Send your first message below!
                      </p>
                    </div>
                  ) : (
                    activeMessages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`message-row flex ${msg.isMe ? "justify-end" : "justify-start"}`}
                      >
                        <div
                          className={`message-bubble max-w-[80%] sm:max-w-[70%] p-3.5 rounded-2xl text-xs shadow-2xs leading-relaxed ${
                            msg.isMe
                              ? "bg-ink text-cream rounded-br-xs"
                              : "bg-white border border-border text-ink rounded-bl-xs"
                          }`}
                        >
                          {msg.text && <p className="m-0 whitespace-pre-wrap">{msg.text}</p>}

                          {msg.attachment?.url && (
                            <a
                              href={msg.attachment.url}
                              target="_blank"
                              rel="noreferrer"
                              className="block mt-2"
                            >
                              <img
                                src={msg.attachment.url}
                                alt={msg.attachment.name}
                                className="max-h-52 rounded-xl object-cover border border-white/20"
                              />
                            </a>
                          )}

                          <div
                            className={`mt-1.5 text-[10px] flex items-center justify-end gap-1 ${
                              msg.isMe ? "text-cream/60" : "text-ink-muted"
                            }`}
                          >
                            <span>{msg.time}</span>
                            {msg.isMe && <CheckCheck size={12} className="text-amber-light" />}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {selectedFile && (
                  <div className="selected-file px-4 py-2 bg-cream border-t border-border flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <img
                        src={selectedFile.previewUrl}
                        alt="Preview"
                        className="w-8 h-8 rounded object-cover"
                      />
                      <span className="font-medium truncate text-ink">{selectedFile.name}</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleRemoveFile}
                      className="text-ink-muted hover:text-rose-600 transition-colors p-1"
                    >
                      <X size={14} />
                    </button>
                  </div>
                )}

                <div className="message-input-area p-3.5 sm:p-4 border-t border-border bg-white flex items-end gap-2.5">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    hidden
                    onChange={handleFileChange}
                  />

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="attachment-button p-2.5 rounded-xl border border-border bg-cream/40 hover:bg-cream text-ink-soft hover:text-ink transition-colors shrink-0"
                    title="Attach image"
                  >
                    <Paperclip size={16} />
                  </button>

                  <textarea
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Type your message... (Enter to send)"
                    rows={1}
                    className="flex-1 p-2.5 rounded-xl border border-border bg-cream/30 text-xs text-ink outline-none focus:border-amber focus:ring-2 focus:ring-amber/15 resize-none max-h-32 min-h-[42px]"
                  />

                  <button
                    type="button"
                    onClick={handleSend}
                    disabled={(!message.trim() && !selectedFile) || sending}
                    className="p-2.5 px-4 rounded-xl bg-ink hover:bg-amber-dark disabled:opacity-40 text-cream text-xs font-semibold transition-all shrink-0 flex items-center gap-1.5"
                  >
                    {sending ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <Send size={14} />
                    )}
                    <span className="hidden sm:inline">Send</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="empty-chat flex-1 flex flex-col items-center justify-center p-8 text-center">
                <div className="w-16 h-16 rounded-3xl bg-amber/10 flex items-center justify-center text-amber-dark mb-4 border border-amber/20">
                  <MessageSquare size={28} />
                </div>
                <h2 className="font-display text-xl font-bold text-ink">
                  Select a Conversation
                </h2>
                <p className="text-xs text-ink-soft mt-1.5 max-w-sm">
                  {isCreatorView
                    ? "Choose a customer conversation from the left panel."
                    : "Choose a creator conversation or message a creator from any product page."}
                </p>
              </div>
            )}
          </section>
        </div>
    </div>
  );

  if (embedded) {
    return content;
  }

  return (
    <div className="min-h-screen bg-cream font-body text-ink flex flex-col">
      <Navbar />
      <main className="flex-1 flex flex-col">{content}</main>
      <Footer />
    </div>
  );
}
