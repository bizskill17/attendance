import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { ShieldCheck, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useData } from '@/contexts/DataContext';
import { toast } from '@/components/ui/use-toast';

const AdminsSettings = () => {
  const { admins, refreshData } = useData();
  const [isAddAdminDialogOpen, setIsAddAdminDialogOpen] = useState(false);
  const [adminForm, setAdminForm] = useState({ username: '', password: '' });

  const handleAdminSubmit = (e) => {
    e.preventDefault();
    if (!adminForm.username.trim() || !adminForm.password.trim()) {
      toast({ title: "Missing Information", description: "Username and password are required.", variant: "destructive" });
      return;
    }

    const newAdmin = {
      id: `admin_${Date.now()}`,
      ...adminForm,
    };

    const updatedAdmins = [...admins, newAdmin];
    localStorage.setItem('coolzone_admins', JSON.stringify(updatedAdmins));
    refreshData();
    
    toast({ title: "Admin Added", description: `Admin ${adminForm.username} has been added.` });
    setIsAddAdminDialogOpen(false);
    setAdminForm({ username: '', password: '' });
  };

  const handleAdminDelete = (adminId) => {
    if (admins.length <= 1) {
      toast({ title: "Action Not Allowed", description: "You cannot delete the last admin.", variant: "destructive" });
      return;
    }

    const updatedAdmins = admins.filter(admin => admin.id !== adminId);
    localStorage.setItem('coolzone_admins', JSON.stringify(updatedAdmins));
    refreshData();
    toast({ title: "Admin Deleted", description: "Admin account has been removed." });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold text-white">Admin Management</h2>
        <Dialog open={isAddAdminDialogOpen} onOpenChange={setIsAddAdminDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={() => setAdminForm({ username: '', password: '' })} className="bg-blue-500 hover:bg-blue-600">
              <Plus className="w-4 h-4 mr-2" />
              Add Admin
            </Button>
          </DialogTrigger>
          <DialogContent className="glass-effect border-white/20">
            <DialogHeader>
              <DialogTitle className="text-white">Add New Admin</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleAdminSubmit} className="space-y-4">
              <div>
                <Label htmlFor="admin-username" className="text-gray-300">Username *</Label>
                <Input id="admin-username" value={adminForm.username} onChange={(e) => setAdminForm({...adminForm, username: e.target.value})} className="bg-white/10 border-white/20 text-white" required />
              </div>
              <div>
                <Label htmlFor="admin-password" className="text-gray-300">Password *</Label>
                <Input id="admin-password" type="password" value={adminForm.password} onChange={(e) => setAdminForm({...adminForm, password: e.target.value})} className="bg-white/10 border-white/20 text-white" required />
              </div>
              <div className="flex justify-end space-x-2 pt-4">
                <Button type="button" variant="outline" onClick={() => setIsAddAdminDialogOpen(false)}>Cancel</Button>
                <Button type="submit" className="bg-blue-500 hover:bg-blue-600">Add Admin</Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {admins.map((admin, index) => (
          <motion.div
            key={admin.id}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: index * 0.1 }}
            className="glass-effect p-6 card-hover"
          >
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center space-x-3">
                <div className="w-12 h-12 bg-gradient-to-r from-red-500 to-orange-500 rounded-lg flex items-center justify-center">
                  <ShieldCheck className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h3 className="font-semibold text-white">{admin.username}</h3>
                  <p className="text-sm text-gray-400">Administrator</p>
                </div>
              </div>
              <div className="flex space-x-1">
                <Button size="sm" variant="ghost" onClick={() => handleAdminDelete(admin.id)} className="text-red-400 hover:text-red-300">
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </motion.div>
        ))}
      </div>
      {admins.length === 0 && (
        <div className="text-center py-12">
          <ShieldCheck className="w-16 h-16 text-gray-400 mx-auto mb-4" />
          <h3 className="text-xl font-semibold text-gray-300 mb-2">No admins found</h3>
          <p className="text-gray-400">Add an admin account to get started.</p>
        </div>
      )}
    </div>
  );
};

export default AdminsSettings;
