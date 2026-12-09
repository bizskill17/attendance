import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Building, Plus, Edit, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useData } from '@/contexts/DataContext';
import { toast } from '@/components/ui/use-toast';
import { supabase } from '@/lib/customSupabaseClient';

const DepartmentsSettings = () => {
  const { departments, refreshData } = useData();
  const [isDeptDialogOpen, setIsDeptDialogOpen] = useState(false);
  const [editingDept, setEditingDept] = useState(null);
  const [deptForm, setDeptForm] = useState({ name: '', description: '' });

  const resetDeptForm = () => {
    setDeptForm({ name: '', description: '' });
    setEditingDept(null);
  };

  const handleDeptSubmit = async (e) => {
    e.preventDefault();
    if (!deptForm.name.trim()) {
      toast({ title: "Missing Information", description: "Department name is required.", variant: "destructive" });
      return;
    }

    let error;
    if (editingDept) {
      const { error: updateError } = await supabase.from('coolzone_departments').update({ name: deptForm.name, description: deptForm.description }).eq('id', editingDept.id);
      error = updateError;
    } else {
      const { error: insertError } = await supabase.from('coolzone_departments').insert({ name: deptForm.name, description: deptForm.description });
      error = insertError;
    }
    
    if (error) {
      toast({ title: `Error ${editingDept ? 'updating' : 'adding'} department`, description: error.message, variant: 'destructive' });
    } else {
      toast({ title: `Department ${editingDept ? 'Updated' : 'Added'}`, description: `${deptForm.name} has been saved.` });
      refreshData();
      resetDeptForm();
      setIsDeptDialogOpen(false);
    }
  };

  const handleDeptEdit = (dept) => {
    setDeptForm({ name: dept.name, description: dept.description || '' });
    setEditingDept(dept);
    setIsDeptDialogOpen(true);
  };

  const handleDeptDelete = async (deptId) => {
    const { error } = await supabase.from('coolzone_departments').delete().eq('id', deptId);
    if(error){
      toast({ title: "Error Deleting Department", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Department Deleted", description: "Department has been removed." });
      refreshData();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold text-white">Departments</h2>
        <Dialog open={isDeptDialogOpen} onOpenChange={setIsDeptDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={() => { resetDeptForm(); setIsDeptDialogOpen(true); }} className="bg-blue-500 hover:bg-blue-600">
              <Plus className="w-4 h-4 mr-2" />
              Add Department
            </Button>
          </DialogTrigger>
          <DialogContent className="glass-effect border-white/20">
            <DialogHeader>
              <DialogTitle className="text-white">{editingDept ? 'Edit Department' : 'Add New Department'}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleDeptSubmit} className="space-y-4">
              <div>
                <Label htmlFor="dept-name" className="text-gray-300">Department Name *</Label>
                <Input id="dept-name" value={deptForm.name} onChange={(e) => setDeptForm({...deptForm, name: e.target.value})} className="bg-white/10 border-white/20 text-white" required />
              </div>
              <div>
                <Label htmlFor="dept-desc" className="text-gray-300">Description</Label>
                <Textarea id="dept-desc" value={deptForm.description} onChange={(e) => setDeptForm({...deptForm, description: e.target.value})} className="bg-white/10 border-white/20 text-white" placeholder="Enter department description..." />
              </div>
              <div className="flex justify-end space-x-2 pt-4">
                <Button type="button" variant="outline" onClick={() => setIsDeptDialogOpen(false)}>Cancel</Button>
                <Button type="submit" className="bg-blue-500 hover:bg-blue-600">{editingDept ? 'Update' : 'Add'} Department</Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {departments.map((dept, index) => (
          <motion.div
            key={dept.id}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: index * 0.1 }}
            className="glass-effect p-6 card-hover"
          >
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center space-x-3">
                <div className="w-12 h-12 bg-gradient-to-r from-blue-500 to-purple-500 rounded-lg flex items-center justify-center">
                  <Building className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h3 className="font-semibold text-white">{dept.name}</h3>
                  <p className="text-sm text-gray-400">{dept.description || 'No description'}</p>
                </div>
              </div>
              <div className="flex space-x-1">
                <Button size="sm" variant="ghost" onClick={() => handleDeptEdit(dept)} className="text-blue-400 hover:text-blue-300"><Edit className="w-4 h-4" /></Button>
                <Button size="sm" variant="ghost" onClick={() => handleDeptDelete(dept.id)} className="text-red-400 hover:text-red-300"><Trash2 className="w-4 h-4" /></Button>
              </div>
            </div>
          </motion.div>
        ))}
      </div>
      {departments.length === 0 && (
        <div className="text-center py-12">
          <Building className="w-16 h-16 text-gray-400 mx-auto mb-4" />
          <h3 className="text-xl font-semibold text-gray-300 mb-2">No departments found</h3>
          <p className="text-gray-400">Add your first department to get started.</p>
        </div>
      )}
    </div>
  );
};

export default DepartmentsSettings;
