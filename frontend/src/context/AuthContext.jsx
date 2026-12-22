import React, { createContext, useContext, useState, useEffect } from 'react';
import { authApi } from '../services/api';

const AuthContext = createContext(null);

export const DEMO_CREDENTIALS = {
  ADMIN: {
    email: 'admin@rosterpro.com',
    password: 'AdminPassword123!',
    label: 'Super Admin',
    desc: 'Organization-wide administrative authority',
    route: '/admin'
  },
  POD_LEAD: {
    email: 'priya.lead@rosterpro.com',
    password: 'PodLead123!',
    label: 'Pod Lead (Alpha)',
    desc: 'Supervises Pod Alpha omnichannel team',
    route: '/pod-lead'
  },
  EMPLOYEE: {
    email: 'rohan.mehta@rosterpro.com',
    password: 'Employee123!',
    label: 'Employee (Rohan)',
    desc: 'Frontline Customer Experience Specialist',
    route: '/employee'
  }
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);

  // Initialize auth state from localStorage on load
  useEffect(() => {
    try {
      const storedToken = localStorage.getItem('rosterpro_token');
      const storedUser = localStorage.getItem('rosterpro_user');

      if (storedToken && storedUser) {
        setToken(storedToken);
        setUser(JSON.parse(storedUser));
      }
    } catch (err) {
      console.error('[AuthContext] Error loading cached credentials', err);
      localStorage.removeItem('rosterpro_token');
      localStorage.removeItem('rosterpro_user');
    } finally {
      setLoading(false);
    }
  }, []);

  const login = async (email, password) => {
    setLoading(true);
    try {
      const response = await authApi.login(email, password);
      const { token: receivedToken, user: receivedUser } = response.data;

      localStorage.setItem('rosterpro_token', receivedToken);
      localStorage.setItem('rosterpro_user', JSON.stringify(receivedUser));

      setToken(receivedToken);
      setUser(receivedUser);
      return { success: true, user: receivedUser };
    } catch (err) {
      const msg = err.response?.data?.message || 'Login failed. Please check your credentials.';
      return { success: false, error: msg };
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    try {
      authApi.logout().catch(() => {});
    } finally {
      localStorage.removeItem('rosterpro_token');
      localStorage.removeItem('rosterpro_user');
      setUser(null);
      setToken(null);
    }
  };

  const quickDemoLogin = async (roleKey) => {
    try {
      const response = await authApi.demoLogin(roleKey);
      if (response.data.success) {
        const { token: receivedToken, user: receivedUser } = response.data;
        localStorage.setItem('rosterpro_token', receivedToken);
        localStorage.setItem('rosterpro_user', JSON.stringify(receivedUser));
        setToken(receivedToken);
        setUser(receivedUser);
        return { success: true, user: receivedUser };
      }
    } catch (err) {
      // Fallback to direct credentials if demoLogin endpoint returns an error
      const creds = DEMO_CREDENTIALS[roleKey];
      if (creds) {
        const fallbackRes = await login(creds.email, creds.password);
        if (fallbackRes.success) return fallbackRes;
      }
      const msg = err.response?.data?.message || 'No account found for this role yet. Please create one in Admin Dashboard under Workforce & Pods!';
      return { success: false, error: msg };
    }
  };

  const getDefaultRouteForRole = (role) => {
    switch (role) {
      case 'ADMIN':
        return '/admin';
      case 'POD_LEAD':
        return '/pod-lead';
      case 'EMPLOYEE':
        return '/employee';
      default:
        return '/';
    }
  };

  const value = {
    user,
    token,
    loading,
    isAuthenticated: !!token && !!user,
    login,
    logout,
    quickDemoLogin,
    getDefaultRouteForRole
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

