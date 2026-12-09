import React, { useState, useMemo, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Helmet } from 'react-helmet';
import { FileText, Download, Calendar as CalendarIcon, Edit, Plus, Trash2, FileSpreadsheet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useData } from '@/contexts/DataContext';
import { toast } from '@/components/ui/use-toast';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import AttendanceForm from '@/components/AttendanceForm';
import { supabase } from '@/lib/customSupabaseClient';
import { exportToPDF, exportToCSV } from '@/lib/export';
import DeleteConfirmationDialog from '@/components/DeleteConfirmationDialog';

const AttendanceReport = () => {
  const { users, attendance, refreshData } = useData();
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingAttendance, setEditingAttendance] = useState(null);
  const [formData, setFormData] = useState({});
  const [deleteDialog, setDeleteDialog] = useState({ isOpen: false, recordId: null });

  useEffect(() => {
    if (editingAttendance) {
      setFormData({
        user_id: editingAttendance.user_id,
        date: editingAttendance.date,
        status: editingAttendance.status,
        timeIn: editingAttendance.timeIn || '',
        timeOut: editingAttendance.timeOut || '',
        lateReason: editingAttendance.lateReason || '',
        earlyReason: editingAttendance.earlyReason || '',
      });
    } else {
      setFormData({
        user_id: '',
        date: selectedDate,
        status: 'present',
        timeIn: '',
        timeOut: '',
        lateReason: '',
        earlyReason: '',
      });
    }
  }, [editingAttendance, isFormOpen, selectedDate]);


  const reportData = useMemo(() => {
    if (!selectedDate) return [];
    const employeeUsers = users.filter(u => u.userType !== 'Admin');
    
    return employeeUsers.map(user => {
      const userAttendance = attendance.find(a => a.date === selectedDate && a.user_id === user.id);
      return userAttendance || {
        id: `new_${user.id}`,
        user_id: user.id,
        date: selectedDate,
        status: 'absent',
        isNew: true
      };
    });

  }, [attendance, selectedDate, users]);
  
  const getUserDetails = (userId) => {
    return users.find(u => u.id === userId) || { name: 'Unknown' };
  };

  const handleEdit = (record) => {
    setEditingAttendance(record);
    setIsFormOpen(true);
  };

  const handleAdd = () => {
    setEditingAttendance(null);
    setIsFormOpen(true);
  };
  
  const handleSubmit = async (e) => {
    e.preventDefault();
    let error;
    const dataToSave = {
      ...formData,
      timeIn: formData.timeIn || null,
      timeOut: formData.timeOut || null,
    };
    
    if (editingAttendance?.id && !editingAttendance.isNew) {
      const { id, ...updateData } = editingAttendance;
      const { error: updateError } = await supabase
        .from('coolzone_attendance')
        .update(dataToSave)
        .eq('id', editingAttendance.id);
      error = updateError;
    } else {
      const { error: insertError } = await supabase
        .from('coolzone_attendance')
        .insert(dataToSave);
      error = insertError;
    }

    if (error) {
      toast({ title: `Error ${editingAttendance ? 'updating' : 'adding'} attendance`, description: error.message, variant: 'destructive' });
    } else {
      toast({ title: `Attendance ${editingAttendance ? 'Updated' : 'Added'}`, description: `Record has been saved.` });
      refreshData();
      setIsFormOpen(false);
    }
  };

  const handleDelete = (recordId) => {
    if (!recordId || String(recordId).startsWith('new_')) {
        toast({ title: "Cannot Delete", description: "This is an unsaved record and cannot be deleted.", variant: "destructive" });
        return;
    }
    setDeleteDialog({ isOpen: true, recordId });
  };

  const confirmDelete = async () => {
    const { error } = await supabase
      .from('coolzone_attendance')
      .delete()
      .eq('id', deleteDialog.recordId);
    
    if (error) {
      toast({ title: 'Error Deleting Record', description: error.message, variant: 'destructive' });
    } else {
      toast({ title: 'Record Deleted', description: 'The attendance record has been removed.' });
      refreshData();
    }
    setDeleteDialog({ isOpen: false, recordId: null });
  };
  
  const exportColumns = [
    { header: 'User', accessor: 'userName' },
    { header: 'Status', accessor: 'status' },
    { header: 'Time In', accessor: 'timeIn' },
    { header: 'Location In', accessor: 'locationIn' },
    { header: 'Address In', accessor: 'addressIn' },
    { header: 'Time Out', accessor: 'timeOut' },
    { header: 'Location Out', accessor: 'locationOut' },
    { header: 'Address Out', accessor: 'addressOut' },
    { header: 'Late Reason', accessor: 'lateReason' },
    { header: 'Early Reason', accessor: 'earlyReason' },
  ];

  const getDataToExport = () => {
    return reportData.map(record => {
      const user = getUserDetails(record.user_id);
      return {
        userName: user.name,
        status: record.status,
        timeIn: record.timeIn || '--:--',
        locationIn: record.latitude_in && record.longitude_in ? `${record.latitude_in}, ${record.longitude_in}` : '-',
        addressIn: record.address_in || '-',
        timeOut: record.timeOut || '--:--',
        locationOut: record.latitude_out && record.longitude_out ? `${record.latitude_out}, ${record.longitude_out}` : '-',
        addressOut: record.address_out || '-',
        lateReason: record.lateReason || '-',
        earlyReason: record.earlyReason || '-',
      };
    });
  };

  const exportReport = (format) => {
    const dataToExport = getDataToExport();
    const filename = `Attendance_Report_${formatDate(selectedDate).replace(/\//g, '-')}`;
    const title = `Daily Attendance Report for ${formatDate(selectedDate)}`;
    
    if (format === 'pdf') {
      exportToPDF(exportColumns, dataToExport, filename, title);
    } else {
      exportToCSV(exportColumns, dataToExport, filename);
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
        case 'present': return 'bg-green-500/20 text-green-400 border-green-500/30';
        case 'absent': return 'bg-red-500/20 text-red-400 border-red-500/30';
        case 'late': return 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30';
        case 'leave': return 'bg-purple-500/20 text-purple-400 border-purple-500/30';
        case 'holiday': return 'bg-blue-500/20 text-blue-400 border-blue-500/30';
        default: return 'bg-gray-500/20 text-gray-400 border-gray-500/30';
    }
  };

  const formatDate = (dateString) => {
    if (!dateString) return '';
    const [year, month, day] = dateString.split('-');
    return `${day}/${month}/${year}`;
  };

  return (
    <>
      <Helmet>
        <title>Daily Attendance Report - Cool Zone Attendance</title>
        <meta name="description" content="Generate detailed daily attendance reports with time-in, time-out, and reasons for Cool Zone users." />
      </Helmet>
      <div className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold gradient-text">Daily Attendance Report</h1>
            <p className="text-gray-400 mt-2">View and manage attendance for a specific day</p>
          </div>
        </div>

        <div className="glass-effect p-6">
          <div className="flex flex-col md:flex-row md:items-end gap-4">
            <div className="flex-grow">
              <Label htmlFor="date-from" className="text-gray-300">Select Date</Label>
              <Input id="date-from" type="date" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)} className="bg-white/10 border-white/20 text-white" />
            </div>
            <div className="flex space-x-2">
                <Button onClick={handleAdd} className="bg-blue-500 hover:bg-blue-600"><Plus className="w-4 h-4 mr-2" />Add Record</Button>
                <Button onClick={() => exportReport('pdf')} variant="outline"><Download className="w-4 h-4 mr-2" />PDF</Button>
                <Button onClick={() => exportReport('excel')} variant="outline"><FileSpreadsheet className="w-4 h-4 mr-2" />Excel</Button>
            </div>
          </div>
        </div>
        
        <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
          <DialogContent className="glass-effect border-white/20 max-w-lg">
            <DialogHeader>
              <DialogTitle className="text-white">{editingAttendance ? 'Edit Attendance' : 'Add Attendance Record'}</DialogTitle>
            </DialogHeader>
            <AttendanceForm
              formData={formData}
              setFormData={setFormData}
              users={users}
              onSubmit={handleSubmit}
              onCancel={() => setIsFormOpen(false)}
              editingAttendance={!!editingAttendance}
            />
          </DialogContent>
        </Dialog>
        
        <DeleteConfirmationDialog 
          open={deleteDialog.isOpen}
          onOpenChange={(isOpen) => setDeleteDialog({ ...deleteDialog, isOpen })}
          onConfirm={confirmDelete}
          title="Delete Attendance Record?"
          description="This action cannot be undone. This will permanently delete the attendance record."
        />

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.2 }} className="glass-effect overflow-hidden">
            <div className="p-6 border-b border-white/10">
              <h2 className="text-lg font-semibold text-white">Report for {formatDate(selectedDate)}</h2>
              <p className="text-gray-400 text-sm">Showing {reportData.length} records</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-white/5 border-b border-white/10">
                  <tr>
                    <th className="text-left p-4 text-gray-300">User</th>
                    <th className="text-center p-4 text-gray-300">Status</th>
                    <th className="text-center p-4 text-gray-300">Time In</th>
                    <th className="text-left p-4 text-gray-300">Location In</th>
                    <th className="text-center p-4 text-gray-300">Time Out</th>
                    <th className="text-left p-4 text-gray-300">Location Out</th>
                    <th className="text-center p-4 text-gray-300">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {reportData.map((record, index) => {
                    const user = getUserDetails(record.user_id);
                    return (
                        <motion.tr key={record.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: index * 0.05 }} className="border-b border-white/5 hover:bg-white/5">
                            <td className="p-4">
                                <div className="flex items-center space-x-3">
                                    <div className="w-8 h-8 bg-gradient-to-r from-blue-500 to-purple-500 rounded-full flex items-center justify-center">
                                        <span className="text-white text-sm font-semibold">{user.name.charAt(0).toUpperCase()}</span>
                                    </div>
                                    <div>
                                        <p className="text-white font-medium">{user.name}</p>
                                    </div>
                                </div>
                            </td>
                            <td className="p-4 text-center"><span className={`px-3 py-1 rounded-full text-xs font-medium border ${getStatusBadge(record.status)}`}>{record.status.charAt(0).toUpperCase() + record.status.slice(1)}</span></td>
                            <td className="p-4 text-center text-white font-mono">{record.timeIn || '--:--'}</td>
                            <td className="p-4 text-gray-300 text-xs">
                              {record.latitude_in && record.longitude_in ? `${record.latitude_in}, ${record.longitude_in}` : '-'}
                              {record.address_in && <div className="truncate max-w-[150px]">{record.address_in}</div>}
                            </td>
                            <td className="p-4 text-center text-white font-mono">{record.timeOut || '--:--'}</td>
                             <td className="p-4 text-gray-300 text-xs">
                              {record.latitude_out && record.longitude_out ? `${record.latitude_out}, ${record.longitude_out}` : '-'}
                              {record.address_out && <div className="truncate max-w-[150px]">{record.address_out}</div>}
                            </td>
                            <td className="p-4 text-center">
                              <Button size="icon" variant="ghost" onClick={() => handleEdit(record)} className="text-blue-400 hover:text-blue-300 h-8 w-8">
                                <Edit className="w-4 h-4" />
                              </Button>
                               <Button size="icon" variant="ghost" onClick={() => handleDelete(record.id)} className="text-red-400 hover:text-red-300 h-8 w-8">
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </td>
                        </motion.tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </motion.div>
      </div>
    </>
  );
};

export default AttendanceReport;
