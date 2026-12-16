"use client";

import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import * as THREE from "three";
import { QrCode, RotateCcw } from "lucide-react";

/* ------------------------------------------------------------------ */
/*  Carte de fidélité physique en 3D (Three.js)                        */
/*  - Recto : logo, nom, numéro de membre, sceau "Active"              */
/*  - Verso : QR code à présenter en caisse                            */
/*  - Reflets (clearcoat + environnement) et bande holographique       */
/*    qui suit l'inclinaison de la carte                               */
/* ------------------------------------------------------------------ */

export interface LoyaltyCard3DProps {
  firstName: string;
  lastName: string;
  qrValue: string;
  qrToken: string;
  active: boolean;
  memberSince?: string;
}

// Format carte bancaire ISO/IEC 7810 ID-1 (85,6 × 53,98 mm)
const CARD_W = 3.37;
const CARD_H = 2.125;
const CARD_R = 0.13;
const CARD_T = 0.006;
const TEX_W = 2048;
const TEX_H = Math.round((TEX_W * CARD_H) / CARD_W);

const LOGO_SRC = "/images/logo/tailogo.png";

/**
 * Mélange additif "propre" : ajoute seulement de la lumière, proportionnelle
 * à la couverture de la carte déjà dessinée, sans toucher la transparence.
 * (Le mode additif par défaut écrit l'alpha et crée un liseré pointillé
 * sombre sur les bords.)
 */
function cleanAdditive<M extends THREE.Material>(m: M): M {
  m.transparent = true;
  m.depthWrite = false;
  m.blending = THREE.CustomBlending;
  m.blendEquation = THREE.AddEquation;
  m.blendSrc = THREE.SrcAlphaFactor; // l'opacité du matériau dose le reflet
  m.blendDst = THREE.OneFactor;
  m.blendEquationAlpha = THREE.AddEquation;
  m.blendSrcAlpha = THREE.ZeroFactor;
  m.blendDstAlpha = THREE.OneFactor;
  return m;
}

/* ----------------------------- Dessin 2D ----------------------------- */

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fitFont(
  ctx: CanvasRenderingContext2D,
  text: string,
  weight: number,
  size: number,
  family: string,
  maxWidth: number,
) {
  let s = size;
  ctx.font = `${weight} ${s}px ${family}`;
  while (s > 40 && ctx.measureText(text).width > maxWidth) {
    s -= 4;
    ctx.font = `${weight} ${s}px ${family}`;
  }
  return s;
}

function whiteVersion(img: HTMLImageElement) {
  const c = document.createElement("canvas");
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const x = c.getContext("2d")!;
  x.drawImage(img, 0, 0);
  x.globalCompositeOperation = "source-in";
  x.fillStyle = "#fff";
  x.fillRect(0, 0, c.width, c.height);
  return c;
}

function drawFront(
  canvas: HTMLCanvasElement,
  p: LoyaltyCard3DProps,
  family: string,
  logo: HTMLImageElement | null,
) {
  const ctx = canvas.getContext("2d")!;
  const W = TEX_W;
  const H = TEX_H;
  ctx.clearRect(0, 0, W, H);

  // Fond : dégradé orange TaïTaï
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#ea4f17");
  bg.addColorStop(0.55, "#f26d10");
  bg.addColorStop(1, "#f58f12");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Lumière douce en haut à gauche
  const glow = ctx.createRadialGradient(W * 0.15, H * 0.05, 0, W * 0.15, H * 0.05, W * 0.8);
  glow.addColorStop(0, "rgba(255,255,255,0.04)");
  glow.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Guilloché (lignes ondulées fines, comme sur les cartes imprimées)
  ctx.save();
  ctx.lineWidth = 2;
  for (let i = 0; i < 34; i++) {
    ctx.strokeStyle = `rgba(255,255,255,${0.05 + (i % 3) * 0.015})`;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 16) {
      const y =
        H * 0.35 +
        i * 26 +
        Math.sin(x / 140 + i * 0.35) * 46 +
        Math.sin(x / 57 + i) * 10;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();

  // Grand cercle décoratif
  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,0.09)";
  ctx.lineWidth = 90;
  ctx.beginPath();
  ctx.arc(W * 0.9, H * 0.98, H * 0.55, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Logo TaïTaï en blanc, directement sur la carte
  const pad = 120;
  ctx.save();
  ctx.shadowColor = "rgba(90,30,0,0.22)";
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;
  if (logo) {
    const lh = 150;
    const lw = Math.min(560, (logo.naturalWidth / logo.naturalHeight) * lh);
    ctx.drawImage(whiteVersion(logo), pad, pad, lw, lh);
  } else {
    ctx.fillStyle = "#fff";
    ctx.font = `800 120px ${family}`;
    ctx.textBaseline = "top";
    ctx.fillText("TaïTaï", pad, pad);
  }
  ctx.restore();

  // Sceau "Active" / "En attente" en haut à droite
  const sx = W - pad - 150;
  const sy = pad + 150;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(-0.12);
  ctx.strokeStyle = "rgba(255,255,255,0.95)";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(0, 0, 150, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([4, 16]);
  ctx.lineCap = "round";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(0, 0, 128, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  if (logo) {
    const wl = whiteVersion(logo);
    const lh = 62;
    const lw = (logo.naturalWidth / logo.naturalHeight) * lh;
    ctx.drawImage(wl, -lw / 2, -70, lw, lh);
  }
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `700 ${p.active ? 54 : 42}px ${family}`;
  ctx.fillText(p.active ? "Active" : "En attente", 0, 40);
  ctx.restore();

  // Puce décorative dorée
  const cx = pad + 10;
  const cy = H * 0.43;
  const cw = 230;
  const ch = 175;
  const chip = ctx.createLinearGradient(cx, cy, cx + cw, cy + ch);
  chip.addColorStop(0, "#fff1b8");
  chip.addColorStop(0.45, "#e2b54b");
  chip.addColorStop(1, "#b9852a");
  ctx.fillStyle = chip;
  roundRect(ctx, cx, cy, cw, ch, 32);
  ctx.fill();
  ctx.strokeStyle = "rgba(120,75,10,0.55)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx, cy + ch / 3);
  ctx.lineTo(cx + cw * 0.36, cy + ch / 3);
  ctx.moveTo(cx, cy + (ch * 2) / 3);
  ctx.lineTo(cx + cw * 0.36, cy + (ch * 2) / 3);
  ctx.moveTo(cx + cw, cy + ch / 3);
  ctx.lineTo(cx + cw * 0.64, cy + ch / 3);
  ctx.moveTo(cx + cw, cy + (ch * 2) / 3);
  ctx.lineTo(cx + cw * 0.64, cy + (ch * 2) / 3);
  ctx.stroke();
  roundRect(ctx, cx + cw * 0.36, cy + ch * 0.2, cw * 0.28, ch * 0.6, 14);
  ctx.stroke();

  // Textes du bas
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.font = `600 50px ${family}`;
  ctx.letterSpacing = "8px";
  ctx.fillText("CARTE DE FIDÉLITÉ", pad, H - 330);
  ctx.letterSpacing = "0px";

  // Nom et numéro en relief (comme les lettres embossées d'une carte bancaire)
  const embossed = (text: string, x: number, y: number) => {
    ctx.fillStyle = "rgba(110,32,0,0.45)"; // ombre portée en bas à droite
    ctx.fillText(text, x + 4, y + 5);
    ctx.fillStyle = "rgba(255,236,214,0.55)"; // arête éclairée en haut à gauche
    ctx.fillText(text, x - 2, y - 2);
    ctx.fillStyle = "#fffaf4";
    ctx.fillText(text, x, y);
  };

  const name = `${p.firstName} ${p.lastName}`.trim();
  fitFont(ctx, name, 800, 128, family, W - pad * 2);
  embossed(name, pad, H - 200);

  ctx.font = `600 54px ${family}`;
  ctx.letterSpacing = "6px";
  embossed(p.qrToken, pad, H - 105);
  ctx.letterSpacing = "0px";

  if (p.memberSince) {
    ctx.textAlign = "right";
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.font = `500 38px ${family}`;
    ctx.fillText("MEMBRE DEPUIS", W - pad, H - 160);
    ctx.fillStyle = "#fff";
    ctx.font = `700 58px ${family}`;
    ctx.fillText(p.memberSince, W - pad, H - 100);
  }
}

function drawBack(
  canvas: HTMLCanvasElement,
  p: LoyaltyCard3DProps,
  family: string,
  logo: HTMLImageElement | null,
) {
  const ctx = canvas.getContext("2d")!;
  const W = TEX_W;
  const H = TEX_H;
  ctx.clearRect(0, 0, W, H);

  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#fffaf3");
  bg.addColorStop(1, "#fdebd6");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Bande magnétique
  const band = ctx.createLinearGradient(0, 110, 0, 290);
  band.addColorStop(0, "#2a211c");
  band.addColorStop(0.5, "#40332b");
  band.addColorStop(1, "#211a16");
  ctx.fillStyle = band;
  ctx.fillRect(0, 110, W, 180);

  // QR code net (dessiné module par module)
  const qrSize = H - 290 - 150;
  const qx = 120;
  const qy = 290 + 75;
  ctx.fillStyle = "#fff";
  ctx.save();
  ctx.shadowColor = "rgba(120,60,10,0.18)";
  ctx.shadowBlur = 30;
  roundRect(ctx, qx, qy, qrSize, qrSize, 40);
  ctx.fill();
  ctx.restore();
  try {
    const qr = QRCode.create(p.qrValue, { errorCorrectionLevel: "M" });
    const n = qr.modules.size;
    const inner = qrSize - 80;
    const m = inner / n;
    ctx.fillStyle = "#111827";
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (qr.modules.get(r, c)) {
          ctx.fillRect(
            Math.floor(qx + 40 + c * m),
            Math.floor(qy + 40 + r * m),
            Math.ceil(m),
            Math.ceil(m),
          );
        }
      }
    }
  } catch {
    // QR impossible : le code texte reste affiché
  }

  // Textes à droite
  const tx = qx + qrSize + 110;
  const maxW = W - tx - 120;
  ctx.textAlign = "left";
  if (logo) {
    const lh = 120;
    const lw = Math.min(maxW, (logo.naturalWidth / logo.naturalHeight) * lh);
    ctx.drawImage(logo, tx, qy + 10, lw, lh);
  }
  ctx.fillStyle = "#111827";
  fitFont(ctx, "Présentez ce code", 800, 84, family, maxW);
  ctx.fillText("Présentez ce code", tx, qy + 270);
  ctx.fillText("en caisse", tx, qy + 370);
  ctx.fillStyle = "#4b5563";
  fitFont(ctx, "un cadeau à la fin du cycle.", 600, 56, family, maxW);
  ctx.fillText("1 tampon à chaque visite,", tx, qy + 470);
  ctx.fillText("un cadeau à la fin du cycle.", tx, qy + 540);

  ctx.fillStyle = "#c2410c";
  fitFont(ctx, p.qrToken, 800, 76, family, maxW);
  ctx.letterSpacing = "6px";
  ctx.fillText(p.qrToken, tx, qy + qrSize - 40);
  ctx.letterSpacing = "0px";
}

/* ---------------------------- Géométrie ---------------------------- */

function roundedShape(w: number, h: number, r: number) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

function faceGeometry() {
  const g = new THREE.ShapeGeometry(roundedShape(CARD_W, CARD_H, CARD_R), 16);
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) / CARD_W + 0.5, pos.getY(i) / CARD_H + 0.5);
  }
  uv.needsUpdate = true;
  return g;
}

/**
 * Mini "studio photo" pour les reflets : fond noir + bandes lumineuses.
 * Donne les reflets en bande typiques d'une carte plastifiée, sans
 * blanchir les couleurs.
 */
function buildStudio() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const panel = (
    w: number,
    h: number,
    intensity: number,
    pos: [number, number, number],
  ) => {
    const g = new THREE.PlaneGeometry(w, h);
    const m = new THREE.MeshBasicMaterial({
      color: new THREE.Color(1, 0.97, 0.92).multiplyScalar(intensity),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(...pos);
    mesh.lookAt(0, 0, 0);
    scene.add(mesh);
    geos.push(g);
    mats.push(m);
  };
  panel(7, 0.7, 7, [-2.5, 3.2, 3.5]); // bande principale en haut à gauche
  panel(0.6, 6, 4, [3.5, 0.5, 2.5]); // bande verticale à droite
  panel(9, 3, 0.25, [0, 1.5, 7]); // grand panneau très doux face à la carte
  return {
    scene,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}

const SHEEN_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Bande de reflet irisée qui glisse selon l'inclinaison
const SHEEN_FRAGMENT = /* glsl */ `
  uniform vec2 uTilt;
  uniform float uStrength;
  varying vec2 vUv;
  void main() {
    vec2 p = vUv - 0.5;
    float d = dot(p, normalize(vec2(1.0, 0.62)));
    float pos = uTilt.x * 1.1 - uTilt.y * 0.7;
    float band = exp(-pow((d - pos) * 4.2, 2.0));
    float fine = exp(-pow((d - pos - 0.16) * 14.0, 2.0)) * 0.5;
    vec3 irid = 0.55 + 0.45 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + d * 1.6 + pos * 0.8));
    vec3 col = mix(vec3(1.0), irid, 0.8) * (band * 0.035 + fine * 0.03);
    gl_FragColor = vec4(col * uStrength, 1.0);
  }
`;

/* ---------------------------- Composant ---------------------------- */

export default function LoyaltyCard3D(props: LoyaltyCard3DProps) {
  const { firstName, lastName, qrValue, qrToken, active, memberSince } = props;
  const mountRef = useRef<HTMLDivElement>(null);
  const flippedRef = useRef(false);
  const [flipped, setFlipped] = useState(false);
  const [fallback, setFallback] = useState<{ front: string; back: string } | null>(null);

  const toggleFlip = () => {
    flippedRef.current = !flippedRef.current;
    setFlipped(flippedRef.current);
  };

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const p: LoyaltyCard3DProps = { firstName, lastName, qrValue, qrToken, active, memberSince };
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const frontCanvas = document.createElement("canvas");
    const backCanvas = document.createElement("canvas");
    frontCanvas.width = backCanvas.width = TEX_W;
    frontCanvas.height = backCanvas.height = TEX_H;

    let logo: HTMLImageElement | null = null;
    const family = () =>
      getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
    const paint = () => {
      drawFront(frontCanvas, p, family(), logo);
      drawBack(backCanvas, p, family(), logo);
    };
    paint();

    // ---------- Renderer (avec repli 2D si WebGL indisponible) ----------
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setFallback({ front: frontCanvas.toDataURL(), back: backCanvas.toDataURL() });
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    // Pas de tone mapping : on garde les couleurs vives de la marque
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const studio = buildStudio();
    const envTex = pmrem.fromScene(studio.scene, 0.02).texture;
    studio.dispose();
    scene.environment = envTex;

    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);

    const key = new THREE.DirectionalLight(0xffffff, 0.12);
    key.position.set(-4, 5, 3);
    scene.add(key);
    scene.add(new THREE.AmbientLight(0xffffff, 0.4));

    // ---------- Textures ----------
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const makeTex = (c: HTMLCanvasElement) => {
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = maxAniso;
      return t;
    };
    const frontTex = makeTex(frontCanvas);
    const backTex = makeTex(backCanvas);
    const refresh = () => {
      paint();
      frontTex.needsUpdate = true;
      backTex.needsUpdate = true;
    };

    const img = new Image();
    img.onload = () => {
      logo = img;
      refresh();
    };
    img.src = LOGO_SRC;
    document.fonts?.ready.then(refresh).catch(() => {});

    // ---------- Carte ----------
    const card = new THREE.Group();
    scene.add(card);

    // Pas de tranche 3D : vue de profil elle fait moins d'un pixel et
    // crée des pointillés sur les bords. Recto et verso sont très proches.
    const faceGeo = faceGeometry();

    // Impression : couleurs exactes, non modifiées par l'éclairage
    const frontMat = new THREE.MeshBasicMaterial({ map: frontTex });
    const front = new THREE.Mesh(faceGeo, frontMat);
    front.position.z = CARD_T / 2 + 0.0008;
    card.add(front);

    const backMat = new THREE.MeshBasicMaterial({ map: backTex });
    const back = new THREE.Mesh(faceGeo, backMat);
    back.rotation.y = Math.PI;
    back.position.z = -CARD_T / 2 - 0.0008;
    card.add(back);

    // Vernis : couche noire en mélange additif -> n'ajoute que les reflets
    // (environnement + reflet de la lampe + Fresnel sur les bords)
    const glossFrontMat = cleanAdditive(
      new THREE.MeshPhysicalMaterial({
        color: 0x000000,
        roughness: 0.5,
        clearcoat: 0.3,
        clearcoatRoughness: 0.3,
        envMapIntensity: 0.08,
        opacity: 0.35,
      }),
    );
    const glossFront = new THREE.Mesh(faceGeo, glossFrontMat);
    glossFront.position.z = CARD_T / 2 + 0.0012;
    card.add(glossFront);

    // Verso plus mat pour que le QR reste lisible par le scanner
    const glossBackMat = cleanAdditive(
      new THREE.MeshPhysicalMaterial({
        color: 0x000000,
        roughness: 0.7,
        envMapIntensity: 0.05,
        opacity: 0.4,
      }),
    );
    const glossBack = new THREE.Mesh(faceGeo, glossBackMat);
    glossBack.rotation.y = Math.PI;
    glossBack.position.z = -CARD_T / 2 - 0.0012;
    card.add(glossBack);

    const sheenUniforms = {
      uTilt: { value: new THREE.Vector2() },
      uStrength: { value: 1 },
    };
    const sheen = new THREE.Mesh(
      faceGeo,
      cleanAdditive(
        new THREE.ShaderMaterial({
          uniforms: sheenUniforms,
          vertexShader: SHEEN_VERTEX,
          fragmentShader: SHEEN_FRAGMENT,
        }),
      ),
    );
    sheen.position.z = CARD_T / 2 + 0.0018;
    card.add(sheen);

    // ---------- Taille ----------
    const resize = () => {
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const dW = (CARD_W * 1.07) / camera.aspect / (2 * t);
      const dH = (CARD_H * 1.16) / (2 * t);
      camera.position.set(0, 0, Math.max(dW, dH) + CARD_T);
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(mount);
    resize();

    // ---------- Interactions ----------
    const state = {
      hoverX: 0,
      hoverY: 0,
      tiltX: 0, // gyroscope
      tiltY: 0,
      dragging: false,
      dragMoved: false,
      startX: 0,
      startRot: 0,
      dragRot: 0,
      // Entrée en scène : la carte arrive de dos et se retourne vers nous
      rotY: reduceMotion ? 0 : -Math.PI * 1.15,
      rotX: reduceMotion ? 0 : 0.35,
      scale: reduceMotion ? 1 : 0.72,
    };

    // ---------- Gyroscope (téléphone) ----------
    let baseBeta: number | null = null;
    const onOrient = (e: DeviceOrientationEvent) => {
      if (e.gamma == null || e.beta == null) return;
      if (baseBeta == null) baseBeta = e.beta; // position de tenue naturelle
      // recalage lent de la position neutre
      baseBeta += (e.beta - baseBeta) * 0.01;
      const clamp = (v: number) => Math.max(-1, Math.min(1, v));
      state.tiltX = clamp(e.gamma / 25);
      state.tiltY = clamp((e.beta - baseBeta) / 25);
    };
    let gyroOn = false;
    const enableGyro = () => {
      if (gyroOn || reduceMotion) return;
      const DOE = window.DeviceOrientationEvent as unknown as {
        requestPermission?: () => Promise<"granted" | "denied">;
      };
      if (typeof DOE?.requestPermission === "function") {
        // iOS : autorisation demandée au premier toucher de la carte
        DOE.requestPermission()
          .then((res) => {
            if (res === "granted") {
              window.addEventListener("deviceorientation", onOrient);
              gyroOn = true;
            }
          })
          .catch(() => {});
      } else if ("DeviceOrientationEvent" in window) {
        window.addEventListener("deviceorientation", onOrient);
        gyroOn = true;
      }
    };
    // Android / navigateurs sans autorisation : actif tout de suite
    if (
      !reduceMotion &&
      typeof (window.DeviceOrientationEvent as unknown as { requestPermission?: unknown })
        ?.requestPermission !== "function"
    ) {
      enableGyro();
    }

    const el = renderer.domElement;
    el.style.touchAction = "pan-y";
    el.style.cursor = "grab";

    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      state.hoverX = ((e.clientX - r.left) / r.width) * 2 - 1;
      state.hoverY = ((e.clientY - r.top) / r.height) * 2 - 1;
      if (state.dragging) {
        const dx = e.clientX - state.startX;
        if (Math.abs(dx) > 6) state.dragMoved = true;
        state.dragRot = state.startRot + (dx / r.width) * Math.PI * 1.4;
      }
    };
    const onDown = (e: PointerEvent) => {
      state.dragging = true;
      state.dragMoved = false;
      state.startX = e.clientX;
      state.startRot = flippedRef.current ? Math.PI : 0;
      state.dragRot = state.startRot;
      el.style.cursor = "grabbing";
      el.setPointerCapture?.(e.pointerId);
    };
    const onUp = () => {
      enableGyro();
      if (!state.dragging) return;
      state.dragging = false;
      el.style.cursor = "grab";
      let nextFlipped = flippedRef.current;
      if (!state.dragMoved) {
        nextFlipped = !nextFlipped; // simple tap = retourner
      } else {
        // aligne sur la face la plus proche
        const turns = Math.round(state.dragRot / Math.PI);
        nextFlipped = Math.abs(turns) % 2 === 1;
        // conserve l'angle continu pour éviter un demi-tour inverse
        state.rotY = state.rotY - turns * Math.PI + (nextFlipped ? Math.PI : 0);
      }
      flippedRef.current = nextFlipped;
      setFlipped(nextFlipped);
    };
    // Défilement vertical de la page (touch-action: pan-y) : on annule sans retourner
    const onCancel = () => {
      state.dragging = false;
      el.style.cursor = "grab";
      state.hoverX = 0;
      state.hoverY = 0;
    };
    const onLeave = () => {
      state.hoverX = 0;
      state.hoverY = 0;
    };
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onCancel);
    el.addEventListener("pointerleave", onLeave);

    // ---------- Boucle d'animation ----------
    let raf = 0;
    let visible = true;
    let last = performance.now();
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && !raf) {
        last = performance.now();
        raf = requestAnimationFrame(tick);
      }
    });
    io.observe(mount);

    function tick(now: number) {
      raf = 0;
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const isBack = flippedRef.current;
      const k = 1 - Math.exp(-dt * 7);

      // Au verso : carte presque à plat pour faciliter le scan du QR
      const tiltAmp = isBack ? 0.06 : 0.3;
      const idle = reduceMotion || state.dragging ? 0 : now / 1000;
      const floatX = isBack || reduceMotion ? 0 : Math.sin(idle * 0.7) * 0.05;
      const floatY = isBack || reduceMotion ? 0 : Math.sin(idle * 0.5) * 0.09;

      const baseY = state.dragging ? state.dragRot : isBack ? Math.PI : 0;
      const inputX = state.hoverX + state.tiltX;
      const inputY = state.hoverY + state.tiltY;
      const targetY = baseY + inputX * tiltAmp + floatY;
      const targetX = inputY * tiltAmp * 0.8 + floatX;

      // Entrée en scène plus lente et souple que les mouvements normaux
      const kIntro = state.scale < 0.98 ? 1 - Math.exp(-dt * 3.2) : k;
      state.rotY += (targetY - state.rotY) * (state.dragging ? 0.35 : kIntro);
      state.rotX += (targetX - state.rotX) * kIntro;
      state.scale += (1 - state.scale) * (1 - Math.exp(-dt * 3.5));
      card.rotation.set(state.rotX, state.rotY, 0);
      card.scale.setScalar(state.scale);
      card.position.y = reduceMotion || isBack ? 0 : Math.sin(idle * 1.1) * 0.025;

      const facingFront = Math.cos(state.rotY) > 0;
      sheen.visible = facingFront;
      sheenUniforms.uTilt.value.set(Math.sin(state.rotY), state.rotX);
      sheenUniforms.uStrength.value = Math.max(0, Math.cos(state.rotY));

      renderer.render(scene, camera);
      if (visible && !document.hidden) raf = requestAnimationFrame(tick);
    }
    const onVisibility = () => {
      if (!document.hidden && visible && !raf) {
        last = performance.now();
        raf = requestAnimationFrame(tick);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("deviceorientation", onOrient);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onCancel);
      el.removeEventListener("pointerleave", onLeave);
      img.onload = null;
      faceGeo.dispose();
      frontMat.dispose();
      backMat.dispose();
      glossFrontMat.dispose();
      glossBackMat.dispose();
      (sheen.material as THREE.Material).dispose();
      frontTex.dispose();
      backTex.dispose();
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      el.remove();
    };
  }, [firstName, lastName, qrValue, qrToken, active, memberSince]);

  const label = flipped
    ? `Verso de la carte de fidélité TaïTaï : QR code ${qrToken}`
    : `Carte de fidélité TaïTaï de ${firstName} ${lastName}, ${active ? "active" : "en attente"}`;

  return (
    <div className="flex flex-col items-center">
      <div className="relative w-full">
        {/* Ombre portée au sol */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-[14%] bottom-[4%] h-[12%] rounded-[50%] bg-orange-900/25 blur-xl dark:bg-black/60"
        />
        {fallback ? (
          <button
            type="button"
            onClick={toggleFlip}
            className="relative block aspect-[1.45] w-full cursor-pointer p-[5%]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={flipped ? fallback.back : fallback.front}
              alt={label}
              className="w-full rounded-[4%] shadow-2xl"
            />
          </button>
        ) : (
          <div
            ref={mountRef}
            role="img"
            aria-label={label}
            className="relative aspect-[1.45] w-full"
          />
        )}
      </div>

      <button
        type="button"
        onClick={toggleFlip}
        aria-pressed={flipped}
        className="mt-1 inline-flex items-center gap-2 rounded-full bg-gray-900 px-4 py-2 text-xs font-semibold text-white shadow-md transition hover:bg-gray-800 active:scale-[0.98] dark:bg-white dark:text-gray-900"
      >
        {flipped ? <RotateCcw className="size-4" /> : <QrCode className="size-4" />}
        {flipped ? "Voir le recto" : "Afficher mon QR code"}
      </button>
      <p className="mt-2 text-center text-[11px] text-gray-500 dark:text-gray-400">
        Touchez ou faites glisser la carte pour la retourner
      </p>
    </div>
  );
}
