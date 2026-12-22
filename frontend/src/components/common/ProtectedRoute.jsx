import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export default function ProtectedRoute({ allowedRoles = [] }) {
  const { user, isAuthenticated, loading, getDefaultRouteForRole } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#1A1A1D] flex flex-col items-center justify-center text-white">
        <div className="w-10 h-10 border-2 border-[#C3073F] border-t-transparent rounded-full animate-spin mb-4" />
        <p className="text-xs uppercase tracking-widest text-[#9CA3AF]">Verifying Permissions & Security Token...</p>
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    console.warn(`[RBAC] Access denied for role ${user.role} to protected route.`);
    return <Navigate to={getDefaultRouteForRole(user.role)} replace />;
  }

  return <Outlet />;
}

