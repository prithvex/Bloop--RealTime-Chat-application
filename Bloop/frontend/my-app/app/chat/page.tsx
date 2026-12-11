"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import {
  Conversation,
  Message,
  User,
  getAllChats,
  createNewChat,
  getMessagesByChat,
  sendMessage,
  getAllUsers,
} from "../../lib/api";
import {
  Search,
  Plus,
  Send,
  Image as ImageIcon,
  X,
  ArrowLeft,
  MoreVertical,
  LogOut,
  User as UserIcon,
  Check,
  CheckCheck,
  RefreshCw,
  Sparkles,
  MessageSquare,
  Users,
  Settings,
  Sun,
  Moon,
  ChevronDown,
  Info,
  Calendar,
  Mail,
  Shield,
  Layers,
  Edit3,
  Copy,
  CheckCircle2,
  Server,
  Zap,
} from "lucide-react";

export default function ChatDashboard() {
  const router = useRouter();
  const { user, token, isAuthenticated, isLoading, logout, updateName, refreshUser } = useAuth();
  const { theme, toggleTheme, setTheme } = useTheme();

  // Navigation State: "chats" | "contacts" | "profile"
  const [navTab, setNavTab] = useState<"chats" | "contacts" | "profile">("chats");

  // Chat Data State
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [activeParticipant, setActiveParticipant] = useState<{ _id: string; name: string; email?: string } | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [messageText, setMessageText] = useState("");
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [loadingChats, setLoadingChats] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState("");
  const [filterTab, setFilterTab] = useState<"all" | "unread">("all");
  const [chatSearchQuery, setChatSearchQuery] = useState("");
  const [showChatSearch, setShowChatSearch] = useState(false);

  // Modals & Drawers
  const [showNewChatModal, setShowNewChatModal] = useState(false);
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [userSearchQuery, setUserSearchQuery] = useState("");
  const [newName, setNewName] = useState("");
  const [isUpdatingProfile, setIsUpdatingProfile] = useState(false);
  const [profileSuccessMsg, setProfileSuccessMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const [lightboxImageUrl, setLightboxImageUrl] = useState<string | null>(null);
  const [showInfoDrawer, setShowInfoDrawer] = useState(false);
  const [showProfileDrawer, setShowProfileDrawer] = useState(false);

  // UI helpers
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Authentication Guard
  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push("/");
    }
  }, [isLoading, isAuthenticated, router]);

  // Keep newName in sync with user profile
  useEffect(() => {
    if (user?.name) {
      setNewName(user.name);
    }
  }, [user]);

  // Load Conversations
  const fetchConversations = useCallback(async () => {
    if (!token) return;
    try {
      const chats = await getAllChats(token);
      setConversations(chats);
    } catch (err) {
      console.error("Failed to load conversations:", err);
    } finally {
      setLoadingChats(false);
    }
  }, [token]);

  useEffect(() => {
    if (token) {
      fetchConversations();
      // Periodically refresh conversation list for unread counts
      const interval = setInterval(fetchConversations, 5000);
      return () => clearInterval(interval);
    }
  }, [token, fetchConversations]);

  // Load Messages for Active Chat
  const fetchMessages = useCallback(async (chatId: string) => {
    if (!token || !chatId || chatId === "undefined") return;
    try {
      const data = await getMessagesByChat(token, chatId);
      if (Array.isArray(data.messages)) {
        setMessages(data.messages);
      }
      if (data.user && data.user.name) {
        setActiveParticipant(data.user);
      }
    } catch (err) {
      console.error("Failed to load messages:", err);
    } finally {
      setLoadingMessages(false);
    }
  }, [token]);

  useEffect(() => {
    if (activeChatId && activeChatId !== "undefined" && token) {
      setLoadingMessages(true);
      fetchMessages(activeChatId);

      // Periodically poll messages for active conversation
      const interval = setInterval(() => {
        fetchMessages(activeChatId);
      }, 3000);
      return () => clearInterval(interval);
    }
  }, [activeChatId, token, fetchMessages]);

  // Handle scroll detection for "Scroll to bottom" button
  const handleScroll = () => {
    if (!scrollContainerRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollContainerRef.current;
    const isUp = scrollHeight - scrollTop - clientHeight > 160;
    setShowScrollBottom(isUp);
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Image Selection
  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.type.startsWith("image/")) {
        alert("Only image files (JPG, PNG, WebP, GIF) are supported.");
        return;
      }
      setSelectedImage(file);
      setImagePreviewUrl(URL.createObjectURL(file));
    }
  };

  const clearSelectedImage = () => {
    setSelectedImage(null);
    if (imagePreviewUrl) {
      URL.revokeObjectURL(imagePreviewUrl);
      setImagePreviewUrl(null);
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  // Send Message
  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!token || !activeChatId || activeChatId === "undefined" || (!messageText.trim() && !selectedImage) || isSending) {
      return;
    }

    setIsSending(true);
    const textToSend = messageText.trim();
    const imageToSend = selectedImage;

    // Reset inputs immediately
    setMessageText("");
    clearSelectedImage();

    try {
      const res = await sendMessage(token, activeChatId, textToSend, imageToSend);
      const rawMsg = (res as any)?.message;
      const actualMessage: Message | null =
        rawMsg && typeof rawMsg === "object" && "_id" in rawMsg
          ? rawMsg
          : (res as any)?.data && typeof (res as any).data === "object"
          ? (res as any).data
          : typeof res === "object" && res && "_id" in res
          ? (res as any)
          : null;

      if (actualMessage) {
        setMessages((prev) => {
          if (prev.some((p) => p._id === actualMessage._id)) return prev;
          return [...prev, actualMessage];
        });
      }
      // Re-fetch authoritative thread from chat service
      fetchMessages(activeChatId);
      fetchConversations(); // refresh unread count & latest message preview
    } catch (err: any) {
      console.error("Failed to send message:", err);
      alert(err.message || "Failed to send message. Please try again.");
    } finally {
      setIsSending(false);
    }
  };

  // Open New Chat Modal / Contacts
  const handleOpenNewChat = async () => {
    setShowNewChatModal(true);
    if (!token) return;
    try {
      const users = await getAllUsers(token);
      setAllUsers(users.filter((u) => u._id !== user?._id));
    } catch (err) {
      console.error("Failed to fetch contacts:", err);
    }
  };

  // Start Chat With User
  const handleStartChat = async (otherUserId: string, otherUserName: string) => {
    if (!token) return;
    try {
      const res = await createNewChat(token, otherUserId);
      setShowNewChatModal(false);
      setNavTab("chats");
      setActiveChatId(res.chatId);
      setActiveParticipant({ _id: otherUserId, name: otherUserName });
      await fetchConversations();
    } catch (err) {
      console.error("Failed to start conversation:", err);
    }
  };

  // Handle Profile Update
  const handleUpdateName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || isUpdatingProfile) return;
    setIsUpdatingProfile(true);
    setProfileSuccessMsg(null);
    try {
      await updateName(newName.trim());
      setProfileSuccessMsg("Display name updated successfully!");
      setTimeout(() => setProfileSuccessMsg(null), 3500);
    } catch (err: any) {
      console.error("Failed to update name:", err);
      alert(err.message || "Failed to update display name.");
    } finally {
      setIsUpdatingProfile(false);
    }
  };

  const copyUserId = () => {
    if (user?._id) {
      navigator.clipboard.writeText(user._id);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    }
  };

  // Filtering Conversations
  const filteredConversations = conversations.filter((c) => {
    const matchesSearch = c.user.name.toLowerCase().includes(searchQuery.toLowerCase());
    if (filterTab === "unread") {
      return matchesSearch && c.chat.unseenCount > 0;
    }
    return matchesSearch;
  });

  // Filter Messages within active chat
  const filteredMessages = messages.filter((m) => {
    if (!m || typeof m !== "object") return false;
    if (!chatSearchQuery.trim()) return true;
    return (m.text || "").toLowerCase().includes(chatSearchQuery.toLowerCase());
  });

  // Total unread messages across all chats
  const totalUnreadCount = conversations.reduce((acc, c) => acc + (c.chat.unseenCount || 0), 0);

  // Shared media in active chat
  const sharedMediaMessages = messages.filter((m) => m.image?.url);

  return (
    <div className="h-screen w-screen bg-[var(--bg-primary)] text-[var(--text-main)] flex overflow-hidden selection:bg-[#8B5CF6] selection:text-white transition-colors duration-200">
      {/* ======================================================== */}
      {/* 1. COMPACT LEFT NAVIGATION RAIL                          */}
      {/* ======================================================== */}
      <nav className="w-16 md:w-18 bg-[var(--bg-secondary)] border-r border-[var(--border-subtle)] flex flex-col items-center justify-between py-4 shrink-0 z-20">
        {/* Brand Logo & Tabs */}
        <div className="flex flex-col items-center gap-6 w-full">
          {/* Logo Badge */}
          <div
            onClick={() => setNavTab("chats")}
            title="Bloop Messenger"
            className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-[#8B5CF6] to-[#A7F3D0] text-black font-black flex items-center justify-center text-xl shadow-[0_0_15px_rgba(139,92,246,0.35)] cursor-pointer hover:scale-105 transition-transform"
          >
            b
          </div>

          {/* Navigation Links */}
          <div className="flex flex-col items-center gap-2.5 w-full px-2">
            {/* Chats Tab */}
            <button
              onClick={() => setNavTab("chats")}
              title="Conversations"
              className={`w-11 h-11 rounded-2xl flex items-center justify-center relative transition-all duration-200 cursor-pointer ${
                navTab === "chats"
                  ? "bg-[#8B5CF6] text-white shadow-[0_0_15px_rgba(139,92,246,0.4)]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-main)]"
              }`}
            >
              <MessageSquare className="w-5 h-5" />
              {totalUnreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#A7F3D0] text-black font-black text-[9px] flex items-center justify-center shadow-sm">
                  {totalUnreadCount > 9 ? "9+" : totalUnreadCount}
                </span>
              )}
            </button>

            {/* Contacts / Directory Tab */}
            <button
              onClick={() => {
                setNavTab("contacts");
                handleOpenNewChat();
              }}
              title="Contacts & Directory"
              className={`w-11 h-11 rounded-2xl flex items-center justify-center transition-all duration-200 cursor-pointer ${
                navTab === "contacts"
                  ? "bg-[#8B5CF6] text-white shadow-[0_0_15px_rgba(139,92,246,0.4)]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-main)]"
              }`}
            >
              <Users className="w-5 h-5" />
            </button>

            {/* User Profile Section Tab */}
            <button
              onClick={() => setNavTab("profile")}
              title="User Profile & Settings"
              className={`w-11 h-11 rounded-2xl flex items-center justify-center transition-all duration-200 cursor-pointer ${
                navTab === "profile"
                  ? "bg-[#8B5CF6] text-white shadow-[0_0_15px_rgba(139,92,246,0.4)]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-main)]"
              }`}
            >
              <UserIcon className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Bottom Actions: Theme Toggle & Avatar */}
        <div className="flex flex-col items-center gap-3 w-full px-2">
          {/* Light/Dark Toggle */}
          <button
            onClick={toggleTheme}
            title={`Switch to ${theme === "dark" ? "Light" : "Dark"} mode`}
            className="w-10 h-10 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[#8B5CF6] text-[var(--text-secondary)] hover:text-[#8B5CF6] flex items-center justify-center transition-colors cursor-pointer"
          >
            {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {/* User Profile Avatar / Logout */}
          <button
            onClick={() => setNavTab("profile")}
            title={`View profile (${user?.name || "User"})`}
            className={`w-10 h-10 rounded-2xl bg-gradient-to-br from-[#8B5CF6] to-[#A7F3D0] text-black font-bold text-xs flex items-center justify-center shadow-sm relative group cursor-pointer ${
              navTab === "profile" ? "ring-2 ring-[#8B5CF6] ring-offset-2 ring-offset-[var(--bg-secondary)]" : ""
            }`}
          >
            {(user?.name || "U").slice(0, 2).toUpperCase()}
          </button>
        </div>
      </nav>

      {/* ======================================================== */}
      {/* 2. DEDICATED USER PROFILE SECTION (When navTab === profile) */}
      {/* ======================================================== */}
      {navTab === "profile" ? (
        <section className="flex-1 h-full overflow-y-auto bg-[var(--bg-primary)] p-6 md:p-12 flex justify-center">
          <div className="w-full max-w-2xl space-y-6">
            {/* Top Navigation Bar */}
            <div className="flex items-center justify-between">
              <button
                onClick={() => setNavTab("chats")}
                className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Return to Messages</span>
              </button>

              <span className="text-xs uppercase font-semibold tracking-wider text-[var(--accent-mint-text)] px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20">
                Connected & Verified
              </span>
            </div>

            {/* Profile Hero Card */}
            <div className="bg-[var(--bg-secondary)] border border-[var(--border-subtle)] rounded-3xl p-6 md:p-8 shadow-xl relative overflow-hidden">
              {/* Top Accent Gradient */}
              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#8B5CF6] via-[#A7F3D0] to-[#8B5CF6]" />

              <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
                {/* Large Avatar */}
                <div className="relative">
                  <div className="w-24 h-24 rounded-3xl bg-gradient-to-br from-[#8B5CF6] to-[#A7F3D0] text-black font-black text-3xl flex items-center justify-center shadow-lg">
                    {(user?.name || "U").slice(0, 2).toUpperCase()}
                  </div>
                  <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-[#10B981] border-3 border-[var(--bg-secondary)] mint-glow-sm" />
                </div>

                {/* Identity Info */}
                <div className="flex-1 text-center sm:text-left">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2 mb-1">
                    <h2 className="text-2xl font-bold tracking-tight text-[var(--text-main)]">
                      {user?.name || "Bloop User"}
                    </h2>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#8B5CF6] px-2.5 py-0.5 rounded-full bg-[#8B5CF6]/10 border border-[#8B5CF6]/30 self-center sm:self-auto">
                      <Shield className="w-3 h-3" />
                      <span>Verified Account</span>
                    </span>
                  </div>

                  <p className="text-sm text-[var(--text-secondary)] mb-4 flex items-center justify-center sm:justify-start gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                    <span>{user?.email || "No email available"}</span>
                  </p>

                  {/* MongoDB User ID with Copy */}
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
                    <span className="text-[var(--text-muted)]">User ID:</span>
                    <span className="font-mono text-[11px] text-[var(--text-main)] truncate max-w-[180px]">
                      {user?._id || "..."}
                    </span>
                    <button
                      onClick={copyUserId}
                      title="Copy User ID"
                      className="p-1 rounded hover:bg-[var(--bg-secondary)] text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
                    >
                      {copiedId ? (
                        <Check className="w-3.5 h-3.5 text-[#A7F3D0]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Status Message */}
              {profileSuccessMsg && (
                <div className="mt-6 p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-[#A7F3D0] text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{profileSuccessMsg}</span>
                </div>
              )}

              {/* Edit Display Name Form */}
              <form onSubmit={handleUpdateName} className="mt-6 pt-6 border-t border-[var(--border-subtle)] space-y-4">
                <h3 className="text-xs uppercase font-bold tracking-wider text-[var(--text-secondary)] flex items-center gap-1.5">
                  <Edit3 className="w-3.5 h-3.5 text-[#8B5CF6]" />
                  <span>Update Profile Display Name</span>
                </h3>

                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Enter your display name"
                    className="flex-1 py-2.5 px-4 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-xl text-sm text-[var(--text-main)] focus:outline-none focus:border-[#8B5CF6] transition-colors"
                  />
                  <button
                    type="submit"
                    disabled={isUpdatingProfile || !newName.trim() || newName.trim() === user?.name}
                    className="py-2.5 px-6 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white font-semibold rounded-xl text-xs flex items-center justify-center gap-2 transition-all violet-glow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isUpdatingProfile ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Updating...</span>
                      </>
                    ) : (
                      <span>Save Changes</span>
                    )}
                  </button>
                </div>
              </form>
            </div>

            {/* Account & App Settings Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Appearance / Theme Selector */}
              <div className="bg-[var(--bg-secondary)] border border-[var(--border-subtle)] rounded-3xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-sm text-[var(--text-main)] flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#8B5CF6]" />
                    <span>Appearance Theme</span>
                  </h3>
                  <span className="text-[11px] text-[var(--text-secondary)] capitalize">{theme} mode</span>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2">
                  <button
                    onClick={() => setTheme("dark")}
                    className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                      theme === "dark"
                        ? "bg-[#182235] border-[#8B5CF6] text-white shadow-[0_0_15px_rgba(139,92,246,0.25)]"
                        : "bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-white"
                    }`}
                  >
                    <Moon className="w-4 h-4 text-[#8B5CF6] mb-2" />
                    <p className="text-xs font-bold text-[var(--text-main)]">Midnight Navy</p>
                    <p className="text-[10px] text-[var(--text-secondary)] mt-0.5">Dark theme (default)</p>
                  </button>

                  <button
                    onClick={() => setTheme("light")}
                    className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                      theme === "light"
                        ? "bg-slate-100 border-[#8B5CF6] text-black shadow-[0_0_15px_rgba(139,92,246,0.25)]"
                        : "bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-white"
                    }`}
                  >
                    <Sun className="w-4 h-4 text-[#8B5CF6] mb-2" />
                    <p className="text-xs font-bold text-[var(--text-main)]">Crisp Slate</p>
                    <p className="text-[10px] text-[var(--text-secondary)] mt-0.5">Light theme</p>
                  </button>
                </div>
              </div>

              {/* Microservices Status */}
              <div className="bg-[var(--bg-secondary)] border border-[var(--border-subtle)] rounded-3xl p-6 space-y-4">
                <h3 className="font-bold text-sm text-[var(--text-main)] flex items-center gap-2">
                  <Server className="w-4 h-4 text-[#A7F3D0]" />
                  <span>Microservices Architecture</span>
                </h3>

                <div className="space-y-2.5 pt-1 text-xs">
                  <div className="flex items-center justify-between p-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                    <span className="text-[var(--text-secondary)]">User Service</span>
                    <span className="text-[#A7F3D0] font-semibold flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-[#10B981] animate-pulse" />
                      :5000 (Active)
                    </span>
                  </div>

                  <div className="flex items-center justify-between p-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                    <span className="text-[var(--text-secondary)]">Chat Service</span>
                    <span className="text-[#A7F3D0] font-semibold flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-[#10B981] animate-pulse" />
                      :5002 (Active)
                    </span>
                  </div>

                  <div className="flex items-center justify-between p-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                    <span className="text-[var(--text-secondary)]">Mail Service</span>
                    <span className="text-[#A7F3D0] font-semibold flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-[#10B981] animate-pulse" />
                      :5001 (RabbitMQ)
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Logout Section */}
            <div className="bg-[var(--bg-secondary)] border border-[var(--border-subtle)] rounded-3xl p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div>
                <h4 className="font-bold text-sm text-[var(--text-main)]">Sign out of Bloop</h4>
                <p className="text-xs text-[var(--text-secondary)]">
                  Clears authentication token from this browser session.
                </p>
              </div>

              <button
                onClick={logout}
                className="py-2.5 px-6 rounded-2xl bg-red-500/10 hover:bg-red-500/20 text-red-400 font-semibold text-xs border border-red-500/30 transition-colors flex items-center gap-2 cursor-pointer shrink-0"
              >
                <LogOut className="w-4 h-4" />
                <span>Log Out</span>
              </button>
            </div>
          </div>
        </section>
      ) : (
        /* ======================================================== */
        /* 3. CONVERSATION PANEL & CHAT WINDOW (When navTab !== profile) */
        /* ======================================================== */
        <>
          {/* Conversation List Panel */}
          <aside
            className={`${
              activeChatId ? "hidden md:flex" : "flex"
            } w-full md:w-[320px] lg:w-[380px] flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-secondary)] shrink-0 h-full z-10`}
          >
            {/* User Profile Header (WhatsApp-Style Top Profile Card) */}
            <div className="p-3.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 flex items-center justify-between gap-3 shrink-0">
              <div
                onClick={() => setShowProfileDrawer(true)}
                className="flex items-center gap-3 cursor-pointer group min-w-0"
                title="View your Profile & Settings"
              >
                <div className="relative shrink-0">
                  <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#8B5CF6] to-[#A7F3D0] text-black font-black text-xs flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
                    {(user?.name || "U").slice(0, 2).toUpperCase()}
                  </div>
                  <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-[#10B981] border-2 border-[var(--bg-secondary)]" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-[var(--text-main)] truncate group-hover:text-[#8B5CF6] transition-colors">
                      {user?.name || "Bloop User"}
                    </span>
                    <Shield className="w-3 h-3 text-[#8B5CF6] shrink-0" />
                  </div>
                  <p className="text-[10px] text-[var(--text-muted)] truncate">
                    {user?.email || "Connected"}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => setShowProfileDrawer(true)}
                  title="Open User Profile Section"
                  className="px-2.5 py-1.5 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)] hover:border-[#8B5CF6] text-[var(--text-secondary)] hover:text-[#8B5CF6] transition-colors text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <UserIcon className="w-3.5 h-3.5 text-[#8B5CF6]" />
                  <span>Profile</span>
                </button>

                <button
                  onClick={handleOpenNewChat}
                  title="Start New Conversation"
                  className="p-2 rounded-xl bg-[#8B5CF6] hover:bg-[#7C3AED] text-white transition-all shadow-[0_0_12px_rgba(139,92,246,0.3)] cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Panel Header */}
            <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <div>
                <h1 className="text-base font-bold tracking-tight text-[var(--text-main)] flex items-center gap-2">
                  Chats
                  <span className="w-2 h-2 rounded-full bg-[#A7F3D0] animate-pulse"></span>
                </h1>
                <p className="text-[10px] text-[var(--text-secondary)]">
                  {conversations.length} {conversations.length === 1 ? "conversation" : "conversations"}
                </p>
              </div>

              <span className="text-[10px] uppercase font-bold tracking-wider text-[#A7F3D0] px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/20">
                Live
              </span>
            </div>

            {/* Search Bar & Filter Tabs */}
            <div className="px-4 py-3 border-b border-[var(--border-subtle)] space-y-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search conversations..."
                  className="w-full pl-10 pr-4 py-2 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-xl text-xs text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[#8B5CF6] transition-colors"
                />
              </div>

              {/* Filter Tabs: All, Unread */}
              <div className="flex items-center gap-1.5 p-1 bg-[var(--bg-elevated)] rounded-xl border border-[var(--border-subtle)]">
                <button
                  onClick={() => setFilterTab("all")}
                  className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                    filterTab === "all"
                      ? "bg-[#8B5CF6] text-white shadow-sm"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-main)]"
                  }`}
                >
                  All ({conversations.length})
                </button>
                <button
                  onClick={() => setFilterTab("unread")}
                  className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1 ${
                    filterTab === "unread"
                      ? "bg-[#8B5CF6] text-white shadow-sm"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-main)]"
                  }`}
                >
                  <span>Unread</span>
                  {totalUnreadCount > 0 && (
                    <span className="w-4 h-4 rounded-full bg-[#A7F3D0] text-black text-[9px] font-black flex items-center justify-center">
                      {totalUnreadCount}
                    </span>
                  )}
                </button>
              </div>
            </div>

            {/* Conversation Items List */}
            <div className="flex-1 overflow-y-auto divide-y divide-[var(--border-subtle)]/40">
              {loadingChats ? (
                <div className="p-8 text-center text-xs text-[var(--text-secondary)] flex flex-col items-center gap-2">
                  <RefreshCw className="w-4 h-4 animate-spin text-[#8B5CF6]" />
                  <span>Syncing bloop messages...</span>
                </div>
              ) : filteredConversations.length === 0 ? (
                <div className="p-8 text-center text-xs text-[var(--text-secondary)] flex flex-col items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center text-[#8B5CF6]">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <p className="font-semibold text-[var(--text-main)]">
                    {filterTab === "unread" ? "No unread messages" : "No conversations found"}
                  </p>
                  <p className="text-[11px] max-w-[200px]">
                    {searchQuery
                      ? "Try searching for a different contact name."
                      : "Click 'New Chat' above to launch a conversation with any registered user."}
                  </p>
                </div>
              ) : (
                filteredConversations.map((c) => {
                  const isSelected = c.chat._id === activeChatId;
                  const initials = (c.user.name || "U").slice(0, 2).toUpperCase();

                  return (
                    <div
                      key={c.chat._id}
                      onClick={() => {
                        setActiveChatId(c.chat._id);
                        setActiveParticipant(c.user);
                      }}
                      className={`p-3.5 flex items-center gap-3 cursor-pointer transition-all duration-150 ${
                        isSelected
                          ? "bg-[var(--bg-elevated)] border-l-4 border-l-[#8B5CF6]"
                          : "hover:bg-[var(--bg-elevated)]/60"
                      }`}
                    >
                      {/* User Avatar with Mint Online Ring */}
                      <div className="relative shrink-0">
                        <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#8B5CF6] to-[#A7F3D0] text-black font-bold flex items-center justify-center text-sm shadow-sm">
                          {initials}
                        </div>
                        <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#10B981] border-2 border-[var(--bg-secondary)] mint-glow-sm" />
                      </div>

                      {/* Details */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-sm font-semibold text-[var(--text-main)] truncate">
                            {c.user.name}
                          </span>
                          {c.chat.updatedAt && (
                            <span className="text-[10px] text-[var(--text-secondary)]">
                              {new Date(c.chat.updatedAt).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs text-[var(--text-secondary)] truncate">
                            {c.chat.latestMessage?.text || "No messages yet"}
                          </p>
                          {c.chat.unseenCount > 0 && (
                            <span className="bg-[#8B5CF6] text-white text-[10px] font-black px-2 py-0.5 rounded-full shadow-sm shrink-0">
                              {c.chat.unseenCount}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </aside>

          {/* Main Chat Window */}
          <section
            className={`${
              activeChatId ? "flex" : "hidden md:flex"
            } flex-1 flex-col h-full min-h-0 bg-[var(--bg-primary)] relative overflow-hidden`}
          >
            {activeChatId ? (
              <>
                {/* Conversation Header */}
                <header className="p-4 border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)] flex items-center justify-between z-10 shadow-sm shrink-0">
                  <div className="flex items-center gap-3">
                    {/* Back button on mobile */}
                    <button
                      onClick={() => setActiveChatId(null)}
                      className="md:hidden p-2 rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-main)] hover:bg-[var(--bg-elevated)] cursor-pointer"
                    >
                      <ArrowLeft className="w-5 h-5" />
                    </button>

                    {/* Recipient Avatar */}
                    <div className="relative shrink-0">
                      <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#8B5CF6] to-[#A7F3D0] text-black font-bold flex items-center justify-center text-sm shadow-sm">
                        {(activeParticipant?.name || "U").slice(0, 2).toUpperCase()}
                      </div>
                      <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-[#10B981] border-2 border-[var(--bg-secondary)]" />
                    </div>

                    <div>
                      <h2 className="text-sm font-bold text-[var(--text-main)] flex items-center gap-2">
                        {activeParticipant?.name || "Bloop Contact"}
                        <span className="text-[10px] font-normal text-[var(--accent-mint-text)] px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20">
                          online
                        </span>
                      </h2>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        {activeParticipant?.email || "1-on-1 Conversation"}
                      </p>
                    </div>
                  </div>

                  {/* Header Action Buttons */}
                  <div className="flex items-center gap-1.5">
                    {/* In-chat search toggle */}
                    <button
                      onClick={() => setShowChatSearch(!showChatSearch)}
                      title="Search messages in chat"
                      className={`p-2.5 rounded-xl border border-[var(--border-subtle)] transition-colors cursor-pointer ${
                        showChatSearch
                          ? "bg-[#8B5CF6] text-white border-[#8B5CF6]"
                          : "bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-main)]"
                      }`}
                    >
                      <Search className="w-4 h-4" />
                    </button>

                    {/* Manual Refresh */}
                    <button
                      onClick={() => activeChatId && fetchMessages(activeChatId)}
                      title="Refresh messages"
                      className="p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>

                    {/* Contact Info Drawer Toggle */}
                    <button
                      onClick={() => setShowInfoDrawer(!showInfoDrawer)}
                      title="Contact Information & Shared Media"
                      className={`p-2.5 rounded-xl border border-[var(--border-subtle)] transition-colors cursor-pointer ${
                        showInfoDrawer
                          ? "bg-[#8B5CF6] text-white border-[#8B5CF6]"
                          : "bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-main)]"
                      }`}
                    >
                      <Info className="w-4 h-4" />
                    </button>
                  </div>
                </header>

                {/* In-Chat Search Bar */}
                {showChatSearch && (
                  <div className="px-4 py-2 bg-[var(--bg-secondary)] border-b border-[var(--border-subtle)] flex items-center gap-2 shrink-0">
                    <Search className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                    <input
                      type="text"
                      value={chatSearchQuery}
                      onChange={(e) => setChatSearchQuery(e.target.value)}
                      placeholder="Find text in this chat..."
                      autoFocus
                      className="flex-1 py-1 px-2 bg-transparent text-xs text-[var(--text-main)] focus:outline-none"
                    />
                    {chatSearchQuery && (
                      <button
                        onClick={() => setChatSearchQuery("")}
                        className="text-[var(--text-muted)] hover:text-[var(--text-main)] text-xs"
                      >
                        Clear
                      </button>
                    )}
                    <button
                      onClick={() => {
                        setShowChatSearch(false);
                        setChatSearchQuery("");
                      }}
                      className="p-1 text-[var(--text-muted)] hover:text-[var(--text-main)]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {/* Messages Timeline (with min-h-0 for proper flexbox scrolling) */}
                <div
                  ref={scrollContainerRef}
                  onScroll={handleScroll}
                  className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-4 relative"
                >
                  {loadingMessages ? (
                    <div className="h-full flex items-center justify-center text-xs text-[var(--text-secondary)] gap-2">
                      <RefreshCw className="w-4 h-4 animate-spin text-[#8B5CF6]" />
                      <span>Loading message thread...</span>
                    </div>
                  ) : filteredMessages.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center p-8">
                      <div className="w-14 h-14 rounded-3xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)] flex items-center justify-center text-[#8B5CF6] mb-3 shadow-[0_0_20px_rgba(139,92,246,0.2)]">
                        <Sparkles className="w-7 h-7" />
                      </div>
                      <h3 className="text-base font-bold text-[var(--text-main)] mb-1">
                        {chatSearchQuery ? "No matching messages" : "Start the conversation"}
                      </h3>
                      <p className="text-xs text-[var(--text-secondary)] max-w-sm">
                        {chatSearchQuery
                          ? "No messages match your search term in this chat."
                          : `Send your first message or share an image with ${activeParticipant?.name}.`}
                      </p>
                    </div>
                  ) : (
                    filteredMessages.map((m, idx) => {
                      const senderId =
                        typeof m.sender === "object"
                          ? (m.sender as any)?._id?.toString()
                          : m.sender?.toString();
                      const isMine = Boolean(user?._id && senderId && senderId === user._id.toString());
                      const time = m.createdAt
                        ? new Date(m.createdAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : "";

                      return (
                        <div
                          key={m._id || `msg-${idx}`}
                          className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}
                        >
                          <div
                            className={`max-w-[85%] md:max-w-[70%] rounded-2xl p-3.5 shadow-md transition-all ${
                              isMine
                                ? "bg-[#7C3AED] text-white rounded-tr-xs shadow-[0_4px_15px_rgba(124,58,237,0.3)]"
                                : "bg-[var(--bg-elevated)] text-[var(--text-main)] border border-[var(--border-subtle)] rounded-tl-xs"
                            }`}
                          >
                            {/* Image Attachment */}
                            {m.image?.url && (
                              <div className="mb-2 overflow-hidden rounded-xl bg-black/20">
                                <img
                                  src={m.image.url}
                                  alt="Attachment"
                                  onClick={() => setLightboxImageUrl(m.image?.url || null)}
                                  className="max-h-64 w-auto rounded-xl object-cover cursor-pointer hover:opacity-95 transition-opacity"
                                />
                              </div>
                            )}

                            {/* Text Message */}
                            {m.text ? (
                              <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                                {m.text}
                              </p>
                            ) : !m.image?.url ? (
                              <p className="text-sm leading-relaxed whitespace-pre-wrap break-words italic opacity-75">
                                {(m as any).message || "(Message sent)"}
                              </p>
                            ) : null}

                            {/* Metadata Footer: Timestamp & Read Receipts */}
                            <div
                              className={`flex items-center gap-1.5 mt-1 text-[10px] ${
                                isMine ? "text-violet-200 justify-end" : "text-[var(--text-secondary)] justify-start"
                              }`}
                            >
                              <span>{time}</span>
                              {isMine && (
                                <span title={m.seen ? "Seen by recipient" : "Delivered"}>
                                  {m.seen ? (
                                    <CheckCheck className="w-3.5 h-3.5 text-[#A7F3D0]" />
                                  ) : (
                                    <Check className="w-3.5 h-3.5 text-violet-300" />
                                  )}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Scroll-to-bottom Floating Button */}
                {showScrollBottom && (
                  <button
                    onClick={scrollToBottom}
                    className="absolute right-6 bottom-24 p-2.5 rounded-full bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-[#8B5CF6] hover:bg-[#8B5CF6] hover:text-white shadow-lg transition-all duration-200 cursor-pointer z-10"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </button>
                )}

                {/* Message Composer Dock */}
                <footer className="p-3 md:p-4 border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)] shrink-0">
                  {/* Selected Image Thumbnail Preview */}
                  {imagePreviewUrl && (
                    <div className="mb-3 relative inline-block">
                      <img
                        src={imagePreviewUrl}
                        alt="Preview"
                        className="w-20 h-20 object-cover rounded-2xl border-2 border-[#8B5CF6] shadow-md"
                      />
                      <button
                        onClick={clearSelectedImage}
                        title="Remove attachment"
                        className="absolute -top-2 -right-2 bg-black text-white p-1 rounded-full border border-white hover:bg-red-500 transition-colors"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}

                  <form onSubmit={handleSendMessage} className="flex items-center gap-2">
                    {/* Hidden Image Picker Input */}
                    <input
                      type="file"
                      accept="image/png, image/jpeg, image/jpg, image/webp, image/gif"
                      ref={fileInputRef}
                      onChange={handleImageSelect}
                      className="hidden"
                    />

                    {/* Attach Image Button */}
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      title="Attach image (JPG, PNG, WebP)"
                      className="p-3 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[#8B5CF6] text-[var(--text-secondary)] hover:text-[#8B5CF6] transition-colors cursor-pointer"
                    >
                      <ImageIcon className="w-4 h-4" />
                    </button>

                    {/* Message Input */}
                    <input
                      type="text"
                      value={messageText}
                      onChange={(e) => setMessageText(e.target.value)}
                      placeholder="Type a bloop message..."
                      className="flex-1 py-3 px-4 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-2xl text-sm text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[#8B5CF6] transition-colors"
                    />

                    {/* Send Button */}
                    <button
                      type="submit"
                      disabled={isSending || (!messageText.trim() && !selectedImage)}
                      className="py-3 px-5 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white font-semibold rounded-2xl text-sm flex items-center justify-center gap-2 transition-all duration-150 violet-glow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isSending ? (
                        <RefreshCw className="w-4 h-4 animate-spin text-white" />
                      ) : (
                        <Send className="w-4 h-4 text-white" />
                      )}
                      <span className="hidden sm:inline">Send</span>
                    </button>
                  </form>
                </footer>
              </>
            ) : (
              /* Empty State (No Chat Selected) */
              <div className="h-full flex flex-col items-center justify-center text-center p-8">
                <div className="w-20 h-20 rounded-3xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)] flex items-center justify-center text-[#8B5CF6] mb-4 shadow-[0_0_30px_rgba(139,92,246,0.2)]">
                  <span className="text-3xl font-black bg-gradient-to-tr from-[#8B5CF6] to-[#A7F3D0] bg-clip-text text-transparent">
                    bloop
                  </span>
                </div>
                <h2 className="text-2xl font-bold tracking-tight text-[var(--text-main)] mb-2">
                  Select a conversation
                </h2>
                <p className="text-sm text-[var(--text-secondary)] max-w-sm mb-6">
                  Pick a contact from your conversation list or start a new bloop message.
                </p>
                <button
                  onClick={handleOpenNewChat}
                  className="py-3 px-5 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white font-semibold rounded-2xl text-sm flex items-center gap-2 transition-all violet-glow-sm cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Start New Conversation</span>
                </button>
              </div>
            )}
          </section>

          {/* Right-Side Contact Info Drawer */}
          {showInfoDrawer && activeParticipant && (
            <aside className="w-72 lg:w-80 bg-[var(--bg-secondary)] border-l border-[var(--border-subtle)] flex flex-col h-full shrink-0 z-20">
              <div className="p-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
                <h3 className="font-bold text-sm text-[var(--text-main)]">Contact Details</h3>
                <button
                  onClick={() => setShowInfoDrawer(false)}
                  className="p-1 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-main)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-6 flex flex-col items-center text-center border-b border-[var(--border-subtle)]">
                <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-[#8B5CF6] to-[#A7F3D0] text-black font-black text-2xl flex items-center justify-center mb-3 shadow-md">
                  {(activeParticipant.name || "U").slice(0, 2).toUpperCase()}
                </div>
                <h4 className="text-base font-bold text-[var(--text-main)]">{activeParticipant.name}</h4>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">{activeParticipant.email}</p>
                <span className="mt-3 text-[11px] font-semibold text-[var(--accent-mint-text)] px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20">
                  Active on Bloop
                </span>
              </div>

              {/* Shared Media Gallery */}
              <div className="p-4 flex-1 overflow-y-auto">
                <h4 className="text-xs font-bold text-[var(--text-main)] uppercase tracking-wider mb-3 flex items-center justify-between">
                  <span>Shared Images</span>
                  <span className="text-[var(--text-secondary)] font-normal">({sharedMediaMessages.length})</span>
                </h4>

                {sharedMediaMessages.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)] text-center py-6">
                    No images shared in this chat yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    {sharedMediaMessages.map((m, i) => (
                      <img
                        key={m._id || `media-${i}`}
                        src={m.image?.url}
                        alt="Shared"
                        onClick={() => setLightboxImageUrl(m.image?.url || null)}
                        className="w-full h-20 object-cover rounded-xl border border-[var(--border-subtle)] cursor-pointer hover:opacity-80 transition-opacity"
                      />
                    ))}
                  </div>
                )}
              </div>
            </aside>
          )}
        </>
      )}

      {/* ======================================================== */}
      {/* 4. MODAL: START NEW BLOOP (CONTACT DIRECTORY)           */}
      {/* ======================================================== */}
      {showNewChatModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[var(--bg-secondary)] border border-[var(--border-subtle)] rounded-3xl w-full max-w-md p-6 relative shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-[#8B5CF6]/15 text-[#8B5CF6] flex items-center justify-center">
                  <Users className="w-4 h-4" />
                </div>
                <h3 className="text-lg font-bold text-[var(--text-main)]">Start New Conversation</h3>
              </div>
              <button
                onClick={() => setShowNewChatModal(false)}
                className="text-[var(--text-secondary)] hover:text-[var(--text-main)] p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Search Input */}
            <div className="relative mb-4">
              <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={userSearchQuery}
                onChange={(e) => setUserSearchQuery(e.target.value)}
                placeholder="Search registered contacts..."
                className="w-full pl-10 pr-4 py-2.5 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-2xl text-xs text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[#8B5CF6]"
              />
            </div>

            {/* Contacts List */}
            <div className="max-h-64 overflow-y-auto space-y-2 divide-y divide-[var(--border-subtle)]/40">
              {allUsers.filter((u) =>
                u.name.toLowerCase().includes(userSearchQuery.toLowerCase()) ||
                u.email.toLowerCase().includes(userSearchQuery.toLowerCase())
              ).length === 0 ? (
                <p className="text-xs text-center text-[var(--text-muted)] py-6">
                  No other contacts found.
                </p>
              ) : (
                allUsers
                  .filter((u) =>
                    u.name.toLowerCase().includes(userSearchQuery.toLowerCase()) ||
                    u.email.toLowerCase().includes(userSearchQuery.toLowerCase())
                  )
                  .map((u) => (
                    <div
                      key={u._id}
                      onClick={() => handleStartChat(u._id, u.name)}
                      className="pt-2 flex items-center justify-between p-2 rounded-2xl hover:bg-[var(--bg-elevated)] cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#8B5CF6] to-[#A7F3D0] text-black font-bold flex items-center justify-center text-xs">
                          {u.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-[var(--text-main)]">{u.name}</p>
                          <p className="text-[10px] text-[var(--text-secondary)]">{u.email}</p>
                        </div>
                      </div>
                      <span className="text-[11px] font-semibold text-[#8B5CF6] px-3 py-1 rounded-full bg-[#8B5CF6]/10 border border-[#8B5CF6]/20">
                        Chat →
                      </span>
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* 5. IMAGE LIGHTBOX MODAL                                  */}
      {/* ======================================================== */}
      {lightboxImageUrl && (
        <div
          onClick={() => setLightboxImageUrl(null)}
          className="fixed inset-0 bg-black/90 backdrop-blur-md z-50 flex items-center justify-center p-4 cursor-zoom-out"
        >
          <div className="relative max-w-4xl max-h-[90vh]">
            <img
              src={lightboxImageUrl}
              alt="Enlarged media"
              className="max-w-full max-h-[85vh] rounded-2xl object-contain shadow-2xl border border-[var(--border-subtle)]"
            />
            <button
              onClick={() => setLightboxImageUrl(null)}
              className="absolute -top-10 right-0 text-white bg-[var(--bg-elevated)] p-2 rounded-full border border-[var(--border-subtle)] hover:bg-[#8B5CF6] transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}
      {/* ======================================================== */}
      {/* 6. USER PROFILE SLIDE-OVER DRAWER (Instant Access)       */}
      {/* ======================================================== */}
      {showProfileDrawer && (
        <div 
          onClick={() => setShowProfileDrawer(false)}
          className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex justify-start animate-in fade-in duration-200"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[var(--bg-secondary)] border-r border-[var(--border-subtle)] h-full flex flex-col p-6 shadow-2xl overflow-y-auto"
          >
            {/* Drawer Header */}
            <div className="flex items-center justify-between pb-4 border-b border-[var(--border-subtle)] mb-6">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-[#8B5CF6]/15 text-[#8B5CF6] flex items-center justify-center">
                  <UserIcon className="w-4 h-4" />
                </div>
                <h3 className="text-lg font-bold text-[var(--text-main)]">User Profile & Account</h3>
              </div>
              <button
                onClick={() => setShowProfileDrawer(false)}
                className="p-1 rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-main)] hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Profile Avatar & Info */}
            <div className="flex flex-col items-center text-center p-6 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-3xl mb-6 relative overflow-hidden">
              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#8B5CF6] via-[#A7F3D0] to-[#8B5CF6]" />
              
              <div className="relative mb-3">
                <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-[#8B5CF6] to-[#A7F3D0] text-black font-black text-2xl flex items-center justify-center shadow-lg">
                  {(user?.name || "U").slice(0, 2).toUpperCase()}
                </div>
                <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-[#10B981] border-2 border-[var(--bg-elevated)]" />
              </div>

              <h4 className="text-xl font-bold text-[var(--text-main)]">{user?.name || "Bloop User"}</h4>
              <p className="text-xs text-[var(--text-secondary)] flex items-center gap-1 mt-1">
                <Mail className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                <span>{user?.email || "No email available"}</span>
              </p>

              {/* User ID with Copy */}
              <div className="mt-3 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
                <span className="text-[var(--text-muted)]">ID:</span>
                <span className="font-mono text-[11px] text-[var(--text-main)] truncate max-w-[150px]">
                  {user?._id || "..."}
                </span>
                <button
                  onClick={copyUserId}
                  title="Copy User ID"
                  className="p-1 rounded hover:bg-[var(--bg-elevated)] text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
                >
                  {copiedId ? (
                    <Check className="w-3.5 h-3.5 text-[#A7F3D0]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>

            {/* Status Message */}
            {profileSuccessMsg && (
              <div className="mb-4 p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-[#A7F3D0] text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{profileSuccessMsg}</span>
              </div>
            )}

            {/* Edit Display Name Form */}
            <form onSubmit={handleUpdateName} className="mb-6 space-y-3">
              <label className="text-xs uppercase font-bold tracking-wider text-[var(--text-secondary)] flex items-center gap-1.5">
                <Edit3 className="w-3.5 h-3.5 text-[#8B5CF6]" />
                <span>Edit Display Name</span>
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Enter new display name"
                  className="flex-1 py-2 px-3 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-xl text-xs text-[var(--text-main)] focus:outline-none focus:border-[#8B5CF6]"
                />
                <button
                  type="submit"
                  disabled={isUpdatingProfile || !newName.trim() || newName.trim() === user?.name}
                  className="py-2 px-4 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white font-semibold rounded-xl text-xs flex items-center justify-center gap-1.5 transition-all violet-glow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isUpdatingProfile ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <span>Save</span>
                  )}
                </button>
              </div>
            </form>

            {/* Theme Toggle Section */}
            <div className="p-4 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-2xl mb-6">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-[var(--text-main)] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#8B5CF6]" />
                  <span>Theme Mode</span>
                </span>
                <span className="text-[10px] text-[var(--text-secondary)] capitalize">{theme}</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setTheme("dark")}
                  className={`py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                    theme === "dark"
                      ? "bg-[#182235] border-[#8B5CF6] text-white shadow-sm"
                      : "bg-[var(--bg-secondary)] border-[var(--border-subtle)] text-[var(--text-secondary)]"
                  }`}
                >
                  <Moon className="w-3.5 h-3.5 text-[#8B5CF6]" />
                  <span>Dark</span>
                </button>
                <button
                  onClick={() => setTheme("light")}
                  className={`py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                    theme === "light"
                      ? "bg-slate-100 border-[#8B5CF6] text-black shadow-sm"
                      : "bg-[var(--bg-secondary)] border-[var(--border-subtle)] text-[var(--text-secondary)]"
                  }`}
                >
                  <Sun className="w-3.5 h-3.5 text-[#8B5CF6]" />
                  <span>Light</span>
                </button>
              </div>
            </div>

            {/* Microservices Health Monitor */}
            <div className="p-4 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-2xl mb-6 space-y-2">
              <h5 className="text-[11px] font-bold text-[var(--text-secondary)] uppercase tracking-wider flex items-center gap-1.5">
                <Server className="w-3.5 h-3.5 text-[#8B5CF6]" />
                <span>Microservice Status</span>
              </h5>
              <div className="flex items-center justify-between text-xs py-1">
                <span className="text-[var(--text-secondary)]">User Service (:5000)</span>
                <span className="text-[#A7F3D0] font-semibold flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-[#10B981] animate-pulse" /> Active
                </span>
              </div>
              <div className="flex items-center justify-between text-xs py-1">
                <span className="text-[var(--text-secondary)]">Chat Service (:5002)</span>
                <span className="text-[#A7F3D0] font-semibold flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-[#10B981] animate-pulse" /> Active
                </span>
              </div>
              <div className="flex items-center justify-between text-xs py-1">
                <span className="text-[var(--text-secondary)]">Mail Service (:5001)</span>
                <span className="text-[#A7F3D0] font-semibold flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-[#10B981] animate-pulse" /> Active
                </span>
              </div>
            </div>

            {/* Full Profile View Button & Logout */}
            <div className="mt-auto space-y-2 pt-4">
              <button
                onClick={() => {
                  setShowProfileDrawer(false);
                  setNavTab("profile");
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-[#8B5CF6]/15 hover:bg-[#8B5CF6]/25 text-[#8B5CF6] font-semibold text-xs border border-[#8B5CF6]/30 flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <span>Open Full Profile Dashboard</span>
                <span>→</span>
              </button>

              <button
                onClick={logout}
                className="w-full py-2.5 px-4 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 font-semibold text-xs border border-red-500/30 flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Log Out of Bloop</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
