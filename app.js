(() => {
  "use strict";

  const CAT_TABS = [
    { key: "all", label: "Tất cả" },
    { key: "krew", label: "Dragon Ball" },
    { key: "vlt", label: "Cải trang VLT" },
    { key: "spinenew_hero", label: "Tiên Hiệp" },
    { key: "spinenew_pet", label: "Linh Thú" },
    { key: "boss", label: "Boss & Vĩ Thú" },
    { key: "moshousanguo", label: "Ma Thú Tam Quốc" },
    { key: "taydu", label: "Tây Du" },
    { key: "sg441", label: "SG441 (4.2)" },
    { key: "skill", label: "Hiệu ứng Kỹ năng" },
  ];

  const PAGE_SIZE = 120;

  const state = {
    all: [],
    byIndex: new Map(),
    filtered: [],
    renderedCount: 0,
    search: "",
    category: "all",
    version: "all",
    feature: "all",
    sort: "index",
    view: "grid",
    currentModalIdx: -1,
    currentItem: null,
  };

  // DOM refs
  const searchInput = document.getElementById("search-input");
  const clearSearchBtn = document.getElementById("clear-search");
  const versionSelect = document.getElementById("version-filter");
  const featureSelect = document.getElementById("feature-filter");
  const sortSelect = document.getElementById("sort-select");
  const viewGridBtn = document.getElementById("view-grid-btn");
  const viewTableBtn = document.getElementById("view-table-btn");
  const catTabsEl = document.getElementById("cat-tabs");
  const resultCountEl = document.getElementById("result-count");
  const gridEl = document.getElementById("grid-container");
  const tableWrapEl = document.getElementById("table-container");
  const tableBodyEl = document.getElementById("table-body");
  const loadMoreWrap = document.getElementById("load-more-wrap");
  const loadMoreBtn = document.getElementById("load-more-btn");
  const emptyStateEl = document.getElementById("empty-state");
  const resetFiltersBtn = document.getElementById("reset-filters-btn");

  // Modal DOM refs
  const modalBackdrop = document.getElementById("inspector-modal");
  const modalIndex = document.getElementById("modal-index");
  const modalTitle = document.getElementById("modal-title");
  const modalSubtitle = document.getElementById("modal-subtitle");
  const prevBtn = document.getElementById("prev-btn");
  const nextBtn = document.getElementById("next-btn");
  const closeModalBtn = document.getElementById("close-modal-btn");

  const stageBox = document.getElementById("stage-box");
  const canvases = {
    "3.8": document.getElementById("spine-canvas-38"),
    "4.1": document.getElementById("spine-canvas-41"),
    "4.2": document.getElementById("spine-canvas-42"),
  };
  const fallbackThumb = document.getElementById("fallback-thumb");
  const stageStatus = document.getElementById("stage-status");
  const fitViewBtn = document.getElementById("fit-view-btn");
  const flipXBtn = document.getElementById("flip-x-btn");
  const snapshotBtn = document.getElementById("snapshot-btn");
  const bgDots = document.querySelectorAll(".bg-dot");

  const playPauseBtn = document.getElementById("play-pause-btn");
  const speedRange = document.getElementById("speed-range");
  const speedReadout = document.getElementById("speed-readout");
  const loopToggle = document.getElementById("loop-toggle");
  const debugBonesToggle = document.getElementById("debug-bones-toggle");
  const pmaToggle = document.getElementById("pma-toggle");

  const animCountEl = document.getElementById("anim-count");
  const animListEl = document.getElementById("anim-list");
  const skinSectionEl = document.getElementById("skin-section");
  const skinCountEl = document.getElementById("skin-count");
  const skinListEl = document.getElementById("skin-list");
  const relatedSectionEl = document.getElementById("related-section");
  const relatedCountEl = document.getElementById("related-count");
  const relatedListEl = document.getElementById("related-list");

  const metaCategory = document.getElementById("meta-category");
  const metaVersion = document.getElementById("meta-version");
  const metaId = document.getElementById("meta-id");
  const metaItemId = document.getElementById("meta-item-id");
  const metaPath = document.getElementById("meta-path");
  const metaStats = document.getElementById("meta-stats");
  const downloadRow = document.getElementById("download-row");
  const modalStaticThumb = document.getElementById("modal-static-thumb");
  const metaThumbName = document.getElementById("meta-thumb-name");

  // Multi-version Spine WebGL state (isolated per runtime key: "3.8", "4.1", "4.2")
  const engines = {
    "3.8": null,
    "4.1": null,
    "4.2": null,
  };
  let activeRuntimeKey = "3.8"; // "3.8" (used for 2.1 and 3.8), "4.1", "4.2"
  let activeAssetManager = null;
  let activeSkeleton = null;
  let activeAnimState = null;
  let activeAnimName = "";
  let activeSkinName = "";
  let isPlaying = true;
  let playbackSpeed = 1;
  let isFlippedX = false;
  let lastFrameTime = 0;
  let rafId = null;
  let loadToken = 0;
  let isDragging = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let camStartX = 0;
  let camStartY = 0;

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function padIndex(n) {
    return String(n).padStart(4, "0");
  }

  function isEffectItem(item) {
    return item.category === "skill";
  }

  function runtimeKeyFor(item) {
    if (item.runtime === "4.1") return "4.1";
    if (item.runtime === "4.2") return "4.2";
    return "3.8";
  }

  function catBadgeHtml(item) {
    return `<span class="cat-tag cat-${escapeHtml(item.category)}">${escapeHtml(item.category_short)}</span>`;
  }

  function buildCatTabs() {
    const counts = { all: state.all.length };
    for (const item of state.all) {
      counts[item.category] = (counts[item.category] || 0) + 1;
    }
    catTabsEl.innerHTML = "";
    for (const tab of CAT_TABS) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cat-pill" + (state.category === tab.key ? " active" : "");
      btn.dataset.cat = tab.key;
      btn.textContent = `${tab.label} (${counts[tab.key] || 0})`;
      btn.addEventListener("click", () => {
        state.category = tab.key;
        buildCatTabs();
        applyFilters();
      });
      catTabsEl.appendChild(btn);
    }
  }

  function applyFilters() {
    const q = state.search.trim().toLowerCase().replace(/^#/, "");
    let list = state.all.filter((it) => {
      if (state.category !== "all" && it.category !== state.category) return false;
      if (state.version !== "all" && it.runtime !== state.version) return false;
      if (state.feature === "characters" && isEffectItem(it)) return false;
      if (state.feature === "effects" && !isEffectItem(it)) return false;
      if (state.feature === "linked" && (!it.related || it.related.length === 0)) return false;
      if (state.feature === "many-anims" && it.anim_count < 5) return false;
      if (state.feature === "multi-page" && (!it.atlas_pages || it.atlas_pages.length < 2)) return false;

      if (!q) return true;
      return (
        it.id.toLowerCase().includes(q) ||
        it.name.toLowerCase().includes(q) ||
        it.category_label.toLowerCase().includes(q) ||
        it.category_short.toLowerCase().includes(q) ||
        it.resource_base.toLowerCase().includes(q) ||
        it.spine_version.toLowerCase().includes(q) ||
        (it.item_id && it.item_id.toLowerCase().includes(q)) ||
        (it.appearance_id && it.appearance_id.toLowerCase().includes(q)) ||
        String(it.index) === q ||
        padIndex(it.index) === q ||
        it.animations.some((a) => a.toLowerCase().includes(q))
      );
    });

    if (state.sort === "name") {
      list = [...list].sort((a, b) => a.name.localeCompare(b.name, "vi", { numeric: true }));
    } else if (state.sort === "anims") {
      list = [...list].sort((a, b) => b.anim_count - a.anim_count || a.index - b.index);
    } else if (state.sort === "bones") {
      list = [...list].sort((a, b) => b.bones_count - a.bones_count || a.index - b.index);
    } else {
      list = [...list].sort((a, b) => a.index - b.index);
    }

    state.filtered = list;
    state.renderedCount = 0;
    clearSearchBtn.hidden = state.search.length === 0;
    resultCountEl.textContent = `Hiển thị ${list.length.toLocaleString("vi-VN")} / ${state.all.length.toLocaleString("vi-VN")}`;
    renderResults(true);
  }

  function renderResults(reset = false) {
    const list = state.filtered;
    if (list.length === 0) {
      gridEl.hidden = true;
      tableWrapEl.hidden = true;
      loadMoreWrap.hidden = true;
      emptyStateEl.hidden = false;
      return;
    }

    emptyStateEl.hidden = true;

    if (reset) {
      state.renderedCount = 0;
      gridEl.innerHTML = "";
      tableBodyEl.innerHTML = "";
    }

    const start = state.renderedCount;
    const end = Math.min(start + PAGE_SIZE, list.length);
    const slice = list.slice(start, end);

    if (state.view === "grid") {
      gridEl.hidden = false;
      tableWrapEl.hidden = true;
      const frag = document.createDocumentFragment();
      slice.forEach((it, i) => {
        const idx = start + i;
        const card = document.createElement("button");
        card.type = "button";
        card.className = "spine-card";
        const fxClass = isEffectItem(it) ? " stage-fx" : "";
        card.innerHTML = `
          <div class="card-stage${fxClass}">
            <span class="card-idx mono">#${padIndex(it.index)}</span>
            ${catBadgeHtml(it)}
            <img src="thumbs/${it.index}.png" alt="${escapeHtml(it.name)}" loading="lazy" />
            <span class="card-ver mono">v${escapeHtml(it.runtime)}</span>
          </div>
          <p class="card-title" title="${escapeHtml(it.name)}">${escapeHtml(it.name)}</p>
          <div class="card-meta-row">
            <span class="card-id mono" title="${escapeHtml(it.id)}">${escapeHtml(it.id)}</span>
            <span class="card-anims">${it.anim_count} anim</span>
          </div>
        `;
        card.addEventListener("click", () => openModalByFilteredIdx(idx));
        frag.appendChild(card);
      });
      gridEl.appendChild(frag);
    } else {
      gridEl.hidden = true;
      tableWrapEl.hidden = false;
      const frag = document.createDocumentFragment();
      slice.forEach((it, i) => {
        const idx = start + i;
        const tr = document.createElement("tr");
        const fxClass = isEffectItem(it) ? " thumb-fx" : "";
        tr.innerHTML = `
          <td><img class="table-thumb${fxClass}" src="thumbs/${it.index}.png" alt="${escapeHtml(it.name)}" loading="lazy" /></td>
          <td class="mono">#${padIndex(it.index)}</td>
          <td><strong>${escapeHtml(it.name)}</strong><div class="mono" style="font-size:11.5px;color:var(--ink-muted)">${escapeHtml(it.id)}</div></td>
          <td>${catBadgeHtml(it)}</td>
          <td class="mono" style="font-size:12px">${escapeHtml(it.spine_version)}</td>
          <td class="mono">${it.anim_count} anim</td>
          <td class="mono">${it.bones_count} / ${it.slots_count}</td>
          <td><button type="button" class="btn btn-secondary btn-sm">Xem Spine</button></td>
        `;
        tr.addEventListener("click", () => openModalByFilteredIdx(idx));
        frag.appendChild(tr);
      });
      tableBodyEl.appendChild(frag);
    }

    state.renderedCount = end;
    const remaining = list.length - end;
    if (remaining > 0) {
      loadMoreWrap.hidden = false;
      loadMoreBtn.textContent = `Hiển thị thêm (${remaining.toLocaleString("vi-VN")} mục còn lại)`;
    } else {
      loadMoreWrap.hidden = true;
    }
  }

  // Infinite scroll helper
  const scrollObserver = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting) && !loadMoreWrap.hidden) {
        renderResults(false);
      }
    },
    { rootMargin: "400px" }
  );
  scrollObserver.observe(loadMoreWrap);

  // Safe AtlasAttachmentLoader for 3.8, 4.1, and 4.2
  function createSafeAtlasLoader(S, atlas, is38) {
    const loader = new S.AtlasAttachmentLoader(atlas);
    const findRegionSafe = (path) => {
      if (!path) return null;
      return atlas.findRegion(path) || atlas.findRegion(path.trim());
    };
    if (is38) {
      loader.newRegionAttachment = function (skin, name, path) {
        const region = findRegionSafe(path);
        if (!region) return null;
        region.renderObject = region;
        const attachment = new S.RegionAttachment(name);
        attachment.setRegion(region);
        return attachment;
      };
      loader.newMeshAttachment = function (skin, name, path) {
        const region = findRegionSafe(path);
        if (!region) return null;
        region.renderObject = region;
        const attachment = new S.MeshAttachment(name);
        attachment.region = region;
        return attachment;
      };
    } else {
      const origRegion = loader.newRegionAttachment.bind(loader);
      const origMesh = loader.newMeshAttachment.bind(loader);
      loader.newRegionAttachment = function (skin, name, path, sequence) {
        if (!sequence && !findRegionSafe(path)) return null;
        try {
          return origRegion(skin, name, path, sequence);
        } catch (_) {
          return null;
        }
      };
      loader.newMeshAttachment = function (skin, name, path, sequence) {
        if (!sequence && !findRegionSafe(path)) return null;
        try {
          return origMesh(skin, name, path, sequence);
        } catch (_) {
          return null;
        }
      };
    }
    return loader;
  }

  function ensureEngine(rtKey) {
    if (engines[rtKey]) return engines[rtKey];
    const S = window.SPINE_RUNTIMES && window.SPINE_RUNTIMES[rtKey];
    const canvas = canvases[rtKey];
    if (!S || !canvas) return null;
    try {
      const opts = { alpha: true, preserveDrawingBuffer: true };
      let glContext, sceneRenderer;
      if (rtKey === "3.8") {
        if (!S.webgl) return null;
        glContext = new S.webgl.ManagedWebGLRenderingContext(canvas, opts);
        if (!glContext.gl) return null;
        sceneRenderer = new S.webgl.SceneRenderer(canvas, glContext, true);
      } else {
        glContext = new S.ManagedWebGLRenderingContext(canvas, opts);
        if (!glContext.gl) return null;
        sceneRenderer = new S.SceneRenderer(canvas, glContext, true);
      }
      engines[rtKey] = { S, canvas, glContext, sceneRenderer, is38: rtKey === "3.8", is42: rtKey === "4.2" };
      return engines[rtKey];
    } catch (e) {
      console.warn("WebGL init failed for", rtKey, e);
      return null;
    }
  }

  function showOnlyCanvas(rtKey) {
    for (const k of Object.keys(canvases)) {
      canvases[k].hidden = k !== rtKey;
    }
  }

  function getActiveEngine() {
    return engines[activeRuntimeKey];
  }

  function syncCanvasSize(eng) {
    if (!eng) return;
    const rect = stageBox.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(rect.width * dpr);
    const targetH = Math.round(rect.height * dpr);
    if (eng.canvas.width !== targetW || eng.canvas.height !== targetH) {
      eng.canvas.width = targetW;
      eng.canvas.height = targetH;
    }
    eng.glContext.gl.viewport(0, 0, eng.canvas.width, eng.canvas.height);
    eng.sceneRenderer.camera.setViewport(eng.canvas.width, eng.canvas.height);
    eng.sceneRenderer.camera.update();
  }

  function updateSkeletonTransform(eng, skeleton, dt = 0) {
    if (eng.is42) {
      if (dt > 0 && typeof skeleton.update === "function") {
        skeleton.update(dt);
      }
      skeleton.updateWorldTransform(eng.S.Physics.update);
    } else {
      skeleton.updateWorldTransform();
    }
  }

  function computeVisibleBounds(eng, skeleton) {
    const S = eng.S;
    const temp = [];
    const boxes = [];
    const drawOrder = skeleton.drawOrder;
    for (let i = 0; i < drawOrder.length; i++) {
      const slot = drawOrder[i];
      if (slot.color.a <= 0.01) continue;
      const att = slot.getAttachment();
      let len = 0;
      if (att instanceof S.RegionAttachment) {
        len = 8;
        if (eng.is38) {
          att.computeWorldVertices(slot.bone, temp, 0, 2);
        } else {
          att.computeWorldVertices(slot, temp, 0, 2);
        }
      } else if (att instanceof S.MeshAttachment) {
        len = att.worldVerticesLength;
        att.computeWorldVertices(slot, 0, len, temp, 0, 2);
      } else {
        continue;
      }
      let sMinX = Infinity, sMinY = Infinity, sMaxX = -Infinity, sMaxY = -Infinity;
      for (let j = 0; j < len; j += 2) {
        const x = temp[j], y = temp[j + 1];
        if (!isFinite(x) || !isFinite(y)) continue;
        if (x < sMinX) sMinX = x;
        if (x > sMaxX) sMaxX = x;
        if (y < sMinY) sMinY = y;
        if (y > sMaxY) sMaxY = y;
      }
      if (sMaxX - sMinX > 0.5 && sMaxY - sMinY > 0.5) {
        boxes.push({
          x0: sMinX, y0: sMinY, x1: sMaxX, y1: sMaxY,
          cx: (sMinX + sMaxX) / 2, cy: (sMinY + sMaxY) / 2,
        });
      }
    }
    if (boxes.length === 0) {
      const off = new S.Vector2();
      const sz = new S.Vector2();
      skeleton.getBounds(off, sz, []);
      return { x: off.x, y: off.y, width: sz.x, height: sz.y };
    }
    let filtered = boxes;
    if (boxes.length >= 6) {
      const cxs = boxes.map((b) => b.cx).sort((a, b) => a - b);
      const cys = boxes.map((b) => b.cy).sort((a, b) => a - b);
      const medX = cxs[cxs.length >> 1];
      const medY = cys[cys.length >> 1];
      const p15x = cxs[Math.floor(cxs.length * 0.15)];
      const p85x = cxs[Math.floor(cxs.length * 0.85)];
      const p15y = cys[Math.floor(cys.length * 0.15)];
      const p85y = cys[Math.floor(cys.length * 0.85)];
      const spread = Math.max(p85x - p15x, p85y - p15y, 120);
      const limit = Math.max(900, spread * 4.5);
      const kept = boxes.filter((b) => Math.hypot(b.cx - medX, b.cy - medY) <= limit);
      if (kept.length >= Math.ceil(boxes.length * 0.5)) {
        filtered = kept;
      }
    }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const b of filtered) {
      if (b.x0 < minX) minX = b.x0;
      if (b.x1 > maxX) maxX = b.x1;
      if (b.y0 < minY) minY = b.y0;
      if (b.y1 > maxY) maxY = b.y1;
    }
    return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
  }

  function fitSkeletonToCamera() {
    const eng = getActiveEngine();
    if (!eng || !activeSkeleton) return;
    syncCanvasSize(eng);
    const bounds = computeVisibleBounds(eng, activeSkeleton);
    if (!isFinite(bounds.width) || !isFinite(bounds.height) || bounds.width <= 1 || bounds.height <= 1) {
      eng.sceneRenderer.camera.position.x = 0;
      eng.sceneRenderer.camera.position.y = 80;
      eng.sceneRenderer.camera.zoom = 1;
      eng.sceneRenderer.camera.update();
      return;
    }
    const pad = 1.38;
    const zoomX = (bounds.width * pad) / Math.max(eng.canvas.width, 1);
    const zoomY = (bounds.height * pad) / Math.max(eng.canvas.height, 1);
    eng.sceneRenderer.camera.position.x = bounds.x + bounds.width / 2;
    eng.sceneRenderer.camera.position.y = bounds.y + bounds.height / 2;
    eng.sceneRenderer.camera.zoom = Math.max(zoomX, zoomY, 0.12);
    eng.sceneRenderer.camera.update();
  }

  function pickDefaultAnimation(animations) {
    if (!animations || animations.length === 0) return "";
    const names = animations.map((a) => a.name);
    const lowerMap = new Map(names.map((n) => [n.toLowerCase(), n]));
    const preferred = [
      "stand", "idle", "daiji", "holdon", "standby", "wait",
      "idle1", "stand1", "idle_1", "stand_1", "animation",
      "animation_0", "animation_1", "run", "walk", "move",
      "attack", "attack1", "att", "skill", "skill1", "win"
    ];
    for (const p of preferred) {
      if (lowerMap.has(p)) return lowerMap.get(p);
    }
    for (const n of names) {
      const l = n.toLowerCase();
      if (l.includes("stand") || l.includes("idle") || l.includes("daiji")) return n;
    }
    return names[0];
  }

  function pickDefaultSkin(item, skeletonData, skeleton) {
    const skins = skeletonData.skins || [];
    if (skins.length <= 1) {
      return skeletonData.defaultSkin ? skeletonData.defaultSkin.name : (skins[0] ? skins[0].name : "");
    }
    // VLT skins: 'kong' provides the normal idle facial expression whereas 'default' omits eyes/mouth
    if (item.category === "vlt" && skins.some((s) => s.name === "kong")) {
      return "kong";
    }
    const countSlots = (skinName) => {
      skeleton.setSkinByName(skinName);
      skeleton.setSlotsToSetupPose();
      let c = 0;
      for (const sl of skeleton.drawOrder) {
        if (sl.getAttachment()) c++;
      }
      return c;
    };
    const defName = skeletonData.defaultSkin ? skeletonData.defaultSkin.name : skins[0].name;
    const defCount = countSlots(defName);
    let bestName = defName;
    let bestCount = defCount;
    const counts = new Map();
    for (const sk of skins) {
      const c = sk.name === defName ? defCount : countSlots(sk.name);
      counts.set(sk.name, c);
      if (c > bestCount) {
        bestCount = c;
        bestName = sk.name;
      }
    }
    if (defCount <= 15 && bestCount > defCount + 4) {
      if (counts.has("skin1") && counts.get("skin1") >= bestCount * 0.6) {
        return "skin1";
      }
      return bestName;
    }
    return defName;
  }

  function applyFlip() {
    if (!activeSkeleton) return;
    activeSkeleton.scaleX = isFlippedX ? -1 : 1;
    flipXBtn.classList.toggle("active", isFlippedX);
  }

  function playAnimation(name, advanceSample = false) {
    const eng = getActiveEngine();
    if (!eng || !activeAnimState || !activeSkeleton) return;
    activeAnimName = name;
    activeSkeleton.setToSetupPose();
    applyFlip();
    activeAnimState.setAnimation(0, name, loopToggle.checked);
    if (advanceSample) {
      const anim = activeSkeleton.data.findAnimation(name);
      if (anim && anim.duration > 0) {
        activeAnimState.update(Math.min(anim.duration * 0.25, 0.35));
      }
    }
    activeAnimState.apply(activeSkeleton);
    updateSkeletonTransform(eng, activeSkeleton, 0);
    for (const btn of animListEl.querySelectorAll(".anim-pill")) {
      const isAct = btn.dataset.anim === name;
      btn.classList.toggle("active", isAct);
      if (isAct) btn.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }

  function applySkin(skinName) {
    const eng = getActiveEngine();
    if (!eng || !activeSkeleton) return;
    activeSkinName = skinName;
    activeSkeleton.setSkinByName(skinName);
    activeSkeleton.setSlotsToSetupPose();
    if (activeAnimName) {
      activeAnimState.apply(activeSkeleton);
    }
    updateSkeletonTransform(eng, activeSkeleton, 0);
    for (const btn of skinListEl.querySelectorAll(".anim-pill")) {
      btn.classList.toggle("active", btn.dataset.skin === skinName);
    }
    renderFrame(0);
  }

  function renderFrame(dt) {
    const eng = getActiveEngine();
    if (!eng || !eng.glContext || !eng.glContext.gl) return;
    syncCanvasSize(eng);
    const gl = eng.glContext.gl;
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    if (activeSkeleton && activeAnimState) {
      const step = isPlaying && dt > 0 ? dt * playbackSpeed : 0;
      if (step > 0) {
        activeAnimState.update(step);
      }
      activeAnimState.apply(activeSkeleton);
      updateSkeletonTransform(eng, activeSkeleton, step);

      try {
        eng.sceneRenderer.begin();
        eng.sceneRenderer.drawSkeleton(activeSkeleton, pmaToggle.checked);
        if (debugBonesToggle.checked) {
          eng.sceneRenderer.drawSkeletonDebug(activeSkeleton, pmaToggle.checked);
        }
        eng.sceneRenderer.end();
      } catch (err) {
        console.error("Spine render error:", err);
        try { eng.sceneRenderer.end(); } catch (_) {}
        activeSkeleton = null;
        fallbackThumb.hidden = false;
        stageStatus.textContent = `Lỗi render WebGL: ${err.message}`;
        stageStatus.hidden = false;
      }
    }
  }

  function startRenderLoop() {
    if (rafId !== null) return;
    lastFrameTime = performance.now();
    const tick = (now) => {
      rafId = requestAnimationFrame(tick);
      if (modalBackdrop.hidden) return;
      const dt = Math.min((now - lastFrameTime) / 1000, 0.05);
      lastFrameTime = now;
      renderFrame(dt);
    };
    rafId = requestAnimationFrame(tick);
  }

  function stopRenderLoop() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function disposeCurrentSpine() {
    activeSkeleton = null;
    activeAnimState = null;
    activeAnimName = "";
    activeSkinName = "";
    if (activeAssetManager) {
      try {
        activeAssetManager.dispose();
      } catch (_) {}
      activeAssetManager = null;
    }
  }

  function setStageBg(bgClass) {
    for (const d of bgDots) {
      d.classList.toggle("active", d.dataset.bg === bgClass);
    }
    stageBox.classList.remove("bg-light", "bg-checker", "bg-dark");
    stageBox.classList.add(bgClass);
  }

  function finishSetupSkeleton(eng, item, skeletonData) {
    const S = eng.S;
    const skeleton = new S.Skeleton(skeletonData);
    const stateData = new S.AnimationStateData(skeletonData);
    stateData.defaultMix = 0.15;
    const animState = new S.AnimationState(stateData);

    activeSkeleton = skeleton;
    activeAnimState = animState;

    const anims = skeletonData.animations || [];
    animCountEl.textContent = String(anims.length);
    metaStats.textContent = `${skeletonData.bones.length} xương · ${skeletonData.slots.length} slot`;

    // Skins UI & smart default skin
    const skins = skeletonData.skins || [];
    const defSkin = pickDefaultSkin(item, skeletonData, skeleton);
    if (defSkin) {
      skeleton.setSkinByName(defSkin);
      skeleton.setSlotsToSetupPose();
      activeSkinName = defSkin;
    }
    if (skins.length > 1) {
      skinSectionEl.hidden = false;
      skinCountEl.textContent = String(skins.length);
      skinListEl.innerHTML = "";
      for (const sk of skins) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "anim-pill" + (sk.name === defSkin ? " active" : "");
        btn.dataset.skin = sk.name;
        btn.textContent = sk.name;
        btn.addEventListener("click", () => applySkin(sk.name));
        skinListEl.appendChild(btn);
      }
    } else {
      skinSectionEl.hidden = true;
      skinListEl.innerHTML = "";
    }

    // Animations UI
    animListEl.innerHTML = "";
    for (const a of anims) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "anim-pill";
      btn.dataset.anim = a.name;
      btn.textContent = `${a.name} (${a.duration.toFixed(2)}s)`;
      btn.addEventListener("click", () => {
        playAnimation(a.name, false);
        fitSkeletonToCamera();
      });
      animListEl.appendChild(btn);
    }

    const defAnim = pickDefaultAnimation(anims);
    if (defAnim) {
      playAnimation(defAnim, isEffectItem(item));
    } else {
      skeleton.setToSetupPose();
      applyFlip();
      updateSkeletonTransform(eng, skeleton, 0);
    }

    fitSkeletonToCamera();
    stageStatus.hidden = true;
    fallbackThumb.hidden = true;
    renderFrame(0);
  }

  async function loadSpineItem(item) {
    const token = ++loadToken;
    disposeCurrentSpine();
    animListEl.innerHTML = "";
    animCountEl.textContent = "0";
    skinSectionEl.hidden = true;
    skinListEl.innerHTML = "";
    metaStats.textContent = "Đang tải...";
    fallbackThumb.src = `thumbs/${item.index}.png`;
    fallbackThumb.hidden = true;
    stageStatus.textContent = `Đang tải Spine ${item.spine_version}...`;
    stageStatus.hidden = false;
    pmaToggle.checked = Boolean(item.pma);

    const rtKey = runtimeKeyFor(item);
    activeRuntimeKey = rtKey;
    showOnlyCanvas(rtKey);

    const eng = ensureEngine(rtKey);
    if (!eng) {
      fallbackThumb.hidden = false;
      stageStatus.textContent = "Trình duyệt không hỗ trợ WebGL — hiển thị ảnh tĩnh.";
      return;
    }

    startRenderLoop();

    const atlasUrl = `spine/${item.index}/${encodeURIComponent(item.atlas_file)}`;
    const skelUrl = `spine/${item.index}/${encodeURIComponent(item.skel_file)}`;
    const isJson = item.skel_format === "json";
    const S = eng.S;

    if (eng.is38) {
      // Spine 3.8 AssetManager (used for both 3.8 and 2.1.27)
      const am = new S.webgl.AssetManager(eng.glContext, "");
      activeAssetManager = am;
      am.loadTextureAtlas(atlasUrl);
      if (isJson) am.loadText(skelUrl);
      else am.loadBinary(skelUrl);

      const pollLoad = () => {
        if (token !== loadToken || modalBackdrop.hidden) return;
        if (am.isLoadingComplete()) {
          const errKeys = Object.keys(am.errors || {});
          if (errKeys.length > 0) {
            fallbackThumb.hidden = false;
            stageStatus.textContent = "Không tải được asset Spine — hiển thị ảnh tĩnh.";
            console.error("Spine 3.8 load errors:", am.errors);
            return;
          }
          try {
            const atlas = am.get(atlasUrl);
            const raw = am.get(skelUrl);
            const loader = createSafeAtlasLoader(S, atlas, true);
            let skeletonData;
            if (item.runtime === "2.1") {
              skeletonData = window.readSpine21Binary(S, loader, raw, 1);
            } else if (isJson) {
              skeletonData = new S.SkeletonJson(loader).readSkeletonData(raw);
            } else {
              skeletonData = new S.SkeletonBinary(loader).readSkeletonData(raw);
            }
            finishSetupSkeleton(eng, item, skeletonData);
          } catch (err) {
            console.error("Spine 3.8/2.1 parse error:", err);
            fallbackThumb.hidden = false;
            stageStatus.textContent = `Lỗi đọc Spine: ${err.message}`;
          }
        } else {
          requestAnimationFrame(pollLoad);
        }
      };
      requestAnimationFrame(pollLoad);
    } else {
      // Spine 4.1 & 4.2 AssetManager (Promise-based)
      const am = new S.AssetManager(eng.glContext, "");
      activeAssetManager = am;
      am.loadTextureAtlas(atlasUrl);
      if (isJson) am.loadText(skelUrl);
      else am.loadBinary(skelUrl);

      try {
        await am.loadAll();
      } catch (err) {
        if (token !== loadToken || modalBackdrop.hidden) return;
        fallbackThumb.hidden = false;
        stageStatus.textContent = "Không tải được asset Spine — hiển thị ảnh tĩnh.";
        console.error("Spine 4.x load error:", err);
        return;
      }

      if (token !== loadToken || modalBackdrop.hidden) return;
      if (am.hasErrors()) {
        fallbackThumb.hidden = false;
        stageStatus.textContent = "Không tải được asset Spine — hiển thị ảnh tĩnh.";
        console.error("Spine 4.x load errors:", am.getErrors());
        return;
      }

      try {
        const atlas = am.require(atlasUrl);
        const raw = am.require(skelUrl);
        const loader = createSafeAtlasLoader(S, atlas, false);
        let skeletonData;
        if (isJson) {
          skeletonData = new S.SkeletonJson(loader).readSkeletonData(raw);
        } else {
          skeletonData = new S.SkeletonBinary(loader).readSkeletonData(raw);
        }
        finishSetupSkeleton(eng, item, skeletonData);
      } catch (err) {
        console.error("Spine 4.x parse error:", err);
        fallbackThumb.hidden = false;
        stageStatus.textContent = `Lỗi đọc Spine: ${err.message}`;
      }
    }
  }

  function renderRelatedLinks(item) {
    const rel = (item.related || [])
      .map((idx) => state.byIndex.get(idx))
      .filter(Boolean);

    if (rel.length === 0) {
      relatedSectionEl.hidden = true;
      relatedListEl.innerHTML = "";
      return;
    }

    relatedSectionEl.hidden = false;
    relatedCountEl.textContent = String(rel.length);
    relatedListEl.innerHTML = "";
    for (const r of rel) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "related-chip";
      btn.innerHTML = `${catBadgeHtml(r)} <span>${escapeHtml(r.name)}</span>`;
      btn.addEventListener("click", () => openModalByItem(r));
      relatedListEl.appendChild(btn);
    }
  }

  function renderDownloadButtons(item) {
    downloadRow.innerHTML = "";
    const addLink = (label, file) => {
      const a = document.createElement("a");
      a.className = "btn btn-secondary btn-sm";
      a.href = `spine/${item.index}/${encodeURIComponent(file)}`;
      a.download = file;
      a.textContent = label;
      downloadRow.appendChild(a);
    };
    addLink(`Tải .${item.skel_format}`, item.skel_file);
    addLink("Tải .atlas", item.atlas_file);
    const pages = item.atlas_pages || [];
    if (pages.length === 1) {
      addLink("Tải .png", pages[0]);
    } else {
      pages.forEach((p, idx) => addLink(`PNG #${idx + 1}`, p));
    }
  }

  function openModalByFilteredIdx(filteredIdx) {
    if (filteredIdx < 0 || filteredIdx >= state.filtered.length) return;
    state.currentModalIdx = filteredIdx;
    openModalByItem(state.filtered[filteredIdx], filteredIdx);
  }

  function openModalByItem(item, knownFilteredIdx = -1) {
    if (!item) return;
    const fIdx = knownFilteredIdx >= 0
      ? knownFilteredIdx
      : state.filtered.findIndex((x) => x.index === item.index);
    state.currentModalIdx = fIdx;
    state.currentItem = item;

    modalIndex.textContent = `#${padIndex(item.index)}`;
    modalTitle.textContent = item.name;
    modalSubtitle.textContent = `${item.id} · ${item.category_label} · Spine ${item.spine_version}`;
    metaCategory.innerHTML = `${catBadgeHtml(item)} <span style="margin-left:6px">${escapeHtml(item.category_label)}</span>`;
    metaVersion.textContent = `Spine ${item.spine_version} (${item.skel_format.toUpperCase()})`;
    metaId.textContent = item.id;
    const ids = [];
    if (item.item_id) ids.push(`Item: ${item.item_id}`);
    if (item.appearance_id) ids.push(`App: ${item.appearance_id}`);
    metaItemId.textContent = ids.length ? ids.join(" · ") : "—";
    metaPath.textContent = item.resource_base;
    modalStaticThumb.src = `thumbs/${item.index}.png`;
    modalStaticThumb.alt = item.name;
    metaThumbName.textContent = `thumbs/${item.index}.png`;

    renderDownloadButtons(item);
    setStageBg(isEffectItem(item) ? "bg-dark" : "bg-light");
    renderRelatedLinks(item);

    prevBtn.disabled = fIdx <= 0;
    nextBtn.disabled = fIdx < 0 || fIdx >= state.filtered.length - 1;

    modalBackdrop.hidden = false;
    document.body.style.overflow = "hidden";
    loadSpineItem(item);
  }

  function closeModal() {
    loadToken++;
    modalBackdrop.hidden = true;
    document.body.style.overflow = "";
    stopRenderLoop();
    disposeCurrentSpine();
  }

  // Event listeners
  searchInput.addEventListener("input", (e) => {
    state.search = e.target.value;
    applyFilters();
  });

  clearSearchBtn.addEventListener("click", () => {
    state.search = "";
    searchInput.value = "";
    applyFilters();
    searchInput.focus();
  });

  versionSelect.addEventListener("change", (e) => {
    state.version = e.target.value;
    applyFilters();
  });

  featureSelect.addEventListener("change", (e) => {
    state.feature = e.target.value;
    applyFilters();
  });

  sortSelect.addEventListener("change", (e) => {
    state.sort = e.target.value;
    applyFilters();
  });

  viewGridBtn.addEventListener("click", () => {
    state.view = "grid";
    viewGridBtn.classList.add("active");
    viewTableBtn.classList.remove("active");
    renderResults(true);
  });

  viewTableBtn.addEventListener("click", () => {
    state.view = "table";
    viewTableBtn.classList.add("active");
    viewGridBtn.classList.remove("active");
    renderResults(true);
  });

  loadMoreBtn.addEventListener("click", () => renderResults(false));

  resetFiltersBtn.addEventListener("click", () => {
    state.search = "";
    state.category = "all";
    state.version = "all";
    state.feature = "all";
    searchInput.value = "";
    versionSelect.value = "all";
    featureSelect.value = "all";
    buildCatTabs();
    applyFilters();
  });

  closeModalBtn.addEventListener("click", closeModal);
  modalBackdrop.addEventListener("click", (e) => {
    if (e.target === modalBackdrop) closeModal();
  });

  prevBtn.addEventListener("click", () => {
    if (state.currentModalIdx > 0) openModalByFilteredIdx(state.currentModalIdx - 1);
  });

  nextBtn.addEventListener("click", () => {
    if (state.currentModalIdx >= 0 && state.currentModalIdx < state.filtered.length - 1) {
      openModalByFilteredIdx(state.currentModalIdx + 1);
    }
  });

  document.addEventListener("keydown", (e) => {
    if (modalBackdrop.hidden) return;
    if (e.key === "Escape") closeModal();
    if (e.key === "ArrowLeft" && state.currentModalIdx > 0) openModalByFilteredIdx(state.currentModalIdx - 1);
    if (e.key === "ArrowRight" && state.currentModalIdx >= 0 && state.currentModalIdx < state.filtered.length - 1) {
      openModalByFilteredIdx(state.currentModalIdx + 1);
    }
    if (e.key === " " && e.target.tagName !== "INPUT" && e.target.tagName !== "BUTTON") {
      e.preventDefault();
      isPlaying = !isPlaying;
      playPauseBtn.textContent = isPlaying ? "Tạm dừng" : "Phát tiếp";
    }
  });

  playPauseBtn.addEventListener("click", () => {
    isPlaying = !isPlaying;
    playPauseBtn.textContent = isPlaying ? "Tạm dừng" : "Phát tiếp";
  });

  speedRange.addEventListener("input", (e) => {
    playbackSpeed = parseFloat(e.target.value);
    speedReadout.textContent = `${playbackSpeed.toFixed(2)}x`;
  });

  loopToggle.addEventListener("change", () => {
    if (activeAnimName) playAnimation(activeAnimName, false);
  });

  flipXBtn.addEventListener("click", () => {
    isFlippedX = !isFlippedX;
    applyFlip();
    const eng = getActiveEngine();
    if (eng && activeSkeleton) {
      updateSkeletonTransform(eng, activeSkeleton, 0);
      renderFrame(0);
    }
  });

  snapshotBtn.addEventListener("click", () => {
    const eng = getActiveEngine();
    if (!eng || !state.currentItem) return;
    renderFrame(0);
    const link = document.createElement("a");
    link.download = `${state.currentItem.id}_${activeAnimName || "pose"}.png`;
    link.href = eng.canvas.toDataURL("image/png");
    link.click();
  });

  fitViewBtn.addEventListener("click", fitSkeletonToCamera);

  for (const dot of bgDots) {
    dot.addEventListener("click", () => setStageBg(dot.dataset.bg));
  }

  // Camera pan & zoom
  stageBox.addEventListener("wheel", (e) => {
    const eng = getActiveEngine();
    if (!eng || !activeSkeleton) return;
    e.preventDefault();
    const factor = e.deltaY > 0 ? 1.12 : 0.89;
    eng.sceneRenderer.camera.zoom = Math.min(Math.max(eng.sceneRenderer.camera.zoom * factor, 0.08), 10);
    eng.sceneRenderer.camera.update();
  }, { passive: false });

  stageBox.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".stage-overlay-top")) return;
    const eng = getActiveEngine();
    if (!eng || !activeSkeleton) return;
    isDragging = true;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    camStartX = eng.sceneRenderer.camera.position.x;
    camStartY = eng.sceneRenderer.camera.position.y;
    stageBox.setPointerCapture(e.pointerId);
  });

  stageBox.addEventListener("pointermove", (e) => {
    const eng = getActiveEngine();
    if (!isDragging || !eng) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const dx = (e.clientX - dragStartX) * dpr * eng.sceneRenderer.camera.zoom;
    const dy = (e.clientY - dragStartY) * dpr * eng.sceneRenderer.camera.zoom;
    eng.sceneRenderer.camera.position.x = camStartX - dx;
    eng.sceneRenderer.camera.position.y = camStartY + dy;
    eng.sceneRenderer.camera.update();
  });

  stageBox.addEventListener("pointerup", (e) => {
    if (isDragging) {
      isDragging = false;
      try {
        stageBox.releasePointerCapture(e.pointerId);
      } catch (_) {}
    }
  });

  window.addEventListener("resize", () => {
    const eng = getActiveEngine();
    if (!modalBackdrop.hidden && eng && activeSkeleton) {
      syncCanvasSize(eng);
    }
  });

  // Boot
  fetch("spine_list.json")
    .then((res) => res.json())
    .then((data) => {
      state.all = data;
      state.byIndex = new Map(data.map((it) => [it.index, it]));
      buildCatTabs();
      applyFilters();
      const params = new URLSearchParams(window.location.search);
      const openParam = params.get("open");
      if (openParam) {
        const asInt = parseInt(openParam, 10);
        const match = !isNaN(asInt)
          ? state.byIndex.get(asInt)
          : state.all.find((it) => it.id === openParam || it.item_id === openParam);
        if (match) openModalByItem(match);
      }
    })
    .catch((err) => {
      resultCountEl.textContent = "Lỗi tải dữ liệu";
      console.error(err);
    });
})();
