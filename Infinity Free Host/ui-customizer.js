(() => {
  "use strict";

  const engine = window.Y2Z_UI_ENGINE;
  if (!engine) return;

  let modal = document.getElementById("uiSettingsModal");
  let eventsBound = false;
  let draft = engine.getSavedConfig();
  let snapshotBeforeOpen = engine.getSavedConfig();

  function buildModalIfMissing() {
    if (modal) return modal;

    const dlg = document.createElement("dialog");
    dlg.id = "uiSettingsModal";
    dlg.className = "modal-box settings-modal";
    dlg.innerHTML = `
      <div class="glass-panel modal-inner">
        <div class="modal-head">
          <h3>🎨 Global UI/UX Settings</h3>
          <button type="button" class="icon-close" id="closeUiSettingsBtn" aria-label="Close">✕</button>
        </div>
        <p class="modal-sub">
          ပြင်ဆင်ပြီး <b>Save &amp; Publish</b> နှိပ်ပါက User အားလုံးထံသို့ တိုက်ရိုက် Update ဖြစ်ပြီး Cache အဟောင်းများကို Auto Clean လုပ်ပေးပါမည်။
        </p>

        <div class="settings-scroll" id="uiSettingsBody">
          <!-- 1. Liquid Glass & 2-Edge Rim -->
          <div class="cfg-group">
            <div class="cfg-group-title">1. Liquid Glass &amp; 2-Edge Glow</div>

            <div class="cfg-row">
              <div class="cfg-row-head"><span>Glass Opacity</span><span id="valGlassAlpha">0.52</span></div>
              <input class="cfg-range" type="range" id="inpGlassAlpha" min="0" max="0.95" step="0.02" />
            </div>

            <div class="cfg-row">
              <div class="cfg-row-head"><span>Backdrop Blur</span><span id="valGlassBlur">10px</span></div>
              <input class="cfg-range" type="range" id="inpGlassBlur" min="0" max="28" step="1" />
            </div>

            <div class="cfg-row">
              <div class="cfg-row-head"><span>2-Edge Rim Brightness</span><span id="valRimGlow">0.25</span></div>
              <input class="cfg-range" type="range" id="inpRimGlow" min="0" max="1" step="0.02" />
            </div>

            <div class="cfg-row">
              <div class="cfg-row-head"><span>Rim Rotation Speed</span><span id="valRimSpeed">10s</span></div>
              <input class="cfg-range" type="range" id="inpRimSpeed" min="0" max="40" step="0.5" />
            </div>

            <div class="cfg-color-strip">
              <label class="cfg-color-chip">Edge 1 <input type="color" id="inpRimColor1" /></label>
              <label class="cfg-color-chip">Edge 2 <input type="color" id="inpRimColor2" /></label>
            </div>
          </div>

          <!-- 2. Dot Matrix & Ripple Controls -->
          <div class="cfg-group">
            <div class="cfg-group-title">2. Dot Matrix &amp; Ripple Controls</div>

            <label class="cfg-toggle-row">
              <span>Resting Auto-Light Sweep</span>
              <input type="checkbox" id="inpAutoLightEnabled" />
            </label>

            <div class="cfg-row">
              <div class="cfg-row-head"><span>Resting Speed (Auto-Light)</span><span id="valAutoLightSpeed">3.5</span></div>
              <input class="cfg-range" type="range" id="inpAutoLightSpeed" min="0" max="30" step="0.5" />
            </div>

            <div class="cfg-row">
              <div class="cfg-row-head"><span>Ripple Speed</span><span id="valRippleSpeed">6.5</span></div>
              <input class="cfg-range" type="range" id="inpRippleSpeed" min="0" max="30" step="0.2" />
            </div>

            <div class="cfg-row">
              <div class="cfg-row-head"><span>Dot Grid Spacing (Density)</span><span id="valDotSpacing">40px</span></div>
              <input class="cfg-range" type="range" id="inpDotSpacing" min="0" max="80" step="2" />
            </div>

            <div class="cfg-row">
              <div class="cfg-row-head"><span>Dot Size</span><span id="valDotSize">1.10</span></div>
              <input class="cfg-range" type="range" id="inpDotSize" min="0" max="4.0" step="0.05" />
            </div>

            <div class="cfg-row">
              <div class="cfg-row-head"><span>Idle Dot Opacity</span><span id="valDotIdleAlpha">0.08</span></div>
              <input class="cfg-range" type="range" id="inpDotIdleAlpha" min="0" max="0.80" step="0.01" />
            </div>

            <div class="cfg-row">
              <div class="cfg-row-head"><span>Touch Ripple Radius</span><span id="valRippleMaxRadius">240px</span></div>
              <input class="cfg-range" type="range" id="inpRippleMaxRadius" min="0" max="700" step="10" />
            </div>

            <div class="cfg-row">
              <div class="cfg-row-head"><span>Ripple Glow Intensity</span><span id="valRippleGlow">0.75</span></div>
              <input class="cfg-range" type="range" id="inpRippleGlow" min="0" max="3.0" step="0.05" />
            </div>

            <div class="cfg-row">
              <div class="cfg-row-head"><span>Active Mix Colors</span><span id="valDotColorCount">3</span></div>
              <input class="cfg-range" type="range" id="inpDotColorCount" min="0" max="5" step="1" />
            </div>

            <div class="cfg-color-strip">
              <label class="cfg-color-chip">C1 <input type="color" id="inpDotColor0" /></label>
              <label class="cfg-color-chip">C2 <input type="color" id="inpDotColor1" /></label>
              <label class="cfg-color-chip">C3 <input type="color" id="inpDotColor2" /></label>
              <label class="cfg-color-chip">C4 <input type="color" id="inpDotColor3" /></label>
              <label class="cfg-color-chip">C5 <input type="color" id="inpDotColor4" /></label>
            </div>
          </div>

          <!-- 3. Foreground Snow Overlay -->
          <div class="cfg-group">
            <div class="cfg-group-title">3. Foreground Snow Overlay</div>

            <div class="cfg-row">
              <div class="cfg-row-head"><span>Snow Particle Count</span><span id="valSnowCount">18</span></div>
              <input class="cfg-range" type="range" id="inpSnowCount" min="0" max="200" step="2" />
            </div>

            <div class="cfg-row">
              <div class="cfg-row-head"><span>Snow Fall Speed</span><span id="valSnowSpeed">0.9x</span></div>
              <input class="cfg-range" type="range" id="inpSnowSpeed" min="0" max="10.0" step="0.1" />
            </div>

            <div class="cfg-color-strip">
              <label class="cfg-color-chip">Snow Color <input type="color" id="inpSnowColor" /></label>
            </div>
          </div>
        </div>

        <div id="uiSaveStatusMsg" class="alert-banner" hidden style="margin-top:12px;"></div>

        <div class="settings-footer">
          <button type="button" class="btn btn-ghost" id="uiCfgResetBtn">Reset Default</button>
          <div class="settings-footer-right">
            <button type="button" class="btn btn-ghost" id="uiCfgCancelBtn">Cancel</button>
            <button type="button" class="btn btn-run" id="uiCfgSaveBtn">Save &amp; Publish</button>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(dlg);
    modal = dlg;
    return dlg;
  }

  function syncFormInputs(c) {
    const setVal = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.value = val;
    };
    const setTxt = (id, txt) => {
      const el = document.getElementById(id);
      if (el) el.textContent = txt;
    };

    setVal("inpGlassAlpha", c.glassAlpha);
    setTxt("valGlassAlpha", Number(c.glassAlpha).toFixed(2));

    setVal("inpGlassBlur", c.glassBlur);
    setTxt("valGlassBlur", `${c.glassBlur}px`);

    setVal("inpRimGlow", c.rimGlow);
    setTxt("valRimGlow", Number(c.rimGlow).toFixed(2));

    setVal("inpRimSpeed", c.rimSpeed);
    setTxt("valRimSpeed", Number(c.rimSpeed) === 0 ? "0s (Paused)" : `${c.rimSpeed}s`);

    setVal("inpRimColor1", c.rimColor1);
    setVal("inpRimColor2", c.rimColor2);

    const autoChk = document.getElementById("inpAutoLightEnabled");
    if (autoChk) autoChk.checked = Boolean(c.autoLightEnabled);

    setVal("inpAutoLightSpeed", c.autoLightSpeed);
    setTxt("valAutoLightSpeed", Number(c.autoLightSpeed).toFixed(1));

    setVal("inpRippleSpeed", c.rippleSpeed);
    setTxt("valRippleSpeed", Number(c.rippleSpeed).toFixed(1));

    setVal("inpDotSpacing", c.dotSpacing);
    setTxt("valDotSpacing", Number(c.dotSpacing) === 0 ? "0px (Off)" : `${c.dotSpacing}px`);

    setVal("inpDotSize", c.dotSize);
    setTxt("valDotSize", Number(c.dotSize).toFixed(2));

    setVal("inpDotIdleAlpha", c.dotIdleAlpha);
    setTxt("valDotIdleAlpha", Number(c.dotIdleAlpha).toFixed(2));

    setVal("inpRippleMaxRadius", c.rippleMaxRadius);
    setTxt("valRippleMaxRadius", `${c.rippleMaxRadius}px`);

    setVal("inpRippleGlow", c.rippleGlow);
    setTxt("valRippleGlow", Number(c.rippleGlow).toFixed(2));

    setVal("inpDotColorCount", c.dotColorCount);
    setTxt("valDotColorCount", Number(c.dotColorCount) === 0 ? "0 (Mono)" : String(c.dotColorCount));

    (c.dotColors || []).forEach((hex, idx) => {
      setVal(`inpDotColor${idx}`, hex);
    });

    setVal("inpSnowCount", c.snowCount);
    setTxt("valSnowCount", String(c.snowCount));

    setVal("inpSnowSpeed", c.snowSpeed);
    setTxt("valSnowSpeed", `${Number(c.snowSpeed).toFixed(1)}x`);

    setVal("inpSnowColor", c.snowColor);
  }

  function bindModalEvents() {
    buildModalIfMissing();
    if (eventsBound) return;
    eventsBound = true;

    const bindRange = (inputId, key) => {
      const inp = document.getElementById(inputId);
      if (!inp) return;
      inp.addEventListener("input", () => {
        draft[key] = Number(inp.value);
        syncFormInputs(draft);
        engine.previewConfig(draft, true);
      });
    };

    const bindColor = (inputId, key) => {
      const inp = document.getElementById(inputId);
      if (!inp) return;
      inp.addEventListener("input", () => {
        draft[key] = inp.value;
        engine.previewConfig(draft, true);
      });
    };

    bindRange("inpGlassAlpha", "glassAlpha");
    bindRange("inpGlassBlur", "glassBlur");
    bindRange("inpRimGlow", "rimGlow");
    bindRange("inpRimSpeed", "rimSpeed");
    bindColor("inpRimColor1", "rimColor1");
    bindColor("inpRimColor2", "rimColor2");

    const autoChk = document.getElementById("inpAutoLightEnabled");
    if (autoChk) {
      autoChk.addEventListener("change", () => {
        draft.autoLightEnabled = autoChk.checked;
        engine.previewConfig(draft, true);
      });
    }

    bindRange("inpAutoLightSpeed", "autoLightSpeed");
    bindRange("inpRippleSpeed", "rippleSpeed");
    bindRange("inpDotSpacing", "dotSpacing");
    bindRange("inpDotSize", "dotSize");
    bindRange("inpDotIdleAlpha", "dotIdleAlpha");
    bindRange("inpRippleMaxRadius", "rippleMaxRadius");
    bindRange("inpRippleGlow", "rippleGlow");
    bindRange("inpDotColorCount", "dotColorCount");

    for (let i = 0; i < 5; i++) {
      const cInp = document.getElementById(`inpDotColor${i}`);
      if (cInp) {
        cInp.addEventListener("input", () => {
          draft.dotColors[i] = cInp.value;
          engine.previewConfig(draft, true);
        });
      }
    }

    bindRange("inpSnowCount", "snowCount");
    bindRange("inpSnowSpeed", "snowSpeed");
    bindColor("inpSnowColor", "snowColor");

    const closeWithoutSave = () => {
      engine.setPreviewMode(false);
      engine.previewConfig(snapshotBeforeOpen, false);
      if (modal && modal.open) modal.close();
    };

    document.getElementById("closeUiSettingsBtn")?.addEventListener("click", closeWithoutSave);
    document.getElementById("uiCfgCancelBtn")?.addEventListener("click", closeWithoutSave);

    document.getElementById("uiCfgResetBtn")?.addEventListener("click", () => {
      draft = {
        ...engine.DEFAULT_UI_CONFIG,
        dotColors: [...engine.DEFAULT_UI_CONFIG.dotColors]
      };
      syncFormInputs(draft);
      engine.previewConfig(draft, true);
    });

    const saveBtn = document.getElementById("uiCfgSaveBtn");
    const statusBox = document.getElementById("uiSaveStatusMsg");

    saveBtn?.addEventListener("click", async () => {
      saveBtn.disabled = true;
      const origText = saveBtn.textContent;
      saveBtn.textContent = "Publishing...";
      if (statusBox) statusBox.hidden = true;

      try {
        await engine.saveGlobalConfig(draft);
        snapshotBeforeOpen = engine.getSavedConfig();
        saveBtn.textContent = "✅ Published!";
        setTimeout(() => {
          saveBtn.disabled = false;
          saveBtn.textContent = origText;
          if (modal && modal.open) modal.close();
        }, 650);
      } catch (err) {
        saveBtn.disabled = false;
        saveBtn.textContent = origText;
        if (statusBox) {
          statusBox.textContent = `❌ ${err.message || "Failed to publish settings."}`;
          statusBox.hidden = false;
        }
      }
    });
  }

  function openSettingsDialog() {
    bindModalEvents();
    snapshotBeforeOpen = engine.getSavedConfig();
    draft = {
      ...snapshotBeforeOpen,
      dotColors: [...(snapshotBeforeOpen.dotColors || engine.DEFAULT_UI_CONFIG.dotColors)]
    };
    const statusBox = document.getElementById("uiSaveStatusMsg");
    if (statusBox) statusBox.hidden = true;
    syncFormInputs(draft);
    if (modal && !modal.open) modal.showModal();
  }

  window.Y2Z_OPEN_UI_SETTINGS = openSettingsDialog;

  document.addEventListener("click", (e) => {
    const trigger = e.target.closest("#openUiSettingsBtn, .btn-settings-gear, [data-open-ui-settings]");
    if (trigger) {
      e.preventDefault();
      openSettingsDialog();
    }
  });
})();
