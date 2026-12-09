import React, { useState } from 'react';
import { useData } from '@/contexts/DataContext';
import EmployeeCard from '@/components/EmployeeCard';
import EmployeeFilters from '@/components/EmployeeFilters';
import { Users } from 'lucide-react';
import { useEmployeeForm } from '@/contexts/EmployeeFormContext';
import AddEmployeeButton from '@/components/AddEmployeeButton';

const EmployeesSettings = () => {
  const { employees, departments, designations } = useData();
  const { handleEdit, handleDelete } = useEmployeeForm();
  const [searchTerm, setSearchTerm] = useState('');
  const [filterDepartment, setFilterDepartment] = useState('');

  const getDepartmentName = (departmentId) => {
    const dept = departments.find(d => d.id === departmentId);
    return dept ? dept.name : 'Unknown';
  };

  const getDesignationName = (designationId) => {
    const desig = designations.find(d => d.id === designationId);
    return desig ? desig.name : 'Unknown';
  };
  
  const filteredEmployees = employees.filter(employee => {
    const matchesSearch = employee.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         (employee.email && employee.email.toLowerCase().includes(searchTerm.toLowerCase()));
    const matchesDepartment = !filterDepartment || employee.departmentId === filterDepartment;
    return matchesSearch && matchesDepartment;
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold text-white">Employee Management</h2>
        <AddEmployeeButton />
      </div>

      <EmployeeFilters
        searchTerm={searchTerm}
        setSearchTerm={setSearchTerm}
        filterDepartment={filterDepartment}
        setFilterDepartment={setFilterDepartment}
        departments={departments}
      />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredEmployees.map((employee, index) => (
          <EmployeeCard
            key={employee.id}
            employee={employee}
            index={index}
            onEdit={handleEdit}
            onDelete={handleDelete}
            getDepartmentName={getDepartmentName}
            getDesignationName={getDesignationName}
          />
        ))}
      </div>

      {filteredEmployees.length === 0 && (
        <div className="text-center py-12">
          <Users className="w-16 h-16 text-gray-400 mx-auto mb-4" />
          <h3 className="text-xl font-semibold text-gray-300 mb-2">No employees found</h3>
          <p className="text-gray-400">
            {searchTerm || filterDepartment ? 'Try adjusting your search or filter criteria.' : 'Add your first employee to get started!'}
          </p>
        </div>
      )}
    </div>
  );
};

export default EmployeesSettings;
