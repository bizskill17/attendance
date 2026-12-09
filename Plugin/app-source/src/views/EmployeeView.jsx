import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Helmet } from 'react-helmet';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { supabase } from '@/lib/customSupabaseClient';
import { toast } from '@/components/ui/use-toast';
import { LogIn, LogOut, CheckCircle, Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import Layout from '@/components/Layout';
import { useData } from '@/contexts/DataContext';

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

const EmployeeView = () => {
  const { appUser } = useAuth();
  const { settings, refreshData } = useData();
  const [attendance, setAttendance] = useState(null);
  const [loading, setLoading] = useState(true);
  const [punching, setPunching] = useState(false);
  const [reasonState, setReasonState] = useState({ open: false, title: null, callback: null });

  const todayStr = new Date().toISOString().split('T')[0];

  const fetchAttendance = useCallback(async () => {
    if (!appUser) return;
    setLoading(true);
    const { data, error } = await supabase
      .from('coolzone_attendance')
      .select('*')
      .eq('user_id', appUser.id)
      .eq('date', todayStr)
      .single();

    if (error && error.code !== 'PGRST116') {
      toast({ title: 'Error', description: 'Could not fetch attendance.', variant: 'destructive' });
    } else {
      setAttendance(data);
    }
    setLoading(false);
  }, [appUser, todayStr]);

  useEffect(() => {
    fetchAttendance();
  }, [fetchAttendance]);

  const hasPunchedIn = !!attendance?.timeIn;
  const hasPunchedOut = !!attendance?.timeOut;
  
  const thresholds = useMemo(() => settings?.thresholds || { late: 5, early: 5 }, [settings]);

  const getAddress = async (latitude, longitude) => {
    try {
      const { data, error } = await supabase.functions.invoke('get-address-from-coords', {
        body: JSON.stringify({ latitude, longitude }),
      });

      if (error) throw error;
      return data.address;
    } catch (error) {
      console.error('Error fetching address:', error.message);
      return 'Could not fetch address';
    }
  };
  
  
/** 
  const handlePunch = (type) => {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        processPunchWithLocation(type, { latitude, longitude });
      },
      (error) => {
        console.error("Geolocation error:", error);
        toast({ title: "Location Error", description: "Could not get your location. Please enable location services.", variant: "destructive" });
        if (error.code === 1) { // PERMISSION_DENIED
           toast({ title: "Location Permission Denied", description: "Please allow location access in your browser settings to punch in.", variant: "destructive", duration: 10000 });
        }
      }
    );
  };
  */

  const handlePunch = (type) => {
    setPunching(true); // Start loading immediately
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        processPunchWithLocation(type, { latitude, longitude });
      },
      (error) => {
        setPunching(false);
        console.error("Geolocation error:", error);
        let msg = "Could not get your location. Please enable location services.";
        if (error.code === 1) msg = "Location permission denied. Please enable it in Safari Settings.";
        if (error.code === 3) msg = "Location request timed out. Please try again.";

        toast({ title: "Location Error", description: msg, variant: "destructive", duration: 6000 });
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 } // Critical for iOS
    );
  };


  const processPunchWithLocation = (type, location) => {
    const now = new Date();
    const timeStr = now.toTimeString().slice(0, 5);

    const processPunch = async (reason = null) => {
      setPunching(true);
      const address = await getAddress(location.latitude, location.longitude);

      if (type === 'in') {
        const dataToSave = {
          user_id: appUser.id,
          date: todayStr,
          status: reason ? 'late' : 'present',
          timeIn: timeStr,
          lateReason: reason,
          latitude_in: location.latitude,
          longitude_in: location.longitude,
          address_in: address,
        };

        const { error } = await supabase.from('coolzone_attendance').insert(dataToSave);
        if (error) {
          toast({ title: "Punch In Failed", description: error.message, variant: "destructive"});
        } else {
          toast({ title: "Punched In!", description: `Welcome, ${appUser.name}!` });
          fetchAttendance();
          refreshData();
        }

      } else if (type === 'out') {
        const dataToSave = {
          timeOut: timeStr,
          earlyReason: reason,
          latitude_out: location.latitude,
          longitude_out: location.longitude,
          address_out: address,
        };

        const { error } = await supabase.from('coolzone_attendance').update(dataToSave).eq('id', attendance.id);
        if(error) {
          toast({ title: "Punch Out Failed", description: error.message, variant: "destructive"});
        } else {
          toast({ title: "Punched Out!", description: `Have a great day, ${appUser.name}!` });
          fetchAttendance();
          refreshData();
        }
      }
      setPunching(false);
      setReasonState({ open: false, title: null, callback: null });
    };

    const isLate = () => {
      if (!appUser.in_time) return false;
      const [inHour, inMinute] = appUser.in_time.split(':').map(Number);
      const inTimeToday = new Date();
      inTimeToday.setHours(inHour, inMinute, 0, 0);
      const gracePeriod = (thresholds.late || 0) * 60 * 1000;
      return now > new Date(inTimeToday.getTime() + gracePeriod);
    };

    const isEarly = () => {
        if (!appUser.out_time) return false;
        const [outHour, outMinute] = appUser.out_time.split(':').map(Number);
        const outTimeToday = new Date();
        outTimeToday.setHours(outHour, outMinute, 0, 0);
        const gracePeriod = (thresholds.early || 0) * 60 * 1000;
        return now < new Date(outTimeToday.getTime() - gracePeriod);
    };

    if (type === 'in' && isLate()) {
      setReasonState({ open: true, title: 'Reason for Late Arrival', callback: processPunch });
    } else if (type === 'out' && isEarly()) {
      setReasonState({ open: true, title: 'Reason for Early Departure', callback: processPunch });
    } else {
      processPunch();
    }
  };


  if (loading) {
    return <div className="flex justify-center items-center h-screen bg-slate-900"><Loader2 className="w-12 h-12 text-white animate-spin" /></div>;
  }
  
  return (
    <Layout>
      <Helmet>
        <title>My Attendance - Attendance</title>
      </Helmet>
      <div className="flex flex-col items-center justify-center pt-20">
        <motion.div 
          className="glass-effect p-8 w-full max-w-lg text-center"
          initial={{ opacity: 0, y: 50 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <div className="w-24 h-24 bg-gradient-to-r from-blue-500 to-purple-500 rounded-full flex items-center justify-center mx-auto mb-4">
              <span className="text-white text-4xl font-bold">{appUser.name.charAt(0).toUpperCase()}</span>
          </div>
          <h1 className="text-3xl font-bold gradient-text">Welcome, {appUser.name}</h1>
          <p className="text-gray-300 mt-2">Ready to mark your attendance for today?</p>
          <p className="text-gray-400 font-mono mt-1">{new Date().toDateString()}</p>

          <div className="mt-8 space-y-4">
            {hasPunchedIn && hasPunchedOut ? (
              <motion.div
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                className="flex flex-col items-center text-green-400"
              >
                <CheckCircle className="w-16 h-16" />
                <p className="text-xl font-semibold mt-4">You have marked your in and out attendance for today.</p>
                <div className="font-mono mt-2 text-white">In: {attendance.timeIn?.slice(0,5)} | Out: {attendance.timeOut?.slice(0,5)}</div>
              </motion.div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Button 
                  size="lg" 
                  className="h-24 text-2xl" 
                  variant="outline"
                  onClick={() => handlePunch('in')}
                  disabled={hasPunchedIn || punching}
                >
                  {punching ? <Loader2 className="animate-spin w-8 h-8"/> : <><LogIn className="w-8 h-8 mr-4"/> Punch In</>}
                </Button>
                <Button 
                  size="lg" 
                  className="h-24 text-2xl"
                  variant="outline"
                  onClick={() => handlePunch('out')}
                  disabled={!hasPunchedIn || hasPunchedOut || punching}
                >
                  {punching ? <Loader2 className="animate-spin w-8 h-8"/> : <><LogOut className="w-8 h-8 mr-4"/> Punch Out</>}
                </Button>
              </div>
            )}
          </div>
          {hasPunchedIn && !hasPunchedOut && (
            <p className="text-blue-300 mt-6 text-sm">You punched in at {attendance.timeIn.slice(0,5)}. Don't forget to punch out!</p>
          )}

        </motion.div>
      </div>
      <ReasonDialog 
        open={reasonState.open}
        onOpenChange={(isOpen) => setReasonState({ ...reasonState, open: isOpen })}
        onSubmit={reasonState.callback}
        title={reasonState.title}
      />
    </Layout>
  );
};

export default EmployeeView;
