import React, { useEffect, useState } from 'react';
import { Check, Plus, Save, Trash2, X } from 'lucide-react';
import type { YouTubeChannel } from '../types';
import { CHANNEL_AVATARS } from '../constants';

interface ChannelSettingsProps {
  channel: YouTubeChannel;
  totalChannels: number;
  onUpdateChannel: (updated: YouTubeChannel) => Promise<void>;
  onCreateChannel: (payload: Partial<YouTubeChannel>) => Promise<void>;
  onDeleteChannel: (channelId: string) => Promise<void>;
}

export const ChannelSettings: React.FC<ChannelSettingsProps> = ({
  channel,
  totalChannels,
  onUpdateChannel,
  onCreateChannel,
  onDeleteChannel,
}) => {
  const [form, setForm] = useState<YouTubeChannel>(channel);
  const [pillarInput, setPillarInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const [showNewForm, setShowNewForm] = useState(false);
  const [newChannelName, setNewChannelName] = useState('');
  const [newChannelHandle, setNewChannelHandle] = useState('');
  const [newChannelNiche, setNewChannelNiche] = useState('');
  const [newChannelAvatar, setNewChannelAvatar] = useState(CHANNEL_AVATARS[0].url);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    setForm(channel);
  }, [channel]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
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

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChannelName.trim()) return;
    setCreating(true);
    try {
      await onCreateChannel({
        name: newChannelName.trim(),
        handle: newChannelHandle.trim(),
        niche: newChannelNiche.trim(),
        avatarUrl: newChannelAvatar,
      });
      setNewChannelName('');
      setNewChannelHandle('');
      setNewChannelNiche('');
      setShowNewForm(false);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-base font-bold text-slate-900">
            Channel Profile &amp; Page Defaults
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Configure brand voice, default description links, and SEO keyword pillars used by
            the agent.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowNewForm((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{showNewForm ? 'Close New Channel' : 'Add YouTube Channel'}</span>
        </button>
      </div>

      {showNewForm && (
        <form
          onSubmit={handleCreateSubmit}
          className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
        >
          <h2 className="text-sm font-semibold text-slate-900">
            Connect or Create New Channel Workspace
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">Channel Name</label>
              <input
                type="text"
                required
                value={newChannelName}
                onChange={(e) => setNewChannelName(e.target.value)}
                placeholder="e.g., Pixel & Motion"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">@Handle</label>
              <input
                type="text"
                value={newChannelHandle}
                onChange={(e) => setNewChannelHandle(e.target.value)}
                placeholder="@pixelandmotion"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Primary Niche</label>
              <input
                type="text"
                value={newChannelNiche}
                onChange={(e) => setNewChannelNiche(e.target.value)}
                placeholder="Motion Design & Editing"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4">
            <div className="flex items-center gap-3">
              <span className="text-xs font-medium text-slate-700">Avatar Preset:</span>
              {CHANNEL_AVATARS.map((av) => (
                <button
                  key={av.id}
                  type="button"
                  onClick={() => setNewChannelAvatar(av.url)}
                  className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                    newChannelAvatar === av.url
                      ? 'border-red-600 bg-red-50/40 font-medium text-slate-900'
                      : 'border-slate-200 text-slate-600'
                  }`}
                >
                  <img
                    src={av.url}
                    alt={av.label}
                    referrerPolicy="no-referrer"
                    className="h-6 w-6 rounded-full object-cover"
                  />
                  <span>{av.label}</span>
                </button>
              ))}
            </div>
            <button
              type="submit"
              disabled={creating}
              className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
            >
              {creating ? 'Creating...' : 'Create Channel'}
            </button>
          </div>
        </form>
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

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-5">
          {totalChannels > 1 ? (
            <button
              type="button"
              onClick={() => onDeleteChannel(channel.id)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 py-2 text-xs font-medium text-red-600 hover:bg-red-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete Channel</span>
            </button>
          ) : (
            <span className="text-xs text-slate-400">
              Primary channel workspace active
            </span>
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
      </form>
    </div>
  );
};
