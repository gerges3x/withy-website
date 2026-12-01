/**
 * Withy - Interactive Seasonal Experience Engine
 * Handles dynamic scenic backdrops, physics-based falling particles,
 * realistic ground accumulation, mouse wind & snow/leaf plowing, and click flurries.
 */

(function () {
  'use strict';

  const section = document.getElementById('seasons');
  if (!section) return;

  const canvas = document.getElementById('seasons-interactive-canvas');
  if (!canvas) return;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // State
  let currentSeason = section.getAttribute('data-active-season') || 'winter';
  let width = 0;
  let height = 0;
  let dpr = 1;
  let animationFrameId = null;

  // Mouse & interaction state
  const mouse = {
    x: -1000,
    y: -1000,
    vx: 0,
    vy: 0,
    prevX: -1000,
    prevY: -1000,
    isDown: false,
    hovering: false,
  };

  // Particles
  let activeParticles = [];
  const maxActiveParticles = 145;

  // Ground Accumulation
  const binWidth = 6; // px per slice
  let numBins = 0;
  let groundBins = [];
  let settledItems = [];
  const maxSettledItems = 180;

  // Season Configurations
  const SEASONS = {
    winter: {
      accent: '#E8BD72',
      spawnRate: 1.25,
      maxHeight: 54,
    },
    ramadan: {
      accent: '#F3D079',
      spawnRate: 1.0,
      maxHeight: 38,
    },
    spring: {
      accent: '#FFB6C1',
      spawnRate: 1.15,
      maxHeight: 42,
    },
    autumn: {
      accent: '#FFA043',
      spawnRate: 1.25,
      maxHeight: 50,
    },
    halloween: {
      accent: '#FF8C2B',
      spawnRate: 1.05,
      maxHeight: 40,
    },
  };

  function resize() {
    const rect = section.getBoundingClientRect();
    width = rect.width;
    height = rect.height;
    dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const oldBins = groundBins;
    numBins = Math.ceil(width / binWidth) + 1;
    groundBins = new Float32Array(numBins);

    if (oldBins && oldBins.length > 0) {
      for (let i = 0; i < numBins; i++) {
        const srcIdx = Math.floor((i / numBins) * oldBins.length);
        groundBins[i] = oldBins[srcIdx] || 0;
      }
    } else {
      for (let i = 0; i < numBins; i++) {
        groundBins[i] = 12 + Math.sin(i * 0.12) * 5 + Math.cos(i * 0.05) * 4;
      }
    }
  }

  function seedSettledItems(season) {
    settledItems = [];
    const count = season === 'winter' ? 0 : 40;
    for (let i = 0; i < count; i++) {
      const x = Math.random() * width;
      const bin = Math.min(numBins - 1, Math.max(0, Math.floor(x / binWidth)));
      const baseH = groundBins[bin] || 15;
      settledItems.push({
        x: x,
        y: height - baseH + (Math.random() * 10 - 5),
        type: season,
        rot: Math.random() * Math.PI * 2,
        scale: 0.7 + Math.random() * 0.45,
        colorIdx: Math.floor(Math.random() * 5),
        alpha: 0.8 + Math.random() * 0.2,
      });
    }
  }

  function createParticle(customX, customY, isBurst = false) {
    const x = customX !== undefined ? customX : Math.random() * width;
    const y = customY !== undefined ? customY : (isBurst ? customY : -20 - Math.random() * 40);

    let vx = (Math.random() - 0.5) * 1.3;
    let vy = 1.0 + Math.random() * 1.7;

    if (isBurst) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 2.5 + Math.random() * 4.5;
      vx = Math.cos(angle) * speed;
      vy = Math.sin(angle) * speed - 1.5;
    }

    return {
      x,
      y,
      vx,
      vy,
      season: currentSeason,
      size: 3.5 + Math.random() * 6,
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.06,
      pitch: Math.random() * Math.PI,
      pitchSpeed: 0.02 + Math.random() * 0.04,
      wobble: Math.random() * Math.PI * 2,
      wobbleSpeed: 0.03 + Math.random() * 0.05,
      opacity: 0.82 + Math.random() * 0.18,
      colorIdx: Math.floor(Math.random() * 5),
      life: isBurst ? 1.0 : null,
      decay: isBurst ? 0.008 + Math.random() * 0.012 : 0,
    };
  }

  function spawnParticles() {
    const cfg = SEASONS[currentSeason] || SEASONS.winter;
    if (activeParticles.length < maxActiveParticles && Math.random() < cfg.spawnRate) {
      activeParticles.push(createParticle());
    }
  }

  function spawnBurst(x, y, count = 24) {
    for (let i = 0; i < count; i++) {
      activeParticles.push(createParticle(x, y, true));
    }
  }

  function updatePhysics() {
    mouse.vx = mouse.x - mouse.prevX;
    mouse.vy = mouse.y - mouse.prevY;
    mouse.prevX = mouse.x;
    mouse.prevY = mouse.y;

    const mouseDistSq = mouse.vx * mouse.vx + mouse.vy * mouse.vy;
    const isMouseMoving = mouseDistSq > 1;

    // Plowing / scattering accumulated items along bottom
    if (mouse.y > height - 95 && mouse.y < height + 40 && mouse.x > 0 && mouse.x < width) {
      const centerBin = Math.floor(mouse.x / binWidth);
      const radius = 6;
      for (let b = centerBin - radius; b <= centerBin + radius; b++) {
        if (b >= 0 && b < numBins) {
          const dist = Math.abs(b - centerBin);
          const plowForce = Math.max(0, (radius - dist) / radius);
          groundBins[b] = Math.max(4, groundBins[b] - plowForce * 3.5);
        }
      }

      if (isMouseMoving && Math.random() < 0.4) {
        const p = createParticle(mouse.x + (Math.random() - 0.5) * 30, mouse.y - 5, true);
        p.vy = -Math.random() * 3.5 - 1.5;
        p.vx = (Math.random() - 0.5) * 4 + mouse.vx * 0.25;
        activeParticles.push(p);
      }
    }

    for (let i = 1; i < numBins - 1; i++) {
      groundBins[i] = groundBins[i] * 0.96 + ((groundBins[i - 1] + groundBins[i + 1]) / 2) * 0.04;
    }

    for (let i = activeParticles.length - 1; i >= 0; i--) {
      const p = activeParticles[i];

      p.wobble += p.wobbleSpeed;
      p.pitch += p.pitchSpeed;
      p.rot += p.rotSpeed;

      let sway = Math.sin(p.wobble) * 0.6;
      if (p.season === 'autumn') sway *= 1.85;
      if (p.season === 'spring') sway *= 1.45;

      const dx = p.x - mouse.x;
      const dy = p.y - mouse.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 110 && dist > 0) {
        const force = (110 - dist) / 110;
        p.vx += (dx / dist) * force * 1.8;
        p.vy += (dy / dist) * force * 1.2;
      }

      p.x += p.vx + sway;
      p.y += p.vy;

      p.vx *= 0.98;
      if (p.vy > 4.5) p.vy *= 0.97;

      if (p.life !== null) {
        p.life -= p.decay;
        if (p.life <= 0) {
          activeParticles.splice(i, 1);
          continue;
        }
      }

      const bin = Math.min(numBins - 1, Math.max(0, Math.floor(p.x / binWidth)));
      const groundY = height - groundBins[bin];

      if (p.y >= groundY - 2) {
        const cfg = SEASONS[p.season] || SEASONS.winter;
        if (groundBins[bin] < cfg.maxHeight) {
          groundBins[bin] += 1.15;
          if (bin > 0) groundBins[bin - 1] += 0.55;
          if (bin < numBins - 1) groundBins[bin + 1] += 0.55;
        }

        if (p.season !== 'winter' && Math.random() < 0.65) {
          if (settledItems.length >= maxSettledItems) {
            settledItems.shift();
          }
          settledItems.push({
            x: p.x,
            y: groundY + (Math.random() * 5 - 2),
            type: p.season,
            rot: p.rot,
            scale: 0.65 + Math.random() * 0.4,
            colorIdx: p.colorIdx,
            alpha: 0.88,
          });
        }

        activeParticles.splice(i, 1);
        continue;
      }

      if (p.y > height + 40 || p.x < -60 || p.x > width + 60) {
        activeParticles.splice(i, 1);
      }
    }
  }

  function drawGroundAccumulation() {
    if (numBins <= 1) return;

    ctx.save();

    if (currentSeason === 'winter') {
      const grad = ctx.createLinearGradient(0, height - 60, 0, height);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
      grad.addColorStop(0.4, 'rgba(235, 245, 255, 0.92)');
      grad.addColorStop(1, 'rgba(195, 219, 242, 0.9)');

      ctx.beginPath();
      ctx.moveTo(0, height);
      ctx.lineTo(0, height - groundBins[0]);
      for (let i = 0; i < numBins - 1; i++) {
        const x1 = i * binWidth;
        const y1 = height - groundBins[i];
        const x2 = (i + 1) * binWidth;
        const y2 = height - groundBins[i + 1];
        ctx.quadraticCurveTo(x1, y1, (x1 + x2) / 2, (y1 + y2) / 2);
      }
      ctx.lineTo(width, height - groundBins[numBins - 1]);
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else if (currentSeason === 'ramadan') {
      const grad = ctx.createLinearGradient(0, height - 40, 0, height);
      grad.addColorStop(0, 'rgba(243, 208, 121, 0.72)');
      grad.addColorStop(0.5, 'rgba(212, 168, 70, 0.35)');
      grad.addColorStop(1, 'rgba(24, 28, 64, 0.85)');

      ctx.beginPath();
      ctx.moveTo(0, height);
      ctx.lineTo(0, height - groundBins[0] * 0.65);
      for (let i = 0; i < numBins - 1; i++) {
        const x1 = i * binWidth;
        const y1 = height - groundBins[i] * 0.65;
        const x2 = (i + 1) * binWidth;
        const y2 = height - groundBins[i + 1] * 0.65;
        ctx.quadraticCurveTo(x1, y1, (x1 + x2) / 2, (y1 + y2) / 2);
      }
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 235, 170, 0.65)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    } else if (currentSeason === 'spring') {
      const grad = ctx.createLinearGradient(0, height - 45, 0, height);
      grad.addColorStop(0, 'rgba(120, 199, 72, 0.75)');
      grad.addColorStop(1, 'rgba(45, 99, 43, 0.92)');

      ctx.beginPath();
      ctx.moveTo(0, height);
      ctx.lineTo(0, height - groundBins[0] * 0.7);
      for (let i = 0; i < numBins - 1; i++) {
        const x1 = i * binWidth;
        const y1 = height - groundBins[i] * 0.7;
        const x2 = (i + 1) * binWidth;
        const y2 = height - groundBins[i + 1] * 0.7;
        ctx.quadraticCurveTo(x1, y1, (x1 + x2) / 2, (y1 + y2) / 2);
      }
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
    } else if (currentSeason === 'autumn') {
      const grad = ctx.createLinearGradient(0, height - 50, 0, height);
      grad.addColorStop(0, 'rgba(241, 106, 31, 0.55)');
      grad.addColorStop(0.5, 'rgba(188, 61, 20, 0.65)');
      grad.addColorStop(1, 'rgba(62, 24, 14, 0.85)');

      ctx.beginPath();
      ctx.moveTo(0, height);
      ctx.lineTo(0, height - groundBins[0] * 0.75);
      for (let i = 0; i < numBins - 1; i++) {
        const x1 = i * binWidth;
        const y1 = height - groundBins[i] * 0.75;
        const x2 = (i + 1) * binWidth;
        const y2 = height - groundBins[i + 1] * 0.75;
        ctx.quadraticCurveTo(x1, y1, (x1 + x2) / 2, (y1 + y2) / 2);
      }
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
    } else if (currentSeason === 'halloween') {
      const grad = ctx.createLinearGradient(0, height - 45, 0, height);
      grad.addColorStop(0, 'rgba(53, 25, 77, 0.72)');
      grad.addColorStop(1, 'rgba(12, 3, 20, 0.92)');

      ctx.beginPath();
      ctx.moveTo(0, height);
      ctx.lineTo(0, height - groundBins[0] * 0.7);
      for (let i = 0; i < numBins - 1; i++) {
        const x1 = i * binWidth;
        const y1 = height - groundBins[i] * 0.7;
        const x2 = (i + 1) * binWidth;
        const y2 = height - groundBins[i + 1] * 0.7;
        ctx.quadraticCurveTo(x1, y1, (x1 + x2) / 2, (y1 + y2) / 2);
      }
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(180, 130, 230, 0.35)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    ctx.restore();

    for (let i = 0; i < settledItems.length; i++) {
      drawSettledItem(settledItems[i]);
    }
  }

  function drawSettledItem(item) {
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.rotate(item.rot);
    ctx.scale(item.scale, item.scale);
    ctx.globalAlpha = item.alpha || 0.85;

    if (item.type === 'autumn') {
      drawAutumnLeaf(0, 0, 11, item.colorIdx);
    } else if (item.type === 'spring') {
      drawSakuraPetal(0, 0, 9, item.colorIdx);
    } else if (item.type === 'ramadan') {
      drawGoldenStar(0, 0, 6);
    } else if (item.type === 'halloween') {
      drawMiniPumpkin(0, 0, 10);
    }

    ctx.restore();
  }

  function drawWinterSnowflake(x, y, size, opacity) {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = opacity;
    ctx.fillStyle = '#ffffff';

    if (size < 4.5) {
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(-size, 0);
        ctx.lineTo(size, 0);
        ctx.stroke();
        ctx.rotate(Math.PI / 3);
      }
      ctx.beginPath();
      ctx.arc(0, 0, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawGoldenStar(x, y, size) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#FFE082';
    ctx.shadowColor = '#FFCA28';
    ctx.shadowBlur = 8;

    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 === 0 ? size : size * 0.42;
      const angle = (i * Math.PI) / 4;
      const sx = Math.cos(angle) * r;
      const sy = Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawSakuraPetal(x, y, size, colorIdx) {
    const colors = ['#FF94B6', '#FFB6C1', '#FFD1DF', '#FFFFFF', '#FFE082'];
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = colors[colorIdx % colors.length];

    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.bezierCurveTo(size * 0.8, -size * 0.7, size * 0.7, size * 0.4, 0, size);
    ctx.bezierCurveTo(-size * 0.7, size * 0.4, -size * 0.8, -size * 0.7, 0, -size);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 105, 180, 0.3)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(0, size * 0.8);
    ctx.lineTo(0, -size * 0.4);
    ctx.stroke();
    ctx.restore();
  }

  // Veined oval-pointed leaf matching autumn.eps illustration style!
  function drawAutumnLeaf(x, y, size, colorIdx) {
    const leafColors = ['#F16A1F', '#FFC038', '#BC3D14', '#FA8B1E', '#E65100'];
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = leafColors[colorIdx % leafColors.length];

    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.bezierCurveTo(size * 0.68, -size * 0.55, size * 0.75, size * 0.35, 0, size * 0.9);
    ctx.bezierCurveTo(-size * 0.75, size * 0.35, -size * 0.68, -size * 0.55, 0, -size);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#3E180E';
    ctx.lineWidth = 1.05;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, size * 1.18);
    ctx.lineTo(0, -size * 0.72);
    ctx.moveTo(0, size * 0.35);
    ctx.lineTo(size * 0.35, size * 0.05);
    ctx.moveTo(0, size * 0.35);
    ctx.lineTo(-size * 0.35, size * 0.05);
    ctx.moveTo(0, -size * 0.05);
    ctx.lineTo(size * 0.28, -size * 0.32);
    ctx.moveTo(0, -size * 0.05);
    ctx.lineTo(-size * 0.28, -size * 0.32);
    ctx.stroke();

    ctx.restore();
  }

  function drawMiniPumpkin(x, y, size) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#E65100';
    ctx.beginPath();
    ctx.ellipse(0, 0, size, size * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#2E7D32';
    ctx.fillRect(-size * 0.15, -size * 1.05, size * 0.3, size * 0.35);

    ctx.fillStyle = '#FFE082';
    ctx.shadowColor = '#FF9100';
    ctx.shadowBlur = 6;

    ctx.beginPath();
    ctx.moveTo(-size * 0.4, -size * 0.2);
    ctx.lineTo(-size * 0.2, -size * 0.2);
    ctx.lineTo(-size * 0.3, -size * 0.4);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(size * 0.4, -size * 0.2);
    ctx.lineTo(size * 0.2, -size * 0.2);
    ctx.lineTo(size * 0.3, -size * 0.4);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.arc(0, size * 0.1, size * 0.5, 0.2, Math.PI - 0.2);
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = '#FFE082';
    ctx.stroke();
    ctx.restore();
  }

  function drawMiniBat(x, y, size, flapAngle) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#12051C';
    ctx.strokeStyle = '#381B4F';
    ctx.lineWidth = 0.8;

    const wingSpread = size * 1.4;
    const flapY = Math.sin(flapAngle) * (size * 0.5);

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-wingSpread * 0.5, -size - flapY, -wingSpread, flapY);
    ctx.quadraticCurveTo(-wingSpread * 0.5, size * 0.4, 0, size * 0.6);
    ctx.quadraticCurveTo(wingSpread * 0.5, size * 0.4, wingSpread, flapY);
    ctx.quadraticCurveTo(wingSpread * 0.5, -size - flapY, 0, 0);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, -size * 0.2, size * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function render() {
    ctx.clearRect(0, 0, width, height);

    spawnParticles();
    updatePhysics();
    drawGroundAccumulation();

    for (let i = 0; i < activeParticles.length; i++) {
      const p = activeParticles[i];
      const alpha = p.life !== null ? p.life * p.opacity : p.opacity;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.scale(1, Math.cos(p.pitch));

      if (p.season === 'winter') {
        drawWinterSnowflake(0, 0, p.size, alpha);
      } else if (p.season === 'ramadan') {
        ctx.globalAlpha = alpha;
        if (p.colorIdx === 0) {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.8, 0.4, 2.8);
          ctx.lineWidth = 2.2;
          ctx.strokeStyle = '#FFE082';
          ctx.stroke();
        } else {
          drawGoldenStar(0, 0, p.size);
        }
      } else if (p.season === 'spring') {
        ctx.globalAlpha = alpha;
        drawSakuraPetal(0, 0, p.size * 1.1, p.colorIdx);
      } else if (p.season === 'autumn') {
        ctx.globalAlpha = alpha;
        drawAutumnLeaf(0, 0, p.size * 1.25, p.colorIdx);
      } else if (p.season === 'halloween') {
        ctx.globalAlpha = alpha;
        if (p.colorIdx === 0) {
          drawMiniPumpkin(0, 0, p.size * 1.1);
        } else if (p.colorIdx === 1) {
          drawMiniBat(0, 0, p.size * 1.2, p.wobble * 2);
        } else {
          ctx.fillStyle = p.colorIdx % 2 === 0 ? '#FF5722' : '#9C27B0';
          ctx.shadowColor = '#FF9800';
          ctx.shadowBlur = 6;
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.45, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
    }

    animationFrameId = requestAnimationFrame(render);
  }

  function setSeason(seasonName) {
    if (!SEASONS[seasonName]) return;
    currentSeason = seasonName;
    section.setAttribute('data-active-season', seasonName);

    const sceneries = section.querySelectorAll('.season-scenery');
    sceneries.forEach((sc) => {
      sc.classList.toggle('is-active', sc.getAttribute('data-scene') === seasonName);
    });

    const cards = section.querySelectorAll('.season-card');
    cards.forEach((card) => {
      const match = card.getAttribute('data-season') === seasonName;
      card.classList.toggle('is-active', match);
      card.setAttribute('aria-selected', match ? 'true' : 'false');
    });

    seedSettledItems(seasonName);
    spawnBurst(width * 0.5, height * 0.4, 28);
  }

  function initEvents() {
    window.addEventListener('resize', resize, { passive: true });

    section.addEventListener('mousemove', (e) => {
      const rect = section.getBoundingClientRect();
      mouse.x = e.clientX - rect.left;
      mouse.y = e.clientY - rect.top;
      mouse.hovering = true;
    });

    section.addEventListener('mouseenter', (e) => {
      const rect = section.getBoundingClientRect();
      mouse.x = e.clientX - rect.left;
      mouse.y = e.clientY - rect.top;
      mouse.prevX = mouse.x;
      mouse.prevY = mouse.y;
      mouse.hovering = true;
    });

    section.addEventListener('mouseleave', () => {
      mouse.hovering = false;
      mouse.x = -1000;
      mouse.y = -1000;
    });

    section.addEventListener('click', (e) => {
      if (e.target.closest('a') || e.target.closest('button')) return;
      const rect = section.getBoundingClientRect();
      spawnBurst(e.clientX - rect.left, e.clientY - rect.top, 24);
    });

    section.addEventListener('touchmove', (e) => {
      if (e.touches.length > 0) {
        const rect = section.getBoundingClientRect();
        mouse.x = e.touches[0].clientX - rect.left;
        mouse.y = e.touches[0].clientY - rect.top;
      }
    }, { passive: true });

    section.addEventListener('touchend', () => {
      mouse.x = -1000;
      mouse.y = -1000;
    });

    const cards = section.querySelectorAll('.season-card');
    cards.forEach((card) => {
      card.setAttribute('role', 'button');
      card.setAttribute('tabindex', '0');

      card.addEventListener('click', () => {
        const s = card.getAttribute('data-season');
        if (s) {
          setSeason(s);
          const rect = card.getBoundingClientRect();
          const sRect = section.getBoundingClientRect();
          spawnBurst(rect.left - sRect.left + rect.width / 2, rect.top - sRect.top, 20);
        }
      });

      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          const s = card.getAttribute('data-season');
          if (s) setSeason(s);
        }
      });
    });

    const showcaseBtn = section.querySelector('[data-season-showcase]');
    if (showcaseBtn) {
      showcaseBtn.addEventListener('click', () => {
        const active = section.classList.toggle('is-showcase');
        showcaseBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
        const onText = showcaseBtn.getAttribute('data-on');
        const offText = showcaseBtn.getAttribute('data-off');
        const labelEl = showcaseBtn.querySelector('.showcase-label');
        if (labelEl && onText && offText) {
          labelEl.textContent = active ? onText : offText;
        }
      });
    }
  }

  resize();
  setSeason(currentSeason);
  initEvents();
  render();

  window.WithySeasons = {
    setSeason,
    spawnBurst,
    getCurrentSeason: () => currentSeason,
  };
})();
