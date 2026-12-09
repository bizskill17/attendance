import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Calendar, Plus, Edit, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useData } from '@/contexts/DataContext';
import { toast } from '@/components/ui/use-toast';
import { supabase } from '@/lib/customSupabaseClient';

const FestivalsSettings = () => {
  const { festivals, refreshData } = useData();
  const [isFestDialogOpen, setIsFestDialogOpen] = useState(false);
  const [editingFest, setEditingFest] = useState(null);
  const [festForm, setFestForm] = useState({ name: '', date: '', type: '' });

  const festivalTypes = ['National', 'Religious', 'Cultural', 'Company', 'Regional'];

  const resetFestForm = () => {
    setFestForm({ name: '', date: '', type: '' });
    setEditingFest(null);
  };

  const handleFestSubmit = async (e) => {
    e.preventDefault();
    if (!festForm.name.trim() || !festForm.date) {
      toast({ title: "Missing Information", description: "Festival name and date are required.", variant: "destructive" });
      return;
    }

    let error;
    if (editingFest) {
      const { error: updateError } = await supabase.from('coolzone_festivals').update(festForm).eq('id', editingFest.id);
      error = updateError;
    } else {
      const { error: insertError } = await supabase.from('coolzone_festivals').insert(festForm);
      error = insertError;
    }
    
    if (error) {
      toast({ title: `Error ${editingFest ? 'updating' : 'adding'} festival`, description: error.message, variant: 'destructive' });
    } else {
      toast({ title: `Festival ${editingFest ? 'Updated' : 'Added'}`, description: `${festForm.name} has been saved.` });
      refreshData();
      resetFestForm();
      setIsFestDialogOpen(false);
    }
  };

  const handleFestEdit = (fest) => {
    setFestForm({ name: fest.name, date: fest.date, type: fest.type || '' });
    setEditingFest(fest);
    setIsFestDialogOpen(true);
  };

  const handleFestDelete = async (festId) => {
    const { error } = await supabase.from('coolzone_festivals').delete().eq('id', festId);
    if(error){
      toast({ title: "Error Deleting Festival", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Festival Deleted", description: "Festival has been removed." });
      refreshData();
    }
  };
  
  const formatDateForDisplay = (dateString) => {
    if (!dateString) return '';
    const date = new Date(dateString);
    // Adjust for timezone offset
    const userTimezoneOffset = date.getTimezoneOffset() * 60000;
    const adjustedDate = new Date(date.getTime() + userTimezoneOffset);
    return adjustedDate.toLocaleDateString('en-GB'); // dd/mm/yyyy
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold text-white">Festivals & Holidays</h2>
        <Dialog open={isFestDialogOpen} onOpenChange={setIsFestDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={() => { resetFestForm(); setIsFestDialogOpen(true); }} className="bg-blue-500 hover:bg-blue-600">
              <Plus className="w-4 h-4 mr-2" />
              Add Festival
            </Button>
          </DialogTrigger>
          <DialogContent className="glass-effect border-white/20">
            <DialogHeader>
              <DialogTitle className="text-white">{editingFest ? 'Edit Festival' : 'Add New Festival'}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleFestSubmit} className="space-y-4">
              <div>
                <Label htmlFor="fest-name" className="text-gray-300">Festival Name *</Label>
                <Input id="fest-name" value={festForm.name} onChange={(e) => setFestForm({...festForm, name: e.target.value})} className="bg-white/10 border-white/20 text-white" required />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="fest-date" className="text-gray-300">Date *</Label>
                  <Input id="fest-date" type="date" value={festForm.date} onChange={(e) => setFestForm({...festForm, date: e.target.value})} className="bg-white/10 border-white/20 text-white" required />
                </div>
                <div>
                  <Label htmlFor="fest-type" className="text-gray-300">Type</Label>
                  <select id="fest-type" value={festForm.type} onChange={(e) => setFestForm({...festForm, type: e.target.value})} className="w-full h-10 px-3 py-2 bg-white/10 border border-white/20 rounded-md text-white">
                    <option value="">Select type</option>
                    {festivalTypes.map(type => (<option key={type} value={type} className="bg-slate-800">{type}</option>))}
                  </select>
                </div>
              </div>
              <div className="flex justify-end space-x-2 pt-4">
                <Button type="button" variant="outline" onClick={() => setIsFestDialogOpen(false)}>Cancel</Button>
                <Button type="submit" className="bg-blue-500 hover:bg-blue-600">{editingFest ? 'Update' : 'Add'} Festival</Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {festivals.map((fest, index) => (
          <motion.div
            key={fest.id}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: index * 0.1 }}
            className="glass-effect p-6 card-hover"
          >
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center space-x-3">
                <div className="w-12 h-12 bg-gradient-to-r from-purple-500 to-pink-500 rounded-lg flex items-center justify-center">
                  <Calendar className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h3 className="font-semibold text-white">{fest.name}</h3>
                  <p className="text-sm text-gray-400">{formatDateForDisplay(fest.date)}</p>
                  {fest.type && (<span className="inline-block mt-1 px-2 py-1 bg-purple-500/20 text-purple-400 text-xs rounded-full">{fest.type}</span>)}
                </div>
              </div>
              <div className="flex space-x-1">
                <Button size="sm" variant="ghost" onClick={() => handleFestEdit(fest)} className="text-blue-400 hover:text-blue-300"><Edit className="w-4 h-4" /></Button>
                <Button size="sm" variant="ghost" onClick={() => handleFestDelete(fest.id)} className="text-red-400 hover:text-red-300"><Trash2 className="w-4 h-4" /></Button>
              </div>
            </div>
          </motion.div>
        ))}
      </div>
      {festivals.length === 0 && (
        <div className="text-center py-12">
          <Calendar className="w-16 h-16 text-gray-400 mx-auto mb-4" />
          <h3 className="text-xl font-semibold text-gray-300 mb-2">No festivals found</h3>
          <p className="text-gray-400">Add your first festival or holiday to get started.</p>
        </div>
      )}
    </div>
  );
};

export default FestivalsSettings;
