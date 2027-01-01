import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { API } from './services/api';
import useNotification from './hooks/useNotification';

import Header from './components/layout/Header';
import Footer from './components/layout/Footer';
import Notification from './components/layout/Notification';
import VerifyPage from './pages/VerifyPage';
import LandingPage from './pages/LandingPage';
import { downloadEventReport, reportError } from './services/eventReports';
import { useAuth } from './auth/AuthContext';
import ErrorBoundary from './components/common/ErrorBoundary';

const PricingPage = React.lazy(() => import('./pages/PricingPage'));

const PreviewModal = React.lazy(() => import('./components/certificates/PreviewModal'));
const DashboardPage = React.lazy(() => import('./pages/DashboardPage'));
const EventsPage = React.lazy(() => import('./pages/EventsPage'));
const BulkGeneratorPage = React.lazy(() => import('./pages/BulkGeneratorPage'));
const RepositoryPage = React.lazy(() => import('./pages/RepositoryPage'));
const TeamPage = React.lazy(() => import('./pages/TeamPage'));
const EventReportsPage = React.lazy(() => import('./pages/EventReportsPage'));
const DesignStudio = React.lazy(() => import('./studio/DesignStudio'));
const BulkStudio = React.lazy(() => import('./BulkStudio'));
const AuthPages = React.lazy(() => import('./auth/AuthPages'));

export default function App() {
  const { user, membership } = useAuth();
  const [activeTab, setActiveTab] = useState(() => {
    const path = window.location.pathname.toLowerCase();
    if (path.startsWith('/verify')) return 'verify';
    if (path.startsWith('/events')) return 'events';
    if (path.startsWith('/bulk-studio')) return 'bulk-studio';
    if (path.startsWith('/bulk')) return 'bulk';
    if (path.startsWith('/repository')) return 'repository';
    if (path.startsWith('/design')) return 'design';
    if (path.startsWith('/team')) return 'team';
    if (window.location.hash === '#reports' || path.startsWith('/reports')) return 'reports';
    return 'dashboard';
  });
  const authPath = window.location.pathname.replace(/\/$/, '');
  if (authPath === '/auth/reset-password' || authPath === '/auth/forgot-password') {
    return <React.Suspense fallback={<div role="status">Loading password reset...</div>}>
      <AuthPages initialMode={authPath === '/auth/reset-password' ? 'reset' : 'forgot'} onBack={() => window.location.replace('/')} />
    </React.Suspense>;
  }
  return <Workspace activeTab={activeTab} setActiveTab={setActiveTab} key={JSON.stringify([user?.id, membership?.organization_id])} />;
}

function Workspace({ activeTab, setActiveTab }) {
  const { user, membership, loading: authLoading } = useAuth();
  const [events, setEvents] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [certificates, setCertificates] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [generationJob, setGenerationJob] = useState(null);
  const [loading, setLoading] = useState(false);
  const { notification, showNotification } = useNotification();
  const [showAuth, setShowAuth] = useState(() => {
    const path = window.location.pathname.toLowerCase();
    const search = window.location.search.toLowerCase();
    return path.startsWith('/auth') || search.includes('token=') || search.includes('mode=login') || search.includes('mode=register');
  });
  const [authMode, setAuthMode] = useState(() => {
    const path = window.location.pathname.toLowerCase();
    const search = window.location.search.toLowerCase();
    if (path.includes('reset-password') || search.includes('token=')) return 'reset';
    if (path.includes('register') || search.includes('mode=register')) return 'register';
    if (path.includes('forgot') || search.includes('mode=forgot')) return 'forgot';
    return 'login';
  });
  const [showVerifyPublic, setShowVerifyPublic] = useState(() => {
    const path = window.location.pathname.toLowerCase();
    const search = window.location.search.toLowerCase();
    return path.startsWith('/verify') || search.includes('verify=') || search.includes('cert_id=');
  });
  const [showPricingPublic, setShowPricingPublic] = useState(() => {
    const path = window.location.pathname.replace(/\/$/, '').toLowerCase();
    return path === '/pricing' || path.startsWith('/pricing/');
  });

  // Sync public routes on browser Back/Forward
  useEffect(() => {
    const handlePopState = () => {
      const path = window.location.pathname.replace(/\/$/, '').toLowerCase();
      const search = window.location.search.toLowerCase();
      const isPricing = path === '/pricing' || path.startsWith('/pricing/');
      const isVerify = path.startsWith('/verify') || search.includes('verify=') || search.includes('cert_id=');
      const isAuth = path.startsWith('/auth') || search.includes('mode=login') || search.includes('mode=register');
      setShowPricingPublic(isPricing);
      setShowVerifyPublic(!isPricing && isVerify);
      setShowAuth(!isPricing && !isVerify && isAuth);
      if (isAuth) {
        if (path.includes('register') || search.includes('mode=register')) setAuthMode('register');
        else if (path.includes('forgot') || search.includes('mode=forgot')) setAuthMode('forgot');
        else if (path.includes('reset-password') || search.includes('token=')) setAuthMode('reset');
        else setAuthMode('login');
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const openPublicHome = (sectionId) => {
    setShowPricingPublic(false);
    setShowVerifyPublic(false);
    setShowAuth(false);
    const targetUrl = sectionId ? `/#${sectionId}` : '/';
    if (window.location.pathname !== '/' || window.location.search || window.location.hash !== (sectionId ? `#${sectionId}` : '')) {
      window.history.pushState(null, '', targetUrl);
    }
    if (sectionId) {
      window.setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } else {
      window.scrollTo(0, 0);
    }
  };

  const openPricingPublic = (sectionId) => {
    setShowVerifyPublic(false);
    setShowAuth(false);
    setShowPricingPublic(true);
    const nextUrl = sectionId ? `/pricing#${sectionId}` : '/pricing';
    if (window.location.pathname + window.location.hash !== nextUrl) {
      window.history.pushState(null, '', nextUrl);
    }
    if (sectionId) {
      window.setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
    } else {
      window.scrollTo(0, 0);
    }
  };

  const openVerifyPublic = () => {
    setShowPricingPublic(false);
    setShowAuth(false);
    setShowVerifyPublic(true);
    if (!window.location.pathname.toLowerCase().startsWith('/verify')) {
      window.history.pushState(null, '', '/verify');
    }
    window.scrollTo(0, 0);
  };

  const openAuthPublic = (mode, planId, billing, currency) => {
    setShowPricingPublic(false);
    setShowVerifyPublic(false);
    setAuthMode(mode);
    setShowAuth(true);
    const params = new URLSearchParams();
    if (mode === 'register' && planId) {
      params.set('plan', planId);
      if (billing) params.set('billing', billing);
      if (currency) params.set('currency', currency);
    }
    const qs = params.toString();
    const nextUrl = mode === 'register' ? `/auth/register${qs ? `?${qs}` : ''}` : `/auth/${mode}`;
    window.history.pushState(null, '', nextUrl);
    window.scrollTo(0, 0);
  };

  // Event form state
  const [newEvent, setNewEvent] = useState({
    title: '',
    category: 'Workshop',
    date: new Date().toISOString().split('T')[0],
    description: '',
    organizer: '',
    location: 'Main Campus Auditorium'
  });

  // Bulk Generator State
  const [bulkData, setBulkData] = useState({
    event_id: '',
    template_id: '',
    participantsText: 'John Doe, john@example.com, Winner, First Place\nJane Smith, jane@example.com, Participant, Completed Successfully',
    issue_date: new Date().toISOString().split('T')[0]
  });

  // Selected certificate for preview modal
  const [previewCert, setPreviewCert] = useState(null);

  const reportsOpen = activeTab === 'reports';
  const [revision, refreshPage] = React.useReducer(value => value + 1, 0);
  useEffect(() => {
    if (!user || authLoading || showPricingPublic) return;
    const controller = new AbortController();
    const retryTimers = new Set();
    const load = (path, apply, attempt = 0) => axios.get(API + path, { signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) apply(data); })
      .catch(err => {
        if (controller.signal.aborted) return;
        const status = err.response?.status;
        const isTransient = !status || status === 502 || status === 503 || status === 504;
        if (isTransient && attempt < 2) {
          const timerId = setTimeout(() => {
            retryTimers.delete(timerId);
            if (!controller.signal.aborted) load(path, apply, attempt + 1);
          }, (attempt + 1) * 1500);
          retryTimers.add(timerId);
          return;
        }
        showNotification(err.response?.data?.error || 'Unable to load workspace data', 'error');
      });

    if (['dashboard', 'events', 'bulk', 'repository'].includes(activeTab)) {
      load('/events', rows => {
        setEvents(rows);
        if (rows.length) setBulkData(prev => prev.event_id ? prev : { ...prev, event_id: rows[0].id });
      });
    }
    if (activeTab === 'dashboard') {
      load('/analytics', setAnalytics);
      load('/certificates?limit=5&view=list', setCertificates);
    }
    if (activeTab === 'bulk') {
      load('/templates?view=picker', rows => {
        setTemplates(rows);
        if (rows.length) setBulkData(prev => prev.template_id ? prev : { ...prev, template_id: rows[0].id });
      });
    }
    return () => {
      controller.abort();
      retryTimers.forEach(clearTimeout);
      retryTimers.clear();
    };
  }, [activeTab, authLoading, user?.id, revision, showNotification, showPricingPublic]);

  useEffect(() => {
    if (!generationJob?.id || !['queued', 'processing'].includes(generationJob.status)) return undefined;
    let disposed = false;
    let inFlight = false;
    let consecutiveErrors = 0;
    const controller = new AbortController();
    const timer = setInterval(async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const { data } = await axios.get(`${API}/bulk/jobs/${generationJob.id}`, { signal: controller.signal });
        if (disposed) return;
        consecutiveErrors = 0;
        setGenerationJob(data);
        if (!['queued', 'processing'].includes(data.status)) {
          clearInterval(timer);
          showNotification(`${data.successful_records} certificate(s) generated; ${data.failed_records} failed.`, data.failed_records ? 'error' : 'success');
          refreshPage();
        }
      } catch (error) {
        if (error.name === 'CanceledError' || error.code === 'ERR_CANCELED') return;
        if (disposed) return;
        if (error.response?.status === 401) {
          clearInterval(timer);
          setGenerationJob(job => ({ ...job, status: 'unavailable' }));
          showNotification('Session expired. Please sign in again to check job progress.', 'error');
          return;
        }
        consecutiveErrors += 1;
        if (consecutiveErrors >= 3) {
          clearInterval(timer);
          setGenerationJob(job => ({ ...job, status: 'unavailable' }));
          showNotification('Unable to read job progress. Open Smart Bulk Studio to check the job.', 'error');
        }
      } finally {
        inFlight = false;
      }
    }, 1500);
    return () => { disposed = true; controller.abort(); clearInterval(timer); };
  }, [generationJob?.id, generationJob?.status]);

  useEffect(() => {
    const currentHash = window.location.hash;
    const nextHash = reportsOpen ? '#reports' : (currentHash === '#reports' ? '' : currentHash);
    const url = `${window.location.pathname}${window.location.search}${nextHash}`;
    window.history.replaceState(null, '', url);
  }, [reportsOpen]);

  const hasPendingReportDelivery = activeTab === 'events' && events.some(event => ['queued', 'processing'].includes(event.report_delivery?.status));
  useEffect(() => {
    if (!hasPendingReportDelivery) return undefined;
    let inFlight = false;
    const controller = new AbortController();
    const timer = window.setInterval(async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const { data } = await axios.get(`${API}/events`, { signal: controller.signal });
        if (!controller.signal.aborted) setEvents(data);
      } catch (_err) {
        // Transient network hiccup; next tick retries.
      } finally {
        inFlight = false;
      }
    }, 4000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [hasPendingReportDelivery]);

  // Event handlers
  const handleCreateEvent = async (e) => {
    e.preventDefault();
    if (!newEvent.title || !newEvent.organizer) {
      showNotification('Please fill in required event fields', 'error');
      return;
    }
    try {
      await axios.post(`${API}/events`, newEvent);
      showNotification('Event created successfully!');
      setNewEvent({
        title: '',
        category: 'Workshop',
        date: new Date().toISOString().split('T')[0],
        description: '',
        organizer: '',
        location: 'Main Campus Auditorium'
      });
      refreshPage();
    } catch (err) {
      showNotification('Error creating event', 'error');
    }
  };

  const handleDeleteEvent = async (eventId) => {
    if (!window.confirm('Are you sure you want to delete this event?')) return;
    try {
      await axios.delete(`${API}/events/${eventId}`);
      showNotification('Event deleted successfully');
      refreshPage();
    } catch (err) {
      showNotification('Error deleting event', 'error');
    }
  };

  const handleCompleteEvent = async (eventId) => {
    if (!window.confirm('Complete this event and email Excel/CSV reports to organization admins?')) return;
    try {
      setLoading(true);
      const res = await axios.post(`${API}/events/${eventId}/complete`);
      showNotification(res.data.message);
      refreshPage();
    } catch (err) {
      showNotification(err.response?.data?.error || 'Unable to complete event', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleRetryEventReport = async (eventId) => {
    try {
      setLoading(true);
      const res = await axios.post(`${API}/events/${eventId}/report-delivery/retry`);
      showNotification(res.data.message);
      refreshPage();
    } catch (err) {
      showNotification(err.response?.data?.error || 'Unable to retry report', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateReport = async (eventId) => {
    if (!membership?.organization_id) return;
    try {
      setLoading(true);
      showNotification('Generating report...');
      await downloadEventReport(eventId, 'xlsx', membership.organization_id);
      showNotification('Report downloaded successfully!');
    } catch (err) {
      const msg = await reportError(err);
      showNotification(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleBulkGenerate = async (e) => {
    e.preventDefault();
    if (!bulkData.event_id || !bulkData.template_id) {
      showNotification('Please select an event and template', 'error');
      return;
    }

    const lines = bulkData.participantsText.trim().split('\n').filter(line => line.trim());
    if (lines.length < 2) {
      showNotification('Please provide a header row and at least one participant', 'error');
      return;
    }
    
    const normalizeHeader = (h) => {
      const clean = h.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
      if (['name', 'recipientname', 'fullname', 'studentname', 'participant'].includes(clean)) return 'recipient_name';
      if (['email', 'emailid', 'mail', 'emailaddress', 'mailid', 'recipientemail'].includes(clean)) return 'email';
      if (['rank', 'role', 'position', 'award', 'designation'].includes(clean)) return 'rank';
      if (['score', 'grade', 'marks', 'percentage'].includes(clean)) return 'score';
      if (['org', 'organization', 'organizationname', 'institution', 'college', 'company'].includes(clean)) return 'organization_name';
      if (['date', 'issuedate'].includes(clean)) return 'issue_date';
      return h.trim().toLowerCase();
    };

    const parseCsvLine = (line) => {
      const cols = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; }
          else inQuotes = !inQuotes;
        } else if (ch === ',' && !inQuotes) {
          cols.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      cols.push(cur.trim());
      return cols;
    };

    const headers = parseCsvLine(lines[0]).map(h => h.toLowerCase());
    const mapping = {};
    headers.forEach(h => {
      mapping[h] = normalizeHeader(h);
    });

    const participants = lines.slice(1).map(line => {
      const parts = parseCsvLine(line);
      const pObj = {};
      headers.forEach((h, i) => {
        pObj[h] = parts[i] || '';
      });
      return pObj;
    }).filter(p => p.recipient_name || p.name);

    if (participants.length === 0) {
      showNotification('Please add at least one valid participant (recipient_name is required)', 'error');
      return;
    }

    try {
      setLoading(true);
      const res = await axios.post(`${API}/certificates/generate-bulk`, {
        event_id: bulkData.event_id,
        template_id: bulkData.template_id,
        participants,
        mapping,
        issue_date: bulkData.issue_date
      });
      showNotification(res.data.message);
      setGenerationJob({ id: res.data.job_id, status: 'queued', total_records: res.data.count, processed_records: 0, successful_records: 0, failed_records: 0 });
    } catch (err) {
      showNotification(err.response?.data?.error || 'Error generating certificates', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleSendEmail = async (certId) => {
    try {
      const res = await axios.post(`${API}/certificates/${certId}/send-email`);
      showNotification(res.data.message || 'Email sent successfully');
      refreshPage();
    } catch (err) {
      showNotification(err.response?.data?.error || 'Failed to send email', 'error');
    }
  };

  const handleRevoke = async (certId) => {
    if (!window.confirm('Are you sure you want to revoke this certificate?')) return;
    try {
      await axios.delete(`${API}/certificates/${certId}`);
      showNotification('Certificate revoked');
      refreshPage();
    } catch (err) {
      showNotification('Failed to revoke certificate', 'error');
    }
  };

  const handleBulkRevoke = async (certIds) => {
    if (!window.confirm(`Are you sure you want to revoke ${certIds.length} certificates?`)) return false;
    try {
      setLoading(true);
      const res = await axios.post(`${API}/certificates/bulk-revoke`, { cert_ids: certIds });
      showNotification(`${res.data.revoked_count} certificates revoked successfully`);
      refreshPage();
      return true;
    } catch (err) {
      showNotification('Failed to revoke certificates', 'error');
      return false;
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { showNotification('File exceeds the 5 MB upload limit.', 'error'); e.target.value = null; return; }

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const XLSX = await import('xlsx');
        const data = evt.target.result;
        const workbook = XLSX.read(data, { type: 'binary' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1, blankrows: false });
        
        if (rows.length === 0) {
          showNotification('The uploaded file is empty.', 'error');
          return;
        }

        let nameIdx = -1, emailIdx = -1, roleIdx = -1, gradeIdx = -1;
        let firstNameIdx = -1, lastNameIdx = -1;
        let startIndex = 0;

        const firstRowStr = rows[0].map(h => String(h || '').toLowerCase().trim().replace(/[^a-z0-9]/g, ''));
        
        const nameAliases = ['name', 'fullname', 'participant', 'student', 'candidate', 'recipient', 'employee', 'person', 'first', 'last'];
        const emailAliases = ['email', 'mail', 'contact'];
        const roleAliases = ['role', 'position', 'type', 'program', 'designation', 'rank', 'title', 'category'];
        const gradeAliases = ['grade', 'score', 'result', 'year', 'level', 'marks', 'percentage'];
        
        const hasHeader = firstRowStr.some(h => 
          [...nameAliases, ...emailAliases, ...roleAliases, ...gradeAliases].some(kw => h.includes(kw))
        );

        if (hasHeader) {
          startIndex = 1;
          const findBestCol = (aliases) => {
            let bestIdx = -1;
            let bestScore = 0;
            firstRowStr.forEach((h, idx) => {
              aliases.forEach(alias => {
                if (h === alias && bestScore < 100) { bestIdx = idx; bestScore = 100; }
                else if (h.includes(alias) && bestScore < 60) { bestIdx = idx; bestScore = 60; }
              });
            });
            return bestIdx;
          };
          
          firstNameIdx = findBestCol(['firstname', 'first']);
          lastNameIdx = findBestCol(['lastname', 'last', 'surname']);
          if (firstNameIdx === -1 && lastNameIdx === -1) {
             nameIdx = findBestCol(nameAliases);
          }
          emailIdx = findBestCol(emailAliases);
          roleIdx = findBestCol(roleAliases);
          gradeIdx = findBestCol(gradeAliases);
        } else {
          nameIdx = 0; emailIdx = 1; roleIdx = 2; gradeIdx = 3;
        }

        const formattedParticipants = [];
        for (let i = startIndex; i < rows.length; i++) {
          const row = rows[i];
          if (!row || row.length === 0) continue;
          const sanitize = (val) => {
             const str = val ? String(val).trim() : '';
             return str.replace(/,/g, ' ');
          };
          let nameStr = '';
          if (firstNameIdx !== -1 || lastNameIdx !== -1) {
             const fName = firstNameIdx !== -1 ? sanitize(row[firstNameIdx]) : '';
             const lName = lastNameIdx !== -1 ? sanitize(row[lastNameIdx]) : '';
             nameStr = `${fName} ${lName}`.trim();
          } else if (nameIdx !== -1) {
             nameStr = sanitize(row[nameIdx]);
          }
          const emailStr = emailIdx !== -1 ? sanitize(row[emailIdx]) : '';
          const roleStr = roleIdx !== -1 && row[roleIdx] ? sanitize(row[roleIdx]) : 'Participant';
          const gradeStr = gradeIdx !== -1 && row[gradeIdx] ? sanitize(row[gradeIdx]) : 'Successfully Completed';
          if (nameStr) {
             formattedParticipants.push(`${nameStr}, ${emailStr}, ${roleStr}, ${gradeStr}`);
          }
        }
        
        if (formattedParticipants.length > 0) {
          formattedParticipants.unshift('recipient_name, email, rank, score');
        }

        setBulkData(prev => ({
          ...prev,
          participantsText: formattedParticipants.join('\n')
        }));
        showNotification(`Successfully loaded ${formattedParticipants.length - 1} participants from file.`);
      } catch (err) {
        showNotification('Error parsing file. Please check the format.', 'error');
      }
    };
    reader.readAsBinaryString(file);
    e.target.value = null;
  };

  const handleSendAllEmails = async () => {
    if (!generationJob?.id) return;
    try {
      showNotification('Starting to send emails...');
      const res = await axios.post(`${API}/bulk/jobs/${generationJob.id}/resend-emails`);
      if ((res.data?.sent || 0) > 0 || (res.data?.queued || 0) > 0) {
        showNotification(res.data.message || 'Emails dispatched successfully!');
      } else {
        showNotification(res.data?.message || 'No emails were delivered. Check recipient email addresses.', 'warning');
      }
      refreshPage();
    } catch (err) {
      showNotification(err.response?.data?.error || 'Failed to send emails', 'error');
    }
  };

  if (authLoading) return <div className="flex h-screen items-center justify-center text-slate-500">Loading...</div>;
  // /pricing is always publicly accessible (for both signed-out and signed-in visitors)
  if (showPricingPublic) {
    return (
      <React.Suspense fallback={<div className="flex h-screen items-center justify-center bg-slate-950 text-slate-300" role="status">Loading pricing...</div>}>
        <PricingPage
          isAuthenticated={Boolean(user)}
          onBack={() => openPublicHome()}
          onGoToDashboard={() => openPublicHome()}
          onLogin={() => openAuthPublic('login')}
          onRegister={(planId, billing, currency) => openAuthPublic('register', planId, billing, currency)}
          onVerify={() => {
            if (user) {
              setShowPricingPublic(false);
              setActiveTab('verify');
              window.history.pushState(null, '', '/verify');
            } else {
              openVerifyPublic();
            }
          }}
        />
      </React.Suspense>
    );
  }
  if (!user) {
    if (showAuth) {
      return <React.Suspense fallback={<div role="status">Loading sign in...</div>}><AuthPages initialMode={authMode} onBack={() => openPublicHome()} /></React.Suspense>;
    }
    if (showVerifyPublic) {
      return (
        <div className="min-h-screen bg-slate-50 py-12 flex flex-col items-center">
          <div className="w-full max-w-3xl px-4 mb-6 flex justify-between items-center gap-3">
            <button
              onClick={() => openPublicHome()}
              className="text-slate-500 hover:text-slate-800 flex items-center gap-2 font-medium transition"
            >
              &larr; Back to Home
            </button>
            <div className="flex items-center gap-2">
              <button
                onClick={() => openPricingPublic()}
                className="px-3 py-2 text-slate-600 hover:text-slate-900 text-xs font-semibold rounded-xl transition"
              >
                Pricing
              </button>
              <button
                onClick={() => openAuthPublic('login')}
                className="px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold rounded-xl transition shadow-sm"
              >
                Sign In
              </button>
            </div>
          </div>
          <VerifyPage apiBase={API} />
        </div>
      );
    }
    return (
      <LandingPage
        onLogin={() => openAuthPublic('login')}
        onRegister={(planId, billing, currency) => openAuthPublic('register', planId, billing, currency)}
        onVerify={openVerifyPublic}
        onPricing={openPricingPublic}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans text-slate-900">
      <Notification notification={notification} />

      <Header
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        certificateCount={activeTab === 'dashboard' ? analytics?.total_certificates : null}
      />

      <main className={`flex-1 w-full mx-auto p-4 md:p-8 ${activeTab === 'design' ? 'max-w-[1920px]' : 'max-w-7xl'}`}>
        {generationJob && <div data-testid="certificate-generation-progress" role="status" className="mb-4 border-l-4 border-teal-600 bg-teal-50 p-4 text-sm break-words flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span data-testid="certificate-job-status" className="font-semibold">{generationJob.status}</span> · <span data-testid="certificate-job-counts">{generationJob.processed_records || 0} / {generationJob.total_records} processed · {generationJob.successful_records || 0} successful · {generationJob.failed_records || 0} failed</span>
          </div>
          {(generationJob.status === 'completed' || generationJob.status === 'completed_with_errors') && (
            <button 
              onClick={handleSendAllEmails}
              className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg font-medium shadow-sm transition-colors"
            >
              Send Emails to All
            </button>
          )}
        </div>}
        <ErrorBoundary compact key={activeTab}>
        <React.Suspense fallback={<div className="flex justify-center items-center py-24 text-slate-400 font-medium animate-pulse">Loading component...</div>}>
          {activeTab === 'reports' && <EventReportsPage />}
        {activeTab === 'dashboard' && (
          <DashboardPage
            analytics={analytics}
            events={events}
            certificates={certificates}
            setActiveTab={setActiveTab}
            setBulkData={setBulkData}
            bulkData={bulkData}
            setPreviewCert={setPreviewCert}
            apiBase={API}
          />
        )}

        {activeTab === 'events' && (
          <EventsPage
            events={events}
            newEvent={newEvent}
            setNewEvent={setNewEvent}
            onCreateEvent={handleCreateEvent}
            onDeleteEvent={handleDeleteEvent}
            onCompleteEvent={handleCompleteEvent}
            onRetryEventReport={handleRetryEventReport}
            onGenerateReport={handleGenerateReport}
            completing={loading}
            canComplete={['admin', 'super_admin'].includes(membership?.role)}
            setBulkData={setBulkData}
            bulkData={bulkData}
            setActiveTab={setActiveTab}
          />
        )}

        {activeTab === 'bulk' && (
          <BulkGeneratorPage
            events={events}
            templates={templates}
            bulkData={bulkData}
            setBulkData={setBulkData}
            loading={loading || ['queued', 'processing'].includes(generationJob?.status)}
            onBulkGenerate={handleBulkGenerate}
            onFileUpload={handleFileUpload}
          />
        )}

        {activeTab === 'bulk-studio' && (
          <BulkStudio notify={showNotification} />
        )}

        {activeTab === 'repository' && (
          <RepositoryPage
            revision={revision}
            events={events}
            onSendEmail={handleSendEmail}
            onRevoke={handleRevoke}
            onBulkRevoke={handleBulkRevoke}
            setPreviewCert={setPreviewCert}
            apiBase={API}
          />
        )}

        {activeTab === 'design' && (
          <DesignStudio notify={showNotification} />
        )}

        {activeTab === 'verify' && (
          <VerifyPage apiBase={API} />
        )}
        
        {activeTab === 'team' && (
          <TeamPage apiBase={API} />
        )}
        </React.Suspense>
        </ErrorBoundary>
      </main>

      {previewCert && <React.Suspense fallback={<div role="status">Loading preview...</div>}><PreviewModal
        cert={previewCert}
        onClose={() => setPreviewCert(null)}
        apiBase={API}
      /></React.Suspense>}

      <Footer />
    </div>
  );
}
