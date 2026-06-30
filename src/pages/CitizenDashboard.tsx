import React, { useEffect, useState } from 'react';
import { collection, query, orderBy, onSnapshot, doc, updateDoc, arrayUnion, arrayRemove, where, getDocs, getCountFromServer, deleteDoc, increment } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { format } from 'date-fns';
import { MapPin, AlertTriangle, Clock, CheckCircle2, ThumbsUp, MessageSquare, Users, TrendingUp, MoreVertical, Edit2, Trash2, X } from 'lucide-react';
import { motion } from 'motion/react';
import { Link } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import L from 'leaflet';

// Fix for default marker icon in react-leaflet
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

// Calculate distance between two coordinates
function getDistanceFromLatLonInKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371; // Radius of the earth in km
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a = 
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) * 
    Math.sin(dLon / 2) * Math.sin(dLon / 2); 
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)); 
  const d = R * c; // Distance in km
  return d;
}

export default function CitizenDashboard() {
  const { currentUser } = useAuth();
  const { theme } = useTheme();
  const [issues, setIssues] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [mapCenter, setMapCenter] = useState({ lat: 20.5937, lng: 78.9629 }); // Default India
  const [activeTab, setActiveTab] = useState<'community' | 'my_issues'>('community');
  const [activeCitizensCount, setActiveCitizensCount] = useState(0);
  const [areaInsights, setAreaInsights] = useState<{insights: string, urls: string[]} | null>(null);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);

  useEffect(() => {
    // Fetch total active citizens
    async function fetchCitizensCount() {
      try {
        const usersRef = collection(db, 'users');
        const q = query(usersRef, where('role', '==', 'citizen'));
        const snapshot = await getCountFromServer(q);
        setActiveCitizensCount(snapshot.data().count);
      } catch (err) {
        console.error("Error fetching citizens count", err);
      }
    }
    fetchCitizensCount();
  }, []);

  useEffect(() => {
    if (!currentUser) return;
    
    // Get user's location to center the map and for sorting
    if (navigator.geolocation) {
       navigator.geolocation.getCurrentPosition(
         (pos) => setMapCenter({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
         async (error) => {
           console.warn("Geolocation warning in CitizenDashboard:", error.message);
           try {
             const res = await fetch('https://ipapi.co/json/');
             const data = await res.json();
             if (data && data.latitude && data.longitude) {
               setMapCenter({ lat: data.latitude, lng: data.longitude });
             }
           } catch(e) {
             console.error("IP fallback failed in CitizenDashboard", e);
           }
         },
         { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 }
       );
    }

    const q = query(
      collection(db, 'issues'),
      orderBy('createdAt', 'desc')
    );
    
    const unsubscribe = onSnapshot(q, (querySnapshot) => {
      const issuesData = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setIssues(issuesData);
      setLoading(false);
    }, (error) => {
      console.error("Error fetching issues real-time", error);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [currentUser]);

  const handleVerify = async (issueId: string, currentVerifiers: string[] = []) => {
    if (!currentUser) return;
    const issueRef = doc(db, 'issues', issueId);
    const hasVerified = currentVerifiers.includes(currentUser.uid);
    
    try {
      if (hasVerified) {
        await updateDoc(issueRef, {
          verifiers: arrayRemove(currentUser.uid)
        });
      } else {
        await updateDoc(issueRef, {
          verifiers: arrayUnion(currentUser.uid)
        });
      }
    } catch (error) {
      console.error("Error updating verification", error);
    }
  };

  const handleDelete = async (issueId: string, userId: string) => {
    try {
      await deleteDoc(doc(db, 'issues', issueId));
      if (userId) {
        await updateDoc(doc(db, 'users', userId), { points: increment(-10) });
      }
    } catch (error) {
      console.error("Error deleting issue", error);
    }
  };

  const getStatusDisplay = (status: string) => {
    switch(status) {
      case 'PENDING':
      case 'REVIEWED': return 'Stage 1: Reviewed';
      case 'ASSIGNED': return 'Stage 2: Work Assigned';
      case 'IN_PROGRESS': return 'Stage 3: Work in Progress';
      case 'RESOLVED': return 'Stage 4: Work Done';
      default: return status;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'PENDING':
      case 'REVIEWED': return 'bg-amber-100 text-amber-800 border-amber-200';
      case 'ASSIGNED': return 'bg-purple-100 text-purple-800 border-purple-200';
      case 'IN_PROGRESS': return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'RESOLVED': return 'bg-green-100 text-green-800 border-green-200';
      default: return 'bg-slate-100 text-slate-800 border-slate-200';
    }
  };

  const getSeverityIcon = (severity: string) => {
    switch (severity) {
      case 'CRITICAL': return <AlertTriangle className="h-4 w-4 text-red-500 mr-1" />;
      case 'HIGH': return <AlertTriangle className="h-4 w-4 text-orange-500 mr-1" />;
      case 'MEDIUM': return <AlertTriangle className="h-4 w-4 text-yellow-500 mr-1" />;
      case 'LOW': return <AlertTriangle className="h-4 w-4 text-blue-500 mr-1" />;
      default: return null;
    }
  };

  const fetchAreaInsights = async () => {
    setInsightsLoading(true);
    setAreaInsights(null);
    try {
      const res = await fetch('/api/area-insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          locationAddress: "My Location",
          lat: mapCenter.lat,
          lng: mapCenter.lng
        })
      });
      const data = await res.json();
      setAreaInsights(data);
    } catch (err) {
      console.error(err);
      setAreaInsights({ insights: "Failed to load insights.", urls: [] });
    }
    setInsightsLoading(false);
  };

  let displayedIssues = issues;
  if (activeTab === 'my_issues') {
    displayedIssues = issues.filter(issue => issue.reporterId === currentUser?.uid);
  } else {
    // Community issues sorted by region/distance to user's location
    displayedIssues = [...issues].sort((a, b) => {
      if (a.coordinates && b.coordinates) {
        const distA = getDistanceFromLatLonInKm(mapCenter.lat, mapCenter.lng, a.coordinates.lat, a.coordinates.lng);
        const distB = getDistanceFromLatLonInKm(mapCenter.lat, mapCenter.lng, b.coordinates.lat, b.coordinates.lng);
        return distA - distB;
      }
      return 0;
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-end gap-4 mb-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Home</h1>
          <p className="text-slate-500 dark:text-slate-400 mt-1">Discover community issues or track your reports.</p>
        </div>
        <div className="flex items-center gap-4">
           <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700 px-4 py-2 flex items-center gap-3 transition-colors">
             <div className="p-1.5 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 rounded-lg">
               <Users className="h-5 w-5" />
             </div>
             <div>
               <p className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500">Active Citizens</p>
               <p className="text-lg font-black text-slate-800 dark:text-white leading-none">{activeCitizensCount}</p>
             </div>
           </div>
           <Link to="/report" className="inline-flex items-center bg-indigo-600 dark:bg-indigo-500 hover:bg-indigo-700 dark:hover:bg-indigo-600 text-white px-5 py-2.5 h-[52px] rounded-xl font-bold text-sm transition-colors shadow-sm whitespace-nowrap">
             Report an Issue
           </Link>
        </div>
      </div>

      <div className="flex border-b border-slate-200 dark:border-slate-700 mb-6 transition-colors">
        <button
          onClick={() => setActiveTab('community')}
          className={`pb-4 px-4 text-sm font-bold border-b-2 transition-colors ${activeTab === 'community' ? 'border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400' : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'}`}
        >
          Community Feed (Near You)
        </button>
        <button
          onClick={() => setActiveTab('my_issues')}
          className={`pb-4 px-4 text-sm font-bold border-b-2 transition-colors ${activeTab === 'my_issues' ? 'border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400' : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'}`}
        >
          My Issues Status
        </button>
      </div>

      {activeTab === 'community' && (
        <>
          <div className="bg-white dark:bg-slate-800 rounded-3xl overflow-hidden shadow-sm border border-slate-200 dark:border-slate-700 h-[300px] sm:h-[400px] mb-4 transition-colors relative">
            <MapContainer
              center={[mapCenter.lat, mapCenter.lng]}
              zoom={11}
              style={{ width: '100%', height: '100%' }}
              className="z-0"
            >
              <TileLayer
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              />
              {displayedIssues.map((issue) => {
                if (issue.coordinates) {
                  return (
                    <Marker key={issue.id} position={[issue.coordinates.lat, issue.coordinates.lng]}>
                      <Popup>
                        <div className="font-sans">
                          <h4 className="font-bold">{issue.title}</h4>
                          <p className="text-sm">{issue.status}</p>
                        </div>
                      </Popup>
                    </Marker>
                  );
                }
                return null;
              })}
            </MapContainer>
            
            <div className="absolute bottom-4 left-4 right-4 sm:right-auto z-10">
              <button 
                onClick={fetchAreaInsights}
                disabled={insightsLoading}
                className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-xl text-sm font-bold shadow-lg transition-colors flex items-center gap-2"
              >
                {insightsLoading ? 'Analyzing area...' : 'Analyze Real-Time Area Context'}
              </button>
            </div>
          </div>
          
          {areaInsights && (
            <motion.div 
              initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
              className="bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-100 dark:border-indigo-800/50 rounded-2xl p-5 mb-6 text-indigo-900 dark:text-indigo-100 transition-colors"
            >
              <div className="flex items-start gap-3">
                <TrendingUp className="h-5 w-5 mt-0.5 shrink-0" />
                <div>
                  <h3 className="font-bold mb-1">AI Map Insights</h3>
                  <p className="text-sm opacity-90 leading-relaxed mb-3">{areaInsights.insights}</p>
                  
                  {areaInsights.urls && areaInsights.urls.length > 0 && (
                    <div className="mt-3">
                      <p className="text-xs font-bold uppercase tracking-wider mb-2 opacity-70">Sources</p>
                      <div className="flex flex-wrap gap-2">
                        {areaInsights.urls.map((url, i) => (
                          <a key={i} href={url} target="_blank" rel="noopener noreferrer" className="text-xs bg-white/50 dark:bg-slate-800/50 hover:bg-white dark:hover:bg-slate-800 px-3 py-1.5 rounded-lg border border-indigo-200/50 dark:border-indigo-700/50 transition-colors truncate max-w-[200px] inline-block">
                            {new URL(url).hostname}
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </>
      )}

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600 dark:border-indigo-400"></div>
        </div>
      ) : displayedIssues.length === 0 ? (
        <div className="text-center py-16 bg-white dark:bg-slate-800 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 transition-colors">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-slate-100 dark:bg-slate-700 mb-4 transition-colors">
            <CheckCircle2 className="h-8 w-8 text-slate-400 dark:text-slate-500" />
          </div>
          <h3 className="text-lg font-medium text-slate-900 dark:text-white mb-1">No issues found</h3>
          <p className="text-slate-500 dark:text-slate-400 max-w-sm mx-auto mb-6">
            {activeTab === 'my_issues' ? "You haven't reported any issues yet." : "There are no issues reported in the community yet."}
          </p>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {displayedIssues.map((issue, index) => (
            <motion.div 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.05 }}
              key={issue.id} 
              className="bg-white dark:bg-slate-800 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden hover:shadow-md transition-all flex flex-col"
            >
              {issue.imageUrl && (
                <div className="h-48 w-full bg-slate-100 dark:bg-slate-900">
                  {issue.imageUrl.startsWith('data:video') ? (
                    <video src={issue.imageUrl} controls className="w-full h-full object-cover" />
                  ) : (
                    <img src={issue.imageUrl} alt={issue.title} className="w-full h-full object-cover" />
                  )}
                </div>
              )}
              <div className="p-5 flex flex-col flex-grow">
                <div className="flex justify-between items-start mb-2 flex-wrap gap-2">
                  <div className="flex gap-2">
                    <span className={`text-[10px] font-black uppercase px-2 py-1 rounded border ${getStatusColor(issue.status)}`}>
                      {getStatusDisplay(issue.status)}
                    </span>
                    {issue.ticketId && (
                      <span className="text-[10px] font-mono font-bold px-2 py-1 bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 rounded border border-slate-200 dark:border-slate-600 transition-colors">
                        {issue.ticketId}
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 flex items-center transition-colors relative">
                    <Clock className="h-3 w-3 mr-1" />
                    {format(issue.createdAt || Date.now(), 'MMM d, yyyy')}
                    
                    {issue.reporterId === currentUser?.uid && (
                      <div className="ml-2 relative">
                        <button 
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setOpenDropdownId(openDropdownId === issue.id ? null : issue.id);
                          }}
                          className="p-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                        >
                          <MoreVertical className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                        </button>
                        
                        {openDropdownId === issue.id && (
                          <div className="absolute right-0 mt-1 w-36 bg-white dark:bg-slate-800 rounded-xl shadow-lg border border-slate-200 dark:border-slate-700 py-1 z-10">
                            <button
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setOpenDropdownId(null);
                                // For edit, we could route to edit page or open a modal. Since we don't have an edit page, we could alert for now or implement a quick prompt.
                                alert("Edit functionality coming soon!");
                              }}
                              className="w-full text-left px-4 py-2 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/50 flex items-center gap-2 transition-colors"
                            >
                              <Edit2 className="h-4 w-4" />
                              Edit
                            </button>
                            <button
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setOpenDropdownId(null);
                                handleDelete(issue.id, issue.userId);
                              }}
                              className="w-full text-left px-4 py-2 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 flex items-center gap-2 transition-colors"
                            >
                              <Trash2 className="h-4 w-4" />
                              Delete
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </span>
                </div>
                
                <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-1 mt-3 line-clamp-1">{issue.title}</h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 mb-4 line-clamp-2">{issue.description}</p>
                
                <div className="space-y-2 mt-auto pt-4 border-t border-slate-100 dark:border-slate-700 transition-colors">
                  <div className="flex items-center text-sm text-slate-600 dark:text-slate-300">
                    <MapPin className="h-4 w-4 mr-2 text-slate-400 dark:text-slate-500" />
                    <span className="truncate">{issue.locationAddress || 'Location provided'}</span>
                  </div>
                  
                  {issue.severity && (
                    <div className="flex items-center text-sm text-slate-600 dark:text-slate-300">
                      {getSeverityIcon(issue.severity)}
                      <span className="font-medium mr-1 text-slate-700 dark:text-slate-400">Severity:</span> {issue.severity}
                    </div>
                  )}
                  
                  {issue.department && (
                    <div className="flex items-center text-sm text-slate-600 dark:text-slate-300">
                      <span className="font-medium mr-1 text-slate-700 dark:text-slate-400">Assigned:</span> {issue.department}
                    </div>
                  )}
                </div>
                
                {activeTab === 'community' && (
                  <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-700 flex items-center justify-between transition-colors">
                    <div className="flex gap-4">
                      <button 
                        onClick={() => handleVerify(issue.id, issue.verifiers)}
                        className={`flex items-center gap-1.5 text-sm font-semibold transition-colors ${issue.verifiers?.includes(currentUser?.uid || '') ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400'}`}
                      >
                        <ThumbsUp className="h-4 w-4" fill={issue.verifiers?.includes(currentUser?.uid || '') ? 'currentColor' : 'none'} />
                        {issue.verifiers?.length || 0} Verify
                      </button>
                      <button className="flex items-center gap-1.5 text-sm font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors">
                        <MessageSquare className="h-4 w-4" />
                        Comment
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
