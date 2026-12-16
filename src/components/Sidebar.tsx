import React from 'react';
import { User, UserRole } from '../types';
import { Sprout, X, LogOut, KeyRound, Smartphone, Moon, Sun } from 'lucide-react';

interface SidebarProps {
  user: User;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onLogout: () => void;
  onChangePassword?: () => void;
  isOpen?: boolean;
  onClose?: () => void;
  logoText?: string;
  onInstallApp?: () => void;
  isDarkMode?: boolean;
  onToggleDarkMode?: () => void;
}

const ROLE_LABELS: Record<UserRole, string> = {
  [UserRole.ADMIN]: 'Admin',
  [UserRole.FARM_MANAGER]: 'Farm manager',
  [UserRole.INVESTOR]: 'Investor'
};

export default function Sidebar({
  user,
  activeTab,
  setActiveTab,
  onLogout,
  onChangePassword,
  isOpen,
  onClose,
  logoText,
  onInstallApp,
  isDarkMode,
  onToggleDarkMode
}: SidebarProps) {
  const isAdmin = user.role === UserRole.ADMIN;
  const items: { id: string; tab: string; label: string; show: boolean }[] = [
    { id: 'nav-dashboard', tab: 'dashboard', label: 'Overview', show: true },
    // Farm managers never see payout records
    { id: 'nav-financials', tab: 'financials', label: 'Payouts', show: user.role !== UserRole.FARM_MANAGER },
    { id: 'nav-outbox', tab: 'outbox', label: 'Messages', show: true },
    { id: 'nav-investors', tab: 'investors', label: 'Investors', show: isAdmin || user.role === UserRole.FARM_MANAGER },
    { id: 'nav-ownership', tab: 'ownership', label: 'Estates and owners', show: isAdmin },
    { id: 'nav-privacy', tab: 'privacy', label: 'Privacy and data', show: true },
    { id: 'nav-settings', tab: 'settings', label: 'Settings', show: isAdmin }
  ];

  const initials = user.name.split(' ').filter(Boolean).slice(0, 2).map(n => n[0]).join('').toUpperCase();
  const secondaryAction = 'w-full flex items-center gap-3 px-3 min-h-[44px] rounded-lg text-sm text-(--brand-mist) hover:bg-white/5 hover:text-white transition cursor-pointer';

  return (
    <aside
      id="portal-sidebar"
      className={`fixed inset-y-0 left-0 w-[240px] max-w-[85vw] h-dvh bg-(--brand-deep) text-white flex flex-col z-50 overscroll-contain transition-transform duration-200 ease-out lg:translate-x-0 ${isOpen ? 'translate-x-0 shadow-xl' : '-translate-x-full'}`}
    >
      <div className="flex shrink-0 items-center justify-between px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-6">
        <div className="flex items-center gap-2.5">
          <Sprout className="h-5 w-5 text-(--brand-soft)" aria-hidden="true" />
          <span className="font-bold text-base">{logoText}</span>
        </div>
        {onClose && (
          <button
            id="btn-sidebar-close"
            onClick={onClose}
            className="lg:hidden -mr-2 min-w-[44px] min-h-[44px] flex items-center justify-center text-white/60 hover:text-white rounded-lg cursor-pointer"
            aria-label="Close menu"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <nav aria-label="Main" className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overscroll-contain px-3">
        {items.filter(i => i.show).map(item => {
          const active = activeTab === item.tab;
          return (
            <button
              key={item.id}
              id={item.id}
              aria-current={active ? 'page' : undefined}
              onClick={() => {
                setActiveTab(item.tab);
                onClose?.();
              }}
              className={`w-full text-left px-3 min-h-[44px] rounded-lg text-sm transition cursor-pointer ${
                active ? 'bg-white/10 text-white font-semibold' : 'text-(--brand-mist) hover:bg-white/5 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      <div className="shrink-0 px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 border-t border-white/10">
        <div className="flex items-center gap-3 px-2 py-3">
          {user.profilePhoto ? (
            <img src={user.profilePhoto} alt="" className="w-8 h-8 rounded-full object-cover" referrerPolicy="no-referrer" />
          ) : (
            <span className="w-8 h-8 rounded-full bg-(--brand-mid) flex items-center justify-center text-xs font-semibold" aria-hidden="true">
              {initials}
            </span>
          )}
          <div className="min-w-0">
            <div className="text-sm font-semibold truncate">{user.name}</div>
            <div className="text-xs text-(--brand-pale)">{ROLE_LABELS[user.role] || 'User'}</div>
          </div>
        </div>

        {onToggleDarkMode && (
          <button id="sidebar-theme-toggle" onClick={onToggleDarkMode} className={secondaryAction}>
            {isDarkMode ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
            <span>{isDarkMode ? 'Light mode' : 'Dark mode'}</span>
          </button>
        )}
        {onInstallApp && (
          <button id="nav-install-pwa" onClick={onInstallApp} className={secondaryAction}>
            <Smartphone className="h-4 w-4" aria-hidden="true" />
            <span>Install app</span>
          </button>
        )}
        {onChangePassword && (
          <button id="nav-change-password" onClick={onChangePassword} className={secondaryAction}>
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            <span>Change password</span>
          </button>
        )}
        <button id="nav-logout" onClick={onLogout} className={secondaryAction}>
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>Log out</span>
        </button>
      </div>
    </aside>
  );
}
