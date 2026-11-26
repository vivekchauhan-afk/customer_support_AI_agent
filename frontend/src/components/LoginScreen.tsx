import React, { useState } from 'react';
import { Lock, ShieldAlert, ShieldCheck, User as UserIcon } from 'lucide-react';
import { api } from '../api/client';
import { User } from '../types';

interface LoginScreenProps {
  isAdminPortal: boolean;
  onAuthSuccess: (token: string, user: User) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  isAdminPortal,
  onAuthSuccess,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const validatePortalRole = (user: User): boolean => {
    const isStaff = user.role === 'support_agent' || user.role === 'admin';
    if (isAdminPortal && !isStaff) {
      setError('Access denied: Support Staff or Admin credentials are required for /admin.');
      return false;
    }
    if (!isAdminPortal && isStaff) {
      setError('Please use a Customer account for the User Support Portal.');
      return false;
    }
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res =
        mode === 'login' || isAdminPortal
          ? await api.login(email.trim(), password)
          : await api.register(name.trim(), email.trim(), password, 'customer');

      if (!validatePortalRole(res.user)) {
        return;
      }
      onAuthSuccess(res.access_token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async (demoEmail: string, demoPassword: string) => {
    setError('');
    setLoading(true);
    try {
      const res = await api.login(demoEmail, demoPassword);
      if (!validatePortalRole(res.user)) {
        return;
      }
      onAuthSuccess(res.access_token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className={`min-h-screen flex flex-col justify-center items-center p-5 ${
        isAdminPortal ? 'bg-[#0F1728]' : 'bg-[#F5F7FA]'
      }`}
    >
      <div className="max-w-[420px] w-full space-y-6 animate-rise">
        {/* Brand Header */}
        <div className="text-center space-y-2.5">
          <div
            className={`w-12 h-12 mx-auto rounded-xl flex items-center justify-center shadow-sm ${
              isAdminPortal
                ? 'bg-[#158256] text-white'
                : 'bg-[#2A62D9] text-white'
            }`}
          >
            {isAdminPortal ? (
              <ShieldAlert className="w-6 h-6" />
            ) : (
              <ShieldCheck className="w-6 h-6" />
            )}
          </div>
          <h1
            className={`font-serif-display text-4xl leading-tight ${
              isAdminPortal ? 'text-white' : 'text-[#0F1728]'
            }`}
          >
            {isAdminPortal ? 'Support Operations' : 'Customer Support'}
          </h1>
          <p
            className={`text-sm ${
              isAdminPortal ? 'text-[#A2ABBA]' : 'text-[#414D63]'
            }`}
          >
            {isAdminPortal
              ? 'Sign in with authorized staff credentials to review escalations and tickets.'
              : 'Sign in to check orders, troubleshoot with AI, and track refunds.'}
          </p>
        </div>

        {/* Auth Card */}
        <div className="bg-white rounded-[18px] border border-[#E2E7EF] shadow-[0_12px_32px_-12px_rgba(15,23,40,0.14)] overflow-hidden">
          {!isAdminPortal ? (
            <div className="grid grid-cols-2 border-b border-[#E2E7EF] bg-[#F5F7FA] p-1.5 gap-1">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className={`py-2 text-xs font-semibold rounded-[10px] transition ${
                  mode === 'login'
                    ? 'bg-white text-[#0F1728] shadow-sm border border-[#E2E7EF]'
                    : 'text-[#7C8798] hover:text-[#414D63]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                }}
                className={`py-2 text-xs font-semibold rounded-[10px] transition ${
                  mode === 'register'
                    ? 'bg-white text-[#0F1728] shadow-sm border border-[#E2E7EF]'
                    : 'text-[#7C8798] hover:text-[#414D63]'
                }`}
              >
                Create Account
              </button>
            </div>
          ) : (
            <div className="py-3 px-5 border-b border-[#E2E7EF] bg-[#E6F4EE] text-center text-xs font-semibold text-[#158256]">
              Authorized Staff Portal (/admin)
            </div>
          )}

          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {error && (
              <div className="p-3 bg-[#FBEAEA] border border-[#E4C3C3] text-[#B42323] text-xs rounded-[10px]">
                {error}
              </div>
            )}

            {!isAdminPortal && mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-[#414D63] mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="John Doe"
                  className="w-full text-sm bg-[#F5F7FA] border border-[#E2E7EF] rounded-[10px] px-3.5 py-2.5 text-[#0F1728] focus:bg-white focus:outline-none focus:border-[#2A62D9]"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#414D63] mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={isAdminPortal ? 'support@example.com' : 'alice@example.com'}
                className="w-full text-sm bg-[#F5F7FA] border border-[#E2E7EF] rounded-[10px] px-3.5 py-2.5 text-[#0F1728] focus:bg-white focus:outline-none focus:border-[#2A62D9]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#414D63] mb-1.5">
                Password {!isAdminPortal && mode === 'register' && '(min 6 characters)'}
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full text-sm bg-[#F5F7FA] border border-[#E2E7EF] rounded-[10px] px-3.5 py-2.5 text-[#0F1728] focus:bg-white focus:outline-none focus:border-[#2A62D9]"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className={`w-full py-2.5 text-white font-semibold text-sm rounded-[10px] transition flex items-center justify-center space-x-2 ${
                isAdminPortal
                  ? 'bg-[#158256] hover:bg-[#116945] disabled:opacity-50'
                  : 'bg-[#2A62D9] hover:bg-[#1B49A8] disabled:opacity-50'
              }`}
            >
              <Lock className="w-4 h-4" />
              <span>
                {loading
                  ? 'Signing in...'
                  : isAdminPortal
                  ? 'Sign In to Admin Desk'
                  : mode === 'login'
                  ? 'Sign In'
                  : 'Create Account & Sign In'}
              </span>
            </button>
          </form>

          <div className="px-6 pb-5 pt-3.5 border-t border-[#E2E7EF] bg-[#F5F7FA] space-y-2.5">
            <div className="text-[11px] font-medium text-[#7C8798] uppercase tracking-wider text-center">
              {isAdminPortal ? 'Demo Staff Credentials' : 'Demo Customer Accounts'}
            </div>
            {!isAdminPortal ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleDemoLogin('alice@example.com', 'password123')}
                  className="px-3 py-2 bg-white hover:bg-[#EAF0FC] text-[#0F1728] border border-[#E2E7EF] hover:border-[#C6D6F5] rounded-[10px] text-xs font-medium flex items-center justify-center space-x-1.5 transition"
                >
                  <UserIcon className="w-3.5 h-3.5 text-[#2A62D9]" />
                  <span>Alice Sharma</span>
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleDemoLogin('bob@example.com', 'password123')}
                  className="px-3 py-2 bg-white hover:bg-[#EAF0FC] text-[#0F1728] border border-[#E2E7EF] hover:border-[#C6D6F5] rounded-[10px] text-xs font-medium flex items-center justify-center space-x-1.5 transition"
                >
                  <UserIcon className="w-3.5 h-3.5 text-[#2A62D9]" />
                  <span>Bob Verma</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={loading}
                onClick={() => handleDemoLogin('support@example.com', 'agent123')}
                className="w-full px-3 py-2 bg-white hover:bg-[#E6F4EE] text-[#158256] border border-[#E2E7EF] rounded-[10px] text-xs font-semibold flex items-center justify-center space-x-1.5 transition"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>Sign In as Rajesh Support</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
