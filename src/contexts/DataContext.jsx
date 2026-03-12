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

export const DataProvider = ({ children }) => {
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

  const generateDummyData = useCallback(async () => {
    try {
        const { data: depts, error: deptErr } = await supabase.from('coolzone_departments').insert([
            { name: 'Engineering', description: 'Handles all technical aspects' },
            { name: 'Human Resources', description: 'Manages employee relations' },
            { name: 'Sales', description: 'Drives business growth' },
        ]).select();
        if (deptErr) throw deptErr;

        const { data: desigs, error: desigErr } = await supabase.from('coolzone_designations').insert([
            { name: 'Software Engineer', level: 'Senior' },
            { name: 'HR Manager', level: 'Management' },
            { name: 'Sales Executive', level: 'Junior' },
        ]).select();
        if (desigErr) throw desigErr;
        
        const { data: usersData, error: userErr } = await supabase.from('coolzone_users').insert([
            { name: 'John Doe', email: 'john.doe@example.com', phone: '123-456-7890', salary: 80000, department_id: depts[0].id, designation_id: desigs[0].id, joiningDate: '2022-01-15', address: '123 Tech Ave', userType: 'Admin', in_time: null, out_time: null },
            { name: 'Jane Smith', email: 'jane.smith@example.com', phone: '234-567-8901', salary: 75000, department_id: depts[1].id, designation_id: desigs[1].id, joiningDate: '2021-11-20', address: '456 People St', userType: 'Employee', in_time: '09:00', out_time: '18:00' },
            { name: 'Peter Jones', email: 'peter.jones@example.com', phone: '345-678-9012', salary: 60000, department_id: depts[2].id, designation_id: desigs[2].id, joiningDate: '2023-03-10', address: '789 Market Rd', userType: 'Employee', in_time: '09:30', out_time: '18:30' },
        ]).select();
        if (userErr) throw userErr;

        const { error: festErr } = await supabase.from('coolzone_festivals').insert([
            { name: 'New Year', date: `${new Date().getFullYear()}-01-01`, type: 'National' },
            { name: 'Independence Day', date: `${new Date().getFullYear()}-08-15`, type: 'National' },
        ]);
        if (festErr) throw festErr;
        
        const { error: leaveErr } = await supabase.from('coolzone_leaves').insert([
          { user_id: usersData[1].id, startDate: '2025-09-15', endDate: '2025-09-16', type: 'Sick Leave', reason: 'Fever', status: 'approved' },
          { user_id: usersData[2].id, startDate: '2025-09-20', endDate: '2025-09-20', type: 'Casual Leave', reason: 'Personal work', status: 'pending' },
        ]);
        if(leaveErr) throw leaveErr;
        
        const { error: settingsErr } = await supabase.from('coolzone_settings').insert([
            { key: 'thresholds', value: { late: 5, early: 5 } },
        ]);
        if (settingsErr) throw settingsErr;


        toast({ title: "Dummy Data Loaded", description: "Fresh sample data has been loaded into the application." });
    } catch(error) {
        console.error("Error generating dummy data:", error);
        toast({ variant: "destructive", title: "Dummy Data Error", description: error.message });
    }
  }, []);

  useEffect(() => {
    const checkAndSeed = async () => {
        setLoading(true);
        try {
            const { count, error } = await supabase.from('coolzone_users').select('id', { count: 'exact', head: true });
            
            if(error){
                throw error;
            }

            if (count === 0) {
                await generateDummyData();
            }
            await fetchData(true);
        } catch (err) {
            console.error("Error checking for data:", err);
            toast({ variant: "destructive", title: "Data Check Error", description: err.message });
            setLoading(false);
        }
    };

    checkAndSeed();
  }, [generateDummyData, fetchData]);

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