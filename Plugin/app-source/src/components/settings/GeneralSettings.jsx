import React, { useState, useEffect } from 'react';
import { useData } from '@/contexts/DataContext';
import { supabase } from '@/lib/customSupabaseClient';
import { toast } from '@/components/ui/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { motion } from 'framer-motion';
import { SlidersHorizontal } from 'lucide-react';
import { useAuth } from '@/contexts/SupabaseAuthContext';


const GeneralSettings = () => {
  const { settings, refreshData } = useData();
  const { user } = useAuth();
  const [thresholds, setThresholds] = useState({ late: 5, early: 5 });

  useEffect(() => {
    if (settings.thresholds) {
      setThresholds(settings.thresholds);
    }
  }, [settings]);

  const handleThresholdChange = (key, value) => {
    const numericValue = parseInt(value, 10);
    if (!isNaN(numericValue)) {
      setThresholds(prev => ({ ...prev, [key]: numericValue }));
    } else if (value === '') {
       setThresholds(prev => ({ ...prev, [key]: '' }));
    }
  };

  const handleSaveThresholds = async () => {
    if (thresholds.late === '' || thresholds.early === '') {
        toast({ title: "Invalid Input", description: "Threshold values cannot be empty.", variant: "destructive" });
        return;
    }
    const { data, error } = await supabase
      .from('coolzone_settings')
      .upsert({ key: 'thresholds', value: thresholds, user_id: user.id }, { onConflict: 'key' });

    if (error) {
      toast({ title: "Error Saving Settings", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Settings Saved", description: "Thresholds have been updated." });
      refreshData();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold text-white">General Settings</h2>
      </div>

      <motion.div 
        className="glass-effect p-6 card-hover"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center space-x-3">
            <div className="w-12 h-12 bg-gradient-to-r from-teal-500 to-cyan-500 rounded-lg flex items-center justify-center">
              <SlidersHorizontal className="w-6 h-6 text-white" />
            </div>
            <div>
              <h3 className="font-semibold text-white">Attendance Thresholds</h3>
              <p className="text-sm text-gray-400">Set grace periods for late arrivals and early departures (in minutes).</p>
            </div>
          </div>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-6">
          <div>
            <Label htmlFor="late-threshold" className="text-gray-300">Late Arrival Threshold</Label>
            <Input 
              id="late-threshold" 
              type="number" 
              value={thresholds.late}
              onChange={(e) => handleThresholdChange('late', e.target.value)}
              className="bg-white/10 border-white/20 text-white mt-1"
              placeholder="e.g., 5"
            />
          </div>
          <div>
            <Label htmlFor="early-threshold" className="text-gray-300">Early Departure Threshold</Label>
            <Input 
              id="early-threshold" 
              type="number"
              value={thresholds.early}
              onChange={(e) => handleThresholdChange('early', e.target.value)}
              className="bg-white/10 border-white/20 text-white mt-1"
              placeholder="e.g., 5"
            />
          </div>
        </div>
        <div className="flex justify-end mt-6">
          <Button onClick={handleSaveThresholds} className="bg-blue-500 hover:bg-blue-600">
            Save Thresholds
          </Button>
        </div>
      </motion.div>
    </div>
  );
};

export default GeneralSettings;
