import { useState, useEffect, useMemo } from 'react';
import { Project, Task, TaskStatus } from './types';
import { User } from '@supabase/supabase-js';
import { supabase } from './lib/supabase';

const THEME_KEY = 'solo-kanban-theme';

export function useAppStore(user: User | null = null) {
  const [rawProjects, setRawProjects] = useState<any[]>([]);
  const [rawTasks, setRawTasks] = useState<any[]>([]);
  const [rawMembers, setRawMembers] = useState<any[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [isLoaded, setIsLoaded] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    const savedTheme = localStorage.getItem(THEME_KEY);
    if (savedTheme === 'dark' || savedTheme === 'light') {
      setTheme(savedTheme);
    } else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      setTheme('dark');
    }
  }, []);

  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    if (!user) {
      setRawProjects([]);
      setRawTasks([]);
      setRawMembers([]);
      setActiveProjectId(null);
      setIsLoaded(true);
      return;
    }

    setIsLoaded(false);

    // Access rules in the database return the user's own projects plus any shared with them.
    const fetchData = async () => {
      const [projectsRes, tasksRes, membersRes] = await Promise.all([
        supabase.from('projects').select('*').order('created_at', { ascending: false }),
        supabase.from('tasks').select('*').order('order'),
        supabase.from('project_members').select('*').order('created_at'),
      ]);
      if (projectsRes.data) setRawProjects(projectsRes.data);
      if (tasksRes.data) setRawTasks(tasksRes.data);
      if (membersRes.data) setRawMembers(membersRes.data);
      setIsLoaded(true);
    };

    fetchData();

    const projectsChannel = supabase
      .channel('projects-changes')
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'projects' },
        (payload) => {
          if (payload.eventType === 'INSERT') setRawProjects((prev: any[]) => prev.some((p: any) => p.id === payload.new.id) ? prev : [payload.new, ...prev]);
          else if (payload.eventType === 'UPDATE') setRawProjects((prev: any[]) => prev.map((p: any) => p.id === payload.new.id ? payload.new : p));
          else if (payload.eventType === 'DELETE') setRawProjects((prev: any[]) => prev.filter((p: any) => p.id !== payload.old.id));
        }
      )
      .subscribe();

    const tasksChannel = supabase
      .channel('tasks-changes')
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'tasks' },
        (payload) => {
          if (payload.eventType === 'INSERT') setRawTasks((prev: any[]) => prev.some((t: any) => t.id === payload.new.id) ? prev : [...prev, payload.new]);
          else if (payload.eventType === 'UPDATE') setRawTasks((prev: any[]) => prev.map((t: any) => t.id === payload.new.id ? payload.new : t));
          else if (payload.eventType === 'DELETE') setRawTasks((prev: any[]) => prev.filter((t: any) => t.id !== payload.old.id));
        }
      )
      .subscribe();

    // Sharing changes (someone invited or removed) can add or take away whole projects, so reload everything.
    const membersChannel = supabase
      .channel('members-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'project_members' }, () => { fetchData(); })
      .subscribe();

    return () => {
      supabase.removeChannel(projectsChannel);
      supabase.removeChannel(tasksChannel);
      supabase.removeChannel(membersChannel);
    };
  }, [user]);

  const projects: Project[] = useMemo(() => {
    return rawProjects.map((p: any) => ({
      id: p.id,
      name: p.name,
      ownerId: p.owner_id,
      isOwner: !!user && p.owner_id === user.id,
      members: rawMembers.filter((m: any) => m.project_id === p.id).map((m: any) => m.email as string),
      tasks: rawTasks
        .filter((t: any) => t.project_id === p.id)
        .map((t: any) => ({
          id: t.id,
          title: t.title,
          description: t.description,
          status: t.status as TaskStatus,
          createdAt: t.created_at ? new Date(t.created_at).getTime() : 0,
          order: t.order ?? 0,
        }))
        .sort((a: any, b: any) => a.order - b.order),
    }));
  }, [rawProjects, rawTasks, rawMembers, user]);

  useEffect(() => {
    setActiveProjectId((current: string | null) => {
      if (!current && projects.length > 0) return projects[0].id;
      if (current && !projects.some(p => p.id === current)) return projects.length > 0 ? projects[0].id : null;
      return current;
    });
  }, [projects]);

  const toggleTheme = () => setTheme(prev => prev === 'light' ? 'dark' : 'light');

  const addProject = async (name: string) => {
    if (!user) return;
    const tempId = `temp-${Date.now()}`;
    const tempProject = { id: tempId, name, owner_id: user.id, created_at: new Date().toISOString() };
    setRawProjects((prev: any[]) => [tempProject, ...prev]);
    setActiveProjectId(tempId);

    const { data, error } = await supabase
      .from('projects')
      .insert({ name, owner_id: user.id })
      .select()
      .single();

    if (error) {
      setRawProjects((prev: any[]) => prev.filter((p: any) => p.id !== tempId));
      console.error('Error adding project:', error);
      return;
    }
    if (data) {
      setRawProjects((prev: any[]) => prev.map((p: any) => p.id === tempId ? data : p));
      setActiveProjectId((data as any).id);
    }
  };

  const deleteProject = async (id: string) => {
    if (!user) return;
    const { error } = await supabase.from('projects').delete().eq('id', id);
    if (error) console.error('Error deleting project:', error);
  };

  const shareProject = async (projectId: string, email: string): Promise<string | null> => {
    if (!user) return 'Not signed in';
    const clean = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return 'Enter a valid email address';
    if (clean === (user.email ?? '').toLowerCase()) return "That's your own email";
    const { data, error } = await supabase
      .from('project_members')
      .insert({ project_id: projectId, email: clean })
      .select()
      .single();
    if (error) {
      if (error.code === '23505') return 'Already shared with that email';
      console.error('Error sharing project:', error);
      return 'Could not share the project';
    }
    if (data) setRawMembers(prev => prev.some(m => m.project_id === projectId && m.email === clean) ? prev : [...prev, data]);
    return null;
  };

  const removeMember = async (projectId: string, email: string) => {
    if (!user) return;
    const { error } = await supabase.from('project_members').delete().eq('project_id', projectId).eq('email', email);
    if (error) { console.error('Error removing member:', error); return; }
    const isMe = email.toLowerCase() === (user.email ?? '').toLowerCase();
    setRawMembers(prev => prev.filter(m => !(m.project_id === projectId && m.email === email)));
    if (isMe) {
      setRawProjects(prev => prev.filter(p => p.id !== projectId));
      setRawTasks(prev => prev.filter(t => t.project_id !== projectId));
    }
  };

  const activeProject = projects.find(p => p.id === activeProjectId);

  const addTask = async (title: string, status: TaskStatus = 'todo') => {
    if (!user || !activeProjectId) return;
    const tempId = `temp-${Date.now()}`;
    const tempTask = { id: tempId, title, status, project_id: activeProjectId, owner_id: user.id, created_at: new Date().toISOString(), order: Date.now() };
    setRawTasks((prev: any[]) => [...prev, tempTask]);

    const { data, error } = await supabase.from('tasks').insert({
      title, status, project_id: activeProjectId, owner_id: user.id, order: Date.now(),
    }).select().single();

    if (error) {
      setRawTasks((prev: any[]) => prev.filter((t: any) => t.id !== tempId));
      console.error('Error adding task:', error);
      return;
    }
    if (data) setRawTasks((prev: any[]) => prev.map((t: any) => t.id === tempId ? data : t));
  };

  const updateTaskStatus = async (taskId: string, newStatus: TaskStatus) => {
    if (!user) return;
    const { error } = await supabase
      .from('tasks')
      .update({ status: newStatus, updated_at: new Date().toISOString() })
      .eq('id', taskId);
    if (error) console.error('Error updating task:', error);
  };

  const deleteTask = async (taskId: string) => {
    if (!user) return;
    const { error } = await supabase.from('tasks').delete().eq('id', taskId);
    if (error) console.error('Error deleting task:', error);
  };

  const reorderTasks = (projectId: string, newTasks: Task[]) => {
    setRawTasks(prev => {
      const others = prev.filter(t => t.project_id !== projectId);
      const updated = newTasks.map((nt, index) => {
        const existing = prev.find(t => t.id === nt.id);
        return { ...existing, status: nt.status, order: index };
      });
      return [...others, ...updated];
    });
  };

  const persistTaskOrders = async (tasksToUpdate: Task[]) => {
    if (!user) return;
    await Promise.all(
      tasksToUpdate.map((task, index) =>
        supabase.from('tasks').update({
          status: task.status,
          order: index,
          updated_at: new Date().toISOString(),
        }).eq('id', task.id)
      )
    );
  };

  return {
    projects,
    activeProjectId,
    activeProject,
    theme,
    isLoaded,
    isDragging,
    setIsDragging,
    setActiveProjectId,
    toggleTheme,
    addProject,
    deleteProject,
    shareProject,
    removeMember,
    addTask,
    updateTaskStatus,
    deleteTask,
    reorderTasks,
    persistTaskOrders,
  };
}
