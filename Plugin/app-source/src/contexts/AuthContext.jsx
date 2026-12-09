import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import { attendanceApi } from '@/lib/attendanceApi';
import { useToast } from '@/components/ui/use-toast';
import { useNavigate } from 'react-router-dom';

const AuthContext = createContext(undefined);

export const AuthProvider = ({ children }) => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [appUser, setAppUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authChecked, setAuthChecked] = useState(false);

  const refreshSession = useCallback(async () => {
    setLoading(true);
    const { data, error } = await attendanceApi.me();
    if (error) {
      setUser(null);
      setAppUser(null);
    } else {
      setUser(data.user);
      setAppUser(data.appUser);
    }
    setLoading(false);
    setAuthChecked(true);
    return { data, error };
  }, []);

  useEffect(() => { refreshSession(); }, [refreshSession]);

  const signInWithPassword = useCallback(async (email, password) => {
    setLoading(true);
    const { data, error } = await attendanceApi.login(email, password);
    if (error) {
      toast({ variant: 'destructive', title: 'Sign in failed', description: error.message });
      setLoading(false);
      setAuthChecked(true);
      return false;
    }
    setUser(data.user);
    setAppUser(data.appUser);
    setAuthChecked(true);
    setLoading(false);
    navigate('/');
    return true;
  }, [navigate, toast]);

  const signOut = useCallback(async () => {
    setLoading(true);
    const { error } = await attendanceApi.logout();
    setUser(null);
    setAppUser(null);
    setLoading(false);
    setAuthChecked(true);
    if (error) toast({ variant: 'destructive', title: 'Sign out failed', description: error.message });
    navigate('/login');
  }, [navigate, toast]);

  const value = useMemo(() => ({ user, appUser, loading, authChecked, signInWithPassword, signOut, refreshSession }), [user, appUser, loading, authChecked, signInWithPassword, signOut, refreshSession]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
