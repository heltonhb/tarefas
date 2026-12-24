import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Compass,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

interface CameraControlDockProps {
  onRotateLeft: () => void;
  onRotateRight: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetView: () => void;
  muted: boolean;
  onToggleMute: () => void;
}

export const CameraControlDock: React.FC<CameraControlDockProps> = ({
  onRotateLeft,
  onRotateRight,
  onZoomIn,
  onZoomOut,
  onResetView,
  muted,
  onToggleMute,
}) => {
  const [hidden, setHidden] = useState(false);

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center">
      {/* Collapse / Expand tab */}
      <button
        type="button"
        onClick={() => setHidden((prev) => !prev)}
        className="mb-1.5 flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white/95 px-3 py-1 text-[11px] font-medium text-slate-700 shadow-sm hover:bg-white transition-colors whitespace-nowrap shrink-0"
      >
        {hidden ? (
          <>
            <ChevronUp className="h-3.5 w-3.5" />
            <span>Controles da Câmera</span>
          </>
        ) : (
          <>
            <ChevronDown className="h-3.5 w-3.5" />
            <span>Ocultar Controles</span>
          </>
        )}
      </button>

      {!hidden && (
        <div className="flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white/95 px-2.5 py-2 shadow-lg">
          <button
            type="button"
            onClick={onRotateLeft}
            title="Girar cidade para a esquerda (-45°)"
            className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-4 w-4" />
            <span className="hidden sm:inline">Girar Esq.</span>
          </button>

          <button
            type="button"
            onClick={onRotateRight}
            title="Girar cidade para a direita (+45°)"
            className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCw className="h-4 w-4" />
            <span className="hidden sm:inline">Girar Dir.</span>
          </button>

          <div className="h-5 w-px bg-slate-200 mx-0.5" aria-hidden="true" />

          <button
            type="button"
            onClick={onZoomIn}
            title="Aproximar visão"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors shrink-0"
          >
            <ZoomIn className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onZoomOut}
            title="Afastar visão"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors shrink-0"
          >
            <ZoomOut className="h-4 w-4" />
          </button>

          <div className="h-5 w-px bg-slate-200 mx-0.5" aria-hidden="true" />

          <button
            type="button"
            onClick={onResetView}
            title="Restaurar vista isométrica inicial"
            className="flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            <Compass className="h-4 w-4 text-teal-700" />
            <span className="hidden sm:inline">Isométrica</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            title={muted ? 'Ativar som de construção' : 'Silenciar som'}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors shrink-0"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>
      )}
    </div>
  );
};
