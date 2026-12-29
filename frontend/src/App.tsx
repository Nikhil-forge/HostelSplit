import { Link, Route, Routes, useNavigate } from 'react-router';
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
  // Go home first, so the next person to sign in does not land on this user's page.
  const leave = () => {
    void navigate('/', { replace: true });
    signOut();
  };
  return (
    <div className="mx-auto max-w-5xl px-4 pb-16 sm:px-6">
      <header className="flex items-center justify-between border-b border-neutral-200 py-3">
        <Link to="/" className="text-lg font-semibold">HostelSplit</Link>
        {session && (
          <button className="text-sm text-neutral-600" onClick={leave}>
            Sign out ({session.user.name})
          </button>
        )}
      </header>
      {slow && (
        <p role="status" className="mt-3 text-sm text-neutral-600">
          The server is waking up. This can take about a minute.
        </p>
      )}
      <main className="pt-4">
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
