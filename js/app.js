console.log("app.js loaded");

/* ================= ELEMENT ================= */
const canvas   = document.getElementById("canvas");
const svgLines = document.getElementById("lines");
const viewport = document.getElementById("viewport");
const searchEl = document.getElementById("search");
const resetBtn = document.getElementById("resetView");
const searchResults = document.getElementById("searchResults");

/* ================= STATE ================= */
let nodeMap = {};
const levelGap = 400;   // jarak horizontal antar level
const nodeGap  = 120;   // jarak vertikal antar node

let scale = 1;
const MIN_SCALE = 0.4;
const MAX_SCALE = 2.2;
const ZOOM_STEP = 0.1;
const zoomInBtn  = document.getElementById("zoomIn");
const zoomOutBtn = document.getElementById("zoomOut");
const zoomIndicator = document.getElementById("zoomIndicator");


/* ================= LOAD DATA ================= */
fetch("data/kelapa.json")
  .then(r => r.json())
  .then(data => {
    canvas.innerHTML = "";
    svgLines.innerHTML = "";
    nodeMap = {};
    renderTree(data, 0, null, 40);
    drawLines();
    fitToView();
  })
  .catch(err => console.error("JSON load error:", err));

/* ================= SUBTREE HEIGHT ================= */
function getSubtreeHeight(node) {
  if (!node.children || node.children.length === 0) {
    return 1;
  }

  const childrenHeight = node.children.reduce(
    (sum, child) => sum + getSubtreeHeight(child),
    0
  );

  // 🔑 node sendiri minimal 1 slot
  return Math.max(1, childrenHeight);
}

/* ================= RENDER TREE ================= */
function renderTree(node, level, parentId, startY) {

  const el = document.createElement("div");
  el.className = "node";
  el.id = node.id;
  el.dataset.label = node.label.toLowerCase();

  if (parentId) el.dataset.parent = parentId;

  const subtreeHeight = getSubtreeHeight(node);
  const nodeY = startY + (subtreeHeight * nodeGap) / 2;

  el.style.left = (level * levelGap) + "px";
  el.style.top  = nodeY + "px";

  /* ===== CONTENT ===== */
  const content = document.createElement("div");
  content.className = "node-content";

  /* --- LEFT ICON (ANCESTOR) --- */
  if (parentId) {
    const leftIcon = document.createElement("span");
    leftIcon.className = "icon left";
    leftIcon.textContent = "−";
    leftIcon.onclick = (e) => {
      e.stopPropagation();
      toggleParent(node.id, leftIcon);
    };
    content.appendChild(leftIcon);
  }

  /* --- LABEL + META --- */
  const label = document.createElement("div");
  label.className = "label";

  const title = document.createElement("div");
  title.className = "title";
  title.textContent = node.label;
  label.appendChild(title);

  if (node.meta?.hs) {
    const hs = document.createElement("div");
    hs.className = "meta hs";
    hs.textContent = "HS " + node.meta.hs;
    label.appendChild(hs);
  }

  if (node.meta?.ratio) {
    const ratio = document.createElement("div");
    ratio.className = "meta ratio";
    ratio.textContent = node.meta.ratio;
    label.appendChild(ratio);
  }

  if (node.meta?.application) {
    const app = document.createElement("div");
    app.className = "meta app";
    app.textContent = node.meta.application;
    label.appendChild(app);
  }

  content.appendChild(label);

  /* --- RIGHT ICON (CHILDREN) --- */
  if (node.children && node.children.length > 0) {
    const rightIcon = document.createElement("span");
    rightIcon.className = "icon right";
    rightIcon.textContent = "−";
    rightIcon.onclick = (e) => {
      e.stopPropagation();
      toggleChildren(node.id, rightIcon);
    };
    content.appendChild(rightIcon);
  } else {
    el.classList.add("leaf");
  }

  el.appendChild(content);
  el.onclick = () => focusNode(node.id);

  canvas.appendChild(el);
  nodeMap[node.id] = el;

  /* ===== RENDER CHILDREN (NO ZIG-ZAG) ===== */
  let currentY = startY;
  if (node.children) {
    node.children.forEach(child => {
      const h = getSubtreeHeight(child);
      renderTree(child, level + 1, node.id, currentY);
      currentY += h * nodeGap;
    });
  }
}

/* ================= TOGGLE CHILDREN (KANAN) ================= */
function toggleChildren(id, icon) {
  const hide = icon.textContent === "−";
  icon.textContent = hide ? "+" : "−";
  if (hide) hideDescendants(id);
  else showDescendants(id);
  drawLines();
  fitToView();
}

function hideDescendants(id) {
  Object.values(nodeMap).forEach(n => {
    if (n.dataset.parent === id) {
      n.classList.add("hidden");
      hideDescendants(n.id);
    }
  });
}

function showDescendants(id) {
  Object.values(nodeMap).forEach(n => {
    if (n.dataset.parent === id) {
      n.classList.remove("hidden");
      showDescendants(n.id);
    }
  });
}

/* ================= TOGGLE PARENT (KIRI) ================= */
function toggleParent(id, icon) {
  const hide = icon.textContent === "−";
  icon.textContent = hide ? "+" : "−";
  if (hide) hideAncestors(id);
  else showAncestors(id);
  drawLines();
  fitToView();
}

function hideAncestors(id) {
  const cur = nodeMap[id];
  if (!cur || !cur.dataset.parent) return;
  const p = nodeMap[cur.dataset.parent];
  p.classList.add("hidden");
  hideAncestors(p.id);
}

function showAncestors(id) {
  const cur = nodeMap[id];
  if (!cur || !cur.dataset.parent) return;
  const p = nodeMap[cur.dataset.parent];
  p.classList.remove("hidden");
  showAncestors(p.id);
}

/* ================= FOCUS ================= */
function focusNode(id) {
  Object.values(nodeMap).forEach(n => n.classList.add("hidden"));

  let cur = nodeMap[id];
  cur.classList.remove("hidden");

  while (cur.dataset.parent) {
    cur = nodeMap[cur.dataset.parent];
    cur.classList.remove("hidden");
  }

  showDescendants(id);
  centerOnNode(id);
  fitToView();
  drawLines();
}

/* ================= CENTER ================= */
function centerOnNode(id) {
  const node = nodeMap[id];
  if (!node) return;

  const nodeX = node.offsetLeft + node.offsetWidth / 2;
  const nodeY = node.offsetTop  + node.offsetHeight / 2;

  const viewW = viewport.clientWidth;
  const viewH = viewport.clientHeight;

  viewport.scrollLeft = nodeX - viewW / 2;
  viewport.scrollTop  = nodeY - viewH / 2;
}

/* ================= DRAW LINES ================= */
function drawLines() {
  svgLines.innerHTML = "";

  const canvasRect = canvas.getBoundingClientRect();

  svgLines.setAttribute("width", canvasRect.width);
  svgLines.setAttribute("height", canvasRect.height);

  Object.values(nodeMap).forEach(child => {
    const parentId = child.dataset.parent;
    if (!parentId) return;

    const parent = nodeMap[parentId];
    if (!parent) return;

    if (
      child.classList.contains("hidden") ||
      parent.classList.contains("hidden")
    ) return;

    // ✅ AMBIL POSISI VISUAL SEBENARNYA
    const pRect = parent.getBoundingClientRect();
    const cRect = child.getBoundingClientRect();

    // ✅ KONVERSI KE KOORDINAT CANVAS
    const startX = pRect.right - canvasRect.left;
    const startY = pRect.top + pRect.height / 2 - canvasRect.top;

    const endX = cRect.left - canvasRect.left;
    const endY = cRect.top + cRect.height / 2 - canvasRect.top;

    const midX = startX + (endX - startX) * 0.5;
    const radius = 16; // besar lengkungan sudut

    const d = `
        M ${startX} ${startY}
        L ${midX - radius} ${startY}
        Q ${midX} ${startY} ${midX} ${startY + (endY > startY ? radius : -radius)}
        L ${midX} ${endY - (endY > startY ? radius : -radius)}
        Q ${midX} ${endY} ${midX + radius} ${endY}
        L ${endX} ${endY}
    `;

    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", d);
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", "#333");
    path.setAttribute("stroke-width", "1.5");
    path.setAttribute("vector-effect", "non-scaling-stroke");

    svgLines.appendChild(path);
  });
}


/* ================= SEARCH ================= */
searchEl.addEventListener("input", e => {
  const q = e.target.value.toLowerCase().trim();
  searchResults.innerHTML = "";

  if (!q) {
    searchResults.style.display = "none";
    Object.values(nodeMap).forEach(n => n.classList.remove("hidden"));
    drawLines();
    fitToView();
    return;
  }

  const matches = Object.values(nodeMap).filter(n =>
    n.dataset.label.includes(q)
  );

  if (matches.length === 0) {
    searchResults.style.display = "none";
    return;
  }

  searchResults.style.display = "block";

  matches.forEach(n => {
    const item = document.createElement("div");
    item.className = "search-item";
    item.textContent = n.dataset.label;
    item.onclick = () => {
      focusNode(n.id);
      searchResults.style.display = "none";
    };
    searchResults.appendChild(item);
  });
});

/* ================= RESET VIEW ================= */
resetBtn.addEventListener("click", () => {
  searchEl.value = "";
  Object.values(nodeMap).forEach(n => n.classList.remove("hidden"));
  document.querySelectorAll(".icon").forEach(i => i.textContent = "−");
  drawLines();
  fitToView();
  viewport.scrollLeft = 0;
  viewport.scrollTop  = 0;
  applyZoom(1);
});

/* ================= FIT TO VIEW ================= */
function fitToView() {
  const nodes = Object.values(nodeMap).filter(n => !n.classList.contains("hidden"));
  if (nodes.length === 0) return;

  let maxX = 0, maxY = 0;
  nodes.forEach(n => {
    const r = n.getBoundingClientRect();
    const c = canvas.getBoundingClientRect();
    maxX = Math.max(maxX, r.right - c.left);
    maxY = Math.max(maxY, r.bottom - c.top);
  });

  canvas.style.minWidth  = (maxX + 300) + "px";
  canvas.style.minHeight = (maxY + 300) + "px";
}

/* ================= DRAG TO SCROLL ================= */
let isDragging = false;
let startX = 0;
let startY = 0;
let scrollLeft = 0;
let scrollTop = 0;

viewport.addEventListener("mousedown", e => {
  // ❗ Jangan drag jika klik node
  if (e.target.closest(".node")) return;

  isDragging = true;
  viewport.classList.add("dragging");

  startX = e.pageX - viewport.offsetLeft;
  startY = e.pageY - viewport.offsetTop;
  scrollLeft = viewport.scrollLeft;
  scrollTop  = viewport.scrollTop;
});

viewport.addEventListener("mousemove", e => {
  if (!isDragging) return;
  e.preventDefault();

  const x = e.pageX - viewport.offsetLeft;
  const y = e.pageY - viewport.offsetTop;

  const walkX = x - startX;
  const walkY = y - startY;

  viewport.scrollLeft = scrollLeft - walkX;
  viewport.scrollTop  = scrollTop  - walkY;
});

viewport.addEventListener("mouseup", () => {
  isDragging = false;
  viewport.classList.remove("dragging");
});

viewport.addEventListener("mouseleave", () => {
  isDragging = false;
  viewport.classList.remove("dragging");
});

function applyZoom(newScale, centerX = null, centerY = null) {
  newScale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, newScale));
  if (newScale === scale) return;

  if (centerX !== null && centerY !== null) {
    const offsetX = (viewport.scrollLeft + centerX) / scale;
    const offsetY = (viewport.scrollTop  + centerY) / scale;

    scale = newScale;

    canvas.style.transform = `scale(${scale})`;
    canvas.style.transformOrigin = "0 0";

    viewport.scrollLeft = offsetX * scale - centerX;
    viewport.scrollTop  = offsetY * scale - centerY;
  } else {
    scale = newScale;
    canvas.style.transform = `scale(${scale})`;
    canvas.style.transformOrigin = "0 0";
  }

  updateZoomIndicator();
  drawLines();
}

function updateZoomIndicator() {
  zoomIndicator.textContent = Math.round(scale * 100) + "%";
}

zoomInBtn.addEventListener("click", () => {
  applyZoom(scale + ZOOM_STEP);
});

zoomOutBtn.addEventListener("click", () => {
  applyZoom(scale - ZOOM_STEP);
});

/* ================= ZOOM (CTRL + SCROLL) ================= */
viewport.addEventListener("wheel", e => {
  if (!e.ctrlKey) return;   // hanya zoom jika CTRL ditekan
  e.preventDefault();

  const rect = viewport.getBoundingClientRect();

  // posisi mouse relatif ke viewport
  const mouseX = e.clientX - rect.left;
  const mouseY = e.clientY - rect.top;

  // posisi mouse di canvas (sebelum zoom)
  const offsetX = (viewport.scrollLeft + mouseX) / scale;
  const offsetY = (viewport.scrollTop  + mouseY) / scale;

  // tentukan zoom
  const delta = e.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP;
  applyZoom(scale + delta, mouseX, mouseY);
}, { passive: false });
