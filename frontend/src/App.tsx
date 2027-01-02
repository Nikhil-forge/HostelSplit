import { Link, Route, Routes, useLocation, useNavigate } from 'react-router';
import { signOut } from './auth/session';
import { useServerSlow } from './hooks/useServerSlow';
import { useSession } from './hooks/useSession';
import { GroupPage } from './pages/Group';
import { Groups } from './pages/Groups';
import { Join } from './pages/Join';
import { SignIn } from './pages/SignIn';

export function App() {
  const session = useSession();
  const slow = useServerSlow();
  const navigate = useNavigate();
  const home = useLocation().pathname === '/';
  // Go home first, so the next person to sign in does not land on this user's page.
  const leave = () => {
    void navigate('/', { replace: true });
    signOut();
  };
  return (
    <div className="mx-auto max-w-7xl px-4 pb-16 md:px-12">
      <header className="flex items-center justify-between gap-3 border-b border-rule/80 py-3 md:py-5">
        <div className="flex items-center gap-4">
          <Link to="/" className="inline-flex min-h-11 items-center gap-3 font-sans text-lg font-semibold tracking-tight">
            <span className="grid size-9 place-items-center rounded-xl border border-accent/40 bg-accent/10 font-mono text-sm text-accent shadow-[0_0_24px_rgba(105,245,208,0.12)]">H</span>
            <span>hostel<span className="text-accent">/</span>split</span>
          </Link>
          {session && !home && (
            <Link to="/" className="inline-flex min-h-11 items-center text-sm font-semibold text-muted transition hover:text-accent">
              ← Your groups
            </Link>
          )}
        </div>
        {session && (
          <div className="flex items-center gap-3 text-xs text-muted">
            <span className="hidden rounded-full border border-rule bg-paper-low px-3 py-2 sm:inline">{session.user.name}</span>
            <button className="min-h-11 rounded-lg px-3 font-semibold transition hover:bg-paper-low hover:text-ink" onClick={leave}>Sign out</button>
          </div>
        )}
      </header>
      {slow && (
        <p role="status" className="mt-3 rounded-lg border border-rule bg-paper-low px-4 py-3 text-sm text-muted">
          The server is waking up. This can take about a minute.
        </p>
      )}
      <main className="pt-6 md:pt-8">
        {/* The URL is kept while signing in, so invite links still work afterwards. */}
        {!session ? (
          <SignIn />
        ) : (
          <Routes>
            <Route path="/" element={<Groups />} />
            <Route path="/join/:code" element={<Join />} />
            <Route path="/groups/:groupId" element={<GroupPage />} />
            <Route path="*" element={<p>Page not found. <Link className="text-accent underline" to="/">Go home</Link></p>} />
          </Routes>
        )}
      </main>
    </div>
  );
}
