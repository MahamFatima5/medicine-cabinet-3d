import * as THREE from "three";
import { OrbitControls } from "https://cdn.jsdelivr.net/npm/three@0.128.0/examples/jsm/controls/OrbitControls.js";

// ---------- Settings ----------
const STORAGE_KEY = "medicineCabinet";
const SHELF_TOP = 0.1;   // height of the shelf's top surface
const SPACING = 1.8;     // distance between bottles
const STATUS_COLORS = {
  Safe: "#2e7d32",
  "Expiring soon": "#f9a825",
  Expired: "#c62828",
  Unreadable: "#757575",
  Unknown: "#757575",
};

// Shown the first time someone visits, so the cabinet is never empty.
const demoMedicines = [
  {
    medicine: "Paracetamol 500 mg",
    expiry: "03/2027",
    status: "Safe",
    explanation: "Take 1 to 2 tablets every 4 to 6 hours. Do not take more than 8 tablets in one day.",
    printed: "PARACETAMOL 500 mg\nTABLETS\nBatch No: PT2291  Exp: 03/2027",
  },
  {
    medicine: "Amoxicillin 250 mg",
    expiry: "08/2020",
    status: "Expired",
    explanation: "Take 1 capsule three times a day after food, for five days. Keep it in a cool, dry place.",
    printed: "AMOXICILLIN 250 mg\nCAPSULES\nBatch No: A64410  Exp: 08/2020",
  },
];

// ---------- Scene ----------
const holder = document.getElementById("scene");
const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.1, 100);
camera.position.set(0, 2.6, 10);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
holder.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.target.set(0, 1.5, 0);
controls.minDistance = 5;
controls.maxDistance = 16;
controls.maxPolarAngle = Math.PI / 2.1; // stop the camera going under the floor

// Lights and shadows
scene.add(new THREE.HemisphereLight(0xfff3e0, 0x3e2723, 0.9));
const sun = new THREE.DirectionalLight(0xffffff, 1.1);
sun.position.set(4, 9, 7);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -2 });
sun.shadow.camera.updateProjectionMatrix();
scene.add(sun);

// Floor and back wall
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(60, 60),
  new THREE.MeshStandardMaterial({ color: 0x2a1d17, roughness: 1 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.1;
floor.receiveShadow = true;
scene.add(floor);

const wall = new THREE.Mesh(
  new THREE.PlaneGeometry(60, 30),
  new THREE.MeshStandardMaterial({ color: 0x4a3428, roughness: 1 })
);
wall.position.set(0, 8, -3);
wall.receiveShadow = true;
scene.add(wall);

// Procedural wood grain, so no image files are needed
function makeWoodTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const g = canvas.getContext("2d");
  g.fillStyle = "#8d6e63";
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 40; i++) {
    const y = Math.random() * 512;
    g.strokeStyle = `rgba(40, 20, 10, ${0.05 + Math.random() * 0.12})`;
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

// Wooden cabinet: bottom shelf, back, two sides, top
const woodMat = new THREE.MeshStandardMaterial({ map: makeWoodTexture(), roughness: 0.75 });
const cabinet = new THREE.Group();

function addBoard(w, h, d, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), woodMat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  cabinet.add(mesh);
}
addBoard(12, 0.2, 2.6, 0, 0, 0);        // bottom shelf, top surface at 0.1
addBoard(12, 4.6, 0.2, 0, 2.3, -1.2);   // back panel
addBoard(0.3, 4.6, 2.6, -5.85, 2.3, 0); // left side
addBoard(0.3, 4.6, 2.6, 5.85, 2.3, 0);  // right side
addBoard(12.6, 0.3, 2.8, 0, 4.6, 0);    // top
scene.add(cabinet);

// ---------- Bottles ----------
// The bottle shape is drawn from a profile (a spinning outline), shared by all bottles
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
const glassMat = new THREE.MeshStandardMaterial({ color: 0xb5651d, roughness: 0.15, transparent: true, opacity: 0.9 });
const capMat = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.4 });
const capGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.35, 32);
const labelGeo = new THREE.PlaneGeometry(0.9, 0.74);

// Draws the label: a coloured top bar, the medicine name, expiry and status
function makeLabelTexture(med) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 420;
  const g = canvas.getContext("2d");
  const color = STATUS_COLORS[med.status] || STATUS_COLORS.Unknown;

  g.fillStyle = "#fbfaf5";
  g.fillRect(0, 0, 512, 420);
  g.fillStyle = color;
  g.fillRect(0, 0, 512, 64);

  g.fillStyle = "#222";
  g.textAlign = "center";
  g.font = "bold 40px Arial";
  wrapText(g, med.medicine, 256, 140, 460, 46);

  g.font = "32px Arial";
  g.fillText(`Exp: ${med.expiry || "not found"}`, 256, 318);

  g.font = "bold 30px Arial";
  g.fillStyle = color;
  g.fillText(med.status || "Unknown", 256, 372);

  return new THREE.CanvasTexture(canvas);
}

// Splits long names over several lines so they fit on the label
function wrapText(g, text, x, y, maxWidth, lineHeight) {
  const words = String(text).split(" ");
  let line = "";
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (g.measureText(test).width > maxWidth && line) {
      g.fillText(line, x, y);
      line = word;
      y += lineHeight;
    } else {
      line = test;
    }
  }
  g.fillText(line, x, y);
}

const bottles = [];

function makeBottle(med, animateIn) {
  const group = new THREE.Group();

  const body = new THREE.Mesh(bottleGeo, glassMat);
  const cap = new THREE.Mesh(capGeo, capMat);
  cap.position.y = 1.92;
  body.castShadow = true;
  cap.castShadow = true;

  // Label on the front, and a copy on the back so it reads from any angle
  const labelMat = new THREE.MeshStandardMaterial({ map: makeLabelTexture(med), roughness: 0.6 });
  const front = new THREE.Mesh(labelGeo, labelMat);
  front.position.set(0, 0.6, 0.505);
  const back = front.clone();
  back.position.z = -0.505;
  back.rotation.y = Math.PI;

  group.add(body, cap, front, back);
  group.userData = { ...med, dropping: animateIn };
  group.position.y = animateIn ? 6 : SHELF_TOP; // new bottles start high and drop down
  scene.add(group);
  bottles.push(group);
  arrange();
  return group;
}

// Spread the bottles evenly along the shelf
function arrange() {
  bottles.forEach((b, i) => {
    b.position.x = (i - (bottles.length - 1) / 2) * SPACING;
  });
}

function clearBottles() {
  bottles.forEach((b) => scene.remove(b));
  bottles.length = 0;
}

function saveCabinet() {
  const data = bottles.map((b) => ({
    medicine: b.userData.medicine,
    expiry: b.userData.expiry,
    status: b.userData.status,
    explanation: b.userData.explanation,
    printed: b.userData.printed,
  }));
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function loadCabinet() {
  clearBottles();
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
  (saved ?? demoMedicines).forEach((med) => makeBottle(med, false));
}

function addMedicine(med) {
  makeBottle(med, true);
  saveCabinet();
}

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
  // If the pointer moved, the user was rotating the view, not clicking a bottle
  if (!pressAt || Math.hypot(e.clientX - pressAt.x, e.clientY - pressAt.y) > 5) return;

  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);

  const hit = raycaster.intersectObjects(bottles, true)[0];
  if (!hit) return;

  // Walk up from the part that was hit to the bottle group
  let obj = hit.object;
  while (obj && !obj.userData.medicine) obj = obj.parent;
  if (obj) showPanel(obj.userData);
});

// ---------- Scanning a label ----------
const fileInput = document.getElementById("file");

function showStatus(text, isError = false) {
  const el = document.getElementById("status");
  el.textContent = text;
  el.className = isError ? "error" : "ok";
}

function setLoading(on) {
  document.getElementById("loading").classList.toggle("hidden", !on);
  document.getElementById("scan").disabled = on;
}

// Shrinks the photo before upload, so it's fast and stays under the size limit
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

document.getElementById("scan").onclick = () => fileInput.click();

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
    const res = await fetch("/.netlify/functions/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image, lang: document.getElementById("lang").value }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");

    if (data.status === "Unreadable") {
      showStatus("The label is too blurry to save. Retake the photo.", true);
    } else {
      addMedicine(data);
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

// ---------- Clear button ----------
document.getElementById("clear").onclick = () => {
  localStorage.setItem(STORAGE_KEY, "[]"); // "[]" keeps it empty after a refresh
  clearBottles();
  showStatus("Cabinet cleared.");
};

// ---------- Animation loop ----------
function animate() {
  requestAnimationFrame(animate);

  // Ease new bottles down onto the shelf
  bottles.forEach((b) => {
    if (!b.userData.dropping) return;
    b.position.y += (SHELF_TOP - b.position.y) * 0.08;
    if (Math.abs(b.position.y - SHELF_TOP) < 0.01) {
      b.position.y = SHELF_TOP;
      b.userData.dropping = false;
    }
  });

  controls.update();
  renderer.render(scene, camera);
}

window.addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

loadCabinet();
animate();
