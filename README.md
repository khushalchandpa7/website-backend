# Local Testing OTP & Users Backend

A lightweight, zero-dependency **Node.js + Express + TypeScript** backend refactored for local frontend testing. It runs completely in-memory with pre-seeded users—no MongoDB or SMTP server required.

---

## Key Features

- **Standalone In-Memory Storage:** Starts immediately with `npm run dev` without MongoDB or email setup.
- **Pre-Seeded Sample Users:** Ready for immediate frontend testing (`user_1`, `user_2`, `user_3`).
- **3-Step OTP Flow (Dual Route Aliases):**
  - `POST /api/v1/otp/send` and `POST /api/v1/auth/send-otp`
  - `POST /api/v1/otp/verify` and `POST /api/v1/auth/verify-otp`
  - `POST /api/v1/otp/resend` and `POST /api/v1/auth/resend-otp`
- **Local Testing Conveniences:**
  - Generated 6-digit `otp` is returned in the JSON response and logged to the console.
  - Static bypass OTP (`123456`, configurable via `OTP_BYPASS_CODE`) is always accepted during verification.
  - Flexible request body (`purpose` defaults to `'login'`, `name` is optional).
  - Automatic localhost CORS support on any port (`4200`, `5173`, `3000`, etc.).
- **Full Users CRUD API (`/api/v1/users`):**
  - `GET /api/v1/users` (supports `?search=`, `?role=`, `?isVerified=`)
  - `GET /api/v1/users/:id`
  - `POST /api/v1/users`
  - `PATCH /api/v1/users/:id` & `PUT /api/v1/users/:id`
  - `DELETE /api/v1/users/:id`
- **JWT Session Endpoints:** `GET /api/v1/auth/me`, `POST /api/v1/auth/refresh-token`, `POST /api/v1/auth/logout`.

---

## Getting Started

```bash
# 1. Install dependencies (if not already installed)
npm install

# 2. Start the local API server
npm run dev

# 3. Build TypeScript
npm run build

# 4. Run test suite
npm test
```

Server starts at `http://localhost:3000` by default.

---

## Pre-Seeded Users

| ID | Name | Email | Role | Verified |
| :--- | :--- | :--- | :--- | :--- |
| `user_1` | Alice Johnson | `alice@example.com` | `admin` | `true` |
| `user_2` | Bob Smith | `bob@example.com` | `user` | `true` |
| `user_3` | Charlie Davis | `charlie@example.com` | `user` | `false` |

---

## OTP API Endpoints

### 1. Send OTP
`POST /api/v1/otp/send` or `POST /api/v1/auth/send-otp`

```json
{
  "email": "alice@example.com",
  "purpose": "login",
  "name": "Alice Johnson"
}
```
Response (`200`):
```json
{
  "success": true,
  "message": "OTP sent",
  "data": {
    "email": "alice@example.com",
    "purpose": "login",
    "expiresInSeconds": 300,
    "resendAvailableInSeconds": 0,
    "otp": "482910",
    "bypassOtp": "123456"
  }
}
```

### 2. Verify OTP
`POST /api/v1/otp/verify` or `POST /api/v1/auth/verify-otp`

```json
{
  "email": "alice@example.com",
  "otp": "123456"
}
```
Response (`200`):
```json
{
  "success": true,
  "message": "OTP verified successfully",
  "data": {
    "verified": true,
    "accessToken": "<jwt>",
    "user": {
      "id": "user_1",
      "name": "Alice Johnson",
      "email": "alice@example.com",
      "phone": "+15550101",
      "role": "admin",
      "isVerified": true
    }
  }
}
```

### 3. Resend OTP
`POST /api/v1/otp/resend` or `POST /api/v1/auth/resend-otp`

```json
{
  "email": "alice@example.com",
  "purpose": "login"
}
```
