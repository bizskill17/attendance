import React from 'react';
import { Helmet } from 'react-helmet';
import AdminsSettings from '@/components/settings/AdminsSettings';

const Admins = () => {
  return (
    <>
      <Helmet>
        <title>Admins - Cool Zone Attendance</title>
        <meta name="description" content="Manage administrator accounts for the Cool Zone attendance system." />
        <meta property="og:title" content="Admins - Cool Zone Attendance" />
        <meta property="og:description" content="Manage administrator accounts for the Cool Zone attendance system." />
      </Helmet>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold gradient-text">Admins</h1>
            <p className="text-gray-400 mt-2">Manage administrator accounts</p>
          </div>
        </div>
        <AdminsSettings />
      </div>
    </>
  );
};

export default Admins;
