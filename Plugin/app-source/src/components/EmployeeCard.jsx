import React from 'react';
import { motion } from 'framer-motion';
import { Edit, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

const EmployeeCard = ({ employee, index, onEdit, onDelete, getDepartmentName, getDesignationName }) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: index * 0.1 }}
      className="glass-effect p-6 card-hover"
    >
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center space-x-3">
          <div className="w-12 h-12 bg-gradient-to-r from-blue-500 to-purple-500 rounded-full flex items-center justify-center">
            <span className="text-white font-semibold text-lg">
              {employee.name.charAt(0).toUpperCase()}
            </span>
          </div>
          <div>
            <h3 className="font-semibold text-white">{employee.name}</h3>
            <p className="text-sm text-gray-400">{getDesignationName(employee.designation_id)}</p>
          </div>
        </div>
        <div className="flex space-x-1">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onEdit(employee)}
            className="text-blue-400 hover:text-blue-300"
          >
            <Edit className="w-4 h-4" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onDelete(employee.id)}
            className="text-red-400 hover:text-red-300"
          >
            <Trash2 className="w-4 h-4" />
          </Button>
        </div>
      </div>

      <div className="space-y-2 text-sm">
        <div className="flex justify-between">
          <span className="text-gray-400">Email:</span>
          <span className="text-white">{employee.email}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-gray-400">Department:</span>
          <span className="text-white">{getDepartmentName(employee.department_id)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-gray-400">Salary:</span>
          <span className="text-green-400 font-semibold">₹{employee.salary?.toLocaleString()}</span>
        </div>
        {employee.phone && (
          <div className="flex justify-between">
            <span className="text-gray-400">Phone:</span>
            <span className="text-white">{employee.phone}</span>
          </div>
        )}
        {employee.joiningDate && (
          <div className="flex justify-between">
            <span className="text-gray-400">Joined:</span>
            <span className="text-white">{new Date(employee.joiningDate).toLocaleDateString()}</span>
          </div>
        )}
      </div>
    </motion.div>
  );
};

export default EmployeeCard;
