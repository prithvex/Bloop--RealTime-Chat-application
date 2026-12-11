# Bloop Real-Time Chat Application

Bloop is a full-stack chat application built with Next.js and a TypeScript microservice backend. It supports passwordless email login, one-to-one conversations, text and image messages, unread counts, profile updates, light/dark themes, and continuously refreshed chat state.

## Features

- Email + OTP authentication
- JWT-based authorization
- OTP delivery through RabbitMQ and Gmail SMTP
- One-to-one conversations
- Text and image messages
- Cloudinary image uploads
- Unread message counts and seen status
- User directory and profile name updates
- Responsive Next.js interface
- Light and dark themes
- 5-second conversation polling and 3-second active-message polling
- MongoDB persistence with Redis-backed OTP storage and rate limiting

## Architecture

```text
Next.js Frontend
       |
       +--------------------+
       |                    |
       v                    v
User Service           Chat Service
Port 5000              Port 5002
       |                    |
       +--> MongoDB         +--> MongoDB
       +--> Redis           +--> Cloudinary
       +--> RabbitMQ -----> Mail Service
                             Port 5001
                             |
                             v
                         Gmail SMTP
```

| Component | Technology | Responsibility |
|---|---|---|
| Frontend | Next.js 16, React 19, TypeScript, Tailwind CSS | Authentication, chat UI, profile and theme management |
| User service | Express, Mongoose, Redis, RabbitMQ, JWT | OTP login, users, profiles and JWT authentication |
| Chat service | Express, Mongoose, Axios, Cloudinary, Multer | Chats, messages, seen state and image uploads |
| Mail service | Express, RabbitMQ, Nodemailer | Consumes OTP jobs and sends email |
| MongoDB | MongoDB Atlas | Users, chats and messages |
| Redis | Upstash Redis | OTP storage and 60-second resend rate limiting |
| Cloud storage | Cloudinary | Chat image storage |

## Repository Structure

```text
RealTime-ChatApp/
|-- README.md
|-- rabbitmq and aws guide.pdf
`-- Bloop/
    |-- backend/
    |   |-- user/       # Authentication and user management
    |   |-- chat/       # Conversations and messages
    |   `-- mail/       # RabbitMQ email worker
    `-- frontend/
        `-- my-app/     # Next.js client
```

## Prerequisites

- Node.js 20 or newer
- npm
- MongoDB Atlas or a local MongoDB instance
- Upstash Redis or a Redis connection
- RabbitMQ
- Cloudinary account
- Gmail account with an app password

## Environment Variables

Create a `.env` file inside each backend service. Never commit real credentials.

### `Bloop/backend/user/.env`

```env
PORT=5000
MONGO_URI=mongodb+srv://<user>:<password>@<cluster>/ChatMicroserviceApp
REDIS_URI=rediss://default:<password>@<host>:6379
JWT_SECRET=<strong-random-secret>
RABBITMQ_HOST=localhost
RABBITMQ_USERNAME=<rabbitmq-user>
RABBITMQ_PASSWORD=<rabbitmq-password>
```

### `Bloop/backend/chat/.env`

```env
PORT=5002
MONGO_URI=mongodb+srv://<user>:<password>@<cluster>/ChatMicroserviceApp
JWT_SECRET=<same-secret-used-by-user-service>
USER_SERVICE=http://localhost:5000
CLOUDINARY_CLOUD_NAME=<cloudinary-cloud-name>
CLOUDINARY_API_KEY=<cloudinary-api-key>
CLOUDINARY_API_SECRET=<cloudinary-api-secret>
```

### `Bloop/backend/mail/.env`

```env
PORT=5001
RABBITMQ_HOST=localhost
RABBITMQ_USERNAME=<rabbitmq-user>
RABBITMQ_PASSWORD=<rabbitmq-password>
GMAIL_USER=<gmail-address>
GMAIL_APP_PASSWORD=<gmail-app-password>
```

### `Bloop/frontend/my-app/.env.local`

```env
NEXT_PUBLIC_USER_API_URL=http://localhost:5000/api/v1
NEXT_PUBLIC_CHAT_API_URL=http://localhost:5002/api/v1
```

The frontend uses these variables as defaults when they are not configured.

## Running Locally

### 1. Start RabbitMQ

Docker example:

```powershell
docker run -d --name bloop-rabbitmq `
  -p 5672:5672 `
  -p 15672:15672 `
  -e RABBITMQ_DEFAULT_USER=admin `
  -e RABBITMQ_DEFAULT_PASS=admin123 `
  rabbitmq:3-management
```

Management UI: `http://localhost:15672`

### 2. Install dependencies

Run this in each service directory:

```powershell
cd Bloop/backend/user
npm install

cd ../chat
npm install

cd ../mail
npm install

cd ../../frontend/my-app
npm install
```

### 3. Start backend services

Open separate terminals.

**User service**

```powershell
cd Bloop/backend/user
npm run dev
```

**Mail worker**

```powershell
cd Bloop/backend/mail
npm run dev
```

**Chat service**

```powershell
cd Bloop/backend/chat
npm run dev
```

Default ports:

- User: `http://localhost:5000`
- Mail: `http://localhost:5001`
- Chat: `http://localhost:5002`

### 4. Start the frontend

```powershell
cd Bloop/frontend/my-app
npm run dev
```

Open `http://localhost:3000`.

## Authentication Flow

1. The user submits an email address.
2. The user service generates a 6-digit OTP.
3. The OTP is stored in Redis with a 5-minute TTL.
4. OTP requests are limited to once every 60 seconds.
5. The user service publishes an email job to the RabbitMQ `send-otp` queue.
6. The mail service consumes the job and sends the OTP through Gmail SMTP.
7. The user submits the OTP.
8. The user service validates it and returns a JWT.
9. The Next.js app stores the JWT and user data in local storage.
10. Protected API requests use `Authorization: Bearer <token>`.

## API Overview

All backend API routes use the `/api/v1` prefix.

### User service

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/login` | No | Request an OTP |
| `POST` | `/verify` | No | Verify OTP and receive a JWT |
| `GET` | `/me` | Yes | Get the current user |
| `GET` | `/user/all` | Yes | Get all users |
| `GET` | `/user/:id` | No | Get a user by ID |
| `POST` | `/update/user` | Yes | Update the display name |

Example login request:

```json
{
  "email": "user@example.com"
}
```

Example verification request:

```json
{
  "email": "user@example.com",
  "otp": "123456"
}
```

### Chat service

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/chat/new` | Yes | Create or retrieve a one-to-one chat |
| `GET` | `/chat/all` | Yes | List conversations and unread counts |
| `POST` | `/message` | Yes | Send a text or image message |
| `GET` | `/message/:chatId` | Yes | List messages and mark them seen |

Send a text message as JSON:

```json
{
  "chatId": "<chat-id>",
  "text": "Hello!"
}
```

Send an image as `multipart/form-data` with `chatId` and an `image` file.

## Production Builds

Build and start each backend service:

```powershell
npm run build
npm start
```

Build and start the frontend:

```powershell
cd Bloop/frontend/my-app
npm run build
npm start
```

For deployed environments, configure HTTPS URLs for `NEXT_PUBLIC_USER_API_URL`, `NEXT_PUBLIC_CHAT_API_URL`, and `USER_SERVICE`, and use managed MongoDB, Redis, RabbitMQ, Cloudinary, and SMTP services.

## Available Scripts

### Backend services

- `npm run dev` - Compile in watch mode and run with Nodemon
- `npm run build` - Compile TypeScript to `dist`
- `npm start` - Run `dist/index.js`

### Frontend

- `npm run dev` - Start the Next.js development server
- `npm run build` - Create a production build
- `npm start` - Start the production server
- `npm run lint` - Run ESLint

## Troubleshooting

### OTP email is not received

- Verify RabbitMQ is running.
- Check that the mail worker is running.
- Confirm `GMAIL_USER` and `GMAIL_APP_PASSWORD`.
- Review mail worker logs for SMTP or queue errors.

### Redis connection fails

- Confirm `REDIS_URI` is complete and that the Redis host is reachable.
- Recreate the `.env` file if quoted or special characters were changed.

### Frontend cannot reach the backend

- Confirm services run on ports 5000, 5001 and 5002.
- Confirm CORS is allowed for the frontend origin.
- Verify `NEXT_PUBLIC_*` variables in `Bloop/frontend/my-app/.env.local`.

### Chat service cannot find users

- Confirm `USER_SERVICE=http://localhost:5000`.
- Confirm the user service is running and that MongoDB has been seeded or has registered users.

### Existing credentials

If a repository previously contained real database, Redis, RabbitMQ, Cloudinary, or Gmail credentials, rotate those credentials before deployment. Use environment variables and a secrets manager, and keep `.env` files out of source control.

## Documentation

- [Backend architecture and API reference](Bloop/backend/backend.md)
- [Frontend guide](Bloop/frontend/frontend.md)
- [RabbitMQ and AWS guide](rabbitmq%20and%20aws%20guide.pdf)

## License

No license is currently specified. All rights remain with the repository owner unless a license is added.
