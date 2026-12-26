import { Route, Routes, Navigate } from 'react-router-dom';
import { AppLayout } from './components/layout/AppLayout';
import AuthGate from './components/auth/AuthGate';
import Overview from './pages/Overview';
import MyCases from './pages/MyCases';
import HearingCalendar from './pages/HearingCalendar';
import UploadCauseList from './pages/UploadCauseList';
import PdfArchive from './pages/PdfArchive';
import VerificationQueue from './pages/VerificationQueue';
import DailyReports from './pages/DailyReports';
import Abbreviations from './pages/Abbreviations';
import SettingsPage from './pages/SettingsPage';

function App() {
  return (
    <Routes>
      <Route element={<AuthGate />}>
        <Route element={<AppLayout />}>
        <Route path="/" element={<Overview />} />
        <Route path="/cases" element={<MyCases />} />
        <Route path="/calendar" element={<HearingCalendar />} />
        <Route path="/upload" element={<UploadCauseList />} />
        <Route path="/archive" element={<PdfArchive />} />
        <Route path="/verification" element={<VerificationQueue />} />
        <Route path="/reports" element={<DailyReports />} />
        <Route path="/abbreviations" element={<Abbreviations />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Route>
    </Routes>
  );
}

export default App;
