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
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. Sci-fi deck grating floor (color + roughness)
  const [floorCanvas, fCtx] = makeCanvas(512, 512);
  fCtx.fillStyle = '#181e27';
  fCtx.fillRect(0, 0, 512, 512);

  // Subtle brushed metal plate grid
  fCtx.strokeStyle = '#0c1016';
  fCtx.lineWidth = 6;
  fCtx.strokeRect(4, 4, 248, 248);
  fCtx.strokeRect(260, 4, 248, 248);
  fCtx.strokeRect(4, 260, 248, 248);
  fCtx.strokeRect(260, 260, 248, 248);

  // Inner grating slats
  fCtx.fillStyle = '#10151c';
  for (let gx = 0; gx < 2; gx++) {
    for (let gy = 0; gy < 2; gy++) {
      const ox = gx * 256 + 24;
      const oy = gy * 256 + 24;
      for (let i = 0; i < 6; i++) {
        fCtx.fillRect(ox + i * 34, oy, 20, 208);
      }
      // Corner rivets
      fCtx.fillStyle = '#2b3544';
      [
        [ox - 10, oy - 10],
        [ox + 214, oy - 10],
        [ox - 10, oy + 214],
        [ox + 214, oy + 214],
      ].forEach(([rx, ry]) => {
        fCtx.beginPath();
        fCtx.arc(rx, ry, 4, 0, Math.PI * 2);
        fCtx.fill();
      });
      fCtx.fillStyle = '#10151c';
    }
  }

  // Scuff & grime speckles
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const a = 0.04 + Math.random() * 0.08;
    fCtx.fillStyle = Math.random() > 0.5 ? `rgba(0,0,0,${a})` : `rgba(140,165,195,${a * 0.6})`;
    fCtx.fillRect(x, y, 2 + Math.random() * 5, 2 + Math.random() * 3);
  }

  const floorColor = new THREE.CanvasTexture(floorCanvas);
  floorColor.colorSpace = THREE.SRGBColorSpace;
  floorColor.wrapS = THREE.RepeatWrapping;
  floorColor.wrapT = THREE.RepeatWrapping;
  floorColor.repeat.set(24, 24);
  floorColor.anisotropy = maxAnisotropy;

  // Floor roughness map (linear)
  const [floorRoughCanvas, frCtx] = makeCanvas(256, 256);
  frCtx.fillStyle = '#9a9a9a';
  frCtx.fillRect(0, 0, 256, 256);
  frCtx.fillStyle = '#5a5a5a';
  for (let i = 0; i < 6; i++) {
    frCtx.fillRect(14 + i * 38, 14, 16, 228);
  }
  const floorRoughness = new THREE.CanvasTexture(floorRoughCanvas);
  floorRoughness.wrapS = THREE.RepeatWrapping;
  floorRoughness.wrapT = THREE.RepeatWrapping;
  floorRoughness.repeat.set(24, 24);

  // 2. Bulkhead wall panel texture (color + bump)
  const [wallCanvas, wCtx] = makeCanvas(512, 512);
  wCtx.fillStyle = '#202733';
  wCtx.fillRect(0, 0, 512, 512);

  // Upper & lower recessed panels
  wCtx.fillStyle = '#181e28';
  wCtx.fillRect(22, 26, 214, 290);
  wCtx.fillRect(276, 26, 214, 290);

  // Panel bevel highlights
  wCtx.strokeStyle = '#2d3748';
  wCtx.lineWidth = 3;
  wCtx.strokeRect(22, 26, 214, 290);
  wCtx.strokeRect(276, 26, 214, 290);

  // Lower kickplate + caution stripe
  wCtx.fillStyle = '#131720';
  wCtx.fillRect(0, 340, 512, 172);
  wCtx.fillStyle = '#473618';
  wCtx.fillRect(0, 336, 512, 12);

  // Vertical cable conduit & stencil markings
  wCtx.fillStyle = '#2b3340';
  wCtx.fillRect(246, 0, 20, 512);
  wCtx.fillStyle = 'rgba(180, 198, 220, 0.18)';
  wCtx.font = 'bold 20px monospace';
  wCtx.fillText('J-2011', 38, 62);
  wCtx.fillText('SEC-04', 292, 62);

  // Weathering streaks
  for (let i = 0; i < 45; i++) {
    const sx = Math.random() * 512;
    const sy = Math.random() * 480;
    const grad = wCtx.createLinearGradient(sx, sy, sx, sy + 60);
    grad.addColorStop(0, 'rgba(0,0,0,0.22)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    wCtx.fillStyle = grad;
    wCtx.fillRect(sx, sy, 3 + Math.random() * 5, 50);
  }

  const wallColor = new THREE.CanvasTexture(wallCanvas);
  wallColor.colorSpace = THREE.SRGBColorSpace;
  wallColor.wrapS = THREE.RepeatWrapping;
  wallColor.wrapT = THREE.RepeatWrapping;
  wallColor.anisotropy = maxAnisotropy;

  const [wallBumpCanvas, wbCtx] = makeCanvas(256, 256);
  wbCtx.fillStyle = '#808080';
  wbCtx.fillRect(0, 0, 256, 256);
  wbCtx.fillStyle = '#555555';
  wbCtx.fillRect(11, 13, 107, 145);
  wbCtx.fillRect(138, 13, 107, 145);
  wbCtx.fillStyle = '#b5b5b5';
  wbCtx.fillRect(123, 0, 10, 256);
  const wallBump = new THREE.CanvasTexture(wallBumpCanvas);
  wallBump.wrapS = THREE.RepeatWrapping;
  wallBump.wrapT = THREE.RepeatWrapping;

  // 3. Ceiling structural ribbing
  const [ceilCanvas, cCtx] = makeCanvas(256, 256);
  cCtx.fillStyle = '#0e1218';
  cCtx.fillRect(0, 0, 256, 256);
  cCtx.fillStyle = '#171d27';
  for (let i = 0; i < 4; i++) {
    cCtx.fillRect(0, i * 64 + 8, 256, 44);
  }
  cCtx.fillStyle = '#080b0f';
  cCtx.fillRect(112, 0, 32, 256);
  const ceilingColor = new THREE.CanvasTexture(ceilCanvas);
  ceilingColor.colorSpace = THREE.SRGBColorSpace;
  ceilingColor.wrapS = THREE.RepeatWrapping;
  ceilingColor.wrapT = THREE.RepeatWrapping;
  ceilingColor.repeat.set(24, 24);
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

  // 5. Jupiter gas giant texture (for Bridge space viewport!)
  const [jupCanvas, jCtx] = makeCanvas(512, 256);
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
  // Turbulent storm bands + Great Red Spot
  for (let i = 0; i < 180; i++) {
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

  return {
    floorColor,
    floorRoughness,
    wallColor,
    wallBump,
    ceilingColor,
    hazardColor,
    jupiterColor,
    contactShadow,
    dispose: () => {
      floorColor.dispose();
      floorRoughness.dispose();
      wallColor.dispose();
      wallBump.dispose();
      ceilingColor.dispose();
      hazardColor.dispose();
      jupiterColor.dispose();
      contactShadow.dispose();
    },
  };
}
