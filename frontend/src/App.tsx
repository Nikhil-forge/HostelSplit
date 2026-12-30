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
      <header className="flex items-center justify-between gap-3 border-b border-rule py-3 md:py-5">
        <div className="flex items-center gap-4">
          <Link to="/" className="inline-flex min-h-11 items-center font-serif text-2xl font-semibold">
            HostelSplit
          </Link>
          {session && !home && (
            <Link to="/" className="inline-flex min-h-11 items-center text-sm font-semibold text-muted hover:text-ink">
              ← Your groups
            </Link>
          )}
        </div>
        {session && (
          <div className="flex items-center gap-3 text-xs text-muted">
            <span className="hidden sm:inline">Signed in as {session.user.name}</span>
            <button className="min-h-11 font-semibold underline" onClick={leave}>Sign out</button>
          </div>
        )}
      </header>
      {slow && (
        <p role="status" className="mt-3 text-sm text-muted">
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
