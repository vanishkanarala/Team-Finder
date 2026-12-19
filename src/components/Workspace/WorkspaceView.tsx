import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { BellRing, Calendar, CheckSquare, MessageSquare, Plus, Send, Trash2, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import { apiFetch } from '../../lib/api.ts';
import { daysUntil, formatRelativeTime, formatShortDate, getAvailabilityStyle } from '../../lib/utils.ts';
import type { ChatMessage, Project, TaskStatus, TeamTask, UserProfile } from '../../types/index.ts';
import { Avatar } from '../UI/Avatar.tsx';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../UI/EmptyState.tsx';
import { Modal } from '../UI/Modal.tsx';

interface WorkspaceViewProps {
  selectedProjectId: string | null;
  onSelectProject: (id: string) => void;
  onJoinRoom: (projectId: string | null) => void;
  incomingWsEvent: { seq: number; event: unknown } | null;
  onGoToProjects: () => void;
  onInspectStudent: (studentId: string) => void;
}

const COLUMNS: Array<{ id: TaskStatus; label: string }> = [
  { id: 'todo', label: 'To Do' },
  { id: 'in_progress', label: 'In Progress' },
  { id: 'done', label: 'Done' },
];

export function WorkspaceView({
  selectedProjectId,
  onSelectProject,
  onJoinRoom,
  incomingWsEvent,
  onGoToProjects,
  onInspectStudent,
}: WorkspaceViewProps) {
  const { user, refreshUser } = useAuth();
  const { showToast } = useToast();

  const [myProjects, setMyProjects] = useState<Project[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(true);

  const [activeProject, setActiveProject] = useState<Project | null>(null);
  const [members, setMembers] = useState<UserProfile[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [tasks, setTasks] = useState<TeamTask[]>([]);
  const [roomLoading, setRoomLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [subTab, setSubTab] = useState<'tasks' | 'chat' | 'members'>('chat');
  const [chatInput, setChatInput] = useState('');
  const [sending, setSending] = useState(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // New Task Modal
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskPriority, setTaskPriority] = useState<TeamTask['priority']>('medium');
  const [taskAssignee, setTaskAssignee] = useState('');
  const [taskDueDate, setTaskDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 5);
    return d.toISOString().split('T')[0];
  });
  const [savingTask, setSavingTask] = useState(false);

  const loadMyProjects = useCallback(async () => {
    setProjectsLoading(true);
    try {
      const res = await apiFetch<{ projects: Project[] }>('/api/projects?mine=true');
      setMyProjects(res.projects);
      if (!selectedProjectId && res.projects.length > 0) {
        onSelectProject(res.projects[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your teams.');
    } finally {
      setProjectsLoading(false);
    }
  }, [selectedProjectId, onSelectProject]);

  useEffect(() => {
    loadMyProjects();
  }, [loadMyProjects]);

  const loadWorkspace = useCallback(async (projectId: string) => {
    setRoomLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{
        project: Project;
        members: UserProfile[];
        messages: ChatMessage[];
        tasks: TeamTask[];
      }>(`/api/workspace/${projectId}`);
      setActiveProject(res.project);
      setMembers(res.members);
      setMessages(res.messages);
      setTasks(res.tasks);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open team workspace.');
    } finally {
      setRoomLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedProjectId) {
      loadWorkspace(selectedProjectId);
      onJoinRoom(selectedProjectId);
    }
    return () => {
      onJoinRoom(null);
    };
  }, [selectedProjectId, loadWorkspace, onJoinRoom]);

  // Idempotent realtime WebSocket updates
  useEffect(() => {
    if (!incomingWsEvent || !selectedProjectId) return;
    const ev = incomingWsEvent.event as {
      type?: string;
      projectId?: string;
      message?: ChatMessage;
      task?: TeamTask;
      taskId?: string;
      onlineUserIds?: string[];
    };
    if (ev.projectId && ev.projectId !== selectedProjectId) return;

    if (ev.type === 'message:created' && ev.message) {
      setMessages((prev) => (prev.some((m) => m.id === ev.message!.id) ? prev : [...prev, ev.message!]));
    } else if (ev.type === 'task:created' && ev.task) {
      setTasks((prev) => (prev.some((t) => t.id === ev.task!.id) ? prev : [...prev, ev.task!]));
    } else if (ev.type === 'task:updated' && ev.task) {
      setTasks((prev) => prev.map((t) => (t.id === ev.task!.id ? ev.task! : t)));
    } else if (ev.type === 'task:deleted' && ev.taskId) {
      setTasks((prev) => prev.filter((t) => t.id !== ev.taskId));
    } else if (ev.type === 'room:presence' && ev.onlineUserIds) {
      const onlineSet = new Set(ev.onlineUserIds);
      setMembers((prev) => prev.map((m) => ({ ...m, isOnline: onlineSet.has(m.id) })));
    }
  }, [incomingWsEvent, selectedProjectId]);

  useEffect(() => {
    if (subTab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, subTab]);

  const handleSendMessage = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId || !chatInput.trim()) return;
    setSending(true);
    try {
      const res = await apiFetch<{ message: ChatMessage }>(`/api/workspace/${selectedProjectId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ content: chatInput.trim() }),
      });
      setMessages((prev) => (prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]));
      setChatInput('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Message failed to send.', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleCreateTask = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId) return;
    setSavingTask(true);
    try {
      const res = await apiFetch<{ task: TeamTask }>(`/api/workspace/${selectedProjectId}/tasks`, {
        method: 'POST',
        body: JSON.stringify({
          title: taskTitle,
          description: taskDesc,
          priority: taskPriority,
          assigneeId: taskAssignee || null,
          dueDate: taskDueDate,
          status: 'todo',
        }),
      });
      setTasks((prev) => (prev.some((t) => t.id === res.task.id) ? prev : [...prev, res.task]));
      setTaskModalOpen(false);
      setTaskTitle('');
      setTaskDesc('');
      showToast('Task added to the board.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to create task.', 'error');
    } finally {
      setSavingTask(false);
    }
  };

  const handleMoveTask = async (taskId: string, nextStatus: TaskStatus) => {
    if (!selectedProjectId) return;
    try {
      const res = await apiFetch<{ task: TeamTask }>(`/api/workspace/${selectedProjectId}/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      setTasks((prev) => prev.map((t) => (t.id === taskId ? res.task : t)));
      if (nextStatus === 'done') {
        showToast('Task completed! (+35 XP)', 'success');
        refreshUser().catch(() => {});
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update task.', 'error');
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    if (!selectedProjectId) return;
    try {
      await apiFetch(`/api/workspace/${selectedProjectId}/tasks/${taskId}`, { method: 'DELETE' });
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
      showToast('Task removed.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to remove task.', 'error');
    }
  };

  const handleRemindTask = async (taskId: string) => {
    if (!selectedProjectId) return;
    try {
      await apiFetch(`/api/workspace/${selectedProjectId}/tasks/${taskId}/remind`, { method: 'POST' });
      setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, reminderSent: true } : t)));
      showToast('Deadline reminder sent to assignee.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to send reminder.', 'error');
    }
  };

  if (projectsLoading) return <LoadingSkeleton rows={3} />;
  if (myProjects.length === 0) {
    return (
      <EmptyState
        title="No team workspaces yet"
        description="Launch a project or get accepted into an open role to collaborate in realtime chat and task boards."
        action={
          <button
            onClick={onGoToProjects}
            className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700"
          >
            Browse projects
          </button>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Workspace Header & Team Switcher */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedProjectId || ''}
            onChange={(e) => onSelectProject(e.target.value)}
            aria-label="Select team workspace"
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2.5 text-sm font-semibold text-slate-900 dark:text-white"
          >
            {myProjects.map((p) => (
              <option key={p.id} value={p.id}>{p.title}</option>
            ))}
          </select>
          {activeProject && (
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              Due {formatShortDate(activeProject.deadline)} · {members.length} members
            </span>
          )}
        </div>

        <div className="inline-flex rounded-xl bg-slate-200/70 dark:bg-slate-800/70 p-1 self-start sm:self-auto">
          <button
            onClick={() => setSubTab('chat')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              subTab === 'chat'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>Chat</span>
          </button>
          <button
            onClick={() => setSubTab('tasks')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              subTab === 'tasks'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <CheckSquare className="h-3.5 w-3.5" />
            <span>Task board</span>
          </button>
          <button
            onClick={() => setSubTab('members')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              subTab === 'members'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Members</span>
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={() => selectedProjectId && loadWorkspace(selectedProjectId)} />}

      {roomLoading ? (
        <LoadingSkeleton rows={3} />
      ) : (
        <>
          {/* Realtime Chat View */}
          {subTab === 'chat' && (
            <div className="flex h-[540px] flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
                {messages.length === 0 ? (
                  <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                    No messages yet. Say hello and align on your first sprint milestone!
                  </p>
                ) : (
                  messages.map((msg) => {
                    const isMe = msg.senderId === user?.id;
                    const sender = msg.sender || members.find((m) => m.id === msg.senderId);
                    return (
                      <div key={msg.id} className={`flex items-end gap-2.5 ${isMe ? 'justify-end' : 'justify-start'}`}>
                        {!isMe && (
                          <Avatar
                            src={sender?.avatarUrl}
                            name={sender?.fullName || 'Teammate'}
                            color={sender?.avatarColor}
                            size="xs"
                          />
                        )}
                        <div className={`max-w-[78%] space-y-1 ${isMe ? 'items-end' : 'items-start'}`}>
                          <div className={`flex items-center gap-2 text-[11px] text-slate-400 ${isMe ? 'justify-end' : ''}`}>
                            <span>{isMe ? 'You' : sender?.fullName || 'Member'}</span>
                            <span aria-hidden="true">·</span>
                            <span>{formatRelativeTime(msg.createdAt)}</span>
                          </div>
                          <div
                            className={`rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                              isMe
                                ? 'bg-violet-600 text-white rounded-br-sm'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 rounded-bl-sm'
                            }`}
                          >
                            {msg.content}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={chatEndRef} />
              </div>

              <form
                onSubmit={handleSendMessage}
                className="flex items-center gap-2 border-t border-slate-100 dark:border-slate-800 p-3 sm:p-4"
              >
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Write a message to your team..."
                  className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-4 py-2.5 text-sm focus:border-violet-600 focus:bg-white dark:focus:bg-slate-900 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={sending || !chatInput.trim()}
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-4 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-50 whitespace-nowrap"
                >
                  <Send className="h-4 w-4" />
                  <span className="hidden sm:inline">Send</span>
                </button>
              </form>
            </div>
          )}

          {/* Kanban Task Board */}
          {subTab === 'tasks' && (
            <div className="space-y-4">
              <div className="flex justify-end">
                <button
                  onClick={() => setTaskModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-700 whitespace-nowrap"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add task</span>
                </button>
              </div>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                {COLUMNS.map((col) => {
                  const colTasks = tasks.filter((t) => t.status === col.id);
                  return (
                    <div
                      key={col.id}
                      className="flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100/60 dark:bg-slate-900/50 p-3.5"
                    >
                      <div className="mb-3 flex items-center justify-between px-1">
                        <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">{col.label}</h3>
                        <span className="font-mono text-xs tabular-nums text-slate-500">{colTasks.length}</span>
                      </div>

                      <div className="space-y-3 flex-1">
                        {colTasks.length === 0 ? (
                          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 px-3 py-6 text-center text-xs text-slate-400">
                            No tasks here
                          </div>
                        ) : (
                          colTasks.map((task) => {
                            const assignee = members.find((m) => m.id === task.assigneeId);
                            const dueDays = daysUntil(task.dueDate);
                            const overdue = task.status !== 'done' && dueDays <= 2;
                            return (
                              <article
                                key={task.id}
                                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-2.5"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <h4 className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                                    {task.title}
                                  </h4>
                                  <button
                                    onClick={() => handleDeleteTask(task.id)}
                                    className="text-slate-400 hover:text-rose-600 transition-colors shrink-0"
                                    aria-label="Delete task"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                                {task.description && (
                                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">{task.description}</p>
                                )}

                                <div className="flex items-center justify-between text-xs pt-1">
                                  <span className={`inline-flex items-center gap-1 font-mono tabular-nums ${overdue ? 'text-rose-600 dark:text-rose-400 font-medium' : 'text-slate-500 dark:text-slate-400'}`}>
                                    <Calendar className="h-3 w-3" />
                                    {formatShortDate(task.dueDate)}
                                  </span>
                                  <span className="capitalize text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                    {task.priority} priority
                                  </span>
                                </div>

                                <div className="flex items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800 pt-2.5">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    {assignee ? (
                                      <>
                                        <Avatar src={assignee.avatarUrl} name={assignee.fullName} color={assignee.avatarColor} size="xs" />
                                        <span className="truncate text-[11px] text-slate-600 dark:text-slate-300">
                                          {assignee.fullName.split(' ')[0]}
                                        </span>
                                      </>
                                    ) : (
                                      <span className="text-[11px] text-slate-400">Unassigned</span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    {task.status !== 'done' && (
                                      <button
                                        onClick={() => handleRemindTask(task.id)}
                                        className="rounded-md p-1 text-slate-400 hover:bg-violet-50 hover:text-violet-600 dark:hover:bg-violet-950/40 dark:hover:text-violet-400"
                                        title="Send deadline reminder"
                                        aria-label="Send deadline reminder"
                                      >
                                        <BellRing className="h-3.5 w-3.5" />
                                      </button>
                                    )}
                                    <select
                                      value={task.status}
                                      onChange={(e) => handleMoveTask(task.id, e.target.value as TaskStatus)}
                                      aria-label="Change task status"
                                      className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-1.5 py-1 text-[11px] font-medium"
                                    >
                                      <option value="todo">To Do</option>
                                      <option value="in_progress">In Progress</option>
                                      <option value="done">Done</option>
                                    </select>
                                  </div>
                                </div>
                              </article>
                            );
                          })
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Team Members & Availability */}
          {subTab === 'members' && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {members.map((member) => (
                <article
                  key={member.id}
                  onClick={() => onInspectStudent(member.id)}
                  className="cursor-pointer rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-violet-300 dark:hover:border-violet-700 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <Avatar src={member.avatarUrl} name={member.fullName} color={member.avatarColor} size="md" />
                    <div className="min-w-0 flex-1">
                      <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {member.fullName}
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {member.isOwner ? 'Project Lead' : 'Team Member'} · {member.college}
                      </p>
                    </div>
                  </div>
                  <p className="mt-3 text-xs text-slate-600 dark:text-slate-300 line-clamp-2">{member.headline}</p>
                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 dark:border-slate-800 pt-2.5 text-xs">
                    <span className={`font-medium ${getAvailabilityStyle(member.availability)}`}>
                      {member.availability}
                    </span>
                    <span className="text-slate-400">
                      {member.skills.slice(0, 2).map((s) => s.name).join(', ')}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}

      {/* Create Task Modal */}
      <Modal
        open={taskModalOpen}
        onClose={() => setTaskModalOpen(false)}
        title="Add sprint task"
        maxWidth="md"
      >
        <form onSubmit={handleCreateTask} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">Task title</label>
            <input
              type="text"
              required
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="Build responsive landing page"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">Description</label>
            <textarea
              rows={2}
              value={taskDesc}
              onChange={(e) => setTaskDesc(e.target.value)}
              placeholder="Optional acceptance criteria"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">Assignee</label>
              <select
                value={taskAssignee}
                onChange={(e) => setTaskAssignee(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              >
                <option value="">Unassigned</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>{m.fullName}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">Priority</label>
              <select
                value={taskPriority}
                onChange={(e) => setTaskPriority(e.target.value as TeamTask['priority'])}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">Due date</label>
            <input
              type="date"
              required
              value={taskDueDate}
              onChange={(e) => setTaskDueDate(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm font-mono"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setTaskModalOpen(false)} className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium">
              Cancel
            </button>
            <button type="submit" disabled={savingTask} className="rounded-xl bg-violet-600 px-5 py-2 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-60">
              {savingTask ? 'Adding...' : 'Add task'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
