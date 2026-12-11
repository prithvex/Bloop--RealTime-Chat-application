# Bloop Backend Architecture & API Reference

> **Notice**: This document serves as the single source of truth for the Bloop backend. Reference this file directly to understand service architectures, data models, endpoints, messaging workflows, environment variables, and inter-service dependencies.

---

## 1. System Overview

Bloop backend is built as an event-driven, TypeScript microservice architecture consisting of three independent services:

```
                  +------------------------------------------------------+
                  |                   Client (Frontend)                  |
                  +--------------------------+---------------------------+
                                             |
                      +----------------------+----------------------+
                      | HTTP (REST)                                 | HTTP (REST + Multer)
                      v                                             v
         +--------------------------+                  +--------------------------+
         |       User Service       |                  |       Chat Service       |
         |       (Port: 5000)       |                  |       (Port: 5002)       |
         +---+------------------+---+                  +---+------------------+---+
             |                  |                          |                  |
      Stores OTP /        Publishes OTP              Queries Other         Uploads
       Rate Limits            Event                    User Info           Images
             |                  |                          |                  |
             v                  v                          v                  v
     +---------------+  +---------------+          +---------------+  +---------------+
     |  Upstash      |  |   RabbitMQ    |          | User Service  |  |  Cloudinary   |
     |  Redis        |  |  ("send-otp") |          |  HTTP API     |  +---------------+
     +---------------+  +-------+-------+          +---------------+
                                |
                         Consumes OTP Event
                                |
                                v
                    +-----------------------+
                    |      Mail Service     |
                    |      (Port: 5001)     |
                    +-----------+-----------+
                                |
                           Sends Email
                                |
                                v
                    +-----------------------+
                    |   Gmail SMTP Server   |
                    +-----------------------+
```

### Shared Infrastructure
- **TypeScript Runtime**: Node.js with `"module": "nodenext"`, `"type": "module"`, `"verbatimModuleSyntax": true`.
- **Primary Database**: MongoDB Atlas cluster `ChatMicroserviceApp` (used by User and Chat services).
- **Cache & Key-Value Store**: Upstash Redis (used by User service for 60s OTP rate-limiting and 5m OTP TTL).
- **Message Broker**: RabbitMQ with durable queues (producer: `user`, consumer: `mail`).
- **Media Asset Storage**: Cloudinary (used by `chat` via `multer-storage-cloudinary`).
- **Email Delivery**: Nodemailer via Gmail SMTP (`smtp.gmail.com:465`).

---

## 2. Microservice Directory Structure

```
Bloop/backend/
├── backend.md                 # Single source of truth backend documentation
├── user/                      # Authentication & User Management Service
│   ├── .env
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── index.ts           # Entry point, Redis connection, DNS server setup, Express listener
│       ├── config/
│       │   ├── db.ts          # Mongoose connection to MongoDB
│       │   ├── generateToken.ts # JWT token issuer (15d TTL)
│       │   ├── rabbitMq.ts    # RabbitMQ connection & publisher helper
│       │   └── trycatch.ts    # Async controller error-handling wrapper
│       ├── model/
│       │   └── user.ts        # Mongoose User schema & IUser interface
│       ├── middleware/
│       │   └── isAuth.ts      # Bearer JWT verification middleware
│       ├── routes/
│       │   └── user.ts        # Express router for /api/v1
│       └── controllers/
│           └── user.ts        # loginUser, verifyUser, myProfile, updateName, getAllUsers, getAUsers
│
├── chat/                      # Messaging & Conversation Service
│   ├── .env
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── index.ts           # Entry point, Express listener, chat route mounting
│       ├── config/
│       │   ├── db.ts          # Mongoose connection to MongoDB
│       │   ├── cloudinary.ts  # Cloudinary SDK configuration
│       │   └── trycatch.ts    # Async controller error-handling wrapper
│       ├── models/
│       │   ├── chat.ts        # Mongoose Chat schema & IChat interface
│       │   └── messages.ts    # Mongoose Message schema & IMessage interface
│       ├── middleware/
│       │   ├── isAuth.ts      # Bearer JWT verification middleware
│       │   └── multer.ts      # Multer Cloudinary storage for chat image uploads
│       ├── routes/
│       │   └── chat.ts        # Express router for /api/v1
│       └── controllers/
│           └── chat.ts        # createNewChat, getAllChats, sendMessage, getMessagesByChat
│
└── mail/                      # Transactional Email Worker Service
    ├── .env
    ├── package.json
    ├── tsconfig.json
    └── src/
        ├── index.ts           # Entry point & consumer initializer
        └── consumer.ts        # RabbitMQ worker consuming 'send-otp' queue & sending Nodemailer emails
```

---

## 3. Microservice Details & API Specifications

### 3.1. User Service (`/backend/user`)
- **Default Port**: `5000`
- **Base Route**: `/api/v1`
- **Dependencies**: `mongoose`, `redis`, `amqplib`, `jsonwebtoken`, `cors`, `dotenv`, `express`

#### Endpoints:
| Method | Endpoint | Auth Required | Description | Request Body / Params | Response |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/login` | No | Request OTP to email | `{ "email": "user@example.com" }` | `{ "message": "OTP sent to your email" }` (HTTP 200) or HTTP 429 if rate limited |
| `POST` | `/api/v1/verify` | No | Verify OTP & receive JWT | `{ "email": "user@example.com", "otp": "123456" }` | `{ "message": "User verified successfully", "user": IUser, "token": "jwt..." }` |
| `GET` | `/api/v1/me` | Yes (`Bearer`) | Fetch authenticated user | Header: `Authorization: Bearer <token>` | `IUser` (HTTP 200) |
| `GET` | `/api/v1/user/all` | Yes (`Bearer`) | Fetch all users | Header: `Authorization: Bearer <token>` | `IUser[]` (HTTP 200) |
| `GET` | `/api/v1/user/:id` | No | Fetch user by ID (used by Chat Service) | Param: `:id` (MongoDB ObjectId) | `IUser` (HTTP 200) |
| `POST` | `/api/v1/update/user` | Yes (`Bearer`) | Update user display name | Header: `Authorization: Bearer <token>`, Body: `{ "name": "New Name" }` | `{ "message": "User Updated", "user": IUser, "token": "new_jwt..." }` |

#### Data Schema:
```typescript
interface IUser extends Document {
  name: string;
  email: string;
  createdAt: Date;
  updatedAt: Date;
}
```

#### Authentication Logic:
- JWT is signed with payload `{ user: userDocument }` and expires in 15 days (`{ expiresIn: "15d" }`).
- Authenticated requests send `Authorization: Bearer <token>`.
- `isAuth` extracts token, verifies against `JWT_SECRET`, and populates `req.user` with decoded user object.

---

### 3.2. Chat Service (`/backend/chat`)
- **Default Port**: `5002`
- **Base Route**: `/api/v1`
- **Dependencies**: `mongoose`, `axios`, `cloudinary`, `multer`, `multer-storage-cloudinary`, `jsonwebtoken`, `cors`, `dotenv`, `express`

#### Endpoints:
| Method | Endpoint | Auth Required | Description | Request Body / Params / Files | Response |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/chat/new` | Yes (`Bearer`) | Create or get existing 1-on-1 chat | `{ "otherUserId": "64f..." }` | `{ "message": "New chat created" \| "Chat already exists", "chatId": "..." }` |
| `GET` | `/api/v1/chat/all` | Yes (`Bearer`) | Get all chats of current user with unseen count & other user data | None | `{ "chats": [{ "user": IUser, "chat": IChat & { unseenCount } }] }` |
| `POST` | `/api/v1/message` | Yes (`Bearer`) | Send message (text, image, or both) | `multipart/form-data`: `chatId`, `text` (optional), `image` (optional file) | `{ "message": IMessage, "sender": "userId" }` |
| `GET` | `/api/v1/message/:chatId`| Yes (`Bearer`) | Get messages for chat & mark received messages as seen | Param: `:chatId` | `{ "messages": IMessage[], "user": IUser }` |

#### Data Schemas:
```typescript
// Chat Document
interface IChat extends Document {
  users: string[]; // [userId1, userId2]
  latestMessage: {
    text: string;
    sender: string;
  };
  createdAt: Date;
  updatedAt: Date;
}

// Message Document
interface IMessage extends Document {
  chatId: Types.ObjectId;
  sender: string;
  text?: string;
  image?: {
    url: string;
    publicId: string;
  };
  messageType: "text" | "image";
  seen: boolean;
  seenAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}
```

#### Media Uploads:
- Handled by Multer with `CloudinaryStorage`.
- Upload target folder: `chat-images`.
- Image transformation: max width 800px, max height 600px, auto quality.
- File size limit: 5 MB.
- Allowed formats: `jpg`, `jpeg`, `png`, `gif`, `webp` (MIME validation: `image/*`).

---

### 3.3. Mail Service (`/backend/mail`)
- **Default Port**: `5001`
- **Role**: Background asynchronous queue consumer.
- **Dependencies**: `amqplib`, `nodemailer`, `dotenv`, `express`

#### Workflow:
1. Listens on durable RabbitMQ queue `send-otp`.
2. When message arrives, parses JSON payload:
   ```json
   {
     "to": "user@example.com",
     "subject": "Your OTP code",
     "body": "Your OTP is 123456. It is valid for 5 minutes."
   }
   ```
3. Creates Nodemailer transport with Gmail SMTP (`host: smtp.gmail.com`, `port: 465`, `secure: true`).
4. Dispatches the email with `from: "Chat APP"`.
5. Sends message acknowledgement `channel.ack(msg)` back to RabbitMQ upon successful delivery.

---

## 4. Environment Variables Reference

### User Service (`/backend/user/.env`)
```env
PORT=5000
MONGO_URI=mongodb+srv://<username>:<password>@chatapp.pl3oucr.mongodb.net/
REDIS_URI=rediss://default:<token>@<host>:6379
RABBITMQ_HOST=localhost
RABBITMQ_USERNAME=admin
RABBITMQ_PASSWORD=admin123
JWT_SECRET=<secret_key>
```

### Chat Service (`/backend/chat/.env`)
```env
PORT=5002
MONGO_URI=mongodb+srv://<username>:<password>@chatapp.pl3oucr.mongodb.net/
JWT_SECRET=<secret_key>
USER_SERVICE=http://localhost:5000
CLOUDINARY_CLOUD_NAME=<cloud_name>
CLOUDINARY_API_KEY=<api_key>
CLOUDINARY_API_SECRET=<api_secret>
```

### Mail Service (`/backend/mail/.env`)
```env
PORT=5001
RABBITMQ_HOST=localhost
RABBITMQ_USERNAME=admin
RABBITMQ_PASSWORD=admin123
GMAIL_USER=<gmail_address>
GMAIL_APP_PASSWORD=<gmail_app_password>
```

---

## 5. Audit & Error Resolution Ledger

All errors identified during code review were resolved while strictly preserving existing business logic, structure, and design patterns:

### 1. User Service (`/backend/user`)
- **`src/controllers/user.ts`**:
  - Fixed syntax error in `updateName`: `await token = generateToken(user);` changed to `const token = generateToken(user);`.
  - Added missing `await user.save()` in `updateName` so name updates persist to MongoDB.
  - Fixed syntax error in `getAllUsers`: `async(req:AuthenticatedRequest, res){` changed to `async (req: AuthenticatedRequest, res) => {`.
  - Fixed syntax error and typo in `getAUsers`: `User.findbId` corrected to `User.findById`, and arrow function syntax restored.
  - Removed duplicate `tryCatch` import and unified controller wrapper calls to `TryCatch`.
- **`src/middleware/isAuth.ts`**:
  - Converted `Request`, `Response`, `IUser` imports to type-only imports (`import type { ... }`) to satisfy TypeScript `verbatimModuleSyntax`.

### 2. Chat Service (`/backend/chat`)
- **`src/index.ts`**:
  - Corrected route mounting typo: `app.use("/api/v1, chatRoutes")` corrected to `app.use("/api/v1", chatRoutes)`.
  - Added default fallback port (`process.env.PORT || 5002`).
- **`.env`**:
  - Corrected `USER_SERVICE = https://localhost:5000` to `USER_SERVICE = http://localhost:5000` (User Service runs plain HTTP).
- **`src/models/chat.ts`**:
  - Corrected invalid schema assignment syntax `const schema = Schema<IChat> = new Schema({` to `const schema: Schema<IChat> = new Schema({`.
  - Changed Mongoose type definition from primitive `string` to schema type `String`.
- **`src/models/messages.ts`**:
  - Removed stray trailing literal `1` after `seenAt?: Date; 1`.
  - Fixed Mongoose schema property `types: Schema.Types.ObjectId` to `type: Schema.Types.ObjectId`.
  - Exported `Message`, `Messages`, and `message` aliases to prevent runtime name collisions in controllers.
- **`src/middleware/isAuth.ts`**:
  - Added missing imports: `Request`, `Response`, `jwt`, `JwtPayload`.
  - Fixed undefined type `user` in `AuthenticatedRequest` to `IUser`.
  - Replaced `extends Document` on `IUser` with clean plain interface matching token payload.
- **`src/middleware/multer.ts`**:
  - Fixed empty parameter assignment `storage: ,` to `storage,`.
  - Fixed arrow function syntax `fileFilter:(req, file, cb){` to `fileFilter: (req, file, cb) => {`.
  - Corrected MIME filter prefix check from `file.mimetype.startsWith("/image/")` to `file.mimetype.startsWith("image/")`.
- **`src/routes/chat.ts`**:
  - Updated route param `:child` to `:chatId` (`/message/:chatId`) matching the controller's expectation.
- **`src/controllers/chat.ts`**:
  - Fixed typo `Chat.crate` to `Chat.create`.
  - Fixed inverted condition in `getAllChats`: `if (userId)` was returning 400 when userId existed; fixed to `if (!userId)`.
  - Corrected `Messages.countDocument` to Mongoose method `Messages.countDocuments`.
  - Fixed missing slash in User Service URL: `/api/v1/user${otherUserId}` to `/api/v1/user/${otherUserId}`.
  - Fixed comma syntax errors on `const senderId = req.user?._id,` declarations in `sendMessage`.
  - Fixed undefined reference `texts` to `text` in `latestMessageText`.
  - Reconstructed broken function body of `getMessagesByChat`:
    - Fixed misplaced closing bracket that truncated function body.
    - Corrected self-comparison bug `userId.toString() === userId.toString()` to `u.toString() === userId.toString()`.
    - Fixed typo `creatAt: 1` in sort query to `createdAt: 1`.
    - Removed premature `return;` statement that was preventing `res.json` from executing.
    - Changed response object `{ message, user }` to `{ messages, user }` containing the fetched message array.
- **`src/config/cloudinary.ts`**:
  - Added explicit string type assertion to environment variables to satisfy `exactOptionalPropertyTypes: true` in `tsconfig.json`.

### 3. Mail Service (`/backend/mail`)
- **`.env`**:
  - Corrected `PORT : 5001` to `PORT=5001` so `dotenv` parses the port correctly instead of ignoring it.
- **`src/index.ts`**:
  - Added default fallback port (`process.env.PORT || 5001`).

---

## 6. How to Run Locally

### Prerequisites
- Node.js (v18+)
- Running RabbitMQ instance (or Docker: `docker run -d --name rabbitmq -p 5672:5672 -p 15672:15672 -e RABBITMQ_DEFAULT_USER=admin -e RABBITMQ_DEFAULT_PASS=admin123 rabbitmq:3-management`)

### Running Services
Open three separate terminal windows:

#### 1. User Service
```bash
cd backend/user
npm run dev
# Listens on http://localhost:5000
```

#### 2. Mail Service
```bash
cd backend/mail
npm run dev
# Worker starts and listens on RabbitMQ queue 'send-otp'
```

#### 3. Chat Service
```bash
cd backend/chat
npm run dev
# Listens on http://localhost:5002
```

### Building for Production
In any of the service directories:
```bash
npm run build
npm start
```
