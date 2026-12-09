import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import { supabase } from '@/lib/customSupabaseClient';
import { useToast } from '@/components/ui/use-toast';
import { useNavigate } from 'react-router-dom';

const AuthContext = createContext(undefined);

export const AuthProvider = ({ children }) => {
  const { toast } = useToast();
  const navigate = useNavigate();

  const [user, setUser] = useState(null);
  const [appUser, setAppUser] = useState(null); // User from our coolzone_users table
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authChecked, setAuthChecked] = useState(false); // To ensure initial check is done

  const checkAppUser = useCallback(async (authUser) => {
    if (!authUser) {
      setAppUser(null);
      setLoading(false);
      setAuthChecked(true);
      return;
    }

    const { data, error } = await supabase
      .from('coolzone_users')
      .select('*')
      .eq('email', authUser.email)
      .single();

    if (error && error.code !== 'PGRST116') { // PGRST116 is "No rows found"
      toast({ variant: "destructive", title: "Database Error", description: "Could not verify user authorization." });
      await supabase.auth.signOut();
      return;
    }
    
    if (data) {
      setAppUser(data);
    } else {
      setAppUser(null); // Explicitly set to null if not found
    }
    setLoading(false);
    setAuthChecked(true);
  }, [toast]);

  const handleSession = useCallback(async (currentSession) => {
    setSession(currentSession);
    const authUser = currentSession?.user ?? null;
    setUser(authUser);
    setLoading(true);
    await checkAppUser(authUser);
  }, [checkAppUser]);

  useEffect(() => {
    // Check initial session on app load
    supabase.auth.getSession().then(({ data: { session } }) => {
      handleSession(session);
    }).catch(() => {
      handleSession(null);
    });

    // Listen for auth state changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        // We only need to react to SIGNED_IN and SIGNED_OUT events.
        // INITIAL_SESSION is handled by getSession() above.
        // The AuthCallback page handles the redirect and session creation.
        if (_event === 'SIGNED_IN') {
          setTimeout(() => handleSession(session), 0);
        } else if (_event === 'SIGNED_OUT') {
          setSession(null);
          setUser(null);
          setAppUser(null);
          setLoading(false);
          setAuthChecked(true);
          navigate('/login');
        }
      }
    );

    return () => subscription.unsubscribe();
  }, [handleSession, navigate]);
  
  const signInWithGoogle = useCallback(async () => {
    setLoading(true);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.CZ_ATTENDANCE_CONFIG.appUrl,
      },
    });
    if (error) {
      toast({ variant: "destructive", title: "Google Sign in Failed", description: error.message || "Something went wrong" });
      setLoading(false);
    }
  }, [toast]);

  const signOut = useCallback(async () => {
    setLoading(true);
    const { error } = await supabase.auth.signOut();

    if (error) {
      toast({ variant: "destructive", title: "Sign out Failed", description: error.message || "Something went wrong" });
    }
    // The onAuthStateChange listener will handle navigation and state cleanup.
    setLoading(false);
  }, [toast]);

  const value = useMemo(() => ({
    user,
    appUser,
    session,
    loading,
    authChecked,
    signInWithGoogle,
    signOut,
  }), [user, appUser, session, loading, authChecked, signInWithGoogle, signOut]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
