# Production-Grade OTP Authentication Backend

A secure, production-ready OTP-based authentication service built with **Node.js**, **Express**, **TypeScript**, and **MongoDB (Mongoose)**, designed to be consumed by an Angular frontend (or any modern SPA/mobile client).

---

## Features

- **Passwordless Single-Identifier Flow:** Unified email verification for both **Signup** and **Login**.
- **Anti-Enumeration Security:** Generic 200 response on `/send-otp` prevents attackers from discovering whether an email exists. User state validation happens securely at `/verify-otp`.
- **Cryptographic Security:**
  - 6-digit OTP generated via `crypto.randomInt`.
  - OTPs are hashed using `bcrypt` (10 rounds) before storage; plaintext OTPs are never stored.
  - Constant-time verification comparisons.
  - Short 5-minute TTL auto-expired by MongoDB TTL indexes.
- **Granular Rate Limiting & Abuse Prevention:**
  - Per-IP rate limiting (20 requests / 15 minutes) on all auth routes.
  - 30-second cooldown between sends per email.
  - Maximum 5 resends per hour per email (returns HTTP 429 with `retryAfterSeconds`).
  - Brute-force protection: Locks and invalidates OTP after 5 failed attempts.
- **Dual-Token Authentication (JWT):**
  - **Access Token:** Short-lived (15 minutes), passed as `Authorization: Bearer <token>`.
  - **Refresh Token:** Long-lived (7 days), stored hashed (SHA-256) in MongoDB, sent exclusively in an `httpOnly`, `secure`, `sameSite` cookie.
  - **Refresh Token Rotation:** On every refresh call, the old token is revoked and a new pair is issued (replay attack protection).
- **Decoupled Notification Architecture:**
  - Email delivered via `Nodemailer` (SMTP) with clean responsive HTML + text templates.
  - Pluggable behind `NotificationProvider` interface (`send(to, otp, purpose)`), enabling seamless addition of SMS providers (Twilio, MSG91, AWS SNS) without touching business logic.
- **Pino Structured Logging:**
  - Sensitive fields (`password`, `token`, `otp`, headers, cookies) automatically redacted.
  - OTP only logged to console in development when `NODE_ENV=development` AND `OTP_DEV_LOG=true`. Never logged in production.
- **Fail-Fast Environment Validation:** Zod schema parses `.env` at boot and halts startup immediately if variables are missing or invalid.
- **Automated Testing Suite:** Comprehensive tests with `Jest`, `Supertest`, and `mongodb-memory-server` (in-memory MongoDB, zero external dependencies required for testing).
- **Angular Integration:** Ready-to-use Angular 17+ files (Service, functional Interceptor, functional Route Guard, and complete Component with live countdown timer) in `angular-integration/`.

---

## Project Structure

```
website-backend/
├── src/
│   ├── config/
│   │   ├── db.ts                      # Mongoose connection & lifecycle
│   │   ├── env.ts                     # Zod-validated environment config
│   │   └── logger.ts                  # Pino logger with redaction
│   ├── middlewares/
│   │   ├── authenticate.ts            # JWT Bearer authentication guard
│   │   ├── error-handler.ts           # Centralized AppError handling
│   │   ├── rate-limiters.ts           # express-rate-limit IP limiter
│   │   └── validate.ts                # Zod request validation middleware
│   ├── models/
│   │   ├── index.ts                   # Model exports
│   │   ├── otp.model.ts               # OTP schema (TTL auto-cleanup)
│   │   ├── otp-send-log.model.ts      # Rate-limiting logs (cooldown & hourly)
│   │   ├── refresh-token.model.ts     # Hashed refresh token store (TTL index)
│   │   └── user.model.ts              # Verified user document
│   ├── modules/
│   │   └── auth/
│   │       ├── auth.controller.ts     # Thin HTTP controller
│   │       ├── auth.routes.ts         # Router with validations & middleware
│   │       ├── auth.schema.ts         # Zod schemas for inputs
│   │       ├── auth.service.ts        # Core signup/login/token orchestration
│   │       └── otp.service.ts         # OTP generation, verification & throttling
│   ├── providers/
│   │   ├── email.provider.ts          # Nodemailer SMTP implementation
│   │   └── notification.provider.ts   # NotificationProvider interface
│   ├── utils/
│   │   ├── AppError.ts                # Operational error class with codes
│   │   ├── hash.ts                    # Bcrypt & SHA-256 helpers
│   │   ├── jwt.ts                     # Token signing & verification
│   │   └── response.ts                # Standardized JSON response helpers
│   ├── app.ts                         # Express app (Helmet, CORS, cookies)
│   └── server.ts                      # App bootstrap & graceful shutdown
├── tests/
│   ├── setup.ts                       # mongodb-memory-server lifecycle
│   └── auth.test.ts                   # End-to-end integration test suite
├── angular-integration/               # Complete Angular 17+ client library
│   ├── auth.models.ts
│   ├── auth.service.ts
│   ├── auth.interceptor.ts
│   ├── auth.guard.ts
│   ├── auth.component.ts
│   ├── auth.component.html
│   ├── auth.component.css
│   ├── environment.ts
│   └── README.md
├── requests.http                      # VS Code / JetBrains HTTP Client file
├── postman_collection.json            # Postman Collection v2.1
├── .env.example
├── tsconfig.json
└── package.json
```

---

## Environment Configuration

Create a `.env` file in the project root:

| Variable | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `PORT` | Number | `3000` | Port for the HTTP server |
| `NODE_ENV` | String | `development` | Environment (`development`, `test`, `production`) |
| `MONGODB_URI` | String | *Required* | MongoDB connection string |
| `JWT_ACCESS_SECRET` | String | *Required* | Secret key for signing Access Tokens (min 32 chars) |
| `JWT_REFRESH_SECRET` | String | *Required* | Secret key for signing Refresh Tokens (min 32 chars) |
| `CORS_ORIGINS` | String | `http://localhost:4200` | Comma-delimited list of allowed CORS origins |
| `SMTP_HOST` | String | `localhost` | SMTP mail server hostname |
| `SMTP_PORT` | Number | `587` | SMTP port (e.g. 587, 465, 2525) |
| `SMTP_USER` | String | `""` | SMTP username |
| `SMTP_PASS` | String | `""` | SMTP password |
| `MAIL_FROM` | String | `"Auth Service" <noreply@example.com>` | Sender address in outbound emails |
| `OTP_TTL_SECONDS` | Number | `300` | Lifetime of OTP in seconds (5 minutes) |
| `OTP_MAX_ATTEMPTS` | Number | `5` | Maximum failed attempts before OTP invalidation |
| `OTP_RESEND_COOLDOWN_SECONDS` | Number | `30` | Cooldown period between OTP requests in seconds |
| `OTP_MAX_RESENDS_PER_HOUR` | Number | `5` | Maximum OTP dispatches allowed per email per hour |
| `OTP_DEV_LOG` | Boolean | `false` | Log OTP to console in dev mode (for testing) |

---

## Getting Started

### Prerequisites
- Node.js LTS (v18+)
- MongoDB instance (or Docker `docker run -d -p 27017:27017 mongo`)

### Installation & Execution
```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env
# Edit .env with your MongoDB URI and SMTP credentials

# 3. Start development server (with hot reload)
npm run dev

# 4. Build for production
npm run build

# 5. Run production build
npm start

# 6. Run test suite
npm test
```

---

## API Documentation

Base path: `/api/v1/auth`

### Standard Response Formats

#### Success
```json
{
  "success": true,
  "message": "Optional descriptive message",
  "data": { ... }
}
```

#### Error
```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human readable error description",
    "details": { ... }
  }
}
```

### Endpoints

#### 1. POST `/send-otp`
Generates a cryptographically secure 6-digit OTP and delivers it via the configured `NotificationProvider`.
- **Signup Request:**
  ```json
  POST /api/v1/auth/send-otp
  Content-Type: application/json

  {
    "email": "jane@example.com",
    "purpose": "signup",
    "name": "Jane Doe"
  }
  ```
- **Login Request:**
  ```json
  POST /api/v1/auth/send-otp
  Content-Type: application/json

  {
    "email": "jane@example.com",
    "purpose": "login"
  }
  ```
- **Response 200:**
  ```json
  {
    "success": true,
    "message": "OTP sent",
    "data": {
      "expiresInSeconds": 300,
      "resendAvailableInSeconds": 30
    }
  }
  ```
- **Anti-Enumeration:** If an email is already registered during signup, or does not exist during login, a generic 200 response is still returned, but no unsolicited email is sent.

---

#### 2. POST `/verify-otp`
Validates the submitted OTP. On success, creates or activates the user, issues an Access Token in the JSON body, and sets a secure `httpOnly` Refresh Token cookie.
- **Request:**
  ```json
  POST /api/v1/auth/verify-otp
  Content-Type: application/json

  {
    "email": "jane@example.com",
    "otp": "491823",
    "purpose": "signup"
  }
  ```
- **Response 200:**
  ```json
  {
    "success": true,
    "data": {
      "accessToken": "eyJhbGciOiJIUzI1NiIsIn...",
      "user": {
        "id": "6732f90a...",
        "name": "Jane Doe",
        "email": "jane@example.com"
      }
    }
  }
  ```
- **Response Headers:**
  ```http
  Set-Cookie: refreshToken=eyJhbGciOi...; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800
  ```
- **Error Responses:**
  - `400 OTP_INVALID`: Wrong code. Returns `{ "remainingAttempts": 4 }`.
  - `400 OTP_MAX_ATTEMPTS`: 5 failed attempts reached; OTP invalidated.
  - `400 OTP_EXPIRED`: 5-minute window elapsed.
  - `400 USER_ALREADY_EXISTS`: Verified user already exists on signup.
  - `404 USER_NOT_FOUND`: Account does not exist on login.

---

#### 3. POST `/resend-otp`
Invalidates previous OTP and dispatches a fresh one. Enforces a 30-second cooldown and a maximum of 5 requests per hour.
- **Request:**
  ```json
  POST /api/v1/auth/resend-otp
  Content-Type: application/json

  {
    "email": "jane@example.com",
    "purpose": "signup"
  }
  ```
- **Response 200:** Same as `/send-otp`.
- **Response 429 (Cooldown Violated):**
  ```json
  {
    "success": false,
    "error": {
      "code": "RATE_LIMITED",
      "message": "Please wait 24 second(s) before requesting another OTP.",
      "details": {
        "retryAfterSeconds": 24
      }
    }
  }
  ```

---

#### 4. POST `/refresh-token`
Uses the `httpOnly` `refreshToken` cookie to issue a new access token and rotate the refresh token cookie.
- **Response 200:**
  ```json
  {
    "success": true,
    "data": {
      "accessToken": "eyJhbGciOi..."
    }
  }
  ```

---

#### 5. POST `/logout`
Revokes the refresh token record in the database and instructs the browser to clear the `refreshToken` cookie.
- **Response 200:**
  ```json
  {
    "success": true,
    "message": "Logged out successfully"
  }
  ```

---

#### 6. GET `/me` (Protected)
Retrieves the authenticated user's profile.
- **Headers:** `Authorization: Bearer <accessToken>`
- **Response 200:**
  ```json
  {
    "success": true,
    "data": {
      "user": {
        "id": "6732f90a...",
        "name": "Jane Doe",
        "email": "jane@example.com"
      }
    }
  }
  ```

---

#### 7. GET `/health`
Health check endpoint.
- **Response 200:**
  ```json
  {
    "success": true,
    "data": {
      "status": "ok",
      "uptime": 124,
      "timestamp": "2026-11-23T16:30:00.000Z",
      "environment": "development"
    }
  }
  ```

---

## Security Architecture

1. **Email Normalization:** All emails are trimmed and converted to lowercase before database query, hashing, or storage.
2. **Timing-Safe Operations:** OTP comparisons use bcrypt constant-time comparisons to prevent timing side-channel attacks.
3. **MongoDB TTL Indexes:** Expired OTP documents and old send logs are purged automatically by MongoDB background threads.
4. **Hashed Refresh Tokens:** Refresh tokens stored in the database are hashed with SHA-256. A database compromise does not leak usable refresh tokens.
5. **No Token Leakage in Logging:** Pino logger redacts sensitive HTTP headers (`Authorization`, `Cookie`) and payload fields (`password`, `token`, `otp`, `otpHash`).
6. **No Production Stack Traces:** Stack traces are stripped from API error responses in production mode.
