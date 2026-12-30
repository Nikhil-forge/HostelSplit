# HostelSplit

Shared-expense tracking for hostel rooms, trips and project groups.

A website that works on phones and desktops. It only records payments; no money moves through it.

**Features:** Google sign-in, invite links, equal or custom splits, simplified debts, settle-up with
receiver confirmation, activity log, category spending, CSV export, leaving a group, and owner
controls to rename or delete the group, remove members and reset the invite link. Basic rate limiting.

**Stack:** React 19, TypeScript, Vite, Tailwind CSS / FastAPI, SQLAlchemy, Alembic / PostgreSQL.

## Run on your computer
Needs Python 3.13 and Node 22.22 or newer.

Backend (macOS/Linux):

    cd backend
    python3 -m venv .venv && source .venv/bin/activate
    pip install -r requirements-dev.txt
    export ALLOW_DEV_LOGIN=true
    alembic upgrade head
    uvicorn app.main:app --port 8000

Windows PowerShell: activate with `.venv\Scripts\Activate.ps1`, and use `$env:ALLOW_DEV_LOGIN="true"`.

Frontend (second terminal): copy `frontend/.env.example` to `frontend/.env`, set `VITE_DEV_LOGIN=true`, then

    cd frontend
    npm install
    npm run dev

Open http://localhost:5173.

## Tests
- Backend: `pytest` in `backend`. Set `TEST_DATABASE_URL` to an empty, disposable PostgreSQL
  database to also run the row-locking test. **The tests wipe that database.**
- Frontend: `npm test` in `frontend`.
- Browser (three users, fake Google button): see the top of `e2e/run.py`.

## Deploy
1. **GitHub:** push this folder to a new repository.
2. **Neon:** create a project in the Singapore region and copy its connection string with
   connection pooling turned off.
3. **Google Cloud Console:** set up the OAuth consent screen (publish it so friends can sign in),
   then create an OAuth client ID of type "Web application". Copy the client ID.
4. **Render:** New > Blueprint > choose the repository. Set:
   - `DATABASE_URL`: the Neon string
   - `JWT_SECRET`: output of `python3 -c "import secrets; print(secrets.token_urlsafe(48))"`
   - `GOOGLE_CLIENT_ID`: from step 3
   - `CORS_ORIGINS`: your Vercel URL (update after step 5), no trailing slash
5. **Vercel:** import the repository with root directory `frontend`. Set `VITE_API_URL`
   (your Render URL) and `VITE_GOOGLE_CLIENT_ID`. Leave `VITE_DEV_LOGIN` unset. Deploy.
   The Vercel build stops with a message if these are missing or wrong.
6. In Google Cloud, add the Vercel URL under **Authorized JavaScript origins**.
   Put the same URL in Render's `CORS_ORIGINS` and redeploy.

Check: `<render-url>/api/health` returns `{"status":"ok"}`, then sign in from your phone.

## Known limits
- Leaving or removal needs a zero balance. Old expenses that include a former member are locked.
- Rate limits are kept in memory, so they assume one backend server.
- Deleting a group hides it from everyone; its records stay in the database.
- Render's free service sleeps when idle, so the first request can take about a minute.
