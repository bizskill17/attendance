import React, { createContext, useContext, useState, useEffect } from 'react';
import { toast } from '@/components/ui/use-toast';

const AuthContext = createContext();

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const savedUser = localStorage.getItem('coolzone_user');
    if (savedUser) {
      setUser(JSON.parse(savedUser));
    }
    setLoading(false);
  }, []);

  const loginWithCredentials = async (email, password) => {
    const savedAdmins = localStorage.getItem('coolzone_admins');
    const admins = savedAdmins ? JSON.parse(savedAdmins) : [];
    
    // We'll check by email for consistency, even though the form has username
    const adminUser = admins.find(admin => admin.username === email && admin.password === password);

    if (adminUser) {
      const mockUser = {
        id: adminUser.id,
        email: `${adminUser.username}@coolzone.com`,
        name: adminUser.username.charAt(0).toUpperCase() + adminUser.username.slice(1),
        picture: `https://i.pravatar.cc/150?u=${adminUser.id}`,
        role: 'admin'
      };
      
      setUser(mockUser);
      localStorage.setItem('coolzone_user', JSON.stringify(mockUser));
      
      toast({
        title: `Welcome, ${mockUser.name}!`,
        description: "Successfully logged in.",
      });
      return true;
    } else {
      toast({
        title: "Login Failed",
        description: "Invalid credentials.",
        variant: "destructive",
      });
      return false;
    }
  };

  const loginWithGoogle = async () => {
    toast({
      title: "🚧 Feature In Development",
      description: "Login with Google is currently a mock and does not perform real authentication.",
    });

    const mockUser = {
      id: 'emp_ggl_1',
      email: 'employee.google@coolzone.com',
      name: 'Google User',
      picture: 'https://i.pravatar.cc/150?u=google',
      role: 'employee'
    };
    
    setUser(mockUser);
    localStorage.setItem('coolzone_user', JSON.stringify(mockUser));
    
    toast({
      title: "Welcome to Cool Zone!",
      description: "Successfully logged in with Google.",
    });
    
    return mockUser;
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem('coolzone_user');
    toast({
      title: "Logged Out",
      description: "You have been successfully logged out.",
    });
  };

  const value = {
    user,
    loading,
    loginWithCredentials,
    loginWithGoogle,
    logout,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};
