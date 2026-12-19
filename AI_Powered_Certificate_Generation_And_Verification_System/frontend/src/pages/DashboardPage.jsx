import React from 'react';
import {
  Award, Calendar, FileText, ShieldCheck, Plus, Download,
  Sparkles, Layers
} from 'lucide-react';

export default function DashboardPage({
  analytics, events, certificates, setActiveTab,
  setBulkData, bulkData, setPreviewCert, apiBase
}) {
  return (
    <div data-testid="dashboard-view" className="space-y-6 sm:space-y-8">
      <div className="bg-gradient-to-r from-brand-900 via-brand-700 to-indigo-800 rounded-2xl sm:rounded-3xl p-5 sm:p-8 text-white shadow-xl relative overflow-hidden">
        <div className="hidden sm:block absolute right-0 top-0 opacity-10 translate-x-10 -translate-y-10 pointer-events-none">
          <Award className="w-72 h-72 md:w-96 md:h-96" />
        </div>
        <div className="relative z-10 max-w-2xl">
          <span className="inline-block bg-brand-500/30 border border-brand-400/30 text-brand-100 text-[11px] sm:text-xs px-3 py-1 rounded-full uppercase font-semibold tracking-wider">
            Automated Academic & Event Issuance
          </span>
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold font-serif mt-3 leading-tight">Streamline College Certificates with QR Verification</h2>
          <p className="text-slate-200 mt-2 text-xs sm:text-sm md:text-base">
            Automate the creation, bulk issuance, digital signatures, and instant QR verification for workshops, hackathons, conferences, and seminars.
          </p>
          <div className="mt-5 sm:mt-6 flex flex-col sm:flex-row flex-wrap gap-3 sm:gap-4">
            <button 
              data-testid="goto-bulk-btn"
              onClick={() => setActiveTab('bulk')}
              className="w-full sm:w-auto justify-center bg-white text-brand-900 font-semibold px-5 sm:px-6 py-3 rounded-xl shadow-lg hover:bg-slate-100 transition flex items-center gap-2 text-sm sm:text-base"
            >
              <Plus className="w-5 h-5 text-brand-600 shrink-0" /> Generate Bulk Certificates
            </button>
            <button 
              data-testid="goto-verify-btn"
              onClick={() => setActiveTab('verify')}
              className="w-full sm:w-auto justify-center bg-brand-600/60 border border-white/30 text-white font-semibold px-5 sm:px-6 py-3 rounded-xl hover:bg-brand-600 transition flex items-center gap-2 text-sm sm:text-base"
            >
              <ShieldCheck className="w-5 h-5 shrink-0" /> Verify a Certificate
            </button>
          </div>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
        <div data-testid="stat-total-certs" className="bg-white p-4 sm:p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col sm:flex-row items-start sm:items-center gap-2.5 sm:gap-4">
          <div className="p-2.5 sm:p-4 bg-blue-50 text-brand-600 rounded-xl sm:rounded-2xl shrink-0">
            <Award className="w-6 h-6 sm:w-8 sm:h-8" />
          </div>
          <div className="min-w-0">
            <p className="text-xs sm:text-sm text-slate-500 font-medium">Total Issued</p>
            <h3 className="text-xl sm:text-2xl font-bold text-slate-900">{analytics?.total_certificates || 0}</h3>
          </div>
        </div>

        <div data-testid="stat-events" className="bg-white p-4 sm:p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col sm:flex-row items-start sm:items-center gap-2.5 sm:gap-4">
          <div className="p-2.5 sm:p-4 bg-emerald-50 text-emerald-600 rounded-xl sm:rounded-2xl shrink-0">
            <Calendar className="w-6 h-6 sm:w-8 sm:h-8" />
          </div>
          <div className="min-w-0">
            <p className="text-xs sm:text-sm text-slate-500 font-medium">College Events</p>
            <h3 className="text-xl sm:text-2xl font-bold text-slate-900">{analytics?.total_events || 0}</h3>
          </div>
        </div>

        <div data-testid="stat-templates" className="bg-white p-4 sm:p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col sm:flex-row items-start sm:items-center gap-2.5 sm:gap-4">
          <div className="p-2.5 sm:p-4 bg-purple-50 text-purple-600 rounded-xl sm:rounded-2xl shrink-0">
            <Layers className="w-6 h-6 sm:w-8 sm:h-8" />
          </div>
          <div className="min-w-0">
            <p className="text-xs sm:text-sm text-slate-500 font-medium">Templates</p>
            <h3 className="text-xl sm:text-2xl font-bold text-slate-900">{analytics?.total_templates || 0}</h3>
          </div>
        </div>

        <div data-testid="stat-active" className="bg-white p-4 sm:p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col sm:flex-row items-start sm:items-center gap-2.5 sm:gap-4">
          <div className="p-2.5 sm:p-4 bg-amber-50 text-amber-600 rounded-xl sm:rounded-2xl shrink-0">
            <ShieldCheck className="w-6 h-6 sm:w-8 sm:h-8" />
          </div>
          <div className="min-w-0">
            <p className="text-xs sm:text-sm text-slate-500 font-medium">Active & Valid</p>
            <h3 className="text-xl sm:text-2xl font-bold text-slate-900">{analytics?.active_certificates || 0}</h3>
          </div>
        </div>
      </div>

      {/* Recent Certificates & Events Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 sm:gap-8">
        <div className="lg:col-span-2 bg-white rounded-2xl shadow-sm border border-slate-200 p-4 sm:p-6 min-w-0">
          <div className="flex justify-between items-center gap-2 mb-5 sm:mb-6">
            <h3 className="text-base sm:text-lg font-bold font-serif text-slate-900 flex items-center gap-2 min-w-0">
              <Sparkles className="w-5 h-5 text-brand-600 shrink-0" /> <span className="truncate">Recent Issued Certificates</span>
            </h3>
            <button 
              onClick={() => setActiveTab('repository')}
              className="text-xs sm:text-sm text-brand-600 hover:text-brand-700 font-semibold whitespace-nowrap shrink-0"
            >
              View All →
            </button>
          </div>
          {certificates.length === 0 ? (
            <div className="text-center py-10 sm:py-12 text-slate-400">
              <FileText className="w-12 h-12 mx-auto mb-3 opacity-40" />
              <p className="text-sm">No certificates issued yet. Go to Bulk Generator to issue certificates.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {certificates.slice(0, 5).map((cert) => (
                <div key={cert.cert_id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 sm:p-4 rounded-xl border border-slate-100 bg-slate-50/50 hover:bg-slate-50 transition min-w-0">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 truncate">{cert.recipient_name}</p>
                    <p className="text-xs text-slate-500 truncate">{cert.event_title} • <span className="text-brand-600 font-medium">{cert.role}</span></p>
                  </div>
                  <div className="flex items-center justify-between sm:justify-end gap-2 sm:gap-3 shrink-0">
                    <span className="text-[11px] sm:text-xs font-mono bg-slate-200 text-slate-700 px-2 sm:px-2.5 py-1 rounded-md truncate max-w-[190px] sm:max-w-none">{cert.cert_id}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button 
                        data-testid={`preview-cert-${cert.cert_id}`}
                        onClick={() => setPreviewCert(cert)}
                        className="p-2 text-brand-600 hover:bg-brand-50 rounded-lg transition"
                        title="Preview Certificate"
                      >
                        <FileText className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => {
                          import('../services/api').then(module => {
                            module.downloadCertificatePdf(cert.cert_id);
                          });
                        }}
                        className="p-2 text-emerald-600 hover:bg-emerald-50 rounded-lg transition"
                        title="Download PDF"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Quick Events Panel */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4 sm:p-6 flex flex-col justify-between min-w-0">
          <div>
            <h3 className="text-lg font-bold font-serif text-slate-900 mb-4 flex items-center gap-2">
              <Calendar className="w-5 h-5 text-emerald-600" /> Active Events
            </h3>
            <div className="space-y-3">
              {events.map((ev) => (
                <div key={ev.id} className="p-3 rounded-xl border border-slate-100 bg-slate-50">
                  <div className="flex justify-between items-start">
                    <span className="text-xs font-semibold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded">{ev.category}</span>
                    <span className="text-xs text-slate-500">{ev.date}</span>
                  </div>
                  <h4 className="font-bold text-slate-800 text-sm mt-1">{ev.title}</h4>
                  <p className="text-xs text-slate-500 mt-0.5">Organizer: {ev.organizer}</p>
                </div>
              ))}
            </div>
          </div>
          <button 
            onClick={() => setActiveTab('events')}
            className="mt-6 w-full py-2.5 bg-slate-900 text-white rounded-xl text-sm font-semibold hover:bg-slate-800 transition flex items-center justify-center gap-2"
          >
            <Plus className="w-4 h-4" /> Manage & Add Events
          </button>
        </div>
      </div>
    </div>
  );
}
