import React, { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, MailCheck, RefreshCw, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { COMMON_WARDS, SCHEMA_LIMITS } from '../lib/validation';

export function ProfileView() {
  const { user, profile, isAdmin, emailVerified, updateUserProfile, resendVerification, refreshAuthUser } =
    useAuth();

  const [displayName, setDisplayName] = useState(profile?.displayName ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [ward, setWard] = useState(profile?.ward ?? '');
  const [address, setAddress] = useState(profile?.address ?? '');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);

  useEffect(() => {
    setDisplayName(profile?.displayName ?? '');
    setPhone(profile?.phone ?? '');
    setWard(profile?.ward ?? '');
    setAddress(profile?.address ?? '');
  }, [profile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedMsg(null);
    setErrorMsg(null);

    if (displayName.trim().length < SCHEMA_LIMITS.displayNameMin) {
      setErrorMsg('Display name cannot be empty.');
      return;
    }

    setSaving(true);
    try {
      await updateUserProfile({ displayName, phone, ward, address });
      setSavedMsg('Profile saved. Defaults will pre-fill future water reports.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleResend = async () => {
    setVerifyBusy(true);
    setVerifyNotice(null);
    try {
      await resendVerification();
      setVerifyNotice(`Verification email sent to ${user?.email}.`);
    } catch {
      setVerifyNotice('Could not send email right now. Please wait a moment and try again.');
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleRefresh = async () => {
    setVerifyBusy(true);
    setVerifyNotice(null);
    try {
      const verified = await refreshAuthUser();
      setVerifyNotice(
        verified
          ? 'Your email is verified.'
          : 'Still awaiting verification. Click the link sent to your inbox first.'
      );
    } finally {
      setVerifyBusy(false);
    }
  };

  const providers =
    user?.providerData.map((p) => (p.providerId === 'google.com' ? 'Google' : 'Email / Password')) ??
    [];

  return (
    <div className="max-w-2xl space-y-8">
      <header className="pb-5 border-b border-slate-800/80">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-50">Account & profile</h1>
        <p className="text-sm text-slate-400 mt-1">
          Keep your default ward and contact details ready so reporting urgent leaks is faster.
        </p>
      </header>

      {/* Verification & Role Overview */}
      <section className="rounded-xl border border-slate-800/80 bg-[#0D1520] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs text-slate-500">Signed in as</p>
            <p className="text-sm font-medium text-slate-100 mt-0.5">{user?.email}</p>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400 mt-1.5">
              <span>{providers.join(', ') || 'Firebase Auth'}</span>
              <span aria-hidden="true">·</span>
              {emailVerified ? (
                <span className="inline-flex items-center gap-1 text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Email verified
                </span>
              ) : (
                <span className="text-amber-400">Verification pending</span>
              )}
              {isAdmin && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-sky-400">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Water Board Admin
                  </span>
                </>
              )}
            </div>
          </div>

          {!emailVerified && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleResend}
                disabled={verifyBusy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-700 text-slate-200 hover:bg-slate-800/70 transition-colors whitespace-nowrap"
              >
                <MailCheck className="w-3.5 h-3.5" />
                Resend email
              </button>
              <button
                type="button"
                onClick={handleRefresh}
                disabled={verifyBusy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 transition-colors whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${verifyBusy ? 'animate-spin' : ''}`} />
                Refresh status
              </button>
            </div>
          )}
        </div>
        {verifyNotice && <p className="text-xs text-slate-300 pt-2 border-t border-slate-800/80">{verifyNotice}</p>}
      </section>

      {/* Editable Details */}
      <form onSubmit={handleSave} className="space-y-5">
        {errorMsg && (
          <div role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
            {errorMsg}
          </div>
        )}
        {savedMsg && (
          <div role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
            {savedMsg}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="p-name" className="block text-xs font-medium text-slate-300 mb-1.5">
              Full name
            </label>
            <input
              id="p-name"
              type="text"
              maxLength={SCHEMA_LIMITS.displayNameMax}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full h-10 px-3.5 rounded-lg bg-[#0D1520] border border-slate-800 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="p-phone" className="block text-xs font-medium text-slate-300 mb-1.5">
              Default phone number
            </label>
            <input
              id="p-phone"
              type="tel"
              maxLength={SCHEMA_LIMITS.phoneMax}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+1 (555) 000-0000"
              className="w-full h-10 px-3.5 rounded-lg bg-[#0D1520] border border-slate-800 text-sm font-mono tabular-nums text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="p-ward" className="block text-xs font-medium text-slate-300 mb-1.5">
            Default ward / zone
          </label>
          <input
            id="p-ward"
            list="profile-wards-list"
            type="text"
            maxLength={SCHEMA_LIMITS.wardMax}
            value={ward}
            onChange={(e) => setWard(e.target.value)}
            placeholder="Select or type your ward"
            className="w-full h-10 px-3.5 rounded-lg bg-[#0D1520] border border-slate-800 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
          />
          <datalist id="profile-wards-list">
            {COMMON_WARDS.map((w) => (
              <option key={w} value={w} />
            ))}
          </datalist>
        </div>

        <div>
          <label htmlFor="p-address" className="block text-xs font-medium text-slate-300 mb-1.5">
            Default street address
          </label>
          <input
            id="p-address"
            type="text"
            maxLength={SCHEMA_LIMITS.addressMax}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Street address for faster complaint filing"
            className="w-full h-10 px-3.5 rounded-lg bg-[#0D1520] border border-slate-800 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
          />
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 transition-colors disabled:opacity-60 whitespace-nowrap"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            Save profile
          </button>
        </div>
      </form>
    </div>
  );
}
