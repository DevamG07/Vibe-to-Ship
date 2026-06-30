import React, { useEffect, useState } from 'react';
import { db } from '../firebase';
import { collection, query, orderBy, limit, getDocs, doc, updateDoc, onSnapshot } from 'firebase/firestore';
import { Trophy, Medal, Award, RefreshCw, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '../contexts/AuthContext';

interface LeaderboardUser {
  id: string;
  name: string;
  email: string;
  points: number;
}

export default function Leaderboard() {
  const [users, setUsers] = useState<LeaderboardUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [insight, setInsight] = useState<string | null>(null);
  const [loadingInsight, setLoadingInsight] = useState(false);
  const { userData } = useAuth();

  useEffect(() => {
    const q = query(collection(db, 'users'), orderBy('points', 'desc'), limit(50));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetchedUsers: LeaderboardUser[] = [];
      snapshot.forEach((doc) => {
        const data = doc.data();
        fetchedUsers.push({
          id: doc.id,
          name: data.name || 'Anonymous User',
          email: data.email || 'N/A',
          points: data.points || 0
        });
      });
      setUsers(fetchedUsers);
      setLoading(false);
    }, (error) => {
      console.error('Error fetching leaderboard:', error);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (users.length > 0 && !insight && !loadingInsight) {
      setLoadingInsight(true);
      fetch('/api/leaderboard-insight', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ users })
      })
        .then(res => res.json())
        .then(data => {
          if (data.insight) setInsight(data.insight);
        })
        .catch(err => console.error("Error fetching AI insight:", err))
        .finally(() => setLoadingInsight(false));
    }
  }, [users, insight, loadingInsight]);

  const syncLegacyPoints = async () => {
    try {
      if (!window.confirm("This will recalculate points for all users based on past issues. Continue?")) return;
      setSyncing(true);
      const issuesSnapshot = await getDocs(collection(db, 'issues'));
      const userPoints: Record<string, number> = {};
      
      issuesSnapshot.forEach(issueDoc => {
        const data = issueDoc.data();
        if (data.userId) {
          userPoints[data.userId] = (userPoints[data.userId] || 0) + 10;
        }
      });

      const usersSnapshot = await getDocs(collection(db, 'users'));
      
      for (const userDoc of usersSnapshot.docs) {
        const calculatedPoints = userPoints[userDoc.id] || 0;
        if (calculatedPoints > 0) {
          await updateDoc(doc(db, 'users', userDoc.id), { points: calculatedPoints });
        }
      }

      alert('Points synced successfully!');
    } catch (error) {
      console.error('Error syncing points:', error);
      alert('Failed to sync points');
    } finally {
      setSyncing(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-7xl mx-auto space-y-6">
      <div className="bg-white dark:bg-slate-800 p-8 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-700 transition-colors">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-8 border-b border-slate-100 dark:border-slate-700 pb-6 gap-4">
          <div className="flex items-center">
            <div className="bg-indigo-100 dark:bg-indigo-900/30 p-3 rounded-2xl mr-4">
              <Trophy className="h-8 w-8 text-indigo-600 dark:text-indigo-400" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Community Leaderboard</h1>
              <p className="text-slate-500 dark:text-slate-400 mt-1">Top contributors making the community better.</p>
            </div>
          </div>
          <button 
            onClick={syncLegacyPoints}
            disabled={syncing}
            className="flex items-center bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 px-4 py-2 rounded-xl text-sm font-semibold transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 mr-2 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Syncing...' : 'Sync Legacy Points'}
          </button>
        </div>

        {insight && (
          <motion.div 
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-8 p-6 bg-gradient-to-r from-indigo-50 to-purple-50 dark:from-indigo-900/20 dark:to-purple-900/20 rounded-2xl border border-indigo-100 dark:border-indigo-800 flex items-start gap-4"
          >
            <div className="bg-white dark:bg-slate-800 p-2 rounded-full shadow-sm shrink-0">
              <Sparkles className="h-6 w-6 text-indigo-500" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-indigo-900 dark:text-indigo-300 mb-1">AI Community Insight</h3>
              <p className="text-slate-700 dark:text-slate-300 leading-relaxed text-sm">{insight}</p>
            </div>
          </motion.div>
        )}

        <div className="flex flex-col space-y-3">
          {users.map((user, index) => (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index < 10 ? index * 0.05 : 0 }}
              key={user.id}
              className={`flex items-center p-3 sm:p-4 rounded-2xl border transition-colors ${
                index === 0 ? 'bg-amber-50 border-amber-200 dark:bg-amber-900/10 dark:border-amber-900/30' :
                index === 1 ? 'bg-slate-50 border-slate-200 dark:bg-slate-800/50 dark:border-slate-700' :
                index === 2 ? 'bg-orange-50 border-orange-200 dark:bg-orange-900/10 dark:border-orange-900/30' :
                'bg-white border-slate-100 dark:bg-slate-800 dark:border-slate-700 hover:border-indigo-200 dark:hover:border-indigo-800'
              }`}
            >
              <div className="flex-shrink-0 w-10 sm:w-12 text-center font-bold text-lg sm:text-xl text-slate-400 dark:text-slate-500">
                {index === 0 ? <Medal className="h-6 w-6 sm:h-8 sm:w-8 text-amber-500 mx-auto" /> :
                 index === 1 ? <Medal className="h-6 w-6 sm:h-8 sm:w-8 text-slate-400 mx-auto" /> :
                 index === 2 ? <Medal className="h-6 w-6 sm:h-8 sm:w-8 text-orange-500 mx-auto" /> :
                 `#${index + 1}`}
              </div>
              <div className="ml-3 sm:ml-4 flex-1 min-w-0">
                <div className="font-bold text-slate-900 dark:text-white flex items-center truncate text-sm sm:text-base">
                  <span className="truncate">{user.name}</span>
                  {index < 3 && <Award className="h-4 w-4 flex-shrink-0 ml-2 text-indigo-500" />}
                </div>
                <div className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-mono truncate">
                  {user.email.split('@')[0]}
                </div>
              </div>
              <div className="flex items-center justify-end ml-4">
                <div className="flex items-baseline bg-indigo-50 dark:bg-indigo-900/20 px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl">
                  <span className="font-bold text-indigo-700 dark:text-indigo-400 text-base sm:text-lg mr-1">{user.points}</span>
                  <span className="text-[10px] sm:text-xs font-semibold text-indigo-500 dark:text-indigo-500 uppercase tracking-wider">pts</span>
                </div>
              </div>
            </motion.div>
          ))}
          {users.length === 0 && (
            <div className="text-center py-12 text-slate-500 dark:text-slate-400">
              No points awarded yet. Be the first to report an issue!
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
