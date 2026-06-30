import React, { useEffect, useState } from 'react';
import { collection, query, getDocs, updateDoc, doc, orderBy, deleteDoc, increment } from 'firebase/firestore';
import { db } from '../firebase';
import { format } from 'date-fns';
import { MapPin, AlertTriangle, User, Clock, CheckCircle, ChevronDown, Filter, MoreVertical, Edit2, Trash2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export default function OfficialDashboard() {
  const [issues, setIssues] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('ALL'); // ALL, REVIEWED, ASSIGNED, IN_PROGRESS, RESOLVED
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);

  useEffect(() => {
    fetchIssues();
  }, []);

  const fetchIssues = async () => {
    try {
      const q = query(collection(db, 'issues'));
      const querySnapshot = await getDocs(q);
      const issuesData = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      
      // Sort by priority (1 is highest) and then by date
      issuesData.sort((a: any, b: any) => {
        if (a.priority !== b.priority) return a.priority - b.priority;
        return b.createdAt - a.createdAt;
      });
      
      setIssues(issuesData);
    } catch (error) {
      console.error("Error fetching issues", error);
    } finally {
      setLoading(false);
    }
  };

  const handleStatusChange = async (issueId: string, newStatus: string) => {
    try {
      await updateDoc(doc(db, 'issues', issueId), { status: newStatus });
      setIssues(issues.map(issue => issue.id === issueId ? { ...issue, status: newStatus } : issue));
    } catch (error) {
      console.error("Error updating status", error);
    }
  };

  const handleAcknowledge = async (issueId: string) => {
    try {
      await updateDoc(doc(db, 'issues', issueId), { publiclyAcknowledged: true });
      setIssues(issues.map(issue => issue.id === issueId ? { ...issue, publiclyAcknowledged: true } : issue));
    } catch (error) {
      console.error("Error acknowledging", error);
    }
  };

  const handleDelete = async (issueId: string, userId: string) => {
    try {
      await deleteDoc(doc(db, 'issues', issueId));
      if (userId) {
        await updateDoc(doc(db, 'users', userId), { points: increment(-10) });
      }
      setIssues(issues.filter(issue => issue.id !== issueId));
    } catch (error) {
      console.error("Error deleting issue", error);
    }
  };

  const filteredIssues = issues.filter(issue => filter === 'ALL' || issue.status === filter);

  // Analytics
  const stats = {
    total: issues.length,
    reviewed: issues.filter(i => i.status === 'REVIEWED' || i.status === 'PENDING').length,
    assigned: issues.filter(i => i.status === 'ASSIGNED').length,
    inProgress: issues.filter(i => i.status === 'IN_PROGRESS').length,
    resolved: issues.filter(i => i.status === 'RESOLVED').length,
    critical: issues.filter(i => i.severity === 'CRITICAL').length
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

  const getSeverityBadge = (severity: string) => {
    switch (severity) {
      case 'CRITICAL': return <span className="px-2 py-1 rounded text-[10px] font-black uppercase bg-red-100 text-red-700 border border-red-200">CRITICAL</span>;
      case 'HIGH': return <span className="px-2 py-1 rounded text-[10px] font-black uppercase bg-orange-100 text-orange-700 border border-orange-200">HIGH</span>;
      case 'MEDIUM': return <span className="px-2 py-1 rounded text-[10px] font-black uppercase bg-amber-100 text-amber-700 border border-amber-200">MEDIUM</span>;
      case 'LOW': return <span className="px-2 py-1 rounded text-[10px] font-black uppercase bg-blue-100 text-blue-700 border border-blue-200">LOW</span>;
      default: return null;
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Official Ticketing Portal</h1>
        <p className="text-slate-500 dark:text-slate-400 mt-1">Manage and resolve community infrastructure issues automatically prioritized by AI.</p>
      </div>

      {/* AI Predictive Insights */}
      <div className="bg-gradient-to-br from-indigo-900 to-slate-900 dark:from-indigo-950 dark:to-slate-950 rounded-3xl p-6 shadow-sm border border-indigo-800 dark:border-indigo-900 text-white mb-8 transition-colors">
        <div className="flex items-center mb-4">
          <div className="p-2 bg-indigo-500/20 rounded-xl mr-3">
            <AlertTriangle className="h-5 w-5 text-indigo-300 dark:text-indigo-400" />
          </div>
          <h2 className="text-lg font-bold text-white">AI Predictive Insights</h2>
          <span className="ml-auto text-[10px] uppercase tracking-wider font-bold text-indigo-300 dark:text-indigo-400 border border-indigo-500/30 px-2 py-1 rounded-full bg-indigo-500/10">Active Forecast</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white/5 border border-white/10 p-4 rounded-2xl">
            <h3 className="text-sm font-semibold text-indigo-200 dark:text-indigo-300 mb-1">Upcoming Monsoon Risk</h3>
            <p className="text-sm text-slate-300 dark:text-slate-400">Based on recent pothole reports in Zone 4, AI models predict a 78% chance of severe road degradation and localized flooding within the next 2 weeks if left untreated.</p>
          </div>
          <div className="bg-white/5 border border-white/10 p-4 rounded-2xl">
            <h3 className="text-sm font-semibold text-indigo-200 dark:text-indigo-300 mb-1">Resource Allocation Suggestion</h3>
            <p className="text-sm text-slate-300 dark:text-slate-400">High concentration of 'Water Supply' issues in North Ward. Recommend deploying 2 additional maintenance crews to clear pending backlog.</p>
          </div>
        </div>
      </div>

      {/* Analytics Dashboard */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-6">
        <div className="bg-white dark:bg-slate-800 p-5 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-700 flex flex-col items-center justify-center transition-colors">
          <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-1">Total Issues</p>
          <span className="text-3xl font-black text-slate-800 dark:text-white">{stats.total}</span>
        </div>
        <div className="bg-white dark:bg-slate-800 p-5 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-700 flex flex-col items-center justify-center text-center transition-colors">
          <p className="text-[10px] font-bold text-amber-600 dark:text-amber-500 uppercase tracking-widest mb-1">Stage 1</p>
          <span className="text-3xl font-black text-amber-600 dark:text-amber-500">{stats.reviewed}</span>
        </div>
        <div className="bg-white dark:bg-slate-800 p-5 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-700 flex flex-col items-center justify-center text-center transition-colors">
          <p className="text-[10px] font-bold text-purple-600 dark:text-purple-500 uppercase tracking-widest mb-1">Stage 2</p>
          <span className="text-3xl font-black text-purple-600 dark:text-purple-500">{stats.assigned}</span>
        </div>
        <div className="bg-white dark:bg-slate-800 p-5 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-700 flex flex-col items-center justify-center text-center transition-colors">
          <p className="text-[10px] font-bold text-blue-600 dark:text-blue-500 uppercase tracking-widest mb-1">Stage 3</p>
          <span className="text-3xl font-black text-blue-600 dark:text-blue-500">{stats.inProgress}</span>
        </div>
        <div className="bg-white dark:bg-slate-800 p-5 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-700 flex flex-col items-center justify-center text-center transition-colors">
          <p className="text-[10px] font-bold text-green-600 dark:text-green-500 uppercase tracking-widest mb-1">Stage 4</p>
          <span className="text-3xl font-black text-green-600 dark:text-green-500">{stats.resolved}</span>
        </div>
        <div className="bg-red-50 dark:bg-red-900/20 p-5 rounded-3xl shadow-sm border border-red-100 dark:border-red-900/30 flex flex-col items-center justify-center text-center transition-colors">
          <p className="text-[10px] font-bold text-red-600 dark:text-red-400 uppercase tracking-widest mb-1">Critical</p>
          <span className="text-3xl font-black text-red-600 dark:text-red-400 flex items-center">
            {stats.critical}
          </span>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-800 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden flex flex-col transition-colors">
        <div className="p-5 border-b border-slate-100 dark:border-slate-700 flex justify-between items-center bg-slate-50/50 dark:bg-slate-800/50 transition-colors">
          <h2 className="text-lg font-bold dark:text-white">AI-Prioritized Ticketing</h2>
          <div className="flex gap-2">
            <select 
              className="text-xs font-bold bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-lg px-3 py-1.5 text-slate-600 dark:text-slate-300 cursor-pointer focus:ring-2 focus:ring-indigo-500 outline-none transition-colors"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="ALL">All Issues</option>
              <option value="REVIEWED">Stage 1: Reviewed</option>
              <option value="ASSIGNED">Stage 2: Work Assigned</option>
              <option value="IN_PROGRESS">Stage 3: Work in Progress</option>
              <option value="RESOLVED">Stage 4: Work Done</option>
            </select>
          </div>
        </div>

        <div className="p-4 space-y-3 bg-slate-50 dark:bg-slate-900/50 flex-1 transition-colors">
          {filteredIssues.length === 0 ? (
            <div className="p-8 text-center text-slate-500 dark:text-slate-400">
              No issues found in this category.
            </div>
          ) : (
            filteredIssues.map((issue, index) => {
              const borderColorClass = issue.severity === 'CRITICAL' ? 'border-l-red-500' : issue.severity === 'HIGH' ? 'border-l-orange-500' : issue.severity === 'MEDIUM' ? 'border-l-amber-500' : 'border-l-blue-500';
              return (
              <div key={issue.id} className={`p-4 rounded-2xl border-l-4 ${borderColorClass} bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex flex-col shadow-sm transition-colors`}>
                <div 
                  className="cursor-pointer flex items-start sm:items-center justify-between"
                  onClick={() => setExpandedId(expandedId === issue.id ? null : issue.id)}
                >
                  <div className="flex-1 min-w-0 pr-4">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      {getSeverityBadge(issue.severity)}
                      <span className={`text-[10px] font-black uppercase px-2 py-1 rounded border ${getStatusColor(issue.status)}`}>
                        {getStatusDisplay(issue.status)}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center font-medium">
                        <Clock className="h-3 w-3 mr-1" />
                        {format(issue.createdAt, 'MMM d, yyyy')}
                      </span>
                      {issue.ticketId && (
                        <span className="text-[10px] font-mono font-bold px-2 py-1 bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 rounded border border-slate-200 dark:border-slate-600">
                          {issue.ticketId}
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate pr-4">{issue.title}</h3>
                    <div className="flex items-center text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                      <MapPin className="h-3 w-3 mr-1 flex-shrink-0" />
                      <span className="truncate">{issue.locationAddress}</span>
                    </div>
                  </div>
                  
                  <div className="flex items-center space-x-2">
                    <div className="hidden sm:flex flex-col items-end mr-2">
                      <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500">AI PRIORITY</span>
                      <span className="text-xs font-semibold dark:text-white">{issue.priority}/10</span>
                    </div>
                    <button className="text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 transition-colors">
                      <ChevronDown className={`h-5 w-5 transform transition-transform duration-200 ${expandedId === issue.id ? 'rotate-180' : ''}`} />
                    </button>
                    
                    <div className="relative">
                      <button 
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setOpenDropdownId(openDropdownId === issue.id ? null : issue.id);
                        }}
                        className="p-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-400 dark:text-slate-500 transition-colors"
                      >
                        <MoreVertical className="h-5 w-5" />
                      </button>
                      
                      {openDropdownId === issue.id && (
                        <div className="absolute right-0 mt-1 w-36 bg-white dark:bg-slate-800 rounded-xl shadow-lg border border-slate-200 dark:border-slate-700 py-1 z-10">
                          <button
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setOpenDropdownId(null);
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
                  </div>
                </div>

                <AnimatePresence>
                  {expandedId === issue.id && (
                    <motion.div 
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden mt-4 pt-4 border-t border-slate-100 dark:border-slate-700 transition-colors"
                    >
                      <div className="grid md:grid-cols-3 gap-6">
                        <div className="md:col-span-2 space-y-4">
                          <div>
                            <h4 className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 mb-1">Description</h4>
                            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-slate-900/50 p-3 rounded-xl border border-slate-200 dark:border-slate-700 transition-colors">{issue.description}</p>
                          </div>
                          <div className="flex flex-wrap gap-4 items-start">
                            <div>
                              <h4 className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 mb-1">Assigned Department</h4>
                              <span className="inline-flex items-center text-xs font-semibold text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-slate-900/50 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 transition-colors">
                                {issue.department || 'Unassigned'}
                              </span>
                            </div>
                            {issue.authorizedPerson && (
                              <div>
                                <h4 className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 mb-1">Authority</h4>
                                <span className="inline-flex items-center text-xs font-semibold text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-slate-900/50 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 transition-colors">
                                  {issue.authorizedPerson}
                                </span>
                              </div>
                            )}
                            <div>
                              <h4 className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 mb-1">Reporter Identity</h4>
                              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/50 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 block italic transition-colors">
                                Hidden for Privacy
                              </span>
                            </div>
                          </div>
                          {issue.imageUrl && (
                            <div>
                              <h4 className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 mb-1">Proof Image</h4>
                              <img src={issue.imageUrl} alt="Proof" className="mt-1 rounded-xl border border-slate-200 dark:border-slate-700 max-h-48 object-cover w-full sm:w-auto" />
                            </div>
                          )}
                          {issue.publiclyAcknowledged && (
                            <div className="bg-green-50 dark:bg-green-900/20 border border-green-100 dark:border-green-900/30 rounded-lg p-3 flex items-center text-green-800 dark:text-green-400 text-xs font-bold mt-2 transition-colors">
                              <CheckCircle className="h-4 w-4 mr-2" />
                              Publicly Acknowledged as Resolved
                            </div>
                          )}
                        </div>
                        
                        <div className="bg-slate-50 dark:bg-slate-900/50 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 transition-colors">
                          <h4 className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 mb-3">Update Status</h4>
                          <div className="space-y-2">
                            <button 
                              onClick={(e) => { e.stopPropagation(); handleStatusChange(issue.id, 'REVIEWED'); }}
                              className={`w-full text-left px-3 py-2 rounded-xl text-xs font-bold transition-colors ${issue.status === 'REVIEWED' || issue.status === 'PENDING' ? 'bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-400 ring-1 ring-amber-300 dark:ring-amber-500/30' : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300'}`}
                            >
                              Stage 1: Reviewed
                            </button>
                            <button 
                              onClick={(e) => { e.stopPropagation(); handleStatusChange(issue.id, 'ASSIGNED'); }}
                              className={`w-full text-left px-3 py-2 rounded-xl text-xs font-bold transition-colors ${issue.status === 'ASSIGNED' ? 'bg-purple-100 dark:bg-purple-900/30 text-purple-800 dark:text-purple-400 ring-1 ring-purple-300 dark:ring-purple-500/30' : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300'}`}
                            >
                              Stage 2: Work Assigned
                            </button>
                            <button 
                              onClick={(e) => { e.stopPropagation(); handleStatusChange(issue.id, 'IN_PROGRESS'); }}
                              className={`w-full text-left px-3 py-2 rounded-xl text-xs font-bold transition-colors ${issue.status === 'IN_PROGRESS' ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-400 ring-1 ring-blue-300 dark:ring-blue-500/30' : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300'}`}
                            >
                              Stage 3: Work in Progress
                            </button>
                            <button 
                              onClick={(e) => { e.stopPropagation(); handleStatusChange(issue.id, 'RESOLVED'); }}
                              className={`w-full text-left px-3 py-2 rounded-xl text-xs font-bold transition-colors ${issue.status === 'RESOLVED' ? 'bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-400 ring-1 ring-green-300 dark:ring-green-500/30' : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300'}`}
                            >
                              Stage 4: Work Done
                            </button>
                          </div>
                          {issue.status === 'RESOLVED' && !issue.publiclyAcknowledged && (
                            <button
                              onClick={(e) => { e.stopPropagation(); handleAcknowledge(issue.id); }}
                              className="w-full mt-4 bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-700 text-white px-3 py-2 rounded-xl text-xs font-bold transition-colors shadow-sm flex justify-center items-center"
                            >
                              <CheckCircle className="h-3 w-3 mr-1.5" />
                              Acknowledge Resolution
                            </button>
                          )}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
            })
          )}
        </div>
      </div>
    </div>
  );
}
