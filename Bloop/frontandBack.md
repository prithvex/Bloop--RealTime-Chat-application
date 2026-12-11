# Bloop Frontend & Backend Coordination Reference (`frontandBack.md`)

> **Notice**: This document details the exact communication protocols, network boundaries, data contracts, and integration workflows between the Bloop Frontend (`Next.js`) and the Bloop Backend Microservices (`User`, `Chat`, and `Mail`).

---

## 1. System Topology & Network Map

```
+---------------------------------------------------------------------------------------+
|                                    CLIENT BROWSER                                     |
|                              Bloop Frontend (Next.js 16)                              |
|                                 http://localhost:3000                                 |
+---------------------------+-----------------------------------+-----------------------+
                            |                                   |
                  (1) Auth & Profiles                  (2) Messaging & Media
                 REST / JSON API Calls                 REST / Multipart Calls
                            |                                   |
                            v                                   v
             +------------------------------+    +------------------------------+
             |         User Service         |    |         Chat Service         |
             |    http://localhost:5000     |    |    http://localhost:5002     |
             +--------------+---------------+    +--------------+---------------+
                            |                                   |
                (3) Publishes "send-otp"           (4) Queries User Profile
                      AMQP Message                    Inter-Service HTTP
                            |                                   |
                            v                                   |
             +------------------------------+                   |
             |           RabbitMQ           |                   |
             |       Port: 5672/15672       |                   |
             +--------------+---------------+                   |
                            |                                   |
                 (5) Consumes "send-otp"                        |
                            |                                   |
                            v                                   |
             +------------------------------+                   |
             |         Mail Service         |                   |
             |    http://localhost:5001     |                   |
             +--------------+---------------+                   |
                            |                                   |
                     (6) Sends Email                            |
                            |                                   |
                            v                                   v
                  +--------------------+             +--------------------+
                  |  Gmail SMTP Server |             |  User Service API  |
                  |   Port 465 (SSL)   |             | (GET /api/v1/user) |
                  +--------------------+             +--------------------+
```

### Network Ports & Responsibilities:
| Component | Host / Port | Role | Protocol | CORS Required? |
| :--- | :--- | :--- | :--- | :--- |
| **Bloop Frontend** | `http://localhost:3000` | UI Dashboard, Auth, State | HTTP / Client | N/A (Origin) |
| **User Service** | `http://localhost:5000` | Authentication, Profile, JWT | HTTP (Express) | **Yes** (`app.use(cors())`) |
| **Chat Service** | `http://localhost:5002` | Chats, Messages, Cloudinary | HTTP (Express) | **Yes** (`app.use(cors())`) |
| **Mail Service** | `http://localhost:5001` | Queue Consumer, Email Dispatch | AMQP / SMTP | No (Internal worker) |
| **RabbitMQ** | `localhost:5672` | Message Broker | AMQP | No |
| **Upstash Redis** | `rediss://...:6379` | OTP storage & Rate limiting | Redis / TLS | No |
| **MongoDB Atlas** | `mongodb+srv://...` | Persistent Database | Mongo Wire | No |
| **Cloudinary** | `api.cloudinary.com` | Media storage for chat images | HTTPS | No |

---

## 2. End-to-End Workflow & Coordination Sequences

### Sequence 1: Passwordless OTP Authentication Flow
```
[Frontend (app/page.tsx)]   [User Service (:5000)]   [Redis]   [RabbitMQ]   [Mail Service (:5001)]
           |                          |                 |           |                 |
     1. Enters email                  |                 |           |                 |
     -------------------------------->|                 |           |                 |
         POST /api/v1/login           |                 |           |                 |
                                2. Check rate-limit     |           |                 |
                                      ----------------->|           |                 |
                                3. Generate 6-digit OTP |           |                 |
                                4. Store OTP (EX 300)   |           |                 |
                                      ----------------->|           |                 |
                                5. Set rate limit (EX 60)           |                 |
                                      ----------------->|           |                 |
                                6. Publish message                  |                 |
                                   { to, subject, body } ---------->|                 |
                                                        |           |  7. Consume msg |
                                                        |           |---------------->|
                                8. Return { message }   |           |                 |
     <--------------------------------|                 |           |  8. Send email  |
     9. Prompt for 6-digit code       |                 |           |     via Gmail   |
                                      |                 |           |                 |
    10. Enters OTP: "123456"          |                 |           |                 |
     -------------------------------->|                 |           |                 |
         POST /api/v1/verify          |                 |           |                 |
                               11. Check stored OTP     |           |                 |
                                      ----------------->|           |                 |
                               12. Match? Delete key    |           |                 |
                                      ----------------->|           |                 |
                               13. Upsert User in MongoDB           |                 |
                               14. Sign 15-day JWT { user }         |                 |
    15. Return { user, token }        |                 |           |                 |
     <--------------------------------|                 |           |                 |
    16. Save in localStorage          |                 |           |                 |
    17. Redirect to /chat             |                 |           |                 |
```

---

### Sequence 2: Chat Creation & Directory Browsing
1. **User Discovery**:
   - In `/chat`, the user clicks the `+ New Chat` button.
   - Frontend issues `GET http://localhost:5000/api/v1/user/all` with header `Authorization: Bearer <token>`.
   - User Service verifies token using `isAuth` middleware and returns all registered users `User[]`.
   - Frontend filters out the logged-in user and displays the contact list with instant search.
2. **Chat Initiation**:
   - User clicks on a contact.
   - Frontend sends `POST http://localhost:5002/api/v1/chat/new` with body `{ otherUserId: "64f..." }`.
   - Chat Service queries MongoDB:
     ```typescript
     Chat.findOne({ users: { $all: [userId, otherUserId], $size: 2 } });
     ```
   - If conversation exists: returns `{ message: "Chat already exists", chatId }`.
   - If conversation is new: creates document in MongoDB and returns `{ message: "New chat created", chatId }`.
   - Frontend immediately sets `activeChatId` and opens the chat thread.

---

### Sequence 3: Conversation Synchronization & Inter-Service Enrichment
1. **Listing Conversations**:
   - Frontend periodically requests `GET http://localhost:5002/api/v1/chat/all`.
   - Chat Service finds all chats for `req.user._id`:
     ```typescript
     Chat.find({ users: userId }).sort({ updatedAt: -1 });
     ```
2. **Inter-Service Data Enrichment**:
   - For each chat, the Chat Service calculates unread messages:
     ```typescript
     Messages.countDocuments({ chatId: chat._id, sender: { $ne: userId }, seen: false });
     ```
   - Chat Service extracts `otherUserId` and issues an internal HTTP call:
     ```typescript
     GET http://localhost:5000/api/v1/user/${otherUserId}
     ```
   - It combines the User Service response (`{ name, email }`) with chat metadata (`latestMessage`, `unseenCount`) into a unified `Conversation` payload and returns it to the Frontend.

---

### Sequence 4: Message Dispatch with Media Uploads
1. **Dispatching Message**:
   - User types text or selects an image attachment (`<input type="file" accept="image/*">`).
   - Frontend constructs a `FormData` payload:
     - `chatId`: Target conversation ObjectId.
     - `text` *(optional)*: Message text.
     - `image` *(optional)*: Binary image file.
   - Frontend issues `POST http://localhost:5002/api/v1/message` with header `Authorization: Bearer <token>`.
2. **Media Pipeline (Multer + Cloudinary)**:
   - Chat Service runs `upload.single("image")` multer middleware.
   - If image is present:
     - Uploads stream directly to Cloudinary folder `chat-images`.
     - Cloudinary resizes image to max 800x600 with auto quality and returns CDN URL.
   - Saves message document in MongoDB:
     ```typescript
     new Message({
       chatId,
       sender: senderId,
       text,
       image: { url: file.path, publicId: file.filename },
       messageType: imageFile ? "image" : "text",
       seen: false,
     });
     ```
   - Updates `Chat.latestMessage` and `updatedAt`.
   - Returns `{ message: savedMessage, sender: senderId }`.
   - Frontend appends the new message into the live thread with smooth scrolling.

---

### Sequence 5: Read Receipts & Delivery Tracking
1. **Opening Conversation**:
   - When a conversation becomes active, Frontend requests:
     ```
     GET http://localhost:5002/api/v1/message/:chatId
     ```
2. **Backend Seen Marking**:
   - Chat Service automatically marks all unread incoming messages as seen:
     ```typescript
     await Messages.updateMany({
       chatId: chatId,
       sender: { $ne: userId },
       seen: false,
     }, {
       seen: true,
       seenAt: new Date(),
     });
     ```
3. **Frontend Rendering**:
   - Outgoing messages sent by the logged-in user display read receipts:
     - `✓` (Single gray check): Sent and delivered to server, unread by recipient.
     - `✓✓` (Double mint-green check in `#A7F3D0`): Seen by recipient.

---

### Sequence 6: Profile & Display Name Updates
1. User clicks the `Settings` icon in the navigation rail or the profile button.
2. User submits a new display name -> Frontend sends:
   ```
   POST http://localhost:5000/api/v1/update/user
   Body: { "name": "Alex" }
   Header: Authorization: Bearer <old_token>
   ```
3. User Service saves changes to MongoDB (`await user.save()`) and issues a fresh signed JWT token containing the new name.
4. Frontend updates `AuthContext`, replaces `bloop_token` in `localStorage`, and updates the UI instantaneously.

---

## 3. Data Contracts & Type Synchronization

The frontend types in [`frontend/my-app/lib/api.ts`](file:///e:/Desktop/RealTime-ChatApp/Bloop/frontend/my-app/lib/api.ts) map 1-to-1 with the backend Mongoose models:

| Frontend TypeScript Interface | Backend Model / Document |
| :--- | :--- |
| `User` (`_id`, `name`, `email`, `createdAt`) | `IUser` ([`backend/user/src/model/user.ts`](file:///e:/Desktop/RealTime-ChatApp/Bloop/backend/user/src/model/user.ts)) |
| `ChatItem` (`_id`, `users`, `latestMessage`, `unseenCount`) | `IChat` ([`backend/chat/src/models/chat.ts`](file:///e:/Desktop/RealTime-ChatApp/Bloop/backend/chat/src/models/chat.ts)) |
| `Message` (`_id`, `chatId`, `sender`, `text`, `image`, `seen`, `seenAt`) | `IMessage` ([`backend/chat/src/models/messages.ts`](file:///e:/Desktop/RealTime-ChatApp/Bloop/backend/chat/src/models/messages.ts)) |

---

## 4. Unsupported / Omitted Backend Capabilities

Per the specification, features without backend route or schema support have been deliberately omitted from the frontend UI:
- **Group conversations**: Backend only supports two-user 1-on-1 pairs (`users: [userId, otherUserId]`).
- **Voice / Video call signaling**: No WebRTC signaling server exists in the backend.
- **Document / Audio recordings**: Multer in Chat Service restricts uploads to image MIME types only (`file.mimetype.startsWith("image/")`).
- **Message reactions / edits / deletes**: No endpoints exist for editing, deleting, or adding reaction emojis to messages.
- **Starred / Archived chats**: No flags exist in MongoDB schemas for starred messages or archived conversations.
- **WebSocket server**: Sockets are planned on the backend (`// Socket Setup --> Remaining`); frontend utilizes automatic 3–5s REST polling.
