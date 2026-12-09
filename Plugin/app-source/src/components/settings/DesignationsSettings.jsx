import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Briefcase, Plus, Edit, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useData } from '@/contexts/DataContext';
import { toast } from '@/components/ui/use-toast';
import { supabase } from '@/lib/customSupabaseClient';

const DesignationsSettings = () => {
  const { designations, refreshData } = useData();
  const [isDesigDialogOpen, setIsDesigDialogOpen] = useState(false);
  const [editingDesig, setEditingDesig] = useState(null);
  const [desigForm, setDesigForm] = useState({ name: '', level: '' });

  const designationLevels = ['Junior', 'Senior', 'Lead', 'Management', 'Executive', 'Director'];

  const resetDesigForm = () => {
    setDesigForm({ name: '', level: '' });
    setEditingDesig(null);
  };

  const handleDesigSubmit = async (e) => {
    e.preventDefault();
    if (!desigForm.name.trim()) {
      toast({ title: "Missing Information", description: "Designation name is required.", variant: "destructive" });
      return;
    }

    let error;
    if (editingDesig) {
      const { error: updateError } = await supabase.from('coolzone_designations').update({ name: desigForm.name, level: desigForm.level }).eq('id', editingDesig.id);
      error = updateError;
    } else {
      const { error: insertError } = await supabase.from('coolzone_designations').insert({ name: desigForm.name, level: desigForm.level });
      error = insertError;
    }
    
    if (error) {
      toast({ title: `Error ${editingDesig ? 'updating' : 'adding'} designation`, description: error.message, variant: 'destructive' });
    } else {
      toast({ title: `Designation ${editingDesig ? 'Updated' : 'Added'}`, description: `${desigForm.name} has been saved.` });
      refreshData();
      resetDesigForm();
      setIsDesigDialogOpen(false);
    }
  };

  const handleDesigEdit = (desig) => {
    setDesigForm({ name: desig.name, level: desig.level || '' });
    setEditingDesig(desig);
    setIsDesigDialogOpen(true);
  };

  const handleDesigDelete = async (desigId) => {
    const { error } = await supabase.from('coolzone_designations').delete().eq('id', desigId);
    if(error){
      toast({ title: "Error Deleting Designation", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Designation Deleted", description: "Designation has been removed." });
      refreshData();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold text-white">Designations</h2>
        <Dialog open={isDesigDialogOpen} onOpenChange={setIsDesigDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={() => { resetDesigForm(); setIsDesigDialogOpen(true); }} className="bg-blue-500 hover:bg-blue-600">
              <Plus className="w-4 h-4 mr-2" />
              Add Designation
            </Button>
          </DialogTrigger>
          <DialogContent className="glass-effect border-white/20">
            <DialogHeader>
              <DialogTitle className="text-white">{editingDesig ? 'Edit Designation' : 'Add New Designation'}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleDesigSubmit} className="space-y-4">
              <div>
                <Label htmlFor="desig-name" className="text-gray-300">Designation Name *</Label>
                <Input id="desig-name" value={desigForm.name} onChange={(e) => setDesigForm({...desigForm, name: e.target.value})} className="bg-white/10 border-white/20 text-white" required />
              </div>
              <div>
                <Label htmlFor="desig-level" className="text-gray-300">Level</Label>
                <select id="desig-level" value={desigForm.level} onChange={(e) => setDesigForm({...desigForm, level: e.target.value})} className="w-full h-10 px-3 py-2 bg-white/10 border border-white/20 rounded-md text-white">
                  <option value="">Select level</option>
                  {designationLevels.map(level => (<option key={level} value={level} className="bg-slate-800">{level}</option>))}
                </select>
              </div>
              <div className="flex justify-end space-x-2 pt-4">
                <Button type="button" variant="outline" onClick={() => setIsDesigDialogOpen(false)}>Cancel</Button>
                <Button type="submit" className="bg-blue-500 hover:bg-blue-600">{editingDesig ? 'Update' : 'Add'} Designation</Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {designations.map((desig, index) => (
          <motion.div
            key={desig.id}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: index * 0.1 }}
            className="glass-effect p-6 card-hover"
          >
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center space-x-3">
                <div className="w-12 h-12 bg-gradient-to-r from-green-500 to-teal-500 rounded-lg flex items-center justify-center">
                  <Briefcase className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h3 className="font-semibold text-white">{desig.name}</h3>
                  <p className="text-sm text-gray-400">{desig.level || 'No level specified'}</p>
                </div>
              </div>
              <div className="flex space-x-1">
                <Button size="sm" variant="ghost" onClick={() => handleDesigEdit(desig)} className="text-blue-400 hover:text-blue-300"><Edit className="w-4 h-4" /></Button>
                <Button size="sm" variant="ghost" onClick={() => handleDesigDelete(desig.id)} className="text-red-400 hover:text-red-300"><Trash2 className="w-4 h-4" /></Button>
              </div>
            </div>
          </motion.div>
        ))}
      </div>
      {designations.length === 0 && (
        <div className="text-center py-12">
          <Briefcase className="w-16 h-16 text-gray-400 mx-auto mb-4" />
          <h3 className="text-xl font-semibold text-gray-300 mb-2">No designations found</h3>
          <p className="text-gray-400">Add your first designation to get started.</p>
        </div>
      )}
    </div>
  );
};

export default DesignationsSettings;
