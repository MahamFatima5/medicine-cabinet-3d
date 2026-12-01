import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.module.js";
import { OrbitControls } from "https://cdn.jsdelivr.net/npm/three@0.128.0/examples/jsm/controls/OrbitControls.js";

const STORAGE_KEY = "medicineCabinet";
const SHELF_TOP = 0.1;
const STATUS_COLORS = { Safe: 0x2e7d32, "Expiring soon": 0xf9a825, Expired: 0xc62828, Unknown: 0x757575 };

// Demo medicines so the shelf is never empty. Later, these come from the Space.
const demoMedicines = [
  { name: "Paracetamol 500 mg", expiry: "2027-03-31", dosage: "Take 1 to 2 tablets every 4 to 6 hours. Do not exceed 8 tablets in 24 hours.", warnings: ["Keep out of reach of children"] },
  { name: "Amoxicillin 250 mg", expiry: "2020-08-31", dosage: "Take 1 capsule three times a day after food, for 5 days.", warnings: [] },
];

// Works out Safe, Expiring soon, or Expired from a YYYY-MM-DD date.
function statusOf(expiry) {
  if (!expiry) return "Unknown";
  const days = (new Date(expiry) - new Date()) / 86400000;
  if (days < 0) return "Expired";
  if (days <= 30) return "Expiring soon";
  return "Safe";
}

// ---------- Scene setup ----------
const container = document.getElementById("scene");
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1b1410);

const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 100);
camera.position.set(0, 2.5, 9);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
container.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.target.set(0, 1.2, 0);

scene.add(new THREE.AmbientLight(0xffffff, 0.7));
const sun = new THREE.DirectionalLight(0xffffff, 0.8);
sun.position.set(3, 6, 5);
scene.add(sun);

// Wooden shelf and back board
const woodMaterial = new THREE.MeshStandardMaterial({ color: 0x8d6e63, roughness: 0.8 });
const shelf = new THREE.Mesh(new THREE.BoxGeometry(10, 0.2, 2.4), woodMaterial);
shelf.position.set(0, 0, 0);
const backBoard = new THREE.Mesh(new THREE.BoxGeometry(10, 4, 0.2), woodMaterial);
backBoard.position.set(0, 2, -1.1);
scene.add(shelf, backBoard);

// ---------- Bottles ----------
const bottles = [];

function makeBottle(med, dropIn) {
  const group = new THREE.Group();
  const glass = new THREE.MeshStandardMaterial({ color: 0x9ccc65, transparent: true, opacity: 0.85 });
  const capMaterial = new THREE.MeshStandardMaterial({ color: 0xeeeeee });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.4, 32), glass);
  body.position.y = 0.8;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.35, 32), glass);
  neck.position.y = 1.65;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.2, 32), capMaterial);
  cap.position.y = 1.9;

  // White label with a coloured stripe showing the status
  const label = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.7, 0.02),
    new THREE.MeshStandardMaterial({ color: 0xfafafa }));
  label.position.set(0, 0.8, 0.46);
  const status = statusOf(med.expiry);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.12, 0.03),
    new THREE.MeshStandardMaterial({ color: STATUS_COLORS[status] }));
  stripe.position.set(0, 0.6, 0.47);

  group.add(body, neck, cap, label, stripe);
  group.position.x = 0;
  group.userData = { ...med, status };
  if (dropIn) {
    group.position.y = 4;
    group.userData.dropping = true;
  } else {
    group.position.y = SHELF_TOP;
  }
  scene.add(group);
  bottles.push(group);
  arrange();
  return group;
}

// Spread the bottles evenly along the shelf
function arrange() {
  bottles.forEach((bottle, i) => {
    bottle.position.x = (i - (bottles.length - 1) / 2) * 1.5;
  });
}

// Remove every bottle from the scene
function clearBottles() {
  bottles.forEach((b) => scene.remove(b));
  bottles.length = 0;
}

// Add a medicine to the shelf with a drop-in animation.
// Stage 2 will call this with real results from the Space.
window.addMedicine = (med) => {
  makeBottle(med, true);
  saveCabinet();
};

function saveCabinet() {
  const data = bottles.map((b) => ({
    name: b.userData.name,
    expiry: b.userData.expiry,
    dosage: b.userData.dosage,
    warnings: b.userData.warnings,
  }));
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function loadCabinet() {
  clearBottles();
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
  (saved ?? demoMedicines).forEach((med) => makeBottle(med, false));
}

// ---------- Details panel ----------
const panel = document.getElementById("panel");

function showPanel(med) {
  document.getElementById("p-name").textContent = med.name;
  document.getElementById("p-expiry").textContent = med.expiry || "Not found";
  document.getElementById("p-status").textContent = statusOf(med.expiry);
  document.getElementById("p-dosage").textContent = med.dosage || "Not printed on the label";
  document.getElementById("p-warnings").textContent =
    med.warnings && med.warnings.length ? "Warnings: " + med.warnings.join("; ") : "";
  panel.classList.remove("hidden");
}

document.getElementById("close").addEventListener("click", () => panel.classList.add("hidden"));

// Click detection: find which bottle was clicked
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

renderer.domElement.addEventListener("click", (event) => {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);

  const hit = raycaster.intersectObjects(bottles, true)[0];
  if (!hit) return;

  // Walk up from the part that was hit to the bottle group
  let object = hit.object;
  while (!object.userData.name && object.parent) object = object.parent;
  if (object.userData.name) showPanel(object.userData);
});

// ---------- Animation loop ----------
function animate() {
  requestAnimationFrame(animate);

  // Ease new bottles down onto the shelf
  for (const bottle of bottles) {
    if (!bottle.userData.dropping) continue;
    bottle.position.y += (SHELF_TOP - bottle.position.y) * 0.08;
    if (Math.abs(bottle.position.y - SHELF_TOP) < 0.01) {
      bottle.position.y = SHELF_TOP;
      bottle.userData.dropping = false;
    }
  }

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
