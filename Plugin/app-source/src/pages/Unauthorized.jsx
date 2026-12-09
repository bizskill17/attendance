import React from 'react';
import { motion } from 'framer-motion';
import { Helmet } from 'react-helmet';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { AlertTriangle, LogOut } from 'lucide-react';

const Unauthorized = () => {
  const { signOut, user } = useAuth();

  return (
    <>
      <Helmet>
        <title>Unauthorized Access - Cool Zone</title>
        <meta name="description" content="Unauthorized access page for Cool Zone attendance system." />
      </Helmet>
      <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-slate-900 via-red-900 to-rose-900">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5 }}
          className="glass-effect p-8 w-full max-w-lg text-center border-red-500/30"
        >
          <div className="flex justify-center mb-6">
            <AlertTriangle className="w-16 h-16 text-red-400" />
          </div>
          
          <h1 className="text-3xl font-bold text-red-300 mb-2">Profile Linking Error</h1>
          <p className="text-gray-300">
            Your authenticated email (<span className="font-semibold text-white">{user?.email}</span>) could not be linked to a user profile in our system.
          </p>
          <p className="text-gray-400 mt-2">
            Please contact an administrator to ensure your email is correctly registered.
          </p>
          
          <div className="mt-8">
            <Button
              onClick={signOut}
              className="w-full bg-red-500 text-white hover:bg-red-600 flex items-center justify-center space-x-2"
            >
              <LogOut className="w-5 h-5" />
              <span>Logout</span>
            </Button>
          </div>
        </motion.div>
      </div>
    </>
  );
};

export default Unauthorized;
