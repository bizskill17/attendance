import React, { createContext, useContext, useState } from 'react';
import { useData } from '@/contexts/DataContext';
import { toast } from '@/components/ui/use-toast';
import { supabase } from '@/lib/customSupabaseClient';

const UserFormContext = createContext();

export const useUserForm = () => {
  const context = useContext(UserFormContext);
  if (!context) {
    throw new Error('useUserForm must be used within an UserFormProvider');
  }
  return context;
};

export const UserFormProvider = ({ children }) => {
  const { departments, designations, refreshData } = useData();

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);

  const initialFormData = {
    name: '',
    email: '',
    phone: '',
    salary: '',
    department_id: '',
    designation_id: '',
    joiningDate: '',
    address: '',
    userType: 'Employee',
    in_time: '',
    out_time: '',
  };

  const [formData, setFormData] = useState(initialFormData);
  const [newDepartment, setNewDepartment] = useState('');
  const [newDesignation, setNewDesignation] = useState('');

  const resetForm = () => {
    setFormData(initialFormData);
    setEditingUser(null);
    setNewDepartment('');
    setNewDesignation('');
  };

  const handleAddNew = () => {
    resetForm();
    setIsFormOpen(true);
  };
  
  const handleEdit = (user) => {
    setFormData({
        id: user.id,
        name: user.name || '',
        email: user.email || '',
        phone: user.phone || '',
        salary: user.salary || '',
        department_id: user.department_id || '',
        designation_id: user.designation_id || '',
        joiningDate: user.joiningDate || '',
        address: user.address || '',
        userType: user.userType || 'Employee',
        in_time: user.in_time || '',
        out_time: user.out_time || '',
    });
    setEditingUser(user);
    setIsFormOpen(true);
  };

  const handleDelete = async (userId) => {
    const { error } = await supabase.from('coolzone_users').delete().eq('id', userId);
    if(error) {
      toast({ title: "Error Deleting User", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "User Deleted", description: "User has been removed successfully." });
      refreshData();
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name || !formData.email || !formData.department_id || !formData.designation_id || !formData.userType) {
      toast({
        title: "Missing Information",
        description: "Please fill all required fields.",
        variant: "destructive",
      });
      return;
    }

    if (formData.userType === 'Employee' && (!formData.in_time || !formData.out_time)) {
      toast({
        title: "Missing Information",
        description: "In Time and Out Time are mandatory for employees.",
        variant: "destructive",
      });
      return;
    }
    
    const dataToSave = {
        ...formData,
        salary: formData.salary === '' ? null : formData.salary,
        joiningDate: formData.joiningDate === '' ? null : formData.joiningDate,
        in_time: formData.in_time === '' ? null : formData.in_time,
        out_time: formData.out_time === '' ? null : formData.out_time,
    };

    let error;
    if (editingUser) {
      const { error: updateError } = await supabase.from('coolzone_users').update(dataToSave).eq('id', editingUser.id);
      error = updateError;
    } else {
      const { id, ...insertData } = dataToSave;
      const { error: insertError } = await supabase.from('coolzone_users').insert(insertData);
      error = insertError;
    }
    
    if (error) {
      toast({ title: `Error ${editingUser ? 'Updating' : 'Adding'} User`, description: error.message, variant: 'destructive' });
    } else {
      toast({ title: `User ${editingUser ? 'Updated' : 'Added'}`, description: `${formData.name}'s profile has been saved.` });
      refreshData();
      setIsFormOpen(false);
      resetForm();
    }
  };
  
  const addNewDepartment = async () => {
    if (newDepartment.trim() === '') return;
    const { data, error } = await supabase.from('coolzone_departments').insert({ name: newDepartment.trim(), description: '' }).select().single();

    if(error) {
      toast({ title: "Error Adding Department", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Department Added" });
      setFormData({ ...formData, department_id: data.id });
      setNewDepartment('');
      refreshData();
    }
  };

  const addNewDesignation = async () => {
    if (newDesignation.trim() === '') return;
    const { data, error } = await supabase.from('coolzone_designations').insert({ name: newDesignation.trim(), level: 'Custom' }).select().single();
    if(error) {
      toast({ title: "Error Adding Designation", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Designation Added" });
      setFormData({ ...formData, designation_id: data.id });
      setNewDesignation('');
      refreshData();
    }
  };

  const value = {
    isFormOpen,
    setIsFormOpen,
    editingUser,
    formData,
    setFormData,
    departments: departments || [],
    designations: designations || [],
    newDepartment,
    setNewDepartment,
    newDesignation,
    setNewDesignation,
    handleAddNew,
    handleEdit,
    handleDelete,
    handleSubmit,
    addNewDepartment,
    addNewDesignation,
  };

  return (
    <UserFormContext.Provider value={value}>
      {children}
    </UserFormContext.Provider>
  );
};
