import React, { useState, useMemo } from 'react';
import { Helmet } from 'react-helmet';
import { Users } from 'lucide-react';
import { useData } from '@/contexts/DataContext';
import EmployeeCard from '@/components/EmployeeCard';
import EmployeeFilters from '@/components/EmployeeFilters';
import { useEmployeeForm } from '@/contexts/EmployeeFormContext';
import AddEmployeeButton from '@/components/AddEmployeeButton';

const Employees = () => {
  const { employees, departments, designations, loading } = useData();
  const { handleEdit, handleDelete } = useEmployeeForm();

  const [searchTerm, setSearchTerm] = useState('');
  const [filterDepartment, setFilterDepartment] = useState('');

  const safeLowerCase = (str) => (str || '').toLowerCase();

  const filteredEmployees = useMemo(() => {
    if (!employees) return [];
    return employees.filter(employee => {
      const matchesSearch = safeLowerCase(employee.name).includes(safeLowerCase(searchTerm)) ||
                           safeLowerCase(employee.email).includes(safeLowerCase(searchTerm));
      const matchesDepartment = !filterDepartment || employee.department_id === filterDepartment;
      return matchesSearch && matchesDepartment;
    });
  }, [employees, searchTerm, filterDepartment]);


  const getDepartmentName = (departmentId) => {
    if (!departments) return 'Unknown';
    const dept = departments.find(d => d.id === departmentId);
    return dept ? dept.name : 'Unknown';
  };

  const getDesignationName = (designationId) => {
    if (!designations) return 'Unknown';
    const desig = designations.find(d => d.id === designationId);
    return desig ? desig.name : 'Unknown';
  };

  if (loading) {
    return (
        <div className="flex justify-center items-center h-full">
            <div className="text-white text-xl">Loading</div>
        </div>
    );
  }

  return (
    <>
      <Helmet>
        <title>Employees - Cool Zone Attendance</title>
        <meta name="description" content="View and manage Cool Zone employees with comprehensive profiles, departments, and salary information." />
        <meta property="og:title" content="Employees - Cool Zone Attendance" />
        <meta property="og:description" content="View and manage Cool Zone employees with comprehensive profiles, departments, and salary information." />
      </Helmet>
      <div className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold gradient-text">Employees</h1>
            <p className="text-gray-400 mt-2">View and manage employee information</p>
          </div>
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
    </>
  );
};

export default Employees;

