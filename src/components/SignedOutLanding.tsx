import React from 'react';
import { Building2, CloudLightning, MapPin } from 'lucide-react';

interface SignedOutLandingProps {
  onSignIn: () => void;
  isSigningIn: boolean;
  notice: string | null;
}

export const SignedOutLanding: React.FC<SignedOutLandingProps> = ({
  onSignIn,
  isSigningIn,
  notice,
}) => {
  return (
    <div className="min-h-screen w-full bg-[#dbe7f0] text-slate-900 flex items-center justify-center p-6">
      <div className="w-full max-w-4xl bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden grid grid-cols-1 md:grid-cols-12">
        {/* Left: Architectural Illustration & Proposition */}
        <div className="md:col-span-7 p-8 md:p-10 flex flex-col justify-between bg-slate-50 border-b md:border-b-0 md:border-r border-slate-200">
          <div>
            <p className="text-xs font-semibold tracking-wider text-teal-700 uppercase">
              Taskopolis 3D
            </p>
            <h1 className="mt-3 font-display text-3xl md:text-4xl font-bold tracking-tight text-slate-900 text-balance">
              Transforme seu Google Tasks em uma cidade 3D viva.
            </h1>
            <p className="mt-4 text-sm md:text-base text-slate-600 leading-relaxed">
              Conecte sua conta do Google para visualizar cada tarefa pendente como um terreno
              sinalizado, identificar prazos vencidos sob nuvens de tempestade e erguer edifícios
              proporcionais ao tempo de espera ao concluir suas entregas.
            </p>
          </div>

          <div className="mt-8 space-y-4">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700 border border-teal-100">
                <MapPin className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900">Lotes sinalizados por tarefa</p>
                <p className="text-xs text-slate-600">
                  Cada tarefa ativa ocupa um lote urbano com placa exibindo seu título e prazo.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-700 border border-amber-100">
                <CloudLightning className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900">Tempestades em prazos vencidos</p>
                <p className="text-xs text-slate-600">
                  Nuvens carregadas com chuva e raios destacam entregas atrasadas na cidade.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 border border-slate-200">
                <Building2 className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900">Edifícios proporcionais</p>
                <p className="text-xs text-slate-600">
                  Quanto mais tempo uma tarefa aguardou, mais alto surge o prédio ao concluí-la.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Google Connect Card */}
        <div className="md:col-span-5 p-8 md:p-10 flex flex-col justify-center bg-white">
          <div className="mb-6">
            <svg
              viewBox="0 0 180 120"
              className="w-36 h-24 mx-auto"
              aria-hidden="true"
            >
              {/* Isometric base */}
              <polygon points="90,104 20,70 90,36 160,70" fill="#cbd5e1" />
              <polygon points="90,104 20,70 20,78 90,112" fill="#94a3b8" />
              <polygon points="90,104 160,70 160,78 90,112" fill="#64748b" />
              {/* Left small plot */}
              <polygon points="56,74 36,64 56,54 76,64" fill="#d6cab8" />
              <rect x="54" y="45" width="4" height="16" fill="#334155" />
              <rect x="44" y="38" width="24" height="12" rx="2" fill="#0f766e" />
              {/* Right tall isometric building */}
              <polygon points="104,78 104,24 128,12 128,66" fill="#e2e8f0" />
              <polygon points="104,78 80,66 80,12 104,24" fill="#94a3b8" />
              <polygon points="104,24 80,12 104,0 128,12" fill="#f8fafc" />
              {/* Windows */}
              <rect x="110" y="30" width="5" height="7" fill="#fef3c7" />
              <rect x="118" y="26" width="5" height="7" fill="#334155" />
              <rect x="110" y="43" width="5" height="7" fill="#334155" />
              <rect x="118" y="39" width="5" height="7" fill="#fef3c7" />
            </svg>
          </div>

          <h2 className="font-display text-xl font-bold text-slate-900 text-center">
            Conectar ao Google Tasks
          </h2>
          <p className="mt-2 text-xs text-slate-600 text-center leading-relaxed">
            Acessa suas listas e permite marcar tarefas como concluídas diretamente pela cidade 3D.
          </p>

          <div className="mt-6 flex justify-center">
            <button
              type="button"
              onClick={onSignIn}
              disabled={isSigningIn}
              className="gsi-material-button w-full"
            >
              <div className="gsi-material-button-content-wrapper">
                <div className="gsi-material-button-icon">
                  <svg
                    version="1.1"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    style={{ display: 'block' }}
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                    <path fill="none" d="M0 0h48v48H0z" />
                  </svg>
                </div>
                <span className="gsi-material-button-contents">
                  {isSigningIn ? 'Conectando...' : 'Entrar com o Google'}
                </span>
              </div>
            </button>
          </div>

          {notice && (
            <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 text-center">
              {notice}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
