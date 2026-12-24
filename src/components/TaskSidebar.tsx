import React, { useMemo, useState } from 'react';
import {
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  CloudLightning,
  LogOut,
  MapPin,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { CityPlotTask, GoogleTaskList } from '../types/tasks';

export type TaskFilter = 'all' | 'active' | 'overdue' | 'completed';

interface TaskSidebarProps {
  taskLists: GoogleTaskList[];
  selectedListId: string;
  onSelectList: (listId: string) => void;
  plots: CityPlotTask[];
  selectedTaskId: string | null;
  loading: boolean;
  userName: string | null;
  onRefresh: () => void;
  onFocusPlot: (plot: CityPlotTask) => void;
  onRequestComplete: (plot: CityPlotTask) => void;
  onOpenCreate: () => void;
  onLogout: () => void;
}

export const TaskSidebar: React.FC<TaskSidebarProps> = ({
  taskLists,
  selectedListId,
  onSelectList,
  plots,
  selectedTaskId,
  loading,
  userName,
  onRefresh,
  onFocusPlot,
  onRequestComplete,
  onOpenCreate,
  onLogout,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [filter, setFilter] = useState<TaskFilter>('all');

  const counts = useMemo(() => {
    let active = 0;
    let overdue = 0;
    let completed = 0;
    for (const p of plots) {
      if (p.isCompleted) {
        completed++;
      } else {
        active++;
        if (p.isOverdue) overdue++;
      }
    }
    return { total: plots.length, active, overdue, completed };
  }, [plots]);

  const filteredPlots = useMemo(() => {
    if (filter === 'active') return plots.filter((p) => !p.isCompleted);
    if (filter === 'overdue') return plots.filter((p) => !p.isCompleted && p.isOverdue);
    if (filter === 'completed') return plots.filter((p) => p.isCompleted);
    return plots;
  }, [plots, filter]);

  if (collapsed) {
    return (
      <div className="fixed top-4 left-4 z-20 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white/95 px-3.5 py-2.5 text-xs font-semibold text-slate-800 shadow-md hover:bg-white transition-colors whitespace-nowrap shrink-0"
          title="Abrir painel de tarefas"
        >
          <ChevronRight className="h-4 w-4 text-teal-700" />
          <span className="font-display text-sm font-bold text-slate-900">Taskopolis 3D</span>
          <span className="text-slate-400">·</span>
          <span className="font-mono-tabular text-slate-600">{counts.active} ativas</span>
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label="Painel de tarefas da cidade"
      className="fixed top-4 left-4 bottom-20 z-20 w-[296px] max-w-[calc(100vw-2rem)] flex flex-col rounded-2xl border border-slate-200 bg-white/95 shadow-lg overflow-hidden"
    >
      {/* Header */}
      <div className="px-4 pt-3.5 pb-3 border-b border-slate-100">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="font-display text-base font-bold text-slate-900 truncate">
              Taskopolis 3D
            </h1>
            {userName && (
              <p className="text-[11px] text-slate-500 truncate">{userName}</p>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              title="Sincronizar com Google Tasks"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onLogout}
              title="Sair da conta Google"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-red-600 transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              title="Recolher painel lateral"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Task list selector + New task button */}
        <div className="mt-2.5 flex items-center gap-2">
          <select
            aria-label="Selecionar lista do Google Tasks"
            value={selectedListId}
            onChange={(e) => onSelectList(e.target.value)}
            className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-teal-600"
          >
            {taskLists.map((list) => (
              <option key={list.id} value={list.id}>
                {list.title}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onOpenCreate}
            className="flex items-center gap-1 rounded-lg bg-teal-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Nova</span>
          </button>
        </div>

        {/* Clean unboxed city summary */}
        <div className="mt-2.5 flex items-center gap-1.5 text-[11px] text-slate-600 font-mono-tabular">
          <span>{counts.active} lotes</span>
          <span aria-hidden="true">·</span>
          <span className={counts.overdue > 0 ? 'text-red-600 font-semibold' : ''}>
            {counts.overdue} atrasadas
          </span>
          <span aria-hidden="true">·</span>
          <span className="text-teal-700 font-semibold">{counts.completed} prédios</span>
        </div>
      </div>

      {/* Filter tabs */}
      <div className="px-3 py-2 border-b border-slate-100 bg-slate-50/80">
        <div className="grid grid-cols-4 gap-1 rounded-lg bg-slate-200/70 p-0.5">
          {(
            [
              ['all', 'Todas'],
              ['active', 'Lotes'],
              ['overdue', 'Tempestade'],
              ['completed', 'Prédios'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`rounded-md px-1.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap truncate ${
                filter === key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable task rows */}
      <div className="flex-1 overflow-y-auto slim-scroll p-2 space-y-1">
        {loading && plots.length === 0 ? (
          <div className="space-y-2 p-2">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-12 rounded-lg bg-slate-100" />
            ))}
          </div>
        ) : filteredPlots.length === 0 ? (
          <div className="py-10 px-4 text-center">
            <p className="text-xs font-medium text-slate-700">Nenhuma tarefa nesta visão</p>
            <p className="mt-1 text-[11px] text-slate-500">
              {plots.length === 0
                ? 'Adicione uma tarefa para criar o primeiro lote da cidade.'
                : 'Altere o filtro acima para ver outros lotes ou edifícios.'}
            </p>
          </div>
        ) : (
          filteredPlots.map((plot) => {
            const isSelected = selectedTaskId === plot.task.id;
            return (
              <div
                key={plot.task.id}
                onClick={() => onFocusPlot(plot)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onFocusPlot(plot);
                  }
                }}
                className={`group flex items-start gap-2.5 rounded-xl px-2.5 py-2 cursor-pointer border transition-colors ${
                  isSelected
                    ? 'bg-teal-50/90 border-teal-200'
                    : 'bg-white border-transparent hover:bg-slate-50 hover:border-slate-200'
                }`}
              >
                {/* Status icon */}
                <div className="mt-0.5 shrink-0">
                  {plot.isCompleted ? (
                    <Building2 className="h-4 w-4 text-teal-700" />
                  ) : plot.isOverdue ? (
                    <CloudLightning className="h-4 w-4 text-red-600" />
                  ) : (
                    <MapPin className="h-4 w-4 text-amber-600" />
                  )}
                </div>

                {/* Title & metadata */}
                <div className="min-w-0 flex-1">
                  <p
                    className={`text-xs font-medium leading-snug line-clamp-2 ${
                      plot.isCompleted ? 'text-slate-600' : 'text-slate-900'
                    }`}
                  >
                    {plot.task.title}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500 flex items-center gap-1 flex-wrap">
                    {plot.isCompleted ? (
                      <span className="font-mono-tabular">
                        {plot.buildingFloors} andares · {plot.pendingLabel}
                      </span>
                    ) : plot.isOverdue ? (
                      <span className="text-red-600 font-medium">
                        Vencida {plot.dueLabel ? `(${plot.dueLabel})` : ''} · {plot.pendingLabel}
                      </span>
                    ) : (
                      <span>
                        {plot.dueLabel ? `Prazo ${plot.dueLabel} · ` : ''}
                        {plot.pendingLabel}
                      </span>
                    )}
                  </p>
                </div>

                {/* Quick complete button for active tasks */}
                {!plot.isCompleted && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRequestComplete(plot);
                    }}
                    title="Concluir tarefa e construir edifício"
                    className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:border-teal-600 hover:bg-teal-700 hover:text-white transition-colors"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};
