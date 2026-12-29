// Which tab and which expense form are open, kept in the URL so that the phone's
// back button closes the form and a reload keeps the tab.
import { useLocation, useNavigate, useSearchParams } from 'react-router';

export const TABS = ['expenses', 'balances', 'spending', 'activity', 'members'] as const;
export type Tab = (typeof TABS)[number];

export function useGroupView() {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();

  const tab: Tab = TABS.find((name) => name === params.get('tab')) ?? 'expenses';
  const raw = params.get('expense');
  const editing = raw === null ? null : raw === 'new' ? 'new' : Number(raw);

  const openTab = (next: Tab) => setParams({ tab: next }, { replace: true });

  const openEditor = (target: 'new' | number) =>
    setParams({ tab, expense: String(target) }, { state: { openedHere: true } });

  const closeEditor = () => {
    const state = location.state as { openedHere?: boolean } | null;
    if (state?.openedHere) void navigate(-1);
    else setParams({ tab }, { replace: true });
  };

  return { tab, editing, openTab, openEditor, closeEditor };
}
