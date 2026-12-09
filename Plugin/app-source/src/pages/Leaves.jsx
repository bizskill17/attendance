import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Helmet } from 'react-helmet';
import { Plus, Edit, Trash2, Calendar, User as UserIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { useData } from '@/contexts/DataContext';
import { toast } from '@/components/ui/use-toast';
import { supabase } from '@/lib/customSupabaseClient';

const Leaves = () => {
  const { users, leaves, refreshData } = useData();
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [editingLeave, setEditingLeave] = useState(null);

  const [formData, setFormData] = useState({
    user_id: '',
    startDate: '',
    endDate: '',
    type: '',
    reason: '',
    status: 'approved'
  });

  const leaveTypes = [
    'Sick Leave',
    'Casual Leave',
    'Annual Leave',
    'Maternity Leave',
    'Paternity Leave',
    'Emergency Leave',
    'Unpaid Leave'
  ];

  const resetForm = () => {
    setFormData({
      user_id: '',
      startDate: '',
      endDate: '',
      type: '',
      reason: '',
      status: 'approved'
    });
    setEditingLeave(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!formData.user_id || !formData.startDate || !formData.endDate || !formData.type) {
      toast({ title: "Missing Information", description: "Please fill in all required fields.", variant: "destructive" });
      return;
    }

    if (new Date(formData.startDate) > new Date(formData.endDate)) {
      toast({ title: "Invalid Date Range", description: "End date must be after start date.", variant: "destructive" });
      return;
    }

    let error;
    if (editingLeave) {
        const { error: updateError } = await supabase.from('coolzone_leaves').update(formData).eq('id', editingLeave.id);
        error = updateError;
    } else {
        const { error: insertError } = await supabase.from('coolzone_leaves').insert(formData);
        error = insertError;
    }

    if (error) {
        toast({ title: "Error Saving Leave", description: error.message, variant: "destructive" });
    } else {
        toast({ title: `Leave ${editingLeave ? 'Updated' : 'Added'}`, description: "Leave record has been saved." });
        refreshData();
        resetForm();
        setIsAddDialogOpen(false);
    }
  };

  const handleEdit = (leave) => {
    setFormData({
      user_id: leave.user_id,
      startDate: leave.startDate,
      endDate: leave.endDate,
      type: leave.type,
      reason: leave.reason,
      status: leave.status
    });
    setEditingLeave(leave);
    setIsAddDialogOpen(true);
  };

  const handleDelete = async (leaveId) => {
    const { error } = await supabase.from('coolzone_leaves').delete().eq('id', leaveId);
    if (error) {
        toast({ title: "Error Deleting Leave", description: error.message, variant: "destructive" });
    } else {
        toast({ title: "Leave Deleted", description: "Leave record has been removed." });
        refreshData();
    }
  };

  const getUserName = (userId) => {
    const user = users.find(e => e.id === userId);
    return user ? user.name : 'Unknown User';
  };

  const getUserEmail = (userId) => {
    const user = users.find(e => e.id === userId);
    return user ? user.email : '';
  };

  const calculateDays = (startDate, endDate) => {
    const start = new Date(startDate);
    const end = new Date(endDate);
    const diffTime = Math.abs(end - start);
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
    return diffDays;
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'approved': return 'bg-green-500/20 text-green-400 border-green-500/30';
      case 'pending': return 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30';
      case 'rejected': return 'bg-red-500/20 text-red-400 border-red-500/30';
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
        <title>Leaves - Cool Zone Attendance</title>
        <meta name="description" content="Manage user leave requests and records for Cool Zone with comprehensive tracking and approval system." />
        <meta property="og:title" content="Leaves - Cool Zone Attendance" />
        <meta property="og:description" content="Manage user leave requests and records for Cool Zone with comprehensive tracking and approval system." />
      </Helmet>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold gradient-text">Leaves Management</h1>
            <p className="text-gray-400 mt-2">Manage user leave requests and records</p>
          </div>
          <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
            <DialogTrigger asChild>
              <Button onClick={() => { resetForm(); setIsAddDialogOpen(true); }} className="bg-blue-500 hover:bg-blue-600">
                <Plus className="w-4 h-4 mr-2" />
                Add Leave
              </Button>
            </DialogTrigger>
            <DialogContent className="glass-effect border-white/20 max-w-lg">
              <DialogHeader>
                <DialogTitle className="text-white">{editingLeave ? 'Edit Leave' : 'Add New Leave'}</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <Label htmlFor="user" className="text-gray-300">User *</Label>
                  <Select value={formData.user_id} onValueChange={(value) => setFormData({...formData, user_id: value})}>
                    <SelectTrigger className="bg-white/10 border-white/20 text-white"><SelectValue placeholder="Select user" /></SelectTrigger>
                    <SelectContent className="bg-slate-800 border-white/20">
                      {users.map((usr) => (<SelectItem key={usr.id} value={usr.id} className="text-white">{usr.name} - {usr.email}</SelectItem>))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="startDate" className="text-gray-300">Start Date *</Label>
                    <Input id="startDate" type="date" value={formData.startDate} onChange={(e) => setFormData({...formData, startDate: e.target.value})} className="bg-white/10 border-white/20 text-white" required />
                  </div>
                  <div>
                    <Label htmlFor="endDate" className="text-gray-300">End Date *</Label>
                    <Input id="endDate" type="date" value={formData.endDate} onChange={(e) => setFormData({...formData, endDate: e.target.value})} className="bg-white/10 border-white/20 text-white" required />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="type" className="text-gray-300">Leave Type *</Label>
                    <Select value={formData.type} onValueChange={(value) => setFormData({...formData, type: value})}>
                      <SelectTrigger className="bg-white/10 border-white/20 text-white"><SelectValue placeholder="Select type" /></SelectTrigger>
                      <SelectContent className="bg-slate-800 border-white/20">
                        {leaveTypes.map((type) => (<SelectItem key={type} value={type} className="text-white">{type}</SelectItem>))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="status" className="text-gray-300">Status</Label>
                    <Select value={formData.status} onValueChange={(value) => setFormData({...formData, status: value})}>
                      <SelectTrigger className="bg-white/10 border-white/20 text-white"><SelectValue /></SelectTrigger>
                      <SelectContent className="bg-slate-800 border-white/20">
                        <SelectItem value="approved" className="text-white">Approved</SelectItem>
                        <SelectItem value="pending" className="text-white">Pending</SelectItem>
                        <SelectItem value="rejected" className="text-white">Rejected</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div>
                  <Label htmlFor="reason" className="text-gray-300">Reason</Label>
                  <Textarea id="reason" value={formData.reason} onChange={(e) => setFormData({...formData, reason: e.target.value})} placeholder="Enter reason for leave..." className="bg-white/10 border-white/20 text-white" />
                </div>
                <div className="flex justify-end space-x-2 pt-4">
                  <Button type="button" variant="outline" onClick={() => setIsAddDialogOpen(false)}>Cancel</Button>
                  <Button type="submit" className="bg-blue-500 hover:bg-blue-600">{editingLeave ? 'Update' : 'Add'} Leave</Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          {[
            { title: 'Total Leaves', value: leaves.length, color: 'from-blue-500 to-cyan-500', bgColor: 'bg-blue-500/20 border-blue-500/30' },
            { title: 'Approved', value: leaves.filter(l => l.status === 'approved').length, color: 'from-green-500 to-emerald-500', bgColor: 'bg-green-500/20 border-green-500/30' },
            { title: 'Pending', value: leaves.filter(l => l.status === 'pending').length, color: 'from-yellow-500 to-orange-500', bgColor: 'bg-yellow-500/20 border-yellow-500/30' },
            { title: 'Rejected', value: leaves.filter(l => l.status === 'rejected').length, color: 'from-red-500 to-pink-500', bgColor: 'bg-red-500/20 border-red-500/30' }
          ].map((stat, index) => (
            <motion.div key={stat.title} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: index * 0.1 }} className={`glass-effect p-6 card-hover ${stat.bgColor}`}>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-400 mb-1">{stat.title}</p>
                  <p className="text-2xl font-bold text-white">{stat.value}</p>
                </div>
                <div className={`p-3 rounded-lg bg-gradient-to-r ${stat.color}`}><Calendar className="w-6 h-6 text-white" /></div>
              </div>
            </motion.div>
          ))}
        </div>

        <div className="glass-effect overflow-hidden">
          <div className="p-6 border-b border-white/10"><h2 className="text-lg font-semibold text-white">Leave Records</h2></div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-white/5 border-b border-white/10">
                <tr>
                  <th className="text-left p-4 text-gray-300">User</th>
                  <th className="text-left p-4 text-gray-300">Type</th>
                  <th className="text-left p-4 text-gray-300">Start Date</th>
                  <th className="text-left p-4 text-gray-300">End Date</th>
                  <th className="text-center p-4 text-gray-300">Days</th>
                  <th className="text-center p-4 text-gray-300">Status</th>
                  <th className="text-left p-4 text-gray-300">Reason</th>
                  <th className="text-center p-4 text-gray-300">Actions</th>
                </tr>
              </thead>
              <tbody>
                {leaves.map((leave, index) => (
                  <motion.tr key={leave.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: index * 0.05 }} className="border-b border-white/5 hover:bg-white/5">
                    <td className="p-4">
                      <div className="flex items-center space-x-3">
                        <div className="w-8 h-8 bg-gradient-to-r from-blue-500 to-purple-500 rounded-full flex items-center justify-center"><UserIcon className="w-4 h-4 text-white" /></div>
                        <div>
                          <p className="text-white font-medium">{getUserName(leave.user_id)}</p>
                          <p className="text-gray-400 text-sm">{getUserEmail(leave.user_id)}</p>
                        </div>
                      </div>
                    </td>
                    <td className="p-4 text-gray-300">{leave.type}</td>
                    <td className="p-4 text-gray-300">{formatDate(leave.startDate)}</td>
                    <td className="p-4 text-gray-300">{formatDate(leave.endDate)}</td>
                    <td className="p-4 text-center text-white font-semibold">{calculateDays(leave.startDate, leave.endDate)}</td>
                    <td className="p-4"><div className="flex justify-center"><span className={`px-3 py-1 rounded-full text-xs font-medium border ${getStatusColor(leave.status)}`}>{leave.status.charAt(0).toUpperCase() + leave.status.slice(1)}</span></div></td>
                    <td className="p-4 text-gray-300 max-w-xs truncate">{leave.reason || 'No reason provided'}</td>
                    <td className="p-4">
                      <div className="flex justify-center space-x-1">
                        <Button size="sm" variant="ghost" onClick={() => handleEdit(leave)} className="text-blue-400 hover:text-blue-300"><Edit className="w-4 h-4" /></Button>
                        <Button size="sm" variant="ghost" onClick={() => handleDelete(leave.id)} className="text-red-400 hover:text-red-300"><Trash2 className="w-4 h-4" /></Button>
                      </div>
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {leaves.length === 0 && (
          <div className="text-center py-12">
            <Calendar className="w-16 h-16 text-gray-400 mx-auto mb-4" />
            <h3 className="text-xl font-semibold text-gray-300 mb-2">No leave records found</h3>
            <p className="text-gray-400">Add your first leave record to get started.</p>
          </div>
        )}
      </div>
    </>
  );
};

export default Leaves;
