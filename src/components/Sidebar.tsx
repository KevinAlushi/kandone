import React, { useState } from 'react';
import { Project } from '../types';
import { FolderKanban, Plus, Trash2, Moon, Sun, LayoutDashboard, LogOut, KanbanSquare, UserPlus, Users, X } from 'lucide-react';

interface SidebarProps {
  projects: Project[];
  activeProjectId: string | null;
  theme: 'light' | 'dark';
  userEmail?: string;
  onSelectProject: (id: string) => void;
  onAddProject: (name: string) => void;
  onDeleteProject: (id: string) => void;
  onShareProject?: (projectId: string, email: string) => Promise<string | null>;
  onRemoveMember?: (projectId: string, email: string) => void;
  onToggleTheme: () => void;
  onLogout?: () => void;
}

export function Sidebar({
  projects,
  activeProjectId,
  theme,
  userEmail,
  onSelectProject,
  onAddProject,
  onDeleteProject,
  onShareProject,
  onRemoveMember,
  onToggleTheme,
  onLogout
}: SidebarProps) {
  const [isAdding, setIsAdding] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [projectToDelete, setProjectToDelete] = useState<string | null>(null);
  const [pressedProjectId, setPressedProjectId] = useState<string | null>(null);
  const [shareProjectId, setShareProjectId] = useState<string | null>(null);
  const [shareEmail, setShareEmail] = useState('');
  const [shareError, setShareError] = useState<string | null>(null);
  const [isSharing, setIsSharing] = useState(false);

  const projectBeingShared = projects.find(p => p.id === shareProjectId) ?? null;
  const projectBeingDeleted = projects.find(p => p.id === projectToDelete) ?? null;
  const isLeaving = !!projectBeingDeleted && projectBeingDeleted.isOwner === false;

  const closeShare = () => {
    setShareProjectId(null);
    setShareEmail('');
    setShareError(null);
  };

  const handleShare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shareProjectId || !onShareProject || !shareEmail.trim()) return;
    setIsSharing(true);
    const err = await onShareProject(shareProjectId, shareEmail);
    setIsSharing(false);
    setShareError(err);
    if (!err) setShareEmail('');
  };

  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (newProjectName.trim()) {
      onAddProject(newProjectName.trim());
      setNewProjectName('');
      setIsAdding(false);
    }
  };

  const confirmDeleteProject = () => {
    if (projectToDelete) {
      if (isLeaving && userEmail && onRemoveMember) {
        onRemoveMember(projectToDelete, userEmail);
      } else {
        onDeleteProject(projectToDelete);
      }
      setProjectToDelete(null);
    }
  };

  return (
    <>
      <div className="w-64 flex-shrink-0 border border-white/5 border-b-[6px] border-b-black/50 rounded-2xl bg-[#1A1A1A] shadow-[0_12px_24px_rgba(0,0,0,0.4)] flex flex-col h-full overflow-hidden">
      <div className="p-8 pb-4">
        <div className="flex items-center gap-2 mb-10">
          <img src="/favicon.svg" className="w-8 h-8" alt="KanDone logo" />
          <h1 className="text-2xl text-white leading-none tracking-tight" style={{ fontFamily: 'Space Grotesk, sans-serif', fontWeight: 700 }}>KanDone</h1>
        </div>

        <div className="flex items-center justify-between mb-4 px-2">
          <h2 className="text-[10px] uppercase tracking-[0.2em] text-slate-500">Current Projects</h2>
          <button
            onClick={() => setIsAdding(true)}
            className="text-slate-400 hover:text-white transition-colors"
          >
            <Plus size={14} />
          </button>
        </div>

        {isAdding && (
          <form onSubmit={handleCreateProject} className="mb-4 px-2">
            <input
              type="text"
              autoFocus
              value={newProjectName}
              onChange={(e) => setNewProjectName(e.target.value)}
              onBlur={() => !newProjectName.trim() && setIsAdding(false)}
              placeholder="Project name..."
              className="w-full bg-white/5 border border-white/10 text-white rounded-md px-3 py-1.5 text-sm focus:outline-none focus:border-indigo-500 transition-colors"
            />
          </form>
        )}

        <div className="space-y-3">
          {projects.map((project, index) => {
            const pressedIndex = pressedProjectId ? projects.findIndex(p => p.id === pressedProjectId) : -1;
            const isAbove = pressedIndex !== -1 && index < pressedIndex;
            return (
            <div
              key={project.id}
              style={{
                transform: isAbove ? 'translateY(-6px)' : undefined,
                transition: 'transform 0.1s ease',
              }}
              className={`group flex items-center justify-between px-4 py-3 rounded-xl cursor-pointer transition-colors border border-white/5 border-b-[6px] ${
                activeProjectId === project.id
                  ? 'bg-indigo-600 text-white border-b-indigo-900 active:border-b-0 active:translate-y-[6px] shadow-sm'
                  : 'bg-[#222] border-b-black/50 text-slate-400 hover:bg-[#2A2A2A] hover:text-white active:border-b-0 active:translate-y-[6px]'
              }`}
              onPointerDown={() => setPressedProjectId(project.id)}
              onPointerUp={() => setPressedProjectId(null)}
              onPointerLeave={() => setPressedProjectId(null)}
              onClick={() => onSelectProject(project.id)}
            >
              <div className="flex items-center gap-3 truncate">
                <div className={`w-2 h-2 rounded-full ${activeProjectId === project.id ? 'bg-white' : 'bg-slate-600'}`}></div>
                <span className="text-sm font-medium truncate">{project.name}</span>
                {(project.isOwner === false || (project.members?.length ?? 0) > 0) && (
                  <span title={project.isOwner === false ? 'Shared with you' : 'Shared'} className="shrink-0">
                    <Users size={12} className="opacity-60" />
                  </span>
                )}
              </div>
              <div className={`flex items-center shrink-0 transition-all ${
                activeProjectId === project.id ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
              }`}>
                {onShareProject && (
                  <button
                    title="Share project"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShareProjectId(project.id);
                    }}
                    className="p-1.5 rounded-md text-white/50 hover:text-indigo-300 hover:bg-white/10 transition-all"
                  >
                    <UserPlus size={14} />
                  </button>
                )}
                <button
                  title={project.isOwner === false ? 'Leave project' : 'Delete project'}
                  onClick={(e) => {
                    e.stopPropagation();
                    setProjectToDelete(project.id);
                  }}
                  className="p-1.5 rounded-md text-white/50 hover:text-rose-300 hover:bg-white/10 transition-all"
                >
                  {project.isOwner === false ? <LogOut size={14} /> : <Trash2 size={14} />}
                </button>
              </div>
            </div>
            );
          })}
        </div>
      </div>
      
      {onLogout && (
        <div className="mt-auto p-8 pt-4 flex flex-col gap-3">
          <button
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-medium text-slate-300 bg-[#222] border border-white/5 border-b-[6px] border-b-black/50 hover:bg-[#2A2A2A] hover:text-white active:border-b-0 active:translate-y-[6px] transition-all"
          >
            <LogOut size={16} />
            Logout
          </button>
          {userEmail && (
            <p className="text-[11px] text-zinc-500 text-center truncate px-1">{userEmail}</p>
          )}
        </div>
      )}
    </div>
    
      {/* Delete Project Confirmation Modal */}
      {projectToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-md p-4">
          <div className="w-full max-w-sm bg-[#222] border border-white/5 border-b-[6px] border-b-black/50 rounded-2xl p-6 shadow-none text-center">
            <h3 className="text-xl font-serif italic text-white mb-2">{isLeaving ? 'Leave Project' : 'Delete Project'}</h3>
            <p className="text-slate-400 text-sm mb-8">
              {isLeaving
                ? 'You will lose access to this shared project. The owner can invite you again later.'
                : (projectBeingDeleted?.members?.length ?? 0) > 0
                  ? 'Are you sure you want to delete this project? It will also be deleted for everyone you shared it with, and all its tasks will be lost.'
                  : 'Are you sure you want to delete this project? All tasks within it will be lost.'}
            </p>
            <div className="flex justify-center gap-4">
              <button
                onClick={() => setProjectToDelete(null)}
                className="px-6 py-3 rounded-xl text-sm font-medium text-slate-300 bg-[#333] hover:bg-[#444] border-b-[4px] border-black/50 active:border-b-0 active:translate-y-[4px] hover:text-white transition-all w-full"
              >
                Keep it
              </button>
              <button
                onClick={confirmDeleteProject}
                className="px-6 py-3 rounded-xl text-sm font-medium bg-rose-600 text-white hover:bg-rose-500 border-b-[4px] border-rose-900 active:border-b-0 active:translate-y-[4px] transition-all w-full"
              >
                {isLeaving ? 'Leave' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Share Project Modal */}
      {projectBeingShared && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-md p-4" onClick={closeShare}>
          <div
            className="w-full max-w-md bg-[#222] border border-white/5 border-b-[6px] border-b-black/50 rounded-2xl p-6 shadow-none"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-xl font-serif italic text-white truncate">Share "{projectBeingShared.name}"</h3>
              <button onClick={closeShare} className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/10">
                <X size={16} />
              </button>
            </div>
            <p className="text-slate-400 text-sm mb-5">
              People you add can see and edit every task in this project. They sign in to KanDone with Google using this email.
            </p>

            {projectBeingShared.isOwner !== false ? (
              <form onSubmit={handleShare} className="flex gap-2 mb-2">
                <input
                  type="email"
                  autoFocus
                  value={shareEmail}
                  onChange={(e) => { setShareEmail(e.target.value); setShareError(null); }}
                  placeholder="friend@gmail.com"
                  className="flex-1 min-w-0 bg-white/5 border border-white/10 text-white rounded-md px-3 py-2 text-sm focus:outline-none focus:border-indigo-500 transition-colors"
                />
                <button
                  type="submit"
                  disabled={isSharing || !shareEmail.trim()}
                  className="px-4 py-2 rounded-xl text-sm font-medium bg-indigo-600 text-white hover:bg-indigo-500 border-b-[4px] border-indigo-900 active:border-b-0 active:translate-y-[4px] transition-all disabled:opacity-50"
                >
                  {isSharing ? 'Adding…' : 'Add'}
                </button>
              </form>
            ) : (
              <p className="text-xs text-slate-500 mb-2">Only the project owner can add people.</p>
            )}
            {shareError && <p className="text-xs text-rose-400 mb-2">{shareError}</p>}

            <div className="mt-4">
              <h4 className="text-[10px] uppercase tracking-[0.2em] text-slate-500 mb-2">People with access</h4>
              <ul className="space-y-2">
                <li className="flex items-center justify-between text-sm text-slate-300 bg-white/5 rounded-lg px-3 py-2">
                  <span className="truncate">{projectBeingShared.isOwner !== false ? `${userEmail ?? 'You'} (you)` : 'Owner'}</span>
                  <span className="text-[11px] text-slate-500">Owner</span>
                </li>
                {(projectBeingShared.members ?? []).map(email => {
                  const isMe = !!userEmail && email.toLowerCase() === userEmail.toLowerCase();
                  return (
                    <li key={email} className="flex items-center justify-between text-sm text-slate-300 bg-white/5 rounded-lg px-3 py-2">
                      <span className="truncate">{email}{isMe ? ' (you)' : ''}</span>
                      {projectBeingShared.isOwner !== false && onRemoveMember && (
                        <button
                          title="Remove access"
                          onClick={() => onRemoveMember(projectBeingShared.id, email)}
                          className="p-1 rounded-md text-slate-500 hover:text-rose-300 hover:bg-white/10"
                        >
                          <X size={14} />
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
