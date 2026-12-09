import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import Layout from '@/components/Layout';
import Users from '@/pages/Users';
import AttendanceSheet from '@/pages/AttendanceSheet';
import AttendanceReport from '@/pages/AttendanceReport';
import Leaves from '@/pages/Leaves';
import Settings from '@/pages/Settings';

const AdminView = () => {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Navigate to="/attendance/report" />} />
        <Route path="/attendance/report" element={<AttendanceReport />} />
        <Route path="/users" element={<Users />} />
        <Route path="/leaves" element={<Leaves />} />
        <Route path="/attendance/sheet" element={<AttendanceSheet />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </Layout>
  );
};

export default AdminView;
