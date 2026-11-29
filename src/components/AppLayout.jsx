import Sidebar from './Sidebar';
import NotificationPanel from './NotificationPanel';
import GlobalSearch from './GlobalSearch';

export default function AppLayout({ role, children }) {
  return (
    <div className="app-shell">
      <Sidebar role={role} />
      <main className="main-content">
        <GlobalSearch />
        {children}
      </main>
      <NotificationPanel />
    </div>
  );
}
