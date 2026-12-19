import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { ThemeProvider } from './context/ThemeContext.tsx';
import { ToastProvider, useToast } from './context/ToastContext.tsx';
import { apiFetch } from './lib/api.ts';
import { useRealtimeSocket, type WsEvent } from './lib/ws.ts';
import type { NavTab, NotificationItem } from './types/index.ts';
import { AuthView } from './components/Auth/AuthView.tsx';
import { DashboardView } from './components/Dashboard/DashboardView.tsx';
import { DiscoverView } from './components/Discover/DiscoverView.tsx';
import { HackathonsView } from './components/Hackathons/HackathonsView.tsx';
import { AppShell } from './components/Layout/AppShell.tsx';
import { NotificationsDrawer } from './components/Notifications/NotificationsDrawer.tsx';
import { PortfolioView } from './components/Portfolio/PortfolioView.tsx';
import { ProfileSettingsView } from './components/Profile/ProfileSettingsView.tsx';
import { ProjectsView } from './components/Projects/ProjectsView.tsx';
import { WorkspaceView } from './components/Workspace/WorkspaceView.tsx';

const TAB_TITLES: Record<NavTab, string> = {
  dashboard: 'Dashboard',
  discover: 'Discover Students',
  projects: 'Projects & Roles',
  hackathons: 'Hackathons & Competitions',
  workspace: 'Team Workspace',
  portfolio: 'Leaderboard & Portfolios',
  profile: 'Profile Settings',
};

function TeamFinderApp() {
  const { isAuthenticated, user } = useAuth();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [hackathonFilterId, setHackathonFilterId] = useState<string | null>(null);
  const [inspectStudentId, setInspectStudentId] = useState<string | null>(null);
  const [portfolioStudentId, setPortfolioStudentId] = useState<string | null>(null);
  const [createProjectSignal, setCreateProjectSignal] = useState(0);

  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [wsEventPack, setWsEventPack] = useState<{ seq: number; event: WsEvent } | null>(null);

  const loadNotifications = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const res = await apiFetch<{ notifications: NotificationItem[] }>('/api/notifications');
      setNotifications(res.notifications);
    } catch {
      // Ignore transient errors
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (isAuthenticated) {
      loadNotifications();
    } else {
      setNotifications([]);
      setSelectedProjectId(null);
      setActiveTab('dashboard');
    }
  }, [isAuthenticated, loadNotifications]);

  const handleWsEvent = useCallback(
    (event: WsEvent) => {
      setWsEventPack({ seq: Date.now() + Math.random(), event });
      if (event.type === 'notification:created' && event.notification) {
        const incoming = event.notification as NotificationItem;
        setNotifications((prev) => (prev.some((n) => n.id === incoming.id) ? prev : [incoming, ...prev]));
        showToast(incoming.title, 'info');
      }
    },
    [showToast]
  );

  const { joinRoom } = useRealtimeSocket(isAuthenticated, handleWsEvent);

  const handleMarkRead = async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    try {
      await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
    } catch {
      loadNotifications();
    }
  };

  const handleMarkAllRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    try {
      await apiFetch('/api/notifications/read-all', { method: 'POST' });
    } catch {
      loadNotifications();
    }
  };

  const handleSelectNotification = (notif: NotificationItem) => {
    setNotificationsOpen(false);
    if (notif.type === 'join_request' || notif.type === 'request_rejected') {
      setActiveTab('projects');
    } else if (notif.relatedProjectId) {
      setSelectedProjectId(notif.relatedProjectId);
      setActiveTab('workspace');
    } else if (notif.type === 'achievement' && user) {
      setPortfolioStudentId(user.id);
      setActiveTab('portfolio');
    }
  };

  if (!isAuthenticated) {
    return <AuthView />;
  }

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <>
      <AppShell
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          if (tab !== 'portfolio') setPortfolioStudentId(null);
        }}
        unreadCount={unreadCount}
        onOpenNotifications={() => setNotificationsOpen(true)}
        pageTitle={TAB_TITLES[activeTab]}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          >
            {activeTab === 'dashboard' && (
              <DashboardView
                onNavigate={setActiveTab}
                onOpenProjectWorkspace={(projId) => {
                  setSelectedProjectId(projId);
                  setActiveTab('workspace');
                }}
                onOpenStudentProfile={(sid) => {
                  setInspectStudentId(sid);
                  setActiveTab('discover');
                }}
                onOpenCreateProject={() => {
                  setActiveTab('projects');
                  setCreateProjectSignal((n) => n + 1);
                }}
              />
            )}

            {activeTab === 'discover' && (
              <DiscoverView
                initialStudentId={inspectStudentId}
                onClearInitialStudent={() => setInspectStudentId(null)}
                onViewPortfolio={(sid) => {
                  setPortfolioStudentId(sid);
                  setActiveTab('portfolio');
                }}
              />
            )}

            {activeTab === 'projects' && (
              <ProjectsView
                hackathonFilterId={hackathonFilterId}
                onClearHackathonFilter={() => setHackathonFilterId(null)}
                openCreateSignal={createProjectSignal}
                onOpenWorkspace={(projId) => {
                  setSelectedProjectId(projId);
                  setActiveTab('workspace');
                }}
                onInspectStudent={(sid) => {
                  setInspectStudentId(sid);
                  setActiveTab('discover');
                }}
              />
            )}

            {activeTab === 'hackathons' && (
              <HackathonsView
                onFindTeam={(hackId) => {
                  setHackathonFilterId(hackId);
                  setActiveTab('projects');
                }}
              />
            )}

            {activeTab === 'workspace' && (
              <WorkspaceView
                selectedProjectId={selectedProjectId}
                onSelectProject={setSelectedProjectId}
                onJoinRoom={joinRoom}
                incomingWsEvent={wsEventPack}
                onGoToProjects={() => setActiveTab('projects')}
                onInspectStudent={(sid) => {
                  setInspectStudentId(sid);
                  setActiveTab('discover');
                }}
              />
            )}

            {activeTab === 'portfolio' && (
              <PortfolioView
                studentId={portfolioStudentId}
                onSelectStudent={(sid) => setPortfolioStudentId(sid)}
              />
            )}

            {activeTab === 'profile' && <ProfileSettingsView />}
          </motion.div>
        </AnimatePresence>
      </AppShell>

      <NotificationsDrawer
        open={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        notifications={notifications}
        onMarkRead={handleMarkRead}
        onMarkAllRead={handleMarkAllRead}
        onSelectNotification={handleSelectNotification}
      />
    </>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <TeamFinderApp />
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
