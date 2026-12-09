import React from 'react';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import EmployeeForm from '@/components/EmployeeForm';
import { useEmployeeForm } from '@/contexts/EmployeeFormContext';

const AddEmployeeButton = () => {
  const {
    isFormOpen,
    setIsFormOpen,
    editingEmployee,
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
  } = useEmployeeForm();

  return (
    <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
      <DialogTrigger asChild>
        <Button onClick={handleAddNew} className="bg-blue-500 hover:bg-blue-600">
          <Plus className="w-4 h-4 mr-2" />
          Add Employee
        </Button>
      </DialogTrigger>
      <DialogContent className="glass-effect border-white/20 max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-white">
            {editingEmployee ? 'Edit Employee' : 'Add New Employee'}
          </DialogTitle>
        </DialogHeader>
        <EmployeeForm 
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
          editingEmployee={editingEmployee}
        />
      </DialogContent>
    </Dialog>
  );
};

export default AddEmployeeButton;
