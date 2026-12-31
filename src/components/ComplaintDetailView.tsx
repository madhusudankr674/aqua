import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  Pencil,
  Phone,
  Send,
  Trash2,
  Users,
  Wrench,
  XCircle,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import {
  CATEGORY_LABELS,
  clampText,
  ComplaintSeverity,
  ComplaintStatus,
  type ComplaintUpdate,
  formatDateTime,
  formatTimestamp,
  LIFECYCLE_STEPS,
  SCHEMA_LIMITS,
  SEVERITY_LABELS,
  SEVERITY_TEXT_CLASS,
  STATUS_LABELS,
  STATUS_TEXT_CLASS,
  UpdateAuthorRole,
  type WaterComplaint,
} from '../lib/validation';

interface ComplaintDetailViewProps {
  complaint: WaterComplaint;
  onBack: () => void;
  onEdit: (complaint: WaterComplaint) => void;
  onDeleted: () => void;
}

export function ComplaintDetailView({
  complaint,
  onBack,
  onEdit,
  onDeleted,
}: ComplaintDetailViewProps) {
  const { user, profile, isAdmin, emailVerified } = useAuth();
  const [updates, setUpdates] = useState<ComplaintUpdate[]>([]);
  const [loadingUpdates, setLoadingUpdates] = useState(true);
  const [commentText, setCommentText] = useState('');
  const [postingComment, setPostingComment] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Admin triage state
  const [triageStatus, setTriageStatus] = useState<ComplaintStatus>(complaint.status);
  const [triageSeverity, setTriageSeverity] = useState<ComplaintSeverity>(complaint.severity);
  const [triageTeam, setTriageTeam] = useState(complaint.assignedTeam ?? '');
  const [triageSummary, setTriageSummary] = useState(complaint.resolutionSummary ?? '');
  const [triageNote, setTriageNote] = useState('');
  const [savingTriage, setSavingTriage] = useState(false);
  const [triageSavedMsg, setTriageSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    setTriageStatus(complaint.status);
    setTriageSeverity(complaint.severity);
    setTriageTeam(complaint.assignedTeam ?? '');
    setTriageSummary(complaint.resolutionSummary ?? '');
  }, [complaint]);

  const uid = user?.uid;
  useEffect(() => {
    if (!uid) return;
    setLoadingUpdates(true);
    const path = `complaints/${complaint.id}/updates`;
    const q = query(
      collection(db, path),
      orderBy('createdAt', 'asc'),
      limit(50)
    );
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const list: ComplaintUpdate[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ComplaintUpdate, 'id'>),
        }));
        setUpdates(list);
        setLoadingUpdates(false);
      },
      (error) => {
        setLoadingUpdates(false);
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
    return unsubscribe;
  }, [complaint.id, uid]);

  const isOwner = user?.uid === complaint.reporterId;
  const isTerminal =
    complaint.status === ComplaintStatus.RESOLVED || complaint.status === ComplaintStatus.CLOSED;
  const canEdit = isOwner && complaint.status === ComplaintStatus.SUBMITTED && emailVerified;
  const canWithdraw = isOwner && !isTerminal && emailVerified;

  const currentStepIndex = LIFECYCLE_STEPS.indexOf(complaint.status);

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!emailVerified) {
      setActionError('Verify your email address before posting notes on this complaint.');
      return;
    }
    const clean = clampText(commentText, SCHEMA_LIMITS.messageMax);
    if (clean.length < SCHEMA_LIMITS.messageMin) {
      setActionError(`Enter at least ${SCHEMA_LIMITS.messageMin} characters.`);
      return;
    }

    setPostingComment(true);
    setActionError(null);
    const path = `complaints/${complaint.id}/updates`;
    try {
      const updateRef = doc(collection(db, path));
      await setDoc(updateRef, {
        complaintId: complaint.id,
        authorId: user.uid,
        authorName: clampText(
          profile?.displayName || user.displayName || user.email?.split('@')[0] || 'Resident',
          SCHEMA_LIMITS.displayNameMax
        ),
        authorRole: isAdmin ? UpdateAuthorRole.OFFICER : UpdateAuthorRole.RESIDENT,
        message: clean,
        createdAt: serverTimestamp(),
      });
      setCommentText('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to post update.');
      if (err instanceof Error && err.message.includes('permission')) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    } finally {
      setPostingComment(false);
    }
  };

  const handleWithdraw = async () => {
    if (!canWithdraw) return;
    setWithdrawing(true);
    setActionError(null);
    const path = `complaints/${complaint.id}`;
    try {
      await updateDoc(doc(db, 'complaints', complaint.id), {
        status: ComplaintStatus.CLOSED,
        updatedAt: serverTimestamp(),
      });
      setConfirmWithdraw(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    } finally {
      setWithdrawing(false);
    }
  };

  const handleDelete = async () => {
    if (!isAdmin) return;
    setDeleting(true);
    setActionError(null);
    const path = `complaints/${complaint.id}`;
    try {
      await deleteDoc(doc(db, 'complaints', complaint.id));
      onDeleted();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    } finally {
      setDeleting(false);
    }
  };

  const handleSaveTriage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !user) return;
    setSavingTriage(true);
    setActionError(null);
    setTriageSavedMsg(null);
    const path = `complaints/${complaint.id}`;

    try {
      const batch = writeBatch(db);
      const complaintRef = doc(db, 'complaints', complaint.id);
      batch.update(complaintRef, {
        status: triageStatus,
        severity: triageSeverity,
        assignedTeam: clampText(triageTeam, SCHEMA_LIMITS.assignedTeamMax),
        resolutionSummary: clampText(triageSummary, SCHEMA_LIMITS.resolutionSummaryMax),
        updatedAt: serverTimestamp(),
      });

      const cleanNote = clampText(triageNote, SCHEMA_LIMITS.messageMax);
      if (cleanNote.length >= SCHEMA_LIMITS.messageMin) {
        const updateRef = doc(collection(db, `complaints/${complaint.id}/updates`));
        batch.set(updateRef, {
          complaintId: complaint.id,
          authorId: user.uid,
          authorName: clampText(
            profile?.displayName || user.displayName || 'Water Board Officer',
            SCHEMA_LIMITS.displayNameMax
          ),
          authorRole: UpdateAuthorRole.OFFICER,
          message: cleanNote,
          nextStatus: triageStatus,
          createdAt: serverTimestamp(),
        });
      }

      await batch.commit();
      setTriageNote('');
      setTriageSavedMsg('Dispatch status updated.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    } finally {
      setSavingTriage(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Top navigation & actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-slate-100 transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to complaints
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <button
              type="button"
              onClick={() => onEdit(complaint)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-700 text-slate-200 hover:bg-slate-800/70 transition-colors whitespace-nowrap"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit details
            </button>
          )}
          {canWithdraw && !confirmWithdraw && (
            <button
              type="button"
              onClick={() => setConfirmWithdraw(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-700 text-slate-300 hover:text-rose-300 hover:border-rose-500/40 transition-colors whitespace-nowrap"
            >
              <XCircle className="w-3.5 h-3.5" />
              Close complaint
            </button>
          )}
          {confirmWithdraw && (
            <div className="inline-flex items-center gap-2">
              <span className="text-xs text-slate-400">Mark as closed?</span>
              <button
                type="button"
                onClick={handleWithdraw}
                disabled={withdrawing}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-rose-500 hover:bg-rose-400 text-slate-950 transition-colors whitespace-nowrap"
              >
                {withdrawing ? 'Closing...' : 'Confirm'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmWithdraw(false)}
                className="px-3 py-1.5 text-xs text-slate-400 hover:text-slate-100 whitespace-nowrap"
              >
                Cancel
              </button>
            </div>
          )}
          {isAdmin && !confirmDelete && (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-rose-500/30 text-rose-300 hover:bg-rose-500/10 transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete
            </button>
          )}
          {isAdmin && confirmDelete && (
            <div className="inline-flex items-center gap-2">
              <span className="text-xs text-rose-300">Delete permanently?</span>
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-rose-500 hover:bg-rose-400 text-slate-950 transition-colors whitespace-nowrap"
              >
                {deleting ? 'Deleting...' : 'Delete'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-3 py-1.5 text-xs text-slate-400 hover:text-slate-100 whitespace-nowrap"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Main Heading & Unboxed Metadata */}
      <header className="pb-6 border-b border-slate-800/80">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400 mb-3">
          <span className="font-mono text-sky-400 tabular-nums">{complaint.referenceCode}</span>
          <span aria-hidden="true">·</span>
          <span>{CATEGORY_LABELS[complaint.category]}</span>
          <span aria-hidden="true">·</span>
          <span className={SEVERITY_TEXT_CLASS[complaint.severity]}>
            {SEVERITY_LABELS[complaint.severity]} urgency
          </span>
          <span aria-hidden="true">·</span>
          <span className={STATUS_TEXT_CLASS[complaint.status]}>
            {STATUS_LABELS[complaint.status]}
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">Reported {formatTimestamp(complaint.createdAt)}</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-50 leading-snug">
          {complaint.title}
        </h1>
      </header>

      {/* Lifecycle Progress Strip */}
      <section aria-label="Resolution progress" className="pb-6 border-b border-slate-800/80">
        {complaint.status === ComplaintStatus.CLOSED ? (
          <div className="flex items-center gap-2.5 text-sm text-slate-400">
            <XCircle className="w-4 h-4 text-slate-500 shrink-0" />
            <span>This complaint was closed and is no longer accepting edits.</span>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {LIFECYCLE_STEPS.map((step, idx) => {
              const completed = currentStepIndex >= idx;
              const isCurrent = currentStepIndex === idx;
              return (
                <div key={step} className="space-y-2">
                  <div
                    className={`h-1 rounded-full ${
                      completed ? 'bg-sky-400' : 'bg-slate-800'
                    }`}
                  />
                  <div className="flex items-center gap-1.5">
                    {completed ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    ) : (
                      <Clock className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                    )}
                    <span
                      className={`text-xs font-medium whitespace-nowrap ${
                        isCurrent
                          ? 'text-slate-100'
                          : completed
                          ? 'text-slate-300'
                          : 'text-slate-500'
                      }`}
                    >
                      {STATUS_LABELS[step]}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {actionError && (
        <div
          role="alert"
          className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
        >
          {actionError}
        </div>
      )}

      {/* Two-Column Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Description & Updates Timeline */}
        <div className="lg:col-span-7 space-y-8">
          <section>
            <h2 className="text-sm font-semibold text-slate-200 mb-3">Description</h2>
            <p className="text-sm text-slate-300 leading-7 whitespace-pre-wrap">
              {complaint.description}
            </p>
          </section>

          {complaint.resolutionSummary && (
            <section className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-5">
              <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold mb-2">
                <CheckCircle2 className="w-4 h-4" />
                Official resolution summary
              </div>
              <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">
                {complaint.resolutionSummary}
              </p>
            </section>
          )}

          {/* Updates Subcollection */}
          <section className="pt-6 border-t border-slate-800/80">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-sm font-semibold text-slate-200">Updates & notes</h2>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {updates.length} {updates.length === 1 ? 'entry' : 'entries'}
              </span>
            </div>

            {loadingUpdates ? (
              <div className="space-y-3 py-4">
                <div className="h-14 rounded-lg bg-slate-800/40 animate-pulse" />
                <div className="h-14 rounded-lg bg-slate-800/40 animate-pulse" />
              </div>
            ) : updates.length === 0 ? (
              <p className="text-sm text-slate-500 py-4">
                No updates yet. Add a note below if you have extra details for the water crew.
              </p>
            ) : (
              <ol className="space-y-4 mb-6">
                {updates.map((u) => (
                  <li
                    key={u.id}
                    className="rounded-lg border border-slate-800/80 bg-[#0D1520] px-4 py-3.5"
                  >
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs mb-1.5">
                      <span className="font-medium text-slate-100">{u.authorName}</span>
                      <span aria-hidden="true" className="text-slate-600">·</span>
                      <span
                        className={
                          u.authorRole === UpdateAuthorRole.OFFICER
                            ? 'text-sky-400'
                            : 'text-slate-400'
                        }
                      >
                        {u.authorRole === UpdateAuthorRole.OFFICER ? 'Water Board' : 'Resident'}
                      </span>
                      {u.nextStatus && (
                        <>
                          <span aria-hidden="true" className="text-slate-600">·</span>
                          <span className={STATUS_TEXT_CLASS[u.nextStatus]}>
                            Set to {STATUS_LABELS[u.nextStatus]}
                          </span>
                        </>
                      )}
                      <span aria-hidden="true" className="text-slate-600">·</span>
                      <span className="text-slate-500 tabular-nums">
                        {formatDateTime(u.createdAt)}
                      </span>
                    </div>
                    <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">
                      {u.message}
                    </p>
                  </li>
                ))}
              </ol>
            )}

            {/* Add note form */}
            <form onSubmit={handlePostComment} className="space-y-3 mt-4">
              <label htmlFor="update-note" className="sr-only">
                Add an update note
              </label>
              <textarea
                id="update-note"
                rows={3}
                maxLength={SCHEMA_LIMITS.messageMax}
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder={
                  emailVerified
                    ? 'Add a follow-up observation or message...'
                    : 'Verify your email address to add updates.'
                }
                disabled={!emailVerified || postingComment}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D1520] border border-slate-800 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none disabled:opacity-60 resize-y"
              />
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-mono text-slate-500 tabular-nums">
                  {commentText.length}/{SCHEMA_LIMITS.messageMax}
                </span>
                <button
                  type="submit"
                  disabled={!emailVerified || postingComment || commentText.trim().length < 2}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 transition-colors disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                >
                  {postingComment ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  Post note
                </button>
              </div>
            </form>
          </section>
        </div>

        {/* Right: Metadata & Admin Dispatch Panel */}
        <aside className="lg:col-span-5 space-y-6">
          <div className="rounded-xl border border-slate-800/80 bg-[#0D1520] p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-200 pb-3 border-b border-slate-800/80">
              Location & report details
            </h2>

            <dl className="space-y-3.5 text-sm">
              <div className="flex items-start gap-3">
                <MapPin className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" />
                <div>
                  <dt className="text-xs text-slate-500">Address & ward</dt>
                  <dd className="text-slate-200 mt-0.5">{complaint.location}</dd>
                  <dd className="text-xs text-slate-400 mt-0.5">{complaint.ward}</dd>
                  {complaint.landmark && (
                    <dd className="text-xs text-slate-500 mt-0.5">Near {complaint.landmark}</dd>
                  )}
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Users className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" />
                <div>
                  <dt className="text-xs text-slate-500">Reporter</dt>
                  <dd className="text-slate-200 mt-0.5">{complaint.reporterName}</dd>
                  {typeof complaint.affectedHouseholds === 'number' && (
                    <dd className="text-xs text-slate-400 mt-0.5 tabular-nums">
                      Approx. {complaint.affectedHouseholds.toLocaleString()} households affected
                    </dd>
                  )}
                </div>
              </div>

              {complaint.contactPhone && (
                <div className="flex items-start gap-3">
                  <Phone className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" />
                  <div>
                    <dt className="text-xs text-slate-500">Callback phone</dt>
                    <dd className="text-slate-200 font-mono tabular-nums mt-0.5">
                      {complaint.contactPhone}
                    </dd>
                  </div>
                </div>
              )}

              <div className="flex items-start gap-3">
                <Wrench className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" />
                <div>
                  <dt className="text-xs text-slate-500">Assigned maintenance team</dt>
                  <dd className="text-slate-200 mt-0.5">
                    {complaint.assignedTeam || 'Pending dispatch assignment'}
                  </dd>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <AlertCircle className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" />
                <div>
                  <dt className="text-xs text-slate-500">Last updated</dt>
                  <dd className="text-slate-300 text-xs font-mono tabular-nums mt-0.5">
                    {formatDateTime(complaint.updatedAt)}
                  </dd>
                </div>
              </div>
            </dl>
          </div>

          {/* Admin Triage Panel */}
          {isAdmin && (
            <form
              onSubmit={handleSaveTriage}
              className="rounded-xl border border-sky-500/25 bg-[#0D1520] p-5 space-y-4"
            >
              <div className="pb-3 border-b border-slate-800/80">
                <h2 className="text-sm font-semibold text-slate-100">Water Board dispatch</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Update status, assign crew, and optionally append an official timeline update.
                </p>
              </div>

              {triageSavedMsg && (
                <p className="text-xs text-emerald-400">{triageSavedMsg}</p>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="t-status" className="block text-xs text-slate-400 mb-1">
                    Status
                  </label>
                  <select
                    id="t-status"
                    value={triageStatus}
                    onChange={(e) => setTriageStatus(e.target.value as ComplaintStatus)}
                    className="w-full h-9 px-2.5 rounded-lg bg-[#070D14] border border-slate-800 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
                  >
                    {Object.values(ComplaintStatus).map((st) => (
                      <option key={st} value={st}>
                        {STATUS_LABELS[st]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="t-severity" className="block text-xs text-slate-400 mb-1">
                    Severity
                  </label>
                  <select
                    id="t-severity"
                    value={triageSeverity}
                    onChange={(e) => setTriageSeverity(e.target.value as ComplaintSeverity)}
                    className="w-full h-9 px-2.5 rounded-lg bg-[#070D14] border border-slate-800 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
                  >
                    {Object.values(ComplaintSeverity).map((sv) => (
                      <option key={sv} value={sv}>
                        {SEVERITY_LABELS[sv]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="t-team" className="block text-xs text-slate-400 mb-1">
                  Assigned team
                </label>
                <input
                  id="t-team"
                  type="text"
                  maxLength={SCHEMA_LIMITS.assignedTeamMax}
                  value={triageTeam}
                  onChange={(e) => setTriageTeam(e.target.value)}
                  placeholder="e.g., Rapid Repair Crew B"
                  className="w-full h-9 px-3 rounded-lg bg-[#070D14] border border-slate-800 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="t-summary" className="block text-xs text-slate-400 mb-1">
                  Resolution summary
                </label>
                <textarea
                  id="t-summary"
                  rows={2}
                  maxLength={SCHEMA_LIMITS.resolutionSummaryMax}
                  value={triageSummary}
                  onChange={(e) => setTriageSummary(e.target.value)}
                  placeholder="Summary shown once issue is addressed"
                  className="w-full px-3 py-2 rounded-lg bg-[#070D14] border border-slate-800 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none resize-y"
                />
              </div>

              <div>
                <label htmlFor="t-note" className="block text-xs text-slate-400 mb-1">
                  Timeline note (optional)
                </label>
                <textarea
                  id="t-note"
                  rows={2}
                  maxLength={SCHEMA_LIMITS.messageMax}
                  value={triageNote}
                  onChange={(e) => setTriageNote(e.target.value)}
                  placeholder="Share dispatch ETA or crew findings"
                  className="w-full px-3 py-2 rounded-lg bg-[#070D14] border border-slate-800 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none resize-y"
                />
              </div>

              <button
                type="submit"
                disabled={savingTriage}
                className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition-colors disabled:opacity-60 whitespace-nowrap"
              >
                {savingTriage && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Save dispatch update
              </button>
            </form>
          )}
        </aside>
      </div>
    </div>
  );
}
