import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

interface PrivateRouteProps {
  children: React.ReactNode;
  allowedRoles?: ('citizen' | 'official')[];
}

export default function PrivateRoute({ children, allowedRoles }: PrivateRouteProps) {
  const { currentUser, userData } = useAuth();

  if (!currentUser || !userData) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(userData.role)) {
    // Redirect based on role
    return <Navigate to={userData.role === 'official' ? "/official" : "/citizen"} replace />;
  }

  return <>{children}</>;
}
