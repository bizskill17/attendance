import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/lib/customSupabaseClient';
import LoadingSpinner from '@/components/LoadingSpinner';
import { useToast } from '@/components/ui/use-toast';

const AuthCallback = () => {
  const navigate = useNavigate();
  const { toast } = useToast();

  useEffect(() => {
    const handleAuthCallback = async () => {
      try {
        const url = window.location.href;
        
        // Supabase with detectSessionInUrl should handle the session automatically after redirect.
        // For maximum robustness, especially on iOS, we can explicitly handle the exchange.
        if (url.includes('code=')) {
          const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(url);
          if (exchangeError) {
            // This can happen if the code is expired or invalid.
            throw new Error(`Session exchange failed: ${exchangeError.message}`);
          }
        }
        
        // **Hardening Step:** After exchange (or auto-detection), verify the session exists.
        const { data, error: sessionError } = await supabase.auth.getSession();
        
        if (sessionError) {
          throw new Error(`Failed to retrieve session: ${sessionError.message}`);
        }
        
        if (data.session) {
          // Session is confirmed, navigate to the main app.
          // The onAuthStateChange listener in the context will handle user data fetching.
          navigate('/');
        } else {
          // This is the critical failure case: authentication happened, but no session was created.
          throw new Error('Authentication succeeded, but no session was established. Please try again.');
        }

      } catch (error) {
        toast({
          variant: 'destructive',
          title: 'Authentication Error',
          description: error.message || 'An unknown error occurred during sign-in.',
        });
        navigate('/login');
      }
    };

    handleAuthCallback();
  }, [navigate, toast]);

  return <LoadingSpinner />;
};

export default AuthCallback;