/**
 * pet_canvas.js — SVG expression controller & Canvas particle animator for VOLT-7.
 */
(function (global) {
  const EXPRESSION_THEMES = {
    ecstatic: { color: "#22c55e", core: "#4ade80", mouth: "M 130 142 Q 160 166 190 142", eyeRy: 13 },
    happy:    { color: "#38bdf8", core: "#22c55e", mouth: "M 136 146 Q 160 160 184 146", eyeRy: 12 },
    neutral:  { color: "#38bdf8", core: "#38bdf8", mouth: "M 138 148 L 182 148",           eyeRy: 11 },
    hungry:   { color: "#f59e0b", core: "#f59e0b", mouth: "M 140 152 Q 160 142 180 152", eyeRy: 9  },
    sleepy:   { color: "#818cf8", core: "#6366f1", mouth: "M 144 150 Q 160 154 176 150", eyeRy: 4  },
    sad:      { color: "#60a5fa", core: "#f59e0b", mouth: "M 136 156 Q 160 142 184 156", eyeRy: 8  },
    critical: { color: "#ef4444", core: "#ef4444", mouth: "M 136 156 L 148 148 L 160 156 L 172 148 L 184 156", eyeRy: 5 },
  };

  const particles = [];
  let canvas = null;
  let ctx = null;
  let currentExpression = "happy";
  let isBlinking = false;

  function init() {
    canvas = document.getElementById("pet-particles");
    if (canvas) {
      ctx = canvas.getContext("2d");
      requestAnimationFrame(tickParticles);
    }
    setInterval(() => {
      if (currentExpression === "sleepy" || currentExpression === "critical") return;
      isBlinking = true;
      updateEyes();
      setTimeout(() => {
        isBlinking = false;
        updateEyes();
      }, 140);
    }, 3600);
  }

  function updateEyes() {
    const eyeLeft = document.getElementById("eye-left");
    const eyeRight = document.getElementById("eye-right");
    if (!eyeLeft || !eyeRight) return;

    const theme = EXPRESSION_THEMES[currentExpression] || EXPRESSION_THEMES.neutral;
    const r = isBlinking ? 2 : theme.eyeRy;
    eyeLeft.setAttribute("r", String(r));
    eyeRight.setAttribute("r", String(r));
    eyeLeft.setAttribute("fill", theme.color);
    eyeRight.setAttribute("fill", theme.color);
  }

  function setExpression(expression) {
    currentExpression = EXPRESSION_THEMES[expression] ? expression : "neutral";
    const theme = EXPRESSION_THEMES[currentExpression];

    const mouth = document.getElementById("pet-mouth");
    const core = document.getElementById("core-led");
    const antL = document.getElementById("antenna-left");
    const antR = document.getElementById("antenna-right");

    if (mouth) {
      mouth.setAttribute("d", theme.mouth);
      mouth.setAttribute("stroke", theme.color);
    }
    if (core) core.setAttribute("fill", theme.core);
    if (antL) antL.setAttribute("fill", theme.color);
    if (antR) antR.setAttribute("fill", theme.color);

    updateEyes();
  }

  function burst(action) {
    if (!canvas) return;
    const palette = {
      feed: ["#f97316", "#facc15", "#fb923c"],
      charge: ["#38bdf8", "#22d3ee", "#a5f3fc"],
      play: ["#a855f7", "#ec4899", "#4ade80"],
    }[action] || ["#38bdf8"];

    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    for (let i = 0; i < 24; i++) {
      const angle = (Math.PI * 2 * i) / 24 + Math.random() * 0.25;
      const speed = 1.6 + Math.random() * 2.8;
      particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.8,
        life: 1.0,
        size: 3 + Math.random() * 3,
        color: palette[i % palette.length],
      });
    }
  }

  function tickParticles() {
    if (ctx && canvas) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.04;
        p.life -= 0.024;
        if (p.life <= 0) {
          particles.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    requestAnimationFrame(tickParticles);
  }

  global.PetCanvas = { init, setExpression, burst };
})(window);
