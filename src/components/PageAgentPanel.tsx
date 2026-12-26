import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Send,
  Terminal,
  X,
} from 'lucide-react';
import type {
  AgentMessage,
  GroundingSource,
  VideoPost,
  YouTubeChannel,
} from '../types';
import { safeFetchJson } from '../lib/api';

interface PageAgentPanelProps {
  channel: YouTubeChannel;
  posts: VideoPost[];
  onAgentChanges: (changes: {
    createdPosts?: VideoPost[];
    updatedPosts?: VideoPost[];
    updatedChannel?: YouTubeChannel | null;
  }) => void;
}

export const PageAgentPanel: React.FC<PageAgentPanelProps> = ({
  channel,
  posts,
  onAgentChanges,
}) => {
  const [messages, setMessages] = useState<AgentMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content: `Ready to manage ${channel.name} (${channel.handle}). Ask me to research trending topics in your niche, create and schedule new video posts with full SEO descriptions and tags, or audit your existing queue.`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const starterPrompts = [
    `Research 2 trending topics in ${channel.niche} and create them as scheduled drafts with full SEO tags`,
    `Audit my current queue for ${channel.name} and upgrade any weak titles or missing tag budgets`,
    `Create a high-CTR YouTube Short draft targeting one of my core keyword pillars`,
  ];

  const handleSend = async (promptText?: string) => {
    const text = (promptText ?? input).trim();
    if (!text || sending) return;

    const userMsg: AgentMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!promptText) setInput('');
    setSending(true);
    setErrorMsg(null);

    try {
      const data = await safeFetchJson<{
        reply?: string;
        actionsPerformed?: string[];
        groundingSources?: GroundingSource[];
        createdPosts?: VideoPost[];
        updatedPosts?: VideoPost[];
        updatedChannel?: YouTubeChannel | null;
      }>('/api/ai/agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          activeChannelId: channel.id,
          channel,
          posts,
          history: nextHistory
            .filter((m) => m.id !== 'welcome')
            .map((m) => ({ role: m.role, content: m.content })),
        }),
      });

      onAgentChanges({
        createdPosts: data.createdPosts,
        updatedPosts: data.updatedPosts,
        updatedChannel: data.updatedChannel,
      });

      const assistantMsg: AgentMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: data.reply || 'Done.',
        actionsPerformed: Array.isArray(data.actionsPerformed)
          ? data.actionsPerformed
          : [],
        groundingSources: Array.isArray(data.groundingSources)
          ? data.groundingSources
          : [],
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach page agent.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Left: Quick Commands & Channel Context */}
      <div className="space-y-4 xl:col-span-4">
        <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Autonomous Page Agent
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Connected directly to <span className="font-medium text-slate-800">{channel.name}</span>.
              The agent searches live web trends and writes posts, tags, and schedules straight
              into your studio queue.
            </p>
          </div>

          <div className="border-t border-slate-100 pt-3">
            <p className="text-[11px] font-semibold text-slate-500">Quick Workflows</p>
            <div className="mt-2 space-y-2">
              {starterPrompts.map((prompt, idx) => (
                <button
                  key={idx}
                  type="button"
                  disabled={sending}
                  onClick={() => handleSend(prompt)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 text-left text-xs leading-relaxed text-slate-700 transition-colors hover:border-slate-300 hover:bg-white hover:text-slate-900 disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Right: Conversational Thread */}
      <div className="xl:col-span-8">
        <section className="flex h-[640px] flex-col rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <Terminal className="h-4 w-4 text-red-600" />
              <h2 className="text-sm font-semibold text-slate-900">
                Channel Operations Thread · {channel.handle}
              </h2>
            </div>
            <span className="font-mono text-[11px] text-slate-500">
              Live Search &amp; Workspace Actions
            </span>
          </div>

          {errorMsg && (
            <div className="mx-5 mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <div className="flex-1">{errorMsg}</div>
              <button type="button" onClick={() => setErrorMsg(null)}>
                <X className="h-4 w-4 text-red-600" />
              </button>
            </div>
          )}

          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-200 bg-slate-50 text-slate-800'
                  }`}
                >
                  <p className="whitespace-pre-wrap">{msg.content}</p>

                  {msg.actionsPerformed && msg.actionsPerformed.length > 0 && (
                    <div className="mt-3 space-y-1.5 border-t border-slate-200 pt-2.5">
                      <p className="text-[11px] font-semibold text-emerald-700">
                        Workspace Updates Applied:
                      </p>
                      {msg.actionsPerformed.map((act, i) => (
                        <div
                          key={i}
                          className="flex items-center gap-1.5 text-xs text-slate-700"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          <span>{act}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {msg.groundingSources && msg.groundingSources.length > 0 && (
                    <div className="mt-3 border-t border-slate-200 pt-2">
                      <p className="text-[11px] font-medium text-slate-500">Sources:</p>
                      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                        {msg.groundingSources.map((src, i) => (
                          <a
                            key={i}
                            href={src.uri}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] text-slate-600 underline hover:text-slate-900"
                          >
                            <span className="max-w-[180px] truncate">{src.title}</span>
                            <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
                <span className="mt-1 px-1 font-mono text-[10px] text-slate-400">
                  {msg.timestamp}
                </span>
              </div>
            ))}

            {sending && (
              <div className="flex items-start">
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-500">
                  Researching &amp; executing channel actions...
                </div>
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex items-center gap-2.5 border-t border-slate-200 p-4"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={`Give ${channel.name} agent an instruction (e.g., "Draft 2 videos on...")`}
              className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Send</span>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
};
