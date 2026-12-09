import React from 'react';
import { motion } from 'framer-motion';
import { Helmet } from 'react-helmet';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { Loader2 } from 'lucide-react';

const Login = () => {
  const { signInWithGoogle, loading } = useAuth();

  return (
    <>
      <Helmet>
        <title>Login - Cool Zone Attendance</title>
        <meta name="description" content="Login to Cool Zone attendance management system." />
        <meta property="og:title" content="Login - Cool Zone Attendance" />
        <meta property="og:description" content="Login to Cool Zone attendance management system." />
      </Helmet>
      <div className="min-h-[100dvh] flex items-center justify-center overflow-x-hidden px-4 py-6 bg-gradient-to-br from-slate-900 via-blue-900 to-indigo-900">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5 }}
          className="glass-effect w-full max-w-[19rem] overflow-hidden rounded-2xl px-4 py-6 sm:max-w-md sm:p-8"
        >
          <div className="text-center space-y-4">
            <div className="flex justify-center">
              <div className="w-14 h-14 sm:w-16 sm:h-16 bg-gradient-to-r from-blue-500 to-purple-500 rounded-2xl flex items-center justify-center">
                <span className="text-white font-bold text-xl sm:text-2xl">CZ</span>
              </div>
            </div>

            <div>
              <h1 className="text-xl sm:text-3xl font-bold gradient-text mb-2 break-words">Cool Zone</h1>
              <p className="text-xs sm:text-base text-gray-300">Attendance Management System</p>
            </div>
          </div>

          <div className="mt-8">
            <Button
              onClick={signInWithGoogle}
              disabled={loading}
              className="w-full bg-white text-gray-900 hover:bg-gray-100 flex items-center justify-center gap-2 px-3 text-sm sm:text-base"
            >
              {loading ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <img
                  src="https://developers.google.com/identity/images/g-logo.png"
                  alt="Google"
                  className="w-5 h-5"
                />
              )}
              <span>Continue with Google</span>
            </Button>
          </div>

          <div className="mt-5 px-2 text-center text-[10px] leading-relaxed text-gray-400 break-words sm:mt-6 sm:text-xs">
            Only authorized Cool Zone employees can access this system
          </div>
        </motion.div>
      </div>
    </>
  );
};

export default Login;


