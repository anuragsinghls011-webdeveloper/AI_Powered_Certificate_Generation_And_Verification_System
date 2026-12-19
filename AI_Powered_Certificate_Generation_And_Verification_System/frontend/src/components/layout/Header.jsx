import React, { useState } from 'react';
import { Award, Wand2, Rocket, Building2, Menu, X } from 'lucide-react';
import UserMenu from '../../auth/UserMenu';
import { useAuth } from '../../auth/AuthContext';

export default function Header({ activeTab, setActiveTab, certificateCount }) {
  const { membership, hasPermission, organization } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const canReport = ['admin', 'super_admin'].includes(membership?.role);

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', testId: 'nav-dashboard' },
    { id: 'events', label: 'Events', testId: 'nav-events' },
    { id: 'bulk', label: 'Bulk Generator', testId: 'nav-bulk' },
    { id: 'bulk-studio', label: 'Bulk Studio', testId: 'nav-bulk-studio', icon: Rocket, activeClass: 'bg-indigo-600 text-white shadow' },
    { id: 'repository', label: `Repository${certificateCount == null ? '' : ` (${certificateCount})`}`, testId: 'nav-repository' },
    ...(canReport ? [{ id: 'reports', label: 'Event Reports', testId: 'nav-reports', ariaCurrent: true }] : []),
    { id: 'design', label: 'Design Studio', testId: 'nav-design-studio', icon: Wand2 },
    { id: 'verify', label: 'Verify Portal', testId: 'nav-verify' },
    ...(hasPermission('members.manage') ? [{ id: 'team', label: 'Team', testId: 'nav-team' }] : [])
  ];

  const handleNav = (id) => {
    setActiveTab(id);
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 bg-slate-900/95 backdrop-blur text-white shadow-md border-b border-slate-800">
      <div className="max-w-7xl mx-auto px-3 sm:px-4 py-3 sm:py-4 flex flex-wrap justify-between items-center gap-3 sm:gap-4">
        {/* Brand */}
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
          <div className="bg-brand-600 p-2 sm:p-2.5 rounded-xl shadow-inner text-white shrink-0">
            <Award className="w-6 h-6 sm:w-8 sm:h-8" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-2xl font-bold font-serif tracking-tight truncate">CampusCert Pro</h1>
            <p className="hidden sm:block text-xs text-slate-400 truncate">Centralized Certificate Generation & Management System</p>
          </div>

          {organization && (
            <div className="hidden md:flex items-center gap-2 ml-4 pl-4 md:ml-6 md:pl-6 border-l border-slate-700 animate-fade-in min-w-0">
              <div className="bg-slate-800 p-1.5 rounded-lg border border-slate-700 shadow-sm shrink-0">
                <Building2 className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">Workspace</span>
                <span className="text-sm font-bold text-slate-100 tracking-wide truncate max-w-[180px]">{organization.name}</span>
              </div>
            </div>
          )}
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <UserMenu />
          <button
            type="button"
            data-testid="mobile-menu-toggle"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((o) => !o)}
            className="lg:hidden p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Desktop Nav */}
        <nav aria-label="Main navigation" className="hidden lg:flex order-3 w-full flex-wrap items-center gap-1 sm:gap-2 bg-slate-800 p-1 rounded-xl border border-slate-700">
          {navItems.map(({ id, label, testId, icon: Icon, activeClass, ariaCurrent }) => (
            <button
              key={id}
              data-testid={testId}
              aria-current={ariaCurrent && activeTab === id ? 'page' : undefined}
              onClick={() => handleNav(id)}
              className={`px-3 py-2 rounded-lg text-sm font-medium transition flex items-center gap-1.5 whitespace-nowrap ${
                activeTab === id ? (activeClass || 'bg-brand-600 text-white shadow') : 'text-slate-300 hover:text-white hover:bg-slate-700/50'
              }`}
            >
              {Icon && <Icon className="w-4 h-4 shrink-0" />}
              {label}
            </button>
          ))}
        </nav>

        {/* Mobile Drawer Nav */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="lg:hidden order-3 w-full bg-slate-800 p-2 rounded-xl border border-slate-700 shadow-xl space-y-1 max-h-[70dvh] overflow-y-auto"
          >
            {organization && (
              <div className="md:hidden flex items-center gap-2 px-3 py-2 mb-1 rounded-lg bg-slate-900/60 border border-slate-700/70">
                <Building2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider leading-tight">Workspace</p>
                  <p className="text-xs font-bold text-slate-100 truncate">{organization.name}</p>
                </div>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
              {navItems.map(({ id, label, testId, icon: Icon, activeClass, ariaCurrent }) => (
                <button
                  key={id}
                  data-testid={`${testId}-mobile`}
                  aria-current={ariaCurrent && activeTab === id ? 'page' : undefined}
                  onClick={() => handleNav(id)}
                  className={`w-full text-left px-3.5 py-2.5 rounded-lg text-sm font-medium transition flex items-center gap-2 ${
                    activeTab === id ? (activeClass || 'bg-brand-600 text-white shadow') : 'text-slate-200 hover:bg-slate-700/70'
                  }`}
                >
                  {Icon && <Icon className="w-4 h-4 shrink-0" />}
                  {label}
                </button>
              ))}
            </div>
          </nav>
        )}
      </div>
    </header>
  );
}
