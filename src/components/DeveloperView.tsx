import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Ban,
  Bug,
  Check,
  CheckCircle2,
  Clock,
  Inbox,
  Lightbulb,
  MessageSquare,
  RefreshCw,
  Search,
  Send,
  Shield,
  Trash2,
  Unlock,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type {
  AccessControlRecord,
  AccessStatus,
  DeveloperMessageRecord,
  DeveloperMessageStatus,
  DeveloperMessageType,
} from '../types';
import {
  deleteDeveloperMessageInCloud,
  fetchAllAccessControlsForDeveloper,
  fetchAllDeveloperMessagesForDeveloper,
  fetchMyDeveloperMessages,
  isDeveloperAccount,
  setUserAccessStatusByDeveloper,
  submitDeveloperMessage,
  updateDeveloperMessageByAdmin,
} from '../utils/firestoreSync';
import { DeveloperPerformancePanel } from './DeveloperPerformancePanel';

interface DeveloperViewProps {
  googleUser: User;
  onToast: (msg: string) => void;
}

type AdminTab = 'access' | 'inbox' | 'performance';
type AccessFilter = 'pending' | 'approved' | 'blocked' | 'rejected' | 'all';
type InboxTypeFilter = 'all' | DeveloperMessageType;
type InboxStatusFilter = 'all' | DeveloperMessageStatus;

const MESSAGE_TYPE_META: Record<
  DeveloperMessageType,
  {
    label: string;
    shortLabel: string;
    placeholderTitle: string;
    placeholderBody: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  message: {
    label: 'Message developer',
    shortLabel: 'Message',
    placeholderTitle: 'e.g. Question about 1-3-7-21 schedule',
    placeholderBody: 'Write your message to the developer...',
    icon: MessageSquare,
  },
  bug: {
    label: 'Report a bug',
    shortLabel: 'Bug Report',
    placeholderTitle: 'e.g. Calendar sync button froze on mobile',
    placeholderBody: 'Describe what happened, what page you were on, and how to reproduce it...',
    icon: Bug,
  },
  suggestion: {
    label: 'Suggest an update',
    shortLabel: 'Update Idea',
    placeholderTitle: 'e.g. Add chapter-wise PYQ timer in Drill',
    placeholderBody: 'Describe the feature or improvement you would like to see...',
    icon: Lightbulb,
  },
};

function formatShortTime(ms: number | null): string {
  if (!ms) return 'Just now';
  try {
    return new Date(ms).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function DeveloperView({ googleUser, onToast }: DeveloperViewProps) {
  const isAdmin = isDeveloperAccount(googleUser);

  if (isAdmin) {
    return <DeveloperAdminHub googleUser={googleUser} onToast={onToast} />;
  }

  return <StudentDeveloperSupportView googleUser={googleUser} onToast={onToast} />;
}

// ============================================================================
// Student View: Message Developer, Report a Bug, Suggest an Update
// ============================================================================
function StudentDeveloperSupportView({
  googleUser,
  onToast,
}: {
  googleUser: User;
  onToast: (msg: string) => void;
}) {
  const [msgType, setMsgType] = useState<DeveloperMessageType>('message');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [myMessages, setMyMessages] = useState<DeveloperMessageRecord[]>([]);
  const [loadingList, setLoadingList] = useState(true);

  const loadMine = useCallback(async () => {
    setLoadingList(true);
    try {
      const list = await fetchMyDeveloperMessages(googleUser.uid);
      setMyMessages(list);
    } catch {
      onToast('Could not load your previous messages');
    } finally {
      setLoadingList(false);
    }
  }, [googleUser.uid, onToast]);

  useEffect(() => {
    void loadMine();
  }, [loadMine]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) {
      onToast('Please enter both a subject and details');
      return;
    }
    setSending(true);
    try {
      await submitDeveloperMessage(googleUser, {
        type: msgType,
        title: title.trim(),
        body: body.trim(),
      });
      setTitle('');
      setBody('');
      onToast(
        msgType === 'bug'
          ? 'Bug report sent to developer'
          : msgType === 'suggestion'
            ? 'Update suggestion sent to developer'
            : 'Message sent to developer',
      );
      await loadMine();
    } catch {
      onToast('Could not send right now. Please try again.');
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDeveloperMessageInCloud(id);
      setMyMessages((prev) => prev.filter((m) => m.id !== id));
      onToast('Message deleted');
    } catch {
      onToast('Could not delete message');
    }
  };

  const activeMeta = MESSAGE_TYPE_META[msgType];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          Developer
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          Message the developer directly, report a bug, or suggest a new feature or update for JEE Recall OS.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Composer Card */}
        <section className="lg:col-span-6 liquid-glass p-6 space-y-5">
          <div className="grid grid-cols-3 gap-1.5 p-1 ui-segmented" role="tablist">
            {(['message', 'bug', 'suggestion'] as DeveloperMessageType[]).map((t) => {
              const Icon = MESSAGE_TYPE_META[t].icon;
              return (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={msgType === t}
                  data-active={msgType === t}
                  onClick={() => setMsgType(t)}
                  className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs ui-segment whitespace-nowrap cursor-pointer"
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{MESSAGE_TYPE_META[t].shortLabel}</span>
                </button>
              );
            })}
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                Subject
              </label>
              <input
                type="text"
                required
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={activeMeta.placeholderTitle}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm ui-input"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                Details
              </label>
              <textarea
                rows={5}
                required
                maxLength={2000}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder={activeMeta.placeholderBody}
                className="w-full px-3.5 py-2.5 text-sm ui-input resize-y"
              />
            </div>

            <button
              type="submit"
              disabled={sending}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 ui-btn-primary px-4 py-2.5 text-sm font-bold cursor-pointer disabled:opacity-60"
            >
              <Send className="w-4 h-4" />
              {sending ? 'Sending...' : `Send ${activeMeta.shortLabel.toLowerCase()}`}
            </button>
          </form>
        </section>

        {/* Student's Past Submissions & Replies */}
        <section className="lg:col-span-6 liquid-glass p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Your sent messages
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Track developer replies and resolution status.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadMine()}
              disabled={loadingList}
              className="min-h-[36px] inline-flex items-center gap-1.5 ui-btn-secondary px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingList ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>

          {loadingList ? (
            <div className="rounded-xl liquid-glass-inset p-6 text-center text-xs text-slate-600 dark:text-slate-300">
              Loading your messages...
            </div>
          ) : myMessages.length === 0 ? (
            <div className="rounded-xl liquid-glass-inset p-6 text-center text-xs text-slate-600 dark:text-slate-300">
              You haven&apos;t sent any messages, bug reports, or update suggestions yet.
            </div>
          ) : (
            <div className="space-y-3">
              {myMessages.map((msg) => {
                const TypeIcon = MESSAGE_TYPE_META[msg.type].icon;
                return (
                  <div
                    key={msg.id}
                    className="rounded-xl liquid-glass-inset p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                          <span className="inline-flex items-center gap-1 ui-accent-text">
                            <TypeIcon className="w-3.5 h-3.5" />
                            {MESSAGE_TYPE_META[msg.type].shortLabel}
                          </span>
                          <span className="text-slate-400">·</span>
                          <span
                            className={
                              msg.status === 'RESOLVED'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : msg.status === 'REVIEWED'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-slate-600 dark:text-slate-300'
                            }
                          >
                            {msg.status}
                          </span>
                          <span className="text-slate-400">·</span>
                          <span className="font-normal text-slate-500 dark:text-slate-400">
                            {formatShortTime(msg.createdAtMs)}
                          </span>
                        </div>
                        <h3 className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                          {msg.title}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDelete(msg.id)}
                        aria-label="Delete message"
                        className="min-h-[32px] min-w-[32px] flex items-center justify-center ui-icon-btn text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <p className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                      {msg.body}
                    </p>

                    {msg.adminReply && (
                      <div className="rounded-lg bg-indigo-500/10 border border-indigo-500/20 px-3 py-2.5 text-xs space-y-1">
                        <p className="font-bold ui-accent-text">Developer reply</p>
                        <p className="text-slate-800 dark:text-slate-100 whitespace-pre-wrap leading-relaxed">
                          {msg.adminReply}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

// ============================================================================
// Developer Admin Hub: Access Requests & Blocking, Inbox, Learner Performance
// ============================================================================
function DeveloperAdminHub({
  googleUser,
  onToast,
}: {
  googleUser: User;
  onToast: (msg: string) => void;
}) {
  const [activeTab, setActiveTab] = useState<AdminTab>('access');

  // Access control state
  const [accessRecords, setAccessRecords] = useState<AccessControlRecord[]>([]);
  const [loadingAccess, setLoadingAccess] = useState(true);
  const [accessFilter, setAccessFilter] = useState<AccessFilter>('pending');
  const [accessSearch, setAccessSearch] = useState('');
  const [actionUid, setActionUid] = useState<string | null>(null);
  const [reasonTargetUid, setReasonTargetUid] = useState<string | null>(null);
  const [reasonMode, setReasonMode] = useState<'blocked' | 'rejected'>('blocked');
  const [reasonText, setReasonText] = useState('');

  // Inbox state
  const [messages, setMessages] = useState<DeveloperMessageRecord[]>([]);
  const [loadingInbox, setLoadingInbox] = useState(true);
  const [inboxType, setInboxType] = useState<InboxTypeFilter>('all');
  const [inboxStatus, setInboxStatus] = useState<InboxStatusFilter>('all');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [statusDrafts, setStatusDrafts] = useState<Record<string, DeveloperMessageStatus>>({});
  const [savingMsgId, setSavingMsgId] = useState<string | null>(null);

  const loadAccess = useCallback(async () => {
    setLoadingAccess(true);
    try {
      const list = await fetchAllAccessControlsForDeveloper(250);
      setAccessRecords(list);
    } catch {
      onToast('Could not load access requests');
    } finally {
      setLoadingAccess(false);
    }
  }, [onToast]);

  const loadInbox = useCallback(async () => {
    setLoadingInbox(true);
    try {
      const list = await fetchAllDeveloperMessagesForDeveloper(200);
      setMessages(list);
      const nextReplies: Record<string, string> = {};
      const nextStatuses: Record<string, DeveloperMessageStatus> = {};
      list.forEach((m) => {
        nextReplies[m.id] = m.adminReply;
        nextStatuses[m.id] = m.status;
      });
      setReplyDrafts(nextReplies);
      setStatusDrafts(nextStatuses);
    } catch {
      onToast('Could not load developer inbox');
    } finally {
      setLoadingInbox(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadAccess();
    void loadInbox();
  }, [loadAccess, loadInbox]);

  const accessCounts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let blocked = 0;
    let rejected = 0;
    accessRecords.forEach((r) => {
      if (r.status === 'pending') pending += 1;
      else if (r.status === 'approved') approved += 1;
      else if (r.status === 'blocked') blocked += 1;
      else if (r.status === 'rejected') rejected += 1;
    });
    return { pending, approved, blocked, rejected, total: accessRecords.length };
  }, [accessRecords]);

  const openInboxCount = useMemo(
    () => messages.filter((m) => m.status === 'OPEN').length,
    [messages],
  );

  const filteredAccess = useMemo(() => {
    const q = accessSearch.trim().toLowerCase();
    return accessRecords.filter((r) => {
      if (accessFilter !== 'all' && r.status !== accessFilter) return false;
      if (q) {
        return (
          r.displayName.toLowerCase().includes(q) ||
          r.email.toLowerCase().includes(q) ||
          r.note.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [accessRecords, accessFilter, accessSearch]);

  const filteredMessages = useMemo(() => {
    return messages.filter((m) => {
      if (inboxType !== 'all' && m.type !== inboxType) return false;
      if (inboxStatus !== 'all' && m.status !== inboxStatus) return false;
      return true;
    });
  }, [messages, inboxType, inboxStatus]);

  const handleSetStatus = async (
    target: {
      uid: string;
      email: string;
      displayName: string;
      examTarget: AccessControlRecord['examTarget'];
      note?: string;
    },
    nextStatus: AccessStatus,
    reason = '',
  ) => {
    setActionUid(target.uid);
    try {
      await setUserAccessStatusByDeveloper(googleUser, target, nextStatus, reason);
      setReasonTargetUid(null);
      setReasonText('');
      onToast(
        nextStatus === 'approved'
          ? `Approved ${target.displayName}`
          : nextStatus === 'blocked'
            ? `Blocked ${target.displayName}`
            : `Rejected ${target.displayName}`,
      );
      await loadAccess();
    } catch {
      onToast('Could not update access status');
    } finally {
      setActionUid(null);
    }
  };

  const handleSaveMessageReply = async (msgId: string) => {
    setSavingMsgId(msgId);
    try {
      const nextStatus = statusDrafts[msgId] || 'REVIEWED';
      const nextReply = replyDrafts[msgId] || '';
      await updateDeveloperMessageByAdmin(msgId, nextStatus, nextReply);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId ? { ...m, status: nextStatus, adminReply: nextReply } : m,
        ),
      );
      onToast('Reply & status saved');
    } catch {
      onToast('Could not update message');
    } finally {
      setSavingMsgId(null);
    }
  };

  const handleDeleteMessage = async (msgId: string) => {
    try {
      await deleteDeveloperMessageInCloud(msgId);
      setMessages((prev) => prev.filter((m) => m.id !== msgId));
      onToast('Message deleted');
    } catch {
      onToast('Could not delete message');
    }
  };

  const handleQuickBlockFromInbox = async (msg: DeveloperMessageRecord) => {
    await handleSetStatus(
      {
        uid: msg.ownerId,
        email: msg.senderEmail,
        displayName: msg.senderName,
        examTarget: 'JEE Main',
        note: '',
      },
      'blocked',
      'Blocked by developer',
    );
  };

  return (
    <div className="space-y-6">
      {/* Header & Main Section Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl liquid-glass-inset flex items-center justify-center ui-accent-text shrink-0">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Developer Hub
            </h1>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
              Approve join requests, block or unblock accounts, reply to student reports, and monitor performance.
            </p>
          </div>
        </div>

        <div className="inline-flex p-1 gap-1 ui-segmented self-start sm:self-auto" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'access'}
            data-active={activeTab === 'access'}
            onClick={() => setActiveTab('access')}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs ui-segment whitespace-nowrap cursor-pointer"
          >
            <UserCheck className="w-3.5 h-3.5" />
            Access {accessCounts.pending > 0 ? `(${accessCounts.pending})` : ''}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'inbox'}
            data-active={activeTab === 'inbox'}
            onClick={() => setActiveTab('inbox')}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs ui-segment whitespace-nowrap cursor-pointer"
          >
            <Inbox className="w-3.5 h-3.5" />
            Inbox {openInboxCount > 0 ? `(${openInboxCount})` : ''}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'performance'}
            data-active={activeTab === 'performance'}
            onClick={() => setActiveTab('performance')}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs ui-segment whitespace-nowrap cursor-pointer"
          >
            <Users className="w-3.5 h-3.5" />
            Performance
          </button>
        </div>
      </div>

      {/* TAB 1: ACCESS REQUESTS & BLOCKING */}
      {activeTab === 'access' && (
        <section className="liquid-glass p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
              <span className="font-bold text-amber-700 dark:text-amber-300">
                {accessCounts.pending} pending
              </span>
              <span className="text-slate-400">·</span>
              <span className="font-bold text-emerald-700 dark:text-emerald-300">
                {accessCounts.approved} approved
              </span>
              <span className="text-slate-400">·</span>
              <span className="font-bold text-rose-700 dark:text-rose-300">
                {accessCounts.blocked} blocked
              </span>
            </div>

            <button
              type="button"
              onClick={() => void loadAccess()}
              disabled={loadingAccess}
              className="min-h-[36px] inline-flex items-center gap-1.5 ui-btn-secondary px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingAccess ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>

          <div className="flex flex-col md:flex-row md:items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={accessSearch}
                onChange={(e) => setAccessSearch(e.target.value)}
                placeholder="Search students by name, email, or note..."
                className="w-full min-h-[42px] pl-10 pr-3.5 py-2 text-xs font-medium ui-input"
              />
            </div>

            <div className="inline-flex flex-wrap p-1 gap-1 ui-segmented" role="tablist">
              {(
                [
                  ['pending', `Pending (${accessCounts.pending})`],
                  ['approved', `Approved (${accessCounts.approved})`],
                  ['blocked', `Blocked (${accessCounts.blocked})`],
                  ['rejected', `Rejected (${accessCounts.rejected})`],
                  ['all', 'All'],
                ] as [AccessFilter, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={accessFilter === key}
                  data-active={accessFilter === key}
                  onClick={() => setAccessFilter(key)}
                  className="min-h-[34px] px-2.5 py-1 text-xs ui-segment whitespace-nowrap cursor-pointer"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {loadingAccess ? (
            <div className="rounded-xl liquid-glass-inset p-8 text-center text-xs text-slate-600 dark:text-slate-300">
              Loading access requests...
            </div>
          ) : filteredAccess.length === 0 ? (
            <div className="rounded-xl liquid-glass-inset p-8 text-center text-xs text-slate-600 dark:text-slate-300">
              {accessFilter === 'pending'
                ? 'No pending join requests right now.'
                : 'No accounts match this filter.'}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredAccess.map((rec) => {
                const isBusy = actionUid === rec.uid;
                const showingReasonBox = reasonTargetUid === rec.uid;
                return (
                  <div
                    key={rec.uid}
                    className="rounded-xl liquid-glass-inset p-4 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900 dark:text-white">
                            {rec.displayName}
                          </span>
                          <span
                            className={`text-[11px] font-bold uppercase tracking-wide ${
                              rec.status === 'approved'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : rec.status === 'pending'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {rec.status}
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            · {rec.examTarget}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                          {rec.email || rec.uid}
                          {rec.updatedAtMs ? ` · ${formatShortTime(rec.updatedAtMs)}` : ''}
                        </p>
                        {rec.note && (
                          <p className="text-xs text-slate-700 dark:text-slate-200 italic">
                            &ldquo;{rec.note}&rdquo;
                          </p>
                        )}
                        {rec.blockReason && (
                          <p className="text-xs text-rose-700 dark:text-rose-300">
                            Reason: {rec.blockReason}
                          </p>
                        )}
                      </div>

                      {/* Quick Action Buttons */}
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {rec.status !== 'approved' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleSetStatus(rec, 'approved')}
                            className="min-h-[38px] inline-flex items-center gap-1.5 ui-btn-primary px-3.5 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-60"
                          >
                            {rec.status === 'blocked' ? (
                              <>
                                <Unlock className="w-3.5 h-3.5" />
                                Unblock &amp; Allow
                              </>
                            ) : (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                Allow
                              </>
                            )}
                          </button>
                        )}

                        {rec.status === 'pending' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setReasonTargetUid(rec.uid);
                              setReasonMode('rejected');
                              setReasonText('');
                            }}
                            className="min-h-[38px] inline-flex items-center gap-1.5 ui-btn-secondary px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-60"
                          >
                            <X className="w-3.5 h-3.5" />
                            Reject
                          </button>
                        )}

                        {rec.status !== 'blocked' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setReasonTargetUid(rec.uid);
                              setReasonMode('blocked');
                              setReasonText('');
                            }}
                            className="min-h-[38px] inline-flex items-center gap-1.5 ui-btn-danger px-3.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-60"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            Block
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Inline Reason Confirmation for Blocking / Rejecting */}
                    {showingReasonBox && (
                      <div className="pt-3 border-t border-slate-900/10 dark:border-white/12 flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          maxLength={300}
                          value={reasonText}
                          onChange={(e) => setReasonText(e.target.value)}
                          placeholder={
                            reasonMode === 'blocked'
                              ? 'Optional block reason shown to user...'
                              : 'Optional rejection note...'
                          }
                          className="flex-1 min-h-[38px] px-3 py-1.5 text-xs ui-input"
                        />
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleSetStatus(rec, reasonMode, reasonText)
                            }
                            className="min-h-[38px] ui-btn-danger-solid px-3.5 py-1.5 text-xs font-bold cursor-pointer"
                          >
                            {reasonMode === 'blocked' ? 'Confirm block' : 'Confirm reject'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setReasonTargetUid(null);
                              setReasonText('');
                            }}
                            className="min-h-[38px] ui-btn-secondary px-3 py-1.5 text-xs font-semibold cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: DEVELOPER INBOX (MESSAGES, BUG REPORTS, UPDATE SUGGESTIONS) */}
      {activeTab === 'inbox' && (
        <section className="liquid-glass p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex p-1 gap-1 ui-segmented" role="tablist">
                {(
                  [
                    ['all', 'All'],
                    ['message', 'Messages'],
                    ['bug', 'Bugs'],
                    ['suggestion', 'Updates'],
                  ] as [InboxTypeFilter, string][]
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={inboxType === key}
                    data-active={inboxType === key}
                    onClick={() => setInboxType(key)}
                    className="min-h-[34px] px-2.5 py-1 text-xs ui-segment whitespace-nowrap cursor-pointer"
                  >
                    {label}
                  </button>
                ))}
              </div>

              <select
                aria-label="Filter inbox by status"
                value={inboxStatus}
                onChange={(e) => setInboxStatus(e.target.value as InboxStatusFilter)}
                className="min-h-[38px] px-3 py-1.5 text-xs font-semibold ui-input cursor-pointer"
              >
                <option value="all">Status: All</option>
                <option value="OPEN">Open</option>
                <option value="REVIEWED">Reviewed</option>
                <option value="RESOLVED">Resolved</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => void loadInbox()}
              disabled={loadingInbox}
              className="min-h-[36px] inline-flex items-center gap-1.5 ui-btn-secondary px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingInbox ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>

          {loadingInbox ? (
            <div className="rounded-xl liquid-glass-inset p-8 text-center text-xs text-slate-600 dark:text-slate-300">
              Loading student messages and bug reports...
            </div>
          ) : filteredMessages.length === 0 ? (
            <div className="rounded-xl liquid-glass-inset p-8 text-center text-xs text-slate-600 dark:text-slate-300">
              No messages, bug reports, or update suggestions match this filter.
            </div>
          ) : (
            <div className="space-y-4">
              {filteredMessages.map((msg) => {
                const TypeIcon = MESSAGE_TYPE_META[msg.type].icon;
                const isSaving = savingMsgId === msg.id;
                return (
                  <div
                    key={msg.id}
                    className="rounded-xl liquid-glass-inset p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                          <span className="inline-flex items-center gap-1 ui-accent-text">
                            <TypeIcon className="w-3.5 h-3.5" />
                            {MESSAGE_TYPE_META[msg.type].shortLabel}
                          </span>
                          <span className="text-slate-400">·</span>
                          <span className="text-slate-700 dark:text-slate-200">
                            {msg.senderName} ({msg.senderEmail})
                          </span>
                          <span className="text-slate-400">·</span>
                          <span className="font-normal text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {formatShortTime(msg.createdAtMs)}
                          </span>
                        </div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          {msg.title}
                        </h3>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleQuickBlockFromInbox(msg)}
                          title="Block this sender"
                          className="min-h-[32px] inline-flex items-center gap-1 ui-btn-danger px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                        >
                          <Ban className="w-3 h-3" />
                          Block
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteMessage(msg.id)}
                          aria-label="Delete message"
                          className="min-h-[32px] min-w-[32px] flex items-center justify-center ui-icon-btn text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <p className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                      {msg.body}
                    </p>

                    <div className="pt-3 border-t border-slate-900/10 dark:border-white/12 flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        maxLength={2000}
                        value={replyDrafts[msg.id] ?? ''}
                        onChange={(e) =>
                          setReplyDrafts((prev) => ({
                            ...prev,
                            [msg.id]: e.target.value,
                          }))
                        }
                        placeholder="Write a reply visible to this student..."
                        className="flex-1 min-h-[38px] px-3 py-1.5 text-xs ui-input"
                      />
                      <select
                        aria-label="Update message status"
                        value={statusDrafts[msg.id] ?? msg.status}
                        onChange={(e) =>
                          setStatusDrafts((prev) => ({
                            ...prev,
                            [msg.id]: e.target.value as DeveloperMessageStatus,
                          }))
                        }
                        className="min-h-[38px] px-2.5 py-1.5 text-xs font-semibold ui-input cursor-pointer"
                      >
                        <option value="OPEN">OPEN</option>
                        <option value="REVIEWED">REVIEWED</option>
                        <option value="RESOLVED">RESOLVED</option>
                      </select>
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => void handleSaveMessageReply(msg.id)}
                        className="min-h-[38px] inline-flex items-center justify-center gap-1.5 ui-btn-primary px-3.5 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-60 shrink-0"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {isSaving ? 'Saving...' : 'Save'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: LEARNER PERFORMANCE MONITOR */}
      {activeTab === 'performance' && (
        <DeveloperPerformancePanel
          currentUid={googleUser.uid}
          onClose={() => setActiveTab('access')}
          onToast={onToast}
        />
      )}
    </div>
  );
}
