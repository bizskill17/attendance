import React from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Helmet } from 'react-helmet';
import { Toaster } from '@/components/ui/toaster';
import { DataProvider } from '@/contexts/DataContext';
import { UserFormProvider } from '@/contexts/UserFormContext';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import Login from '@/pages/Login';
import AdminView from '@/views/AdminView';
import EmployeeView from '@/views/EmployeeView';
import LoadingSpinner from '@/components/LoadingSpinner';
import Unauthorized from '@/pages/Unauthorized';
import AuthCallback from '@/pages/AuthCallback';

function App() {
  const { user, appUser, loading, authChecked } = useAuth();
  const location = useLocation();

  if (loading || (!authChecked && location.pathname !== '/auth/callback')) {
    return <LoadingSpinner />;
  }

  return (
    <>
      <Helmet>
        <title>Attendance Management</title>
        <meta name="description" content="Comprehensive attendance management system for your organization." />
        <meta property="og:title" content="Attendance Management" />
        <meta property="og:description" content="Comprehensive attendance management system for your organization." />
      </Helmet>
      <DataProvider enabled={!!user && !!appUser}>
        <UserFormProvider>
          <Routes>
            <Route path="/login" element={!user ? <Login /> : <Navigate to="/" />} />
            <Route path="/auth/callback" element={<AuthCallback />} />
            <Route path="/unauthorized" element={<Unauthorized />} />
            <Route 
              path="/*"
              element={
                user ? (
                  appUser ? (
                    appUser.userType === 'Admin' ? <AdminView /> : <EmployeeView />
                  ) : (
                    <Navigate to="/unauthorized" />
                  )
                ) : (
                  <Navigate to="/login" />
                )
              }
            />
          </Routes>
        </UserFormProvider>
      </DataProvider>
      <Toaster />
    </>
  );
}

export default App;
