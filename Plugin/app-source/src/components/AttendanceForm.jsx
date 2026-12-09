import React from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

const AttendanceForm = ({ formData, setFormData, users, onSubmit, onCancel, editingAttendance }) => {
  const attendanceStatuses = ['present', 'absent', 'late', 'leave', 'holiday'];
  const employeeUsers = users.filter(u => u.userType === 'Employee');

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label htmlFor="user" className="text-gray-300">User *</Label>
          <Select 
            value={formData.user_id} 
            onValueChange={(value) => setFormData({ ...formData, user_id: value })}
            disabled={editingAttendance}
          >
            <SelectTrigger className="bg-white/10 border-white/20 text-white">
              <SelectValue placeholder="Select user" />
            </SelectTrigger>
            <SelectContent className="bg-slate-800 border-white/20">
              {employeeUsers.map((user) => (
                <SelectItem key={user.id} value={user.id} className="text-white">
                  {user.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label htmlFor="date" className="text-gray-300">Date *</Label>
          <Input
            id="date"
            type="date"
            value={formData.date}
            onChange={(e) => setFormData({ ...formData, date: e.target.value })}
            className="bg-white/10 border-white/20 text-white"
            disabled={editingAttendance}
            required
          />
        </div>
      </div>

      <div>
        <Label htmlFor="status" className="text-gray-300">Status *</Label>
        <Select value={formData.status} onValueChange={(value) => setFormData({ ...formData, status: value })}>
          <SelectTrigger className="bg-white/10 border-white/20 text-white">
            <SelectValue placeholder="Select status" />
          </SelectTrigger>
          <SelectContent className="bg-slate-800 border-white/20">
            {attendanceStatuses.map((status) => (
              <SelectItem key={status} value={status} className="text-white">
                {status.charAt(0).toUpperCase() + status.slice(1)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label htmlFor="timeIn" className="text-gray-300">Time In</Label>
          <Input
            id="timeIn"
            type="time"
            value={formData.timeIn}
            onChange={(e) => setFormData({ ...formData, timeIn: e.target.value })}
            className="bg-white/10 border-white/20 text-white"
          />
        </div>
        <div>
          <Label htmlFor="timeOut" className="text-gray-300">Time Out</Label>
          <Input
            id="timeOut"
            type="time"
            value={formData.timeOut}
            onChange={(e) => setFormData({ ...formData, timeOut: e.target.value })}
            className="bg-white/10 border-white/20 text-white"
          />
        </div>
      </div>

      <div>
        <Label htmlFor="lateReason" className="text-gray-300">Late Reason</Label>
        <Textarea
          id="lateReason"
          value={formData.lateReason}
          onChange={(e) => setFormData({ ...formData, lateReason: e.target.value })}
          className="bg-white/10 border-white/20 text-white"
        />
      </div>

      <div>
        <Label htmlFor="earlyReason" className="text-gray-300">Early Departure Reason</Label>
        <Textarea
          id="earlyReason"
          value={formData.earlyReason}
          onChange={(e) => setFormData({ ...formData, earlyReason: e.target.value })}
          className="bg-white/10 border-white/20 text-white"
        />
      </div>

      <div className="flex justify-end space-x-2 pt-4">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" className="bg-blue-500 hover:bg-blue-600">
          {editingAttendance ? 'Update' : 'Save'} Attendance
        </Button>
      </div>
    </form>
  );
};

export default AttendanceForm;
