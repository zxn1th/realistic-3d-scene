import * as THREE from "three";

export interface SceneApi {
  dispose(): void;
  setWalking(w: boolean): void;
  setGaze(g: boolean): void;
  setBreeze(level: 0 | 1 | 2): void;
}

/* ------------------------------------------------------------------ */
/* palette — ink monochrome with a whisper of warm lamplight           */
/* ------------------------------------------------------------------ */
const SKY_TOP = 0x04060a;
const SKY_MID = 0x2b343a;
const SKY_LOW = 0x8d989c;
const FOG_COLOR = 0x879296;

const BRICKS = [0x22272b, 0x282e33, 0x1d2226, 0x2e353a];
const TRIM = 0xb7bec1;
const ROAD = 0x3b4145;
const WALK = 0x9aa2a5;
const CURB = 0x767e82;
const TRUNK = 0x2a2622;
const LEAVES = [0x66756a, 0x78887b, 0x8b9b8c, 0x5d6c62];
const LAMP_METAL = 0x141618;
const GLOW = 0xffe3b0;
const WIN_LIT = 0xf6e3ba;
const WIN_DARK = 0x0e1114;
const CLOUD = 0xf3f6f7;

/* ------------------------------------------------------------------ */
/* tiny seeded rng so the lane always looks the same                   */
/* ------------------------------------------------------------------ */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SEG_LEN = 16;
const SEG_COUNT = 7;
const TOTAL_LEN = SEG_LEN * SEG_COUNT;

export function createScene(canvas: HTMLCanvasElement): SceneApi {
  const rng = mulberry32(20260214);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(FOG_COLOR, 16, 62);

  const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 400);
  camera.position.set(0.7, 1.68, 9);

  /* ----------------------------- lights ---------------------------- */
  scene.add(new THREE.HemisphereLight(0xd6dde0, 0x14171a, 0.85));
  const sun = new THREE.DirectionalLight(0xffffff, 1.05);
  sun.position.set(26, 48, -18);
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xaebfc6, 0.28);
  fill.position.set(-20, 12, 10);
  scene.add(fill);

  /* ------------------------------ sky ------------------------------ */
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(220, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        top: { value: new THREE.Color(SKY_TOP) },
        mid: { value: new THREE.Color(SKY_MID) },
        low: { value: new THREE.Color(SKY_LOW) },
      },
      vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        varying vec3 vP; uniform vec3 top; uniform vec3 mid; uniform vec3 low;
        void main(){
          float h = normalize(vP).y;
          vec3 col = h > 0.0 ? mix(mid, top, pow(clamp(h,0.0,1.0), 0.55))
                             : mix(mid, low, pow(clamp(-h,0.0,1.0), 0.5));
          gl_FragColor = vec4(col, 1.0);
        }`,
    })
  );
  scene.add(sky);

  /* --------------------------- glow sprite ------------------------- */
  const glowTex = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d")!;
    const grad = g.createRadialGradient(64, 64, 2, 64, 64, 64);
    grad.addColorStop(0, "rgba(255,236,196,0.95)");
    grad.addColorStop(0.28, "rgba(255,224,164,0.42)");
    grad.addColorStop(1, "rgba(255,220,150,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();

  /* ----------------------- shared geometries ----------------------- */
  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
  const mat = (color: number, rough = 0.95) =>
    new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.02 });

  /* animated registries */
  const foliages: { obj: THREE.Group; phase: number; amp: number }[] = [];
  const litWindows: THREE.MeshStandardMaterial[] = [];
  const glowSprites: THREE.Sprite[] = [];
  const clouds: { obj: THREE.Group; speed: number; bob: number; phase: number }[] = [];
  let clockMinute: THREE.Object3D | null = null;
  let clockHour: THREE.Object3D | null = null;

  /* --------------------------- townhouse --------------------------- */
  function makeTownhouse(): THREE.Group {
    const g = new THREE.Group();
    const h = 6 + rng() * 3.2;
    const brick = mat(BRICKS[Math.floor(rng() * BRICKS.length)]);

    const body = new THREE.Mesh(box(2.5, h, 4.4), brick);
    body.position.set(-5.7, h / 2, 0);
    g.add(body);

    /* cornice + base trim */
    const cornice = new THREE.Mesh(box(2.8, 0.28, 4.7), mat(TRIM, 0.8));
    cornice.position.set(-5.7, h + 0.1, 0);
    g.add(cornice);
    const base = new THREE.Mesh(box(2.62, 0.5, 4.5), mat(0x171b1e));
    base.position.set(-5.7, 0.25, 0);
    g.add(base);

    /* bay window stack */
    const bayH = h * 0.78;
    const bay = new THREE.Mesh(box(0.8, bayH, 1.9), brick.clone());
    bay.position.set(-4.25, 0.7 + bayH / 2, 0.6);
    g.add(bay);

    /* windows on the bay, facing the street (+x) */
    const rows = 3;
    for (let r = 0; r < rows; r++) {
      for (let cI = 0; cI < 2; cI++) {
        const lit = rng() > 0.52;
        const m = lit
          ? new THREE.MeshStandardMaterial({
              color: 0x332c1e,
              emissive: WIN_LIT,
              emissiveIntensity: 1.15 + rng() * 0.5,
              roughness: 0.6,
            })
          : mat(WIN_DARK, 0.35);
        if (lit) litWindows.push(m);
        const w = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.92), m);
        w.rotation.y = Math.PI / 2;
        w.position.set(-3.79, 1.35 + r * (bayH / 3.1), 0.2 + cI * 0.82);
        g.add(w);
        /* frame */
        const fr = new THREE.Mesh(box(0.04, 1.02, 0.72), mat(TRIM, 0.8));
        fr.position.set(-3.85, 1.35 + r * (bayH / 3.1), 0.2 + cI * 0.82);
        g.add(fr);
      }
    }

    /* side windows on the main facade */
    for (let r = 0; r < 3; r++) {
      const lit = rng() > 0.7;
      const m = lit
        ? new THREE.MeshStandardMaterial({ color: 0x332c1e, emissive: WIN_LIT, emissiveIntensity: 1.0, roughness: 0.6 })
        : mat(WIN_DARK, 0.35);
      if (lit) litWindows.push(m);
      const w = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 1.0), m);
      w.rotation.y = Math.PI / 2;
      w.position.set(-4.43, 1.5 + r * 1.9, -1.45);
      g.add(w);
    }

    /* stoop steps + rails */
    for (let s = 0; s < 3; s++) {
      const step = new THREE.Mesh(box(1.1 - s * 0.12, 0.16, 1.1), mat(0x8b9295, 0.85));
      step.position.set(-4.15 + s * 0.18, 0.08 + (2 - s) * 0.16, -1.45);
      g.add(step);
    }
    for (const dz of [-0.5, 0.5]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.1, 6), mat(0x101214));
      rail.rotation.z = 0.5;
      rail.position.set(-4.3, 0.75, -1.45 + dz);
      g.add(rail);
    }

    /* chimney */
    const chim = new THREE.Mesh(box(0.4, 1.1, 0.5), brick);
    chim.position.set(-6.2, h + 0.6, 1.2);
    g.add(chim);

    return g;
  }

  /* ------------------------------ tree ----------------------------- */
  function makeTree(scale = 1): THREE.Group {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09 * scale, 0.15 * scale, 2.3 * scale, 7),
      mat(TRUNK)
    );
    trunk.position.y = 1.15 * scale;
    g.add(trunk);

    const fol = new THREE.Group();
    const blobs = 4 + Math.floor(rng() * 3);
    for (let i = 0; i < blobs; i++) {
      const r = (0.75 + rng() * 0.85) * scale;
      const m = mat(LEAVES[Math.floor(rng() * LEAVES.length)]);
      m.flatShading = true;
      const b = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), m);
      b.position.set((rng() - 0.5) * 1.7 * scale, (rng() * 1.5 + 0.4) * scale, (rng() - 0.5) * 1.7 * scale);
      fol.add(b);
    }
    fol.position.y = 2.6 * scale;
    g.add(fol);
    foliages.push({ obj: fol, phase: rng() * Math.PI * 2, amp: 0.025 + rng() * 0.02 });
    return g;
  }

  /* ------------------------------ lamp ----------------------------- */
  function makeLamp(withLight: boolean): THREE.Group {
    const g = new THREE.Group();
    const metal = mat(LAMP_METAL, 0.6);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.3, 10), metal);
    base.position.y = 0.15;
    g.add(base);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 3.0, 8), metal);
    pole.position.y = 1.75;
    g.add(pole);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.12, 8), metal);
    collar.position.y = 3.26;
    g.add(collar);

    const lanternMat = new THREE.MeshStandardMaterial({
      color: 0x2a2417,
      emissive: GLOW,
      emissiveIntensity: 2.4,
      roughness: 0.4,
    });
    const lantern = new THREE.Mesh(box(0.26, 0.36, 0.26), lanternMat);
    lantern.position.y = 3.5;
    g.add(lantern);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.22, 4), metal);
    cap.position.y = 3.8;
    cap.rotation.y = Math.PI / 4;
    g.add(cap);

    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xffdfa6,
        transparent: true,
        opacity: 0.6,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    sprite.scale.setScalar(2.6);
    sprite.position.y = 3.52;
    g.add(sprite);
    glowSprites.push(sprite);

    if (withLight) {
      const pl = new THREE.PointLight(GLOW, 7, 11, 2);
      pl.position.y = 3.5;
      g.add(pl);
    }
    return g;
  }

  /* --------------------------- clock post -------------------------- */
  function makeClock(): THREE.Group {
    const g = new THREE.Group();
    const metal = mat(LAMP_METAL, 0.6);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 3.4, 8), metal);
    pole.position.y = 1.7;
    g.add(pole);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.1, 24), metal);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 3.7;
    g.add(rim);
    const face = new THREE.Mesh(
      new THREE.CircleGeometry(0.36, 24),
      new THREE.MeshStandardMaterial({ color: 0xe9ecee, emissive: 0xcfd6d8, emissiveIntensity: 0.28, roughness: 0.5 })
    );
    face.position.set(0, 3.7, 0.06);
    g.add(face);

    const handMat = mat(0x101315, 0.5);
    const minute = new THREE.Mesh(box(0.03, 0.3, 0.02), handMat);
    minute.geometry.translate(0, 0.13, 0);
    minute.position.set(0, 3.7, 0.08);
    g.add(minute);
    const hour = new THREE.Mesh(box(0.035, 0.2, 0.02), handMat);
    hour.geometry.translate(0, 0.08, 0);
    hour.position.set(0, 3.7, 0.09);
    hour.rotation.z = -1.9;
    g.add(hour);
    clockMinute = minute;
    clockHour = hour;
    return g;
  }

  /* --------------------------- power line -------------------------- */
  function makeWire(y1: number, z: number): THREE.Mesh {
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-4.6, y1, z),
      new THREE.Vector3(0, Math.min(y1, 3.4) - 0.9, z),
      new THREE.Vector3(4.7, 3.35, z)
    );
    return new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.012, 4), mat(0x0c0e10, 0.7));
  }

  /* ---------------------------- segment ---------------------------- */
  function buildSegment(index: number): THREE.Group {
    const g = new THREE.Group();

    /* left — townhouses */
    const h1 = makeTownhouse();
    h1.position.z = -2.5;
    g.add(h1);
    const h2 = makeTownhouse();
    h2.position.z = -9.5;
    g.add(h2);
    if (rng() > 0.45) {
      const gap = makeTree(0.8);
      gap.position.set(-4.3, 0, -6);
      g.add(gap);
    }

    /* right — trees, porch walls, lamps */
    const treeCount = 3 + Math.floor(rng() * 2);
    for (let i = 0; i < treeCount; i++) {
      const t = makeTree(1 + rng() * 0.5);
      t.position.set(5.1 + rng() * 0.8, 0, -1.5 - i * (13 / treeCount) + rng());
      g.add(t);
    }
    const lowWall = new THREE.Mesh(box(1.2, 0.7, 12), mat(BRICKS[Math.floor(rng() * BRICKS.length)]));
    lowWall.position.set(6.4, 0.35, -7);
    g.add(lowWall);

    const lamp = makeLamp(index % 2 === 0);
    lamp.position.set(4.25, 0, -4);
    g.add(lamp);

    if (index === 1) {
      const clock = makeClock();
      clock.position.set(3.9, 0, -11);
      clock.rotation.y = -0.35;
      g.add(clock);
    }

    if (rng() > 0.35) g.add(makeWire(6 + rng() * 2, -5.5));

    /* road dashes */
    for (let d = 0; d < 4; d++) {
      const dash = new THREE.Mesh(box(0.12, 0.02, 1.4), mat(0xc9cfd2, 0.8));
      dash.position.set(0, 0.015, -1.5 - d * 4);
      g.add(dash);
    }
    return g;
  }

  /* ------------------------- static street ------------------------- */
  const street = new THREE.Group();
  const road = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 260), mat(ROAD));
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0, -110);
  street.add(road);
  for (const sx of [-1, 1]) {
    const walk = new THREE.Mesh(box(2.6, 0.14, 260), mat(WALK, 0.9));
    walk.position.set(sx * 4.6, 0.07, -110);
    street.add(walk);
    const curb = new THREE.Mesh(box(0.22, 0.18, 260), mat(CURB, 0.9));
    curb.position.set(sx * 3.42, 0.09, -110);
    street.add(curb);
  }
  scene.add(street);

  const segments: THREE.Group[] = [];
  for (let i = 0; i < SEG_COUNT; i++) {
    const seg = buildSegment(i);
    seg.position.z = 10 - i * SEG_LEN;
    segments.push(seg);
    scene.add(seg);
  }

  /* ----------------------------- clouds ---------------------------- */
  const cloudMat = new THREE.MeshStandardMaterial({ color: CLOUD, roughness: 1, flatShading: true });
  const cloudMatShade = cloudMat.clone();
  cloudMatShade.color.set(0xdde3e5);
  function makeCloud(): THREE.Group {
    const g = new THREE.Group();
    const n = 10 + Math.floor(rng() * 10);
    const R = 3 + rng() * 5;
    for (let i = 0; i < n; i++) {
      const r = R * (0.35 + rng() * 0.55);
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), rng() > 0.3 ? cloudMat : cloudMatShade);
      const a = rng() * Math.PI * 2;
      const rad = rng() * R * 0.9;
      m.position.set(Math.cos(a) * rad, (rng() - 0.35) * R * 0.5, Math.sin(a) * rad * 0.7);
      g.add(m);
    }
    return g;
  }
  for (let i = 0; i < 11; i++) {
    const cl = makeCloud();
    cl.position.set((rng() - 0.5) * 170, 26 + rng() * 38, -40 - rng() * 130);
    scene.add(cl);
    clouds.push({ obj: cl, speed: 0.5 + rng() * 0.9, bob: rng() * Math.PI * 2, phase: 0.4 + rng() * 0.5 });
  }

  /* ------------------------------ dust ----------------------------- */
  const DUST_N = 260;
  const dustPos = new Float32Array(DUST_N * 3);
  const dustVel = new Float32Array(DUST_N);
  for (let i = 0; i < DUST_N; i++) {
    dustPos[i * 3] = (rng() - 0.5) * 9;
    dustPos[i * 3 + 1] = 0.3 + rng() * 4.5;
    dustPos[i * 3 + 2] = 8 - rng() * 46;
    dustVel[i] = 0.06 + rng() * 0.12;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(
    dustGeo,
    new THREE.PointsMaterial({
      color: 0xe6edef,
      size: 0.045,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    })
  );
  scene.add(dust);

  /* ------------------------- interaction state --------------------- */
  let walking = true;
  let gazing = false;
  let breeze = 1;
  const BREEZE = [0.3, 1, 2.1];

  let travel = 0;
  let dist = 0;
  let walkFactor = 1;
  let gazeFactor = 0;

  /* drag-to-look */
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let yawT = 0;
  let pitchT = 0;
  let yaw = 0;
  let pitch = 0;
  let mouseX = 0;
  let mouseY = 0;

  const onDown = (e: PointerEvent) => {
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    mouseX = (e.clientX / window.innerWidth) * 2 - 1;
    mouseY = (e.clientY / window.innerHeight) * 2 - 1;
    if (!dragging) return;
    yawT = THREE.MathUtils.clamp(yawT - (e.clientX - lastX) * 0.0028, -0.7, 0.7);
    pitchT = THREE.MathUtils.clamp(pitchT + (e.clientY - lastY) * 0.0022, -0.25, 0.55);
    lastX = e.clientX;
    lastY = e.clientY;
  };
  const onUp = () => {
    dragging = false;
  };
  canvas.addEventListener("pointerdown", onDown);
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);

  /* ------------------------------ sizing --------------------------- */
  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener("resize", resize);

  /* ------------------------------ loop ----------------------------- */
  const clock = new THREE.Clock();
  const streetTarget = new THREE.Vector3(0, 2.35, -26);
  const skyTarget = new THREE.Vector3(0, 38, -72);
  const tmpLook = new THREE.Vector3();
  let elapsed = 0;

  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    elapsed += dt;
    const bf = BREEZE[breeze];

    walkFactor += ((walking ? 1 : 0) - walkFactor) * Math.min(dt * 2.2, 1);
    gazeFactor += ((gazing ? 1 : 0) - gazeFactor) * Math.min(dt * 1.8, 1);

    const step = dt * 0.95 * walkFactor;
    dist += step;
    travel += step;
    if (travel > TOTAL_LEN) travel -= TOTAL_LEN; /* the lane is periodic */
    const camZ = 9 - travel;

    /* recycle segments behind the camera */
    for (const seg of segments) {
      if (seg.position.z > camZ + 15) seg.position.z -= TOTAL_LEN;
    }

    /* camera pose: gentle stroll bob + sway */
    camera.position.z = camZ;
    camera.position.y = 1.68 + Math.sin(dist * 0.85) * 0.035 * walkFactor;
    camera.position.x = 0.7 + Math.sin(dist * 0.21) * 0.18;

    /* eased look offsets */
    if (!dragging) {
      yawT *= 1 - Math.min(dt * 0.6, 1);
      pitchT *= 1 - Math.min(dt * 0.6, 1);
    }
    yaw += (yawT - yaw) * Math.min(dt * 5, 1);
    pitch += (pitchT - pitch) * Math.min(dt * 5, 1);

    /* targets are stored relative to the camera; project into world space */
    tmpLook.lerpVectors(streetTarget, skyTarget, gazeFactor);
    camera.lookAt(
      tmpLook.x + yaw * 14 + mouseX * 0.6,
      tmpLook.y + pitch * 10 - mouseY * 0.4,
      camZ + tmpLook.z
    );

    /* trees sway */
    for (const f of foliages) {
      f.obj.rotation.z = Math.sin(elapsed * 0.6 * bf + f.phase) * f.amp;
      f.obj.rotation.x = Math.cos(elapsed * 0.45 * bf + f.phase) * f.amp * 0.7;
    }

    /* windows breathe */
    for (let i = 0; i < litWindows.length; i++) {
      litWindows[i].emissiveIntensity = 1.1 + Math.sin(elapsed * 0.7 + i * 1.7) * 0.22;
    }
    /* lamp glow pulse */
    for (let i = 0; i < glowSprites.length; i++) {
      const s = glowSprites[i];
      const p = 1 + Math.sin(elapsed * 1.3 + i * 2.4) * 0.07;
      s.scale.setScalar(2.6 * p);
      (s.material as THREE.SpriteMaterial).opacity = 0.55 + Math.sin(elapsed * 2.1 + i) * 0.08;
    }

    /* clouds drift */
    for (const c of clouds) {
      c.obj.position.x += dt * c.speed * bf;
      c.obj.position.y += Math.sin(elapsed * 0.15 + c.bob) * dt * 0.12;
      if (c.obj.position.x > 110) c.obj.position.x = -110;
      if (c.obj.position.z > camZ - 25) c.obj.position.z -= 150;
    }

    /* dust floats */
    const pos = dustGeo.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < DUST_N; i++) {
      let y = pos.getY(i) + dustVel[i] * dt * (0.6 + bf * 0.4);
      let x = pos.getX(i) + Math.sin(elapsed * 0.4 + i) * dt * 0.05;
      let z = pos.getZ(i);
      if (y > 5) y = 0.3;
      if (z > camZ + 6) z -= 46;
      pos.setY(i, y);
      pos.setX(i, x);
      pos.setZ(i, z);
    }
    pos.needsUpdate = true;

    /* clock ticks */
    if (clockMinute) clockMinute.rotation.z = -elapsed * (Math.PI * 2) / 90;
    if (clockHour) clockHour.rotation.z = -1.9 - elapsed * 0.004;

    renderer.render(scene, camera);
  });

  /* ----------------------------- dispose --------------------------- */
  function dispose() {
    renderer.setAnimationLoop(null);
    canvas.removeEventListener("pointerdown", onDown);
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("resize", resize);
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const material = (m as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(material)) material.forEach((x) => x.dispose());
      else if (material) material.dispose();
    });
    glowTex.dispose();
    renderer.dispose();
  }

  return {
    dispose,
    setWalking: (w) => (walking = w),
    setGaze: (g) => (gazing = g),
    setBreeze: (l) => (breeze = l),
  };
}
