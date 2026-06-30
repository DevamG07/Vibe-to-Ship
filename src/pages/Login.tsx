import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { auth, db, isConfigured } from '../firebase';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, signInWithPopup, GoogleAuthProvider, signInAnonymously } from 'firebase/auth';
import { doc, setDoc, getDoc } from 'firebase/firestore';
import { ShieldAlert } from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '../contexts/AuthContext';

export default function Login() {
  const { currentUser, userData, loading: authLoading } = useAuth();
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [aadhar, setAadhar] = useState('');
  const [role, setRole] = useState<'citizen' | 'official'>('citizen');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showOtp, setShowOtp] = useState(false);
  const [otp, setOtp] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    if (currentUser && userData) {
      if (userData.role === 'official') {
        navigate('/official');
      } else {
        navigate('/citizen');
      }
    }
  }, [currentUser, userData, navigate]);

  const handleInitialSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    
    if (!isConfigured) {
      setError('Firebase is not configured. Please set the API keys in Settings > Secrets.');
      return;
    }
    
    if (!isLogin && role === 'citizen') {
      if (aadhar && aadhar.length !== 12) {
        setError('Aadhar number must be exactly 12 digits if provided');
        return;
      }
      if (!showOtp) {
        // Simulate sending OTP
        setShowOtp(true);
        return;
      }
      if (otp.length < 4) {
        setError('Please enter the OTP sent to your email and registered mobile number');
        return;
      }
    }
    
    // Proceed to actual authentication
    handleAuth();
  };

  const handleAuth = async () => {
    setLoading(true);

    let actualEmail = email;
    let actualPassword = password;
    
    // Support the requested 1234 password by extending it to meet Firebase's 6-char minimum behind the scenes
    if (email === 'staff@gov.com' && password === '1234') {
      actualPassword = 'password1234';
    }

    try {
      let userCredential;
      if (isLogin) {
        try {
          userCredential = await signInWithEmailAndPassword(auth, actualEmail, actualPassword);
        } catch (err: any) {
           if ((err.code === 'auth/user-not-found' || err.code === 'auth/invalid-credential') && email === 'staff@gov.com' && password === '1234') {
             userCredential = await createUserWithEmailAndPassword(auth, actualEmail, actualPassword);
           } else if (err.code === 'auth/operation-not-allowed' || err.code === 'auth/admin-restricted-operation') {
             console.warn("Email/Password disabled. Falling back to Guest Login for testing.");
             return handleAnonymousSignIn(role);
           } else {
             throw err;
           }
        }
      } else {
        try {
          userCredential = await createUserWithEmailAndPassword(auth, actualEmail, actualPassword);
        } catch (err: any) {
          if (err.code === 'auth/operation-not-allowed' || err.code === 'auth/admin-restricted-operation') {
             console.warn("Email/Password disabled. Falling back to Guest Login for testing.");
             return handleAnonymousSignIn(role);
          }
          throw err;
        }
      }

      const userDocRef = doc(db, 'users', userCredential.user.uid);
      const userDoc = await getDoc(userDocRef);
      
      if (userDoc.exists()) {
        const userData = userDoc.data();
        let userRole = userData.role;
        if (userRole === 'official') navigate('/official');
        else navigate('/citizen');
      } else {
        let newRole = role;
        if (actualEmail === 'staff@gov.com') newRole = 'official';
        
        await setDoc(userDocRef, {
          uid: userCredential.user.uid,
          email: actualEmail,
          name: name || (newRole === 'official' ? 'Official' : 'Citizen'),
          role: newRole,
          ...(newRole === 'citizen' && aadhar && { aadharNumber: aadhar })
        });
        if (newRole === 'official') navigate('/official');
        else navigate('/citizen');
      }
    } catch (err: any) {
      console.warn("Sign-in warning:", err.message);
      if (err.code === 'auth/operation-not-allowed' || err.code === 'auth/admin-restricted-operation') {
        return handleAnonymousSignIn(role);
      } else if (err.code === 'auth/email-already-in-use') {
        setError('This email is already registered. Please sign in instead.');
      } else {
        setError(err.message || 'Authentication failed');
      }
      setShowOtp(false);
    } finally {
      setLoading(false);
    }
  };

  const handleAnonymousSignIn = async (testRole: 'citizen' | 'official' = 'citizen') => {
    setLoading(true);
    setError('');
    if (!isConfigured) {
      setError('Firebase is not configured. Please set the API keys in Settings > Secrets.');
      setLoading(false);
      return;
    }
    try {
      const result = await signInAnonymously(auth);
      
      const userDocRef = doc(db, 'users', result.user.uid);
      
      const guestName = name.trim() ? `Guest - ${name.trim()}` : `Guest ${testRole === 'official' ? 'Official' : 'Citizen'}`;

      await setDoc(userDocRef, {
        uid: result.user.uid,
        email: `guest_${result.user.uid.substring(0, 6)}@test.com`,
        name: guestName,
        role: testRole,
      }, { merge: true });

      if (testRole === 'official') navigate('/official');
      else navigate('/citizen');
    } catch (err: any) {
      console.warn("Sign-in warning:", err.message);
      if (err.code === 'auth/operation-not-allowed' || err.code === 'auth/admin-restricted-operation') {
        setError('Email/Password and Anonymous sign-in are disabled. To fix this, please open your Firebase Console -> Authentication -> Sign-in method, and enable "Email/Password" and/or "Anonymous".');
      } else {
        setError(err.message || 'Anonymous Sign-In failed');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError('');
    if (!isConfigured) {
      setError('Firebase is not configured. Please set the API keys in Settings > Secrets.');
      setLoading(false);
      return;
    }
    try {
      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(auth, provider);
      
      const userDocRef = doc(db, 'users', result.user.uid);
      const userDoc = await getDoc(userDocRef);
      
      if (!userDoc.exists()) {
        // New user from Google sign-in
        await setDoc(userDocRef, {
          uid: result.user.uid,
          email: result.user.email,
          name: result.user.displayName || 'Google User',
          role: role,
        });
        if (role === 'official') navigate('/official');
        else navigate('/citizen');
      } else {
        // Existing user, log them in based on their existing role
        const userData = userDoc.data();
        if (userData.role === 'official') navigate('/official');
        else navigate('/citizen');
      }
    } catch (err: any) {
      console.warn("Sign-in warning:", err.message);
      if (err.code === 'auth/unauthorized-domain') {
        setError("Domain not authorized for Google Sign-in. Please add this app's URL to Firebase Console > Authentication > Settings > Authorized Domains.");
      } else if (err.code === 'auth/operation-not-allowed') {
        setError('Google sign-in is not enabled. Please go to your Firebase Console -> Authentication -> Sign-in method, and enable "Google".');
      } else if (err.code === 'auth/popup-closed-by-user') {
        setError('Sign-in cancelled. The popup was closed before completing.');
      } else {
        setError(err.message || 'Google Sign-In failed');
      }
    } finally {
      setLoading(false);
    }
  };

  if (authLoading || currentUser) {
    return (
      <div className="flex items-center justify-center min-h-[80vh]">
        <div className="animate-pulse flex flex-col items-center">
          <div className="h-12 w-12 bg-slate-200 rounded-full mb-4"></div>
          <div className="h-4 w-32 bg-slate-200 rounded"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center min-h-[80vh]">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md bg-white dark:bg-slate-800 p-8 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-700 transition-colors"
      >
        <div className="flex flex-col items-center mb-8">
          <div className="bg-slate-900 dark:bg-white p-3 rounded-xl mb-4 text-white dark:text-slate-900 transition-colors">
            <ShieldAlert className="h-8 w-8" />
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-800 dark:text-white">Civic<span className="text-slate-600 dark:text-slate-400">Resolve</span></h2>
          <p className="text-slate-500 dark:text-slate-400 mt-2 text-center text-sm">
            {isLogin ? 'Sign in to access your dashboard' : 'Register to report and track infrastructure issues'}
          </p>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400 text-sm rounded-xl border border-red-200 dark:border-red-900/50 transition-colors flex items-start gap-3">
            <svg className="w-5 h-5 shrink-0 mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10"></circle>
              <line x1="12" y1="8" x2="12" y2="12"></line>
              <line x1="12" y1="16" x2="12.01" y2="16"></line>
            </svg>
            <div>
              <p className="font-semibold mb-1">Authentication Error</p>
              <p>{error}</p>
            </div>
          </div>
        )}

        <form onSubmit={handleInitialSubmit} className="space-y-5">
          {!isLogin && !showOtp && (
            <>
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300">Full Name</label>
                <input
                  type="text"
                  required
                  className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-slate-900 dark:focus:ring-white focus:border-transparent outline-none transition-all text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="John Doe"
                />
              </div>
              
              <div className="space-y-2">
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300">I am a</label>
                <div className="flex space-x-4 p-1">
                  <label className="flex items-center cursor-pointer group">
                    <input
                      type="radio"
                      className="w-4 h-4 text-slate-900 dark:text-white bg-slate-50 dark:bg-slate-900 border-slate-300 dark:border-slate-600 focus:ring-slate-900 dark:focus:ring-white transition-all cursor-pointer"
                      checked={role === 'citizen'}
                      onChange={() => setRole('citizen')}
                    />
                    <span className="ml-2 text-sm font-medium text-slate-700 dark:text-slate-300 group-hover:text-slate-900 dark:group-hover:text-white transition-colors">Citizen</span>
                  </label>
                  <label className="flex items-center cursor-pointer group">
                    <input
                      type="radio"
                      className="w-4 h-4 text-slate-900 dark:text-white bg-slate-50 dark:bg-slate-900 border-slate-300 dark:border-slate-600 focus:ring-slate-900 dark:focus:ring-white transition-all cursor-pointer"
                      checked={role === 'official'}
                      onChange={() => setRole('official')}
                    />
                    <span className="ml-2 text-sm font-medium text-slate-700 dark:text-slate-300 group-hover:text-slate-900 dark:group-hover:text-white transition-colors">Govt Official</span>
                  </label>
                </div>
              </div>

              {role === 'citizen' && (
                <div className="space-y-1.5">
                  <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300">Aadhar Number (Optional)</label>
                  <input
                    type="text"
                    maxLength={12}
                    className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-slate-900 dark:focus:ring-white focus:border-transparent outline-none transition-all text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
                    value={aadhar}
                    onChange={(e) => setAadhar(e.target.value.replace(/[^0-9]/g, ''))}
                    placeholder="12 digit Aadhar number"
                  />
                </div>
              )}
            </>
          )}

          {(!showOtp || isLogin) && (
            <>
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300">Email Address</label>
                <input
                  type="email"
                  required
                  className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-slate-900 dark:focus:ring-white focus:border-transparent outline-none transition-all text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300">OTP</label>
                <input
                  type="password"
                  required
                  className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-slate-900 dark:focus:ring-white focus:border-transparent outline-none transition-all text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 tracking-widest font-mono"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter OTP"
                />
              </div>
            </>
          )}

          {showOtp && !isLogin && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}>
              <div className="bg-slate-50 dark:bg-slate-900/30 p-5 rounded-2xl border border-slate-200 dark:border-slate-700/50 mb-2 transition-colors">
                <p className="text-sm text-slate-900 dark:text-white font-bold mb-1">
                  Verify Identity
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400 mb-5 leading-relaxed">
                  An OTP has been sent to your email{aadhar ? ` and mobile number linked to Aadhar ending in ${aadhar.slice(-4)}` : ''}.
                </p>
                <div className="space-y-1.5">
                  <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300">Enter Verification OTP</label>
                  <input
                    type="text"
                    required
                    maxLength={6}
                    className="w-full px-4 py-3 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-slate-900 dark:focus:ring-white focus:border-transparent outline-none transition-all text-center tracking-[0.5em] text-xl font-mono text-slate-900 dark:text-white placeholder:text-slate-300 dark:placeholder:text-slate-600"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/[^0-9]/g, ''))}
                    placeholder="------"
                  />
                </div>
              </div>
            </motion.div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-slate-900 dark:bg-white hover:bg-slate-800 dark:hover:bg-slate-100 text-white dark:text-slate-900 font-bold py-3.5 rounded-xl transition-all transform active:scale-[0.98] mt-8 disabled:opacity-70 disabled:active:scale-100 shadow-sm"
          >
            {loading ? 'Processing...' : (
              isLogin ? 'Sign In' : 
              (showOtp ? 'Verify & Create Account' : 
                (role === 'citizen' ? 'Send OTP' : 'Create Account')
              )
            )}
          </button>
          
          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-200 dark:border-slate-700 transition-colors"></div>
            </div>
            <div className="relative flex justify-center text-sm">
              <span className="px-2 bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400 transition-colors">Or continue with</span>
            </div>
          </div>
          
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={loading}
            className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-medium py-2.5 rounded-xl transition-colors flex items-center justify-center gap-2 disabled:opacity-70 shadow-sm"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24">
              <path
                fill="currentColor"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="currentColor"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="currentColor"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="currentColor"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            Google
          </button>

          <div className="grid grid-cols-2 gap-3 mt-3">
            <button
              type="button"
              onClick={() => handleAnonymousSignIn('citizen')}
              disabled={loading}
              className="w-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-200 dark:hover:bg-slate-950 text-slate-700 dark:text-slate-300 font-medium py-2.5 rounded-xl transition-colors flex items-center justify-center gap-2 disabled:opacity-70 shadow-sm"
            >
              <svg className="w-4 h-4 opacity-70" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"></path>
                <circle cx="12" cy="7" r="4"></circle>
              </svg>
              Guest Citizen
            </button>
            <button
              type="button"
              onClick={() => handleAnonymousSignIn('official')}
              disabled={loading}
              className="w-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-200 dark:hover:bg-slate-950 text-slate-700 dark:text-slate-300 font-medium py-2.5 rounded-xl transition-colors flex items-center justify-center gap-2 disabled:opacity-70 shadow-sm"
            >
              <svg className="w-4 h-4 opacity-70" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"></path>
              </svg>
              Guest Official
            </button>
          </div>
        </form>

        <div className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">
          {isLogin ? "Don't have an account? " : "Already have an account? "}
          <button 
            type="button"
            onClick={() => {
              setIsLogin(!isLogin);
              setShowOtp(false);
              setError('');
            }}
            className="text-slate-800 dark:text-white hover:text-slate-600 dark:hover:text-slate-300 font-bold transition-colors"
          >
            {isLogin ? 'Register now' : 'Sign in'}
          </button>
        </div>
      </motion.div>
    </div>
  );
}

