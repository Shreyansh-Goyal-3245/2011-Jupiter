import * as THREE from 'three';

export interface ProceduralTextureSet {
  floorColor: THREE.CanvasTexture;
  floorRoughness: THREE.CanvasTexture;
  floorNormal: THREE.CanvasTexture;
  floorAO: THREE.CanvasTexture;
  wallColor: THREE.CanvasTexture;
  wallBump: THREE.CanvasTexture;
  wallNormal: THREE.CanvasTexture;
  wallAO: THREE.CanvasTexture;
  ceilingColor: THREE.CanvasTexture;
  ceilingNormal: THREE.CanvasTexture;
  ceilingAO: THREE.CanvasTexture;
  hazardColor: THREE.CanvasTexture;
  jupiterColor: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  createSectorSignTexture: (code: string, subtitle: string, accentHex?: string) => THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

// Draw a simple normal map (RGB = XYZ normal) from a grayscale height image conceptually.
// Here we paint normals directly: flat = (128,128,255), raised edges = shifted R/G.
function normalFromEdges(ctx: CanvasRenderingContext2D, w: number, h: number, strength = 0.5): void {
  const img = ctx.getImageData(0, 0, w, h);
  const data = img.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const l = (y > 0 ? data[((y - 1) * w + x) * 4] : 128);
      const r = (y < h - 1 ? data[((y + 1) * w + x) * 4] : 128);
      const u = (x > 0 ? data[(y * w + (x - 1)) * 4] : 128);
      const d = (x < w - 1 ? data[(y * w + (x + 1)) * 4] : 128);
      const nx = 128 + ((u - d) / 255) * 127 * strength;
      const ny = 128 + ((l - r) / 255) * 127 * strength;
      data[i] = nx;
      data[i + 1] = ny;
      data[i + 2] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

export function createProceduralTextures(
  maxAnisotropy: number,
  textureScale = 1.0
): ProceduralTextureSet {
  const dynamicTextures: THREE.Texture[] = [];
  const sz = (base: number) => Math.max(64, Math.round(base * textureScale));

  // =========================================================================
  // 1. FLOOR — gritty dark industrial deck grating
  // =========================================================================
  const floorRes = sz(512);
  const fScale = floorRes / 512;
  const [floorCanvas, fCtx] = makeCanvas(floorRes, floorRes);
  fCtx.save();
  fCtx.scale(fScale, fScale);
  fCtx.fillStyle = '#0f141c';
  fCtx.fillRect(0, 0, 512, 512);

  fCtx.strokeStyle = '#06090d';
  fCtx.lineWidth = 7;
  fCtx.strokeRect(5, 5, 246, 246);
  fCtx.strokeRect(261, 5, 246, 246);
  fCtx.strokeRect(5, 261, 246, 246);
  fCtx.strokeRect(261, 261, 246, 246);

  for (let gx = 0; gx < 2; gx++) {
    for (let gy = 0; gy < 2; gy++) {
      const ox = gx * 256 + 24;
      const oy = gy * 256 + 24;
      fCtx.fillStyle = '#090e14';
      for (let i = 0; i < 7; i++) {
        fCtx.fillRect(ox + i * 34, oy, 18, 208);
        fCtx.fillStyle = '#1c2430';
        fCtx.fillRect(ox + i * 34 + 20, oy + 5, 4, 198);
        fCtx.fillStyle = '#090e14';
      }
      fCtx.fillStyle = '#263345';
      [
        [ox - 12, oy - 12],
        [ox + 220, oy - 12],
        [ox - 12, oy + 220],
        [ox + 220, oy + 220],
      ].forEach(([rx, ry]) => {
        fCtx.beginPath();
        fCtx.arc(rx, ry, 5, 0, Math.PI * 2);
        fCtx.fill();
      });
    }
  }

  for (let i = 0; i > -1 && i < 900; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const a = 0.03 + Math.random() * 0.11;
    fCtx.fillStyle = Math.random() > 0.5 ? `rgba(0,0,0,${a})` : `rgba(140,160,190,${a * 0.6})`;
    fCtx.fillRect(x, y, 1 + Math.random() * 5, 1 + Math.random() * 3);
  }

  // Floor edge dirt gradient
  const dirtGrad = fCtx.createRadialGradient(256, 256, 60, 256, 256, 260);
  dirtGrad.addColorStop(0, 'rgba(0,0,0,0)');
  dirtGrad.addColorStop(1, 'rgba(0,0,0,0.35)');
  fCtx.fillStyle = dirtGrad;
  fCtx.fillRect(0, 0, 512, 512);
  fCtx.restore();

  const floorColor = new THREE.CanvasTexture(floorCanvas);
  floorColor.colorSpace = THREE.SRGBColorSpace;
  floorColor.wrapS = THREE.RepeatWrapping;
  floorColor.wrapT = THREE.RepeatWrapping;
  floorColor.repeat.set(40, 40);
  floorColor.anisotropy = maxAnisotropy;

  // Floor roughness — grates shine, plates are dull
  const roughRes = sz(256);
  const rScale = roughRes / 256;
  const [floorRoughCanvas, frCtx] = makeCanvas(roughRes, roughRes);
  frCtx.save();
  frCtx.scale(rScale, rScale);
  frCtx.fillStyle = '#6e6e6e';
  frCtx.fillRect(0, 0, 256, 256);
  frCtx.fillStyle = '#2c2c2c';
  for (let i = 0; i < 7; i++) {
    frCtx.fillRect(14 + i * 35, 14, 14, 228);
  }
  frCtx.restore();

  const floorRoughness = new THREE.CanvasTexture(floorRoughCanvas);
  floorRoughness.wrapS = THREE.RepeatWrapping;
  floorRoughness.wrapT = THREE.RepeatWrapping;
  floorRoughness.repeat.set(40, 40);

  // Floor normal — grating bars raised
  const [floorNormCanvas, fnCtx] = makeCanvas(floorRes, floorRes);
  fnCtx.save();
  fnCtx.scale(fScale, fScale);
  fnCtx.fillStyle = '#8080ff'; // flat normal
  fnCtx.fillRect(0, 0, 512, 512);
  fnCtx.fillStyle = '#a080ff'; // raised bars
  fnCtx.fillRect(5, 5, 246, 6);
  fnCtx.fillRect(5, 245, 246, 6);
  fnCtx.fillRect(5, 5, 6, 246);
  fnCtx.fillRect(245, 5, 6, 246);
  fnCtx.fillRect(261, 5, 246, 6);
  fnCtx.fillRect(261, 245, 246, 6);
  fnCtx.fillRect(261, 5, 6, 246);
  fnCtx.fillRect(506, 5, 6, 246);
  for (let gx = 0; gx < 2; gx++) {
    for (let gy = 0; gy < 2; gy++) {
      const ox = gx * 256 + 24;
      const oy = gy * 256 + 24;
      fnCtx.fillStyle = '#a080ff';
      for (let i = 0; i < 7; i++) {
        fnCtx.fillRect(ox + i * 34, oy, 18, 4);
        fnCtx.fillRect(ox + i * 34, oy + 204, 18, 4);
      }
    }
  }
  fnCtx.restore();
  normalFromEdges(fnCtx, floorRes, floorRes, 0.35);

  const floorNormal = new THREE.CanvasTexture(floorNormCanvas);
  floorNormal.wrapS = THREE.RepeatWrapping;
  floorNormal.wrapT = THREE.RepeatWrapping;
  floorNormal.repeat.set(40, 40);

  // Floor ambient occlusion — dark between grates
  const [floorAOCanvas, faCtx] = makeCanvas(floorRes, floorRes);
  faCtx.save();
  faCtx.scale(fScale, fScale);
  faCtx.fillStyle = '#555555';
  faCtx.fillRect(0, 0, 512, 512);
  faCtx.fillStyle = '#2a2a2a';
  for (let gx = 0; gx < 2; gx++) {
    for (let gy = 0; gy < 2; gy++) {
      const ox = gx * 256 + 24;
      const oy = gy * 256 + 24;
      faCtx.fillRect(ox, oy, 208, 24);
      faCtx.fillRect(ox, oy + 224, 208, 24);
      faCtx.fillRect(ox, oy, 24, 208);
      faCtx.fillRect(ox + 184, oy, 24, 208);
    }
  }
  faCtx.restore();

  const floorAO = new THREE.CanvasTexture(floorAOCanvas);
  floorAO.wrapS = THREE.RepeatWrapping;
  floorAO.wrapT = THREE.RepeatWrapping;
  floorAO.repeat.set(40, 40);

  // =========================================================================
  // 2. WALL — bulkhead panel with rivets & seams
  // =========================================================================
  const wallRes = sz(512);
  const wScale = wallRes / 512;
  const [wallCanvas, wCtx] = makeCanvas(wallRes, wallRes);
  wCtx.save();
  wCtx.scale(wScale, wScale);
  wCtx.fillStyle = '#1a222e';
  wCtx.fillRect(0, 0, 512, 512);

  wCtx.fillStyle = '#10161e';
  wCtx.fillRect(24, 28, 212, 288);
  wCtx.fillRect(276, 28, 212, 288);

  wCtx.strokeStyle = '#2c384a';
  wCtx.lineWidth = 4;
  wCtx.strokeRect(24, 28, 212, 288);
  wCtx.strokeRect(276, 28, 212, 288);

  wCtx.fillStyle = '#0d1218';
  wCtx.fillRect(0, 356, 512, 156);
  wCtx.fillStyle = '#4a3212';
  wCtx.fillRect(0, 352, 512, 14);

  wCtx.fillStyle = '#242c38';
  wCtx.fillRect(248, 0, 18, 512);
  wCtx.fillStyle = 'rgba(170,185,205,0.18)';
  wCtx.font = 'bold 22px monospace';
  wCtx.fillText('J-2011', 40, 64);
  wCtx.fillText('DECK-04', 296, 64);

  // Rivets
  wCtx.fillStyle = '#404f63';
  for (let i = 0; i < 16; i++) {
    const px = 40 + i * 27;
    const py = 320;
    wCtx.beginPath();
    wCtx.arc(px, py, 4, 0, Math.PI * 2);
    wCtx.fill();
  }

  for (let i = 0; i < 55; i++) {
    const sx = Math.random() * 512;
    const sy = Math.random() * 480;
    const grad = wCtx.createLinearGradient(sx, sy, sx, sy + 72);
    grad.addColorStop(0, 'rgba(0,0,0,0.3)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    wCtx.fillStyle = grad;
    wCtx.fillRect(sx, sy, 2 + Math.random() * 4, 60);
  }
  wCtx.restore();

  const wallColor = new THREE.CanvasTexture(wallCanvas);
  wallColor.colorSpace = THREE.SRGBColorSpace;
  wallColor.wrapS = THREE.RepeatWrapping;
  wallColor.wrapT = THREE.RepeatWrapping;
  wallColor.anisotropy = maxAnisotropy;

  const bumpRes = sz(256);
  const bScale = bumpRes / 256;
  const [wallBumpCanvas, wbCtx] = makeCanvas(bumpRes, bumpRes);
  wbCtx.save();
  wbCtx.scale(bScale, bScale);
  wbCtx.fillStyle = '#7f7f7f';
  wbCtx.fillRect(0, 0, 256, 256);
  wbCtx.fillStyle = '#4a4a4a';
  wbCtx.fillRect(12, 14, 106, 144);
  wbCtx.fillRect(138, 14, 106, 144);
  wbCtx.fillStyle = '#b8b8b8';
  wbCtx.fillRect(124, 0, 8, 256);
  wbCtx.restore();

  const wallBump = new THREE.CanvasTexture(wallBumpCanvas);
  wallBump.wrapS = THREE.RepeatWrapping;
  wallBump.wrapT = THREE.RepeatWrapping;

  // Wall normal — panel edges & rivets raised
  const [wallNormCanvas, wnCtx] = makeCanvas(wallRes, wallRes);
  wnCtx.save();
  wnCtx.scale(wScale, wScale);
  wnCtx.fillStyle = '#8080ff';
  wnCtx.fillRect(0, 0, 512, 512);
  wnCtx.fillStyle = '#a080ff';
  wnCtx.fillRect(24, 28, 212, 6);
  wnCtx.fillRect(24, 310, 212, 6);
  wnCtx.fillRect(24, 28, 6, 288);
  wnCtx.fillRect(230, 28, 6, 288);
  wnCtx.fillRect(276, 28, 212, 6);
  wnCtx.fillRect(276, 310, 212, 6);
  wnCtx.fillRect(276, 28, 6, 288);
  wnCtx.fillRect(482, 28, 6, 288);
  // Rivet normals
  wnCtx.fillStyle = '#c0a0ff';
  for (let i = 0; i < 16; i++) {
    const px = 40 + i * 27;
    const py = 320;
    wnCtx.beginPath();
    wnCtx.arc(px, py, 6, 0, Math.PI * 2);
    wnCtx.fill();
  }
  wnCtx.restore();
  normalFromEdges(wnCtx, wallRes, wallRes, 0.45);

  const wallNormal = new THREE.CanvasTexture(wallNormCanvas);
  wallNormal.wrapS = THREE.RepeatWrapping;
  wallNormal.wrapT = THREE.RepeatWrapping;

  // Wall AO — dark seams between panels
  const [wallAOCanvas, waCtx] = makeCanvas(wallRes, wallRes);
  waCtx.save();
  waCtx.scale(wScale, wScale);
  waCtx.fillStyle = '#555555';
  waCtx.fillRect(0, 0, 512, 512);
  waCtx.fillStyle = '#222222';
  waCtx.fillRect(24, 28, 212, 6);
  waCtx.fillRect(24, 310, 212, 6);
  waCtx.fillRect(24, 28, 6, 288);
  waCtx.fillRect(230, 28, 6, 288);
  waCtx.fillRect(276, 28, 212, 6);
  waCtx.fillRect(276, 310, 212, 6);
  waCtx.fillRect(276, 28, 6, 288);
  waCtx.fillRect(482, 28, 6, 288);
  waCtx.restore();

  const wallAO = new THREE.CanvasTexture(wallAOCanvas);
  wallAO.wrapS = THREE.RepeatWrapping;
  wallAO.wrapT = THREE.RepeatWrapping;

  // =========================================================================
  // 3. CEILING — structural ribbing
  // =========================================================================
  const ceilRes = sz(256);
  const cScale = ceilRes / 256;
  const [ceilCanvas, cCtx] = makeCanvas(ceilRes, ceilRes);
  cCtx.save();
  cCtx.scale(cScale, cScale);
  cCtx.fillStyle = '#0b0e14';
  cCtx.fillRect(0, 0, 256, 256);
  cCtx.fillStyle = '#141a24';
  for (let i = 0; i < 5; i++) {
    cCtx.fillRect(0, i * 52 + 8, 256, 40);
  }
  cCtx.fillStyle = '#05070a';
  cCtx.fillRect(112, 0, 32, 256);
  cCtx.restore();

  const ceilingColor = new THREE.CanvasTexture(ceilCanvas);
  ceilingColor.colorSpace = THREE.SRGBColorSpace;
  ceilingColor.wrapS = THREE.RepeatWrapping;
  ceilingColor.wrapT = THREE.RepeatWrapping;
  ceilingColor.repeat.set(40, 40);
  ceilingColor.anisotropy = maxAnisotropy;

  // Ceiling normal — ribs raised
  const [ceilNormCanvas, cnCtx] = makeCanvas(ceilRes, ceilRes);
  cnCtx.save();
  cnCtx.scale(cScale, cScale);
  cnCtx.fillStyle = '#8080ff';
  cnCtx.fillRect(0, 0, 256, 256);
  cnCtx.fillStyle = '#a080ff';
  for (let i = 0; i < 5; i++) {
    cnCtx.fillRect(0, i * 52 + 8, 256, 5);
  }
  cnCtx.restore();
  normalFromEdges(cnCtx, ceilRes, ceilRes, 0.3);

  const ceilingNormal = new THREE.CanvasTexture(ceilNormCanvas);
  ceilingNormal.wrapS = THREE.RepeatWrapping;
  ceilingNormal.wrapT = THREE.RepeatWrapping;
  ceilingNormal.repeat.set(40, 40);

  // Ceiling AO
  const [ceilAOCanvas, caCtx] = makeCanvas(ceilRes, ceilRes);
  caCtx.save();
  caCtx.scale(cScale, cScale);
  caCtx.fillStyle = '#555555';
  caCtx.fillRect(0, 0, 256, 256);
  caCtx.fillStyle = '#222222';
  for (let i = 0; i < 5; i++) {
    caCtx.fillRect(0, i * 52 + 8, 256, 5);
  }
  caCtx.restore();

  const ceilingAO = new THREE.CanvasTexture(ceilAOCanvas);
  ceilingAO.wrapS = THREE.RepeatWrapping;
  ceilingAO.wrapT = THREE.RepeatWrapping;
  ceilingAO.repeat.set(40, 40);

  // =========================================================================
  // 4. HAZARD stripe trim
  // =========================================================================
  const [hazCanvas, hCtx] = makeCanvas(256, 64);
  hCtx.fillStyle = '#14161b';
  hCtx.fillRect(0, 0, 256, 64);
  hCtx.fillStyle = '#b0731a';
  for (let x = -64; x < 320; x += 48) {
    hCtx.beginPath();
    hCtx.moveTo(x, 64);
    hCtx.lineTo(x + 24, 64);
    hCtx.lineTo(x + 56, 0);
    hCtx.lineTo(x + 32, 0);
    hCtx.closePath();
    hCtx.fill();
  }
  const hazardColor = new THREE.CanvasTexture(hazCanvas);
  hazardColor.colorSpace = THREE.SRGBColorSpace;
  hazardColor.wrapS = THREE.RepeatWrapping;
  hazardColor.wrapT = THREE.RepeatWrapping;
  hazardColor.repeat.set(6, 1);

  // =========================================================================
  // 5. Jupiter gas giant
  // =========================================================================
  const jupW = sz(512);
  const jupH = sz(256);
  const [jupCanvas, jCtx] = makeCanvas(jupW, jupH);
  jCtx.save();
  jCtx.scale(jupW / 512, jupH / 256);
  const bandColors = [
    '#4a3225',
    '#8f6a4f',
    '#c2a584',
    '#6f4832',
    '#9e7250',
    '#3d2820',
    '#a58468',
    '#7d4d33',
    '#5b3a29',
  ];
  for (let y = 0; y < 256; y++) {
    const t = y / 256;
    const idx = Math.min(bandColors.length - 1, Math.floor(t * bandColors.length));
    jCtx.fillStyle = bandColors[idx];
    jCtx.fillRect(0, y, 512, 1);
  }
  for (let i = 0; i < 200; i++) {
    jCtx.fillStyle = i % 2 === 0 ? 'rgba(220,190,150,0.14)' : 'rgba(50,28,18,0.16)';
    const bx = Math.random() * 512;
    const by = Math.random() * 256;
    jCtx.beginPath();
    jCtx.ellipse(bx, by, 40 + Math.random() * 70, 3 + Math.random() * 7, 0, 0, Math.PI * 2);
    jCtx.fill();
  }
  jCtx.fillStyle = 'rgba(160, 60, 38, 0.9)';
  jCtx.beginPath();
  jCtx.ellipse(320, 170, 40, 22, -0.1, 0, Math.PI * 2);
  jCtx.fill();
  jCtx.restore();

  const jupiterColor = new THREE.CanvasTexture(jupCanvas);
  jupiterColor.colorSpace = THREE.SRGBColorSpace;

  // =========================================================================
  // 6. Soft radial contact shadow
  // =========================================================================
  const [shCanvas, sCtx] = makeCanvas(128, 128);
  const rad = sCtx.createRadialGradient(64, 64, 3, 64, 64, 60);
  rad.addColorStop(0, 'rgba(0,0,0,0.9)');
  rad.addColorStop(0.5, 'rgba(0,0,0,0.4)');
  rad.addColorStop(1, 'rgba(0,0,0,0)');
  sCtx.fillStyle = rad;
  sCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shCanvas);

  // =========================================================================
  // 7. Sector signage
  // =========================================================================
  const createSectorSignTexture = (
    code: string,
    subtitle: string,
    accentHex = '#94a3b8'
  ): THREE.CanvasTexture => {
    const signW = sz(512);
    const signH = sz(224);
    const [canvas, ctx] = makeCanvas(signW, signH);
    ctx.save();
    ctx.scale(signW / 512, signH / 224);
    ctx.fillStyle = '#10141c';
    ctx.fillRect(0, 0, 512, 224);

    ctx.strokeStyle = '#2a3a4d';
    ctx.lineWidth = 9;
    ctx.strokeRect(10, 10, 492, 204);

    ctx.fillStyle = accentHex;
    ctx.fillRect(18, 18, 14, 188);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '900 112px monospace';
    ctx.textBaseline = 'middle';
    ctx.fillText(code, 50, 98);

    ctx.fillStyle = accentHex;
    ctx.font = 'bold 28px monospace';
    ctx.fillText(subtitle, 52, 180);

    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = 'rgba(8,10,14,0.28)';
      ctx.fillRect(Math.random() * 512, Math.random() * 224, 7 + Math.random() * 30, 3);
    }
    ctx.restore();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(4, maxAnisotropy);
    dynamicTextures.push(tex);
    return tex;
  };

  return {
    floorColor,
    floorRoughness,
    floorNormal,
    floorAO,
    wallColor,
    wallBump,
    wallNormal,
    wallAO,
    ceilingColor,
    ceilingNormal,
    ceilingAO,
    hazardColor,
    jupiterColor,
    contactShadow,
    createSectorSignTexture,
    dispose: () => {
      floorColor.dispose();
      floorRoughness.dispose();
      floorNormal.dispose();
      floorAO.dispose();
      wallColor.dispose();
      wallBump.dispose();
      wallNormal.dispose();
      wallAO.dispose();
      ceilingColor.dispose();
      ceilingNormal.dispose();
      ceilingAO.dispose();
      hazardColor.dispose();
      jupiterColor.dispose();
      contactShadow.dispose();
      for (const dt of dynamicTextures) dt.dispose();
    },
  };
}
