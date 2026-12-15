(() => {
  "use strict";

  const STORAGE_KEY = "y2z_ui_theme_v1";
  const VERSION_KEY = "y2z_ui_theme_ver";

  const API_BASE = (() => {
    if (window.YEYINTZ_API_BASE) return String(window.YEYINTZ_API_BASE).replace(/\/+$/, "");
    if (window.Y2Z_API_BASE) return String(window.Y2Z_API_BASE).replace(/\/+$/, "");
    if (window.API_BASE) return String(window.API_BASE).replace(/\/+$/, "");
    const meta = document.querySelector('meta[name="api-base"]');
    if (meta && meta.content) return meta.content.trim().replace(/\/+$/, "");
    return location.hostname.includes("onrender.com") || location.hostname === "localhost"
      ? ""
      : "https://tgbotweblogin.onrender.com";
  })();

  const DEFAULT_UI_CONFIG = {
    glassAlpha: 0.52,
    glassBlur: 10,
    rimGlow: 0.25,
    rimSpeed: 10,
    rimColor1: "#38bdf8",
    rimColor2: "#818cf8",
    dotSpacing: 40,
    dotSize: 1.1,
    dotIdleAlpha: 0.08,
    rippleSpeed: 6.5,
    rippleMaxRadius: 240,
    rippleGlow: 0.75,
    autoLightEnabled: true,
    autoLightSpeed: 3.5,
    dotColorCount: 3,
    dotColors: ["#38bdf8", "#818cf8", "#2dd4bf", "#60a5fa", "#c084fc"],
    snowCount: 18,
    snowSpeed: 0.9,
    snowColor: "#ffffff"
  };

  function numOr(val, fallback) {
    if (val === null || val === undefined || val === "") return fallback;
    const n = Number(val);
    return Number.isFinite(n) ? n : fallback;
  }

  function hexToRgb(hex) {
    const clean = String(hex || "#38bdf8").replace("#", "").trim();
    const full = clean.length === 3
      ? clean.split("").map((c) => c + c).join("")
      : clean.padEnd(6, "0").slice(0, 6);
    const num = parseInt(full, 16);
    if (Number.isNaN(num)) return { r: 56, g: 189, b: 248 };
    return {
      r: (num >> 16) & 255,
      g: (num >> 8) & 255,
      b: num & 255
    };
  }

  function normalizeConfig(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    return {
      ...DEFAULT_UI_CONFIG,
      ...src,
      dotColors: Array.isArray(src.dotColors) && src.dotColors.length === 5
        ? [...src.dotColors]
        : [...DEFAULT_UI_CONFIG.dotColors]
    };
  }

  function loadSavedConfig() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return normalizeConfig(DEFAULT_UI_CONFIG);
      return normalizeConfig(JSON.parse(raw));
    } catch {
      return normalizeConfig(DEFAULT_UI_CONFIG);
    }
  }

  let cfg = loadSavedConfig();

  function applyCssVars(c) {
    const root = document.documentElement;
    const alpha = Math.max(0, Math.min(0.95, numOr(c.glassAlpha, 0.52)));
    const innerAlpha = alpha <= 0 ? 0 : Math.min(0.96, alpha + 0.06);
    const requestedBlur = Math.max(0, numOr(c.glassBlur, 10));
    const compactScreen = window.matchMedia && window.matchMedia("(max-width: 560px)").matches;
    const reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const blurPx = Math.min(requestedBlur, compactScreen || reducedMotion ? 4 : 10);
    const rimGlow = Math.max(0, Math.min(1, numOr(c.rimGlow, 0.25)));
    const rimSpeedVal = Math.max(0, numOr(c.rimSpeed, 10));
    const r1 = hexToRgb(c.rimColor1);
    const r2 = hexToRgb(c.rimColor2);

    root.style.setProperty("--glass-surface", `rgba(13, 15, 20, ${alpha.toFixed(2)})`);
    root.style.setProperty("--glass-inner", `rgba(8, 10, 14, ${innerAlpha.toFixed(2)})`);
    root.style.setProperty("--glass-blur", `${blurPx}px`);
    root.style.setProperty("--rim-glow", String(rimGlow));
    root.style.setProperty("--rim-speed", `${rimSpeedVal > 0 ? rimSpeedVal : 10}s`);
    root.style.setProperty("--rim-play-state", rimSpeedVal > 0 ? "running" : "paused");
    root.style.setProperty("--rim-rgb-1", `${r1.r}, ${r1.g}, ${r1.b}`);
    root.style.setProperty("--rim-rgb-2", `${r2.r}, ${r2.g}, ${r2.b}`);
  }

  applyCssVars(cfg);

  async function autoCleanUserCache(newVersion, freshConfig) {
    try {
      localStorage.removeItem(STORAGE_KEY);
      const keysToPurge = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && (k.startsWith("y2z_cache_") || k.startsWith("y2z_tt_cache_"))) {
          keysToPurge.push(k);
        }
      }
      keysToPurge.forEach((k) => localStorage.removeItem(k));

      if ("caches" in window && typeof window.caches.keys === "function") {
        const cacheNames = await window.caches.keys();
        await Promise.allSettled(cacheNames.map((name) => window.caches.delete(name)));
      }

      if ("serviceWorker" in navigator && navigator.serviceWorker.getRegistrations) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.allSettled(regs.map((r) => r.update()));
      }

      localStorage.setItem(STORAGE_KEY, JSON.stringify(freshConfig));
      localStorage.setItem(VERSION_KEY, String(newVersion));
    } catch {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(freshConfig));
        localStorage.setItem(VERSION_KEY, String(newVersion));
      } catch {}
    }
  }

  function findAuthToken() {
    const knownKeys = ["y2z_session", "y2z_token", "session_token", "auth_token", "token"];
    for (const k of knownKeys) {
      const val = localStorage.getItem(k);
      if (val && val.includes(".") && val.length > 20) return val.trim();
    }
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || k === STORAGE_KEY || k === VERSION_KEY) continue;
      const val = localStorage.getItem(k);
      if (val && /^[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}$/.test(val.trim())) {
        return val.trim();
      }
    }
    return "";
  }

  let isPreviewingDraft = false;

  async function syncGlobalThemeFromServer() {
    if (isPreviewingDraft) return;
    try {
      const res = await fetch(`${API_BASE}/api/ui-theme?t=${Date.now()}`, {
        method: "GET",
        cache: "no-store",
        headers: { "Cache-Control": "no-cache" }
      });
      if (!res.ok) return;
      const data = await res.json();
      if (!data || !data.ok || !data.config) return;

      const remoteVersion = String(data.version || 1);
      const localVersion = localStorage.getItem(VERSION_KEY);
      const nextCfg = normalizeConfig(data.config);

      if (localVersion !== remoteVersion) {
        await autoCleanUserCache(remoteVersion, nextCfg);
      } else {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(nextCfg));
      }

      if (!isPreviewingDraft && window.Y2Z_UI_ENGINE) {
        window.Y2Z_UI_ENGINE.previewConfig(nextCfg, false);
      }
    } catch {
      // Offline fallback
    }
  }

  const dotCanvas = document.getElementById("y2zDotGridCanvas");
  const snowCanvas = document.getElementById("y2zSnowOverlay");
  if (!dotCanvas || !snowCanvas) return;

  const dCtx = dotCanvas.getContext("2d", { alpha: true, desynchronized: true });
  const sCtx = snowCanvas.getContext("2d", { alpha: true, desynchronized: true });
  if (!dCtx || !sCtx) return;

  let width = 0;
  let height = 0;
  let dpr = 1;
  let isPageVisible = !document.hidden;
  const reduceMotion = Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const lowPowerDevice = reduceMotion || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
  const frameInterval = lowPowerDevice ? 1000 / 24 : 1000 / 30;
  let lastFrameAt = 0;

  let gridDots = [];
  let ripples = [];
  let autoLights = [];
  let snowFlakes = [];
  let glowSprites = [];
  let snowSprite = null;

  const pointer = {
    x: -9999,
    y: -9999,
    active: false,
    lastRippleAt: 0
  };

  function makeGlowSprite(hex) {
    const { r, g, b } = hexToRgb(hex);
    const size = 48;
    const half = size * 0.5;
    const off = document.createElement("canvas");
    off.width = size;
    off.height = size;
    const oCtx = off.getContext("2d");

    const grad = oCtx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, `rgba(${Math.min(255, r + 95)}, ${Math.min(255, g + 95)}, ${Math.min(255, b + 95)}, 1)`);
    grad.addColorStop(0.28, `rgba(${r}, ${g}, ${b}, 0.78)`);
    grad.addColorStop(0.62, `rgba(${Math.max(0, r - 20)}, ${Math.max(0, g - 20)}, ${Math.max(0, b - 10)}, 0.22)`);
    grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);

    oCtx.fillStyle = grad;
    oCtx.fillRect(0, 0, size, size);

    oCtx.beginPath();
    oCtx.arc(half, half, 4.2, 0, Math.PI * 2);
    oCtx.fillStyle = `rgba(${Math.min(255, r + 85)}, ${Math.min(255, g + 85)}, ${Math.min(255, b + 85)}, 0.95)`;
    oCtx.fill();

    return off;
  }

  function buildSprites() {
    const count = Math.max(0, Math.min(5, Math.round(numOr(cfg.dotColorCount, 3))));
    const activeHexes = count > 0 ? cfg.dotColors.slice(0, count) : ["#cbd5e1"];
    glowSprites = activeHexes.map((hex) => makeGlowSprite(hex));

    const snowRgb = hexToRgb(cfg.snowColor || "#ffffff");
    const sSize = 16;
    const sHalf = sSize * 0.5;
    const sOff = document.createElement("canvas");
    sOff.width = sSize;
    sOff.height = sSize;
    const soCtx = sOff.getContext("2d");
    const sGrad = soCtx.createRadialGradient(sHalf, sHalf, 0, sHalf, sHalf, sHalf);
    sGrad.addColorStop(0, `rgba(${snowRgb.r}, ${snowRgb.g}, ${snowRgb.b}, 1)`);
    sGrad.addColorStop(0.65, `rgba(${snowRgb.r}, ${snowRgb.g}, ${snowRgb.b}, 0.75)`);
    sGrad.addColorStop(1, `rgba(${snowRgb.r}, ${snowRgb.g}, ${snowRgb.b}, 0)`);
    soCtx.fillStyle = sGrad;
    soCtx.fillRect(0, 0, sSize, sSize);
    snowSprite = sOff;
  }

  function buildScene() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    width = window.innerWidth;
    height = window.innerHeight;

    [dotCanvas, snowCanvas].forEach((c) => {
      c.width = Math.floor(width * dpr);
      c.height = Math.floor(height * dpr);
      c.style.width = width + "px";
      c.style.height = height + "px";
    });

    dCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const rawSpacing = numOr(cfg.dotSpacing, 48);
    if (rawSpacing <= 0) {
      gridDots = [];
    } else {
      const spacing = Math.max(lowPowerDevice ? 48 : 28, Math.min(80, rawSpacing));
      const cols = Math.ceil(width / spacing) + 1;
      const rows = Math.ceil(height / spacing) + 1;
      const offsetX = (width - (cols - 1) * spacing) * 0.5;
      const offsetY = (height - (rows - 1) * spacing) * 0.5;

      gridDots = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          gridDots.push({
            bx: offsetX + c * spacing,
            by: offsetY + r * spacing,
            colorIdx: (r * 7 + c * 13 + ((Math.random() * 5) | 0)) % 5
          });
        }
      }
    }

    const orbCount = reduceMotion ? 0 : (width < 640 ? 1 : (lowPowerDevice ? 2 : 3));
    autoLights = Array.from({ length: orbCount }, (_, idx) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      angle: Math.random() * Math.PI * 2,
      turnRate: (Math.random() - 0.5) * 0.032,
      colorIdx: idx % 5,
      phase: Math.random() * Math.PI * 2
    }));

    const configuredSnow = Math.round(numOr(cfg.snowCount, 14));
    const snowTotal = reduceMotion ? 0 : Math.max(0, Math.min(lowPowerDevice ? 10 : 20, configuredSnow));
    snowFlakes = Array.from({ length: snowTotal }, () => {
      const depth = 0.65 + Math.random() * 0.55;
      const x = Math.random() * width;
      const y = Math.random() * height;
      return {
        x, y, prevX: x, prevY: y,
        size: (3.2 + Math.random() * 4.8) * depth,
        vy: (0.45 + Math.random() * 0.9) * depth,
        drift: (0.12 + Math.random() * 0.3) * depth,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.62 + Math.random() * 0.3
      };
    });
  }

  function spawnRipple(x, y, isTap = false) {
    const baseMax = Math.max(0, numOr(cfg.rippleMaxRadius, 240));
    if (baseMax <= 0) return;

    const baseSpeed = Math.max(0, numOr(cfg.rippleSpeed, 6.5));
    const count = Math.max(1, Math.min(5, Math.round(numOr(cfg.dotColorCount, 3))));
    ripples.push({
      x,
      y,
      radius: 4,
      maxRadius: isTap ? baseMax : baseMax * 0.72,
      speed: isTap ? baseSpeed : baseSpeed * 0.85,
      bandWidth: isTap ? 52 : 40,
      strength: isTap ? 1.0 : 0.72,
      ttl: 45,
      colorIdx: (Math.random() * count) | 0
    });
    if (ripples.length > 7) ripples.shift();
  }

  function onPointerDown(x, y) {
    pointer.x = x;
    pointer.y = y;
    pointer.active = true;
    pointer.lastRippleAt = performance.now();
    spawnRipple(x, y, true);
  }

  function onPointerMove(x, y) {
    pointer.x = x;
    pointer.y = y;
    pointer.active = true;
    const now = performance.now();
    if (now - pointer.lastRippleAt > 60) {
      pointer.lastRippleAt = now;
      spawnRipple(x, y, false);
    }
  }

  window.addEventListener("pointerdown", (e) => onPointerDown(e.clientX, e.clientY), { passive: true });
  window.addEventListener("pointermove", (e) => onPointerMove(e.clientX, e.clientY), { passive: true });
  window.addEventListener("pointerup", () => { pointer.active = false; }, { passive: true });
  window.addEventListener("pointercancel", () => { pointer.active = false; }, { passive: true });

  window.addEventListener("touchstart", (e) => {
    if (e.touches && e.touches[0]) onPointerDown(e.touches[0].clientX, e.touches[0].clientY);
  }, { passive: true });

  window.addEventListener("touchmove", (e) => {
    if (e.touches && e.touches[0]) onPointerMove(e.touches[0].clientX, e.touches[0].clientY);
  }, { passive: true });

  window.addEventListener("touchend", () => { pointer.active = false; }, { passive: true });

  document.addEventListener("visibilitychange", () => {
    isPageVisible = !document.hidden;
    if (isPageVisible) {
      requestAnimationFrame(render);
      syncGlobalThemeFromServer();
    }
  });

  function render(now = performance.now()) {
    if (!isPageVisible) return;
    if (lastFrameAt && now - lastFrameAt < frameInterval) {
      requestAnimationFrame(render);
      return;
    }
    lastFrameAt = now;

    dCtx.clearRect(0, 0, width, height);
    sCtx.clearRect(0, 0, width, height);

    const spriteCount = glowSprites.length || 1;
    const glowMult = Math.max(0, numOr(cfg.rippleGlow, 0.75));
    const dotBaseRadius = Math.max(0, numOr(cfg.dotSize, 1.1));
    const idleAlpha = Math.max(0, Math.min(0.8, numOr(cfg.dotIdleAlpha, 0.08)));

    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i];
      if (rp.speed > 0) {
        rp.radius += rp.speed;
        if (rp.radius > rp.maxRadius + rp.bandWidth) ripples.splice(i, 1);
      } else {
        rp.ttl -= 1;
        if (rp.ttl <= 0) ripples.splice(i, 1);
      }
    }

    const autoEnabled = !reduceMotion && Boolean(cfg.autoLightEnabled) && autoLights.length > 0 && glowMult > 0;
    const autoRadius = Math.max(70, (numOr(cfg.rippleMaxRadius, 240) || 240) * 0.42);
    const autoRadiusSq = autoRadius * autoRadius;

    if (autoEnabled) {
      const autoVel = Math.max(0, numOr(cfg.autoLightSpeed, 3.5)) * 0.42;
      for (let i = 0; i < autoLights.length; i++) {
        const orb = autoLights[i];
        orb.phase += 0.022;
        if (autoVel > 0) {
          orb.angle += orb.turnRate + Math.sin(orb.phase * 0.7) * 0.012;
          orb.x += Math.cos(orb.angle) * autoVel;
          orb.y += Math.sin(orb.angle) * autoVel;

          if (orb.x < -60) orb.x = width + 60;
          else if (orb.x > width + 60) orb.x = -60;
          if (orb.y < -60) orb.y = height + 60;
          else if (orb.y > height + 60) orb.y = -60;
        }
      }
    }

    if (gridDots.length > 0) {
      const ptrRadius = 92;
      const ptrRadiusSq = ptrRadius * ptrRadius;
      const hasRipples = ripples.length > 0 && glowMult > 0;

      dCtx.beginPath();
      const litDots = [];

      for (let i = 0; i < gridDots.length; i++) {
        const dot = gridDots[i];
        let glow = 0;
        let shiftX = 0;
        let shiftY = 0;
        let spriteIdx = dot.colorIdx % spriteCount;

        if (autoEnabled) {
          for (let a = 0; a < autoLights.length; a++) {
            const orb = autoLights[a];
            const dx = dot.bx - orb.x;
            const dy = dot.by - orb.y;
            const distSq = dx * dx + dy * dy;
            if (distSq < autoRadiusSq && distSq > 0.01) {
              const dist = Math.sqrt(distSq);
              const f = 1 - dist / autoRadius;
              const pulse = 0.65 + 0.35 * Math.sin(orb.phase);
              const intensity = f * f * 0.55 * pulse * glowMult;
              if (intensity > glow) {
                glow = intensity > 1 ? 1 : intensity;
                spriteIdx = (dot.colorIdx + orb.colorIdx) % spriteCount;
              }
              const push = (intensity * 1.6) / dist;
              shiftX += dx * push;
              shiftY += dy * push;
            }
          }
        }

        if (pointer.active && glowMult > 0) {
          const dx = dot.bx - pointer.x;
          const dy = dot.by - pointer.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < ptrRadiusSq && distSq > 0.01) {
            const dist = Math.sqrt(distSq);
            const f = 1 - dist / ptrRadius;
            const ease = f * f * 0.88 * glowMult;
            if (ease > glow) {
              glow = ease > 1 ? 1 : ease;
              spriteIdx = dot.colorIdx % spriteCount;
            }
            const push = (ease * 2.8) / dist;
            shiftX += dx * push;
            shiftY += dy * push;
          }
        }

        if (hasRipples) {
          for (let r = 0; r < ripples.length; r++) {
            const rp = ripples[r];
            const dx = dot.bx - rp.x;
            const dy = dot.by - rp.y;
            const maxBand = rp.radius + rp.bandWidth;
            const minBand = rp.radius > rp.bandWidth ? rp.radius - rp.bandWidth : 0;
            const distSq = dx * dx + dy * dy;

            if (distSq < maxBand * maxBand && distSq > minBand * minBand && distSq > 0.01) {
              const dist = Math.sqrt(distSq);
              const diff = Math.abs(dist - rp.radius);
              if (diff < rp.bandWidth) {
                const wave = Math.cos((diff / rp.bandWidth) * (Math.PI * 0.5));
                const life = rp.speed > 0
                  ? Math.max(0, 1 - rp.radius / rp.maxRadius)
                  : Math.max(0, rp.ttl / 45);
                const intensity = wave * wave * life * rp.strength * glowMult;
                if (intensity > 0.025) {
                  if (intensity > glow) {
                    spriteIdx = (dot.colorIdx + rp.colorIdx) % spriteCount;
                  }
                  glow = Math.min(1, glow + intensity);
                  const push = (intensity * 3.4) / dist;
                  shiftX += dx * push;
                  shiftY += dy * push;
                }
              }
            }
          }
        }

        if (glow > 0.035) {
          litDots.push({
            x: dot.bx + shiftX,
            y: dot.by + shiftY,
            glow,
            spriteIdx
          });
        } else if (dotBaseRadius > 0 && idleAlpha > 0) {
          dCtx.moveTo(dot.bx + dotBaseRadius, dot.by);
          dCtx.arc(dot.bx, dot.by, dotBaseRadius, 0, Math.PI * 2);
        }
      }

      if (dotBaseRadius > 0 && idleAlpha > 0) {
        dCtx.fillStyle = `rgba(148, 163, 184, ${idleAlpha})`;
        dCtx.fill();
      }

      // Crisp micro-LED glow sprites (restrained halo like reference video)
      const effectiveRadius = Math.max(0.75, dotBaseRadius);
      for (let i = 0; i < litDots.length; i++) {
        const ld = litDots[i];
        const sprite = glowSprites[ld.spriteIdx] || glowSprites[0];
        if (!sprite) continue;
        const drawSize = (effectiveRadius + ld.glow * 1.15) * (4.4 + ld.glow * 3.4);
        const half = drawSize * 0.5;
        dCtx.globalAlpha = Math.min(1, 0.3 + ld.glow * 0.7);
        dCtx.drawImage(sprite, ld.x - half, ld.y - half, drawSize, drawSize);
      }
      dCtx.globalAlpha = 1;
    }

    if (snowSprite && snowFlakes.length > 0) {
      const snowVelMult = Math.max(0, numOr(cfg.snowSpeed, 0.9));
      for (let i = 0; i < snowFlakes.length; i++) {
        const s = snowFlakes[i];
        s.prevX = s.x;
        s.prevY = s.y;
        if (snowVelMult > 0) {
          s.phase += 0.022;
          s.y += s.vy * snowVelMult;
          s.x += Math.sin(s.phase) * s.drift;

          if (s.y > height + 12) {
            s.y = -12;
            s.x = Math.random() * width;
            s.prevX = s.x;
            s.prevY = s.y;
          }
          if (s.x > width + 12) s.x = -12;
          else if (s.x < -12) s.x = width + 12;
        }

        const twinkle = 0.68 + 0.32 * (0.5 + 0.5 * Math.sin(s.phase * 2.2));
        const alpha = Math.min(1, s.alpha * twinkle);
        const dx = s.x - s.prevX;
        const dy = s.y - s.prevY;
        const trailX = s.x - dx * 3.5;
        const trailY = s.y - dy * 3.5;
        const trailSize = s.size * 1.65;
        const drawSize = s.size * 2.45;

        // One faint previous-position pass provides a cheap soft motion blur.
        sCtx.globalAlpha = alpha * 0.18;
        sCtx.drawImage(snowSprite, trailX - trailSize * 0.5, trailY - trailSize * 0.5, trailSize, trailSize);
        sCtx.globalAlpha = alpha;
        sCtx.drawImage(snowSprite, s.x - drawSize * 0.5, s.y - drawSize * 0.5, drawSize, drawSize);
      }
      sCtx.globalAlpha = 1;
    }

    requestAnimationFrame(render);
  }

  window.Y2Z_UI_ENGINE = {
    STORAGE_KEY,
    VERSION_KEY,
    API_BASE,
    DEFAULT_UI_CONFIG,
    getSavedConfig: loadSavedConfig,
    setPreviewMode(flag) {
      isPreviewingDraft = Boolean(flag);
    },
    previewConfig(nextCfg, markDraft = true) {
      if (markDraft) isPreviewingDraft = true;
      const prevSpacing = cfg.dotSpacing;
      const prevSnow = cfg.snowCount;
      cfg = normalizeConfig(nextCfg);
      applyCssVars(cfg);
      buildSprites();
      if (prevSpacing !== cfg.dotSpacing || prevSnow !== cfg.snowCount) {
        buildScene();
      }
    },
    async saveGlobalConfig(nextCfg) {
      const clean = normalizeConfig(nextCfg);
      const token = findAuthToken();
      const headers = { "Content-Type": "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch(`${API_BASE}/api/ui-theme`, {
        method: "POST",
        credentials: "include",
        headers,
        body: JSON.stringify({ config: clean })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        throw new Error(data.error || `Server error (${res.status})`);
      }

      isPreviewingDraft = false;
      const publishedCfg = normalizeConfig(data.config || clean);
      await autoCleanUserCache(data.version || Date.now(), publishedCfg);
      this.previewConfig(publishedCfg, false);
      return data;
    },
    saveConfig(nextCfg) {
      return this.saveGlobalConfig(nextCfg);
    },
    syncNow: syncGlobalThemeFromServer
  };

  let resizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(buildScene, 140);
  }, { passive: true });

  buildSprites();
  buildScene();
  requestAnimationFrame(render);
  syncGlobalThemeFromServer();
})();
