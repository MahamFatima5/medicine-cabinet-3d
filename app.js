import * as THREE from "three";
import { OrbitControls } from "https://cdn.jsdelivr.net/npm/three@0.128.0/examples/jsm/controls/OrbitControls.js";

// ---------- Settings ----------
const STORAGE_KEY = "medicineCabinet3D";
const ROWS = 4;
const COLS = 5;
const PER_CABINET = ROWS * COLS;   // 20 boxes per cabinet
const TOTAL = PER_CABINET * 2;     // 40 boxes in both cabinets

const PITCH_X = 2.1;               // distance between box centres
const PITCH_Y = 2.2;               // distance between shelves
const INNER_W = COLS * PITCH_X;    // width inside one cabinet
const DEPTH = 2.4;                 // cabinet depth
const CAB_X = [-6.2, 6.2];         // left and right cabinet centres
const PLATE_W = PITCH_X - 0.2;     // width of each name plate
const BOTTLE_SCALE = 0.55;

const STATUS_TEXT = { Safe: "Safe", "Expiring soon": "Soon", Expired: "Expired", Unreadable: "Unclear", Unknown: "Unknown" };
const STATUS_COLOR = { Safe: "#2e7d32", "Expiring soon": "#e65100", Expired: "#d32f2f", Unreadable: "#757575", Unknown: "#757575" };

// Fill order: left cabinet first, shelf 1 from the right, shelf 2 from the left, and so on.
const FILL_ORDER = [];
for (let cab = 0; cab < 2; cab++) {
  for (let row = 0; row < ROWS; row++) {
    const cols = row % 2 === 0 ? [4, 3, 2, 1, 0] : [0, 1, 2, 3, 4];
    cols.forEach((col) => FILL_ORDER.push(cab * PER_CABINET + row * COLS + col));
  }
}

// Shown on the first visit so the cabinet is never empty.
const DEMO = [
  { medicine: "Paracetamol 500 mg", expiry: "03/2027", status: "Safe",
    explanation: "Take 1 to 2 tablets every 4 to 6 hours. Do not take more than 8 tablets in one day.",
    printed: "PARACETAMOL 500 mg\nTABLETS\nBatch No: PT2291  Exp: 03/2027" },
  { medicine: "Amoxicillin 250 mg", expiry: "08/2020", status: "Expired",
    explanation: "Take 1 capsule three times a day after food, for five days.",
    printed: "AMOXICILLIN 250 mg\nCAPSULES\nBatch No: A64410  Exp: 08/2020" },
  { medicine: "Cough syrup", expiry: "09/2026", status: "Expiring soon",
    explanation: "Take 5 ml three times a day. Shake well before use.",
    printed: "COUGH SYRUP\nBatch No: CS118  Exp: 09/2026" },
  { medicine: "Ibuprofen 400 mg", expiry: "12/2027", status: "Safe",
    explanation: "Take 1 tablet with food when needed. Do not take more than 3 tablets in 24 hours.",
    printed: "IBUPROFEN 400 mg\nTABLETS\nBatch No: IB770  Exp: 12/2027" },
];

// ---------- State ----------
const slots = new Array(TOTAL).fill(null);   // bottle group in each box, or null
const plates = new Array(TOTAL).fill(null);  // name plate in each box

// ---------- Layout helpers ----------
// Shelf k = 0 is the bottom board. Shelf k = ROWS is the top board.
function shelfY(k) { return 0.1 + k * PITCH_Y; }
// Row 0 is the top row of a cabinet
function rowOf(i) { return Math.floor((i % PER_CABINET) / COLS); }
function shelfIndex(i) { return ROWS - 1 - rowOf(i); }
function slotBottomY(i) { return shelfY(shelfIndex(i)) + 0.1; }
function slotX(i) {
  const cab = Math.floor(i / PER_CABINET);
  const col = i % COLS;
  return CAB_X[cab] - INNER_W / 2 + (col + 0.5) * PITCH_X;
}

// ---------- Scene ----------
const holder = document.getElementById("scene");
const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
camera.position.set(0, 5.2, 28);

// alpha: true lets the CSS grid background show through the canvas
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setClearColor(0x000000, 0);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
holder.appendChild(renderer.domElement);

function resize() {
  const w = holder.clientWidth;
  const h = holder.clientHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener("resize", resize);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.enablePan = false;
controls.target.set(0, 4.6, 0);
controls.minDistance = 14;
controls.maxDistance = 42;
controls.minPolarAngle = Math.PI * 0.3;
controls.maxPolarAngle = Math.PI * 0.6;
// No azimuth limits: the cabinet can be rotated a full 360 degrees

scene.add(new THREE.HemisphereLight(0xffffff, 0xd9f5ec, 1.1));
const key = new THREE.DirectionalLight(0xfff4e6, 0.9);
key.position.set(6, 14, 12);
scene.add(key);
const warm = new THREE.PointLight(0xffd9a0, 0.6, 40);
warm.position.set(0, 6, 8);
scene.add(warm);

// ---------- Materials ----------
function woodTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const g = canvas.getContext("2d");
  g.fillStyle = "#c08a5c";
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 46; i++) {
    const y = Math.random() * 512;
    g.strokeStyle = `rgba(90, 50, 20, ${0.06 + Math.random() * 0.12})`;
    g.lineWidth = 1 + Math.random() * 3;
    g.beginPath();
    g.moveTo(0, y);
    g.bezierCurveTo(128, y + Math.random() * 20 - 10, 384, y + Math.random() * 20 - 10, 512, y);
    g.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

const woodMat = new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.7 });
const insideMat = new THREE.MeshStandardMaterial({ color: 0xf6ece0, roughness: 0.95 });
const glassMat = new THREE.MeshStandardMaterial({ color: 0xbfe9df, transparent: true, opacity: 0.32, roughness: 0.08 });

function addBox(w, h, d, x, y, z, mat) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  scene.add(mesh);
  return mesh;
}

// ---------- Name plates ----------
function splitLines(text) {
  const words = String(text).split(" ");
  let first = words[0];
  let i = 1;
  while (i < words.length && (first + " " + words[i]).length <= 14) {
    first += " " + words[i];
    i++;
  }
  return i < words.length ? [first, words.slice(i).join(" ")] : [first];
}

function nameTexture(text, muted) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const g = canvas.getContext("2d");
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, 512, 128);
  g.strokeStyle = "#cfd8dc";
  g.lineWidth = 6;
  g.strokeRect(3, 3, 506, 122);
  g.fillStyle = muted ? "#90a4ae" : "#1b3b36";
  g.font = "bold 40px Arial";
  g.textAlign = "center";
  g.textBaseline = "middle";
  const lines = splitLines(text);
  lines.forEach((line, n) => {
    g.fillText(line, 256, 64 + (n - (lines.length - 1) / 2) * 42);
  });
  return new THREE.CanvasTexture(canvas);
}

function plateSet(i, text, muted) {
  const plate = plates[i];
  if (!plate) return;
  plate.material.map.dispose();
  plate.material.map = nameTexture(text, muted);
  plate.material.needsUpdate = true;
}

// ---------- Cabinets ----------
function buildCabinets() {
  CAB_X.forEach((cx) => {
    const cabW = INNER_W + 0.5;
    addBox(cabW, 9, 0.2, cx, 4.5, -DEPTH / 2 + 0.1, insideMat);                      // back panel
    addBox(0.25, 9, DEPTH, cx - INNER_W / 2 - 0.125, 4.5, 0, woodMat);              // left wall
    addBox(0.25, 9, DEPTH, cx + INNER_W / 2 + 0.125, 4.5, 0, woodMat);              // right wall
    addBox(cabW, 0.2, DEPTH, cx, shelfY(0), 0, woodMat);                             // bottom board
    addBox(cabW, 0.2, DEPTH, cx, shelfY(ROWS), 0, woodMat);                          // top board

    for (let k = 1; k < ROWS; k++) {                                                 // glass shelves
      addBox(INNER_W, 0.2, DEPTH - 0.2, cx, shelfY(k), 0, glassMat);
    }
    for (let k = 0; k < ROWS; k++) {                                                 // glass dividers
      for (let c = 1; c < COLS; c++) {
        addBox(0.12, 2.0, DEPTH - 0.6, cx - INNER_W / 2 + c * PITCH_X, shelfY(k) + 1.1, 0, glassMat);
      }
    }
  });

  // One name plate per box, placed at the top of each box
  for (let i = 0; i < TOTAL; i++) {
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(PLATE_W, 0.5),
      new THREE.MeshBasicMaterial({ map: nameTexture("Empty", true) })
    );
    plate.position.set(slotX(i), slotBottomY(i) + 1.7, 1.05);
    scene.add(plate);
    plates[i] = plate;
  }
}

// ---------- Bottles ----------
const bottleGeo = new THREE.LatheGeometry(
  [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.5, 0),
    new THREE.Vector2(0.5, 1.1),
    new THREE.Vector2(0.38, 1.35),
    new THREE.Vector2(0.22, 1.5),
    new THREE.Vector2(0.22, 1.75),
    new THREE.Vector2(0, 1.75),
  ],
  48
);
const amberMat = new THREE.MeshStandardMaterial({ color: 0xb5651d, roughness: 0.15, transparent: true, opacity: 0.92 });
const capMat = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.4 });
const capGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.35, 32);
const labelGeo = new THREE.PlaneGeometry(0.9, 0.6);

function statusTexture(status) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 170;
  const g = canvas.getContext("2d");
  const color = STATUS_COLOR[status] || STATUS_COLOR.Unknown;
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, 256, 170);
  g.fillStyle = color;
  g.fillRect(0, 0, 256, 34);
  g.font = "bold 58px Arial";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = color;
  g.fillText(STATUS_TEXT[status] || "Unknown", 128, 112);
  return new THREE.CanvasTexture(canvas);
}

function makeBottle(med, i, animateIn) {
  const bottom = slotBottomY(i);
  const group = new THREE.Group();

  const body = new THREE.Mesh(bottleGeo, amberMat);
  const cap = new THREE.Mesh(capGeo, capMat);
  cap.position.y = 1.92;

  const labelMat = new THREE.MeshStandardMaterial({ map: statusTexture(med.status), roughness: 0.6 });
  const front = new THREE.Mesh(labelGeo, labelMat);
  front.position.set(0, 0.6, 0.505);
  const back = front.clone();
  back.position.z = -0.505;
  back.rotation.y = Math.PI;

  group.add(body, cap, front, back);
  group.scale.setScalar(BOTTLE_SCALE);
  group.position.set(slotX(i), animateIn ? bottom + 8 : bottom, 0);
  group.userData = { ...med, slot: i, targetY: bottom, dropping: animateIn };
  scene.add(group);
  slots[i] = group;
  plateSet(i, med.medicine, false);
  return group;
}

function removeBottle(i) {
  if (slots[i]) scene.remove(slots[i]);
  slots[i] = null;
  plateSet(i, "Empty", true);
}

function clearAll() {
  for (let i = 0; i < TOTAL; i++) removeBottle(i);
}

function bottleList() {
  return slots.filter(Boolean);
}

function nextFreeSlot() {
  return FILL_ORDER.find((i) => !slots[i]) ?? -1;
}

function updateCount() {
  document.getElementById("count").textContent = `${bottleList().length} / ${TOTAL}`;
}

function saveCabinet() {
  const data = bottleList().map((b) => {
    const { medicine, expiry, status, explanation, printed, slot } = b.userData;
    return { medicine, expiry, status, explanation, printed, slot };
  });
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  updateCount();
}

function loadCabinet() {
  clearAll();
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
  const list = saved ?? DEMO.map((med, n) => ({ ...med, slot: FILL_ORDER[n] }));
  list.forEach((med) => {
    const wanted = Number.isInteger(med.slot) && med.slot >= 0 && med.slot < TOTAL && !slots[med.slot];
    const i = wanted ? med.slot : nextFreeSlot();
    if (i !== -1) makeBottle(med, i, false);
  });
  updateCount();
}

function addMedicine(med) {
  const i = nextFreeSlot();
  if (i === -1) return false;
  makeBottle(med, i, true);
  saveCabinet();
  return true;
}

// ---------- Floating decorations (pastel capsules and rings) ----------
const decorations = [];

function makeCapsule(topColor, x, y, z, rot) {
  const group = new THREE.Group();
  const top = new THREE.MeshStandardMaterial({ color: topColor, roughness: 0.3 });
  const bottomMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
  const r = 0.4;
  const half = 0.7;

  const topBody = new THREE.Mesh(new THREE.CylinderGeometry(r, r, half, 32), top);
  topBody.position.y = half / 2;
  const topCap = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), top);
  topCap.position.y = half;
  const bottomBody = new THREE.Mesh(new THREE.CylinderGeometry(r, r, half, 32), bottomMat);
  bottomBody.position.y = -half / 2;
  const bottomCap = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), bottomMat);
  bottomCap.position.y = -half;

  group.add(topBody, topCap, bottomBody, bottomCap);
  group.position.set(x, y, z);
  group.rotation.set(rot[0], rot[1], rot[2]);
  scene.add(group);
  decorations.push({ obj: group, baseY: y, phase: x, spin: [0.002, 0.003] });
}

function makeRing(color, x, y, z) {
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.6, 0.07, 16, 48),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 })
  );
  ring.position.set(x, y, z);
  scene.add(ring);
  decorations.push({ obj: ring, baseY: y, phase: x * 0.7, spin: [0.004, 0.006] });
}

makeCapsule(0x4fd1b5, -15.5, 9, -4, [0.3, 0, 0.5]);
makeCapsule(0xc9a7f0, 15.5, 10, -5, [0.2, 0, -0.6]);
makeCapsule(0xffb598, -16, 2.5, -6, [0, 0, 1.1]);
makeCapsule(0x8ec5ff, 16, 1.5, -3, [0, 0, -0.9]);
makeCapsule(0x4fd1b5, -14.5, 14, -8, [0.5, 0, 0.2]);
makeCapsule(0xffb598, 15, 15, -9, [0.1, 0.3, 0.8]);
makeRing(0xffffff, -13, 12, -6);
makeRing(0xfff3b0, 13.5, 6, -6);
makeRing(0xffffff, -14, 5, -4);
makeRing(0xfff3b0, 14, 13, -7);
makeRing(0xffffff, 0, 17, -10);

// ---------- Details panel ----------
const panel = document.getElementById("panel");

function showPanel(med) {
  document.getElementById("p-name").textContent = med.medicine;
  document.getElementById("p-expiry").textContent = med.expiry || "Not found";
  document.getElementById("p-status").textContent = med.status || "Unknown";
  document.getElementById("p-explanation").textContent = med.explanation || "Not available";
  document.getElementById("p-printed").textContent = med.printed || "";
  panel.classList.remove("hidden");
}

document.getElementById("close").onclick = () => panel.classList.add("hidden");

// ---------- Clicking a bottle ----------
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let pressAt = null;

renderer.domElement.addEventListener("pointerdown", (e) => {
  pressAt = { x: e.clientX, y: e.clientY };
});

renderer.domElement.addEventListener("pointerup", (e) => {
  // A moved pointer means the user was rotating the view, not clicking
  if (!pressAt || Math.hypot(e.clientX - pressAt.x, e.clientY - pressAt.y) > 5) return;

  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);

  const hit = raycaster.intersectObjects(bottleList(), true)[0];
  if (!hit) return;

  let obj = hit.object;
  while (obj && !obj.userData.medicine) obj = obj.parent;
  if (obj) showPanel(obj.userData);
});

// ---------- Scanning a label ----------
const fileInput = document.getElementById("file");
const FULL_MESSAGE = "The cabinet is full. Clear it to make room.";

function showStatus(text, isError = false) {
  const el = document.getElementById("status");
  el.textContent = text;
  el.className = isError ? "error" : "";
}

function setLoading(on) {
  document.getElementById("loading").classList.toggle("hidden", !on);
  document.getElementById("scan").disabled = on;
}

// Shrinks the photo before upload so it stays fast and under the size limit
function shrinkImage(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 1280 / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(img.src);
      resolve(canvas.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = () => reject(new Error("Could not open that photo."));
    img.src = URL.createObjectURL(file);
  });
}

document.getElementById("scan").onclick = () => {
  if (nextFreeSlot() === -1) return showStatus(FULL_MESSAGE, true);
  fileInput.click();
};

fileInput.addEventListener("change", async () => {
  const file = fileInput.files[0];
  fileInput.value = "";
  if (!file) return;
  if (!["image/jpeg", "image/png"].includes(file.type)) {
    return showStatus("Please choose a JPG or PNG photo.", true);
  }
  if (file.size > 5 * 1024 * 1024) {
    return showStatus("That photo is larger than 5 MB. Try a smaller one.", true);
  }

  setLoading(true);
  try {
    const image = await shrinkImage(file);
    const res = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image, lang: document.getElementById("lang").value }),
    });

    // Read as text first, so an empty or non-JSON reply shows a clear message
    const text = await res.text();
    let data = {};
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: `Server replied with status ${res.status} and no readable result.` };
    }
    if (!res.ok) throw new Error(data.error || `Server error ${res.status}`);

    if (data.status === "Unreadable") {
      showStatus("The label is too blurry to save. Retake the photo.", true);
    } else if (!addMedicine(data)) {
      showStatus(FULL_MESSAGE, true);
    } else {
      updateCount();
      showPanel(data);
      showStatus(
        data.status === "Expired"
          ? `${data.medicine} has expired. Do not take it.`
          : `${data.medicine} added to your cabinet.`,
        data.status === "Expired"
      );
    }
  } catch (err) {
    showStatus(err.message, true);
  } finally {
    setLoading(false);
  }
});

document.getElementById("clear").onclick = () => {
  localStorage.setItem(STORAGE_KEY, "[]"); // keeps the cabinet empty after a refresh
  clearAll();
  updateCount();
  showStatus("Cabinet cleared. Ready to add medication.");
};

// ---------- Welcome screen ----------
document.getElementById("open-door").onclick = () => {
  const welcome = document.getElementById("welcome");
  welcome.classList.add("open");          // the cabinet doors swing open
  setTimeout(() => welcome.classList.add("gone"), 1000);
  setTimeout(() => welcome.remove(), 1700);
};

// ---------- Animation loop ----------
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const t = clock.getElapsedTime();

  // Decorations turn slowly and float up and down
  decorations.forEach((d) => {
    d.obj.rotation.x += d.spin[0];
    d.obj.rotation.y += d.spin[1];
    d.obj.position.y = d.baseY + Math.sin(t * 0.6 + d.phase) * 0.6;
  });

  // New bottles drop into their box
  slots.forEach((b) => {
    if (!b || !b.userData.dropping) return;
    b.position.y += (b.userData.targetY - b.position.y) * 0.07;
    if (Math.abs(b.position.y - b.userData.targetY) < 0.01) {
      b.position.y = b.userData.targetY;
      b.userData.dropping = false;
    }
  });

  controls.update();
  renderer.render(scene, camera);
}

// ---------- Start ----------
buildCabinets();
loadCabinet();
resize();
animate();
