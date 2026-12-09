import React from 'react';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import UserForm from '@/components/UserForm';
import { useUserForm } from '@/contexts/UserFormContext';

const AddUserButton = () => {
  const {
    isFormOpen,
    setIsFormOpen,
    editingUser,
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
    handleSubmit,
    handleAddNew
  } = useUserForm();

  return (
    <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
      <DialogTrigger asChild>
        <Button onClick={handleAddNew} className="bg-blue-500 hover:bg-blue-600">
          <Plus className="w-4 h-4 mr-2" />
          Add User
        </Button>
      </DialogTrigger>
      <DialogContent className="glass-effect border-white/20 max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-white">
            {editingUser ? 'Edit User' : 'Add New User'}
          </DialogTitle>
        </DialogHeader>
        <UserForm 
          formData={formData}
          setFormData={setFormData}
          departments={departments}
          designations={designations}
          newDepartment={newDepartment}
          setNewDepartment={setNewDepartment}
          newDesignation={newDesignation}
          setNewDesignation={setNewDesignation}
          addNewDepartment={addNewDepartment}
          addNewDesignation={addNewDesignation}
          onSubmit={handleSubmit}
          onCancel={() => setIsFormOpen(false)}
          editingUser={editingUser}
        />
      </DialogContent>
    </Dialog>
  );
};

export default AddUserButton;
