# HostelSplit: shared contract

Expense splitting for college students in India. Real people will use it, so reliability beats features.
No payment integration at all (no UPI, no QR). "Settle up" only records that money changed hands.

## Stack and layout
- `backend/`: Python, FastAPI, SQLAlchemy 2, Alembic, PostgreSQL (psycopg 3); SQLite allowed for local dev/tests. Deploys to Render (DB on Neon).
- `frontend/`: React 19, Vite 8, TypeScript, Tailwind CSS 4, react-router. Deploys to Vercel.
- Use latest stable versions, pinned (check the registry, do not rely on memory).

## Conventions
- All routes under `/api`. JSON. `Authorization: Bearer <jwt>` on everything except health and auth.
- Money: integer paise everywhere (`*_paise`). Never floats. Positive, max 1_000_000_000.
- IDs: integers. Timestamps: ISO 8601 UTC with `Z`/offset. `spent_on`: `YYYY-MM-DD` (user's local date).
- Errors: `{"detail": "<human readable string>"}` ALWAYS a string, including validation errors (422).
- 401 missing/bad token. 404 for a group you are not a member of (and for anything inside it). 409 conflict.
- Text: trimmed, non-empty. Names <= 60 chars, description <= 120.
- `client_request_id`: UUID string made by the client once per form submission; a repeat by the same user in the same group returns the existing record (200) instead of creating another. Must hold under concurrent requests (unique constraint).

## Env vars
Backend: `DATABASE_URL` (default `sqlite:///./dev.db`; accept `postgresql://` and `postgres://` and convert to `postgresql+psycopg://`), `JWT_SECRET`, `GOOGLE_CLIENT_ID`, `CORS_ORIGINS` (comma separated, default `http://localhost:5173`), `ALLOW_DEV_LOGIN` (default false).
Startup MUST fail if the database is not SQLite and (`JWT_SECRET` is unset/default/shorter than 32 chars, or `ALLOW_DEV_LOGIN` is true). With SQLite a dev default secret is fine.
Frontend: `VITE_API_URL` (default `http://localhost:8000`, no trailing slash, no `/api`), `VITE_GOOGLE_CLIENT_ID`, `VITE_DEV_LOGIN` (`true` shows the dev login form).

## Auth
- `POST /api/auth/google {credential}`: verify the Google ID token server side with `google-auth` (audience = GOOGLE_CLIENT_ID, require verified email). Upsert user by `sub`. Returns `{token, user}`.
- `POST /api/auth/dev {name, email}`: only when ALLOW_DEV_LOGIN, else 404. Returns `{token, user}`.
- Token: own JWT (HS256), 30 days.
- `user` = `{id, name, email}`. `GET /api/me` -> user.

## Routes
- `GET /api/health` -> `{status:"ok"}`
- `GET /api/groups` -> `[{id, name, member_count, your_net_paise}]`
- `POST /api/groups {name}` -> GroupDetail (201)
- GroupDetail = `{id, name, invite_code, members:[{id, name}]}` (never expose other members' emails)
- `GET /api/invites/{code}` -> `{group_id, name, member_count, already_member}` (auth required; 404 unknown code)
- `POST /api/invites/{code}/join` -> GroupDetail (idempotent)
- `GET /api/groups/{gid}` -> GroupDetail
- `GET /api/groups/{gid}/expenses` -> `Expense[]`, newest `spent_on` first then newest id; excludes deleted
- `POST /api/groups/{gid}/expenses` -> Expense (201, or 200 on repeat client_request_id)
- `PUT /api/groups/{gid}/expenses/{eid}` -> Expense
- `DELETE /api/groups/{gid}/expenses/{eid}?version=N` -> 204 (soft delete)
- `GET /api/groups/{gid}/balances` -> `{balances:[{user_id, name, net_paise}], transfers:[{from_user_id, to_user_id, amount_paise}]}`
- `GET /api/groups/{gid}/settlements` -> `Settlement[]` newest first
- `POST /api/groups/{gid}/settlements {from_user_id, to_user_id, amount_paise, client_request_id}` -> Settlement (201/200)
- `POST /api/groups/{gid}/settlements/{sid}/confirm|reject|cancel` -> Settlement
- `GET /api/groups/{gid}/activity` -> `[{id, actor_name, action, summary, created_at}]` newest first, max 100
- `GET /api/groups/{gid}/export.csv` -> CSV of expenses (date, description, category, amount in rupees, paid by, then one column per member with their share). Neutralise CSV formula injection (cells starting with = + - @ tab CR get a leading `'`).

## Shapes and rules
Expense request: `{description, amount_paise, paid_by, category, spent_on, split_type, participant_ids?, shares?, client_request_id?, version?}`
- category: `food|travel|rent|utilities|shopping|other`
- split_type `equal`: `participant_ids` (unique, non-empty, all members). base = amount // n; the first (amount % n) participants by ascending user id get +1 paisa.
- split_type `custom`: `shares:[{user_id, share_paise}]`, unique members, share >= 0, sum exactly equals amount.
- paid_by must be a member (need not be a participant).
- `client_request_id` required on create. `version` required on PUT and DELETE; stale version -> 409 "This expense was changed by someone else. Reload and try again." The check must be atomic (conditional UPDATE).
- Any group member may add, edit or delete.

Expense response: `{id, description, amount_paise, paid_by, category, spent_on, split_type, shares:[{user_id, share_paise}], version, created_by, created_at, updated_at}`

Settlement response: `{id, from_user_id, to_user_id, amount_paise, status, created_by, created_at, resolved_at}`; status `pending|confirmed|rejected|cancelled`.
- Creator must be from_user (payer) or to_user (receiver), both members and different.
- Created by the receiver -> immediately `confirmed`. Created by the payer -> `pending` until the receiver confirms or rejects. Only the payer may cancel a pending one.
- At most one pending settlement per (group, from, to); another -> 409. Enforce in the DB too (partial unique index).
- State changes only from `pending`, via atomic conditional UPDATE; otherwise 409. Repeating the same action on an already matching state returns it (200).

Balances: net = paid - own shares (non-deleted expenses) + confirmed settlements sent - confirmed settlements received. Positive = is owed money. Sum of nets is always 0. Transfers: greedy, largest debtor pays largest creditor (ties by user id); at most members-1 transfers.

Activity is written in the same transaction as the change, for: group created, member joined, expense added/edited/deleted (edit summary says what changed, e.g. amount old -> new), settlement recorded/confirmed/rejected/cancelled.

## Membership (added after the first version)
- GroupDetail also has `owner_id` and `former_members:[{id,name}]`. `members` = current members only.
- `POST /api/groups/{gid}/leave` -> 204. `DELETE /api/groups/{gid}/members/{uid}` (owner) -> GroupDetail; also resets the invite code. `POST /api/groups/{gid}/invite/reset` (owner) -> GroupDetail.
- Leaving/removal needs a zero balance and no pending settlement (409). Owner leaving passes ownership to the longest-standing member. Former members lose all access; rejoining by link restores it.
- Expenses involving a former member cannot be edited or deleted (409).
- Writes within a group are serialised with a row lock. Max 50 members.
- Rate limits (429, in memory): 300 requests and 60 writes per user per minute; 60 sign-ins per address. Request bodies over 100 KB get 413.
- `PUT /api/groups/{gid} {name}` (owner) -> GroupDetail. `DELETE /api/groups/{gid}` (owner) -> 204; needs all balances zero and no pending payment. It ends every membership and resets the code.
