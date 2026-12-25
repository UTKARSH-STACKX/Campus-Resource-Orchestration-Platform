# Development notes

## Implementation status

| Area | Status | Notes |
|---|---|---|
| Requirements and monorepo | Done | API and React workspace live in `apps/api` and `apps/web`. |
| Local infrastructure | Configured | Docker Compose defines PostgreSQL and Redis. Run it locally before development. |
| Database | Implemented | Ordered SQL migrations define schema, constraints and integrity triggers. |
| Authentication | Implemented | Exact `@knit.ac.in` domain check, email OTP, admin approval, JWT access tokens and rotating HttpOnly refresh cookies. |
| Resource catalogue | Implemented | Search, details, availability, admin resource management, maintenance blocks and faculty managers. |
| Booking engine | Implemented | Exclusive and capacity-based bookings, idempotency, concurrency controls, holds, confirmation, cancellation and check-in. |
| Booking lifecycle | Implemented | Hold expiry, no-show penalties and completion run in the worker. |
| Waitlist | Implemented | Join/leave APIs and worker-driven promotion to a real, short-lived booking hold. |
| Notifications | Implemented | Persistent in-app notifications with read/unread actions. |
| Real-time updates | Implemented | Authenticated SSE endpoint backed by PostgreSQL LISTEN/NOTIFY for API/worker cross-process delivery. |
| Faculty approvals | Implemented | Assigned faculty resource managers can review requests for their resources. |
| Administration | Implemented | User access, resource management, manager assignment, blocks, bookings and audit logs. |
| Analytics | Implemented | Booking trend, peak hours, cancellation/no-show metrics and estimated resource utilisation. |
| Frontend | Implemented | React, TypeScript, Vite, responsive dashboard and persistent light/dark themes. |
| Production deployment | Needs environment setup | Set real secrets, SMTP, database, HTTPS, CORS and cookie settings. |

## Verification notes

The TypeScript/TSX source files were syntax-parsed after the frontend and backend changes. A full dependency-backed TypeScript build, automated test run and database integration test must still be run in an environment with the npm dependencies and PostgreSQL available. The current authoring environment did not have Docker available, and dependency installation could not be completed here.

Run the checks locally after installing dependencies:

```bash
npm install
npm run build
npm run typecheck
npm test
```

## Important implementation decisions

1. **PostgreSQL remains the booking authority.** The frontend refreshes availability and shows friendly errors, but it cannot reserve a slot by itself. All booking, waitlist and cancellation paths go through the existing transactional booking service.
2. **No Prisma layer was introduced.** The uploaded backend already uses `pg` and parameterized SQL. The frontend and added APIs preserve that design.
3. **SSE instead of Socket.IO.** Server-Sent Events are sufficient for the server-to-browser updates used here. PostgreSQL `LISTEN/NOTIFY` crosses the API and worker process boundary without adding a Redis dependency. SSE connections use a separate listener pool so they do not exhaust the request/transaction pool.
4. **Waitlist promotion creates real holds.** The worker calls `createBooking` with a deterministic idempotency key and `WAITLIST_OFFER` source. It does not directly claim resource inventory or bypass overlap constraints.
5. **Admin-managed faculty assignment.** Faculty approval access depends on explicit resource-manager assignments. The admin UI includes assignment and revocation controls.
6. **Analytics are estimates.** Utilisation compares booking occupancy with configured weekly operating hours. It should not be represented as official institutional reporting.
7. **Secrets and campus policy remain operator responsibilities.** Never commit secrets. Confirm operational policy values and obtain permission for SMTP delivery before deployment.
