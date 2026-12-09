import React from 'react';
import { Helmet } from 'react-helmet';
import { Building, Briefcase, Calendar, Users as UsersIcon, SlidersHorizontal } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import DepartmentsSettings from '@/components/settings/DepartmentsSettings';
import DesignationsSettings from '@/components/settings/DesignationsSettings';
import FestivalsSettings from '@/components/settings/FestivalsSettings';
import UsersSettings from '@/components/settings/UsersSettings';
import GeneralSettings from '@/components/settings/GeneralSettings';

const Settings = () => {
  return (
    <>
      <Helmet>
        <title>Settings - Cool Zone Attendance</title>
        <meta name="description" content="Configure Cool Zone attendance system settings including users, departments, designations, and festival management." />
      </Helmet>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold gradient-text">Settings</h1>
          <p className="text-gray-400 mt-2">Configure system settings and manage organizational data</p>
        </div>

        <Tabs defaultValue="general" className="space-y-6">
          <TabsList className="glass-effect p-1 flex-wrap h-auto">
            <TabsTrigger value="general" className="flex items-center space-x-2">
              <SlidersHorizontal className="w-4 h-4" />
              <span>General</span>
            </TabsTrigger>
             <TabsTrigger value="users" className="flex items-center space-x-2">
              <UsersIcon className="w-4 h-4" />
              <span>Users</span>
            </TabsTrigger>
             <TabsTrigger value="departments" className="flex items-center space-x-2">
              <Building className="w-4 h-4" />
              <span>Departments</span>
            </TabsTrigger>
            <TabsTrigger value="designations" className="flex items-center space-x-2">
              <Briefcase className="w-4 h-4" />
              <span>Designations</span>
            </TabsTrigger>
            <TabsTrigger value="festivals" className="flex items-center space-x-2">
              <Calendar className="w-4 h-4" />
              <span>Festivals</span>
            </TabsTrigger>
          </TabsList>
          
          <TabsContent value="general">
            <GeneralSettings />
          </TabsContent>

          <TabsContent value="users">
            <UsersSettings />
          </TabsContent>

          <TabsContent value="departments">
            <DepartmentsSettings />
          </TabsContent>

          <TabsContent value="designations">
            <DesignationsSettings />
          </TabsContent>

          <TabsContent value="festivals">
            <FestivalsSettings />
          </TabsContent>
        </Tabs>
      </div>
    </>
  );
};

export default Settings;
