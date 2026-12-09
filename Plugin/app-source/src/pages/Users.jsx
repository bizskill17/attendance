import React, { useState, useMemo } from 'react';
import { Helmet } from 'react-helmet';
import { Users as UsersIcon, Edit, Trash2, LogIn, LogOut } from 'lucide-react';
import { motion } from 'framer-motion';
import { useData } from '@/contexts/DataContext';
import UserFilters from '@/components/UserFilters';
import { useUserForm } from '@/contexts/UserFormContext';
import AddUserButton from '@/components/AddUserButton';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/use-toast';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { supabase } from '@/lib/customSupabaseClient';

const ReasonDialog = ({ open, onOpenChange, onSubmit, title }) => {
  const [reason, setReason] = useState('');

  const handleSubmit = () => {
    onSubmit(reason);
    setReason('');
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="glass-effect border-white/20">
        <DialogHeader>
          <DialogTitle className="text-white">{title}</DialogTitle>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="reason" className="text-gray-300">Reason</Label>
          <Input
            id="reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="bg-white/10 border-white/20 text-white"
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={handleSubmit} className="bg-blue-500 hover:bg-blue-600">Submit</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

const Users = () => {
  const { users, departments, designations, attendance, loading, refreshData } = useData();
  const { handleEdit, handleDelete } = useUserForm();

  const [searchTerm, setSearchTerm] = useState('');
  const [filterDepartment, setFilterDepartment] = useState('');
  const [reasonState, setReasonState] = useState({ open: false, title: null, callback: null });

  const safeLowerCase = (str) => (str || '').toLowerCase();
  
  const todayStr = new Date().toISOString().split('T')[0];

  const filteredUsers = useMemo(() => {
    if (!users) return [];
    return users.filter(user => {
      const matchesSearch = safeLowerCase(user.name).includes(safeLowerCase(searchTerm)) ||
                           safeLowerCase(user.email).includes(safeLowerCase(searchTerm));
      const matchesDepartment = !filterDepartment || user.department_id === filterDepartment;
      return matchesSearch && matchesDepartment;
    });
  }, [users, searchTerm, filterDepartment]);


  const getDepartmentName = (departmentId) => {
    if (!departments) return 'Unknown';
    const dept = departments.find(d => d.id === departmentId);
    return dept ? dept.name : 'Unknown';
  };

  const getDesignationName = (designationId) => {
    if (!designations) return 'Unknown';
    const desig = designations.find(d => d.id === designationId);
    return desig ? desig.name : 'Unknown';
  };

  const getTodaysAttendance = (userId) => {
    return attendance.find(a => a.user_id === userId && a.date === todayStr);
  };
  
  const handlePunch = (userId, type) => {
    const user = users.find(u => u.id === userId);
    if (!user) return;

    const now = new Date();
    const timeStr = now.toTimeString().slice(0, 5);
    const dateStr = now.toISOString().split('T')[0];
    
    const processPunch = async (reason = null) => {
      let { data: userAttendanceToday, error: fetchError } = await supabase
        .from('coolzone_attendance')
        .select('*')
        .eq('user_id', userId)
        .eq('date', dateStr)
        .single();
      
      if(fetchError && fetchError.code !== 'PGRST116') { // Ignore "no rows found" error
         toast({ title: "Error fetching attendance", description: fetchError.message, variant: "destructive"});
         return;
      }

      if (type === 'in') {
        if (userAttendanceToday) {
          toast({ title: "Already Punched In", description: `${user.name} has already punched in today.`, variant: "destructive"});
          return;
        }
        const { error } = await supabase.from('coolzone_attendance').insert({
          user_id: userId,
          date: dateStr,
          status: reason ? 'late' : 'present',
          timeIn: timeStr,
          lateReason: reason,
        });

        if (error) {
          toast({ title: "Punch In Failed", description: error.message, variant: "destructive"});
        } else {
          toast({ title: "Punched In!", description: `${user.name} has successfully punched in.` });
          refreshData();
        }

      } else if (type === 'out') {
        if (!userAttendanceToday || !userAttendanceToday.timeIn) {
          toast({ title: "Not Punched In", description: `${user.name} must punch in before punching out.`, variant: "destructive"});
          return;
        }
        if (userAttendanceToday.timeOut) {
          toast({ title: "Already Punched Out", description: `${user.name} has already punched out today.`, variant: "destructive"});
          return;
        }

        const { error } = await supabase.from('coolzone_attendance').update({
          timeOut: timeStr,
          earlyReason: reason,
        }).eq('id', userAttendanceToday.id);

        if(error) {
          toast({ title: "Punch Out Failed", description: error.message, variant: "destructive"});
        } else {
          toast({ title: "Punched Out!", description: `${user.name} has successfully punched out.` });
          refreshData();
        }
      }
      
      setReasonState({ open: false, type: null, userId: null, callback: null });
    };

    if (user.userType === 'Employee' && type === 'in' && user.in_time && timeStr > user.in_time) {
      setReasonState({ open: true, title: 'Reason for Late Arrival', callback: processPunch });
    } else if (user.userType === 'Employee' && type === 'out' && user.out_time && timeStr < user.out_time) {
      setReasonState({ open: true, title: 'Reason for Early Departure', callback: processPunch });
    } else {
      processPunch();
    }
  };


  if (loading) {
    return (
        <div className="flex justify-center items-center h-full">
            <div className="text-white text-xl">Loading</div>
        </div>
    );
  }

  return (
    <>
      <Helmet>
        <title>Users - Cool Zone Attendance</title>
        <meta name="description" content="View and manage Cool Zone users with comprehensive profiles, departments, and salary information." />
        <meta property="og:title" content="Users - Cool Zone Attendance" />
        <meta property="og:description" content="View and manage Cool Zone users with comprehensive profiles, departments, and salary information." />
      </Helmet>
      <div className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold gradient-text">Users</h1>
            <p className="text-gray-400 mt-2">View, manage, and mark attendance for users</p>
          </div>
          <AddUserButton />
        </div>

        <UserFilters
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
          filterDepartment={filterDepartment}
          setFilterDepartment={setFilterDepartment}
          departments={departments}
        />

        <div className="glass-effect overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-white/5 border-b border-white/10">
                <tr>
                  <th className="text-left p-4 text-gray-300">User</th>
                  <th className="text-left p-4 text-gray-300">Contact</th>
                  <th className="text-left p-4 text-gray-300">Role</th>
                  <th className="text-center p-4 text-gray-300">Shift Time</th>
                  <th className="text-center p-4 text-gray-300">Attendance</th>
                  <th className="text-center p-4 text-gray-300">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((user, index) => {
                  const userAttendance = getTodaysAttendance(user.id);
                  const hasPunchedIn = !!userAttendance?.timeIn;
                  const hasPunchedOut = !!userAttendance?.timeOut;

                  return (
                  <motion.tr
                    key={user.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3, delay: index * 0.05 }}
                    className="border-b border-white/5 hover:bg-white/5"
                  >
                    <td className="p-4">
                      <div className="flex items-center space-x-3">
                        <div className="w-10 h-10 bg-gradient-to-r from-blue-500 to-purple-500 rounded-full flex items-center justify-center">
                          <span className="text-white text-base font-semibold">{user.name.charAt(0).toUpperCase()}</span>
                        </div>
                        <div>
                          <p className="text-white font-medium">{user.name}</p>
                          <p className="text-gray-400 text-sm">{getDesignationName(user.designation_id)}</p>
                        </div>
                      </div>
                    </td>
                    <td className="p-4">
                       <p className="text-white font-medium">{user.email}</p>
                       <p className="text-gray-400 text-sm">{user.phone}</p>
                    </td>
                    <td className="p-4">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium border ${user.userType === 'Admin' ? 'border-yellow-400/30 bg-yellow-500/20 text-yellow-400' : 'border-blue-400/30 bg-blue-500/20 text-blue-400'}`}>
                        {user.userType}
                      </span>
                    </td>
                    <td className="p-4 text-center text-white font-mono">
                      {user.in_time && user.out_time ? `${user.in_time.slice(0,5)} - ${user.out_time.slice(0,5)}` : 'N/A'}
                    </td>
                    <td className="p-4 text-center">
                      <div className="flex justify-center items-center space-x-2">
                        <Button 
                          size="sm" 
                          variant="outline" 
                          className="text-green-400 border-green-400/50 hover:bg-green-500/20 hover:text-green-300 disabled:opacity-50"
                          onClick={() => handlePunch(user.id, 'in')}
                          disabled={hasPunchedIn}
                        >
                          <LogIn className="w-4 h-4 mr-2" />
                          In
                        </Button>
                        <Button 
                          size="sm" 
                          variant="outline" 
                          className="text-red-400 border-red-400/50 hover:bg-red-500/20 hover:text-red-300 disabled:opacity-50"
                          onClick={() => handlePunch(user.id, 'out')}
                          disabled={!hasPunchedIn || hasPunchedOut}
                        >
                          <LogOut className="w-4 h-4 mr-2" />
                          Out
                        </Button>
                      </div>
                       {userAttendance && (
                          <div className="text-xs text-gray-400 mt-2">
                            {userAttendance.timeIn?.slice(0,5)} {userAttendance.timeOut ? `- ${userAttendance.timeOut.slice(0,5)}` : ''}
                          </div>
                        )}
                    </td>
                    <td className="p-4 text-center">
                      <div className="flex justify-center space-x-1">
                        <Button size="icon" variant="ghost" onClick={() => handleEdit(user)} className="text-blue-400 hover:text-blue-300"><Edit className="w-4 h-4" /></Button>
                        <Button size="icon" variant="ghost" onClick={() => handleDelete(user.id)} className="text-red-400 hover:text-red-300"><Trash2 className="w-4 h-4" /></Button>
                      </div>
                    </td>
                  </motion.tr>
                )})}
              </tbody>
            </table>
          </div>
        </div>

        {filteredUsers.length === 0 && (
          <div className="text-center py-12">
            <UsersIcon className="w-16 h-16 text-gray-400 mx-auto mb-4" />
            <h3 className="text-xl font-semibold text-gray-300 mb-2">No users found</h3>
            <p className="text-gray-400">
              {searchTerm || filterDepartment ? 'Try adjusting your search or filter criteria.' : 'Add your first user to get started!'}
            </p>
          </div>
        )}
      </div>
      <ReasonDialog 
        open={reasonState.open}
        onOpenChange={(isOpen) => setReasonState({ ...reasonState, open: isOpen })}
        onSubmit={reasonState.callback}
        title={reasonState.title}
      />
    </>
  );
};

export default Users;

