import React from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const UserForm = ({ 
  formData, 
  setFormData, 
  departments, 
  designations, 
  newDepartment, 
  setNewDepartment, 
  newDesignation, 
  setNewDesignation, 
  addNewDepartment, 
  addNewDesignation, 
  onSubmit, 
  onCancel, 
  editingUser 
}) => {
  const isEmployee = formData.userType === 'Employee';

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label htmlFor="name" className="text-gray-300">Full Name *</Label>
          <Input
            id="name"
            value={formData.name}
            onChange={(e) => setFormData({...formData, name: e.target.value})}
            className="bg-white/10 border-white/20 text-white"
            required
          />
        </div>
        <div>
          <Label htmlFor="email" className="text-gray-300">Email *</Label>
          <Input
            id="email"
            type="email"
            value={formData.email}
            onChange={(e) => setFormData({...formData, email: e.target.value})}
            className="bg-white/10 border-white/20 text-white"
            required
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label htmlFor="userType" className="text-gray-300">User Type *</Label>
          <Select value={formData.userType} onValueChange={(value) => setFormData({...formData, userType: value})}>
            <SelectTrigger className="bg-white/10 border-white/20 text-white">
              <SelectValue placeholder="Select user type" />
            </SelectTrigger>
            <SelectContent className="bg-slate-800 border-white/20">
              <SelectItem value="Employee" className="text-white">Employee</SelectItem>
              <SelectItem value="Admin" className="text-white">Admin</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label htmlFor="salary" className="text-gray-300">Salary</Label>
          <Input
            id="salary"
            type="number"
            value={formData.salary}
            onChange={(e) => setFormData({...formData, salary: e.target.value})}
            className="bg-white/10 border-white/20 text-white"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label htmlFor="department" className="text-gray-300">Department *</Label>
          <div className="flex space-x-2">
            <Select value={formData.department_id} onValueChange={(value) => setFormData({...formData, department_id: value})}>
              <SelectTrigger className="bg-white/10 border-white/20 text-white">
                <SelectValue placeholder="Select department" />
              </SelectTrigger>
              <SelectContent className="bg-slate-800 border-white/20">
                {departments && departments.map((dept) => (
                  <SelectItem key={dept.id} value={dept.id} className="text-white">
                    {dept.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex mt-2 space-x-2">
            <Input
              placeholder="New department"
              value={newDepartment}
              onChange={(e) => setNewDepartment(e.target.value)}
              className="bg-white/10 border-white/20 text-white text-sm"
            />
            <Button type="button" onClick={addNewDepartment} size="sm" variant="outline">
              Add
            </Button>
          </div>
        </div>
        <div>
          <Label htmlFor="designation" className="text-gray-300">Designation *</Label>
          <div className="flex space-x-2">
            <Select value={formData.designation_id} onValueChange={(value) => setFormData({...formData, designation_id: value})}>
              <SelectTrigger className="bg-white/10 border-white/20 text-white">
                <SelectValue placeholder="Select designation" />
              </SelectTrigger>
              <SelectContent className="bg-slate-800 border-white/20">
                {designations && designations.map((desig) => (
                  <SelectItem key={desig.id} value={desig.id} className="text-white">
                    {desig.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex mt-2 space-x-2">
            <Input
              placeholder="New designation"
              value={newDesignation}
              onChange={(e) => setNewDesignation(e.target.value)}
              className="bg-white/10 border-white/20 text-white text-sm"
            />
            <Button type="button" onClick={addNewDesignation} size="sm" variant="outline">
              Add
            </Button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label htmlFor="inTime" className="text-gray-300">In Time {isEmployee && '*'}</Label>
          <Input
            id="inTime"
            type="time"
            value={formData.in_time}
            onChange={(e) => setFormData({...formData, in_time: e.target.value})}
            className="bg-white/10 border-white/20 text-white"
            required={isEmployee}
          />
        </div>
        <div>
          <Label htmlFor="outTime" className="text-gray-300">Out Time {isEmployee && '*'}</Label>
          <Input
            id="outTime"
            type="time"
            value={formData.out_time}
            onChange={(e) => setFormData({...formData, out_time: e.target.value})}
            className="bg-white/10 border-white/20 text-white"
            required={isEmployee}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label htmlFor="phone" className="text-gray-300">Phone</Label>
          <Input
            id="phone"
            value={formData.phone}
            onChange={(e) => setFormData({...formData, phone: e.target.value})}
            className="bg-white/10 border-white/20 text-white"
          />
        </div>
        <div>
          <Label htmlFor="joiningDate" className="text-gray-300">Joining Date</Label>
          <Input
            id="joiningDate"
            type="date"
            value={formData.joiningDate}
            onChange={(e) => setFormData({...formData, joiningDate: e.target.value})}
            className="bg-white/10 border-white/20 text-white"
          />
        </div>
      </div>

      <div>
        <Label htmlFor="address" className="text-gray-300">Address</Label>
        <Input
          id="address"
          value={formData.address}
          onChange={(e) => setFormData({...formData, address: e.target.value})}
          className="bg-white/10 border-white/20 text-white"
        />
      </div>

      <div className="flex justify-end space-x-2 pt-4">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" className="bg-blue-500 hover:bg-blue-600">
          {editingUser ? 'Update' : 'Add'} User
        </Button>
      </div>
    </form>
  );
};

export default UserForm;
