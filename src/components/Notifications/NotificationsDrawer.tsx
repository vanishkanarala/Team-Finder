import { AnimatePresence, motion } from 'framer-motion';
import { Award, Bell, CheckCheck, Clock, MessageSquare, UserPlus, X } from 'lucide-react';
import { formatRelativeTime } from '../../lib/utils.ts';
import type { NotificationItem } from '../../types/index.ts';

interface NotificationsDrawerProps {
  open: boolean;
  onClose: () => void;
  notifications: NotificationItem[];
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onSelectNotification: (notif: NotificationItem) => void;
}

function getIcon(type: NotificationItem['type']) {
  switch (type) {
    case 'join_request':
    case 'request_accepted':
    case 'request_rejected':
      return UserPlus;
    case 'message':
      return MessageSquare;
    case 'deadline_reminder':
    case 'task_assigned':
      return Clock;
    case 'achievement':
      return Award;
    default:
      return Bell;
  }
}

export function NotificationsDrawer({
  open,
  onClose,
  notifications,
  onMarkRead,
  onMarkAllRead,
  onSelectNotification,
}: NotificationsDrawerProps) {
  const unread = notifications.filter((n) => !n.read).length;

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Notifications">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/45 backdrop-blur-xs"
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 px-5 py-4">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">Notifications</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">{unread} unread</p>
              </div>
              <div className="flex items-center gap-2">
                {unread > 0 && (
                  <button
                    onClick={onMarkAllRead}
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-violet-600 hover:bg-violet-50 dark:text-violet-400 dark:hover:bg-violet-950/40"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    <span>Mark all read</span>
                  </button>
                )}
                <button
                  onClick={onClose}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="Close notifications"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {notifications.length === 0 ? (
                <div className="px-6 py-16 text-center text-sm text-slate-500 dark:text-slate-400">
                  No notifications yet. Activity from your teams will appear here in realtime.
                </div>
              ) : (
                notifications.map((notif) => {
                  const Icon = getIcon(notif.type);
                  return (
                    <button
                      key={notif.id}
                      onClick={() => {
                        if (!notif.read) onMarkRead(notif.id);
                        onSelectNotification(notif);
                      }}
                      className={`flex w-full items-start gap-3 px-5 py-4 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
                        notif.read ? 'opacity-70' : 'bg-violet-50/40 dark:bg-violet-950/20'
                      }`}
                    >
                      <div className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                        notif.read
                          ? 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                          : 'bg-violet-600 text-white'
                      }`}>
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                            {notif.title}
                          </p>
                          {!notif.read && (
                            <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-violet-600" aria-label="Unread" />
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{notif.body}</p>
                        <p className="mt-1 text-[11px] text-slate-400">{formatRelativeTime(notif.createdAt)}</p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
