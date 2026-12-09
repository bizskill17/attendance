import React, { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { Helmet } from 'react-helmet';
import { Calendar, Users, Clock, TrendingUp, UserCheck, UserX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useData } from '@/contexts/DataContext';
import { toast } from '@/components/ui/use-toast';
import AddEmployeeButton from '@/components/AddEmployeeButton';

const Dashboard = () => {
  const { employees, attendance } = useData();
  const [absentDateFrom, setAbsentDateFrom] = useState('');
  const [absentDateTo, setAbsentDateTo] = useState('');
  const [lateeDateFrom, setLateeDateFrom] = useState('');
  const [lateeDateTo, setLateeDateTo] = useState('');

  const today = new Date().toISOString().split('T')[0];

  const stats = useMemo(() => {
    const totalEmployees = employees.length;
    const todayAttendance = attendance.filter(a => a.date === today);
    const presentToday = todayAttendance.filter(a => a.status === 'present' || a.status === 'late').length;
    const absentToday = totalEmployees - presentToday - todayAttendance.filter(a => a.status === 'leave').length;
    const lateToday = todayAttendance.filter(a => a.status === 'late').length;

    return {
      totalEmployees,
      presentToday,
      absentToday: Math.max(0, absentToday),
      lateToday,
      attendanceRate: totalEmployees > 0 ? ((presentToday / (totalEmployees - todayAttendance.filter(a => a.status === 'leave').length)) * 100).toFixed(1) : 0
    };
  }, [employees, attendance, today]);

  const getAbsentSummary = () => {
    if (!absentDateFrom || !absentDateTo) {
      toast({ title: "Date Range Required", description: "Please select both from and to dates for absent summary.", variant: "destructive" });
      return;
    }

    const filteredAttendance = attendance.filter(a => a.date >= absentDateFrom && a.date <= absentDateTo && a.status === 'absent');
    const summary = filteredAttendance.reduce((acc, curr) => {
      const employee = employees.find(e => e.id === curr.employee_id);
      if (employee) { acc[employee.name] = (acc[employee.name] || 0) + 1; }
      return acc;
    }, {});

    console.log('Absent Summary:', summary);
    toast({ title: "Absent Summary Generated", description: `Found ${Object.keys(summary).length} employees with absences.` });
  };

  const getLateSummary = () => {
    if (!lateeDateFrom || !lateeDateTo) {
      toast({ title: "Date Range Required", description: "Please select both from and to dates for late summary.", variant: "destructive" });
      return;
    }

    const filteredAttendance = attendance.filter(a => a.date >= lateeDateFrom && a.date <= lateeDateTo && a.status === 'late');
    const summary = filteredAttendance.reduce((acc, curr) => {
      const employee = employees.find(e => e.id === curr.employee_id);
      if (employee) { acc[employee.name] = (acc[employee.name] || 0) + 1; }
      return acc;
    }, {});

    console.log('Late Summary:', summary);
    toast({ title: "Late Summary Generated", description: `Found ${Object.keys(summary).length} employees with late arrivals.` });
  };

  const statCards = [
    { title: 'Total Employees', value: stats.totalEmployees, icon: Users, color: 'from-blue-500 to-cyan-500', bgColor: 'bg-blue-500/20 border-blue-500/30' },
    { title: 'Present Today', value: stats.presentToday, icon: UserCheck, color: 'from-green-500 to-emerald-500', bgColor: 'bg-green-500/20 border-green-500/30' },
    { title: 'Absent Today', value: stats.absentToday, icon: UserX, color: 'from-red-500 to-pink-500', bgColor: 'bg-red-500/20 border-red-500/30' },
    { title: 'Late Today', value: stats.lateToday, icon: Clock, color: 'from-yellow-500 to-orange-500', bgColor: 'bg-yellow-500/20 border-yellow-500/30' },
    { title: 'Attendance Rate', value: `${stats.attendanceRate}%`, icon: TrendingUp, color: 'from-purple-500 to-indigo-500', bgColor: 'bg-purple-500/20 border-purple-500/30' }
  ];

  return (
    <>
      <Helmet>
        <title>Dashboard - Cool Zone Attendance</title>
        <meta name="description" content="Cool Zone attendance management dashboard with real-time statistics and summaries." />
        <meta property="og:title" content="Dashboard - Cool Zone Attendance" />
        <meta property="og:description" content="Cool Zone attendance management dashboard with real-time statistics and summaries." />
      </Helmet>
      <div className="space-y-8">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold gradient-text">Dashboard</h1>
            <p className="text-gray-400 mt-2">Welcome to Cool Zone Attendance Management</p>
          </div>
          <div className="flex items-center space-x-4">
            <div className="flex items-center space-x-2 text-sm text-gray-400"><Calendar className="w-4 h-4" /><span>{new Date().toLocaleDateString()}</span></div>
            <AddEmployeeButton />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6">
          {statCards.map((stat, index) => {
            const Icon = stat.icon;
            return (
              <motion.div key={stat.title} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: index * 0.1 }} className={`glass-effect p-6 card-hover ${stat.bgColor}`}>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-400 mb-1">{stat.title}</p>
                    <p className="text-2xl font-bold text-white">{stat.value}</p>
                  </div>
                  <div className={`p-3 rounded-lg bg-gradient-to-r ${stat.color}`}><Icon className="w-6 h-6 text-white" /></div>
                </div>
              </motion.div>
            );
          })}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.5, delay: 0.6 }} className="glass-effect p-6">
            <h2 className="text-xl font-semibold text-white mb-4">Absent Summary</h2>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="absent-from" className="text-gray-300">From Date</Label>
                  <Input id="absent-from" type="date" value={absentDateFrom} onChange={(e) => setAbsentDateFrom(e.target.value)} className="mt-1 bg-white/10 border-white/20 text-white" />
                </div>
                <div>
                  <Label htmlFor="absent-to" className="text-gray-300">To Date</Label>
                  <Input id="absent-to" type="date" value={absentDateTo} onChange={(e) => setAbsentDateTo(e.target.value)} className="mt-1 bg-white/10 border-white/20 text-white" />
                </div>
              </div>
              <Button onClick={getAbsentSummary} className="w-full bg-red-500 hover:bg-red-600 text-white">Generate Absent Summary</Button>
            </div>
          </motion.div>

          <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.5, delay: 0.7 }} className="glass-effect p-6">
            <h2 className="text-xl font-semibold text-white mb-4">Late Summary</h2>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="late-from" className="text-gray-300">From Date</Label>
                  <Input id="late-from" type="date" value={lateeDateFrom} onChange={(e) => setLateeDateFrom(e.target.value)} className="mt-1 bg-white/10 border-white/20 text-white" />
                </div>
                <div>
                  <Label htmlFor="late-to" className="text-gray-300">To Date</Label>
                  <Input id="late-to" type="date" value={lateeDateTo} onChange={(e) => setLateeDateTo(e.target.value)} className="mt-1 bg-white/10 border-white/20 text-white" />
                </div>
              </div>
              <Button onClick={getLateSummary} className="w-full bg-yellow-500 hover:bg-yellow-600 text-white">Generate Late Summary</Button>
            </div>
          </motion.div>
        </div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.8 }} className="glass-effect p-6">
          <h2 className="text-xl font-semibold text-white mb-4">Today's Attendance Overview</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="attendance-present p-4 rounded-lg border"><h3 className="font-medium">Present Employees</h3><p className="text-2xl font-bold mt-2">{stats.presentToday}</p></div>
            <div className="attendance-absent p-4 rounded-lg border"><h3 className="font-medium">Absent Employees</h3><p className="text-2xl font-bold mt-2">{stats.absentToday}</p></div>
            <div className="attendance-late p-4 rounded-lg border"><h3 className="font-medium">Late Arrivals</h3><p className="text-2xl font-bold mt-2">{stats.lateToday}</p></div>
          </div>
        </motion.div>
      </div>
    </>
  );
};

export default Dashboard;
