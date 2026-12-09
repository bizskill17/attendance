import React from 'react';
import { Loader2 } from 'lucide-react';

const LoadingSpinner = () => {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-slate-900 via-blue-900 to-indigo-900 text-white">
      <Loader2 className="w-16 h-16 animate-spin mb-4" />
      <h1 className="text-2xl font-semibold">Loading</h1>
    </div>
  );
};

export default LoadingSpinner;

