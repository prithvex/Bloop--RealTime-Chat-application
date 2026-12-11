// Bloop API Client - Resilient service coordination

export const USER_SERVICE_URL =
  process.env.NEXT_PUBLIC_USER_API_URL || "http://localhost:5000/api/v1";

export const CHAT_SERVICE_URL =
  process.env.NEXT_PUBLIC_CHAT_API_URL || "http://localhost:5002/api/v1";

export interface User {
  _id: string;
  name: string;
  email: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ChatParticipant {
  _id: string;
  name: string;
  email?: string;
}

export interface LatestMessage {
  text: string;
  sender: string;
}

export interface ChatItem {
  _id: string;
  users: string[];
  latestMessage?: LatestMessage | null;
  unseenCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Conversation {
  user: ChatParticipant;
  chat: ChatItem;
}

export interface MessageImage {
  url: string;
  publicId?: string;
}

export interface Message {
  _id: string;
  chatId: string;
  sender: string;
  text?: string;
  image?: MessageImage;
  messageType: "text" | "image";
  seen: boolean;
  seenAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface VerifyResponse {
  message: string;
  user: User;
  token: string;
}

// Robust response parser that safely handles HTML error pages without throwing SyntaxError
async function safeParseJson<T>(res: Response, defaultError: string): Promise<T> {
  const contentType = res.headers.get("content-type") || "";
  let json: any = null;

  if (contentType.includes("application/json")) {
    try {
      json = await res.json();
    } catch {
      // JSON parse error
    }
  }

  if (!res.ok) {
    if (json && json.message) {
      throw new Error(json.message);
    }
    const textSnippet = !json ? (await res.text().catch(() => "")).slice(0, 100) : "";
    throw new Error(
      json?.message || `${defaultError} (${res.status}${textSnippet ? `: ${textSnippet}` : ""})`
    );
  }

  return json as T;
}

// Helper for standard JSON headers with optional token
function getAuthHeaders(token?: string | null): HeadersInit {
  const headers: HeadersInit = {
    "Content-Type": "application/json",
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  return headers;
}

// ---------------- USER SERVICE API CALLS ---------------- //

export async function requestOtp(email: string): Promise<{ message: string }> {
  const res = await fetch(`${USER_SERVICE_URL}/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
  return safeParseJson<{ message: string }>(res, "Failed to send OTP code");
}

export async function verifyOtp(
  email: string,
  otp: string
): Promise<VerifyResponse> {
  const res = await fetch(`${USER_SERVICE_URL}/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, otp }),
  });
  return safeParseJson<VerifyResponse>(res, "Invalid or expired OTP");
}

export async function getMyProfile(token: string): Promise<User> {
  const res = await fetch(`${USER_SERVICE_URL}/me`, {
    method: "GET",
    headers: getAuthHeaders(token),
  });
  return safeParseJson<User>(res, "Failed to load user profile");
}

export async function getAllUsers(token: string): Promise<User[]> {
  const res = await fetch(`${USER_SERVICE_URL}/user/all`, {
    method: "GET",
    headers: getAuthHeaders(token),
  });
  const data = await safeParseJson<User[]>(res, "Failed to fetch user directory");
  return Array.isArray(data) ? data : [];
}

export async function updateUserName(
  token: string,
  name: string
): Promise<{ message: string; user: User; token: string }> {
  const res = await fetch(`${USER_SERVICE_URL}/update/user`, {
    method: "POST",
    headers: getAuthHeaders(token),
    body: JSON.stringify({ name }),
  });
  return safeParseJson<{ message: string; user: User; token: string }>(
    res,
    "Failed to update profile name"
  );
}

// ---------------- CHAT SERVICE API CALLS ---------------- //

export async function getAllChats(token: string): Promise<Conversation[]> {
  const res = await fetch(`${CHAT_SERVICE_URL}/chat/all`, {
    method: "GET",
    headers: getAuthHeaders(token),
  });
  const data = await safeParseJson<{ chats: Conversation[] }>(res, "Failed to load chats");
  return data?.chats || [];
}

export async function createNewChat(
  token: string,
  otherUserId: string
): Promise<{ message: string; chatId: string }> {
  const res = await fetch(`${CHAT_SERVICE_URL}/chat/new`, {
    method: "POST",
    headers: getAuthHeaders(token),
    body: JSON.stringify({ otherUserId }),
  });
  return safeParseJson<{ message: string; chatId: string }>(
    res,
    "Failed to create conversation"
  );
}

export async function getMessagesByChat(
  token: string,
  chatId: string
): Promise<{ messages: Message[]; user: ChatParticipant }> {
  // Prevent calling backend if chatId is invalid or undefined
  if (!chatId || chatId === "undefined" || chatId === "null") {
    return { messages: [], user: { _id: "", name: "Unknown" } };
  }

  const res = await fetch(`${CHAT_SERVICE_URL}/message/${chatId}`, {
    method: "GET",
    headers: getAuthHeaders(token),
  });

  const data = await safeParseJson<{ messages: Message[]; user: ChatParticipant }>(
    res,
    "Failed to load messages"
  );

  return {
    messages: Array.isArray(data?.messages) ? data.messages : [],
    user: data?.user || { _id: "", name: "User" },
  };
}

export async function sendMessage(
  token: string,
  chatId: string,
  text?: string,
  imageFile?: File | null
): Promise<{ message: Message; sender: string }> {
  if (!chatId || chatId === "undefined") {
    throw new Error("Cannot send message without a valid conversation selected.");
  }

  const formData = new FormData();
  formData.append("chatId", chatId);
  if (text && text.trim()) {
    formData.append("text", text.trim());
  }
  if (imageFile) {
    formData.append("image", imageFile);
  }

  const res = await fetch(`${CHAT_SERVICE_URL}/message`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: formData,
  });

  return safeParseJson<{ message: Message; sender: string }>(
    res,
    "Failed to send message"
  );
}
