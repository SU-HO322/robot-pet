/**
 * pet_canvas.js — Lively SVG expression, cursor/focus eye-tracking, head-tilt,
 * and HiDPI Canvas particle animator for VOLT-7 (strictly pinned to Askane tokens).
 */
(function (global) {
  const SVG_NS = "http://www.w3.org/2000/svg";

  // Askane 5-color palette: #161616, #FF5D22, #9A9896, #F3F1EE, #FFFFFF
  const PALETTE = {
    ink: "#161616",
    accent: "#FF5D22",
    muted: "#9A9896",
    warm: "#F3F1EE",
    white: "#FFFFFF",
  };

  const EXPRESSION_THEMES = {
    ecstatic: {
      color: PALETTE.accent,
      stroke: PALETTE.white,
      halo: "rgba(255, 93, 34, 0.35)",
      shadow: "rgba(255, 93, 34, 0.35)",
      visorGlow: "rgba(255, 93, 34, 0.22)",
      core: PALETTE.accent,
      mouth: "M 130 142 Q 160 166 190 142",
      cheekOpacity: "0.75",
      antRotateL: "-8",
      antRotateR: "8",
      eyeMode: "ecstatic",
    },
    happy: {
      color: PALETTE.white,
      stroke: PALETTE.white,
      halo: "rgba(255, 93, 34, 0.26)",
      shadow: "rgba(255, 93, 34, 0.28)",
      visorGlow: "rgba(255, 255, 255, 0.1)",
      core: PALETTE.accent,
      mouth: "M 136 146 Q 160 160 184 146",
      cheekOpacity: "0.55",
      antRotateL: "0",
      antRotateR: "0",
      eyeMode: "happy",
    },
    neutral: {
      color: PALETTE.warm,
      stroke: PALETTE.muted,
      halo: "rgba(243, 241, 238, 0.18)",
      shadow: "rgba(0, 0, 0, 0.35)",
      visorGlow: "rgba(243, 241, 238, 0.08)",
      core: PALETTE.warm,
      mouth: "M 138 148 L 182 148",
      cheekOpacity: "0",
      antRotateL: "0",
      antRotateR: "0",
      eyeMode: "neutral",
    },
    hungry: {
      color: PALETTE.accent,
      stroke: PALETTE.accent,
      halo: "rgba(255, 93, 34, 0.32)",
      shadow: "rgba(255, 93, 34, 0.3)",
      visorGlow: "rgba(255, 93, 34, 0.16)",
      core: PALETTE.accent,
      mouth: "M 138 151 Q 149 144 160 151 Q 171 158 182 151",
      cheekOpacity: "0",
      antRotateL: "-6",
      antRotateR: "6",
      eyeMode: "hungry",
    },
    sleepy: {
      color: PALETTE.muted,
      stroke: PALETTE.muted,
      halo: "rgba(154, 152, 150, 0.18)",
      shadow: "rgba(0, 0, 0, 0.28)",
      visorGlow: "rgba(154, 152, 150, 0.08)",
      core: PALETTE.muted,
      mouth: "M 152 150 A 8 5 0 1 0 168 150 A 8 5 0 1 0 152 150",
      cheekOpacity: "0",
      antRotateL: "-10",
      antRotateR: "10",
      eyeMode: "sleepy",
    },
    sad: {
      color: PALETTE.muted,
      stroke: PALETTE.muted,
      halo: "rgba(154, 152, 150, 0.2)",
      shadow: "rgba(0, 0, 0, 0.3)",
      visorGlow: "rgba(154, 152, 150, 0.08)",
      core: PALETTE.muted,
      mouth: "M 136 156 Q 160 142 184 156",
      cheekOpacity: "0",
      antRotateL: "-12",
      antRotateR: "12",
      eyeMode: "sad",
    },
    critical: {
      color: PALETTE.accent,
      stroke: PALETTE.accent,
      halo: "rgba(255, 93, 34, 0.35)",
      shadow: "rgba(255, 93, 34, 0.35)",
      visorGlow: "rgba(255, 93, 34, 0.22)",
      core: PALETTE.accent,
      mouth: "M 134 155 L 147 146 L 160 155 L 173 146 L 186 155",
      cheekOpacity: "0",
      antRotateL: "6",
      antRotateR: "-6",
      eyeMode: "critical",
    },
  };

  const particles = [];
  let canvas = null;
  let ctx = null;
  let canvasW = 380;
  let canvasH = 320;
  let currentExpression = "happy";
  let isBlinking = false;
  let lastAmbientSpawn = 0;

  let eyeOffsetX = 0;
  let eyeOffsetY = 0;
  let targetEyeX = 0;
  let targetEyeY = 0;
  let zoomTimer = null;
  let isZoomed = false;
  let reactTimer = null;

  function svgEl(tag, attrs = {}) {
    const el = document.createElementNS(SVG_NS, tag);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, String(v)));
    return el;
  }

  function resizeCanvas() {
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvasW = rect.width;
    canvasH = rect.height;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  function applyEyePosition() {
    const leftGroup = document.getElementById("eye-left-group");
    const rightGroup = document.getElementById("eye-right-group");
    if (leftGroup) {
      leftGroup.setAttribute(
        "transform",
        `translate(${(130 + eyeOffsetX).toFixed(2)}, ${(118 + eyeOffsetY).toFixed(2)})`
      );
    }
    if (rightGroup) {
      rightGroup.setAttribute(
        "transform",
        `translate(${(190 + eyeOffsetX).toFixed(2)}, ${(118 + eyeOffsetY).toFixed(2)})`
      );
    }
  }

  function buildEyeNodes(side, mode, color) {
    const nodes = [];
    const dir = side === "left" ? 1 : -1;

    if (isBlinking) {
      nodes.push(
        svgEl("path", {
          d: "M -13 0 Q 0 4 13 0",
          fill: "none",
          stroke: color,
          "stroke-width": "4",
          "stroke-linecap": "round",
        })
      );
      return nodes;
    }

    switch (mode) {
      case "ecstatic":
        nodes.push(
          svgEl("path", {
            d: "M -13 4 Q 0 -13 13 4",
            fill: "none",
            stroke: color,
            "stroke-width": "5",
            "stroke-linecap": "round",
          }),
          svgEl("circle", { cx: 0, cy: -11, r: 2.2, fill: PALETTE.white })
        );
        break;

      case "happy":
        nodes.push(
          svgEl("rect", { x: -11, y: -12, width: 22, height: 24, rx: 11, fill: color }),
          svgEl("circle", { cx: -3.5, cy: -4.5, r: 3.5, fill: PALETTE.accent }),
          svgEl("circle", { cx: 4, cy: 3.5, r: 1.8, fill: PALETTE.warm, opacity: "0.8" })
        );
        break;

      case "neutral":
        nodes.push(
          svgEl("rect", { x: -10, y: -9, width: 20, height: 18, rx: 8, fill: color }),
          svgEl("circle", { cx: -3, cy: -3, r: 2.6, fill: PALETTE.ink, opacity: "0.7" })
        );
        break;

      case "hungry":
        nodes.push(
          svgEl("circle", { cx: 0, cy: 1, r: 10.5, fill: color }),
          svgEl("circle", { cx: -3, cy: -3, r: 3.2, fill: PALETTE.white, opacity: "0.9" }),
          svgEl("path", {
            d: side === "left" ? "M -12 -11 L 10 -15" : "M -10 -15 L 12 -11",
            fill: "none",
            stroke: color,
            "stroke-width": "3",
            "stroke-linecap": "round",
          })
        );
        break;

      case "sleepy":
        nodes.push(
          svgEl("path", {
            d: "M -12 -2 Q 0 8 12 -2",
            fill: "none",
            stroke: color,
            "stroke-width": "4.2",
            "stroke-linecap": "round",
          }),
          svgEl("path", {
            d: "M -10 -7 L 10 -7",
            fill: "none",
            stroke: color,
            "stroke-width": "2",
            "stroke-linecap": "round",
            opacity: "0.5",
          })
        );
        break;

      case "sad":
        nodes.push(
          svgEl("ellipse", { cx: 0, cy: 2, rx: 10, ry: 9, fill: color }),
          svgEl("circle", { cx: -2.5 * dir, cy: -1.5, r: 2.5, fill: PALETTE.white, opacity: "0.85" }),
          svgEl("path", {
            d: side === "left" ? "M -12 -8 L 11 -13" : "M -11 -13 L 12 -8",
            fill: "none",
            stroke: PALETTE.ink,
            "stroke-width": "6",
            "stroke-linecap": "round",
          })
        );
        break;

      case "critical":
        nodes.push(
          svgEl("path", {
            d: "M -9 -9 L 9 9 M 9 -9 L -9 9",
            fill: "none",
            stroke: color,
            "stroke-width": "4.5",
            "stroke-linecap": "round",
          })
        );
        break;

      default:
        nodes.push(svgEl("circle", { cx: 0, cy: 0, r: 10, fill: color }));
        break;
    }
    return nodes;
  }

  function updateEyes() {
    const leftGroup = document.getElementById("eye-left-group");
    const rightGroup = document.getElementById("eye-right-group");
    if (!leftGroup || !rightGroup) return;

    const theme = EXPRESSION_THEMES[currentExpression] || EXPRESSION_THEMES.neutral;
    leftGroup.replaceChildren(...buildEyeNodes("left", theme.eyeMode, theme.color));
    rightGroup.replaceChildren(...buildEyeNodes("right", theme.eyeMode, theme.color));
    applyEyePosition();
  }

  function updateFxLayer(expression, theme) {
    const fxLayer = document.getElementById("pet-fx-layer");
    if (!fxLayer) return;
    const items = [];

    if (expression === "ecstatic") {
      items.push(
        svgEl("path", {
          d: "M 108 98 L 110 103 L 115 105 L 110 107 L 108 112 L 106 107 L 101 105 L 106 103 Z",
          fill: PALETTE.white,
        }),
        svgEl("path", {
          d: "M 212 96 L 214 100 L 218 102 L 214 104 L 212 108 L 210 104 L 206 102 L 210 100 Z",
          fill: PALETTE.accent,
        })
      );
    } else if (expression === "sleepy") {
      const z1 = svgEl("text", {
        x: 204,
        y: 102,
        fill: theme.color,
        "font-size": "13",
        "font-weight": "600",
        "font-family": "Figtree, sans-serif",
      });
      z1.textContent = "z";
      const z2 = svgEl("text", {
        x: 214,
        y: 93,
        fill: theme.color,
        "font-size": "10",
        "font-weight": "600",
        "font-family": "Figtree, sans-serif",
        opacity: "0.75",
      });
      z2.textContent = "z";
      items.push(z1, z2);
    } else if (expression === "sad") {
      items.push(
        svgEl("path", {
          d: "M 122 132 Q 118 140 122 143 Q 126 140 122 132 Z",
          fill: PALETTE.warm,
          opacity: "0.9",
        })
      );
    } else if (expression === "hungry") {
      items.push(
        svgEl("path", {
          d: "M 206 135 Q 212 132 216 137",
          fill: "none",
          stroke: PALETTE.accent,
          "stroke-width": "2.2",
          "stroke-linecap": "round",
        }),
        svgEl("path", {
          d: "M 204 142 Q 211 139 216 144",
          fill: "none",
          stroke: PALETTE.accent,
          "stroke-width": "2.2",
          "stroke-linecap": "round",
          opacity: "0.75",
        })
      );
    } else if (expression === "critical") {
      items.push(
        svgEl("path", {
          d: "M 160 89 L 167 101 L 153 101 Z",
          fill: "none",
          stroke: PALETTE.accent,
          "stroke-width": "2",
          "stroke-linejoin": "round",
        }),
        svgEl("line", {
          x1: 160,
          y1: 93,
          x2: 160,
          y2: 97,
          stroke: PALETTE.accent,
          "stroke-width": "2",
          "stroke-linecap": "round",
        }),
        svgEl("circle", { cx: 160, cy: 99, r: 0.9, fill: PALETTE.accent })
      );
    }

    fxLayer.replaceChildren(...items);
  }

  function setExpression(expression) {
    currentExpression = EXPRESSION_THEMES[expression] ? expression : "neutral";
    const theme = EXPRESSION_THEMES[currentExpression];

    const stage = document.getElementById("canvas-stage");
    const svg = document.getElementById("pet-svg");
    const mouth = document.getElementById("pet-mouth");
    const core = document.getElementById("core-led");
    const coreHalo = document.getElementById("core-halo");
    const antL = document.getElementById("antenna-left");
    const antR = document.getElementById("antenna-right");
    const antLHalo = document.getElementById("antenna-left-halo");
    const antRHalo = document.getElementById("antenna-right-halo");
    const antLGroup = document.getElementById("antenna-left-group");
    const antRGroup = document.getElementById("antenna-right-group");
    const chassis = document.getElementById("chassis-frame");
    const visorAmbient = document.getElementById("visor-ambient");
    const shadow = document.getElementById("pet-shadow");
    const cheeks = document.getElementById("pet-cheeks");
    const hoverBeam = document.getElementById("hover-beam");

    if (stage) stage.setAttribute("data-expression", currentExpression);
    if (svg) svg.setAttribute("data-expression", currentExpression);

    if (mouth) {
      mouth.setAttribute("d", theme.mouth);
      mouth.setAttribute("stroke", theme.color);
    }
    if (core) core.setAttribute("fill", theme.core);
    if (coreHalo) coreHalo.setAttribute("fill", theme.halo);
    if (antL) antL.setAttribute("fill", theme.core);
    if (antR) antR.setAttribute("fill", theme.core);
    if (antLHalo) antLHalo.setAttribute("fill", theme.halo);
    if (antRHalo) antRHalo.setAttribute("fill", theme.halo);
    if (antLGroup) antLGroup.setAttribute("transform", `rotate(${theme.antRotateL} 120 68)`);
    if (antRGroup) antRGroup.setAttribute("transform", `rotate(${theme.antRotateR} 200 68)`);
    if (chassis) chassis.setAttribute("stroke", theme.stroke);
    if (visorAmbient) visorAmbient.setAttribute("fill", theme.visorGlow);
    if (shadow) shadow.setAttribute("fill", theme.shadow);
    if (cheeks) cheeks.setAttribute("opacity", theme.cheekOpacity);
    if (hoverBeam) hoverBeam.setAttribute("stroke", theme.core);

    updateEyes();
    updateFxLayer(currentExpression, theme);
  }

  function updateHudTelemetry(pet) {
    const container = document.getElementById("hud-telemetry-pills");
    if (!container || !pet) return;

    const entries = [
      `Fuel ${Math.round(pet.hunger)}%`,
      `Battery ${Math.round(pet.energy)}%`,
      `Mood ${Math.round(pet.mood)}%`,
      `${pet.expression}`,
    ];
    const nodes = entries.map((text) => {
      const span = document.createElement("span");
      span.className = "hud-pill";
      span.textContent = text;
      return span;
    });
    container.replaceChildren(...nodes);
  }

  function zoomToFace(active, autoResetMs = 0) {
    const stage = document.getElementById("canvas-stage");
    const btn = document.getElementById("face-zoom-btn");
    const hud = document.getElementById("face-zoom-hud");
    if (!stage) return;

    if (zoomTimer) {
      clearTimeout(zoomTimer);
      zoomTimer = null;
    }

    isZoomed = Boolean(active);
    stage.classList.toggle("zoomed", isZoomed);

    if (hud) {
      hud.setAttribute("aria-hidden", String(!isZoomed));
    }
    if (btn) {
      btn.setAttribute("aria-pressed", String(isZoomed));
      btn.textContent = isZoomed ? "Reset view" : "Inspect face";
    }

    if (isZoomed) {
      spawnParticle({
        x: canvasW / 2,
        y: canvasH * 0.44,
        shape: "ring",
        color: PALETTE.accent,
        size: 16,
        maxRadius: 92,
        decay: 0.03,
      });
    }

    if (isZoomed && autoResetMs > 0) {
      zoomTimer = setTimeout(() => {
        zoomToFace(false);
      }, autoResetMs);
    }
  }

  function isFaceZoomed() {
    return isZoomed;
  }

  function react(kind) {
    const svg = document.getElementById("pet-svg");
    if (svg) {
      svg.classList.remove("react-pet", "react-boop", "react-tickle");
      void svg.offsetWidth;
      if (kind === "pet" || kind === "boop" || kind === "tickle") {
        svg.classList.add(`react-${kind}`);
        if (reactTimer) clearTimeout(reactTimer);
        reactTimer = setTimeout(() => {
          svg.classList.remove("react-pet", "react-boop", "react-tickle");
        }, 700);
      }
    }

    if (kind === "pet") {
      isBlinking = true;
      updateEyes();
      setTimeout(() => {
        isBlinking = false;
        updateEyes();
      }, 220);
      burst("love");
    } else if (kind === "boop") {
      burst("charge");
    } else if (kind === "tickle") {
      burst("play");
    } else if (kind === "status_scan") {
      zoomToFace(true, 5000);
    }
  }

  function spawnParticle(opts) {
    particles.push(
      Object.assign(
        {
          x: canvasW / 2,
          y: canvasH / 2,
          vx: 0,
          vy: 0,
          gravity: 0.04,
          life: 1.0,
          decay: 0.022,
          size: 4,
          shape: "circle",
          color: PALETTE.accent,
          rotation: Math.random() * Math.PI * 2,
          vr: (Math.random() - 0.5) * 0.14,
          maxRadius: 65,
        },
        opts
      )
    );
  }

  function burst(action) {
    if (!canvas) return;
    resizeCanvas();
    const cx = canvasW / 2;
    const cy = canvasH / 2;
    const colors = [PALETTE.accent, PALETTE.white, PALETTE.warm, PALETTE.muted];

    if (action === "feed") {
      spawnParticle({ x: cx, y: cy + 8, shape: "ring", color: PALETTE.accent, size: 10, maxRadius: 78, decay: 0.032 });
      for (let i = 0; i < 24; i++) {
        const angle = (Math.PI * 2 * i) / 24 + Math.random() * 0.25;
        const speed = 1.6 + Math.random() * 2.8;
        spawnParticle({
          x: cx + (Math.random() - 0.5) * 24,
          y: cy + 6,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.2,
          gravity: 0.055,
          size: 3.5 + Math.random() * 3.5,
          shape: i % 3 === 0 ? "plus" : i % 2 === 0 ? "square" : "circle",
          color: colors[i % 2],
          decay: 0.02,
        });
      }
      return;
    }

    if (action === "charge") {
      spawnParticle({ x: cx, y: cy + 32, shape: "ring", color: PALETTE.accent, size: 8, maxRadius: 90, decay: 0.028 });
      spawnParticle({ x: cx, y: cy - 35, shape: "ring", color: PALETTE.white, size: 6, maxRadius: 65, decay: 0.034 });
      for (let i = 0; i < 26; i++) {
        const angle = (Math.PI * 2 * i) / 26 + Math.random() * 0.2;
        const speed = 2.0 + Math.random() * 3.2;
        spawnParticle({
          x: cx + (Math.random() - 0.5) * 32,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.6,
          gravity: -0.015,
          size: 4 + Math.random() * 3.5,
          shape: i % 2 === 0 ? "bolt" : "diamond",
          color: colors[i % 3],
          decay: 0.024,
        });
      }
      return;
    }

    if (action === "love") {
      spawnParticle({ x: cx, y: cy - 10, shape: "ring", color: PALETTE.accent, size: 10, maxRadius: 76, decay: 0.03 });
      for (let i = 0; i < 18; i++) {
        const angle = (Math.PI * 2 * i) / 18 + Math.random() * 0.2;
        const speed = 1.4 + Math.random() * 2.2;
        spawnParticle({
          x: cx + (Math.random() - 0.5) * 34,
          y: cy - 14,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.3,
          gravity: 0.02,
          size: 4 + Math.random() * 3,
          shape: i % 2 === 0 ? "star" : "circle",
          color: colors[i % 3],
          decay: 0.018,
        });
      }
      return;
    }

    spawnParticle({ x: cx, y: cy, shape: "ring", color: PALETTE.white, size: 10, maxRadius: 88, decay: 0.03 });
    for (let i = 0; i < 28; i++) {
      const angle = (Math.PI * 2 * i) / 28 + Math.random() * 0.22;
      const speed = 1.8 + Math.random() * 3.2;
      spawnParticle({
        x: cx,
        y: cy - 6,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.1,
        gravity: 0.04,
        size: 4 + Math.random() * 4,
        shape: i % 3 === 0 ? "star" : i % 2 === 0 ? "diamond" : "circle",
        color: colors[i % colors.length],
        decay: 0.019,
      });
    }
  }

  function maybeSpawnAmbient(timestamp) {
    if (timestamp - lastAmbientSpawn < 700) return;
    lastAmbientSpawn = timestamp;

    if (currentExpression === "ecstatic") {
      spawnParticle({
        x: canvasW * (0.25 + Math.random() * 0.5),
        y: canvasH * (0.3 + Math.random() * 0.4),
        vx: (Math.random() - 0.5) * 0.4,
        vy: -0.6 - Math.random() * 0.5,
        gravity: 0,
        size: 3.5,
        shape: "star",
        color: PALETTE.accent,
        decay: 0.016,
      });
    } else if (currentExpression === "sleepy") {
      spawnParticle({
        x: canvasW * 0.62 + (Math.random() - 0.5) * 14,
        y: canvasH * 0.34,
        vx: 0.28,
        vy: -0.55,
        gravity: 0,
        size: 11,
        shape: "textZ",
        color: PALETTE.muted,
        decay: 0.012,
      });
    } else if (currentExpression === "critical") {
      spawnParticle({
        x: canvasW * (0.32 + Math.random() * 0.36),
        y: canvasH * (0.32 + Math.random() * 0.36),
        vx: (Math.random() - 0.5) * 1.6,
        vy: (Math.random() - 0.5) * 1.6,
        gravity: 0.02,
        size: 3.2,
        shape: "bolt",
        color: PALETTE.accent,
        decay: 0.035,
      });
    }
  }

  function drawStar(c, r) {
    c.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      c.lineTo(Math.cos(a + Math.PI / 4) * (r * 0.38), Math.sin(a + Math.PI / 4) * (r * 0.38));
    }
    c.closePath();
    c.fill();
  }

  function drawParticle(p) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.strokeStyle = p.color;

    if (p.shape === "ring") {
      const radius = p.size + (1 - p.life) * p.maxRadius;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      return;
    }

    ctx.translate(p.x, p.y);
    ctx.rotate(p.rotation);

    if (p.shape === "square") {
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
    } else if (p.shape === "diamond") {
      ctx.beginPath();
      ctx.moveTo(0, -p.size);
      ctx.lineTo(p.size * 0.75, 0);
      ctx.lineTo(0, p.size);
      ctx.lineTo(-p.size * 0.75, 0);
      ctx.closePath();
      ctx.fill();
    } else if (p.shape === "star") {
      drawStar(ctx, p.size * 1.25);
    } else if (p.shape === "plus") {
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-p.size, 0);
      ctx.lineTo(p.size, 0);
      ctx.moveTo(0, -p.size);
      ctx.lineTo(0, p.size);
      ctx.stroke();
    } else if (p.shape === "bolt") {
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-p.size * 0.4, -p.size);
      ctx.lineTo(p.size * 0.35, -p.size * 0.1);
      ctx.lineTo(-p.size * 0.15, p.size * 0.1);
      ctx.lineTo(p.size * 0.4, p.size);
      ctx.stroke();
    } else if (p.shape === "textZ") {
      ctx.rotate(-p.rotation);
      ctx.font = `600 ${Math.round(p.size)}px Figtree, sans-serif`;
      ctx.fillText("Z", 0, 0);
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, p.size * 0.65, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function tickParticles(timestamp) {
    eyeOffsetX += (targetEyeX - eyeOffsetX) * 0.16;
    eyeOffsetY += (targetEyeY - eyeOffsetY) * 0.16;
    if (Math.abs(targetEyeX - eyeOffsetX) > 0.02 || Math.abs(targetEyeY - eyeOffsetY) > 0.02) {
      applyEyePosition();
    }

    if (ctx && canvas) {
      ctx.clearRect(0, 0, canvasW, canvasH);
      maybeSpawnAmbient(timestamp || 0);

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += p.gravity;
        p.rotation += p.vr;
        p.life -= p.decay;
        if (p.life <= 0) {
          particles.splice(i, 1);
          continue;
        }
        drawParticle(p);
      }
    }
    requestAnimationFrame(tickParticles);
  }

  function lookTowardPoint(clientX, clientY) {
    const stage = document.getElementById("canvas-stage");
    const svg = document.getElementById("pet-svg");
    if (!stage || !svg) return;

    const rect = stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const nx = Math.max(-1, Math.min(1, (clientX - cx) / (rect.width * 0.65)));
    const ny = Math.max(-1, Math.min(1, (clientY - cy) / (rect.height * 0.65)));

    targetEyeX = nx * 6;
    targetEyeY = ny * 4;

    if (!isZoomed) {
      svg.style.setProperty("--bot-rx", `${(-ny * 7).toFixed(2)}deg`);
      svg.style.setProperty("--bot-ry", `${(nx * 9).toFixed(2)}deg`);
    }
  }

  function resetLook() {
    const svg = document.getElementById("pet-svg");
    targetEyeX = 0;
    targetEyeY = 0;
    if (svg) {
      svg.style.setProperty("--bot-rx", "0deg");
      svg.style.setProperty("--bot-ry", "0deg");
    }
  }

  function initPointerAndFocusTracking() {
    const stage = document.getElementById("canvas-stage");
    if (stage) {
      stage.addEventListener("pointermove", (e) => {
        lookTowardPoint(e.clientX, e.clientY);
      });
      stage.addEventListener("pointerleave", resetLook);
    }

    // Track keyboard focus across dashboard controls so VOLT-7 glances toward focus
    document.addEventListener("focusin", (e) => {
      const target = e.target;
      if (!target || typeof target.getBoundingClientRect !== "function") return;
      const dashboard = document.getElementById("dashboard-view");
      if (!dashboard || dashboard.classList.contains("hidden")) return;
      const r = target.getBoundingClientRect();
      lookTowardPoint(r.left + r.width / 2, r.top + r.height / 2);
    });
  }

  function init() {
    canvas = document.getElementById("pet-particles");
    if (canvas) {
      ctx = canvas.getContext("2d");
      resizeCanvas();
      window.addEventListener("resize", resizeCanvas);
      requestAnimationFrame(tickParticles);
    }

    setExpression(currentExpression);
    initPointerAndFocusTracking();

    setInterval(() => {
      if (currentExpression === "sleepy") return;
      if (currentExpression === "critical") {
        const eyes = document.getElementById("pet-eyes");
        if (!eyes) return;
        eyes.setAttribute("opacity", "0.3");
        setTimeout(() => eyes.setAttribute("opacity", "1"), 110);
        return;
      }
      isBlinking = true;
      updateEyes();
      setTimeout(() => {
        isBlinking = false;
        updateEyes();
      }, 140);
    }, 3600);
  }

  global.PetCanvas = {
    init,
    setExpression,
    burst,
    react,
    zoomToFace,
    isFaceZoomed,
    updateHudTelemetry,
  };
})(window);
