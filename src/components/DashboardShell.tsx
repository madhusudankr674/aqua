import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Clock,
  Database,
  Droplets,
  FileText,
  LayoutDashboard,
  Loader2,
  LogOut,
  MailCheck,
  Menu,
  Plus,
  RefreshCw,
  Search,
  UserCircle,
  X,
  XCircle,
} from 'lucide-react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import {
  CATEGORY_LABELS,
  clampText,
  ComplaintCategory,
  ComplaintSeverity,
  ComplaintStatus,
  formatTimestamp,
  generateReferenceCode,
  SCHEMA_LIMITS,
  SEVERITY_LABELS,
  SEVERITY_TEXT_CLASS,
  STATUS_LABELS,
  STATUS_TEXT_CLASS,
  toMillis,
  type WaterComplaint,
} from '../lib/validation';
import { ComplaintFormModal } from './ComplaintFormModal';
import { ComplaintDetailView } from './ComplaintDetailView';
import { ProfileView } from './ProfileView';

export type WorkspaceTab = 'overview' | 'reports' | 'profile';

interface DashboardShellProps {
  activeTab: WorkspaceTab;
  selectedComplaintId: string | null;
  onNavigateTab: (tab: WorkspaceTab) => void;
  onSelectComplaint: (id: string | null) => void;
}

const BANNER_SRC = '/src/assets/images/aqua_reservoir_banner_1798697037556.jpg';

const STATUS_FILTER_OPTIONS: { value: 'all' | ComplaintStatus; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: ComplaintStatus.SUBMITTED, label: 'Submitted' },
  { value: ComplaintStatus.ASSIGNED, label: 'Assigned' },
  { value: ComplaintStatus.IN_PROGRESS, label: 'In progress' },
  { value: ComplaintStatus.RESOLVED, label: 'Resolved' },
  { value: ComplaintStatus.CLOSED, label: 'Closed' },
];

function StatusIcon({ status }: { status: ComplaintStatus }) {
  switch (status) {
    case ComplaintStatus.RESOLVED:
      return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
    case ComplaintStatus.IN_PROGRESS:
      return <RefreshCw className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
    case ComplaintStatus.ASSIGNED:
      return <Clock className="w-3.5 h-3.5 text-sky-400 shrink-0" />;
    case ComplaintStatus.CLOSED:
      return <XCircle className="w-3.5 h-3.5 text-slate-500 shrink-0" />;
    default:
      return <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />;
  }
}

export function DashboardShell({
  activeTab,
  selectedComplaintId,
  onNavigateTab,
  onSelectComplaint,
}: DashboardShellProps) {
  const { user, profile, authReady, isAdmin, emailVerified, logout, resendVerification, refreshAuthUser } =
    useAuth();

  const [complaints, setComplaints] = useState<WaterComplaint[]>([]);
  const [loadingComplaints, setLoadingComplaints] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ComplaintStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ComplaintCategory>('all');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingComplaint, setEditingComplaint] = useState<WaterComplaint | null>(null);
  const [bannerError, setBannerError] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyMessage, setVerifyMessage] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [seedError, setSeedError] = useState<string | null>(null);

  const uid = user?.uid;

  useEffect(() => {
    if (!authReady || !uid) return;
    setLoadingComplaints(true);
    setLoadError(null);
    const path = 'complaints';

    const q = isAdmin
      ? query(collection(db, path), orderBy('updatedAt', 'desc'), limit(100))
      : query(collection(db, path), where('reporterId', '==', uid), limit(100));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items: WaterComplaint[] = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...(docSnap.data() as Omit<WaterComplaint, 'id'>),
        }));
        items.sort((a, b) => toMillis(b.updatedAt || b.createdAt) - toMillis(a.updatedAt || a.createdAt));
        setComplaints(items);
        setLoadingComplaints(false);
      },
      (error) => {
        setLoadingComplaints(false);
        setLoadError(error.message || 'Unable to load complaints.');
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );

    return unsubscribe;
  }, [authReady, uid, isAdmin]);

  const counts = useMemo(() => {
    const total = complaints.length;
    const submitted = complaints.filter((c) => c.status === ComplaintStatus.SUBMITTED).length;
    const active = complaints.filter(
      (c) => c.status === ComplaintStatus.ASSIGNED || c.status === ComplaintStatus.IN_PROGRESS
    ).length;
    const resolved = complaints.filter((c) => c.status === ComplaintStatus.RESOLVED).length;
    return { total, submitted, active, resolved };
  }, [complaints]);

  const filteredComplaints = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return complaints.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && c.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        c.referenceCode.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        c.ward.toLowerCase().includes(q) ||
        c.location.toLowerCase().includes(q) ||
        c.reporterName.toLowerCase().includes(q)
      );
    });
  }, [complaints, searchQuery, statusFilter, categoryFilter]);

  const selectedComplaint = useMemo(
    () => (selectedComplaintId ? complaints.find((c) => c.id === selectedComplaintId) ?? null : null),
    [complaints, selectedComplaintId]
  );

  const openNewReport = () => {
    setEditingComplaint(null);
    setFormOpen(true);
    setMobileMenuOpen(false);
  };

  const openEditReport = (complaint: WaterComplaint) => {
    setEditingComplaint(complaint);
    setFormOpen(true);
  };

  const handleSavedComplaint = (complaintId: string) => {
    setFormOpen(false);
    setEditingComplaint(null);
    onSelectComplaint(complaintId);
  };

  const handleResendVerification = async () => {
    setVerifyBusy(true);
    setVerifyMessage(null);
    try {
      await resendVerification();
      setVerifyMessage(`Verification email sent to ${user?.email}.`);
    } catch {
      setVerifyMessage('Unable to send verification email right now. Try again shortly.');
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleCheckVerification = async () => {
    setVerifyBusy(true);
    setVerifyMessage(null);
    try {
      const ok = await refreshAuthUser();
      setVerifyMessage(
        ok
          ? 'Email verified! You can now file and update complaints.'
          : 'Not verified yet. Open the verification link sent to your inbox and try again.'
      );
    } finally {
      setVerifyBusy(false);
    }
  };

  const displayName =
    profile?.displayName || user?.displayName || user?.email?.split('@')[0] || 'Resident';
  const firstName = displayName.split(' ')[0];

  const handleLoadSamples = async () => {
    if (!user || seeding) return;
    if (!emailVerified) {
      setSeedError(
        'Please verify your email address first (or sign in with Google) to save sample complaints to Firestore.'
      );
      return;
    }

    setSeeding(true);
    setSeedError(null);

    const sampleItems: Array<{
      title: string;
      description: string;
      category: ComplaintCategory;
      severity: ComplaintSeverity;
      ward: string;
      location: string;
      landmark: string;
      affectedHouseholds: number;
    }> = [
      {
        title: 'Underground main pipe burst near Oak Avenue',
        description:
          'Clean pressurized water has been pooling across the eastbound lane since early morning. Flow rate appears steady and water pressure dropped in nearby buildings.',
        category: ComplaintCategory.PIPE_LEAK,
        severity: ComplaintSeverity.CRITICAL,
        ward: 'Ward 02 — Riverside',
        location: '412 Oak Avenue & 4th Street',
        landmark: 'Opposite Riverside Pharmacy',
        affectedHouseholds: 64,
      },
      {
        title: 'No running water supply on Maple Lane since 7 AM',
        description:
          'Entire residential block has had zero water flow since morning supply hours. Overhead storage tanks are nearly depleted and residents need an ETA.',
        category: ComplaintCategory.NO_WATER,
        severity: ComplaintSeverity.HIGH,
        ward: 'Ward 04 — Eastridge',
        location: '18–46 Maple Lane',
        landmark: 'Behind Eastridge Primary School',
        affectedHouseholds: 28,
      },
      {
        title: 'Brown discolored tap water after overnight maintenance',
        description:
          'Cold water taps are discharging cloudy brown water with sediment. Ran the tap for ten minutes with no improvement; unsuitable for drinking or cooking.',
        category: ComplaintCategory.DIRTY_WATER,
        severity: ComplaintSeverity.HIGH,
        ward: 'Ward 03 — Central Market',
        location: '89 Market Cross Road',
        landmark: 'Near Central Post Office',
        affectedHouseholds: 19,
      },
      {
        title: 'Persistent low pressure on upper floors',
        description:
          'Water barely reaches second- and third-floor outlets during evening peak hours between 6 PM and 9 PM. Issue started four days ago.',
        category: ComplaintCategory.LOW_PRESSURE,
        severity: ComplaintSeverity.MEDIUM,
        ward: 'Ward 08 — Highlands',
        location: '204 Crestview Terrace',
        landmark: 'Next to Highlands Bus Stop',
        affectedHouseholds: 12,
      },
      {
        title: 'Leaking street fire hydrant and loose shutoff valve',
        description:
          'Slow continuous leak from the valve collar wasting potable water along the sidewalk gutter and creating a slippery curb crossing.',
        category: ComplaintCategory.VALVE_DAMAGE,
        severity: ComplaintSeverity.LOW,
        ward: 'Ward 01 — North Basin',
        location: '77 Canal Road',
        landmark: 'Corner of North Park Gate',
        affectedHouseholds: 6,
      },
    ];

    try {
      const batch = writeBatch(db);
      const safeReporterName = clampText(displayName, SCHEMA_LIMITS.displayNameMax);
      const safePhone = clampText(profile?.phone || '', SCHEMA_LIMITS.phoneMax);

      for (const item of sampleItems) {
        const ref = doc(collection(db, 'complaints'));
        batch.set(ref, {
          referenceCode: generateReferenceCode(),
          reporterId: user.uid,
          reporterName: safeReporterName,
          title: clampText(item.title, SCHEMA_LIMITS.titleMax),
          description: clampText(item.description, SCHEMA_LIMITS.descriptionMax),
          category: item.category,
          severity: item.severity,
          status: ComplaintStatus.SUBMITTED,
          ward: clampText(item.ward, SCHEMA_LIMITS.wardMax),
          location: clampText(item.location, SCHEMA_LIMITS.locationMax),
          landmark: clampText(item.landmark, SCHEMA_LIMITS.landmarkMax),
          contactPhone: safePhone,
          affectedHouseholds: item.affectedHouseholds,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
    } catch (error) {
      setSeedError(
        error instanceof Error ? error.message : 'Unable to add sample complaints right now.'
      );
      handleFirestoreError(error, OperationType.WRITE, 'complaints');
    } finally {
      setSeeding(false);
    }
  };

  const breadcrumb = selectedComplaint
    ? `${isAdmin ? 'All reports' : 'Reports'} / ${selectedComplaint.referenceCode}`
    : activeTab === 'overview'
    ? 'Overview'
    : activeTab === 'reports'
    ? isAdmin
      ? 'All complaints'
      : 'My reports'
    : 'Profile';

  const navItems: { id: WorkspaceTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'reports', label: isAdmin ? 'All complaints' : 'My reports', icon: FileText },
    { id: 'profile', label: 'Profile', icon: UserCircle },
  ];

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-[#0A111A] border-r border-slate-800/80">
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800/80 shrink-0">
        <button
          type="button"
          onClick={() => {
            onNavigateTab('overview');
            setMobileMenuOpen(false);
          }}
          className="inline-flex items-center gap-2.5 text-slate-100 whitespace-nowrap"
        >
          <Droplets className="w-5 h-5 text-sky-400 shrink-0" />
          <span className="font-display text-base font-semibold tracking-tight">Aqua Connect</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation"
          className="lg:hidden h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-100"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Primary navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = !selectedComplaintId && activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onNavigateTab(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#132132] text-slate-50'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/40'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-sky-400' : 'text-slate-500'}`} />
              {item.label}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-800/80 space-y-3 shrink-0">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-100 truncate">{displayName}</p>
          <p className="text-xs text-slate-500 truncate mt-0.5">{user?.email}</p>
          {isAdmin && (
            <p className="text-xs text-sky-400 mt-1">Water Board Admin</p>
          )}
        </div>
        <button
          type="button"
          onClick={() => void logout()}
          className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-lg border border-slate-800 text-xs font-medium text-slate-300 hover:text-slate-100 hover:bg-slate-800/50 transition-colors whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign out
        </button>
      </div>
    </div>
  );

  const renderTable = (items: WaterComplaint[], compact = false) => {
    if (loadingComplaints) {
      return (
        <div className="space-y-2 p-4">
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="h-11 rounded-md bg-slate-800/40 animate-pulse" />
          ))}
        </div>
      );
    }

    if (loadError) {
      return (
        <div className="p-8 text-center">
          <AlertTriangle className="w-5 h-5 text-rose-400 mx-auto mb-2" />
          <p className="text-sm text-rose-200 mb-1">Could not load complaints</p>
          <p className="text-xs text-slate-400">{loadError}</p>
        </div>
      );
    }

    if (items.length === 0) {
      const hasFilters = searchQuery.trim() !== '' || statusFilter !== 'all' || categoryFilter !== 'all';
      return (
        <div className="px-6 py-14 text-center">
          <Droplets className="w-7 h-7 text-slate-600 mx-auto mb-3" />
          <h3 className="text-base font-medium text-slate-200 mb-1.5">
            {hasFilters ? 'No matching complaints' : 'No water complaints yet'}
          </h3>
          <p className="text-sm text-slate-400 max-w-md mx-auto mb-6">
            {hasFilters
              ? 'Try clearing your search or selecting a different status filter.'
              : 'Report a pipe leak, water outage, low pressure, or discolored water issue to start tracking its repair.'}
          </p>
          {hasFilters ? (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('all');
                setCategoryFilter('all');
              }}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-700 text-slate-200 hover:bg-slate-800/60 transition-colors whitespace-nowrap"
            >
              Clear filters
            </button>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={openNewReport}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 transition-colors whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  Report first issue
                </button>
                <button
                  type="button"
                  onClick={() => void handleLoadSamples()}
                  disabled={seeding}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-700 bg-[#0A111A] hover:bg-slate-800/60 text-slate-200 transition-colors disabled:opacity-60 whitespace-nowrap"
                >
                  {seeding ? (
                    <Loader2 className="w-4 h-4 animate-spin text-sky-400" />
                  ) : (
                    <Database className="w-4 h-4 text-slate-400" />
                  )}
                  {seeding ? 'Adding samples...' : 'Load sample complaints'}
                </button>
              </div>
              {seedError && (
                <p role="alert" className="text-xs text-rose-300 max-w-md mx-auto">
                  {seedError}
                </p>
              )}
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[700px]">
          <thead>
            <tr className="border-b border-slate-800/80 text-xs font-medium text-slate-500">
              <th className="py-3 pl-5 pr-3 whitespace-nowrap">Ticket</th>
              <th className="py-3 px-3">Issue</th>
              {!compact && <th className="py-3 px-3 whitespace-nowrap">Category</th>}
              <th className="py-3 px-3 whitespace-nowrap">Urgency</th>
              <th className="py-3 px-3 whitespace-nowrap">Status</th>
              <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Updated</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {items.map((item) => (
              <tr
                key={item.id}
                onClick={() => onSelectComplaint(item.id)}
                className="group hover:bg-slate-800/35 cursor-pointer transition-colors"
              >
                <td className="py-3.5 pl-5 pr-3 font-mono text-xs text-sky-400 tabular-nums whitespace-nowrap">
                  {item.referenceCode}
                </td>
                <td className="py-3.5 px-3 max-w-[320px]">
                  <p className="text-sm font-medium text-slate-100 group-hover:text-sky-200 transition-colors truncate">
                    {item.title}
                  </p>
                  <p className="text-xs text-slate-500 truncate mt-0.5">
                    {item.ward}
                    {isAdmin ? ` · ${item.reporterName}` : ''}
                  </p>
                </td>
                {!compact && (
                  <td className="py-3.5 px-3 text-xs text-slate-300 whitespace-nowrap">
                    {CATEGORY_LABELS[item.category]}
                  </td>
                )}
                <td className={`py-3.5 px-3 text-xs font-medium whitespace-nowrap ${SEVERITY_TEXT_CLASS[item.severity]}`}>
                  {SEVERITY_LABELS[item.severity]}
                </td>
                <td className="py-3.5 px-3 whitespace-nowrap">
                  <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${STATUS_TEXT_CLASS[item.status]}`}>
                    <StatusIcon status={item.status} />
                    {STATUS_LABELS[item.status]}
                  </span>
                </td>
                <td className="py-3.5 pl-3 pr-5 text-right text-xs font-mono text-slate-400 tabular-nums whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5 justify-end">
                    {formatTimestamp(item.updatedAt || item.createdAt)}
                    <ChevronRight className="w-3.5 h-3.5 text-slate-600 group-hover:text-slate-300 transition-colors" />
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#070D14] text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 max-w-[82vw] h-full">{renderSidebarContent()}</div>
          <div
            className="flex-1 bg-slate-950/70"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract */}
        <header className="h-16 px-4 sm:px-6 lg:px-8 border-b border-slate-800/80 bg-[#070D14]/95 backdrop-blur-xs sticky top-0 z-30 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden h-9 w-9 inline-flex items-center justify-center rounded-lg border border-slate-800 text-slate-300 shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
            <span className="text-sm font-medium text-slate-200 truncate">{breadcrumb}</span>
          </div>

          <button
            type="button"
            onClick={openNewReport}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Report issue
          </button>
        </header>

        {/* Scrollable Content */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
          {/* Email Verification Banner (only when unverified) */}
          {!emailVerified && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-sm font-medium text-amber-200">
                  Verify your email to submit water complaints
                </p>
                <p className="text-xs text-slate-300 leading-relaxed">
                  We sent a confirmation link to <span className="font-mono text-slate-100">{user?.email}</span>.
                  Open the link, then click refresh status.
                </p>
                {verifyMessage && (
                  <p className="text-xs text-sky-300 pt-1">{verifyMessage}</p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleResendVerification}
                  disabled={verifyBusy}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 text-slate-200 hover:bg-slate-800/70 transition-colors whitespace-nowrap"
                >
                  <MailCheck className="w-3.5 h-3.5" />
                  Resend email
                </button>
                <button
                  type="button"
                  onClick={handleCheckVerification}
                  disabled={verifyBusy}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 transition-colors whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${verifyBusy ? 'animate-spin' : ''}`} />
                  Refresh status
                </button>
              </div>
            </div>
          )}

          {selectedComplaint ? (
            <ComplaintDetailView
              complaint={selectedComplaint}
              onBack={() => onSelectComplaint(null)}
              onEdit={openEditReport}
              onDeleted={() => onSelectComplaint(null)}
            />
          ) : selectedComplaintId && !loadingComplaints ? (
            <div className="rounded-xl border border-slate-800 bg-[#0D1520] p-10 text-center">
              <p className="text-base font-medium text-slate-200 mb-2">Complaint not found</p>
              <p className="text-sm text-slate-400 mb-5">
                This report may have been removed or belongs to another account.
              </p>
              <button
                type="button"
                onClick={() => onSelectComplaint(null)}
                className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-700 text-slate-200 hover:bg-slate-800/70"
              >
                Return to reports
              </button>
            </div>
          ) : activeTab === 'profile' ? (
            <ProfileView />
          ) : activeTab === 'overview' ? (
            <div className="space-y-7">
              {/* Calm Editorial Reservoir Banner */}
              <section className="relative overflow-hidden rounded-xl border border-slate-800/80 min-h-[200px] sm:min-h-[220px] flex items-end">
                {!bannerError ? (
                  <img
                    src={BANNER_SRC}
                    alt="Modern municipal water treatment basin at twilight"
                    referrerPolicy="no-referrer"
                    onError={() => setBannerError(true)}
                    className="absolute inset-0 w-full h-full object-cover object-center"
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-r from-[#0F2438] via-[#0B1929] to-[#070D14]"
                  />
                )}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-r from-[#070D14]/92 via-[#070D14]/70 to-[#070D14]/35"
                />
                <div className="relative z-10 p-6 sm:p-8 max-w-2xl">
                  <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-50 mb-2">
                    Welcome back, {firstName}
                  </h1>
                  <p className="text-sm text-slate-300 leading-relaxed mb-5">
                    {isAdmin
                      ? 'Review incoming water complaints across all wards, assign crews, and record resolution notes.'
                      : 'Submit a new water issue or track the status of your existing municipal repair tickets.'}
                  </p>
                  <button
                    type="button"
                    onClick={openNewReport}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" />
                    Report a water problem
                  </button>
                </div>
              </section>

              {/* Flat 4-Column Summary Strip */}
              <section
                aria-label="Complaint summary"
                className="grid grid-cols-2 lg:grid-cols-4 border-y border-slate-800/80 divide-y lg:divide-y-0 lg:divide-x divide-slate-800/80"
              >
                <div className="py-5 pr-4 lg:px-5 lg:first:pl-0">
                  <p className="text-xs text-slate-400">Total reports</p>
                  <p className="text-3xl font-semibold font-mono tabular-nums text-slate-50 mt-1.5">
                    {loadingComplaints ? '—' : counts.total}
                  </p>
                </div>
                <div className="py-5 pl-4 lg:px-5 border-l border-slate-800/80 lg:border-l-0">
                  <p className="text-xs text-slate-400">Awaiting review</p>
                  <p className="text-3xl font-semibold font-mono tabular-nums text-slate-50 mt-1.5">
                    {loadingComplaints ? '—' : counts.submitted}
                  </p>
                </div>
                <div className="py-5 pr-4 lg:px-5">
                  <p className="text-xs text-slate-400">Assigned / in progress</p>
                  <p className="text-3xl font-semibold font-mono tabular-nums text-amber-400 mt-1.5">
                    {loadingComplaints ? '—' : counts.active}
                  </p>
                </div>
                <div className="py-5 pl-4 lg:px-5 border-l border-slate-800/80 lg:border-l-0">
                  <p className="text-xs text-slate-400">Resolved</p>
                  <p className="text-3xl font-semibold font-mono tabular-nums text-emerald-400 mt-1.5">
                    {loadingComplaints ? '—' : counts.resolved}
                  </p>
                </div>
              </section>

              {/* Recent Reports Table */}
              <section className="rounded-xl border border-slate-800/80 bg-[#0D1520] overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-800/80 flex items-center justify-between gap-4">
                  <h2 className="text-base font-semibold text-slate-100">
                    {isAdmin ? 'Recent incoming reports' : 'Recent complaints'}
                  </h2>
                  {complaints.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onNavigateTab('reports')}
                      className="text-xs font-medium text-sky-400 hover:text-sky-300 transition-colors whitespace-nowrap"
                    >
                      View all reports
                    </button>
                  )}
                </div>
                {renderTable(complaints.slice(0, 6), true)}
              </section>
            </div>
          ) : (
            /* Full Reports Directory */
            <div className="space-y-6">
              <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-semibold tracking-tight text-slate-50">
                    {isAdmin ? 'All water complaints' : 'My water complaints'}
                  </h1>
                  <p className="text-sm text-slate-400 mt-1">
                    Search by ticket number, street, or ward, and filter by repair status.
                  </p>
                </div>
                <span className="text-xs font-mono text-slate-500 tabular-nums whitespace-nowrap">
                  {filteredComplaints.length} of {complaints.length} shown
                </span>
              </header>

              {/* Filter Toolbar */}
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search ticket ID, issue summary, ward, or location..."
                      className="w-full h-10 pl-10 pr-3.5 rounded-lg bg-[#0D1520] border border-slate-800 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                    />
                  </div>
                  <select
                    aria-label="Filter by category"
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value as 'all' | ComplaintCategory)}
                    className="h-10 px-3 rounded-lg bg-[#0D1520] border border-slate-800 text-sm text-slate-200 focus:border-sky-500 focus:outline-none sm:w-52"
                  >
                    <option value="all">All categories</option>
                    {Object.values(ComplaintCategory).map((cat) => (
                      <option key={cat} value={cat}>
                        {CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Segmented Status Tabs */}
                <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0D1520] border border-slate-800/80 overflow-x-auto">
                  {STATUS_FILTER_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setStatusFilter(opt.value)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        statusFilter === opt.value
                          ? 'bg-[#182738] text-slate-50'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <section className="rounded-xl border border-slate-800/80 bg-[#0D1520] overflow-hidden">
                {renderTable(filteredComplaints)}
              </section>
            </div>
          )}
        </main>
      </div>

      {/* Create / Edit Modal */}
      <ComplaintFormModal
        isOpen={formOpen}
        editingComplaint={editingComplaint}
        onClose={() => {
          setFormOpen(false);
          setEditingComplaint(null);
        }}
        onSaved={handleSavedComplaint}
      />
    </div>
  );
}
