# Campus Resource Orchestration Platform (KNIT)

A secure campus resource reservation platform for KNIT students and faculty. It brings resource discovery, booking, waitlists, faculty approvals, notifications and administration into one workspace. PostgreSQL remains the final authority for booking correctness and prevents conflicting reservations under concurrent requests.

This is a college mini project and is **not an official KNIT system**.

## Technology stack

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite, React Router |
| UI and theming | Custom responsive CSS, light/dark themes, Lucide icons |
| Client data | TanStack Query |
| Backend | Node.js, Express 5, TypeScript |
| Validation | Zod |
| Database | PostgreSQL, raw SQL migrations, `pg` |
| Authentication | JWT access tokens, rotating HttpOnly refresh cookies, bcrypt, email OTP |
| Live updates | Server-Sent Events (SSE) backed by PostgreSQL LISTEN/NOTIFY with a dedicated listener pool |
| Background processing | Separate Node.js worker for hold expiry, no-shows, completion and waitlist promotion |
| Local infrastructure | Docker Compose for PostgreSQL and Redis |
| Testing | Vitest, Supertest and the HTTP concurrency simulator |

The current backend uses PostgreSQL directly through `pg` and SQL migrations. Prisma is not part of this implementation. Redis is included in the local infrastructure but is not required by the current booking correctness or SSE implementation.

## Quick start

Requirements: Node.js 22.12 or newer, npm, and Docker Desktop (or a local PostgreSQL instance).

```bash
cp .env.example .env
cp apps/web/.env.example apps/web/.env.local
# Edit environment files as described below.
npm install
npm run db:up
npm run api:migrate
npm run api:seed
```

Run these in separate terminals:

```bash
npm run api:dev       # Express API on http://localhost:4000
npm run api:worker    # Booking lifecycle and waitlist worker
npm run web:dev       # React frontend on http://localhost:5173
```

Open <http://localhost:5173>. Vite forwards `/api/*` and `/health/*` requests to the API at `http://localhost:4000`. Set `VITE_API_PROXY` in `apps/web/.env.local` when the API runs elsewhere. `VITE_API_BASE_URL` can be set in the same file when the frontend and API are deployed on different origins; in that case configure `WEB_ORIGIN` and credentialed CORS on the API to match the frontend origin exactly.

Production frontend build:

```bash
npm run web:build
npm run web:preview
```

Backend build and checks:

```bash
npm run build
npm run typecheck
npm test
```

## Configuration you must provide

1. **Secrets:** Set `JWT_ACCESS_SECRET` and `OTP_HMAC_SECRET` to different long random values. For example, `openssl rand -hex 48`. Never commit `.env`.
2. **First administrator:** Set `ADMIN_EMAIL` to an authorized `@knit.ac.in` address and choose a strong `ADMIN_PASSWORD` before running `npm run api:seed`. Admin accounts are provisioned by the seed script, not through public registration.
3. **Email delivery:** Real OTP emails require approved SMTP credentials and permission to send. Ask the authorized mail administrator for the correct settings and fill in the `SMTP_*` variables. In development, when SMTP is not configured, messages and OTPs are printed to the API console. Production requires SMTP configuration.
4. **Campus policy:** Confirm hold time, approval deadline, check-in grace, cancellation deadline, quotas and no-show penalties with your project guide before treating the defaults as official policy.
5. **CORS:** `WEB_ORIGIN` must exactly match the browser origin. Keep `COOKIE_SECURE=true` in HTTPS production and use an appropriate `COOKIE_SAME_SITE` setting for the deployment topology.

## Application features

### Student and faculty workspace

- Registration is restricted to email addresses ending in `@knit.ac.in`.
- Email ownership must be verified using a one-time code.
- An administrator must approve new student/faculty accounts and assign the final role.
- Search campus resources by name, type, building and capacity.
- View resource details and server-calculated availability.
- Request exclusive or capacity-based reservations.
- Confirm short-lived booking holds, cancel reservations and check in.
- Review booking history, notifications and waitlist requests.
- Faculty members assigned as resource managers can approve or reject requests for those resources.

### Administration

- Review pending user approvals and suspend accounts.
- Create, disable and reactivate resources.
- Assign active faculty members as resource managers.
- Schedule maintenance blocks and select a conflict policy.
- Review campus reservations and audit records.
- View booking trends, estimated resource utilisation, peak hours, cancellations and no-shows.

### Waitlist and live updates

- Users may join a queue for a resource and time range.
- The worker periodically promotes eligible queue entries by creating a real booking hold through the same concurrency-safe booking service.
- Users can confirm an offer or leave the queue. Expired or cancelled offers update the linked queue entry.
- Authenticated clients receive availability, booking-status and notification events through an SSE endpoint.
- PostgreSQL `LISTEN/NOTIFY` allows events produced by the API and the separate worker process to reach connected clients.

## API overview

Base path: `/api/v1`

| Module | Main routes |
|---|---|
| Authentication | `/auth/*` |
| Resource catalogue | `GET /resources`, `GET /resources/:resourceId`, `GET /resources/:resourceId/availability` |
| Bookings | `POST /bookings`, `GET /bookings/me`, `GET /bookings/approvals`, `POST /bookings/:bookingId/*` |
| Waitlist | `GET /waitlist/me`, `POST /waitlist`, `DELETE /waitlist/:entryId` |
| Notifications | `GET /notifications`, `PATCH /notifications/:id/read`, `POST /notifications/read-all` |
| Live updates | `GET /realtime/stream` |
| Administration | `/admin/users*`, `/admin/resources*`, `/admin/bookings`, `/admin/analytics`, `/admin/audit-logs` |

The frontend uses the response envelope returned by the API. Booking creation requires an `Idempotency-Key` header. Access tokens are kept in memory by the browser client; refresh tokens remain in the backend-managed HttpOnly cookie.

## Booking correctness

- PostgreSQL exclusion constraints protect exclusive-resource claims.
- Capacity-based reservations use row locks and slot inventory.
- Booking writes use transactions and idempotency keys.
- The database, not a frontend availability check, decides whether a reservation succeeds.
- Waitlist promotion calls the same booking service as direct reservations. It does not bypass the booking constraints.

## Test the concurrency simulator

Use a test or staging database only. Start the API with `RATE_LIMIT_ENABLED=false`, then run:

```bash
npm run simulate -w apps/api -- --users 10
npm run simulate -w apps/api -- --users 1000 --url http://localhost:4000
npm run simulate -w apps/api -- --users 300 --mode capacity
```

The simulator creates test users and a resource, sends competing requests through the real HTTP API and checks the database. Report only performance numbers measured on your own machine.

For automated tests, create a dedicated PostgreSQL database whose name ends in `_test`:

```bash
docker compose exec postgres createdb -U postgres campus_test
TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/campus_test npm run api:test
```

## Repository layout

```text
apps/api             Express API, worker, SQL migrations and backend tests
apps/web             React frontend
apps/api/db          Ordered SQL migrations
apps/api/src         API modules, jobs, middleware and utilities
docs                 Architecture and development notes
```

## Current scope and limitations

- Real-time delivery currently uses SSE and PostgreSQL LISTEN/NOTIFY, not Socket.IO.
- Redis is available in the local Docker Compose setup but is not used as a correctness dependency.
- Waitlist offers are created by the background worker; the worker must be running for automatic promotion.
- Analytics are operational estimates based on configured resource hours and booking records. They are not official attendance or finance reports.
- Resource operating hours are initialized to the default weekly schedule when a resource is created. Confirm and configure campus-specific schedules before real use.
- Email delivery cannot be enabled without approved SMTP credentials.
