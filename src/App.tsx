/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { AlertCircle, CheckCircle2, RefreshCw } from 'lucide-react';
import { CameraControlDock } from './components/CameraControlDock';
import { CityViewport, CityViewportHandle } from './components/CityViewport';
import { CreateTaskModal } from './components/CreateTaskModal';
import { SignedOutLanding } from './components/SignedOutLanding';
import { TaskDetailModal } from './components/TaskDetailModal';
import { TaskSidebar } from './components/TaskSidebar';
import { getAccessToken, googleSignIn, initAuth, logout } from './services/auth';
import {
  completeGoogleTask,
  createGoogleTask,
  fetchTaskLists,
  fetchTasks,
  TaskApiError,
} from './services/googleTasks';
import { playBuildingRiseSound } from './three/soundEffects';
import { CityPlotTask, GoogleTask, GoogleTaskList } from './types/tasks';
import { mapTasksToCityPlots, recordCompletedDuration } from './utils/taskCityMapper';

export default function App() {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [taskLists, setTaskLists] = useState<GoogleTaskList[]>([]);
  const [selectedListId, setSelectedListId] = useState<string>('');
  const [tasks, setTasks] = useState<GoogleTask[]>([]);
  const [loadingTasks, setLoadingTasks] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  const [activeModalPlot, setActiveModalPlot] = useState<CityPlotTask | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [isCompleting, setIsCompleting] = useState(false);
  const [completeError, setCompleteError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const [muted, setMuted] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const viewportRef = useRef<CityViewportHandle | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 3400);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  const handleUnauthorized = useCallback(() => {
    setToken(null);
    setNeedsAuth(true);
    setAuthNotice('Sua sessão do Google expirou. Entre novamente para sincronizar suas tarefas.');
  }, []);

  const loadTasksForList = useCallback(
    async (accessToken: string, listId: string) => {
      setLoadingTasks(true);
      setApiError(null);
      try {
        const items = await fetchTasks(accessToken, listId);
        setTasks(items);
      } catch (err) {
        if (err instanceof TaskApiError && err.status === 401) {
          handleUnauthorized();
          return;
        }
        setApiError(
          err instanceof Error ? err.message : 'Não foi possível carregar as tarefas.'
        );
      } finally {
        setLoadingTasks(false);
      }
    },
    [handleUnauthorized]
  );

  const loadWorkspaceData = useCallback(
    async (accessToken: string) => {
      setLoadingTasks(true);
      setApiError(null);
      try {
        const lists = await fetchTaskLists(accessToken);
        setTaskLists(lists);
        if (lists.length > 0) {
          const targetId = lists[0].id;
          setSelectedListId(targetId);
          const items = await fetchTasks(accessToken, targetId);
          setTasks(items);
        } else {
          setSelectedListId('');
          setTasks([]);
        }
      } catch (err) {
        if (err instanceof TaskApiError && err.status === 401) {
          handleUnauthorized();
          return;
        }
        setApiError(
          err instanceof Error ? err.message : 'Erro ao conectar com o Google Tasks.'
        );
      } finally {
        setLoadingTasks(false);
      }
    },
    [handleUnauthorized]
  );

  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, accessToken) => {
        setUser(signedInUser);
        setToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
        loadWorkspaceData(accessToken);
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, [loadWorkspaceData]);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      setToken(result.accessToken);
      setUser(result.user);
      setNeedsAuth(false);
      await loadWorkspaceData(result.accessToken);
    } catch (err) {
      console.error('Login failed:', err);
      setAuthNotice(
        'Não foi possível concluir o login com o Google. Permita pop-ups e tente novamente.'
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    setTaskLists([]);
    setTasks([]);
    setSelectedListId('');
    setActiveModalPlot(null);
    setSelectedTaskId(null);
    setNeedsAuth(true);
  };

  const handleSelectList = async (listId: string) => {
    setSelectedListId(listId);
    setSelectedTaskId(null);
    setActiveModalPlot(null);
    const activeToken = token ?? (await getAccessToken());
    if (!activeToken) {
      handleUnauthorized();
      return;
    }
    await loadTasksForList(activeToken, listId);
  };

  const handleRefresh = async () => {
    const activeToken = token ?? (await getAccessToken());
    if (!activeToken) {
      handleUnauthorized();
      return;
    }
    if (selectedListId) {
      await loadTasksForList(activeToken, selectedListId);
    } else {
      await loadWorkspaceData(activeToken);
    }
  };

  const { plots, gridCols, gridRows } = useMemo(() => mapTasksToCityPlots(tasks), [tasks]);

  const handleSelectPlotFromCity = useCallback((plot: CityPlotTask) => {
    setSelectedTaskId(plot.task.id);
    setCompleteError(null);
    setActiveModalPlot(plot);
  }, []);

  const handleFocusPlotFromSidebar = useCallback((plot: CityPlotTask) => {
    setSelectedTaskId(plot.task.id);
    viewportRef.current?.focusPlot(plot);
  }, []);

  const handleRequestCompleteFromSidebar = useCallback((plot: CityPlotTask) => {
    setSelectedTaskId(plot.task.id);
    setCompleteError(null);
    setActiveModalPlot(plot);
    viewportRef.current?.focusPlot(plot);
  }, []);

  const handleConfirmComplete = async (plot: CityPlotTask) => {
    const activeToken = token ?? (await getAccessToken());
    if (!activeToken || !selectedListId) {
      handleUnauthorized();
      return;
    }

    setIsCompleting(true);
    setCompleteError(null);
    try {
      // Persist pending duration so building height remains proportional across reloads
      recordCompletedDuration(plot.task.id, plot.pendingMs);
      const updated = await completeGoogleTask(activeToken, selectedListId, plot.task.id);

      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setActiveModalPlot(null);
      playBuildingRiseSound(muted, plot.buildingTier);
      showToast(
        `${plot.tierLabel} (${plot.buildingFloors} andares) erguido em "${plot.task.title}".`
      );
    } catch (err) {
      if (err instanceof TaskApiError && err.status === 401) {
        setActiveModalPlot(null);
        handleUnauthorized();
        return;
      }
      setCompleteError(
        err instanceof Error ? err.message : 'Erro ao atualizar tarefa no Google Tasks.'
      );
    } finally {
      setIsCompleting(false);
    }
  };

  const handleCreateTask = async (payload: { title: string; notes?: string; due?: string }) => {
    const activeToken = token ?? (await getAccessToken());
    if (!activeToken || !selectedListId) {
      handleUnauthorized();
      return;
    }

    setIsCreating(true);
    setCreateError(null);
    try {
      const created = await createGoogleTask(activeToken, selectedListId, payload);
      setTasks((prev) => [created, ...prev]);
      setCreateOpen(false);
      showToast(`Novo lote reservado para "${created.title}".`);
    } catch (err) {
      if (err instanceof TaskApiError && err.status === 401) {
        setCreateOpen(false);
        handleUnauthorized();
        return;
      }
      setCreateError(
        err instanceof Error ? err.message : 'Erro ao criar tarefa no Google Tasks.'
      );
    } finally {
      setIsCreating(false);
    }
  };

  if (isCheckingAuth) {
    return (
      <div className="min-h-screen w-full bg-[#dbe7f0] flex items-center justify-center">
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-5 shadow-md flex items-center gap-3">
          <RefreshCw className="h-4 w-4 animate-spin text-teal-700" />
          <span className="text-sm font-medium text-slate-700">Verificando sessão...</span>
        </div>
      </div>
    );
  }

  if (needsAuth) {
    return (
      <SignedOutLanding
        onSignIn={handleLogin}
        isSigningIn={isLoggingIn}
        notice={authNotice}
      />
    );
  }

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#dbe7f0]">
      {/* Full-screen 3D Isometric City Viewport */}
      <CityViewport
        ref={viewportRef}
        plots={plots}
        gridCols={gridCols}
        gridRows={gridRows}
        selectedTaskId={selectedTaskId}
        muted={muted}
        onSelectPlot={handleSelectPlotFromCity}
      />

      {/* Discreet Collapsible Task Sidebar */}
      <TaskSidebar
        taskLists={taskLists}
        selectedListId={selectedListId}
        onSelectList={handleSelectList}
        plots={plots}
        selectedTaskId={selectedTaskId}
        loading={loadingTasks}
        userName={user?.displayName ?? user?.email ?? null}
        onRefresh={handleRefresh}
        onFocusPlot={handleFocusPlotFromSidebar}
        onRequestComplete={handleRequestCompleteFromSidebar}
        onOpenCreate={() => {
          setCreateError(null);
          setCreateOpen(true);
        }}
        onLogout={handleLogout}
      />

      {/* Collapsible Bottom Camera Controls */}
      <CameraControlDock
        onRotateLeft={() => viewportRef.current?.rotateBy(-Math.PI / 4)}
        onRotateRight={() => viewportRef.current?.rotateBy(Math.PI / 4)}
        onZoomIn={() => viewportRef.current?.zoomBy(1.25)}
        onZoomOut={() => viewportRef.current?.zoomBy(0.8)}
        onResetView={() => viewportRef.current?.resetView()}
        muted={muted}
        onToggleMute={() => setMuted((prev) => !prev)}
      />

      {/* API Error Banner with inline retry */}
      {apiError && (
        <div className="fixed top-4 right-4 z-30 max-w-sm rounded-xl border border-red-200 bg-white/95 p-3.5 shadow-lg flex items-start gap-2.5">
          <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-slate-900">Falha na sincronização</p>
            <p className="mt-0.5 text-[11px] text-slate-600">{apiError}</p>
            <button
              type="button"
              onClick={handleRefresh}
              className="mt-2 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800"
            >
              Tentar novamente
            </button>
          </div>
        </div>
      )}

      {/* Celebratory / sync toast */}
      {toastMessage && (
        <div className="fixed top-4 right-4 z-30 max-w-sm rounded-xl border border-teal-200 bg-white/95 px-4 py-3 shadow-lg flex items-center gap-2.5">
          <CheckCircle2 className="h-4 w-4 text-teal-700 shrink-0" />
          <p className="text-xs font-medium text-slate-800">{toastMessage}</p>
        </div>
      )}

      {/* Plot Confirmation / Building Inspection Modal */}
      <TaskDetailModal
        plot={activeModalPlot}
        submitting={isCompleting}
        error={completeError}
        onConfirmComplete={handleConfirmComplete}
        onClose={() => {
          if (!isCompleting) setActiveModalPlot(null);
        }}
      />

      {/* Create New Task Modal */}
      <CreateTaskModal
        open={createOpen}
        submitting={isCreating}
        error={createError}
        onCreate={handleCreateTask}
        onClose={() => {
          if (!isCreating) setCreateOpen(false);
        }}
      />
    </main>
  );
}
