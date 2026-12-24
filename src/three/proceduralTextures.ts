import * as THREE from 'three';

export interface BuildingPalette {
  name: string;
  body: string;
  accent: string;
  trim: string;
  windowLit: string;
  windowDark: string;
}

export const BUILDING_PALETTES: BuildingPalette[] = [
  {
    name: 'Calcário & Bronze',
    body: '#e7e0d6',
    accent: '#9a6b4c',
    trim: '#475569',
    windowLit: '#fef3c7',
    windowDark: '#334155',
  },
  {
    name: 'Ardósia & Vidro',
    body: '#cbd5e1',
    accent: '#1e3a5f',
    trim: '#64748b',
    windowLit: '#e0f2fe',
    windowDark: '#1e293b',
  },
  {
    name: 'Terracota Urbana',
    body: '#c87355',
    accent: '#f1e8dc',
    trim: '#3f3f46',
    windowLit: '#fde68a',
    windowDark: '#27272a',
  },
  {
    name: 'Concreto & Cedro',
    body: '#d6d3d1',
    accent: '#b45309',
    trim: '#292524',
    windowLit: '#fef9c3',
    windowDark: '#44403c',
  },
  {
    name: 'Esmeralda & Aço',
    body: '#dbe7e4',
    accent: '#2a6f68',
    trim: '#334155',
    windowLit: '#dcfce7',
    windowDark: '#1e293b',
  },
];

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        if (lines.length === maxLines) {
          break;
        }
      }
      current = word;
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  if (lines.length === maxLines) {
    let last = lines[maxLines - 1];
    while (ctx.measureText(last + '…').width > maxWidth && last.length > 3) {
      last = last.slice(0, -1);
    }
    if (words.join(' ').length > lines.join(' ').length) {
      lines[maxLines - 1] = last.replace(/[.,;:\s]+$/, '') + '…';
    }
  }

  return lines;
}

export function createSignTexture(
  title: string,
  dueLabel: string | null,
  isOverdue: boolean,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Background board
  ctx.fillStyle = isOverdue ? '#1f1720' : '#faf8f4';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle architectural border
  ctx.strokeStyle = isOverdue ? '#ef4444' : '#cbd5e1';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

  // Top header strip
  ctx.fillStyle = isOverdue ? '#dc2626' : '#0f766e';
  ctx.fillRect(16, 16, canvas.width - 32, 46);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const statusText = isOverdue
    ? dueLabel
      ? `ATRASADA · ${dueLabel.toUpperCase()}`
      : 'ATRASADA'
    : dueLabel
      ? `LOTE ATIVO · ${dueLabel.toUpperCase()}`
      : 'LOTE DISPONÍVEL';
  ctx.fillText(statusText, 32, 40);

  // Task title wrapped cleanly up to 2 lines
  ctx.fillStyle = isOverdue ? '#f8fafc' : '#0f172a';
  ctx.font = '700 36px "Plus Jakarta Sans", system-ui, sans-serif';
  const lines = wrapTextLines(ctx, title || 'Sem título', canvas.width - 64, 2);

  if (lines.length === 1) {
    ctx.fillText(lines[0], 32, 138);
  } else {
    ctx.fillText(lines[0], 32, 115);
    ctx.fillText(lines[1], 32, 162);
  }

  // Footer prompt
  ctx.fillStyle = isOverdue ? '#fca5a5' : '#64748b';
  ctx.font = '600 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Clique para concluir & construir', 32, 214);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createBuildingFacadeTexture(
  palette: BuildingPalette,
  floors: number,
  seed: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = palette.body;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const cols = 4;
  const rows = Math.min(20, Math.max(3, floors));
  const padX = 20;
  const padY = 18;
  const gapX = 14;
  const gapY = 12;
  const cellW = (canvas.width - padX * 2 - gapX * (cols - 1)) / cols;
  const cellH = (canvas.height - padY * 2 - gapY * (rows - 1)) / rows;

  for (let r = 0; r < rows; r++) {
    // Horizontal spandrel band every floor
    ctx.fillStyle = 'rgba(15, 23, 42, 0.08)';
    ctx.fillRect(0, padY + r * (cellH + gapY) - gapY * 0.5, canvas.width, 3);

    for (let c = 0; c < cols; c++) {
      const x = padX + c * (cellW + gapX);
      const y = padY + r * (cellH + gapY);
      const hash = ((seed * 31 + r * 17 + c * 13) % 100) / 100;

      // Window frame
      ctx.fillStyle = palette.trim;
      ctx.fillRect(x - 2, y - 2, cellW + 4, cellH + 4);

      // Glass fill (mix of warm lit & reflective sky slate)
      ctx.fillStyle = hash > 0.62 ? palette.windowLit : palette.windowDark;
      ctx.fillRect(x, y, cellW, cellH);

      // Subtle window highlight diagonal
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(x + 2, y + 2, cellW * 0.35, cellH - 4);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

export function createGravelTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#c2b299';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 1600; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    const size = 1 + (i % 3);
    ctx.fillStyle = i % 3 === 0 ? '#a8967a' : i % 2 === 0 ? '#d5c7b0' : '#8f7e65';
    ctx.fillRect(x, y, size, size);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 2);
  return texture;
}

export function createGrassTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#89b078';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 1800; i++) {
    const x = (i * 59) % 256;
    const y = (i * 97) % 256;
    ctx.fillStyle = i % 3 === 0 ? '#79a168' : '#99bf88';
    ctx.fillRect(x, y, 2, 3);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(30, 30);
  return texture;
}

export function createAsphaltTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#3c434d';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 1500; i++) {
    const x = (i * 41) % 256;
    const y = (i * 83) % 256;
    ctx.fillStyle = i % 2 === 0 ? '#47505c' : '#313740';
    ctx.fillRect(x, y, 2, 2);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(14, 14);
  return texture;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(64, 64, 12, 64, 64, 62);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.45)');
  grad.addColorStop(0.65, 'rgba(15, 23, 42, 0.16)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
