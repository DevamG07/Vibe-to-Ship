import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./contexts/AuthContext";
import { ThemeProvider, useTheme } from "./contexts/ThemeContext";
import PrivateRoute from "./components/PrivateRoute";
import Login from "./pages/Login";
import CitizenDashboard from "./pages/CitizenDashboard";
import OfficialDashboard from "./pages/OfficialDashboard";
import ReportIssue from "./pages/ReportIssue";
import ChatBot from "./pages/ChatBot";
import Leaderboard from "./pages/Leaderboard";
import Navigation from "./components/Navigation";
import { Moon, Sun } from "lucide-react";
import { isConfigured } from "./firebase";
import 'leaflet/dist/leaflet.css';

function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  return (
    <button
      onClick={toggleTheme}
      className="fixed bottom-6 right-6 z-50 w-12 h-12 bg-white dark:bg-slate-800 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 shadow-lg transition-all hover:scale-105"
      title="Toggle theme"
    >
      {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
    </button>
  );
}

function ConfigWarning() {
  if (isConfigured) return null;
  return (
    <div className="bg-red-500/10 border-b border-red-500/20 p-4 text-center">
      <p className="text-red-600 dark:text-red-400 font-medium">
        Firebase API configuration is missing. Please set VITE_FIREBASE_API_KEY and other related variables in Settings &gt; Secrets to use authentication and database features.
      </p>
    </div>
  );
}

export default function App() {
  return (
    <Router>
      <ThemeProvider>
        <AuthProvider>
          <div className="min-h-screen bg-slate-50 dark:bg-slate-900 font-sans text-slate-900 dark:text-slate-100 flex flex-col transition-colors">
            <ConfigWarning />
            <div className="max-w-[1600px] mx-auto w-full flex flex-col flex-1 gap-4 p-4 md:p-6">
              <Navigation />
              <main className="flex-1 flex flex-col relative pb-16">
                <Routes>
                  <Route path="/login" element={<Login />} />
                  <Route path="/citizen" element={
                    <PrivateRoute allowedRoles={["citizen"]}>
                      <CitizenDashboard />
                    </PrivateRoute>
                  } />
                  <Route path="/report" element={
                    <PrivateRoute allowedRoles={["citizen"]}>
                      <ReportIssue />
                    </PrivateRoute>
                  } />
                  <Route path="/leaderboard" element={
                    <PrivateRoute allowedRoles={["citizen", "official"]}>
                      <Leaderboard />
                    </PrivateRoute>
                  } />
                  <Route path="/chat" element={
                    <PrivateRoute allowedRoles={["citizen", "official"]}>
                      <ChatBot />
                    </PrivateRoute>
                  } />
                  <Route path="/official" element={
                    <PrivateRoute allowedRoles={["official"]}>
                      <OfficialDashboard />
                    </PrivateRoute>
                  } />
                  <Route path="*" element={<Navigate to="/login" replace />} />
                </Routes>
              </main>
              <ThemeToggle />
            </div>
          </div>
        </AuthProvider>
      </ThemeProvider>
    </Router>
  );
}

