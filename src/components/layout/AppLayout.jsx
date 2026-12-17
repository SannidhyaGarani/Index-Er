import React from 'react';
import { Outlet } from 'react-router-dom';
import { Header } from './Header';
import { Sidebar } from './Sidebar';
import { BottomNav } from './BottomNav';
import { Toast } from '../common/Toast';

export const AppLayout = () => {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col lg:flex-row transition-colors">
      {/* Toast Notification Container */}
      <Toast />

      {/* Desktop Sidebar */}
      <Sidebar />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 pb-16 lg:pb-6">
        {/* Sticky Header */}
        <Header />

        {/* Dynamic Route Pages */}
        <main className="flex-1 max-w-7xl w-full mx-auto p-2.5 sm:p-5 md:p-6">
          <Outlet />
        </main>
      </div>

      {/* Mobile-first Bottom Navigation */}
      <BottomNav />
    </div>
  );
};
