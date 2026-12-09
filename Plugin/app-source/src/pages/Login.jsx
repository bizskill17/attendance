import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Helmet } from 'react-helmet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/contexts/AuthContext';
import { Loader2 } from 'lucide-react';

const Login = () => {
  const { signInWithPassword, loading } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const handleSubmit = (event) => {
    event.preventDefault();
    signInWithPassword(email.trim(), password);
  };

  return (
    <>
      <Helmet>
        <title>Login - Attendance</title>
        <meta name="description" content="Sign in to the Attendance management system." />
      </Helmet>
      <div className="min-h-[100dvh] flex items-center justify-center overflow-x-hidden px-4 py-6 bg-gradient-to-br from-slate-900 via-blue-900 to-indigo-900">
        <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.5 }} className="glass-effect w-full max-w-[19rem] overflow-hidden rounded-2xl px-4 py-6 sm:max-w-md sm:p-8">
          <div className="text-center space-y-4">
            <div className="flex justify-center"><div className="w-14 h-14 sm:w-16 sm:h-16 bg-gradient-to-r from-blue-500 to-purple-500 rounded-2xl flex items-center justify-center"><span className="text-white font-bold text-xl sm:text-2xl">A</span></div></div>
            <div><h1 className="text-xl sm:text-3xl font-bold gradient-text mb-2 break-words">Attendance</h1><p className="text-xs sm:text-base text-gray-300">Attendance Management System</p></div>
          </div>
          <form onSubmit={handleSubmit} className="mt-8 space-y-4">
            <div className="space-y-2"><Label htmlFor="attendance-email" className="text-gray-300">WordPress email</Label><Input id="attendance-email" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required className="bg-white/10 border-white/20 text-white" /></div>
            <div className="space-y-2"><Label htmlFor="attendance-password" className="text-gray-300">Password</Label><Input id="attendance-password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required className="bg-white/10 border-white/20 text-white" /></div>
            <Button type="submit" disabled={loading} className="w-full bg-blue-500 text-white hover:bg-blue-600 flex items-center justify-center gap-2 px-3 text-sm sm:text-base">{loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <span>Sign in</span>}</Button>
            <div className="text-right"><a className="text-sm text-blue-300 hover:text-blue-200" href={window.CZ_ATTENDANCE_CONFIG?.passwordResetUrl || '#'}>Forgot password?</a></div>
          </form>
          <div className="mt-5 px-2 text-center text-[10px] leading-relaxed text-gray-400 break-words sm:mt-6 sm:text-xs">Sign in with your WordPress account. Only assigned employees can access attendance.</div>
        </motion.div>
      </div>
    </>
  );
};

export default Login;
