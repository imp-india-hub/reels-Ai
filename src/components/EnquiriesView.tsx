import React, { useEffect, useState } from 'react';
import { Mail, Phone, RefreshCw, User, Inbox, Calendar } from 'lucide-react';
import { safeFetchJson } from '../lib/api';

interface EnquiryItem {
  id: string;
  name: string;
  number: string;
  email: string;
  createdAt: string;
}

export const EnquiriesView: React.FC = () => {
  const [enquiries, setEnquiries] = useState<EnquiryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchEnquiries = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await safeFetchJson<{ enquiries?: EnquiryItem[] }>('/api/contact');
      setEnquiries(Array.isArray(data.enquiries) ? data.enquiries : []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load enquiries.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchEnquiries();
  }, []);

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Inbox className="h-6 w-6 text-red-600" />
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900">
              Customer Enquiries &amp; Leads
            </h1>
          </div>
          <p className="text-sm text-slate-600">
            Prospect submissions captured from the public homepage contact form (Name, Number, and Email).
          </p>
        </div>
        <button
          type="button"
          onClick={() => void fetchEnquiries()}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50 transition-colors self-start sm:self-auto"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Enquiries</span>
        </button>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700">
          {errorMsg}
        </div>
      )}

      {loading && enquiries.length === 0 ? (
        <div className="flex h-48 items-center justify-center text-sm text-slate-500">
          Loading enquiries...
        </div>
      ) : enquiries.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center space-y-3">
          <Inbox className="h-10 w-10 text-slate-400" />
          <h3 className="font-display text-base font-bold text-slate-900">No enquiries captured yet</h3>
          <p className="max-w-sm text-xs text-slate-500">
            When prospective clients or creators submit the contact form on your public homepage, their details will appear here instantly.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {enquiries.map((enq) => (
            <div
              key={enq.id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4 transition-all hover:shadow-md"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 font-display text-base font-bold text-slate-900">
                    <User className="h-4 w-4 text-red-600 shrink-0" />
                    <span>{enq.name}</span>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-[11px] text-slate-600">
                    <Calendar className="h-3 w-3" />
                    {new Date(enq.createdAt).toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>

                <div className="space-y-2 pt-1 text-xs text-slate-700">
                  <div className="flex items-center gap-2">
                    <Phone className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <a
                      href={`tel:${enq.number}`}
                      className="font-mono font-medium text-slate-900 hover:text-red-600 transition-colors"
                    >
                      {enq.number}
                    </a>
                  </div>
                  <div className="flex items-center gap-2">
                    <Mail className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <a
                      href={`mailto:${enq.email}`}
                      className="font-medium text-slate-900 hover:text-red-600 truncate transition-colors"
                    >
                      {enq.email}
                    </a>
                  </div>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-3 flex items-center justify-between">
                <a
                  href={`mailto:${enq.email}?subject=TubePilot%20Studio%20Enquiry%20Follow-up`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 transition-colors"
                >
                  <Mail className="h-3 w-3" />
                  <span>Reply via Email</span>
                </a>
                <a
                  href={`tel:${enq.number}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  <Phone className="h-3 w-3" />
                  <span>Call Number</span>
                </a>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
