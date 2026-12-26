import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, Eye, Save, Search, Trash2, X } from 'lucide-react';
import type { YouTubeChannel } from '../types';
import { ChannelSeoAuditPanel } from './ChannelSeoAuditPanel';

interface ChannelSettingsProps {
  channel: YouTubeChannel;
  totalChannels: number;
  isMissingOnYouTube?: boolean;
  accessToken: string | null;
  onSignIn: () => Promise<void>;
  onUpdateChannel: (updated: YouTubeChannel) => Promise<void>;
  onOpenChannelSearch: () => void;
  onDeleteChannel: (channelId: string) => Promise<void>;
}

export const ChannelSettings: React.FC<ChannelSettingsProps> = ({
  channel,
  totalChannels: _totalChannels,
  isMissingOnYouTube = false,
  accessToken,
  onSignIn,
  onUpdateChannel,
  onOpenChannelSearch,
  onDeleteChannel,
}) => {
  const [form, setForm] = useState<YouTubeChannel>(channel);
  const [pillarInput, setPillarInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  const [removing, setRemoving] = useState(false);

  const isPreview = Boolean(channel.isTemporaryPreview);

  useEffect(() => {
    setForm(channel);
    setConfirmingRemove(false);
  }, [channel]);

  const handleConfirmRemove = async () => {
    setRemoving(true);
    try {
      await onDeleteChannel(channel.id);
    } finally {
      setRemoving(false);
      setConfirmingRemove(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isPreview) return;
    setSaving(true);
    try {
      await onUpdateChannel(form);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2000);
    } finally {
      setSaving(false);
    }
  };

  const handleAddPillar = () => {
    const clean = pillarInput.trim().toLowerCase();
    if (!clean || form.keywordPillars.includes(clean)) {
      setPillarInput('');
      return;
    }
    setForm({ ...form, keywordPillars: [...form.keywordPillars, clean] });
    setPillarInput('');
  };

  return (
    <div className="space-y-6">
      {isMissingOnYouTube && !isPreview && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div>
              <p className="font-bold">Missing on YouTube</p>
              <p className="mt-0.5 text-amber-900">
                This channel was not found on YouTube during your last sync. If it was deleted, you can remove it from TubeWave Studio in one click.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onDeleteChannel(channel.id)}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Remove Channel</span>
          </button>
        </div>
      )}

      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-base font-bold text-slate-900">
            Channel Profile &amp; Page Defaults
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            {isPreview
              ? 'Temporary search preview — read-only and not saved to your account.'
              : 'Configure brand voice, default description links, and SEO keyword pillars used by the agent.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!isPreview &&
            (confirmingRemove ? (
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs">
                <span className="font-medium text-red-900">Remove?</span>
                <button
                  type="button"
                  disabled={removing}
                  onClick={() => void handleConfirmRemove()}
                  className="rounded bg-red-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                >
                  {removing ? 'Removing...' : 'Confirm'}
                </button>
                <button
                  type="button"
                  disabled={removing}
                  onClick={() => setConfirmingRemove(false)}
                  className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmingRemove(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Remove Channel</span>
              </button>
            ))}
          <button
            type="button"
            onClick={onOpenChannelSearch}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
          >
            <Search className="h-3.5 w-3.5" />
            <span>Find / Connect Channel</span>
          </button>
        </div>
      </div>

      {isPreview && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <Eye className="h-4 w-4 shrink-0 text-amber-700" />
          <span>
            This channel is open in temporary search preview mode. Settings cannot be saved to your account unless you own or manage the channel.
          </span>
        </div>
      )}

      {!isPreview && (
        <ChannelSeoAuditPanel
          channel={channel}
          accessToken={accessToken}
          onSignIn={onSignIn}
        />
      )}

      <form
        onSubmit={handleSave}
        className="rounded-xl border border-slate-200 bg-white p-6 space-y-6"
      >
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-700">Channel Name</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Channel Handle</label>
            <input
              type="text"
              value={form.handle}
              onChange={(e) => setForm({ ...form, handle: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Channel Niche &amp; Positioning
            </label>
            <input
              type="text"
              value={form.niche}
              onChange={(e) => setForm({ ...form, niche: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Upload Schedule Cadence
            </label>
            <input
              type="text"
              value={form.uploadSchedule}
              onChange={(e) => setForm({ ...form, uploadSchedule: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Target Audience</label>
            <input
              type="text"
              value={form.targetAudience}
              onChange={(e) => setForm({ ...form, targetAudience: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Subscriber Milestone Label
            </label>
            <input
              type="text"
              value={form.subscriberCount}
              onChange={(e) => setForm({ ...form, subscriberCount: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700">
            Brand Voice &amp; Editorial Tone
          </label>
          <textarea
            rows={2}
            value={form.brandVoice}
            onChange={(e) => setForm({ ...form, brandVoice: e.target.value })}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700">
            Default Description Links &amp; Sponsor Footer
          </label>
          <textarea
            rows={3}
            value={form.defaultLinks}
            onChange={(e) => setForm({ ...form, defaultLinks: e.target.value })}
            placeholder="Links appended automatically when copying descriptions..."
            className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700">
            Core Channel SEO Keyword Pillars
          </label>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {form.keywordPillars.map((kw) => (
              <span
                key={kw}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-800"
              >
                <span>{kw}</span>
                <button
                  type="button"
                  onClick={() =>
                    setForm({
                      ...form,
                      keywordPillars: form.keywordPillars.filter((k) => k !== kw),
                    })
                  }
                  className="text-slate-400 hover:text-red-600"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
          <div className="mt-2 flex max-w-md gap-2">
            <input
              type="text"
              value={pillarInput}
              onChange={(e) => setPillarInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddPillar();
                }
              }}
              placeholder="Add core keyword pillar..."
              className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs focus:border-slate-400 focus:bg-white focus:outline-none"
            />
            <button
              type="button"
              onClick={handleAddPillar}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Add
            </button>
          </div>
        </div>

        {!isPreview && (
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-5">
            {confirmingRemove ? (
              <div className="inline-flex flex-wrap items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs">
                <span className="font-medium text-red-900">
                  Remove &ldquo;{channel.name}&rdquo; from TubeWave Studio?
                </span>
                <button
                  type="button"
                  disabled={removing}
                  onClick={() => void handleConfirmRemove()}
                  className="rounded-md bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                >
                  {removing ? 'Removing...' : 'Yes, Remove'}
                </button>
                <button
                  type="button"
                  disabled={removing}
                  onClick={() => setConfirmingRemove(false)}
                  className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmingRemove(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 py-2 text-xs font-medium text-red-600 hover:bg-red-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Remove Channel</span>
              </button>
            )}

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {savedNotice ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Saved</span>
                </>
              ) : (
                <>
                  <Save className="h-3.5 w-3.5" />
                  <span>{saving ? 'Saving...' : 'Save Channel Settings'}</span>
                </>
              )}
            </button>
          </div>
        )}
      </form>
    </div>
  );
};
