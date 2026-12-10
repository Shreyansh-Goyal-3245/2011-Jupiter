import * as THREE from 'three';

export interface ProceduralTextureSet {
  floorColor: THREE.CanvasTexture;
  floorRoughness: THREE.CanvasTexture;
  wallColor: THREE.CanvasTexture;
  wallBump: THREE.CanvasTexture;
  ceilingColor: THREE.CanvasTexture;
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

export function createProceduralTextures(
  maxAnisotropy: number,
  textureScale = 1.0
): ProceduralTextureSet {
  const dynamicTextures: THREE.Texture[] = [];
  const sz = (base: number) => Math.max(64, Math.round(base * textureScale));

  // 1. Gritty dark industrial deck grating floor (scaled per preset)
  const floorRes = sz(512);
  const fScale = floorRes / 512;
  const [floorCanvas, fCtx] = makeCanvas(floorRes, floorRes);
  fCtx.save();
  fCtx.scale(fScale, fScale);
  fCtx.fillStyle = '#141922';
  fCtx.fillRect(0, 0, 512, 512);

  fCtx.strokeStyle = '#090d12';
  fCtx.lineWidth = 6;
  fCtx.strokeRect(4, 4, 248, 248);
  fCtx.strokeRect(260, 4, 248, 248);
  fCtx.strokeRect(4, 260, 248, 248);
  fCtx.strokeRect(260, 260, 248, 248);

  for (let gx = 0; gx < 2; gx++) {
    for (let gy = 0; gy < 2; gy++) {
      const ox = gx * 256 + 22;
      const oy = gy * 256 + 22;
      fCtx.fillStyle = '#0b0f15';
      for (let i = 0; i < 6; i++) {
        fCtx.fillRect(ox + i * 35, oy, 20, 212);
        fCtx.fillStyle = '#202937';
        fCtx.fillRect(ox + i * 35 + 21, oy + 4, 5, 204);
        fCtx.fillStyle = '#0b0f15';
      }
      fCtx.fillStyle = '#334155';
      [
        [ox - 10, oy - 10],
        [ox + 218, oy - 10],
        [ox - 10, oy + 218],
        [ox + 218, oy + 218],
      ].forEach(([rx, ry]) => {
        fCtx.beginPath();
        fCtx.arc(rx, ry, 4, 0, Math.PI * 2);
        fCtx.fill();
      });
    }
  }

  for (let i = 0; i < 650; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const a = 0.04 + Math.random() * 0.09;
    fCtx.fillStyle = Math.random() > 0.5 ? `rgba(0,0,0,${a})` : `rgba(155,175,205,${a * 0.65})`;
    fCtx.fillRect(x, y, 2 + Math.random() * 6, 2 + Math.random() * 3);
  }
  fCtx.restore();

  const floorColor = new THREE.CanvasTexture(floorCanvas);
  floorColor.colorSpace = THREE.SRGBColorSpace;
  floorColor.wrapS = THREE.RepeatWrapping;
  floorColor.wrapT = THREE.RepeatWrapping;
  floorColor.repeat.set(34, 34);
  floorColor.anisotropy = maxAnisotropy;

  // Floor roughness map
  const roughRes = sz(256);
  const rScale = roughRes / 256;
  const [floorRoughCanvas, frCtx] = makeCanvas(roughRes, roughRes);
  frCtx.save();
  frCtx.scale(rScale, rScale);
  frCtx.fillStyle = '#7e7e7e';
  frCtx.fillRect(0, 0, 256, 256);
  frCtx.fillStyle = '#3c3c3c';
  for (let i = 0; i < 6; i++) {
    frCtx.fillRect(14 + i * 38, 14, 16, 228);
  }
  for (let i = 0; i < 18; i++) {
    frCtx.fillStyle = i % 2 === 0 ? 'rgba(40,40,40,0.35)' : 'rgba(170,170,170,0.25)';
    frCtx.beginPath();
    frCtx.ellipse(
      Math.random() * 256,
      Math.random() * 256,
      14 + Math.random() * 28,
      10 + Math.random() * 20,
      Math.random() * Math.PI,
      0,
      Math.PI * 2
    );
    frCtx.fill();
  }
  frCtx.restore();

  const floorRoughness = new THREE.CanvasTexture(floorRoughCanvas);
  floorRoughness.wrapS = THREE.RepeatWrapping;
  floorRoughness.wrapT = THREE.RepeatWrapping;
  floorRoughness.repeat.set(34, 34);

  // 2. Bulkhead wall panel texture (color + bump)
  const wallRes = sz(512);
  const wScale = wallRes / 512;
  const [wallCanvas, wCtx] = makeCanvas(wallRes, wallRes);
  wCtx.save();
  wCtx.scale(wScale, wScale);
  wCtx.fillStyle = '#1e2530';
  wCtx.fillRect(0, 0, 512, 512);

  wCtx.fillStyle = '#151b24';
  wCtx.fillRect(22, 26, 214, 290);
  wCtx.fillRect(276, 26, 214, 290);

  wCtx.strokeStyle = '#303b4d';
  wCtx.lineWidth = 3;
  wCtx.strokeRect(22, 26, 214, 290);
  wCtx.strokeRect(276, 26, 214, 290);

  wCtx.fillStyle = '#10141c';
  wCtx.fillRect(0, 340, 512, 172);
  wCtx.fillStyle = '#523b16';
  wCtx.fillRect(0, 336, 512, 12);

  wCtx.fillStyle = '#293241';
  wCtx.fillRect(246, 0, 20, 512);
  wCtx.fillStyle = 'rgba(186, 202, 224, 0.2)';
  wCtx.font = 'bold 20px monospace';
  wCtx.fillText('J-2011', 38, 62);
  wCtx.fillText('DECK-04', 292, 62);

  for (let i = 0; i < 45; i++) {
    const sx = Math.random() * 512;
    const sy = Math.random() * 480;
    const grad = wCtx.createLinearGradient(sx, sy, sx, sy + 64);
    grad.addColorStop(0, 'rgba(0,0,0,0.28)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    wCtx.fillStyle = grad;
    wCtx.fillRect(sx, sy, 3 + Math.random() * 5, 56);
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
  wbCtx.fillStyle = '#808080';
  wbCtx.fillRect(0, 0, 256, 256);
  wbCtx.fillStyle = '#525252';
  wbCtx.fillRect(11, 13, 107, 145);
  wbCtx.fillRect(138, 13, 107, 145);
  wbCtx.fillStyle = '#b8b8b8';
  wbCtx.fillRect(123, 0, 10, 256);
  wbCtx.restore();

  const wallBump = new THREE.CanvasTexture(wallBumpCanvas);
  wallBump.wrapS = THREE.RepeatWrapping;
  wallBump.wrapT = THREE.RepeatWrapping;

  // 3. Ceiling structural ribbing
  const ceilRes = sz(256);
  const cScale = ceilRes / 256;
  const [ceilCanvas, cCtx] = makeCanvas(ceilRes, ceilRes);
  cCtx.save();
  cCtx.scale(cScale, cScale);
  cCtx.fillStyle = '#0c1016';
  cCtx.fillRect(0, 0, 256, 256);
  cCtx.fillStyle = '#161c26';
  for (let i = 0; i < 4; i++) {
    cCtx.fillRect(0, i * 64 + 8, 256, 44);
  }
  cCtx.fillStyle = '#070a0e';
  cCtx.fillRect(112, 0, 32, 256);
  cCtx.restore();

  const ceilingColor = new THREE.CanvasTexture(ceilCanvas);
  ceilingColor.colorSpace = THREE.SRGBColorSpace;
  ceilingColor.wrapS = THREE.RepeatWrapping;
  ceilingColor.wrapT = THREE.RepeatWrapping;
  ceilingColor.repeat.set(32, 32);
  ceilingColor.anisotropy = maxAnisotropy;

  // 4. Hazard stripe trim
  const [hazCanvas, hCtx] = makeCanvas(256, 64);
  hCtx.fillStyle = '#181a1f';
  hCtx.fillRect(0, 0, 256, 64);
  hCtx.fillStyle = '#c58b1f';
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
  hazardColor.repeat.set(4, 1);

  // 5. Jupiter gas giant texture
  const jupW = sz(512);
  const jupH = sz(256);
  const [jupCanvas, jCtx] = makeCanvas(jupW, jupH);
  jCtx.save();
  jCtx.scale(jupW / 512, jupH / 256);
  const bandColors = [
    '#5e4332',
    '#b58d6b',
    '#d9c1a3',
    '#8f6043',
    '#c8a17e',
    '#4d3629',
    '#cbb195',
    '#9d6240',
    '#73523d',
  ];
  for (let y = 0; y < 256; y++) {
    const t = y / 256;
    const idx = Math.min(bandColors.length - 1, Math.floor(t * bandColors.length));
    jCtx.fillStyle = bandColors[idx];
    jCtx.fillRect(0, y, 512, 1);
  }
  for (let i = 0; i < 160; i++) {
    jCtx.fillStyle = i % 2 === 0 ? 'rgba(235,205,170,0.16)' : 'rgba(60,35,22,0.18)';
    const bx = Math.random() * 512;
    const by = Math.random() * 256;
    jCtx.beginPath();
    jCtx.ellipse(bx, by, 35 + Math.random() * 65, 3 + Math.random() * 6, 0, 0, Math.PI * 2);
    jCtx.fill();
  }
  jCtx.fillStyle = 'rgba(175, 68, 42, 0.85)';
  jCtx.beginPath();
  jCtx.ellipse(310, 162, 34, 18, -0.08, 0, Math.PI * 2);
  jCtx.fill();
  jCtx.restore();

  const jupiterColor = new THREE.CanvasTexture(jupCanvas);
  jupiterColor.colorSpace = THREE.SRGBColorSpace;

  // 6. Soft radial contact shadow
  const [shCanvas, sCtx] = makeCanvas(128, 128);
  const rad = sCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
  rad.addColorStop(0, 'rgba(0,0,0,0.85)');
  rad.addColorStop(0.55, 'rgba(0,0,0,0.35)');
  rad.addColorStop(1, 'rgba(0,0,0,0)');
  sCtx.fillStyle = rad;
  sCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shCanvas);

  // 7. Industrial stencil bulkhead signage (A-1, A-2, B-1, B-2, etc.) matching visual reference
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
    ctx.fillStyle = '#131820';
    ctx.fillRect(0, 0, 512, 224);

    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 496, 208);

    ctx.fillStyle = accentHex;
    ctx.fillRect(16, 16, 14, 192);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '900 108px monospace';
    ctx.textBaseline = 'middle';
    ctx.fillText(code, 48, 96);

    ctx.fillStyle = accentHex;
    ctx.font = 'bold 26px monospace';
    ctx.fillText(subtitle, 50, 176);

    for (let i = 0; i < 36; i++) {
      ctx.fillStyle = 'rgba(10,12,16,0.26)';
      ctx.fillRect(Math.random() * 512, Math.random() * 224, 6 + Math.random() * 28, 3);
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
    wallColor,
    wallBump,
    ceilingColor,
    hazardColor,
    jupiterColor,
    contactShadow,
    createSectorSignTexture,
    dispose: () => {
      floorColor.dispose();
      floorRoughness.dispose();
      wallColor.dispose();
      wallBump.dispose();
      ceilingColor.dispose();
      hazardColor.dispose();
      jupiterColor.dispose();
      contactShadow.dispose();
      for (const dt of dynamicTextures) dt.dispose();
    },
  };
}
