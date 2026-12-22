import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth, DEMO_CREDENTIALS } from '../../context/AuthContext';
import NotificationBell from '../common/NotificationBell';
import { 
  ShieldAlert, 
  Users, 
  UserCheck, 
  LogOut, 
  ArrowLeft, 
  ChevronDown, 
  Sparkles,
  Building2,
  Calendar,
  Layers
} from 'lucide-react';

export default function DashboardLayout({ children, activeTab, onTabChange, tabs = [], title, subtitle }) {
  const { user, logout, quickDemoLogin } = useAuth();
  const navigate = useNavigate();
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [switching, setSwitching] = useState(false);

  const handleRoleSwitch = async (roleKey) => {
    setSwitching(true);
    setSwitcherOpen(false);
    const res = await quickDemoLogin(roleKey);
    setSwitching(false);
    if (res.success) {
      const targetRoute = DEMO_CREDENTIALS[roleKey].route;
      navigate(targetRoute);
    } else {
      alert(res.error || 'No account available for this role yet. Please create one in Admin Dashboard under Workforce & Pods!');
    }
  };

  const getRoleBadge = (role) => {
    switch (role) {
      case 'ADMIN':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#950740]/30 text-[#FF4D6D] border border-[#C3073F]/40 shadow-[0_0_12px_rgba(195,7,63,0.3)]">
            <ShieldAlert className="w-3.5 h-3.5" />
            SUPER ADMIN
          </span>
        );
      case 'POD_LEAD':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#8F2232]/30 text-[#F4978E] border border-[#8F2232]/50 shadow-[0_0_12px_rgba(143,34,50,0.3)]">
            <Users className="w-3.5 h-3.5" />
            POD LEAD
          </span>
        );
      case 'EMPLOYEE':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#2C2C32] text-[#D1D5DB] border border-[rgba(255,255,255,0.15)] shadow-sm">
            <UserCheck className="w-3.5 h-3.5" />
            OPERATIONS SPECIALIST
          </span>
        );
      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-[#1A1A1D] text-white flex flex-col font-sans selection:bg-[#950740] selection:text-white">
      {/* Top Header */}
      <header className="sticky top-0 z-40 bg-[#1A1A1D]/90 backdrop-blur-xl border-b border-[rgba(255,255,255,0.08)] px-4 sm:px-8 py-3.5">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          
          {/* Logo & Back to Site */}
          <div className="flex items-center gap-5">
            <Link to="/" className="flex items-center gap-2 group">
              <div className="w-8 h-8 rounded-lg bg-[#242428] border border-[rgba(255,255,255,0.15)] flex items-center justify-center transition-colors group-hover:border-[#C3073F]">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#C3073F] shadow-[0_0_10px_#C3073F]" />
              </div>
              <span className="text-lg font-bold tracking-tight text-white hidden sm:inline">
                Roster<span className="text-[#C3073F]">Pro</span>
              </span>
            </Link>

            <div className="h-5 w-px bg-white/10 hidden sm:block" />

            <Link 
              to="/" 
              className="text-xs text-[#9CA3AF] hover:text-white flex items-center gap-1 transition-colors group"
            >
              <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform" />
              <span>Public Site</span>
            </Link>
          </div>

          {/* Right Role Status & Switcher */}
          <div className="flex items-center gap-3 sm:gap-4">
            {/* Role Badge */}
            <div className="hidden md:block">
              {getRoleBadge(user?.role)}
            </div>

            {/* Quick Demo Role Switcher Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setSwitcherOpen(!switcherOpen)}
                disabled={switching}
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#222226] border border-[rgba(255,255,255,0.12)] hover:border-[#C3073F]/60 text-xs font-medium text-white transition-all cursor-pointer shadow-sm"
                title="Switch demo role instantly"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#C3073F]" />
                <span className="hidden sm:inline">Demo Persona:</span>
                <span className="text-[#F3F4F6] font-semibold">
                  {user?.role === 'ADMIN' ? 'Admin' : user?.role === 'POD_LEAD' ? 'Pod Lead' : 'Employee'}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-[#9CA3AF]" />
              </button>

              {switcherOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-xl bg-[#222226] border border-[rgba(255,255,255,0.15)] shadow-2xl shadow-black/80 p-2 z-50">
                  <div className="px-3 py-2 border-b border-white/10 mb-1">
                    <p className="text-[10px] uppercase font-bold tracking-widest text-[#9CA3AF]">1-Click Demo Personas</p>
                    <p className="text-xs text-white/60">Switch roles without manual re-login</p>
                  </div>

                  <button
                    onClick={() => handleRoleSwitch('ADMIN')}
                    className={`w-full text-left px-3 py-2.5 rounded-lg text-xs flex items-center justify-between transition-colors ${
                      user?.role === 'ADMIN' ? 'bg-[#950740]/30 text-white font-semibold' : 'text-[#D1D5DB] hover:bg-white/5'
                    }`}
                  >
                    <div>
                      <div className="font-semibold text-white flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-[#C3073F]" />
                        Super Admin (Sarah)
                      </div>
                      <div className="text-[11px] text-[#9CA3AF] mt-0.5">Full Org & Roster Control</div>
                    </div>
                  </button>

                  <button
                    onClick={() => handleRoleSwitch('POD_LEAD')}
                    className={`w-full text-left px-3 py-2.5 rounded-lg text-xs flex items-center justify-between transition-colors ${
                      user?.role === 'POD_LEAD' ? 'bg-[#8F2232]/30 text-white font-semibold' : 'text-[#D1D5DB] hover:bg-white/5'
                    }`}
                  >
                    <div>
                      <div className="font-semibold text-white flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-[#8F2232]" />
                        Pod Lead (Priya Sharma)
                      </div>
                      <div className="text-[11px] text-[#9CA3AF] mt-0.5">Pod Alpha Supervision</div>
                    </div>
                  </button>

                  <button
                    onClick={() => handleRoleSwitch('EMPLOYEE')}
                    className={`w-full text-left px-3 py-2.5 rounded-lg text-xs flex items-center justify-between transition-colors ${
                      user?.role === 'EMPLOYEE' ? 'bg-white/10 text-white font-semibold' : 'text-[#D1D5DB] hover:bg-white/5'
                    }`}
                  >
                    <div>
                      <div className="font-semibold text-white flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-[#4E4E50]" />
                        Employee (Rohan Mehta)
                      </div>
                      <div className="text-[11px] text-[#9CA3AF] mt-0.5">Personal Roster & Leaves</div>
                    </div>
                  </button>
                </div>
              )}
            </div>

            {/* In-App Notification Center */}
            <NotificationBell />

            {/* User Profile Info */}
            <div className="flex items-center gap-2 pl-2 border-l border-white/10">
              <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-[#8F2232] to-[#C3073F] flex items-center justify-center text-xs font-bold text-white shadow-sm">
                {user?.name ? user.name.split(' ').map(n => n[0]).join('') : 'U'}
              </div>
              <div className="hidden lg:block text-left text-xs leading-tight">
                <div className="font-semibold text-white">{user?.name}</div>
                <div className="text-[11px] text-[#9CA3AF] truncate max-w-[140px]">{user?.email}</div>
              </div>
            </div>

            {/* Logout Button */}
            <button
              onClick={() => {
                logout();
                navigate('/login');
              }}
              className="p-2 rounded-lg bg-[#222226] border border-[rgba(255,255,255,0.1)] hover:bg-[#8F2232]/30 hover:border-[#C3073F] text-[#9CA3AF] hover:text-[#FF4D6D] transition-all cursor-pointer"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>

        </div>
      </header>

      {/* Title & Navigation Tabs Bar */}
      <div className="bg-[#1F1F24] border-b border-[rgba(255,255,255,0.08)] px-4 sm:px-8 py-4">
        <div className="max-w-7xl mx-auto flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white flex items-center gap-2">
              {title}
            </h1>
            {subtitle && (
              <p className="text-xs sm:text-sm text-[#9CA3AF] mt-0.5">{subtitle}</p>
            )}
          </div>

          {/* Navigation Tabs */}
          {tabs.length > 0 && (
            <div className="flex items-center flex-wrap gap-1.5">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => onTabChange(tab.id)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer flex items-center gap-2 ${
                    activeTab === tab.id
                      ? 'bg-gradient-to-r from-[#950740] to-[#C3073F] text-white shadow-[0_0_20px_rgba(195,7,63,0.4)]'
                      : 'bg-[#26262B] text-[#9CA3AF] hover:text-white hover:bg-[#2C2C33] border border-white/5'
                  }`}
                >
                  {tab.icon && <tab.icon className="w-3.5 h-3.5" />}
                  <span>{tab.label}</span>
                  {tab.badge !== undefined && tab.badge > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white text-[#1A1A1D] font-bold">
                      {tab.badge}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Main Page Content Body */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-8 py-6">
        {children}
      </main>
    </div>
  );
}

