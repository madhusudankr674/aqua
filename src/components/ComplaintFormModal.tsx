import React, { useEffect, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { collection, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  CATEGORY_LABELS,
  clampText,
  COMMON_WARDS,
  ComplaintCategory,
  type ComplaintFormValues,
  ComplaintSeverity,
  ComplaintStatus,
  generateReferenceCode,
  SCHEMA_LIMITS,
  SEVERITY_LABELS,
  validateComplaintForm,
  type WaterComplaint,
} from '../lib/validation';
import { useAuth } from '../context/AuthContext';

interface ComplaintFormModalProps {
  isOpen: boolean;
  editingComplaint?: WaterComplaint | null;
  onClose: () => void;
  onSaved: (complaintId: string) => void;
}

const EMPTY_VALUES: ComplaintFormValues = {
  title: '',
  description: '',
  category: ComplaintCategory.PIPE_LEAK,
  severity: ComplaintSeverity.MEDIUM,
  ward: '',
  location: '',
  landmark: '',
  contactPhone: '',
  affectedHouseholds: '',
};

export function ComplaintFormModal({
  isOpen,
  editingComplaint,
  onClose,
  onSaved,
}: ComplaintFormModalProps) {
  const { user, profile, emailVerified } = useAuth();
  const [values, setValues] = useState<ComplaintFormValues>(EMPTY_VALUES);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (editingComplaint) {
      setValues({
        title: editingComplaint.title,
        description: editingComplaint.description,
        category: editingComplaint.category,
        severity: editingComplaint.severity,
        ward: editingComplaint.ward,
        location: editingComplaint.location,
        landmark: editingComplaint.landmark ?? '',
        contactPhone: editingComplaint.contactPhone ?? '',
        affectedHouseholds:
          typeof editingComplaint.affectedHouseholds === 'number'
            ? String(editingComplaint.affectedHouseholds)
            : '',
      });
    } else {
      setValues({
        ...EMPTY_VALUES,
        ward: profile?.ward || '',
        location: profile?.address || '',
        contactPhone: profile?.phone || '',
      });
    }
    setErrors({});
    setSubmitError(null);
  }, [isOpen, editingComplaint, profile]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, saving, onClose]);

  if (!isOpen) return null;

  const setField = <K extends keyof ComplaintFormValues>(key: K, val: ComplaintFormValues[K]) => {
    setValues((prev) => ({ ...prev, [key]: val }));
    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    if (!emailVerified) {
      setSubmitError(
        'Please verify your email address before submitting or editing a water complaint. Check your inbox or click "Resend email" in the banner above.'
      );
      return;
    }

    const validationErrors = validateComplaintForm(values);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setSaving(true);
    setSubmitError(null);

    const trimmedHouseholds = values.affectedHouseholds.trim();
    const householdsInt = trimmedHouseholds ? Math.floor(Number(trimmedHouseholds)) : null;

    try {
      if (editingComplaint) {
        const path = `complaints/${editingComplaint.id}`;
        const updatePayload: Record<string, unknown> = {
          title: clampText(values.title, SCHEMA_LIMITS.titleMax),
          description: clampText(values.description, SCHEMA_LIMITS.descriptionMax),
          category: values.category,
          severity: values.severity,
          ward: clampText(values.ward, SCHEMA_LIMITS.wardMax),
          location: clampText(values.location, SCHEMA_LIMITS.locationMax),
          landmark: clampText(values.landmark, SCHEMA_LIMITS.landmarkMax),
          contactPhone: clampText(values.contactPhone, SCHEMA_LIMITS.phoneMax),
          updatedAt: serverTimestamp(),
        };
        if (householdsInt !== null) {
          updatePayload.affectedHouseholds = householdsInt;
        }
        try {
          await updateDoc(doc(db, 'complaints', editingComplaint.id), updatePayload);
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
        onSaved(editingComplaint.id);
      } else {
        const newRef = doc(collection(db, 'complaints'));
        const path = `complaints/${newRef.id}`;
        const createPayload: Record<string, unknown> = {
          referenceCode: generateReferenceCode(),
          reporterId: user.uid,
          reporterName: clampText(
            profile?.displayName || user.displayName || user.email?.split('@')[0] || 'Resident',
            SCHEMA_LIMITS.displayNameMax
          ),
          title: clampText(values.title, SCHEMA_LIMITS.titleMax),
          description: clampText(values.description, SCHEMA_LIMITS.descriptionMax),
          category: values.category,
          severity: values.severity,
          status: ComplaintStatus.SUBMITTED,
          ward: clampText(values.ward, SCHEMA_LIMITS.wardMax),
          location: clampText(values.location, SCHEMA_LIMITS.locationMax),
          landmark: clampText(values.landmark, SCHEMA_LIMITS.landmarkMax),
          contactPhone: clampText(values.contactPhone, SCHEMA_LIMITS.phoneMax),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (householdsInt !== null) {
          createPayload.affectedHouseholds = householdsInt;
        }
        try {
          await setDoc(newRef, createPayload);
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, path);
        }
        onSaved(newRef.id);
      }
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Could not save complaint. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="complaint-modal-title"
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-xl border border-slate-800 bg-[#0D1520] text-slate-100 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 shrink-0">
          <div>
            <h2 id="complaint-modal-title" className="text-lg font-semibold text-slate-50">
              {editingComplaint ? 'Edit complaint' : 'Report a water problem'}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Provide location and issue details so the nearest maintenance team can respond.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close modal"
            className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-5" noValidate>
          {submitError && (
            <div
              role="alert"
              className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200 leading-relaxed"
            >
              {submitError}
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="c-title" className="text-xs font-medium text-slate-300">
                Issue summary
              </label>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {values.title.length}/{SCHEMA_LIMITS.titleMax}
              </span>
            </div>
            <input
              id="c-title"
              type="text"
              maxLength={SCHEMA_LIMITS.titleMax}
              value={values.title}
              onChange={(e) => setField('title', e.target.value)}
              placeholder="e.g., Main water pipe burst near Oak Street intersection"
              className="w-full h-10 px-3.5 rounded-lg bg-[#070D14] border border-slate-800 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
            />
            {errors.title && <p className="mt-1 text-xs text-rose-400">{errors.title}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="c-category" className="block text-xs font-medium text-slate-300 mb-1.5">
                Problem category
              </label>
              <select
                id="c-category"
                value={values.category}
                onChange={(e) => setField('category', e.target.value as ComplaintCategory)}
                className="w-full h-10 px-3 rounded-lg bg-[#070D14] border border-slate-800 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
              >
                {Object.values(ComplaintCategory).map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="c-severity" className="block text-xs font-medium text-slate-300 mb-1.5">
                Urgency level
              </label>
              <select
                id="c-severity"
                value={values.severity}
                onChange={(e) => setField('severity', e.target.value as ComplaintSeverity)}
                className="w-full h-10 px-3 rounded-lg bg-[#070D14] border border-slate-800 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
              >
                {Object.values(ComplaintSeverity).map((sev) => (
                  <option key={sev} value={sev}>
                    {SEVERITY_LABELS[sev]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="c-description" className="text-xs font-medium text-slate-300">
                Detailed description
              </label>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {values.description.length}/{SCHEMA_LIMITS.descriptionMax}
              </span>
            </div>
            <textarea
              id="c-description"
              rows={4}
              maxLength={SCHEMA_LIMITS.descriptionMax}
              value={values.description}
              onChange={(e) => setField('description', e.target.value)}
              placeholder="When did the problem start? Is water actively flooding the street or affecting drinking supply?"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#070D14] border border-slate-800 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none resize-y"
            />
            {errors.description && <p className="mt-1 text-xs text-rose-400">{errors.description}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="c-ward" className="block text-xs font-medium text-slate-300 mb-1.5">
                Ward / zone
              </label>
              <input
                id="c-ward"
                list="aqua-wards-list"
                type="text"
                maxLength={SCHEMA_LIMITS.wardMax}
                value={values.ward}
                onChange={(e) => setField('ward', e.target.value)}
                placeholder="Select or type your ward"
                className="w-full h-10 px-3.5 rounded-lg bg-[#070D14] border border-slate-800 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
              />
              <datalist id="aqua-wards-list">
                {COMMON_WARDS.map((w) => (
                  <option key={w} value={w} />
                ))}
              </datalist>
              {errors.ward && <p className="mt-1 text-xs text-rose-400">{errors.ward}</p>}
            </div>

            <div>
              <label htmlFor="c-households" className="block text-xs font-medium text-slate-300 mb-1.5">
                Estimated households affected (optional)
              </label>
              <input
                id="c-households"
                type="number"
                min={SCHEMA_LIMITS.householdsMin}
                max={SCHEMA_LIMITS.householdsMax}
                step={1}
                value={values.affectedHouseholds}
                onChange={(e) => setField('affectedHouseholds', e.target.value)}
                placeholder="e.g., 12"
                className="w-full h-10 px-3.5 rounded-lg bg-[#070D14] border border-slate-800 text-sm font-mono tabular-nums text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
              />
              {errors.affectedHouseholds && (
                <p className="mt-1 text-xs text-rose-400">{errors.affectedHouseholds}</p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="c-location" className="block text-xs font-medium text-slate-300 mb-1.5">
              Street address or exact location
            </label>
            <input
              id="c-location"
              type="text"
              maxLength={SCHEMA_LIMITS.locationMax}
              value={values.location}
              onChange={(e) => setField('location', e.target.value)}
              placeholder="House number, street name, or intersection"
              className="w-full h-10 px-3.5 rounded-lg bg-[#070D14] border border-slate-800 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
            />
            {errors.location && <p className="mt-1 text-xs text-rose-400">{errors.location}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="c-landmark" className="block text-xs font-medium text-slate-300 mb-1.5">
                Nearby landmark (optional)
              </label>
              <input
                id="c-landmark"
                type="text"
                maxLength={SCHEMA_LIMITS.landmarkMax}
                value={values.landmark}
                onChange={(e) => setField('landmark', e.target.value)}
                placeholder="e.g., Opposite City Library"
                className="w-full h-10 px-3.5 rounded-lg bg-[#070D14] border border-slate-800 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
              />
              {errors.landmark && <p className="mt-1 text-xs text-rose-400">{errors.landmark}</p>}
            </div>

            <div>
              <label htmlFor="c-phone" className="block text-xs font-medium text-slate-300 mb-1.5">
                Callback phone (optional)
              </label>
              <input
                id="c-phone"
                type="tel"
                maxLength={SCHEMA_LIMITS.phoneMax}
                value={values.contactPhone}
                onChange={(e) => setField('contactPhone', e.target.value)}
                placeholder="+1 (555) 000-0000"
                className="w-full h-10 px-3.5 rounded-lg bg-[#070D14] border border-slate-800 text-sm font-mono tabular-nums text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
              />
              {errors.contactPhone && (
                <p className="mt-1 text-xs text-rose-400">{errors.contactPhone}</p>
              )}
            </div>
          </div>

          {/* Footer Buttons */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-700 text-slate-300 hover:text-slate-100 hover:bg-slate-800/60 transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {editingComplaint ? 'Save changes' : 'Submit complaint'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
