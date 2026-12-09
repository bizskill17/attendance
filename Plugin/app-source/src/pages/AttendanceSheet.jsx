import React, { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { Helmet } from 'react-helmet';
import { Calendar, Download, Filter, FileSpreadsheet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useData } from '@/contexts/DataContext';
import { exportToPDF, exportToCSV } from '@/lib/export';

const AttendanceSheet = () => {
  const { users, departments, attendance, festivals, leaves, settings } = useData();
  
  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth();

  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [filterDepartment, setFilterDepartment] = useState('');

  const filteredUsers = users.filter(usr => 
    usr.userType !== 'Admin' && (!filterDepartment || usr.department_id === filterDepartment)
  );

  const getDaysInMonth = (year, month) => new Date(year, month + 1, 0).getDate();
  const daysInMonth = getDaysInMonth(selectedYear, selectedMonth);

  const salaryCalculations = useMemo(() => {
    const calculations = {};
    const monthStart = new Date(selectedYear, selectedMonth, 1);
    const monthEnd = new Date(selectedYear, selectedMonth, daysInMonth);

/** 
    const monthFestivals = festivals.filter(f => {
      const festivalDate = new Date(f.date);
      return festivalDate >= monthStart && festivalDate <= monthEnd;
    });
    */  
    const monthFestivals = festivals.filter(f => {
      // split and create to avoid Safari "Invalid Date"
      const [y, m, d] = f.date.split('-').map(Number);
      const festivalDate = new Date(y, m - 1, d);
      return festivalDate >= monthStart && festivalDate <= monthEnd;
    });


    const sundays = [];
    for (let day = 1; day <= daysInMonth; day++) {
        const date = new Date(selectedYear, selectedMonth, day);
        if (date.getDay() === 0) { // 0 = Sunday
            sundays.push(date.toISOString().split('T')[0]);
        }
    }
    
    const paidHolidaysDates = [...new Set([...monthFestivals.map(f => f.date), ...sundays])];

    filteredUsers.forEach(user => {
      const userAttendance = attendance.filter(a => {
        const attendanceDate = new Date(a.date);
        return a.user_id === user.id && attendanceDate >= monthStart && attendanceDate <= monthEnd;
      });

      const userLeaves = leaves.filter(l => l.user_id === user.id && l.status === 'approved');
      let paidLeaveDaysCount = 0;
      const leaveDates = [];
      userLeaves.forEach(leave => {
        const leaveStart = new Date(leave.startDate);
        const leaveEnd = new Date(leave.endDate);

        for (let d = new Date(leaveStart); d <= leaveEnd; d.setDate(d.getDate() + 1)) {
            const currentDate = new Date(d);
            if(currentDate >= monthStart && currentDate <= monthEnd){
              const dateStr = currentDate.toISOString().split('T')[0];
              if(!paidHolidaysDates.includes(dateStr)) {
                leaveDates.push(dateStr);
              }
            }
        }
      });
      paidLeaveDaysCount = new Set(leaveDates).size;
      
      const presentDays = userAttendance.filter(a => a.status === 'present').length;
      const lateDays = userAttendance.filter(a => a.status === 'late').length;
      const totalPresent = presentDays + lateDays;

      const attendedDates = userAttendance.map(a => a.date);
      const absentDays = daysInMonth - totalPresent - paidHolidaysDates.length - paidLeaveDaysCount;

      const payableDays = totalPresent + paidHolidaysDates.length + paidLeaveDaysCount;
      const dailySalary = (user.salary || 0) / daysInMonth;
      const salaryPayable = dailySalary * payableDays;
      
      const lateThreshold = settings.thresholds?.late || 5;
      
      let lateDeduction = 0;
      if (user.in_time && lateDays > 0) {
        // Example deduction logic: half day salary for every 3 late arrivals
        // This can be customized
        // lateDeduction = Math.floor(lateDays / 3) * (dailySalary / 2);
      }
      const finalSalary = salaryPayable - lateDeduction;

      calculations[user.id] = {
        present: totalPresent,
        holidays: paidHolidaysDates.length,
        leaves: paidLeaveDaysCount,
        absent: Math.max(0, absentDays), // ensure not negative
        late: lateDays,
        grossSalary: user.salary || 0,
        payableDays,
        salaryPayable: finalSalary,
      };
    });

    return calculations;
  }, [filteredUsers, attendance, festivals, leaves, selectedYear, selectedMonth, daysInMonth, settings.thresholds]);

  const exportColumns = [
    { header: 'User', accessor: 'userName' },
    { header: 'Department', accessor: 'department' },
    { header: 'Gross Salary', accessor: 'grossSalary' },
    { header: 'Month Days', accessor: 'monthDays' },
    { header: 'Payable Days', accessor: 'payableDays' },
    { header: 'Present', accessor: 'present' },
    { header: 'Holiday', accessor: 'holidays' },
    { header: 'Leave', accessor: 'leaves' },
    { header: 'Absent', accessor: 'absent' },
    { header: 'Late', accessor: 'late' },
    { header: 'Salary Payable', accessor: 'salaryPayable' },
  ];
  
  const getDataToExport = () => {
    return filteredUsers.map(user => {
      const calc = salaryCalculations[user.id] || {};
      return {
        userName: user.name,
        department: getDepartmentName(user.department_id),
        grossSalary: calc.grossSalary || 0,
        monthDays: daysInMonth,
        payableDays: calc.payableDays || 0,
        present: calc.present || 0,
        holidays: calc.holidays || 0,
        leaves: calc.leaves || 0,
        absent: calc.absent || 0,
        late: calc.late || 0,
        salaryPayable: calc.salaryPayable || 0,
      };
    });
  };

  const exportAttendance = (format) => {
    const dataToExport = getDataToExport();
    const monthName = months[selectedMonth];
    const filename = `Attendance_Sheet_${monthName}_${selectedYear}`;
    const title = `Monthly Attendance Sheet for ${monthName} ${selectedYear}`;
    
    if (format === 'pdf') {
      exportToPDF(exportColumns, dataToExport, filename, title);
    } else {
      exportToCSV(exportColumns, dataToExport, filename);
    }
  };
  
  const getDepartmentName = (departmentId) => {
    const dept = departments.find(d => d.id === departmentId);
    return dept ? dept.name : 'Unknown';
  };

  const totals = useMemo(() => {
    return filteredUsers.reduce((acc, user) => {
        const calc = salaryCalculations[user.id] || {};
        acc.totalGross += calc.grossSalary || 0;
        acc.totalPayable += calc.salaryPayable || 0;
        return acc;
    }, { totalGross: 0, totalPayable: 0 });
  }, [salaryCalculations, filteredUsers]);


  const years = Array.from({ length: 10 }, (_, i) => currentYear - i);
  const months = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];

  const formatAmount = (amount) => {
    if (typeof amount !== 'number') return amount;
    return `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
  };

  return (
    <>
      <Helmet>
        <title>Attendance Sheet - Cool Zone Attendance</title>
        <meta name="description" content="Manage monthly attendance records and automated salary calculations for Cool Zone users." />
      </Helmet>
      <div className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold gradient-text">Monthly Attendance Sheet</h1>
            <p className="text-gray-400 mt-2">View monthly attendance summaries and calculate salaries</p>
          </div>
          <div className="flex space-x-2">
            <Button onClick={() => exportAttendance('pdf')} variant="outline">
              <Download className="w-4 h-4 mr-2" />
              PDF
            </Button>
            <Button onClick={() => exportAttendance('excel')} variant="outline">
              <FileSpreadsheet className="w-4 h-4 mr-2" />
              Excel
            </Button>
          </div>
        </div>

        {/* Controls */}
        <div className="glass-effect p-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <Label htmlFor="year-filter" className="text-gray-300">Year</Label>
              <Select value={selectedYear.toString()} onValueChange={(value) => setSelectedYear(parseInt(value))}>
                <SelectTrigger className="bg-white/10 border-white/20 text-white"><SelectValue placeholder="Select Year" /></SelectTrigger>
                <SelectContent className="bg-slate-800 border-white/20">
                  {years.map(year => (<SelectItem key={year} value={year.toString()} className="text-white">{year}</SelectItem>))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="month-filter" className="text-gray-300">Month</Label>
              <Select value={selectedMonth.toString()} onValueChange={(value) => setSelectedMonth(parseInt(value))}>
                <SelectTrigger className="bg-white/10 border-white/20 text-white"><SelectValue placeholder="Select Month" /></SelectTrigger>
                <SelectContent className="bg-slate-800 border-white/20">
                  {months.map((month, index) => (<SelectItem key={index} value={index.toString()} className="text-white">{month}</SelectItem>))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="department-filter" className="text-gray-300">Filter by Department</Label>
              <Select value={filterDepartment} onValueChange={(value) => setFilterDepartment(value === 'all' ? '' : value)}>
                <SelectTrigger className="bg-white/10 border-white/20 text-white">
                  <Filter className="w-4 h-4 mr-2" /><SelectValue placeholder="All Departments" />
                </SelectTrigger>
                <SelectContent className="bg-slate-800 border-white/20">
                  <SelectItem value="all" className="text-white">All Departments</SelectItem>
                  {departments.map((dept) => (<SelectItem key={dept.id} value={dept.id} className="text-white">{dept.name}</SelectItem>))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        {/* Attendance Table */}
        <div className="glass-effect overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-white/5 border-b border-white/10">
                <tr>
                  <th className="text-left p-3 text-gray-300 sticky left-0 bg-slate-900/50 backdrop-blur-sm">User</th>
                  <th className="text-left p-3 text-gray-300">Department</th>
                  <th className="text-center p-3 text-gray-300">Present</th>
                  <th className="text-center p-3 text-gray-300">Holiday</th>
                  <th className="text-center p-3 text-gray-300">Leave</th>
                  <th className="text-center p-3 text-gray-300">Absent</th>
                  <th className="text-center p-3 text-gray-300">Late</th>
                  <th className="text-center p-3 text-gray-300">Month Days</th>
                  <th className="text-center p-3 text-gray-300">Payable Days</th>
                  <th className="text-right p-3 text-gray-300">Gross Salary</th>
                  <th className="text-right p-3 text-gray-300 sticky right-0 bg-slate-900/50 backdrop-blur-sm">Payable Salary</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((user, index) => {
                  const calc = salaryCalculations[user.id] || {};
                  return (
                    <motion.tr key={user.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3, delay: index * 0.05 }} className="border-b border-white/5 hover:bg-white/5">
                      <td className="p-3 sticky left-0 bg-slate-900/50 backdrop-blur-sm">
                        <div className="flex items-center space-x-3 w-48">
                           <div className="w-8 h-8 bg-gradient-to-r from-blue-500 to-purple-500 rounded-full flex items-center justify-center flex-shrink-0">
                            <span className="text-white text-sm font-semibold">{user.name.charAt(0).toUpperCase()}</span>
                          </div>
                          <div className="truncate">
                            <p className="text-white font-medium truncate">{user.name}</p>
                          </div>
                        </div>
                      </td>
                      <td className="p-3 text-gray-300">{getDepartmentName(user.department_id)}</td>
                      <td className="p-3 text-center text-green-400 font-semibold">{calc.present || 0}</td>
                      <td className="p-3 text-center text-blue-400 font-semibold">{calc.holidays || 0}</td>
                      <td className="p-3 text-center text-purple-400 font-semibold">{calc.leaves || 0}</td>
                      <td className="p-3 text-center text-red-400 font-semibold">{calc.absent || 0}</td>
                      <td className="p-3 text-center text-yellow-400 font-semibold">{calc.late || 0}</td>
                      <td className="p-3 text-center text-white">{daysInMonth}</td>
                      <td className="p-3 text-center text-white font-bold">{calc.payableDays || 0}</td>
                      <td className="p-3 text-right text-white font-semibold">{formatAmount(calc.grossSalary)}</td>
                      <td className="p-3 text-right text-green-400 font-bold text-base sticky right-0 bg-slate-900/50 backdrop-blur-sm">{formatAmount(calc.salaryPayable)}</td>
                    </motion.tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-white/5 border-t border-white/10">
                <tr>
                  <td colSpan="9" className="p-3 text-white font-semibold sticky left-0 bg-slate-900/50 backdrop-blur-sm">Totals</td>
                  <td className="p-3 text-right text-white font-bold">{formatAmount(totals.totalGross)}</td>
                  <td className="p-3 text-right text-green-400 font-bold text-base sticky right-0 bg-slate-900/50 backdrop-blur-sm">{formatAmount(totals.totalPayable)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        {filteredUsers.length === 0 && (
          <div className="text-center py-12">
            <Calendar className="w-16 h-16 text-gray-400 mx-auto mb-4" />
            <h3 className="text-xl font-semibold text-gray-300 mb-2">No users found</h3>
            <p className="text-gray-400">Add users or adjust your department filter to see attendance records.</p>
          </div>
        )}
      </div>
    </>
  );
};

export default AttendanceSheet;
