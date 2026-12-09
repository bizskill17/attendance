import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { attendanceApi } from '@/lib/attendanceApi';
import { toast } from '@/components/ui/use-toast';

const DataContext = createContext();

export const useData = () => {
  const context = useContext(DataContext);
  if (!context) throw new Error('useData must be used within a DataProvider');
  return context;
};

export const DataProvider = ({ children, enabled = true }) => {
  const [users, setUsers] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [festivals, setFestivals] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [settings, setSettings] = useState({});
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async (initial = false) => {
    if (!enabled) return;
    if (initial) setLoading(true);
    const { data, error } = await attendanceApi.getData();
    if (error) {
      console.error('Error fetching Attendance data:', error.message);
      toast({ variant: 'destructive', title: 'Error fetching data', description: error.message });
    } else {
      setUsers(data.users || []);
      setDepartments(data.departments || []);
      setDesignations(data.designations || []);
      setFestivals(data.festivals || []);
      setAttendance(data.attendance || []);
      setLeaves(data.leaves || []);
      setSettings(data.settings || {});
    }
    if (initial) setLoading(false);
  }, [enabled]);

  useEffect(() => {
    if (enabled) fetchData(true);
    else {
      setUsers([]); setAttendance([]); setLeaves([]); setDepartments([]);
      setDesignations([]); setFestivals([]); setSettings({}); setLoading(false);
    }
  }, [fetchData, enabled]);

  const value = { users, departments, designations, festivals, attendance, leaves, settings, loading, refreshData: () => fetchData(false) };
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
};
