import React from 'react';
import { CheckCircle2 } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="bg-slate-900 text-slate-400 py-6 border-t border-slate-800 mt-auto">
      <div className="max-w-7xl mx-auto px-4 flex flex-col md:flex-row justify-between items-center gap-3 md:gap-4 text-xs text-center md:text-left">
        <p>© 2025 CampusCert Pro. Centralized Certificate Generation & Management System for College Events.</p>
        <div className="flex flex-wrap justify-center gap-x-4 gap-y-2 sm:gap-6">
          <a href="/pricing" className="text-slate-300 hover:text-white transition font-medium">Pricing</a>
          <span className="text-emerald-400 flex items-center gap-1 font-medium"><CheckCircle2 className="w-3.5 h-3.5" /> System Operational</span>
          <span>MongoDB Connected</span>
          <span>Node.js Backend</span>
        </div>
      </div>
    </footer>
  );
    }