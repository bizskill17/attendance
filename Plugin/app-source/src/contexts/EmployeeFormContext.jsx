import React, { createContext, useContext, useState } from 'react';
import { useData } from '@/contexts/DataContext';
import { toast } from '@/components/ui/use-toast';

const EmployeeFormContext = createContext();

export const useEmployeeForm = () => {
  const context = useContext(EmployeeFormContext);
  if (!context) {
    throw new Error('useEmployeeForm must be used within an EmployeeFormProvider');
  }
  return context;
};

export const EmployeeFormProvider = ({ children }) => {
  const { employees, departments, designations, refreshData } = useData();

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState(null);

  const initialFormData = {
    name: '',
    email: '',
    phone: '',
    salary: '',
    department_id: '',
    designation_id: '',
    joiningDate: '',
    address: ''
  };

  const [formData, setFormData] = useState(initialFormData);
  const [newDepartment, setNewDepartment] = useState('');
  const [newDesignation, setNewDesignation] = useState('');

  const resetForm = () => {
    setFormData(initialFormData);
    setEditingEmployee(null);
    setNewDepartment('');
    setNewDesignation('');
  };

  const handleAddNew = () => {
    resetForm();
    setIsFormOpen(true);
  };
  
  const handleEdit = (employee) => {
    setFormData({
        id: employee.id,
        name: employee.name || '',
        email: employee.email || '',
        phone: employee.phone || '',
        salary: employee.salary || '',
        department_id: employee.department_id || '',
        designation_id: employee.designation_id || '',
        joiningDate: employee.joiningDate || '',
        address: employee.address || ''
    });
    setEditingEmployee(employee);
    setIsFormOpen(true);
  };

  const handleDelete = (employeeId) => {
    const updatedEmployees = employees.filter(emp => emp.id !== employeeId);
    localStorage.setItem('coolzone_employees', JSON.stringify(updatedEmployees));
    refreshData();
    toast({ title: "Employee Deleted", description: "Employee has been removed successfully." });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!formData.name || !formData.email || !formData.salary || !formData.department_id || !formData.designation_id) {
      toast({
        title: "Missing Information",
        description: "Please fill all required fields.",
        variant: "destructive",
      });
      return;
    }

    let updatedEmployees;
    if (editingEmployee) {
      updatedEmployees = employees.map(emp => emp.id === editingEmployee.id ? { ...emp, ...formData } : emp);
    } else {
      const newEmployee = { id: `emp_${Date.now()}`, ...formData };
      updatedEmployees = [...employees, newEmployee];
    }
    
    localStorage.setItem('coolzone_employees', JSON.stringify(updatedEmployees));
    refreshData();
    toast({ title: `Employee ${editingEmployee ? 'Updated' : 'Added'}`, description: `${formData.name}'s profile has been saved.` });
    setIsFormOpen(false);
    resetForm();
  };
  
  const addNewDepartment = () => {
    if (newDepartment.trim() === '') return;
    const newDept = { id: `dept_${Date.now()}`, name: newDepartment.trim(), description: '' };
    const updatedDepartments = [...departments, newDept];
    localStorage.setItem('coolzone_departments', JSON.stringify(updatedDepartments));
    refreshData();
    toast({ title: "Department Added" });
    setFormData({ ...formData, department_id: newDept.id });
    setNewDepartment('');
  };

  const addNewDesignation = () => {
    if (newDesignation.trim() === '') return;
    const newDesig = { id: `desig_${Date.now()}`, name: newDesignation.trim(), level: 'Custom' };
    const updatedDesignations = [...designations, newDesig];
    localStorage.setItem('coolzone_designations', JSON.stringify(updatedDesignations));
    refreshData();
    toast({ title: "Designation Added" });
    setFormData({ ...formData, designation_id: newDesig.id });
    setNewDesignation('');
  };

  const value = {
    isFormOpen,
    setIsFormOpen,
    editingEmployee,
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
    <EmployeeFormContext.Provider value={value}>
      {children}
    </EmployeeFormContext.Provider>
  );
};
