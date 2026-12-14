import * as THREE from 'three';

export interface ProceduralTextureSet {
  floorColor: THREE.CanvasTexture;
  floorRoughness: THREE.CanvasTexture;
  floorMetalness: THREE.CanvasTexture;
  floorNormal: THREE.CanvasTexture;
  floorAO: THREE.CanvasTexture;
  wallColor: THREE.CanvasTexture;
  wallBump: THREE.CanvasTexture;
  wallRoughness: THREE.CanvasTexture;
  wallMetalness: THREE.CanvasTexture;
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

// Convert a grayscale heightmap canvas (R channel = height 0..255) into a normalized
// tangent-space RGB normal map. Uses tile-wrapping central differences so seams never show.
function heightToNormal(
  heightCtx: CanvasRenderingContext2D,
  outCtx: CanvasRenderingContext2D,
  w: number,
  h: number,
  strength = 2.4
): void {
  const src = heightCtx.getImageData(0, 0, w, h).data;
  const dstImg = outCtx.createImageData(w, h);
  const dst = dstImg.data;

  const sample = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dy = (bl + 2 * b + br) - (tl + 2 * t + tr);

      let nx = -dx * strength;
      let ny = -dy * strength;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(dstImg, 0, 0);
}

// Deterministic pseudo-random helper so texture details stay balanced & crisp across reloads
function makeSeededRng(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s * 1664525 + 1013904223) | 0;
    return ((s >>> 0) % 100000) / 100000;
  };
}

export function createProceduralTextures(
  maxAnisotropy: number,
  textureScale = 1.0
): ProceduralTextureSet {
  const dynamicTextures: THREE.Texture[] = [];
  const sz = (base: number) => Math.max(64, Math.round(base * textureScale));

  // =========================================================================
  // 1. FLOOR — Modular 4-quadrant steel deck plating + diamond tread + sub-floor grating
  // Mapped 1:1 per 3m x 3m deck cell for sharp macro detail
  // =========================================================================
  const floorRes = sz(512);
  const fScale = floorRes / 512;
  const rngFloor = makeSeededRng(201104);

  const [floorCanvas, fCtx] = makeCanvas(floorRes, floorRes);
  const [floorRoughCanvas, frCtx] = makeCanvas(floorRes, floorRes);
  const [floorMetalCanvas, fmCtx] = makeCanvas(floorRes, floorRes);
  const [floorHeightCanvas, fhCtx] = makeCanvas(floorRes, floorRes);
  const [floorNormCanvas, fnCtx] = makeCanvas(floorRes, floorRes);
  const [floorAOCanvas, faCtx] = makeCanvas(floorRes, floorRes);

  // Set up scaled 512x512 coordinate space on all floor canvases
  [fCtx, frCtx, fmCtx, fhCtx, faCtx].forEach((ctx) => {
    ctx.save();
    ctx.scale(fScale, fScale);
  });

  // Base steel deck frame
  fCtx.fillStyle = '#171f2c';
  fCtx.fillRect(0, 0, 512, 512);
  frCtx.fillStyle = '#a8a8a8';
  frCtx.fillRect(0, 0, 512, 512);
  fmCtx.fillStyle = '#888888';
  fmCtx.fillRect(0, 0, 512, 512);
  fhCtx.fillStyle = '#808080';
  fhCtx.fillRect(0, 0, 512, 512);
  faCtx.fillStyle = '#d4d4d4';
  faCtx.fillRect(0, 0, 512, 512);

  // Outer tile trench seams & cross-frame grooves
  const drawSeamLine = (x: number, y: number, w: number, h: number) => {
    fCtx.fillStyle = '#070a0f';
    fCtx.fillRect(x, y, w, h);
    frCtx.fillStyle = '#e0e0e0';
    frCtx.fillRect(x, y, w, h);
    fmCtx.fillStyle = '#242424';
    fmCtx.fillRect(x, y, w, h);
    fhCtx.fillStyle = '#262626';
    fhCtx.fillRect(x, y, w, h);
    faCtx.fillStyle = '#484848';
    faCtx.fillRect(x, y, w, h);
  };
  drawSeamLine(0, 0, 512, 6);
  drawSeamLine(0, 506, 512, 6);
  drawSeamLine(0, 0, 6, 512);
  drawSeamLine(506, 0, 6, 512);
  drawSeamLine(251, 0, 10, 512);
  drawSeamLine(0, 251, 512, 10);

  // Draw 4 modular deck quadrants: (0,0) & (1,1) = heavy diamond tread plate; (1,0) & (0,1) = open slotted grating bay
  for (let gx = 0; gx < 2; gx++) {
    for (let gy = 0; gy < 2; gy++) {
      const qx = gx * 256 + 10;
      const qy = gy * 256 + 10;
      const qs = 236;
      const isGrate = (gx + gy) % 2 === 1;

      // Quadrant chamfered rim
      fCtx.fillStyle = '#222e3f';
      fCtx.fillRect(qx, qy, qs, qs);
      fCtx.strokeStyle = 'rgba(155, 185, 220, 0.25)';
      fCtx.lineWidth = 2;
      fCtx.strokeRect(qx + 2, qy + 2, qs - 4, qs - 4);

      fhCtx.fillStyle = '#9c9c9c';
      fhCtx.fillRect(qx, qy, qs, qs);
      fmCtx.fillStyle = '#a8a8a8';
      fmCtx.fillRect(qx, qy, qs, qs);
      frCtx.fillStyle = '#848484';
      frCtx.fillRect(qx, qy, qs, qs);

      if (isGrate) {
        // Deep recessed cable sub-floor pit
        const ix = qx + 18;
        const iy = qy + 18;
        const is = qs - 36;
        fCtx.fillStyle = '#06090e';
        fCtx.fillRect(ix, iy, is, is);
        frCtx.fillStyle = '#ececec';
        frCtx.fillRect(ix, iy, is, is);
        fmCtx.fillStyle = '#181818';
        fmCtx.fillRect(ix, iy, is, is);
        fhCtx.fillStyle = '#1a1a1a';
        fhCtx.fillRect(ix, iy, is, is);
        faCtx.fillStyle = '#383838';
        faCtx.fillRect(ix, iy, is, is);

        // Faint sub-floor insulated conduits below the grate
        fCtx.fillStyle = '#193244';
        fCtx.fillRect(ix + 10, iy + 46, is - 20, 12);
        fCtx.fillStyle = '#3f2e15';
        fCtx.fillRect(ix + 10, iy + 114, is - 20, 10);
        fCtx.fillStyle = '#1f2937';
        fCtx.fillRect(ix + 10, iy + 152, is - 20, 14);

        // Raised steel grating bars
        const barCount = 8;
        const pitch = is / barCount;
        for (let b = 0; b < barCount; b++) {
          const bx = ix + b * pitch + 2;
          const bw = pitch - 11;
          fCtx.fillStyle = '#2d3b4e';
          fCtx.fillRect(bx, iy - 2, bw, is + 4);
          fCtx.fillStyle = '#4e627d';
          fCtx.fillRect(bx + 2, iy, 3, is);
          fCtx.fillStyle = '#131b26';
          fCtx.fillRect(bx + bw - 2, iy, 2, is);

          frCtx.fillStyle = '#626262';
          frCtx.fillRect(bx, iy - 2, bw, is + 4);
          fmCtx.fillStyle = '#d4d4d4';
          fmCtx.fillRect(bx, iy - 2, bw, is + 4);
          fhCtx.fillStyle = '#c4c4c4';
          fhCtx.fillRect(bx, iy - 2, bw, is + 4);
          faCtx.fillStyle = '#c8c8c8';
          faCtx.fillRect(bx, iy - 2, bw, is + 4);
        }

        // Cross-tie spine bar across grate
        fCtx.fillStyle = '#243041';
        fCtx.fillRect(ix - 2, iy + is * 0.5 - 6, is + 4, 12);
        fhCtx.fillStyle = '#d2d2d2';
        fhCtx.fillRect(ix - 2, iy + is * 0.5 - 6, is + 4, 12);
        fmCtx.fillStyle = '#c4c4c4';
        fmCtx.fillRect(ix - 2, iy + is * 0.5 - 6, is + 4, 12);
        faCtx.fillStyle = '#d8d8d8';
        faCtx.fillRect(ix - 2, iy + is * 0.5 - 6, is + 4, 12);
      } else {
        // Brushed armor deck plate + raised diamond tread pattern
        const px = qx + 14;
        const py = qy + 14;
        const ps = qs - 28;
        fCtx.fillStyle = '#1a2433';
        fCtx.fillRect(px, py, ps, ps);
        fCtx.strokeStyle = '#090e14';
        fCtx.lineWidth = 3;
        fCtx.strokeRect(px, py, ps, ps);

        frCtx.fillStyle = '#929292';
        frCtx.fillRect(px, py, ps, ps);
        fmCtx.fillStyle = '#9e9e9e';
        fmCtx.fillRect(px, py, ps, ps);
        fhCtx.fillStyle = '#8e8e8e';
        fhCtx.fillRect(px, py, ps, ps);
        faCtx.fillStyle = '#e0e0e0';
        faCtx.fillRect(px, py, ps, ps);

        // Brushed metal hairline streaks
        for (let l = 0; l < 42; l++) {
          const ly = py + rngFloor() * ps;
          fCtx.fillStyle = rngFloor() > 0.5 ? 'rgba(180,205,235,0.06)' : 'rgba(4,8,12,0.14)';
          fCtx.fillRect(px + 4, ly, ps - 8, 1.5);
        }

        // Alternating raised steel diamond-tread studs
        const step = 22;
        for (let row = 0; row < 8; row++) {
          for (let col = 0; col < 8; col++) {
            const dx = px + 18 + col * step + (row % 2) * 5;
            const dy = py + 18 + row * step;
            const angle = (row + col) % 2 === 0 ? Math.PI * 0.25 : -Math.PI * 0.25;

            const drawLug = (ctx: CanvasRenderingContext2D, fill: string, w: number, h: number) => {
              ctx.save();
              ctx.translate(dx, dy);
              ctx.rotate(angle);
              ctx.fillStyle = fill;
              ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
              ctx.restore();
            };

            drawLug(fCtx, '#0c121b', 11, 4.5);
            drawLug(fCtx, '#42556f', 9.5, 3);
            drawLug(fhCtx, '#d6d6d6', 10, 3.6);
            drawLug(frCtx, '#565656', 10, 3.6);
            drawLug(fmCtx, '#e2e2e2', 10, 3.6);
          }
        }
      }

      // Corner hex bolts & AO recesses on every quadrant
      [
        [qx + 10, qy + 10],
        [qx + qs - 10, qy + 10],
        [qx + 10, qy + qs - 10],
        [qx + qs - 10, qy + qs - 10],
      ].forEach(([bx, by]) => {
        fCtx.fillStyle = '#070a0f';
        fCtx.beginPath();
        fCtx.arc(bx, by, 5.5, 0, Math.PI * 2);
        fCtx.fill();
        fCtx.fillStyle = '#5b718f';
        fCtx.beginPath();
        fCtx.arc(bx, by, 3.8, 0, Math.PI * 2);
        fCtx.fill();

        fhCtx.fillStyle = '#dfdfdf';
        fhCtx.beginPath();
        fhCtx.arc(bx, by, 4.2, 0, Math.PI * 2);
        fhCtx.fill();
        frCtx.fillStyle = '#4a4a4a';
        frCtx.beginPath();
        frCtx.arc(bx, by, 4.2, 0, Math.PI * 2);
        frCtx.fill();
        faCtx.fillStyle = '#555555';
        faCtx.beginPath();
        faCtx.arc(bx, by, 6, 0, Math.PI * 2);
        faCtx.fill();
      });
    }
  }

  // Subtle corner industrial paint stencil ticks & wear scuffs
  fCtx.fillStyle = 'rgba(217, 119, 6, 0.34)';
  fCtx.fillRect(14, 14, 18, 3);
  fCtx.fillRect(14, 14, 3, 18);
  fCtx.fillRect(480, 495, 18, 3);
  fCtx.fillRect(495, 480, 3, 18);

  for (let i = 0; i < 480; i++) {
    const x = rngFloor() * 512;
    const y = rngFloor() * 512;
    const a = 0.04 + rngFloor() * 0.14;
    const bright = rngFloor() > 0.65;
    fCtx.fillStyle = bright ? `rgba(175,200,230,${a * 0.55})` : `rgba(4,7,11,${a})`;
    fCtx.fillRect(x, y, 2 + rngFloor() * 10, 1 + rngFloor() * 3);
    if (!bright) {
      frCtx.fillStyle = 'rgba(225,225,225,0.22)';
      frCtx.fillRect(x, y, 3 + rngFloor() * 9, 2 + rngFloor() * 4);
    }
  }

  // Soft perimeter AO vignette on tile edges
  const floorEdgeGrad = faCtx.createRadialGradient(256, 256, 130, 256, 256, 320);
  floorEdgeGrad.addColorStop(0, 'rgba(255,255,255,0)');
  floorEdgeGrad.addColorStop(1, 'rgba(0,0,0,0.25)');
  faCtx.fillStyle = floorEdgeGrad;
  faCtx.fillRect(0, 0, 512, 512);

  [fCtx, frCtx, fmCtx, fhCtx, faCtx].forEach((ctx) => ctx.restore());
  heightToNormal(fhCtx, fnCtx, floorRes, floorRes, 2.35);

  const floorColor = new THREE.CanvasTexture(floorCanvas);
  floorColor.colorSpace = THREE.SRGBColorSpace;
  floorColor.wrapS = THREE.RepeatWrapping;
  floorColor.wrapT = THREE.RepeatWrapping;
  floorColor.repeat.set(1, 1);
  floorColor.anisotropy = maxAnisotropy;

  const floorRoughness = new THREE.CanvasTexture(floorRoughCanvas);
  floorRoughness.wrapS = THREE.RepeatWrapping;
  floorRoughness.wrapT = THREE.RepeatWrapping;
  floorRoughness.repeat.set(1, 1);
  floorRoughness.anisotropy = maxAnisotropy;

  const floorMetalness = new THREE.CanvasTexture(floorMetalCanvas);
  floorMetalness.wrapS = THREE.RepeatWrapping;
  floorMetalness.wrapT = THREE.RepeatWrapping;
  floorMetalness.repeat.set(1, 1);
  floorMetalness.anisotropy = maxAnisotropy;

  const floorNormal = new THREE.CanvasTexture(floorNormCanvas);
  floorNormal.wrapS = THREE.RepeatWrapping;
  floorNormal.wrapT = THREE.RepeatWrapping;
  floorNormal.repeat.set(1, 1);
  floorNormal.anisotropy = maxAnisotropy;

  const floorAO = new THREE.CanvasTexture(floorAOCanvas);
  floorAO.wrapS = THREE.RepeatWrapping;
  floorAO.wrapT = THREE.RepeatWrapping;
  floorAO.repeat.set(1, 1);
  floorAO.anisotropy = maxAnisotropy;

  // =========================================================================
  // 2. WALL — Layered Armored Bulkhead with Conduits, Louvers, Chevrons & Rivets
  // =========================================================================
  const wallRes = sz(512);
  const wScale = wallRes / 512;
  const rngWall = makeSeededRng(201188);

  const [wallCanvas, wCtx] = makeCanvas(wallRes, wallRes);
  const [wallRoughCanvas, wrCtx] = makeCanvas(wallRes, wallRes);
  const [wallMetalCanvas, wmCtx] = makeCanvas(wallRes, wallRes);
  const [wallHeightCanvas, whCtx] = makeCanvas(wallRes, wallRes);
  const [wallNormCanvas, wnCtx] = makeCanvas(wallRes, wallRes);
  const [wallAOCanvas, waCtx] = makeCanvas(wallRes, wallRes);
  const bumpRes = sz(256);
  const bScale = bumpRes / 256;
  const [wallBumpCanvas, wbCtx] = makeCanvas(bumpRes, bumpRes);

  [wCtx, wrCtx, wmCtx, whCtx, waCtx].forEach((ctx) => {
    ctx.save();
    ctx.scale(wScale, wScale);
  });

  // Base painted titanium bulkhead armor
  wCtx.fillStyle = '#202b3b';
  wCtx.fillRect(0, 0, 512, 512);
  wrCtx.fillStyle = '#9c9c9c';
  wrCtx.fillRect(0, 0, 512, 512);
  wmCtx.fillStyle = '#606060';
  wmCtx.fillRect(0, 0, 512, 512);
  whCtx.fillStyle = '#929292';
  whCtx.fillRect(0, 0, 512, 512);
  waCtx.fillStyle = '#dedede';
  waCtx.fillRect(0, 0, 512, 512);

  // Upper truss header band (y 0..38)
  wCtx.fillStyle = '#2a374b';
  wCtx.fillRect(0, 0, 512, 34);
  wCtx.fillStyle = '#090e15';
  wCtx.fillRect(0, 34, 512, 6);
  whCtx.fillStyle = '#c8c8c8';
  whCtx.fillRect(0, 0, 512, 34);
  whCtx.fillStyle = '#242424';
  whCtx.fillRect(0, 34, 512, 6);
  waCtx.fillStyle = '#525252';
  waCtx.fillRect(0, 33, 512, 8);
  wmCtx.fillStyle = '#a8a8a8';
  wmCtx.fillRect(0, 0, 512, 34);
  wrCtx.fillStyle = '#6c6c6c';
  wrCtx.fillRect(0, 0, 512, 34);

  // Twin recessed armored wall bays (left x:24..228, right x:284..488, y:54..314)
  [24, 284].forEach((bx, bayIdx) => {
    const bw = 204;
    const by = 54;
    const bh = 262;

    // Deep bevel seam
    wCtx.fillStyle = '#0a0f16';
    wCtx.fillRect(bx - 4, by - 4, bw + 8, bh + 8);
    waCtx.fillStyle = '#404040';
    waCtx.fillRect(bx - 5, by - 5, bw + 10, bh + 10);
    whCtx.fillStyle = '#363636';
    whCtx.fillRect(bx - 4, by - 4, bw + 8, bh + 8);

    // Matte dark carbon inner bay
    wCtx.fillStyle = '#131b27';
    wCtx.fillRect(bx, by, bw, bh);
    wrCtx.fillStyle = '#b4b4b4';
    wrCtx.fillRect(bx, by, bw, bh);
    wmCtx.fillStyle = '#484848';
    wmCtx.fillRect(bx, by, bw, bh);
    whCtx.fillStyle = '#646464';
    whCtx.fillRect(bx, by, bw, bh);
    waCtx.fillStyle = '#c6c6c6';
    waCtx.fillRect(bx + 6, by + 6, bw - 12, bh - 12);

    // Metallic beveled trim ring
    wCtx.strokeStyle = '#455975';
    wCtx.lineWidth = 3;
    wCtx.strokeRect(bx + 2, by + 2, bw - 4, bh - 4);
    whCtx.strokeStyle = '#ababab';
    whCtx.lineWidth = 5;
    whCtx.strokeRect(bx + 2, by + 2, bw - 4, bh - 4);

    // Thermal vent louver grill in upper half
    for (let v = 0; v < 6; v++) {
      const ly = by + 48 + v * 15;
      wCtx.fillStyle = '#05080d';
      wCtx.fillRect(bx + 20, ly, bw - 40, 8);
      wCtx.fillStyle = '#34465e';
      wCtx.fillRect(bx + 20, ly + 8, bw - 40, 2);
      whCtx.fillStyle = '#181818';
      whCtx.fillRect(bx + 20, ly, bw - 40, 7);
      whCtx.fillStyle = '#b8b8b8';
      whCtx.fillRect(bx + 20, ly + 7, bw - 40, 3);
      waCtx.fillStyle = '#2e2e2e';
      waCtx.fillRect(bx + 20, ly, bw - 40, 8);
    }

    // Lower service inspection hatch with latch bar
    const hx = bx + 20;
    const hy = by + 156;
    const hw = bw - 40;
    const hh = 86;
    wCtx.fillStyle = '#1a2535';
    wCtx.fillRect(hx, hy, hw, hh);
    wCtx.strokeStyle = '#070b10';
    wCtx.lineWidth = 3;
    wCtx.strokeRect(hx, hy, hw, hh);
    whCtx.fillStyle = '#888888';
    whCtx.fillRect(hx, hy, hw, hh);
    whCtx.strokeStyle = '#222222';
    whCtx.lineWidth = 3;
    whCtx.strokeRect(hx, hy, hw, hh);
    wmCtx.fillStyle = '#8a8a8a';
    wmCtx.fillRect(hx, hy, hw, hh);
    wrCtx.fillStyle = '#787878';
    wrCtx.fillRect(hx, hy, hw, hh);

    // Recessed handle & subtle warning badge
    wCtx.fillStyle = '#080c12';
    wCtx.fillRect(hx + hw - 38, hy + 28, 22, 28);
    wCtx.fillStyle = '#647997';
    wCtx.fillRect(hx + hw - 32, hy + 32, 8, 20);
    whCtx.fillStyle = '#c8c8c8';
    whCtx.fillRect(hx + hw - 32, hy + 32, 8, 20);

    wCtx.fillStyle = bayIdx === 0 ? 'rgba(245, 158, 11, 0.45)' : 'rgba(56, 189, 248, 0.35)';
    wCtx.fillRect(hx + 12, hy + 12, 34, 4);

    // Stencil deck codes
    wCtx.fillStyle = 'rgba(205, 222, 244, 0.30)';
    wCtx.font = 'bold 20px monospace';
    wCtx.fillText(bayIdx === 0 ? 'JUPITER-11' : 'DECK-04 // SEC', bx + 20, by + 32);
  });

  // Central structural pilaster column + twin hydraulic conduit pipes (x:240..272)
  wCtx.fillStyle = '#2e3c50';
  wCtx.fillRect(240, 0, 32, 348);
  whCtx.fillStyle = '#d4d4d4';
  whCtx.fillRect(240, 0, 32, 348);
  wmCtx.fillStyle = '#b4b4b4';
  wmCtx.fillRect(240, 0, 32, 348);
  wrCtx.fillStyle = '#5c5c5c';
  wrCtx.fillRect(240, 0, 32, 348);

  // Pipe shadows & metallic tubes on central pilaster
  [247, 259].forEach((px) => {
    wCtx.fillStyle = '#090d14';
    wCtx.fillRect(px - 2, 36, 9, 310);
    wCtx.fillStyle = '#4c607c';
    wCtx.fillRect(px, 36, 5, 310);
    wCtx.fillStyle = '#7590b4';
    wCtx.fillRect(px + 1, 36, 2, 310);
    whCtx.fillStyle = '#efefef';
    whCtx.fillRect(px, 36, 5, 310);
    wmCtx.fillStyle = '#e0e0e0';
    wmCtx.fillRect(px, 36, 5, 310);
    wrCtx.fillStyle = '#464646';
    wrCtx.fillRect(px, 36, 5, 310);
  });

  // Diagonal hazard dado stripe rail (y 336..356)
  wCtx.fillStyle = '#0e131b';
  wCtx.fillRect(0, 334, 512, 24);
  whCtx.fillStyle = '#bababa';
  whCtx.fillRect(0, 336, 512, 20);
  wCtx.save();
  wCtx.beginPath();
  wCtx.rect(0, 337, 512, 18);
  wCtx.clip();
  wCtx.fillStyle = '#a36818';
  for (let hx = -32; hx < 560; hx += 36) {
    wCtx.beginPath();
    wCtx.moveTo(hx, 355);
    wCtx.lineTo(hx + 16, 355);
    wCtx.lineTo(hx + 28, 337);
    wCtx.lineTo(hx + 12, 337);
    wCtx.closePath();
    wCtx.fill();
  }
  wCtx.restore();

  // Dark corrugated armored baseboard kickplate (y 358..512)
  wCtx.fillStyle = '#0e141e';
  wCtx.fillRect(0, 358, 512, 154);
  wrCtx.fillStyle = '#929292';
  wrCtx.fillRect(0, 358, 512, 154);
  wmCtx.fillStyle = '#848484';
  wmCtx.fillRect(0, 358, 512, 154);
  whCtx.fillStyle = '#9c9c9c';
  whCtx.fillRect(0, 358, 512, 154);

  // Vertical ribbed armor fins across kickplate
  for (let rx = 12; rx < 504; rx += 32) {
    wCtx.fillStyle = '#06090e';
    wCtx.fillRect(rx, 372, 14, 126);
    wCtx.fillStyle = '#243042';
    wCtx.fillRect(rx + 14, 372, 6, 126);
    whCtx.fillStyle = '#484848';
    whCtx.fillRect(rx, 372, 14, 126);
    whCtx.fillStyle = '#cecece';
    whCtx.fillRect(rx + 14, 372, 6, 126);
    waCtx.fillStyle = '#525252';
    waCtx.fillRect(rx, 372, 14, 126);
  }

  // Steel rivets along dado and upper header
  for (let i = 0; i < 16; i++) {
    const rx = 20 + i * 31;
    [22, 326].forEach((ry) => {
      wCtx.fillStyle = '#080b10';
      wCtx.beginPath();
      wCtx.arc(rx, ry + 1, 5, 0, Math.PI * 2);
      wCtx.fill();
      wCtx.fillStyle = '#627996';
      wCtx.beginPath();
      wCtx.arc(rx, ry, 3.6, 0, Math.PI * 2);
      wCtx.fill();

      whCtx.fillStyle = '#e5e5e5';
      whCtx.beginPath();
      whCtx.arc(rx, ry, 4.2, 0, Math.PI * 2);
      whCtx.fill();
      wmCtx.fillStyle = '#d4d4d4';
      wmCtx.beginPath();
      wmCtx.arc(rx, ry, 4.2, 0, Math.PI * 2);
      wmCtx.fill();
      wrCtx.fillStyle = '#4c4c4c';
      wrCtx.beginPath();
      wrCtx.arc(rx, ry, 4.2, 0, Math.PI * 2);
      wrCtx.fill();
    });
  }

  // Vertical grime streaks, weld scorch, & horizontal scuff marks
  for (let i = 0; i < 95; i++) {
    const sx = rngWall() * 512;
    const sy = rngWall() * 460;
    const hLen = 40 + rngWall() * 80;
    const grad = wCtx.createLinearGradient(sx, sy, sx, sy + hLen);
    grad.addColorStop(0, 'rgba(3,5,9,0.34)');
    grad.addColorStop(1, 'rgba(3,5,9,0)');
    wCtx.fillStyle = grad;
    wCtx.fillRect(sx, sy, 2 + rngWall() * 4, hLen);
    wrCtx.fillStyle = 'rgba(220,220,220,0.18)';
    wrCtx.fillRect(sx, sy, 3 + rngWall() * 4, hLen * 0.65);
  }
  for (let i = 0; i < 120; i++) {
    const sx = rngWall() * 500;
    const sy = rngWall() * 500;
    wCtx.fillStyle = rngWall() > 0.6 ? 'rgba(175,198,225,0.08)' : 'rgba(5,8,12,0.18)';
    wCtx.fillRect(sx, sy, 6 + rngWall() * 20, 1.5);
  }

  [wCtx, wrCtx, wmCtx, whCtx, waCtx].forEach((ctx) => ctx.restore());
  heightToNormal(whCtx, wnCtx, wallRes, wallRes, 2.6);

  // Synchronized wall bump canvas downsampled cleanly from wall height details
  wbCtx.save();
  wbCtx.scale(bScale, bScale);
  wbCtx.drawImage(wallHeightCanvas, 0, 0, wallRes, wallRes, 0, 0, 256, 256);
  wbCtx.restore();

  const wallColor = new THREE.CanvasTexture(wallCanvas);
  wallColor.colorSpace = THREE.SRGBColorSpace;
  wallColor.wrapS = THREE.RepeatWrapping;
  wallColor.wrapT = THREE.RepeatWrapping;
  wallColor.anisotropy = maxAnisotropy;

  const wallBump = new THREE.CanvasTexture(wallBumpCanvas);
  wallBump.wrapS = THREE.RepeatWrapping;
  wallBump.wrapT = THREE.RepeatWrapping;
  wallBump.anisotropy = maxAnisotropy;

  const wallRoughness = new THREE.CanvasTexture(wallRoughCanvas);
  wallRoughness.wrapS = THREE.RepeatWrapping;
  wallRoughness.wrapT = THREE.RepeatWrapping;
  wallRoughness.anisotropy = maxAnisotropy;

  const wallMetalness = new THREE.CanvasTexture(wallMetalCanvas);
  wallMetalness.wrapS = THREE.RepeatWrapping;
  wallMetalness.wrapT = THREE.RepeatWrapping;
  wallMetalness.anisotropy = maxAnisotropy;

  const wallNormal = new THREE.CanvasTexture(wallNormCanvas);
  wallNormal.wrapS = THREE.RepeatWrapping;
  wallNormal.wrapT = THREE.RepeatWrapping;
  wallNormal.anisotropy = maxAnisotropy;

  const wallAO = new THREE.CanvasTexture(wallAOCanvas);
  wallAO.wrapS = THREE.RepeatWrapping;
  wallAO.wrapT = THREE.RepeatWrapping;
  wallAO.anisotropy = maxAnisotropy;

  // =========================================================================
  // 3. CEILING — Coffered Structural Bulkhead Panels (1:1 per cell tile)
  // =========================================================================
  const ceilRes = sz(256);
  const cScale = ceilRes / 256;
  const [ceilCanvas, cCtx] = makeCanvas(ceilRes, ceilRes);
  const [ceilHeightCanvas, chCtx] = makeCanvas(ceilRes, ceilRes);
  const [ceilNormCanvas, cnCtx] = makeCanvas(ceilRes, ceilRes);
  const [ceilAOCanvas, caCtx] = makeCanvas(ceilRes, ceilRes);

  [cCtx, chCtx, caCtx].forEach((ctx) => {
    ctx.save();
    ctx.scale(cScale, cScale);
  });

  cCtx.fillStyle = '#0c1118';
  cCtx.fillRect(0, 0, 256, 256);
  chCtx.fillStyle = '#686868';
  chCtx.fillRect(0, 0, 256, 256);
  caCtx.fillStyle = '#d4d4d4';
  caCtx.fillRect(0, 0, 256, 256);

  // Recessed ceiling coffers
  for (let i = 0; i < 4; i++) {
    const y = i * 64 + 6;
    cCtx.fillStyle = '#17202e';
    cCtx.fillRect(6, y, 244, 52);
    cCtx.fillStyle = '#29384e';
    cCtx.fillRect(6, y, 244, 4);
    cCtx.fillStyle = '#070a0e';
    cCtx.fillRect(18, y + 12, 220, 28);

    chCtx.fillStyle = '#9e9e9e';
    chCtx.fillRect(6, y, 244, 52);
    chCtx.fillStyle = '#3c3c3c';
    chCtx.fillRect(18, y + 12, 220, 28);
    caCtx.fillStyle = '#505050';
    caCtx.fillRect(16, y + 10, 224, 32);
  }

  // Central structural truss spine
  cCtx.fillStyle = '#080b10';
  cCtx.fillRect(104, 0, 48, 256);
  cCtx.fillStyle = '#263447';
  cCtx.fillRect(112, 0, 10, 256);
  cCtx.fillRect(134, 0, 10, 256);
  chCtx.fillStyle = '#cfcfcf';
  chCtx.fillRect(112, 0, 10, 256);
  chCtx.fillRect(134, 0, 10, 256);
  caCtx.fillStyle = '#404040';
  caCtx.fillRect(104, 0, 8, 256);
  caCtx.fillRect(144, 0, 8, 256);

  [cCtx, chCtx, caCtx].forEach((ctx) => ctx.restore());
  heightToNormal(chCtx, cnCtx, ceilRes, ceilRes, 2.0);

  const ceilingColor = new THREE.CanvasTexture(ceilCanvas);
  ceilingColor.colorSpace = THREE.SRGBColorSpace;
  ceilingColor.wrapS = THREE.RepeatWrapping;
  ceilingColor.wrapT = THREE.RepeatWrapping;
  ceilingColor.repeat.set(1, 1);
  ceilingColor.anisotropy = maxAnisotropy;

  const ceilingNormal = new THREE.CanvasTexture(ceilNormCanvas);
  ceilingNormal.wrapS = THREE.RepeatWrapping;
  ceilingNormal.wrapT = THREE.RepeatWrapping;
  ceilingNormal.repeat.set(1, 1);
  ceilingNormal.anisotropy = maxAnisotropy;

  const ceilingAO = new THREE.CanvasTexture(ceilAOCanvas);
  ceilingAO.wrapS = THREE.RepeatWrapping;
  ceilingAO.wrapT = THREE.RepeatWrapping;
  ceilingAO.repeat.set(1, 1);
  ceilingAO.anisotropy = maxAnisotropy;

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
  hazardColor.anisotropy = maxAnisotropy;

  // =========================================================================
  // 5. Jupiter gas giant
  // =========================================================================
  const jupW = sz(512);
  const jupH = sz(256);
  const [jupCanvas, jCtx] = makeCanvas(jupW, jupH);
  const rngJup = makeSeededRng(7741);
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
    const bx = rngJup() * 512;
    const by = rngJup() * 256;
    jCtx.beginPath();
    jCtx.ellipse(bx, by, 40 + rngJup() * 70, 3 + rngJup() * 7, 0, 0, Math.PI * 2);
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
    floorMetalness,
    floorNormal,
    floorAO,
    wallColor,
    wallBump,
    wallRoughness,
    wallMetalness,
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
      floorMetalness.dispose();
      floorNormal.dispose();
      floorAO.dispose();
      wallColor.dispose();
      wallBump.dispose();
      wallRoughness.dispose();
      wallMetalness.dispose();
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
