import React, { useState } from 'react';
import { useData } from '@/contexts/DataContext';
import UserCard from '@/components/UserCard';
import UserFilters from '@/components/UserFilters';
import { Users as UsersIcon } from 'lucide-react';
import { useUserForm } from '@/contexts/UserFormContext';
import AddUserButton from '@/components/AddUserButton';

const UsersSettings = () => {
  const { users, departments, designations } = useData();
  const { handleEdit, handleDelete } = useUserForm();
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
  
  const filteredUsers = users.filter(user => {
    const matchesSearch = user.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         (user.email && user.email.toLowerCase().includes(searchTerm.toLowerCase()));
    const matchesDepartment = !filterDepartment || user.department_id === filterDepartment;
    return matchesSearch && matchesDepartment;
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold text-white">User Management</h2>
        <AddUserButton />
      </div>

      <UserFilters
        searchTerm={searchTerm}
        setSearchTerm={setSearchTerm}
        filterDepartment={filterDepartment}
        setFilterDepartment={setFilterDepartment}
        departments={departments}
      />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredUsers.map((user, index) => (
          <UserCard
            key={user.id}
            user={user}
            index={index}
            onEdit={handleEdit}
            onDelete={handleDelete}
            getDepartmentName={getDepartmentName}
            getDesignationName={getDesignationName}
          />
        ))}
      </div>

      {filteredUsers.length === 0 && (
        <div className="text-center py-12">
          <UsersIcon className="w-16 h-16 text-gray-400 mx-auto mb-4" />
          <h3 className="text-xl font-semibold text-gray-300 mb-2">No users found</h3>
          <p className="text-gray-400">
            {searchTerm || filterDepartment ? 'Try adjusting your search or filter criteria.' : 'Add your first user to get started!'}
          </p>
        </div>
      )}
    </div>
  );
};

export default UsersSettings;
