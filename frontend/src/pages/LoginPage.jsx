import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth, DEMO_CREDENTIALS } from '../context/AuthContext';
import { ShieldCheck, Users, User, ArrowLeft, Lock, Mail, Sparkles, CheckCircle2 } from 'lucide-react';

export default function LoginPage() {
  const { login, quickDemoLogin, getDefaultRouteForRole } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const result = await login(email, password);
    setLoading(false);

    if (result.success) {
      navigate(getDefaultRouteForRole(result.user.role));
    } else {
      setError(result.error);
    }
  };

  const handleDemoSelect = async (roleKey) => {
    setError(null);
    setLoading(true);
    const result = await quickDemoLogin(roleKey);
    setLoading(false);

    if (result.success) {
      navigate(getDefaultRouteForRole(result.user.role));
    } else {
      if (roleKey !== 'ADMIN') {
        setError('No account found for this demo role yet. Sign in as Super Admin (admin@rosterpro.com) first to manually create your Pod Leads and Specialists.');
      } else {
        setError(result.error);
      }
    }
  };

  return (
    <div className="min-h-screen bg-[#1A1A1D] text-white flex flex-col justify-center items-center px-4 py-12 relative overflow-hidden font-sans">
      {/* Background Cinematic Crimson Ambient Lighting */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-[#950740]/15 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute bottom-0 right-1/4 w-[400px] h-[400px] bg-[#8F2232]/10 rounded-full blur-[120px] pointer-events-none" />

      {/* Back to Landing Page */}
      <div className="absolute top-6 left-6 z-10">
        <Link 
          to="/" 
          className="inline-flex items-center gap-2 text-xs font-semibold text-[#9CA3AF] hover:text-white transition-colors bg-[#222226]/80 px-3.5 py-2 rounded-xl border border-white/10 backdrop-blur-md"
        >
          <ArrowLeft className="w-4 h-4 text-[#C3073F]" />
          <span>Back to Landing Page</span>
        </Link>
      </div>

      <div className="w-full max-w-4xl relative z-10">
        {/* Header Branding */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-[#242428] border border-[rgba(255,255,255,0.15)] shadow-[0_0_25px_rgba(195,7,63,0.4)] mb-4">
            <span className="w-4 h-4 rounded-xs bg-[#C3073F] shadow-[0_0_12px_#C3073F]" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Roster<span className="text-[#C3073F]">Pro</span> RBAC Portal
          </h1>
          <p className="text-sm text-[#9CA3AF] mt-2 max-w-md mx-auto">
            Role-Based Access Control for D2C Operations. Select a demo persona or authenticate with your account.
          </p>
        </div>

        {/* 1-Click Assessment Personas Grid */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-3 px-1">
            <span className="text-xs uppercase tracking-wider font-bold text-[#D1D5DB] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#C3073F]" />
              Assessment Quick Switcher (1-Click Login)
            </span>
            <span className="text-[11px] text-[#9CA3AF]">Zero credentials required</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Persona 1: Admin */}
            <div 
              onClick={() => handleDemoSelect('ADMIN')}
              className="group p-4 rounded-2xl bg-[#222226]/80 border border-white/10 hover:border-[#C3073F] transition-all duration-300 hover:shadow-[0_0_30px_rgba(195,7,63,0.25)] cursor-pointer flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="w-9 h-9 rounded-xl bg-[#950740]/30 border border-[#C3073F]/40 flex items-center justify-center text-[#FF4D6D]">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-[#C3073F]/20 text-[#FF4D6D] border border-[#C3073F]/40">
                    Org Admin (Active)
                  </span>
                </div>
                <h3 className="font-bold text-white text-sm group-hover:text-[#FF4D6D] transition-colors">
                  Super Admin
                </h3>
                <p className="text-xs text-[#9CA3AF] mt-1 leading-relaxed">
                  Super Admin command center for workforce management, pod supervision, brand SLAs, and master rosters.
                </p>
              </div>
              <div className="mt-4 pt-3 border-t border-white/5 flex items-center justify-between text-xs text-[#D1D5DB]">
                <span className="text-[11px] font-mono text-white/70">admin@rosterpro.com</span>
                <span className="font-semibold text-[#FF4D6D] flex items-center gap-1">Login (Admin123!) →</span>
              </div>
            </div>

            {/* Persona 2: Pod Lead */}
            <div 
              onClick={() => handleDemoSelect('POD_LEAD')}
              className="group p-4 rounded-2xl bg-[#222226]/80 border border-white/10 hover:border-[#8F2232] transition-all duration-300 hover:shadow-[0_0_30px_rgba(143,34,50,0.3)] cursor-pointer flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="w-9 h-9 rounded-xl bg-[#8F2232]/30 border border-[#8F2232]/50 flex items-center justify-center text-[#F4978E]">
                    <Users className="w-5 h-5" />
                  </div>
                  <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-[#8F2232]/30 text-[#F4978E] border border-[#8F2232]/50">
                    Pod Lead (Supervisor)
                  </span>
                </div>
                <h3 className="font-bold text-white text-sm group-hover:text-[#F4978E] transition-colors">
                  Pod Lead Account
                </h3>
                <p className="text-xs text-[#9CA3AF] mt-1 leading-relaxed">
                  Supervises pod members, reviews pod shifts, and approves leaves. Created manually in Admin Dashboard.
                </p>
              </div>
              <div className="mt-4 pt-3 border-t border-white/5 flex items-center justify-between text-xs text-[#D1D5DB]">
                <span className="text-[11px] font-mono text-white/50">Pod Lead Email</span>
                <span className="font-semibold text-[#F4978E] flex items-center gap-1">Login (PodLead123!) →</span>
              </div>
            </div>

            {/* Persona 3: Employee */}
            <div 
              onClick={() => handleDemoSelect('EMPLOYEE')}
              className="group p-4 rounded-2xl bg-[#222226]/80 border border-white/10 hover:border-white/30 transition-all duration-300 hover:shadow-[0_0_30px_rgba(255,255,255,0.08)] cursor-pointer flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="w-9 h-9 rounded-xl bg-white/5 border border-white/15 flex items-center justify-center text-white">
                    <User className="w-5 h-5" />
                  </div>
                  <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-white/10 text-[#D1D5DB] border border-white/15">
                    Operations Specialist
                  </span>
                </div>
                <h3 className="font-bold text-white text-sm group-hover:text-white transition-colors">
                  Frontline Specialist
                </h3>
                <p className="text-xs text-[#9CA3AF] mt-1 leading-relaxed">
                  Frontline specialist view: personal schedule calendar, shift swaps, and leave requests.
                </p>
              </div>
              <div className="mt-4 pt-3 border-t border-white/5 flex items-center justify-between text-xs text-[#D1D5DB]">
                <span className="text-[11px] font-mono text-white/50">Specialist Email</span>
                <span className="font-semibold text-white flex items-center gap-1">Login (Employee123!) →</span>
              </div>
            </div>
          </div>
        </div>

        {/* Credentials Form Box */}
        <div className="max-w-md mx-auto bg-[#222226]/90 border border-white/10 rounded-2xl p-6 sm:p-8 backdrop-blur-xl shadow-2xl">
          <div className="flex items-center justify-between pb-4 mb-4 border-b border-white/10">
            <h2 className="text-sm font-bold uppercase tracking-wider text-white">Direct Enterprise Sign-In</h2>
            <span className="text-[11px] text-[#9CA3AF]">JWT Auth Protected</span>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-[#8F2232]/30 border border-[#C3073F] text-xs text-[#FF85A1]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#D1D5DB] mb-1.5">Corporate Email</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#9CA3AF] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@rosterpro.com"
                  required
                  className="w-full bg-[#1A1A1D] border border-white/15 rounded-xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-white/30 focus:outline-none focus:border-[#C3073F] transition-colors"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#D1D5DB] mb-1.5">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#9CA3AF] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  required
                  className="w-full bg-[#1A1A1D] border border-white/15 rounded-xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-white/30 focus:outline-none focus:border-[#C3073F] transition-colors"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#950740] to-[#C3073F] text-white text-xs font-bold uppercase tracking-wider hover:from-[#800536] hover:to-[#a80636] shadow-[0_0_25px_rgba(195,7,63,0.4)] transition-all cursor-pointer disabled:opacity-50"
            >
              {loading ? 'Authenticating...' : 'Sign In to Dashboard'}
            </button>
          </form>
        </div>

      </div>
    </div>
  );
}

