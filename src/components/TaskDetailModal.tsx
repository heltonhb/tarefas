import React from 'react';
import { Building2, CheckCircle2, Clock, CloudLightning, MapPin, X } from 'lucide-react';
import { CityPlotTask } from '../types/tasks';

interface TaskDetailModalProps {
  plot: CityPlotTask | null;
  submitting: boolean;
  error: string | null;
  onConfirmComplete: (plot: CityPlotTask) => void;
  onClose: () => void;
}

export const TaskDetailModal: React.FC<TaskDetailModalProps> = ({
  plot,
  submitting,
  error,
  onConfirmComplete,
  onClose,
}) => {
  if (!plot) return null;

  const { task } = plot;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/45 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl text-slate-900"
      >
        {/* Top bar */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2 text-xs font-semibold">
            {plot.isCompleted ? (
              <>
                <Building2 className="h-4 w-4 text-teal-700" />
                <span className="text-teal-700">Edifício Construído</span>
              </>
            ) : plot.isOverdue ? (
              <>
                <CloudLightning className="h-4 w-4 text-red-600" />
                <span className="text-red-600">Tarefa com Prazo Vencido</span>
              </>
            ) : (
              <>
                <MapPin className="h-4 w-4 text-amber-600" />
                <span className="text-amber-700">Lote Ativo na Cidade</span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Title & Notes */}
        <h2
          id="task-modal-title"
          className="mt-3 font-display text-xl font-bold text-slate-900 leading-snug"
        >
          {task.title}
        </h2>

        {task.notes && (
          <p className="mt-2 text-sm text-slate-600 leading-relaxed whitespace-pre-line">
            {task.notes}
          </p>
        )}

        {/* Metrics strip */}
        <div className="mt-5 grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
          <div>
            <p className="text-[11px] font-medium text-slate-500">Tempo pendente</p>
            <p className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold text-slate-900 font-mono-tabular">
              <Clock className="h-3.5 w-3.5 text-slate-500" />
              <span>{plot.pendingLabel}</span>
            </p>
          </div>

          <div>
            <p className="text-[11px] font-medium text-slate-500">
              {plot.isCompleted ? 'Edifício erguido' : 'Edifício previsto'}
            </p>
            <p className="mt-0.5 text-sm font-semibold text-teal-700 font-mono-tabular">
              {plot.buildingFloors} andares ({plot.buildingHeight.toFixed(1)}m)
            </p>
          </div>

          {plot.dueLabel && (
            <div className="col-span-2 pt-2 border-t border-slate-200 flex items-center justify-between text-xs">
              <span className="text-slate-500">Data de entrega</span>
              <span className={plot.isOverdue ? 'font-semibold text-red-600' : 'font-medium text-slate-800'}>
                {plot.dueLabel} {plot.isOverdue ? '(Vencida)' : ''}
              </span>
            </div>
          )}
        </div>

        {/* Explicit Google Tasks confirmation copy for active tasks */}
        {!plot.isCompleted && (
          <p className="mt-4 text-xs text-slate-600 leading-relaxed">
            Ao confirmar, esta tarefa será marcada como <strong>concluída</strong> no seu Google
            Tasks e um edifício de <strong>{plot.buildingFloors} andares</strong> ({plot.tierLabel})
            será construído neste lote.
          </p>
        )}

        {error && (
          <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </p>
        )}

        {/* Actions */}
        <div className="mt-5 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            {plot.isCompleted ? 'Fechar' : 'Cancelar'}
          </button>

          {!plot.isCompleted && (
            <button
              type="button"
              onClick={() => onConfirmComplete(plot)}
              disabled={submitting}
              className="flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>{submitting ? 'Sincronizando...' : 'Concluir tarefa e construir'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
