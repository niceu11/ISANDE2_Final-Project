import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import RequireAuth from './components/RequireAuth';

import Login            from './pages/Login';
import Profile          from './pages/Profile';
import CalendarPage     from './pages/Calendar';
import Reports          from './pages/Reports';
import History          from './pages/History';
import AEDashboard      from './pages/ae/Dashboard';
import Inquiries        from './pages/ae/Inquiries';
import ClientsList      from './pages/ae/ClientsList';
import ClientProfile    from './pages/ae/ClientProfile';
import PaymentTracker   from './pages/ae/PaymentTracker';
import ManagerDashboard from './pages/manager/Dashboard';
import CEODashboard     from './pages/ceo/Dashboard';
import StaffDashboard   from './pages/staff/Dashboard';
import EventDay         from './pages/staff/EventDay';
import Settings         from './pages/manager/Settings';

const ALL_ROLES = ['ae', 'manager', 'ceo', 'staff'];

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/"                element={<Navigate to="/login" replace />} />
        <Route path="/login"           element={<Login />} />

        <Route path="/profile"         element={<RequireAuth allow={ALL_ROLES}><Profile /></RequireAuth>} />
        <Route path="/calendar"        element={<RequireAuth allow={ALL_ROLES}><CalendarPage /></RequireAuth>} />
        <Route path="/reports"         element={<RequireAuth allow={['manager', 'ceo']}><Reports /></RequireAuth>} />
        <Route path="/history"         element={<RequireAuth allow={['manager', 'ceo']}><History /></RequireAuth>} />

        <Route path="/ae/dashboard"    element={<RequireAuth allow={['ae']}><AEDashboard /></RequireAuth>} />
        <Route path="/ae/inquiries"    element={<RequireAuth allow={['ae']}><Inquiries /></RequireAuth>} />
        <Route path="/ae/clients"      element={<RequireAuth allow={['ae']}><ClientsList /></RequireAuth>} />
        <Route path="/ae/clients/:id"  element={<RequireAuth allow={['ae']}><ClientProfile /></RequireAuth>} />
        <Route path="/ae/payments"     element={<RequireAuth allow={['ae']}><PaymentTracker /></RequireAuth>} />
        <Route path="/ae/payments/:id" element={<RequireAuth allow={['ae']}><PaymentTracker /></RequireAuth>} />

        <Route path="/manager/dashboard" element={<RequireAuth allow={['manager']}><ManagerDashboard /></RequireAuth>} />
        <Route path="/settings"          element={<RequireAuth allow={['manager']}><Settings /></RequireAuth>} />
        <Route path="/ceo/dashboard"     element={<RequireAuth allow={['ceo']}><CEODashboard /></RequireAuth>} />

        <Route path="/staff/dashboard"   element={<RequireAuth allow={['staff']}><StaffDashboard /></RequireAuth>} />
        <Route path="/staff/event-day"   element={<RequireAuth allow={['staff']}><EventDay /></RequireAuth>} />
      </Routes>
    </BrowserRouter>
  );
}
