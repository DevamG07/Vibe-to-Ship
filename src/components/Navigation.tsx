import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { auth } from '../firebase';
import { signOut } from 'firebase/auth';
import { ShieldAlert, LogOut, LayoutDashboard, PlusCircle, Search, Trophy } from 'lucide-react';

export default function Navigation() {
  const { currentUser, userData } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    try {
      await signOut(auth);
      navigate('/login');
    } catch (error) {
      console.error('Failed to log out', error);
    }
  };

  if (!currentUser) return null;

  return (
    <header className="flex items-center justify-between bg-white dark:bg-slate-800 px-6 py-4 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm shrink-0 flex-wrap gap-4 transition-colors">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 bg-slate-900 dark:bg-white rounded-lg flex items-center justify-center text-white dark:text-slate-900 font-bold shrink-0">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-800 dark:text-white">
          Civic<span className="text-slate-500 dark:text-slate-400">Resolve</span>
        </h1>
        <span className="hidden sm:inline-block ml-4 px-3 py-1 bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-[10px] font-bold uppercase tracking-wider rounded-full border border-slate-200 dark:border-slate-600">
          Public Infrastructure Portal
        </span>
      </div>
      
      <div className="flex items-center gap-4 sm:gap-6 flex-wrap">
        <div className="flex items-center gap-2 sm:gap-4">
          <Link to="/chat" className="flex items-center text-sm font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white px-3 py-2 rounded-xl transition-colors">
            <Search className="h-4 w-4 mr-1.5" />
            <span className="hidden sm:inline">AI ChatBot</span>
          </Link>

          {userData?.role === 'citizen' && (
            <>
              <Link to="/citizen" className="flex items-center text-sm font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white px-3 py-2 rounded-xl transition-colors">
                <LayoutDashboard className="h-4 w-4 mr-1.5" />
                <span className="hidden sm:inline">Home</span>
              </Link>
              <Link to="/leaderboard" className="flex items-center text-sm font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white px-3 py-2 rounded-xl transition-colors">
                <Trophy className="h-4 w-4 mr-1.5" />
                <span className="hidden sm:inline">Leaderboard</span>
              </Link>
              <Link to="/report" className="flex items-center bg-slate-900 dark:bg-white hover:bg-slate-800 dark:hover:bg-slate-100 text-white dark:text-slate-900 px-4 py-2 rounded-xl font-bold text-sm transition-colors shadow-sm whitespace-nowrap">
                <PlusCircle className="h-4 w-4 mr-1.5" />
                <span className="hidden sm:inline">Report Issue</span>
                <span className="sm:hidden">Report</span>
              </Link>
            </>
          )}
          
          {userData?.role === 'official' && (
            <Link to="/official" className="flex items-center text-sm font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white px-3 py-2 rounded-xl transition-colors">
              <LayoutDashboard className="h-4 w-4 mr-1.5" />
              <span className="hidden sm:inline">Ticketing Portal</span>
            </Link>
          )}
        </div>
        
        <div className="flex items-center gap-3 border-l border-slate-200 dark:border-slate-700 pl-4 sm:pl-6 shrink-0">
          <div className="hidden sm:flex flex-col items-end">
            <span className="text-sm font-medium dark:text-white">
              {userData?.name === 'Official Staff' || userData?.name === 'Govt Official' ? 'Official' : userData?.name}
            </span>
            <span className="text-[10px] text-green-600 dark:text-green-400 font-bold uppercase tracking-wider flex items-center gap-1">
              {userData?.role === 'citizen' && userData?.aadharNumber ? (
                <>
                  <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M6.267 3.455a3.066 3.066 0 001.745-.723 3.066 3.066 0 013.976 0 3.066 3.066 0 001.745.723 3.066 3.066 0 012.812 2.812c.051.64.304 1.24.723 1.745a3.066 3.066 0 010 3.976 3.066 3.066 0 00-.723 1.745 3.066 3.066 0 01-2.812 2.812 3.066 3.066 0 00-1.745.723 3.066 3.066 0 01-3.976 0 3.066 3.066 0 00-1.745-.723 3.066 3.066 0 01-2.812-2.812 3.066 3.066 0 00-.723-1.745 3.066 3.066 0 010-3.976 3.066 3.066 0 00.723-1.745 3.066 3.066 0 012.812-2.812zm7.44 5.252a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd"></path></svg>
                  Verified User
                </>
              ) : userData?.role === 'official' ? (
                'Official'
              ) : (
                'Citizen'
              )}
            </span>
          </div>
          <button 
            onClick={handleLogout}
            className="w-10 h-10 bg-slate-100 dark:bg-slate-700 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 border border-slate-200 dark:border-slate-600 transition-colors"
            title="Log out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
