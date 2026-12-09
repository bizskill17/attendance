import React from 'react';
import { motion } from 'framer-motion';
import { Edit, Trash2, Shield, User } from 'lucide-react';
import { Button } from '@/components/ui/button';

const UserCard = ({ user, index, onEdit, onDelete, getDepartmentName, getDesignationName }) => {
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
              {user.name.charAt(0).toUpperCase()}
            </span>
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h3 className="font-semibold text-white">{user.name}</h3>
              {user.userType === 'Admin' ? (
                <Shield className="w-4 h-4 text-yellow-400" />
              ) : (
                <User className="w-4 h-4 text-blue-400" />
              )}
            </div>
            <p className="text-sm text-gray-400">{getDesignationName(user.designation_id)}</p>
          </div>
        </div>
        <div className="flex space-x-1">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onEdit(user)}
            className="text-blue-400 hover:text-blue-300"
          >
            <Edit className="w-4 h-4" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onDelete(user.id)}
            className="text-red-400 hover:text-red-300"
          >
            <Trash2 className="w-4 h-4" />
          </Button>
        </div>
      </div>

      <div className="space-y-2 text-sm">
        <div className="flex justify-between">
          <span className="text-gray-400">Email:</span>
          <span className="text-white">{user.email}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-gray-400">Department:</span>
          <span className="text-white">{getDepartmentName(user.department_id)}</span>
        </div>
        {user.salary && (
        <div className="flex justify-between">
          <span className="text-gray-400">Salary:</span>
          <span className="text-green-400 font-semibold">₹{user.salary?.toLocaleString()}</span>
        </div>
        )}
        {user.phone && (
          <div className="flex justify-between">
            <span className="text-gray-400">Phone:</span>
            <span className="text-white">{user.phone}</span>
          </div>
        )}
        {user.joiningDate && (
          <div className="flex justify-between">
            <span className="text-gray-400">Joined:</span>
            <span className="text-white">{new Date(user.joiningDate).toLocaleDateString()}</span>
          </div>
        )}
      </div>
    </motion.div>
  );
};

export default UserCard;
