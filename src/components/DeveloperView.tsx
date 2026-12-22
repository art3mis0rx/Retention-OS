import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Ban,
  Bell,
  Bug,
  Check,
  CheckCircle2,
  Clock,
  Database,
  Eye,
  EyeOff,
  GraduationCap,
  HardDrive,
  Inbox,
  Lightbulb,
  Mail,
  Megaphone,
  MessageSquare,
  Pencil,
  RefreshCw,
  Search,
  Send,
  Shield,
  SlidersHorizontal,
  Trash2,
  Unlock,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type {
  AccessControlRecord,
  AccessStatus,
  AnnouncementReadRecord,
  DeveloperAnnouncementPriority,
  DeveloperAnnouncementRecord,
  DeveloperAnnouncementScope,
  DeveloperMessageRecord,
  DeveloperMessageStatus,
  DeveloperMessageType,
  ExamTarget,
  StreamId,
} from '../types';
import {
  DEFAULT_USER_STORAGE_QUOTA_KB,
  createDeveloperAnnouncementByAdmin,
  deleteAllUserDataByDeveloper,
  deleteDeveloperAnnouncementByAdmin,
  deleteDeveloperMessageInCloud,
  deleteUserMessagesByDeveloper,
  deleteUserStudyDataByDeveloper,
  fetchAllAccessControlsForDeveloper,
  fetchAllDeveloperAnnouncementsForDeveloper,
  fetchAllDeveloperMessagesForDeveloper,
  fetchAnnouncementReadsForDeveloper,
  fetchMyDeveloperMessages,
  formatBytesCompact,
  formatMegabytes,
  formatStorageQuota,
  isDeveloperAccount,
  scanFirestoreStorageForDeveloper,
  setDeveloperAnnouncementActiveByAdmin,
  setUserAccessStatusByDeveloper,
  submitDeveloperMessage,
  updateDeveloperMessageByAdmin,
  updateStudentStreamExamByDeveloper,
  updateUserStorageQuotaByDeveloper,
  type FirestoreStorageSummary,
  type UserStorageReport,
} from '../utils/firestoreSync';
import {
  ALL_STREAMS,
  coerceExamForStream,
  formatExamLabel,
  getExamsForStream,
  getStreamConfig,
} from '../utils/streams';
import { DeveloperPerformancePanel } from './DeveloperPerformancePanel';
import {
  PUSH_TOPIC_PRESETS,
  fetchPushServerStatus,
  formatPushNotificationTitle,
  getPushDeviceDiagnostics,
  sendLocalTestNotification,
  sendPushBroadcastByAdmin,
  sendTestPushToMyDevices,
  type PushDeviceDiagnostics,
} from '../utils/pushNotifications';

interface DeveloperViewProps {
  googleUser: User;
  onToast: (msg: string) => void;
  announcements?: DeveloperAnnouncementRecord[];
  seenAnnouncementIds?: Set<string>;
  onMarkAnnouncementSeen?: (id: string) => void;
  onMarkAllAnnouncementsSeen?: () => void;
}

type AdminTab = 'access' | 'broadcasts' | 'inbox' | 'performance' | 'storage';
type AccessFilter = 'pending' | 'approved' | 'blocked' | 'rejected' | 'all';
type InboxTypeFilter = 'all' | DeveloperMessageType;
type InboxStatusFilter = 'all' | DeveloperMessageStatus;
type DeleteActionMode = 'study' | 'messages' | 'all';
type AnnouncementListFilter = 'all' | 'broadcast' | 'personal';

const STORAGE_QUOTA_PRESETS_KB: { label: string; kb: number }[] = [
  { label: '0 MB (Off)', kb: 0 },
  { label: '0.5 MB', kb: 512 },
  { label: '1 MB', kb: 1024 },
  { label: '2 MB', kb: 2048 },
  { label: '5 MB', kb: 5120 },
  { label: '10 MB', kb: 10240 },
  { label: '25 MB', kb: 25600 },
  { label: '50 MB', kb: 51200 },
  { label: '100 MB', kb: 102400 },
];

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
    placeholderTitle: 'e.g. Question about 1-3-7-21 schedule or stream change',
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
    placeholderTitle: 'e.g. Add more chapters for Commerce or Boards',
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

export function DeveloperView({
  googleUser,
  onToast,
  announcements = [],
  seenAnnouncementIds,
  onMarkAnnouncementSeen,
  onMarkAllAnnouncementsSeen,
}: DeveloperViewProps) {
  const isAdmin = isDeveloperAccount(googleUser);

  if (isAdmin) {
    return <DeveloperAdminHub googleUser={googleUser} onToast={onToast} />;
  }

  return (
    <StudentDeveloperSupportView
      googleUser={googleUser}
      onToast={onToast}
      announcements={announcements}
      seenAnnouncementIds={seenAnnouncementIds}
      onMarkAnnouncementSeen={onMarkAnnouncementSeen}
      onMarkAllAnnouncementsSeen={onMarkAllAnnouncementsSeen}
    />
  );
}

// ============================================================================
// Student View: Announcements & Personal Messages + Support Composer
// ============================================================================
function StudentDeveloperSupportView({
  googleUser,
  onToast,
  announcements,
  seenAnnouncementIds,
  onMarkAnnouncementSeen,
  onMarkAllAnnouncementsSeen,
}: {
  googleUser: User;
  onToast: (msg: string) => void;
  announcements: DeveloperAnnouncementRecord[];
  seenAnnouncementIds?: Set<string>;
  onMarkAnnouncementSeen?: (id: string) => void;
  onMarkAllAnnouncementsSeen?: () => void;
}) {
  const [msgType, setMsgType] = useState<DeveloperMessageType>('message');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [myMessages, setMyMessages] = useState<DeveloperMessageRecord[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [noticeFilter, setNoticeFilter] = useState<AnnouncementListFilter>('all');

  const personalNoticeCount = useMemo(
    () => announcements.filter((a) => a.targetScope === 'user').length,
    [announcements],
  );
  const broadcastNoticeCount = announcements.length - personalNoticeCount;
  const unreadNoticeCount = useMemo(
    () =>
      seenAnnouncementIds
        ? announcements.filter((a) => !seenAnnouncementIds.has(a.id)).length
        : 0,
    [announcements, seenAnnouncementIds],
  );
  const filteredAnnouncements = useMemo(
    () =>
      announcements.filter((a) => {
        if (noticeFilter === 'personal') return a.targetScope === 'user';
        if (noticeFilter === 'broadcast') return a.targetScope !== 'user';
        return true;
      }),
    [announcements, noticeFilter],
  );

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
          Read announcements and personal notes from the developer, or send feedback, bug reports, and update ideas.
        </p>
      </div>

      {/* From the Developer: Permanent Broadcasts & Personal Direct Messages */}
      <section className="liquid-glass p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              From the developer
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              All broadcast announcements and personal direct messages remain saved here after you close the popup.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {unreadNoticeCount > 0 && onMarkAllAnnouncementsSeen && (
              <button
                type="button"
                onClick={onMarkAllAnnouncementsSeen}
                className="min-h-[34px] inline-flex items-center gap-1.5 ui-btn-secondary px-3 py-1 text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                Mark all read
              </button>
            )}
            <div className="inline-flex p-1 gap-1 ui-segmented" role="tablist">
              {(
                [
                  ['all', `All (${announcements.length})`],
                  ['personal', `Personal (${personalNoticeCount})`],
                  ['broadcast', `Broadcasts (${broadcastNoticeCount})`],
                ] as [AnnouncementListFilter, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={noticeFilter === key}
                  data-active={noticeFilter === key}
                  onClick={() => setNoticeFilter(key)}
                  className="min-h-[34px] px-2.5 py-1 text-xs ui-segment whitespace-nowrap cursor-pointer"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredAnnouncements.length === 0 ? (
          <div className="rounded-xl liquid-glass-inset p-6 text-center text-xs text-slate-600 dark:text-slate-300">
            {noticeFilter === 'personal'
              ? 'No personal messages from the developer yet.'
              : noticeFilter === 'broadcast'
                ? 'No broadcast announcements yet.'
                : 'No announcements or personal messages from the developer yet.'}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredAnnouncements.map((ann) => {
              const isPersonal = ann.targetScope === 'user';
              const isUnread = seenAnnouncementIds ? !seenAnnouncementIds.has(ann.id) : false;
              const streamLabel =
                ann.targetScope === 'stream' && ann.targetStream
                  ? getStreamConfig(ann.targetStream).shortLabel
                  : '';
              const ScopeIcon = isPersonal ? Mail : Megaphone;

              return (
                <article
                  key={ann.id}
                  className="rounded-xl liquid-glass-inset p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-bold">
                        <span className="inline-flex items-center gap-1 ui-accent-text">
                          <ScopeIcon className="w-3.5 h-3.5 shrink-0" />
                          {isPersonal
                            ? 'Personal message'
                            : streamLabel
                              ? `${streamLabel} broadcast`
                              : 'Broadcast'}
                        </span>
                        {ann.priority === 'urgent' && (
                          <>
                            <span className="text-slate-400">·</span>
                            <span className="inline-flex items-center gap-1 text-rose-700 dark:text-rose-300">
                              <AlertTriangle className="w-3 h-3" />
                              Urgent
                            </span>
                          </>
                        )}
                        {ann.priority === 'important' && (
                          <>
                            <span className="text-slate-400">·</span>
                            <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
                              <Bell className="w-3 h-3" />
                              Important
                            </span>
                          </>
                        )}
                        {isUnread && (
                          <>
                            <span className="text-slate-400">·</span>
                            <span className="text-emerald-700 dark:text-emerald-300">New</span>
                          </>
                        )}
                        <span className="text-slate-400">·</span>
                        <span className="font-normal text-slate-500 dark:text-slate-400">
                          {formatShortTime(ann.createdAtMs)}
                        </span>
                      </div>
                      <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                        {ann.title}
                      </h3>
                    </div>

                    {isUnread && onMarkAnnouncementSeen && (
                      <button
                        type="button"
                        onClick={() => onMarkAnnouncementSeen(ann.id)}
                        className="min-h-[32px] inline-flex items-center gap-1 ui-btn-secondary px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Check className="w-3 h-3" />
                        Mark read
                      </button>
                    )}
                  </div>

                  <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed break-words">
                    {ann.body}
                  </p>
                </article>
              );
            })}
          </div>
        )}
      </section>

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
// Developer Admin Hub: Access & Stream Override, Inbox, Performance, Storage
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

  // Developer Stream/Exam override editor state
  const [editingStreamUid, setEditingStreamUid] = useState<string | null>(null);
  const [draftStream, setDraftStream] = useState<StreamId>('science-pcm');
  const [draftExam, setDraftExam] = useState<ExamTarget>('JEE Main');

  // Inbox state
  const [messages, setMessages] = useState<DeveloperMessageRecord[]>([]);
  const [loadingInbox, setLoadingInbox] = useState(true);
  const [inboxType, setInboxType] = useState<InboxTypeFilter>('all');
  const [inboxStatus, setInboxStatus] = useState<InboxStatusFilter>('all');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [statusDrafts, setStatusDrafts] = useState<Record<string, DeveloperMessageStatus>>({});
  const [savingMsgId, setSavingMsgId] = useState<string | null>(null);

  // Storage manager state (loaded on demand when tab opened or refreshed)
  const [storageSummary, setStorageSummary] = useState<FirestoreStorageSummary | null>(null);
  const [loadingStorage, setLoadingStorage] = useState(false);
  const [storageSearch, setStorageSearch] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<{
    uid: string;
    mode: DeleteActionMode;
  } | null>(null);
  const [deletingStorageUid, setDeletingStorageUid] = useState<string | null>(null);

  // Per-user storage quota editor state (shared across Access and Storage tabs)
  const [editingQuotaUid, setEditingQuotaUid] = useState<string | null>(null);
  const [draftQuotaMb, setDraftQuotaMb] = useState<string>('5');
  const [savingQuotaUid, setSavingQuotaUid] = useState<string | null>(null);

  // Broadcast & Personal Direct Message state
  const [announcements, setAnnouncements] = useState<DeveloperAnnouncementRecord[]>([]);
  const [loadingAnnouncements, setLoadingAnnouncements] = useState(true);
  const [announcementFilter, setAnnouncementFilter] =
    useState<AnnouncementListFilter>('all');
  const [broadcastScope, setBroadcastScope] =
    useState<DeveloperAnnouncementScope>('all');
  const [broadcastStream, setBroadcastStream] = useState<StreamId>('science-pcm');
  const [broadcastTargetUid, setBroadcastTargetUid] = useState<string>('');
  const [broadcastStudentQuery, setBroadcastStudentQuery] = useState<string>('');
  const [broadcastPriority, setBroadcastPriority] =
    useState<DeveloperAnnouncementPriority>('info');
  const [broadcastTopicPreset, setBroadcastTopicPreset] = useState<string>('');
  const [broadcastCustomTopic, setBroadcastCustomTopic] = useState<string>('');
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastBody, setBroadcastBody] = useState('');
  const [sendingBroadcast, setSendingBroadcast] = useState(false);
  const [busyAnnouncementId, setBusyAnnouncementId] = useState<string | null>(null);
  const [pushServerEnabled, setPushServerEnabled] = useState<boolean | null>(null);
  const [pushDiagnostics, setPushDiagnostics] = useState<PushDeviceDiagnostics | null>(null);
  const [lastPushResult, setLastPushResult] = useState<{
    tone: 'ok' | 'warn' | 'err';
    text: string;
  } | null>(null);
  const [sendAsPush, setSendAsPush] = useState(true);
  const [sendingTestPush, setSendingTestPush] = useState(false);
  const [sendingLocalTest, setSendingLocalTest] = useState(false);
  const [readsByAnnouncement, setReadsByAnnouncement] = useState<
    Record<string, AnnouncementReadRecord[]>
  >({});
  const [expandedReadsId, setExpandedReadsId] = useState<string | null>(null);
  const [loadingReadsId, setLoadingReadsId] = useState<string | null>(null);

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

  const loadStorage = useCallback(
    async (notify = false) => {
      setLoadingStorage(true);
      try {
        const summary = await scanFirestoreStorageForDeveloper(150);
        setStorageSummary(summary);
        if (notify) {
          onToast(
            `Scanned ${summary.totalDocs} docs across ${summary.users.length} account${summary.users.length === 1 ? '' : 's'}`,
          );
        }
      } catch {
        onToast('Could not scan Firebase storage right now');
      } finally {
        setLoadingStorage(false);
      }
    },
    [onToast],
  );

  const loadAnnouncements = useCallback(async () => {
    setLoadingAnnouncements(true);
    try {
      const list = await fetchAllDeveloperAnnouncementsForDeveloper(150);
      setAnnouncements(list);
    } catch {
      onToast('Could not load sent announcements');
    } finally {
      setLoadingAnnouncements(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadAccess();
    void loadInbox();
    void loadAnnouncements();
  }, [loadAccess, loadInbox, loadAnnouncements]);

  useEffect(() => {
    if (activeTab === 'storage' && !storageSummary && !loadingStorage) {
      void loadStorage(false);
    }
    if (activeTab === 'broadcasts' && pushServerEnabled === null) {
      void fetchPushServerStatus().then(async (status) => {
        setPushServerEnabled(status.enabled);
        const diag = await getPushDeviceDiagnostics(status.publicKey);
        setPushDiagnostics(diag);
      });
    }
  }, [activeTab, storageSummary, loadingStorage, loadStorage, pushServerEnabled]);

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
        const streamLabel = getStreamConfig(r.stream).label.toLowerCase();
        const examLabel = formatExamLabel(r.examTarget).toLowerCase();
        return (
          r.displayName.toLowerCase().includes(q) ||
          r.email.toLowerCase().includes(q) ||
          r.note.toLowerCase().includes(q) ||
          streamLabel.includes(q) ||
          examLabel.includes(q)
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

  const filteredStorageUsers = useMemo(() => {
    if (!storageSummary) return [];
    const q = storageSearch.trim().toLowerCase();
    if (!q) return storageSummary.users;
    return storageSummary.users.filter((u) => {
      const streamLabel = getStreamConfig(u.stream).label.toLowerCase();
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q) ||
        streamLabel.includes(q) ||
        formatExamLabel(u.examTarget).toLowerCase().includes(q)
      );
    });
  }, [storageSummary, storageSearch]);

  const studentRecipients = useMemo(() => {
    const q = broadcastStudentQuery.trim().toLowerCase();
    return accessRecords
      .filter((r) => r.uid !== googleUser.uid)
      .filter((r) => {
        if (!q) return true;
        return (
          r.displayName.toLowerCase().includes(q) ||
          r.email.toLowerCase().includes(q) ||
          getStreamConfig(r.stream).label.toLowerCase().includes(q) ||
          formatExamLabel(r.examTarget).toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
  }, [accessRecords, broadcastStudentQuery, googleUser.uid]);

  const selectedRecipient = useMemo(
    () => accessRecords.find((r) => r.uid === broadcastTargetUid) || null,
    [accessRecords, broadcastTargetUid],
  );

  const filteredAnnouncementsAdmin = useMemo(() => {
    return announcements.filter((a) => {
      if (announcementFilter === 'personal') return a.targetScope === 'user';
      if (announcementFilter === 'broadcast') return a.targetScope !== 'user';
      return true;
    });
  }, [announcements, announcementFilter]);

  const handleSetStatus = async (
    target: {
      uid: string;
      email: string;
      displayName: string;
      stream?: StreamId;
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

  const openStreamEditor = (rec: AccessControlRecord) => {
    setReasonTargetUid(null);
    setEditingQuotaUid(null);
    setEditingStreamUid(rec.uid);
    setDraftStream(rec.stream);
    setDraftExam(coerceExamForStream(rec.stream, rec.examTarget));
  };

  const openQuotaEditor = (uid: string, currentQuotaKb: number) => {
    setReasonTargetUid(null);
    setEditingStreamUid(null);
    setConfirmDelete(null);
    setEditingQuotaUid(uid);
    const mb = currentQuotaKb / 1024;
    setDraftQuotaMb(currentQuotaKb === 0 ? '0' : String(Number(mb.toFixed(2))));
  };

  const handleSaveUserQuota = async (
    target: {
      uid: string;
      email: string;
      displayName: string;
      stream?: StreamId;
      examTarget?: ExamTarget;
      status?: AccessStatus | 'none';
      note?: string;
    },
    quotaKbOverride?: number,
  ) => {
    let nextKb: number;
    if (typeof quotaKbOverride === 'number') {
      nextKb = Math.round(quotaKbOverride);
    } else {
      const parsedMb = Number.parseFloat(draftQuotaMb);
      if (!Number.isFinite(parsedMb) || parsedMb < 0 || parsedMb > 1024) {
        onToast('Enter a storage limit between 0 and 1,024 MB');
        return;
      }
      nextKb = Math.round(parsedMb * 1024);
    }

    setSavingQuotaUid(target.uid);
    try {
      const savedKb = await updateUserStorageQuotaByDeveloper(googleUser, target, nextKb);
      setAccessRecords((prev) =>
        prev.map((r) =>
          r.uid === target.uid ? { ...r, storageQuotaKb: savedKb } : r,
        ),
      );
      setStorageSummary((prev) => {
        if (!prev) return prev;
        const nextUsers = prev.users.map((u) =>
          u.uid === target.uid
            ? { ...u, storageQuotaKb: savedKb, hasCustomQuota: true }
            : u,
        );
        let totalAllocatedBytes = 0;
        nextUsers.forEach((u) => {
          if (u.uid !== googleUser.uid) {
            totalAllocatedBytes += Math.max(0, u.storageQuotaKb) * 1024;
          }
        });
        return { ...prev, users: nextUsers, totalAllocatedBytes };
      });
      setEditingQuotaUid(null);
      onToast(
        savedKb === 0
          ? `Paused cloud storage for ${target.displayName} (0 MB)`
          : `Set storage limit for ${target.displayName} to ${formatStorageQuota(savedKb)}`,
      );
    } catch {
      onToast('Could not update storage limit');
    } finally {
      setSavingQuotaUid(null);
    }
  };

  const handleSaveStreamOverride = async (rec: AccessControlRecord) => {
    setActionUid(rec.uid);
    try {
      const coercedExam = coerceExamForStream(draftStream, draftExam);
      await updateStudentStreamExamByDeveloper(
        googleUser,
        rec,
        draftStream,
        coercedExam,
      );
      setEditingStreamUid(null);
      onToast(
        `Updated ${rec.displayName} to ${getStreamConfig(draftStream).shortLabel} · ${formatExamLabel(coercedExam)}`,
      );
      await loadAccess();
    } catch {
      onToast('Could not update student stream & exam');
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
    const existing = accessRecords.find((r) => r.uid === msg.ownerId);
    await handleSetStatus(
      {
        uid: msg.ownerId,
        email: msg.senderEmail,
        displayName: msg.senderName,
        stream: existing?.stream || 'science-pcm',
        examTarget: existing?.examTarget || 'JEE Main',
        note: existing?.note || '',
      },
      'blocked',
      'Blocked by developer',
    );
  };

  const handleExecuteStorageDelete = async (
    userReport: UserStorageReport,
    mode: DeleteActionMode,
  ) => {
    setDeletingStorageUid(userReport.uid);
    try {
      let deletedDocs = 0;
      if (mode === 'study') {
        const res = await deleteUserStudyDataByDeveloper(userReport.uid);
        deletedDocs = res.deletedDocs;
        onToast(
          `Cleared study data for ${userReport.displayName} (${deletedDocs} doc${deletedDocs === 1 ? '' : 's'})`,
        );
      } else if (mode === 'messages') {
        const res = await deleteUserMessagesByDeveloper(userReport.uid);
        deletedDocs = res.deletedDocs;
        onToast(
          `Deleted messages for ${userReport.displayName} (${deletedDocs} doc${deletedDocs === 1 ? '' : 's'})`,
        );
        void loadInbox();
      } else {
        const isSelf = userReport.uid === googleUser.uid;
        const res = await deleteAllUserDataByDeveloper(userReport.uid, !isSelf);
        deletedDocs = res.deletedDocs;
        onToast(
          `Deleted all cloud data for ${userReport.displayName} (${deletedDocs} doc${deletedDocs === 1 ? '' : 's'})`,
        );
        void loadAccess();
        void loadInbox();
      }
      setConfirmDelete(null);
      await loadStorage(false);
    } catch {
      onToast('Could not delete stored data. Please try again.');
    } finally {
      setDeletingStorageUid(null);
    }
  };

  const openPersonalComposerForStudent = (rec: AccessControlRecord) => {
    setBroadcastScope('user');
    setBroadcastTargetUid(rec.uid);
    setBroadcastStudentQuery('');
    setActiveTab('broadcasts');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!broadcastTitle.trim() || !broadcastBody.trim()) {
      onToast('Enter both a title and a message');
      return;
    }
    if (broadcastScope === 'user' && !selectedRecipient) {
      onToast('Select a student to receive this personal message');
      return;
    }
    const draftScope = broadcastScope;
    const draftStream = broadcastScope === 'stream' ? broadcastStream : '';
    const draftTargetUid = broadcastScope === 'user' ? selectedRecipient?.uid || '' : '';
    const draftTargetName = broadcastScope === 'user' ? selectedRecipient?.displayName || '' : '';
    const draftTargetEmail = broadcastScope === 'user' ? selectedRecipient?.email || '' : '';
    const draftPriority = broadcastPriority;
    const draftTopic = (
      broadcastTopicPreset === '__custom__' ? broadcastCustomTopic : broadcastTopicPreset
    )
      .replace(/[\r\n\t]+/g, ' ')
      .trim()
      .slice(0, 40);
    const draftTitle = broadcastTitle.trim();
    const draftBody = broadcastBody.trim();
    const storedTitle = (
      draftTopic && !draftTitle.toLowerCase().startsWith(draftTopic.toLowerCase())
        ? `${draftTopic}: ${draftTitle}`
        : draftTitle
    ).slice(0, 160);
    const shouldPush = sendAsPush && pushServerEnabled === true;

    setSendingBroadcast(true);
    try {
      await createDeveloperAnnouncementByAdmin(googleUser, {
        targetScope: draftScope,
        targetStream: draftStream,
        targetUid: draftTargetUid,
        targetName: draftTargetName,
        targetEmail: draftTargetEmail,
        priority: draftPriority,
        title: storedTitle,
        body: draftBody,
      });

      let pushSuffix = '';
      if (shouldPush) {
        try {
          const pushRes = await sendPushBroadcastByAdmin(googleUser, {
            scope: draftScope,
            targetStream: draftStream,
            targetUid: draftTargetUid,
            priority: draftPriority,
            topic: draftTopic || undefined,
            title: draftTitle,
            body: draftBody,
          });
          if (pushRes.totalMatched === 0) {
            pushSuffix = ' · No opted-in push devices yet';
            setLastPushResult({
              tone: 'warn',
              text: '0 opted-in student devices matched this audience. Ask students to tap Enable in Settings.',
            });
          } else if (pushRes.sent > 0 && pushRes.failed === 0) {
            pushSuffix = ` · Push sent to ${pushRes.sent}/${pushRes.totalMatched} device${pushRes.totalMatched === 1 ? '' : 's'}`;
            setLastPushResult({
              tone: 'ok',
              text: `Server delivered ${pushRes.sent}/${pushRes.totalMatched} push notification${pushRes.totalMatched === 1 ? '' : 's'}.`,
            });
          } else {
            const detail = pushRes.lastError ? ` (${pushRes.lastError})` : '';
            pushSuffix = ` · Push ${pushRes.sent}/${pushRes.totalMatched} sent${pushRes.failed > 0 ? `, ${pushRes.failed} failed` : ''}`;
            setLastPushResult({
              tone: pushRes.sent > 0 ? 'warn' : 'err',
              text: `Push: ${pushRes.sent} sent, ${pushRes.failed} failed${pushRes.removed > 0 ? `, ${pushRes.removed} expired removed` : ''}${detail}`,
            });
          }
        } catch (pushErr) {
          const msg = pushErr instanceof Error ? pushErr.message : 'Push delivery failed';
          pushSuffix = ` · Push failed: ${msg}`;
          setLastPushResult({ tone: 'err', text: `Push failed: ${msg}` });
        }
      } else if (pushServerEnabled === true && !sendAsPush) {
        pushSuffix = ' · Lock-screen push was off (in-app only)';
        setLastPushResult({
          tone: 'warn',
          text: 'Sent in-app only because the lock-screen push toggle was off.',
        });
      }

      setBroadcastTopicPreset('');
      setBroadcastCustomTopic('');
      setBroadcastTitle('');
      setBroadcastBody('');
      const baseToast =
        draftScope === 'user'
          ? `Personal message sent to ${draftTargetName || 'student'}`
          : draftScope === 'stream'
            ? `Broadcast sent to ${getStreamConfig(broadcastStream).shortLabel} students`
            : 'Broadcast sent to all students';
      onToast(`${baseToast}${pushSuffix}`);
      await loadAnnouncements();
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : 'Could not publish announcement right now',
      );
    } finally {
      setSendingBroadcast(false);
    }
  };

  const handleToggleAnnouncementActive = async (ann: DeveloperAnnouncementRecord) => {
    setBusyAnnouncementId(ann.id);
    try {
      await setDeveloperAnnouncementActiveByAdmin(ann.id, !ann.active);
      setAnnouncements((prev) =>
        prev.map((a) => (a.id === ann.id ? { ...a, active: !ann.active } : a)),
      );
      onToast(ann.active ? 'Announcement hidden from students' : 'Announcement reactivated');
    } catch {
      onToast('Could not update announcement visibility');
    } finally {
      setBusyAnnouncementId(null);
    }
  };

  const handleDeleteAnnouncement = async (annId: string) => {
    setBusyAnnouncementId(annId);
    try {
      await deleteDeveloperAnnouncementByAdmin(annId);
      setAnnouncements((prev) => prev.filter((a) => a.id !== annId));
      onToast('Announcement deleted');
    } catch {
      onToast('Could not delete announcement');
    } finally {
      setBusyAnnouncementId(null);
    }
  };

  const handleLoadAnnouncementReads = async (annId: string, forceRefresh = false) => {
    if (!forceRefresh && expandedReadsId === annId) {
      setExpandedReadsId(null);
      return;
    }
    setExpandedReadsId(annId);
    if (!forceRefresh && readsByAnnouncement[annId]) {
      return;
    }
    setLoadingReadsId(annId);
    try {
      const list = await fetchAnnouncementReadsForDeveloper(annId, 150);
      setReadsByAnnouncement((prev) => ({ ...prev, [annId]: list }));
    } catch {
      onToast('Could not load read receipts right now');
    } finally {
      setLoadingReadsId(null);
    }
  };

  const handleSendTestPush = async () => {
    setSendingTestPush(true);
    try {
      const status = await fetchPushServerStatus();
      setPushServerEnabled(status.enabled);
      const diag = await getPushDeviceDiagnostics(status.publicKey);
      setPushDiagnostics(diag);

      const res = await sendTestPushToMyDevices(googleUser);
      if (res.totalMatched === 0) {
        const msg = '0 devices registered for your account. Open Settings → Enable on this device first.';
        setLastPushResult({ tone: 'warn', text: msg });
        onToast('Enable Device push notifications in Settings first');
      } else if (res.sent > 0 && res.failed === 0) {
        const msg = `Server sent test push (${res.sent}/${res.totalMatched}). Pull down notification shade or lock screen to check.`;
        setLastPushResult({ tone: 'ok', text: msg });
        onToast(`Test push sent to ${res.sent} device${res.sent === 1 ? '' : 's'} — check shade`);
      } else if (res.sent > 0) {
        const msg = `Sent ${res.sent}/${res.totalMatched}, failed ${res.failed}${res.lastError ? ` — ${res.lastError}` : ''}`;
        setLastPushResult({ tone: 'warn', text: msg });
        onToast(msg);
      } else {
        const msg = res.lastError || 'Test push failed — re-enable notifications in Settings.';
        setLastPushResult({ tone: 'err', text: msg });
        onToast(msg);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not send test push';
      setLastPushResult({ tone: 'err', text: msg });
      onToast(msg);
    } finally {
      setSendingTestPush(false);
    }
  };

  const handleSendLocalTest = async () => {
    setSendingLocalTest(true);
    try {
      await sendLocalTestNotification();
      const msg = 'Local alert fired directly from this phone. Pull down shade to confirm Chrome displays it.';
      setLastPushResult({ tone: 'ok', text: msg });
      onToast('Local test alert fired — check notification shade');
      const status = await fetchPushServerStatus();
      setPushDiagnostics(await getPushDeviceDiagnostics(status.publicKey));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Local notification failed on this browser';
      setLastPushResult({ tone: 'err', text: msg });
      onToast(msg);
    } finally {
      setSendingLocalTest(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Main Section Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl liquid-glass-inset flex items-center justify-center ui-accent-text shrink-0">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Developer Hub
            </h1>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
              Approve or block students, send broadcasts or personal messages, adjust stream &amp; exam targets, reply to messages, monitor performance, and manage Firebase storage.
            </p>
          </div>
        </div>

        <div className="inline-flex flex-wrap p-1 gap-1 ui-segmented self-start lg:self-auto" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'access'}
            data-active={activeTab === 'access'}
            onClick={() => setActiveTab('access')}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs ui-segment whitespace-nowrap cursor-pointer"
          >
            <UserCheck className="w-3.5 h-3.5" />
            Access {accessCounts.pending > 0 ? `(${accessCounts.pending})` : ''}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'broadcasts'}
            data-active={activeTab === 'broadcasts'}
            onClick={() => setActiveTab('broadcasts')}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs ui-segment whitespace-nowrap cursor-pointer"
          >
            <Megaphone className="w-3.5 h-3.5" />
            Broadcasts
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'inbox'}
            data-active={activeTab === 'inbox'}
            onClick={() => setActiveTab('inbox')}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs ui-segment whitespace-nowrap cursor-pointer"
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
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs ui-segment whitespace-nowrap cursor-pointer"
          >
            <Users className="w-3.5 h-3.5" />
            Performance
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'storage'}
            data-active={activeTab === 'storage'}
            onClick={() => setActiveTab('storage')}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs ui-segment whitespace-nowrap cursor-pointer"
          >
            <HardDrive className="w-3.5 h-3.5" />
            Storage
          </button>
        </div>
      </div>

      {/* TAB 1: ACCESS REQUESTS, STREAM/EXAM OVERRIDES & BLOCKING */}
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
                placeholder="Search students by name, email, stream, exam, or note..."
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
                const isSavingQuota = savingQuotaUid === rec.uid;
                const showingReasonBox = reasonTargetUid === rec.uid;
                const showingStreamEditor = editingStreamUid === rec.uid;
                const showingQuotaEditor = editingQuotaUid === rec.uid;
                const recStreamCfg = getStreamConfig(rec.stream);
                const recQuotaKb = rec.storageQuotaKb ?? DEFAULT_USER_STORAGE_QUOTA_KB;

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
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold ui-accent-text">
                            <GraduationCap className="w-3 h-3" />
                            {recStreamCfg.shortLabel} · {formatExamLabel(rec.examTarget)}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-semibold tabular-nums ${
                              recQuotaKb === 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            <HardDrive className="w-3 h-3" />
                            {formatStorageQuota(recQuotaKb)}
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
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => openPersonalComposerForStudent(rec)}
                          className="min-h-[38px] inline-flex items-center gap-1.5 ui-btn-secondary px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-60"
                        >
                          <Mail className="w-3.5 h-3.5" />
                          Message
                        </button>

                        <button
                          type="button"
                          disabled={isBusy || isSavingQuota}
                          onClick={() =>
                            showingQuotaEditor
                              ? setEditingQuotaUid(null)
                              : openQuotaEditor(rec.uid, recQuotaKb)
                          }
                          className="min-h-[38px] inline-flex items-center gap-1.5 ui-btn-secondary px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-60"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          Storage
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            showingStreamEditor
                              ? setEditingStreamUid(null)
                              : openStreamEditor(rec)
                          }
                          className="min-h-[38px] inline-flex items-center gap-1.5 ui-btn-secondary px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-60"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Stream / Exam
                        </button>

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
                              setEditingStreamUid(null);
                              setEditingQuotaUid(null);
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
                              setEditingStreamUid(null);
                              setEditingQuotaUid(null);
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

                    {/* Inline Storage Quota Editor */}
                    {showingQuotaEditor && (
                      <div className="pt-3 border-t border-slate-900/10 dark:border-white/12 space-y-2.5">
                        <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          Cloud storage access limit for {rec.displayName} (set 0 MB to disable cloud writes and keep them local-only):
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {STORAGE_QUOTA_PRESETS_KB.map((preset) => {
                            const active = Math.round(Number.parseFloat(draftQuotaMb) * 1024) === preset.kb;
                            return (
                              <button
                                key={preset.kb}
                                type="button"
                                disabled={isSavingQuota}
                                data-active={active}
                                onClick={() =>
                                  setDraftQuotaMb(
                                    preset.kb === 0 ? '0' : String(Number((preset.kb / 1024).toFixed(2))),
                                  )
                                }
                                className="min-h-[32px] px-2.5 py-1 text-[11px] ui-chip cursor-pointer"
                              >
                                {preset.label}
                              </button>
                            );
                          })}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min={0}
                              max={1024}
                              step="0.5"
                              aria-label="Custom storage limit in MB"
                              value={draftQuotaMb}
                              onChange={(e) => setDraftQuotaMb(e.target.value)}
                              className="w-28 min-h-[36px] px-3 py-1 text-xs font-bold tabular-nums ui-input"
                            />
                            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                              MB
                            </span>
                          </div>
                          <button
                            type="button"
                            disabled={isSavingQuota}
                            onClick={() => void handleSaveUserQuota(rec)}
                            className="min-h-[36px] inline-flex items-center gap-1.5 ui-btn-primary px-3.5 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-60"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {isSavingQuota ? 'Saving...' : 'Save limit'}
                          </button>
                          <button
                            type="button"
                            disabled={isSavingQuota}
                            onClick={() => setEditingQuotaUid(null)}
                            className="min-h-[36px] ui-btn-secondary px-3 py-1.5 text-xs font-semibold cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Inline Developer Stream & Exam Override Editor */}
                    {showingStreamEditor && (
                      <div className="pt-3 border-t border-slate-900/10 dark:border-white/12 space-y-2.5">
                        <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          Override stream &amp; target exam for {rec.displayName} (updates their interface live):
                        </p>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <select
                            aria-label="Student academic stream"
                            value={draftStream}
                            onChange={(e) => {
                              const nextS = e.target.value as StreamId;
                              setDraftStream(nextS);
                              setDraftExam((prev) => coerceExamForStream(nextS, prev));
                            }}
                            className="flex-1 min-h-[38px] px-3 py-1.5 text-xs font-semibold ui-input cursor-pointer"
                          >
                            {ALL_STREAMS.map((id) => (
                              <option key={id} value={id}>
                                {getStreamConfig(id).label}
                              </option>
                            ))}
                          </select>

                          <select
                            aria-label="Student target exam"
                            value={draftExam}
                            onChange={(e) => setDraftExam(e.target.value as ExamTarget)}
                            className="flex-1 min-h-[38px] px-3 py-1.5 text-xs font-semibold ui-input cursor-pointer"
                          >
                            {getExamsForStream(draftStream).map((ex) => (
                              <option key={ex} value={ex}>
                                {formatExamLabel(ex)}
                              </option>
                            ))}
                          </select>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleSaveStreamOverride(rec)}
                              className="min-h-[38px] inline-flex items-center gap-1.5 ui-btn-primary px-3.5 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-60"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingStreamUid(null)}
                              className="min-h-[38px] ui-btn-secondary px-3 py-1.5 text-xs font-semibold cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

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

      {/* TAB 4: FIREBASE STORAGE MONITOR & DATA MANAGER */}
      {activeTab === 'storage' && (
        <section className="liquid-glass p-5 sm:p-6 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl liquid-glass-inset flex items-center justify-center ui-accent-text shrink-0">
                <Database className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
                  Firebase Storage Monitor
                </h2>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                  Live estimate of Firestore document storage per user against the 1 GiB (1,024 MB) Firebase Spark free tier. Delete user study vaults or messages anytime to reclaim space.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void loadStorage(true)}
              disabled={loadingStorage}
              className="min-h-[38px] inline-flex items-center gap-1.5 ui-btn-primary px-3.5 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-60 shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingStorage ? 'animate-spin' : ''}`} />
              {loadingStorage ? 'Scanning...' : 'Scan storage'}
            </button>
          </div>

          {loadingStorage && !storageSummary ? (
            <div className="rounded-xl liquid-glass-inset p-8 text-center space-y-2">
              <div className="w-7 h-7 mx-auto rounded-full border-2 border-indigo-500/30 border-t-indigo-600 dark:border-t-indigo-400 animate-spin" />
              <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Calculating Firestore document storage across all accounts...
              </p>
            </div>
          ) : storageSummary ? (
            <>
              {/* Storage Capacity KPIs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-xl liquid-glass-inset p-4">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Storage used
                  </span>
                  <p className="mt-1 text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                    {formatMegabytes(storageSummary.totalUsedBytes, 3)}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                    {formatBytesCompact(storageSummary.totalUsedBytes)} ·{' '}
                    {storageSummary.usedPercent < 0.01 && storageSummary.totalUsedBytes > 0
                      ? '<0.01%'
                      : `${storageSummary.usedPercent.toFixed(2)}%`}{' '}
                    of free tier
                  </p>
                </div>

                <div className="rounded-xl liquid-glass-inset p-4">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Free storage left
                  </span>
                  <p className="mt-1 text-2xl font-extrabold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {formatMegabytes(storageSummary.remainingBytes, 2)}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                    Out of 1,024.00 MB (1 GiB Spark tier)
                  </p>
                </div>

                <div className="rounded-xl liquid-glass-inset p-4">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Allocated to users
                  </span>
                  <p className="mt-1 text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                    {formatMegabytes(storageSummary.totalAllocatedBytes, 1)}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                    Combined student limits vs 1,024 MB
                  </p>
                </div>

                <div className="rounded-xl liquid-glass-inset p-4">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Stored records
                  </span>
                  <p className="mt-1 text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                    {storageSummary.totalDocs.toLocaleString()}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                    Across {storageSummary.users.length} account
                    {storageSummary.users.length === 1 ? '' : 's'}
                    {storageSummary.isTruncated ? ' (capped scan)' : ''}
                  </p>
                </div>
              </div>

              {/* Overall Capacity Progress Bar */}
              <div className="rounded-xl liquid-glass-inset p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                  <span className="font-bold text-slate-900 dark:text-white">
                    Firebase Spark Free Quota (1,024 MB)
                  </span>
                  <span className="text-slate-600 dark:text-slate-300">
                    {formatMegabytes(storageSummary.totalUsedBytes, 3)} used ·{' '}
                    {formatMegabytes(storageSummary.remainingBytes, 2)} remaining
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-900/10 dark:bg-white/12 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      storageSummary.usedPercent >= 80
                        ? 'bg-rose-600 dark:bg-rose-400'
                        : storageSummary.usedPercent >= 50
                          ? 'bg-amber-500 dark:bg-amber-400'
                          : 'bg-indigo-600 dark:bg-indigo-400'
                    }`}
                    style={{
                      width: `${Math.max(
                        storageSummary.totalUsedBytes > 0 ? 1 : 0,
                        Math.min(100, storageSummary.usedPercent),
                      )}%`,
                    }}
                  />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Last scanned {formatShortTime(storageSummary.scannedAtMs)}. Includes Firestore document paths, field metadata, study concepts, traps, backlog logs, activity logs, access records, and messages.
                </p>
              </div>

              {/* Search Bar */}
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={storageSearch}
                  onChange={(e) => setStorageSearch(e.target.value)}
                  placeholder="Filter accounts by name, email, stream, or exam..."
                  className="w-full min-h-[42px] pl-10 pr-3.5 py-2 text-xs font-medium ui-input"
                />
              </div>

              {/* Per-User Storage List */}
              {filteredStorageUsers.length === 0 ? (
                <div className="rounded-xl liquid-glass-inset p-8 text-center text-xs text-slate-600 dark:text-slate-300">
                  No accounts match your filter.
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredStorageUsers.map((u) => {
                    const sharePct =
                      storageSummary.totalUsedBytes > 0
                        ? Math.round((u.totalBytes / storageSummary.totalUsedBytes) * 100)
                        : 0;
                    const isSelf = u.uid === googleUser.uid;
                    const isDeleting = deletingStorageUid === u.uid;
                    const isSavingQuota = savingQuotaUid === u.uid;
                    const showingQuotaEditor = editingQuotaUid === u.uid;
                    const quotaBytes = Math.max(0, u.storageQuotaKb) * 1024;
                    const isQuotaPaused = !isSelf && u.storageQuotaKb === 0;
                    const isOverQuota = !isSelf && quotaBytes > 0 && u.totalBytes >= quotaBytes;
                    const quotaPct = isSelf
                      ? sharePct
                      : isQuotaPaused
                        ? 100
                        : quotaBytes > 0
                          ? Math.min(100, Math.round((u.totalBytes / quotaBytes) * 100))
                          : 0;
                    const hasStudyDocs =
                      u.hasProfile ||
                      u.breakdown.conceptsCount > 0 ||
                      u.breakdown.mistakesCount > 0 ||
                      u.breakdown.backlogCount > 0 ||
                      u.breakdown.activityCount > 0;
                    const hasMessages = u.breakdown.messagesCount > 0;
                    const activeConfirm =
                      confirmDelete?.uid === u.uid ? confirmDelete.mode : null;

                    return (
                      <div
                        key={u.uid}
                        className="rounded-xl liquid-glass-inset p-4 space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold text-slate-900 dark:text-white">
                                {u.displayName}
                              </span>
                              {isSelf && (
                                <span className="text-[10px] font-bold uppercase tracking-wide ui-accent-text">
                                  Developer (You)
                                </span>
                              )}
                              {u.accessStatus !== 'none' && (
                                <span className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                                  · {u.accessStatus}
                                </span>
                              )}
                              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                · {getStreamConfig(u.stream).shortLabel} ·{' '}
                                {formatExamLabel(u.examTarget)}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                              {u.email || u.uid}
                            </p>
                          </div>

                          <div className="sm:text-right shrink-0 tabular-nums">
                            <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                              {formatMegabytes(u.totalBytes, 3)}{' '}
                              {isSelf ? (
                                <span className="text-xs font-semibold ui-accent-text">
                                  / Unlimited
                                </span>
                              ) : (
                                <span
                                  className={`text-xs font-semibold ${
                                    isQuotaPaused || isOverQuota
                                      ? 'text-rose-600 dark:text-rose-400'
                                      : 'text-slate-500 dark:text-slate-400'
                                  }`}
                                >
                                  / {formatStorageQuota(u.storageQuotaKb)}
                                </span>
                              )}
                            </p>
                            <p className="text-[11px] text-slate-600 dark:text-slate-300">
                              {u.totalDocs} doc{u.totalDocs === 1 ? '' : 's'} ·{' '}
                              {isSelf
                                ? `${sharePct}% of total used`
                                : isQuotaPaused
                                  ? 'Cloud writes disabled'
                                  : `${quotaPct}% of user limit${u.hasCustomQuota ? '' : ' (default)'}`}
                            </p>
                          </div>
                        </div>

                        {/* Personal Quota Usage Bar */}
                        <div className="h-1.5 rounded-full bg-slate-900/10 dark:bg-white/10 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              isQuotaPaused || isOverQuota
                                ? 'bg-rose-600 dark:bg-rose-400'
                                : !isSelf && quotaPct >= 75
                                  ? 'bg-amber-500 dark:bg-amber-400'
                                  : 'bg-indigo-600 dark:bg-indigo-400'
                            }`}
                            style={{
                              width: `${Math.max(u.totalBytes > 0 || isQuotaPaused ? 2 : 0, quotaPct)}%`,
                            }}
                          />
                        </div>

                        {/* Collection Breakdown */}
                        <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                          <span>
                            Concepts: <strong>{u.breakdown.conceptsCount}</strong> (
                            {formatBytesCompact(u.breakdown.conceptsBytes)})
                          </span>
                          <span>
                            Traps: <strong>{u.breakdown.mistakesCount}</strong> (
                            {formatBytesCompact(u.breakdown.mistakesBytes)})
                          </span>
                          <span>
                            Backlog: <strong>{u.breakdown.backlogCount}</strong> (
                            {formatBytesCompact(u.breakdown.backlogBytes)})
                          </span>
                          <span>
                            Activity: <strong>{u.breakdown.activityCount}</strong> (
                            {formatBytesCompact(u.breakdown.activityBytes)})
                          </span>
                          <span>
                            Messages: <strong>{u.breakdown.messagesCount}</strong> (
                            {formatBytesCompact(u.breakdown.messagesBytes)})
                          </span>
                        </div>

                        {/* Inline Per-User Storage Limit Editor */}
                        {showingQuotaEditor && !isSelf && (
                          <div className="pt-3 border-t border-slate-900/10 dark:border-white/12 space-y-2.5">
                            <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                              Set cloud storage limit for {u.displayName} (0 MB pauses new cloud writes while keeping read/delete access):
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {STORAGE_QUOTA_PRESETS_KB.map((preset) => {
                                const active =
                                  Math.round(Number.parseFloat(draftQuotaMb) * 1024) === preset.kb;
                                return (
                                  <button
                                    key={preset.kb}
                                    type="button"
                                    disabled={isSavingQuota}
                                    data-active={active}
                                    onClick={() =>
                                      setDraftQuotaMb(
                                        preset.kb === 0
                                          ? '0'
                                          : String(Number((preset.kb / 1024).toFixed(2))),
                                      )
                                    }
                                    className="min-h-[32px] px-2.5 py-1 text-[11px] ui-chip cursor-pointer"
                                  >
                                    {preset.label}
                                  </button>
                                );
                              })}
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="number"
                                  min={0}
                                  max={1024}
                                  step="0.5"
                                  aria-label="Custom storage limit in MB"
                                  value={draftQuotaMb}
                                  onChange={(e) => setDraftQuotaMb(e.target.value)}
                                  className="w-28 min-h-[36px] px-3 py-1 text-xs font-bold tabular-nums ui-input"
                                />
                                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                                  MB
                                </span>
                              </div>
                              <button
                                type="button"
                                disabled={isSavingQuota}
                                onClick={() =>
                                  void handleSaveUserQuota({
                                    uid: u.uid,
                                    email: u.email,
                                    displayName: u.displayName,
                                    stream: u.stream,
                                    examTarget: u.examTarget,
                                    status: u.accessStatus,
                                  })
                                }
                                className="min-h-[36px] inline-flex items-center gap-1.5 ui-btn-primary px-3.5 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-60"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {isSavingQuota ? 'Saving...' : 'Save limit'}
                              </button>
                              <button
                                type="button"
                                disabled={isSavingQuota}
                                onClick={() => setEditingQuotaUid(null)}
                                className="min-h-[36px] ui-btn-secondary px-3 py-1.5 text-xs font-semibold cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Quota & Cleanup Action Buttons */}
                        <div className="pt-2.5 border-t border-slate-900/10 dark:border-white/12 flex flex-wrap items-center justify-between gap-2">
                          {activeConfirm ? (
                            <div className="w-full flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg bg-rose-500/10 border border-rose-500/20 px-3 py-2">
                              <span className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                                {activeConfirm === 'study'
                                  ? `Erase all study data (concepts, traps, backlog, activity) for ${u.displayName}?`
                                  : activeConfirm === 'messages'
                                    ? `Delete all ${u.breakdown.messagesCount} developer messages from ${u.displayName}?`
                                    : isSelf
                                      ? `Erase all your study data and messages? (Your developer access stays active.)`
                                      : `Delete ALL Firebase data and access record for ${u.displayName}?`}
                              </span>
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  disabled={isDeleting}
                                  onClick={() =>
                                    void handleExecuteStorageDelete(u, activeConfirm)
                                  }
                                  className="min-h-[34px] ui-btn-danger-solid px-3 py-1 text-xs font-bold cursor-pointer disabled:opacity-60"
                                >
                                  {isDeleting ? 'Deleting...' : 'Confirm delete'}
                                </button>
                                <button
                                  type="button"
                                  disabled={isDeleting}
                                  onClick={() => setConfirmDelete(null)}
                                  className="min-h-[34px] ui-btn-secondary px-3 py-1 text-xs font-semibold cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center gap-2">
                              {!isSelf && (
                                <button
                                  type="button"
                                  disabled={isDeleting || isSavingQuota}
                                  onClick={() =>
                                    showingQuotaEditor
                                      ? setEditingQuotaUid(null)
                                      : openQuotaEditor(u.uid, u.storageQuotaKb)
                                  }
                                  className="min-h-[34px] inline-flex items-center gap-1.5 ui-btn-tonal px-3 py-1 text-xs font-semibold cursor-pointer disabled:opacity-45"
                                >
                                  <SlidersHorizontal className="w-3.5 h-3.5" />
                                  Set limit
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={!hasStudyDocs || isDeleting}
                                onClick={() =>
                                  setConfirmDelete({ uid: u.uid, mode: 'study' })
                                }
                                className="min-h-[34px] inline-flex items-center gap-1.5 ui-btn-secondary px-3 py-1 text-xs font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Clear study data
                              </button>
                              <button
                                type="button"
                                disabled={!hasMessages || isDeleting}
                                onClick={() =>
                                  setConfirmDelete({ uid: u.uid, mode: 'messages' })
                                }
                                className="min-h-[34px] inline-flex items-center gap-1.5 ui-btn-secondary px-3 py-1 text-xs font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Delete messages
                              </button>
                              <button
                                type="button"
                                disabled={u.totalDocs === 0 || isDeleting}
                                onClick={() =>
                                  setConfirmDelete({ uid: u.uid, mode: 'all' })
                                }
                                className="min-h-[34px] inline-flex items-center gap-1.5 ui-btn-danger px-3 py-1 text-xs font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Delete all data
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          ) : null}
        </section>
      )}

      {/* TAB: BROADCAST ANNOUNCEMENTS & PERSONAL DIRECT MESSAGES */}
      {activeTab === 'broadcasts' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Composer */}
          <section className="lg:col-span-5 liquid-glass p-5 sm:p-6 space-y-5">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Send announcement or personal note
              </h2>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                Pops up first for targeted students (live if online, or next sign-in) and stays saved in their Developer tab.
              </p>
            </div>

            <form onSubmit={(e) => void handlePublishAnnouncement(e)} className="space-y-4">
              {/* Audience Scope */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                  Audience
                </label>
                <div className="grid grid-cols-3 gap-1 p-1 ui-segmented" role="radiogroup">
                  {(
                    [
                      ['all', 'All students', Megaphone],
                      ['stream', 'By stream', GraduationCap],
                      ['user', 'Personal', Mail],
                    ] as [
                      DeveloperAnnouncementScope,
                      string,
                      React.ComponentType<{ className?: string }>,
                    ][]
                  ).map(([scopeKey, label, ScopeIcon]) => (
                    <button
                      key={scopeKey}
                      type="button"
                      role="radio"
                      aria-checked={broadcastScope === scopeKey}
                      data-active={broadcastScope === scopeKey}
                      onClick={() => setBroadcastScope(scopeKey)}
                      className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-2 py-1.5 text-xs ui-segment whitespace-nowrap cursor-pointer"
                    >
                      <ScopeIcon className="w-3.5 h-3.5 shrink-0" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Stream Picker */}
              {broadcastScope === 'stream' && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="broadcast-stream-select"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-200"
                  >
                    Target academic stream
                  </label>
                  <select
                    id="broadcast-stream-select"
                    value={broadcastStream}
                    onChange={(e) => setBroadcastStream(e.target.value as StreamId)}
                    className="w-full min-h-[42px] px-3 py-2 text-xs font-semibold ui-input cursor-pointer"
                  >
                    {ALL_STREAMS.map((id) => (
                      <option key={id} value={id}>
                        {getStreamConfig(id).label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Specific Student Picker */}
              {broadcastScope === 'user' && (
                <div className="space-y-2">
                  <label
                    htmlFor="broadcast-student-select"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-200"
                  >
                    Student recipient (strictly private)
                  </label>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={broadcastStudentQuery}
                      onChange={(e) => setBroadcastStudentQuery(e.target.value)}
                      placeholder="Filter students by name, email, or stream..."
                      className="w-full min-h-[38px] pl-9 pr-3 py-1.5 text-xs ui-input"
                    />
                  </div>
                  <select
                    id="broadcast-student-select"
                    value={broadcastTargetUid}
                    onChange={(e) => setBroadcastTargetUid(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 text-xs font-semibold ui-input cursor-pointer"
                  >
                    <option value="">
                      {studentRecipients.length === 0
                        ? 'No matching students found'
                        : 'Select a student...'}
                    </option>
                    {studentRecipients.map((r) => (
                      <option key={r.uid} value={r.uid}>
                        {r.displayName} ({r.email || r.uid}) · {getStreamConfig(r.stream).shortLabel}
                      </option>
                    ))}
                  </select>
                  {selectedRecipient && (
                    <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                      Only{' '}
                      <strong className="text-slate-900 dark:text-white">
                        {selectedRecipient.displayName}
                      </strong>{' '}
                      ({selectedRecipient.email}) can read this message.
                    </p>
                  )}
                </div>
              )}

              {/* Priority */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                  Priority
                </label>
                <div className="grid grid-cols-3 gap-1 p-1 ui-segmented" role="radiogroup">
                  {(
                    [
                      ['info', 'Info'],
                      ['important', 'Important'],
                      ['urgent', 'Urgent'],
                    ] as [DeveloperAnnouncementPriority, string][]
                  ).map(([pKey, label]) => (
                    <button
                      key={pKey}
                      type="button"
                      role="radio"
                      aria-checked={broadcastPriority === pKey}
                      data-active={broadcastPriority === pKey}
                      onClick={() => setBroadcastPriority(pKey)}
                      className="min-h-[36px] px-2.5 py-1.5 text-xs ui-segment whitespace-nowrap cursor-pointer"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Topic (shown on lock-screen push & in-app title) */}
              <div className="space-y-1.5">
                <label
                  htmlFor="broadcast-topic-select"
                  className="block text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  Topic <span className="font-normal text-slate-500 dark:text-slate-400">(optional)</span>
                </label>
                <select
                  id="broadcast-topic-select"
                  value={broadcastTopicPreset}
                  onChange={(e) => setBroadcastTopicPreset(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 text-xs font-semibold ui-input cursor-pointer"
                >
                  <option value="">
                    Auto (
                    {broadcastScope === 'user'
                      ? 'Personal'
                      : broadcastScope === 'stream'
                        ? getStreamConfig(broadcastStream).shortLabel
                        : 'Announcement'}
                    )
                  </option>
                  {PUSH_TOPIC_PRESETS.map((preset) => (
                    <option key={preset} value={preset}>
                      {preset}
                    </option>
                  ))}
                  <option value="__custom__">Custom topic...</option>
                </select>
                {broadcastTopicPreset === '__custom__' && (
                  <input
                    type="text"
                    maxLength={40}
                    value={broadcastCustomTopic}
                    onChange={(e) => setBroadcastCustomTopic(e.target.value)}
                    placeholder="e.g. Mock Test 4, Doubt Session"
                    aria-label="Custom notification topic"
                    className="w-full min-h-[40px] px-3.5 py-2 text-xs ui-input"
                  />
                )}
              </div>

              {/* Title */}
              <div className="space-y-1.5">
                <label
                  htmlFor="broadcast-title-input"
                  className="block text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  Title
                </label>
                <input
                  id="broadcast-title-input"
                  type="text"
                  required
                  maxLength={160}
                  value={broadcastTitle}
                  onChange={(e) => setBroadcastTitle(e.target.value)}
                  placeholder={
                    broadcastScope === 'user'
                      ? 'e.g. Quick note about your stream update'
                      : 'e.g. New Sunday drill update & exam countdown'
                  }
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm ui-input"
                />
              </div>

              {/* Message Body */}
              <div className="space-y-1.5">
                <label
                  htmlFor="broadcast-body-input"
                  className="block text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  Message
                </label>
                <textarea
                  id="broadcast-body-input"
                  rows={5}
                  required
                  maxLength={2000}
                  value={broadcastBody}
                  onChange={(e) => setBroadcastBody(e.target.value)}
                  placeholder="Write your announcement or personal message..."
                  className="w-full px-3.5 py-2.5 text-sm ui-input resize-y"
                />
              </div>

              {/* Optional Web Push Delivery */}
              <div className="rounded-xl liquid-glass-inset px-3.5 py-3 space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                      <Bell className="w-3.5 h-3.5 ui-accent-text shrink-0" />
                      Also send lock-screen push notification
                    </span>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      {pushServerEnabled === true
                        ? 'Delivers to opted-in student devices even when Recall OS is closed.'
                        : pushServerEnabled === false
                          ? 'Add VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY on the server to enable background push.'
                          : 'Checking push notification status...'}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={sendAsPush && pushServerEnabled === true}
                    disabled={pushServerEnabled !== true}
                    onClick={() => setSendAsPush((v) => !v)}
                    className="inline-flex items-center shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed mt-0.5"
                  >
                    <span
                      className="ui-switch-track"
                      data-checked={sendAsPush && pushServerEnabled === true}
                    >
                      <span className="ui-switch-thumb" />
                    </span>
                  </button>
                </div>

                {/* Live Lock-Screen Notification Preview */}
                {(() => {
                  const activeTopic = (
                    broadcastTopicPreset === '__custom__'
                      ? broadcastCustomTopic
                      : broadcastTopicPreset
                  ).trim();
                  const previewTitle = formatPushNotificationTitle({
                    scope: broadcastScope,
                    targetStream: broadcastScope === 'stream' ? broadcastStream : '',
                    priority: broadcastPriority,
                    topic: activeTopic || undefined,
                    title: broadcastTitle.trim() || 'Your headline appears here',
                  });
                  const previewBody =
                    broadcastBody.trim() ||
                    'Your full message appears here on the student lock screen.';
                  return (
                    <div className="pt-1 space-y-1.5">
                      <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        Student lock-screen preview
                      </p>
                      <div className="rounded-xl border border-slate-900/12 dark:border-white/15 bg-white/85 dark:bg-slate-900/80 px-3 py-2.5 shadow-sm space-y-1">
                        <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <img
                            src="/pwa-192x192.png"
                            alt=""
                            className="w-4 h-4 rounded-sm shrink-0"
                          />
                          <span className="font-semibold text-slate-700 dark:text-slate-200 truncate">
                            JEE Recall
                          </span>
                          <span>·</span>
                          <span>now</span>
                        </div>
                        <p className="text-xs font-bold text-slate-900 dark:text-white leading-snug break-words">
                          {previewTitle}
                        </p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug line-clamp-3 whitespace-pre-line break-words">
                          {previewBody}
                        </p>
                        <p className="pt-0.5 text-[11px] font-bold ui-accent-text">
                          Open Recall OS
                        </p>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                        Chrome/JioSphere&apos;s &ldquo;Tap to copy the URL for this app&rdquo; bar is built into the browser—real Recall OS alerts arrive separately like the preview above.
                      </p>
                    </div>
                  );
                })()}

                {pushDiagnostics && (
                  <div className="rounded-lg bg-slate-900/5 dark:bg-white/6 px-2.5 py-2 text-[11px] text-slate-600 dark:text-slate-300 space-y-0.5">
                    <p>
                      <strong className="text-slate-800 dark:text-slate-100">This phone:</strong>{' '}
                      Permission: <span className="font-semibold">{pushDiagnostics.permission}</span> ·{' '}
                      Worker: <span className="font-semibold">{pushDiagnostics.swState}</span> ·{' '}
                      Subscribed:{' '}
                      <span className="font-semibold">
                        {pushDiagnostics.subscribed ? 'yes' : 'no'}
                      </span>
                    </p>
                    {pushDiagnostics.keyMismatch && (
                      <p className="font-semibold text-rose-700 dark:text-rose-300">
                        Key mismatch detected — open Settings and tap Repair key so server pushes reach this phone.
                      </p>
                    )}
                  </div>
                )}

                {lastPushResult && (
                  <div
                    role="status"
                    className={`rounded-lg px-2.5 py-2 text-[11px] font-medium leading-relaxed ${
                      lastPushResult.tone === 'ok'
                        ? 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-200 border border-emerald-500/25'
                        : lastPushResult.tone === 'warn'
                          ? 'bg-amber-500/12 text-amber-800 dark:text-amber-200 border border-amber-500/25'
                          : 'bg-rose-500/12 text-rose-800 dark:text-rose-200 border border-rose-500/25'
                    }`}
                  >
                    {lastPushResult.text}
                  </div>
                )}

                {pushServerEnabled === true && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={sendingTestPush || sendingLocalTest}
                      onClick={() => void handleSendTestPush()}
                      className="min-h-[36px] inline-flex items-center justify-center gap-1.5 ui-btn-secondary px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <Bell className="w-3.5 h-3.5 shrink-0" />
                      {sendingTestPush ? 'Sending...' : 'Server test push'}
                    </button>
                    <button
                      type="button"
                      disabled={sendingLocalTest || sendingTestPush}
                      onClick={() => void handleSendLocalTest()}
                      className="min-h-[36px] inline-flex items-center justify-center gap-1.5 ui-btn-tonal px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <Bell className="w-3.5 h-3.5 shrink-0" />
                      {sendingLocalTest ? 'Testing...' : 'Local phone test'}
                    </button>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={sendingBroadcast}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 ui-btn-primary px-4 py-2.5 text-sm font-bold cursor-pointer disabled:opacity-60"
              >
                <Send className="w-4 h-4" />
                {sendingBroadcast
                  ? 'Sending...'
                  : broadcastScope === 'user'
                    ? 'Send personal message'
                    : broadcastScope === 'stream'
                      ? `Broadcast to ${getStreamConfig(broadcastStream).shortLabel}`
                      : 'Send broadcast to all'}
              </button>
            </form>
          </section>

          {/* Sent Announcements & Personal Messages History */}
          <section className="lg:col-span-7 liquid-glass p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Sent announcements &amp; direct messages
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Hide or remove notices anytime to stop showing them to students.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex p-1 gap-1 ui-segmented" role="tablist">
                  {(
                    [
                      ['all', `All (${announcements.length})`],
                      [
                        'broadcast',
                        `Broadcasts (${announcements.filter((a) => a.targetScope !== 'user').length})`,
                      ],
                      [
                        'personal',
                        `Personal (${announcements.filter((a) => a.targetScope === 'user').length})`,
                      ],
                    ] as [AnnouncementListFilter, string][]
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      role="tab"
                      aria-selected={announcementFilter === key}
                      data-active={announcementFilter === key}
                      onClick={() => setAnnouncementFilter(key)}
                      className="min-h-[34px] px-2.5 py-1 text-xs ui-segment whitespace-nowrap cursor-pointer"
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => void loadAnnouncements()}
                  disabled={loadingAnnouncements}
                  className="min-h-[34px] inline-flex items-center gap-1.5 ui-btn-secondary px-3 py-1 text-xs font-semibold cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${loadingAnnouncements ? 'animate-spin' : ''}`}
                  />
                  Refresh
                </button>
              </div>
            </div>

            {loadingAnnouncements ? (
              <div className="rounded-xl liquid-glass-inset p-8 text-center text-xs text-slate-600 dark:text-slate-300">
                Loading sent notices...
              </div>
            ) : filteredAnnouncementsAdmin.length === 0 ? (
              <div className="rounded-xl liquid-glass-inset p-8 text-center text-xs text-slate-600 dark:text-slate-300">
                No announcements or personal messages sent yet.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredAnnouncementsAdmin.map((ann) => {
                  const isBusy = busyAnnouncementId === ann.id;
                  const isPersonal = ann.targetScope === 'user';
                  const ScopeIcon = isPersonal ? Mail : Megaphone;
                  const recipientSummary = isPersonal
                    ? `Personal → ${ann.targetName || 'Student'}${ann.targetEmail ? ` (${ann.targetEmail})` : ''}`
                    : ann.targetScope === 'stream' && ann.targetStream
                      ? `Stream → ${getStreamConfig(ann.targetStream).label}`
                      : 'All approved students';

                  return (
                    <div
                      key={ann.id}
                      className={`rounded-xl liquid-glass-inset p-4 space-y-2.5 transition-opacity ${
                        ann.active ? '' : 'opacity-65'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-bold">
                            <span className="inline-flex items-center gap-1 ui-accent-text">
                              <ScopeIcon className="w-3.5 h-3.5 shrink-0" />
                              {recipientSummary}
                            </span>
                            <span className="text-slate-400">·</span>
                            <span
                              className={
                                ann.priority === 'urgent'
                                  ? 'text-rose-700 dark:text-rose-300'
                                  : ann.priority === 'important'
                                    ? 'text-amber-700 dark:text-amber-300'
                                    : 'text-slate-600 dark:text-slate-300'
                              }
                            >
                              {ann.priority === 'urgent'
                                ? 'Urgent'
                                : ann.priority === 'important'
                                  ? 'Important'
                                  : 'Info'}
                            </span>
                            <span className="text-slate-400">·</span>
                            <span
                              className={
                                ann.active
                                  ? 'text-emerald-700 dark:text-emerald-300'
                                  : 'text-slate-500 dark:text-slate-400'
                              }
                            >
                              {ann.active ? 'Live' : 'Hidden'}
                            </span>
                            <span className="text-slate-400">·</span>
                            <span className="font-normal text-slate-500 dark:text-slate-400">
                              {formatShortTime(ann.createdAtMs)}
                            </span>
                          </div>
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                            {ann.title}
                          </h3>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleToggleAnnouncementActive(ann)}
                            className="min-h-[34px] inline-flex items-center gap-1.5 ui-btn-secondary px-2.5 py-1 text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50"
                          >
                            {ann.active ? (
                              <>
                                <EyeOff className="w-3.5 h-3.5" />
                                Hide
                              </>
                            ) : (
                              <>
                                <Eye className="w-3.5 h-3.5" />
                                Show
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDeleteAnnouncement(ann.id)}
                            aria-label="Delete announcement"
                            className="min-h-[34px] min-w-[34px] flex items-center justify-center ui-icon-btn text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <p className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed break-words">
                        {ann.body}
                      </p>

                      {/* On-Demand Read Receipts ("Seen by") */}
                      <div className="pt-2 border-t border-slate-900/10 dark:border-white/10 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => void handleLoadAnnouncementReads(ann.id)}
                            className="inline-flex items-center gap-1.5 text-[11px] font-bold ui-accent-text hover:opacity-80 transition-opacity cursor-pointer"
                          >
                            <Users className="w-3.5 h-3.5" />
                            {expandedReadsId === ann.id
                              ? 'Hide seen by'
                              : readsByAnnouncement[ann.id]
                                ? `Seen by (${readsByAnnouncement[ann.id].length})`
                                : 'Seen by'}
                          </button>
                          {expandedReadsId === ann.id && (
                            <button
                              type="button"
                              disabled={loadingReadsId === ann.id}
                              onClick={() => void handleLoadAnnouncementReads(ann.id, true)}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white cursor-pointer disabled:opacity-50"
                            >
                              <RefreshCw
                                className={`w-3 h-3 ${loadingReadsId === ann.id ? 'animate-spin' : ''}`}
                              />
                              Refresh
                            </button>
                          )}
                        </div>

                        {expandedReadsId === ann.id && (
                          loadingReadsId === ann.id ? (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              Loading read receipts...
                            </p>
                          ) : (readsByAnnouncement[ann.id]?.length ?? 0) === 0 ? (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {isPersonal
                                ? `${ann.targetName || 'This student'} has not seen this message yet.`
                                : 'No students have opened or dismissed this notice yet.'}
                            </p>
                          ) : (
                            <div className="space-y-1.5">
                              {readsByAnnouncement[ann.id].map((r) => (
                                <div
                                  key={r.uid}
                                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/50 dark:bg-white/5 border border-slate-900/10 dark:border-white/10 px-2.5 py-1.5 text-[11px]"
                                >
                                  <div className="min-w-0 truncate">
                                    <span className="font-bold text-slate-900 dark:text-white">
                                      {r.displayName}
                                    </span>
                                    {r.email && (
                                      <span className="text-slate-500 dark:text-slate-400">
                                        {' '}({r.email})
                                      </span>
                                    )}
                                    <span className="text-slate-400"> · </span>
                                    <span className="text-slate-600 dark:text-slate-300">
                                      {getStreamConfig(r.stream).shortLabel}
                                    </span>
                                  </div>
                                  <span className="text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                                    {formatShortTime(r.readAtMs)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
