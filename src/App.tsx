/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import Login from './components/Login';
import Sidebar from './components/Sidebar';
import AdminDashboard from './components/AdminDashboard';
import ManagerDashboard from './components/ManagerDashboard';
import InvestorDashboard from './components/InvestorDashboard';
import FarmDetail from './components/FarmDetail';
import FinancialsView from './components/FinancialsView';
import OwnerMessages from './components/OwnerMessages';
import EmailOutbox from './components/EmailOutbox';
import NotificationBell from './components/NotificationBell';
import SettingsView from './components/SettingsView';
import FarmUpdateDialog from './components/FarmUpdateDialog';
import GlobalSearch from './components/GlobalSearch';
import OnboardingTour from './components/OnboardingTour';
import InvestorsView from './components/InvestorsView';
import InvestorProfileView from './components/InvestorProfileView';
import { toast } from './components/ui/sonner';
import ChangePasswordModal from './components/ChangePasswordModal';
import PrivacyNoticePage, { usePrivacyNotice } from './components/PrivacyNotice';
import PrivacyAcknowledgeModal from './components/PrivacyAcknowledgeModal';
import PrivacyCenter from './components/PrivacyCenter';
import OwnershipOverview from './components/OwnershipOverview';
import { User, UserRole } from './types';
import { Sprout, ShieldAlert, ExternalLink, Menu, X, Smartphone } from 'lucide-react';
import SetupScreen from './components/SetupScreen';
import { useBranding, displayName } from './lib/branding';

// Where the session is kept in the browser. Older versions used other names;
// a session saved under them is moved here so nobody is signed out.
const TOKEN_KEY = 'portal_token';
const USER_KEY = 'portal_user';
try {
  for (const [oldKey, newKey] of [['adubiaro_token', TOKEN_KEY], ['adubiaro_user', USER_KEY]]) {
    const value = localStorage.getItem(oldKey);
    if (value !== null) {
      if (localStorage.getItem(newKey) === null) localStorage.setItem(newKey, value);
      localStorage.removeItem(oldKey);
    }
  }
} catch {
  /* storage unavailable */
}

export default function App() {
  const { branding } = useBranding();
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
  const [privacyRefresh, setPrivacyRefresh] = useState(0);
  const privacyNotice = usePrivacyNotice(privacyRefresh);
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [selectedFarmId, setSelectedFarmId] = useState<string | null>(null);
  const [selectedInvestorId, setSelectedInvestorId] = useState<string | null>(null);
  const [investorProfileReturnTab, setInvestorProfileReturnTab] = useState<string>('investors');
  const [investorProfileReturnFarmId, setInvestorProfileReturnFarmId] = useState<string | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    return localStorage.getItem('theme') === 'dark';
  });

  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isInstallModalOpen, setIsInstallModalOpen] = useState<boolean>(false);

  // While the menu is open on a phone, the page behind it stays still, and
  // Escape closes it.
  useEffect(() => {
    if (!isSidebarOpen) return;
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsSidebarOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      root.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [isSidebarOpen]);

  // Capture beforeinstallprompt for PWA downloadability
  useEffect(() => {
    const handleBeforeInstallPrompt = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  }, []);

  const handleInstallApp = async () => {
    if (!deferredPrompt) {
      setIsInstallModalOpen(true);
      return;
    }
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    console.log(`⚡ [PWA] User choice outcome: ${outcome}`);
    setDeferredPrompt(null);
  };
  
  // Refresh signals allowing children tables to update whenever operations forms are saved
  const [refreshSignal, setRefreshSignal] = useState<number>(0);
  const triggerRefreshSignal = () => setRefreshSignal((prev) => prev + 1);

  const [isTourOpen, setIsTourOpen] = useState<boolean>(false);

  const handleNavigate = (tab: string) => {
    setSelectedFarmId(null);
    setSelectedInvestorId(null);
    setActiveTab(tab);
    window.scrollTo({ top: 0 });
  };

  // Auto-launch tour for new investors and register manual trigger listener
  useEffect(() => {
    if (currentUser && currentUser.role === UserRole.INVESTOR) {
      const isCompleted = localStorage.getItem(`onboarding_tour_completed_${currentUser.id}`);
      if (isCompleted !== 'true') {
        const timer = setTimeout(() => {
          setIsTourOpen(true);
        }, 1500);
        return () => clearTimeout(timer);
      }
    }
  }, [currentUser]);

  useEffect(() => {
    const handler = () => {
      // Ensure we are back on the main dashboard tab so the stats and holding grids are rendered and visible
      setActiveTab('dashboard');
      setSelectedFarmId(null);
      
      // Delay slightly to allow the dashboard view to mount before calculating positions
      setTimeout(() => {
        setIsTourOpen(true);
      }, 100);
    };
    window.addEventListener('start-onboarding-tour', handler);
    return () => window.removeEventListener('start-onboarding-tour', handler);
  }, []);

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
  }, [isDarkMode]);

  const [portalSettings, setPortalSettings] = useState<any>({
    portalName: '',
    logoText: '',
    accentColor: 'emerald',
    announcementBanner: '',
    bannerType: 'none',
    allowedCrops: [],
  });

  const fetchPortalSettings = async () => {
    try {
      const res = await fetch('/api/portal/settings');
      if (res.ok) {
        const data = await res.json();
        setPortalSettings(data);
      }
    } catch (err) {
      console.warn('Failed to load public portal settings:', err);
    }
  };

  useEffect(() => {
    fetchPortalSettings();
  }, [refreshSignal]);

  useEffect(() => {
    // Session restore check: re-validate the stored token with the server
    const token = localStorage.getItem(TOKEN_KEY);
    const userJson = localStorage.getItem(USER_KEY);
    if (token && userJson) {
      try {
        setAuthToken(token);
        setCurrentUser(JSON.parse(userJson));
      } catch {
        handleLogout();
        return;
      }
      fetch('/api/user/me', { headers: { Authorization: `Bearer ${token}` } })
        .then(async res => {
          if (!res.ok) return; // 401 is handled by the global interceptor below
          const data = await res.json();
          if (data?.user) {
            localStorage.setItem(USER_KEY, JSON.stringify(data.user));
            setCurrentUser(data.user);
          }
        })
        .catch(() => { /* offline: keep the cached session */ });
    }
  }, []);

  // End the session whenever the server rejects our token (expired or revoked)
  const logoutRef = useRef<() => void>(() => {});
  const refreshUserRef = useRef<() => void>(() => {});
  useEffect(() => {
    const originalFetch = window.fetch;
    let sessionExpiredShown = false;
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const response = await originalFetch(input, init);
      const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
      const authed = headers.get('Authorization')?.startsWith('Bearer ');
      if (response.status === 401 && authed) {
        // Token expired or revoked (e.g. after a deploy that changed AUTH_SECRET)
        if (!sessionExpiredShown) {
          sessionExpiredShown = true;
          toast.info('Your session has expired. Please sign in again.');
          setTimeout(() => (sessionExpiredShown = false), 5000);
        }
        logoutRef.current();
      } else if (response.status === 403 && authed) {
        // The server requires a password change our cached user does not know about yet
        response
          .clone()
          .json()
          .then(body => body?.code === 'PASSWORD_CHANGE_REQUIRED' && refreshUserRef.current())
          .catch(() => {});
      }
      return response;
    };
    return () => {
      window.fetch = originalFetch;
    };
  }, []);

  const handleLoginSuccess = (token: string, user: User) => {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    setAuthToken(token);
    setCurrentUser(user);
    setActiveTab('dashboard');
    setSelectedFarmId(null);
  };

  const handleLogout = () => {
    // Clear the HttpOnly file-download session cookie
    fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setAuthToken(null);
    setCurrentUser(null);
    setIsChangePasswordOpen(false);
    setActiveTab('dashboard');
    setSelectedFarmId(null);
  };
  logoutRef.current = handleLogout;
  refreshUserRef.current = () => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) return;
    fetch('/api/user/me', { headers: { Authorization: `Bearer ${token}` } })
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (data?.user) {
          localStorage.setItem(USER_KEY, JSON.stringify(data.user));
          setCurrentUser(data.user);
        }
      })
      .catch(() => {});
  };

  const handlePasswordChanged = (token: string, user: User) => {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    setAuthToken(token);
    setCurrentUser(user);
    setIsChangePasswordOpen(false);
    triggerRefreshSignal();
  };

  const handleUserUpdated = (user: User) => {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    setCurrentUser(user);
  };

  // Switch to selected farm in detail tabs
  const handleSelectFarm = (farmId: string) => {
    setSelectedFarmId(farmId);
    setSelectedInvestorId(null);
    setInvestorProfileReturnFarmId(null);
    setActiveTab('farm-detail');
  };

  const handleBackToDashboard = () => {
    setSelectedFarmId(null);
    setSelectedInvestorId(null);
    setInvestorProfileReturnFarmId(null);
    setActiveTab('dashboard');
  };

  const handleSelectInvestor = (investorId: string, returnTab?: string) => {
    const targetReturnTab = returnTab || activeTab;
    setInvestorProfileReturnFarmId(targetReturnTab === 'farm-detail' ? selectedFarmId : null);
    setSelectedInvestorId(investorId);
    setSelectedFarmId(null);
    setInvestorProfileReturnTab(targetReturnTab);
    setActiveTab('investor-profile');
  };

  const handleBackFromInvestorProfile = () => {
    setSelectedInvestorId(null);
    if (investorProfileReturnTab === 'farm-detail' && investorProfileReturnFarmId) {
      setSelectedFarmId(investorProfileReturnFarmId);
      setInvestorProfileReturnFarmId(null);
      setActiveTab('farm-detail');
      return;
    }
    setInvestorProfileReturnFarmId(null);
    setActiveTab(investorProfileReturnTab || 'investors');
  };

  // Public privacy notice page
  if (window.location.pathname === '/privacy') {
    return <PrivacyNoticePage />;
  }

  // A new install shows the first-run setup until it is finished
  if (branding.setupRequired) {
    return <SetupScreen onDone={handleLoginSuccess} />;
  }

  // The link from a password reset email opens the reset form, even in a browser that is signed in
  if (!currentUser || !authToken || window.location.pathname === '/reset-password') {
    return <Login onLoginSuccess={handleLoginSuccess} />;
  }

  // A temporary password must be replaced before the portal can be used
  if (currentUser.mustChangePassword) {
    return (
      <div className="min-h-screen bg-[#FBF9F4] dark:bg-stone-950">
        <ChangePasswordModal
          token={authToken}
          forced
          onSuccess={handlePasswordChanged}
          onClose={() => {}}
          onLogout={handleLogout}
        />
      </div>
    );
  }

  // The current privacy notice must be acknowledged before using the portal
  if (privacyNotice && currentUser.privacy?.noticeVersion !== privacyNotice.noticeVersion && !currentUser.privacy?.anonymisedAt) {
    return (
      <div className="min-h-screen bg-[#FBF9F4] dark:bg-stone-950">
        <PrivacyAcknowledgeModal
          token={authToken}
          notice={privacyNotice}
          isUpdate={!!currentUser.privacy?.noticeVersion}
          onAcknowledged={handleUserUpdated}
          onLogout={handleLogout}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FBF9F4] dark:bg-stone-950 text-[#2c3e35] dark:text-stone-200 font-sans flex flex-col antialiased transition-colors duration-300">
      
      {/* Portal Announcement Banner */}
      {portalSettings?.announcementBanner && portalSettings?.bannerType !== 'none' && (
        <div id="portal-announcement-banner" className={`text-center py-2 px-4 text-xs font-semibold flex items-center justify-center gap-2 select-none shadow-sm transition border-b leading-tight z-40 lg:ml-[280px] ${
          portalSettings.bannerType === 'info' 
            ? 'bg-blue-50 dark:bg-blue-950/30 text-blue-800 dark:text-blue-300 border-blue-200 dark:border-blue-900/40'
            : portalSettings.bannerType === 'warning'
              ? 'bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-900/40'
              : 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-950/40'
        }`}>
          <span className="h-1.5 w-1.5 rounded-full bg-current animate-pulse shrink-0" />
          <span><b>ANNOUNCEMENT:</b> {portalSettings.announcementBanner}</span>
        </div>
      )}
      
      {/* Mobile Top Navigation Headbar */}
      <header id="mobile-top-bar" className="lg:hidden flex items-center justify-between bg-(--brand-deep) text-white py-2 px-4 sticky top-0 z-30">
        <div className="flex items-center gap-2">
          <button
            id="mobile-menu-toggle"
            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
            className="p-2 -ml-2 text-gray-300 hover:text-white rounded-lg min-w-[44px] min-h-[44px] flex items-center justify-center cursor-pointer transition"
            aria-label={isSidebarOpen ? "Close menu" : "Open menu"}
            aria-expanded={isSidebarOpen}
            aria-controls="portal-sidebar"
          >
            {isSidebarOpen ? <X className="h-6 w-6 text-(--brand-light)" /> : <Menu className="h-6 w-6 text-(--brand-light)" />}
          </button>
          
          <div className="flex items-center gap-2 select-none">
            <Sprout className="h-5 w-5 text-(--brand-soft)" aria-hidden="true" />
            <span className="font-bold text-base text-white">{portalSettings?.logoText || displayName(branding)}</span>
          </div>
        </div>
        
        <div className="flex items-center">
          <NotificationBell user={currentUser} token={authToken} refreshSignal={refreshSignal} />
        </div>
      </header>

      {/* Sidebar fixed nav boundary */}
      <Sidebar 
        user={currentUser} 
        activeTab={
          activeTab === 'farm-detail'
            ? 'dashboard'
            : activeTab === 'investor-profile'
              ? investorProfileReturnTab
              : activeTab
        } 
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        setActiveTab={(tab) => {
          handleNavigate(tab);
          setIsSidebarOpen(false);
        }} 
        onLogout={handleLogout} 
        onChangePassword={() => {
          setIsSidebarOpen(false);
          setIsChangePasswordOpen(true);
        }}
        logoText={portalSettings?.logoText || displayName(branding)}
        onInstallApp={handleInstallApp}
        isDarkMode={isDarkMode}
        onToggleDarkMode={() => setIsDarkMode(!isDarkMode)}
      />

      {/* Mobile Sidebar backdrop */}
      {isSidebarOpen && (
        <div 
          className="fixed inset-0 bg-(--brand-ink)/60 backdrop-blur-sm z-45 lg:hidden touch-none overscroll-none"
          onClick={() => setIsSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Main Container workspace */}
      <div className="flex-1 lg:pl-[240px] w-full min-h-screen">
        <main id="main-content" className="p-4 sm:p-6 lg:px-10 lg:py-8 max-w-[1200px] space-y-6 pb-16 w-full">
        
        {/* Mobile Global Search Bar */}
        <div id="mobile-search-container" className="lg:hidden w-full">
          <GlobalSearch 
            token={authToken} 
            user={currentUser} 
            onSelectFarm={handleSelectFarm} 
            setActiveTab={setActiveTab} 
          />
        </div>

        {/* Desktop top bar: search and notifications */}
        <div className="hidden lg:flex items-center justify-end gap-3">
          <div id="global-search-container" className="w-full max-w-sm">
            <GlobalSearch
              token={authToken}
              user={currentUser}
              onSelectFarm={handleSelectFarm}
              setActiveTab={setActiveTab}
            />
          </div>
          <NotificationBell user={currentUser} token={authToken} refreshSignal={refreshSignal} />
        </div>

        {/* Dynamic workspace router */}
        {activeTab === 'dashboard' && (
          <>
            {currentUser.role === UserRole.ADMIN && (
              <AdminDashboard 
                user={currentUser} 
                token={authToken} 
                onNavigate={handleNavigate}
                onSelectFarm={handleSelectFarm}
                onSelectInvestor={(investorId) => handleSelectInvestor(investorId, 'dashboard')}
                triggerRefreshSignal={triggerRefreshSignal}
                refreshSignal={refreshSignal}
              />
            )}
            {currentUser.role === UserRole.FARM_MANAGER && (
              <ManagerDashboard 
                user={currentUser} 
                token={authToken} 
                onSelectFarm={handleSelectFarm}
                triggerRefreshSignal={triggerRefreshSignal}
                refreshSignal={refreshSignal}
              />
            )}
            {currentUser.role === UserRole.INVESTOR && (
              <InvestorDashboard 
                user={currentUser} 
                token={authToken} 
                onOpenPayouts={() => handleNavigate('financials')}
                onSelectFarm={handleSelectFarm}
                refreshSignal={refreshSignal}
              />
            )}
          </>
        )}

        {activeTab === 'farm-detail' && selectedFarmId && (
          <FarmDetail 
            user={currentUser}
            token={authToken}
            farmId={selectedFarmId}
            onBack={handleBackToDashboard}
            onSelectInvestor={
              currentUser.role === UserRole.ADMIN
                ? (investorId) => handleSelectInvestor(investorId, 'farm-detail')
                : undefined
            }
            refreshSignal={refreshSignal}
          />
        )}

        {/* FINANCIAL LEDGER TAB - Enforce Manager-Level Block */}
        {activeTab === 'financials' && (
          currentUser.role === UserRole.FARM_MANAGER ? (
            <div className="p-8 bg-red-50 border-l-4 border-red-500 rounded-xl flex items-start gap-3">
              <ShieldAlert className="text-red-500 h-6 w-6 shrink-0 mt-0.5" />
              <div>
                <h3 className="font-sans font-bold text-sm text-red-800">403 Operational Security Violation</h3>
                <p className="text-xs text-red-700 mt-1 max-w-xl">
                  Regulatory clearance policies restrict farm manager supervisors from auditing or reviewing investment payouts ledger records. Please direct requests to the system administrator.
                </p>
              </div>
            </div>
          ) : (
            <FinancialsView 
              user={currentUser} 
              token={authToken} 
              refreshSignal={refreshSignal} 
            />
          )
        )}

        {/* BACKGROUND TRIGGERS EMAIL OUTBOX TAB */}
        {activeTab === 'outbox' && (
          currentUser.role === UserRole.INVESTOR ? (
            <OwnerMessages token={authToken} />
          ) : (
            <EmailOutbox
              token={authToken}
              refreshSignal={refreshSignal}
              role={currentUser.role}
            />
          )
        )}

        {/* PRIVACY & DATA PROTECTION CENTRE (all roles) */}
        {activeTab === 'ownership' && currentUser.role === UserRole.ADMIN && (
          <OwnershipOverview
            token={authToken}
            onSelectFarm={handleSelectFarm}
            onSelectInvestor={investorId => handleSelectInvestor(investorId, 'ownership')}
          />
        )}

        {activeTab === 'privacy' && (
          <PrivacyCenter
            user={currentUser}
            token={authToken}
            onUserUpdated={user => {
              handleUserUpdated(user);
              setPrivacyRefresh(n => n + 1);
            }}
          />
        )}

        {/* SUPER ADMIN CORE CONTROL CONSOLE SETTINGS TAB */}
        {activeTab === 'settings' && (
          currentUser.role !== UserRole.ADMIN ? (
            <div className="p-8 bg-red-50 border-l-4 border-red-500 rounded-xl flex items-start gap-3">
              <ShieldAlert className="text-red-500 h-6 w-6 shrink-0 mt-0.5" />
              <div>
                <h3 className="font-sans font-bold text-sm text-red-800">403 Access Unauthorized</h3>
                <p className="text-xs text-red-700 mt-1 max-w-xl">
                  Only Super Administrators have authorized clearance to manage global system configurations, database mode status, and role credential management panels.
                </p>
              </div>
            </div>
          ) : (
            <SettingsView 
              user={currentUser} 
              token={authToken} 
              triggerRefreshSignal={triggerRefreshSignal} 
              refreshSignal={refreshSignal} 
            />
          )
        )}

        {/* INVESTORS DIRECTORY MANAGEMENT TAB */}
        {activeTab === 'investors' && (
          (currentUser.role !== UserRole.ADMIN && currentUser.role !== UserRole.FARM_MANAGER) ? (
            <div className="p-8 bg-red-50 border-l-4 border-red-500 rounded-xl flex items-start gap-3">
              <ShieldAlert className="text-red-500 h-6 w-6 shrink-0 mt-0.5" />
              <div>
                <h3 className="font-sans font-bold text-sm text-red-800">403 Access Unauthorized</h3>
                <p className="text-xs text-red-700 mt-1 max-w-xl">
                  You do not have administrative clearance to access the interactive investors directory.
                </p>
              </div>
            </div>
          ) : (
            <InvestorsView 
              user={currentUser} 
              token={authToken} 
              refreshSignal={refreshSignal}
              triggerRefreshSignal={triggerRefreshSignal}
              onSelectInvestor={
                currentUser.role === UserRole.ADMIN
                  ? (investorId) => handleSelectInvestor(investorId, 'investors')
                  : undefined
              }
            />
          )
        )}

        {/* DEDICATED INVESTOR PROFILE PAGE (Admin Only) */}
        {activeTab === 'investor-profile' && selectedInvestorId && (
          currentUser.role !== UserRole.ADMIN ? (
            <div className="p-8 bg-red-50 border-l-4 border-red-500 rounded-xl flex items-start gap-3">
              <ShieldAlert className="text-red-500 h-6 w-6 shrink-0 mt-0.5" />
              <div>
                <h3 className="font-sans font-bold text-sm text-red-800">403 Access Unauthorized</h3>
                <p className="text-xs text-red-700 mt-1 max-w-xl">
                  Only Administrators can inspect detailed investor portfolio profiles and financial returns.
                </p>
              </div>
            </div>
          ) : (
            <InvestorProfileView
              investorId={selectedInvestorId}
              token={authToken}
              onBack={handleBackFromInvestorProfile}
              onSelectFarm={handleSelectFarm}
              refreshSignal={refreshSignal}
            />
          )
        )}



        </main>
      </div>

      {/* Opened from the admin dashboard's "New" menu */}
      {currentUser.role === UserRole.ADMIN && <FarmUpdateDialog token={authToken} onPosted={triggerRefreshSignal} />}

      {/* Onboarding Tour Sequence for Investors */}
      <OnboardingTour 
        user={currentUser} 
        isOpen={isTourOpen} 
        onClose={() => setIsTourOpen(false)} 
      />

      {isChangePasswordOpen && (
        <ChangePasswordModal
          token={authToken}
          forced={false}
          onSuccess={handlePasswordChanged}
          onClose={() => setIsChangePasswordOpen(false)}
          onLogout={handleLogout}
        />
      )}

      {/* PWA Installation Guide Dialog */}
      {isInstallModalOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div 
            className="bg-white dark:bg-stone-900 border border-(--brand-mid)/20 dark:border-stone-800 rounded-2xl w-full max-w-md p-6 md:p-8 shadow-2xl relative overflow-hidden text-stone-800 dark:text-stone-100 animate-in fade-in zoom-in duration-200"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-dialog-title"
          >
            <button
              onClick={() => setIsInstallModalOpen(false)}
              className="absolute top-4 right-4 p-2 rounded-full hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 transition-colors"
              aria-label="Close installation guide"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="p-3 bg-(--brand-dark)/10 dark:bg-(--brand-light)/10 rounded-xl text-(--brand-dark) dark:text-(--brand-light)">
                <Smartphone className="h-6 w-6" />
              </div>
              <div>
                <h3 id="pwa-dialog-title" className="font-sans font-bold text-lg md:text-xl text-(--brand-dark) dark:text-emerald-400">
                  Install Farm Portal App
                </h3>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  Progressive Web App (PWA)
                </p>
              </div>
            </div>

            <p className="text-sm leading-relaxed mb-6 text-stone-600 dark:text-stone-300">
              Access the premium portal instantly from your device's home screen. Enjoy faster load times, fullscreen workspace, and offline capabilities.
            </p>

            <div className="space-y-4 max-h-[280px] overflow-y-auto pr-1">
              {/* Contextual warning for iframe */}
              {window.self !== window.top && (
                <div className="p-3 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 rounded-lg text-xs text-amber-800 dark:text-amber-300">
                  <p className="font-semibold flex items-center gap-1.5 mb-1 text-amber-900 dark:text-amber-200">
                    <ExternalLink className="h-3.5 w-3.5" />
                    Viewing inside Preview Frame
                  </p>
                  <p>
                    Browsers restrict installation triggers inside frame layouts. Please open the portal in a new tab to trigger the installation natively.
                  </p>
                </div>
              )}

              {/* Android Chrome */}
              <div className="p-3.5 bg-stone-50 dark:bg-stone-800/40 rounded-lg border border-stone-100 dark:border-stone-800">
                <h4 className="font-semibold text-xs text-(--brand-dark) dark:text-emerald-400 flex items-center gap-2 mb-1.5">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950 text-[10px] font-bold text-emerald-800 dark:text-emerald-300">1</span>
                  Android (Chrome)
                </h4>
                <p className="text-xs text-stone-600 dark:text-stone-400 leading-normal pl-7">
                  Tap the <strong className="text-stone-800 dark:text-stone-200">three-dot menu icon</strong> at the top right of Chrome and select <strong className="text-(--brand-dark) dark:text-emerald-400">"Add to Home screen"</strong> or <strong className="text-(--brand-dark) dark:text-emerald-400">"Install app"</strong>.
                </p>
              </div>

              {/* iOS Safari */}
              <div className="p-3.5 bg-stone-50 dark:bg-stone-800/40 rounded-lg border border-stone-100 dark:border-stone-800">
                <h4 className="font-semibold text-xs text-(--brand-dark) dark:text-emerald-400 flex items-center gap-2 mb-1.5">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950 text-[10px] font-bold text-emerald-800 dark:text-emerald-300">2</span>
                  iPhone & iPad (Safari)
                </h4>
                <p className="text-xs text-stone-600 dark:text-stone-400 leading-normal pl-7">
                  Tap the <strong className="text-stone-800 dark:text-stone-200">Share button</strong> (square with up arrow), scroll down, and select <strong className="text-(--brand-dark) dark:text-emerald-400">"Add to Home Screen"</strong>.
                </p>
              </div>

              {/* Desktop PC */}
              <div className="p-3.5 bg-stone-50 dark:bg-stone-800/40 rounded-lg border border-stone-100 dark:border-stone-800">
                <h4 className="font-semibold text-xs text-(--brand-dark) dark:text-emerald-400 flex items-center gap-2 mb-1.5">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950 text-[10px] font-bold text-emerald-800 dark:text-emerald-300">3</span>
                  Desktop PC (Chrome/Edge)
                </h4>
                <p className="text-xs text-stone-600 dark:text-stone-400 leading-normal pl-7">
                  Click the <strong className="text-(--brand-dark) dark:text-emerald-400">Install icon</strong> (computer screen with a down arrow) on the right side of the URL address bar.
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-col sm:flex-row gap-3 pt-4 border-t border-stone-100 dark:border-stone-800">
              <a 
                href={window.location.href} 
                target="_blank" 
                rel="noopener noreferrer"
                className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg text-xs font-semibold bg-(--brand-dark) hover:bg-(--brand-mid) text-white transition-all duration-300 shadow-md text-center cursor-pointer"
              >
                <ExternalLink className="h-4 w-4" />
                <span>Open Standalone Tab</span>
              </a>
              <button
                onClick={() => setIsInstallModalOpen(false)}
                className="flex-1 px-4 py-3 rounded-lg text-xs font-medium bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 transition-all text-center"
              >
                Got it, Thanks!
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
