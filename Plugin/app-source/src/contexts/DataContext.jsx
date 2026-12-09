import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/customSupabaseClient';
import { toast } from '@/components/ui/use-toast';

const DataContext = createContext();

export const useData = () => {
  const context = useContext(DataContext);
  if (!context) {
    throw new Error('useData must be used within a DataProvider');
  }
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

  const fetchData = useCallback(async (isInitialLoad = false) => {
    if (isInitialLoad) {
      setLoading(true);
    }
    try {
      // Helper to fetch all attendance pages with consistent return structure
      const fetchAllAttendance = async () => {
        try {
          let allAttendance = [];
          let page = 0;
          const pageSize = 1000;
          let hasMore = true;

          while (hasMore) {
            const { data, error } = await supabase
              .from('coolzone_attendance')
              .select('*')
              .range(page * pageSize, (page + 1) * pageSize - 1);

            if (error) {
              return { data: null, error };
            }

            if (data && data.length > 0) {
              allAttendance = [...allAttendance, ...data];
              page++;
              hasMore = data.length === pageSize;
            } else {
              hasMore = false;
            }
          }

          return { data: allAttendance, error: null };
        } catch (err) {
          return { data: null, error: err };
        }
      };

      const fetchPromises = [
        supabase.from('coolzone_departments').select('*'),
        supabase.from('coolzone_designations').select('*'),
        supabase.from('coolzone_users').select('*'),
        supabase.from('coolzone_festivals').select('*'),
        fetchAllAttendance(),
        supabase.from('coolzone_leaves').select('*'),
        supabase.from('coolzone_settings').select('*'),
      ];

      const [
        { data: departmentsData, error: departmentsError },
        { data: designationsData, error: designationsError },
        { data: usersData, error: usersError },
        { data: festivalsData, error: festivalsError },
        { data: attendanceData, error: attendanceError },
        { data: leavesData, error: leavesError },
        { data: settingsData, error: settingsError },
      ] = await Promise.all(fetchPromises);

      // Handle errors
      if (departmentsError) throw departmentsError;
      if (designationsError) throw designationsError;
      if (usersError) throw usersError;
      if (festivalsError) throw festivalsError;
      if (attendanceError) throw attendanceError;
      if (leavesError) throw leavesError;
      if (settingsError) throw settingsError;

      setDepartments(departmentsData || []);
      setDesignations(designationsData || []);
      setUsers(usersData || []);
      setFestivals(festivalsData || []);
      setAttendance(attendanceData || []);
      setLeaves(leavesData || []);

      const appSettings = (settingsData || []).reduce((acc, setting) => {
        acc[setting.key] = setting.value;
        return acc;
      }, {});
      setSettings(appSettings);

    } catch (error) {
      console.error("Error fetching data from Supabase:", error);
      toast({
        variant: "destructive",
        title: "Error fetching data",
        description: error.message,
      });
    } finally {
      if (isInitialLoad) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (enabled) fetchData(true);
    else { setUsers([]); setAttendance([]); setLeaves([]); setDepartments([]); setDesignations([]); setFestivals([]); setSettings({}); setLoading(false); }
  }, [fetchData, enabled]);

  const value = {
    users,
    departments,
    designations,
    festivals,
    attendance,
    leaves,
    settings,
    loading,
    refreshData: () => fetchData(false),
  };

  return (
    <DataContext.Provider value={value}>
      {children}
    </DataContext.Provider>
  );
};
