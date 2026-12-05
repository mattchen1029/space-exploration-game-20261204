// Astra Surveyor — all canvas drawing.
// One job: turn world + pilot state into a frame. Nothing here mutates the game.

import { COLORS, FLARE_DANGER_RADIUS, FUEL_LOW_WARNING, SCAN_RANGE } from './config.js';
import { planetPosition, remainingSurveyCount } from './world.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function shadeColor(hex, factor) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * factor)));
  const b = Math.min(255, Math.max(0, Math.round((n & 255) * factor)));
  return `rgb(${r},${g},${b})`;
}

/** Deep-space backdrop: gradient, nebula clouds and parallax stars. */
export function drawBackdrop(ctx, view, world) {
  const grad = ctx.createLinearGradient(0, 0, 0, view.height);
  grad.addColorStop(0, COLORS.spaceTop);
  grad.addColorStop(1, COLORS.spaceBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, view.width, view.height);

  for (const cloud of world.nebulae) {
    const sx = (cloud.x - view.cameraX * 0.15) % (view.width + 1600) - 800;
    const sy = (cloud.y - view.cameraY * 0.15) % (view.height + 1600) - 800;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, cloud.radius);
    g.addColorStop(0, `hsla(${cloud.hue}, 70%, 55%, ${cloud.alpha})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(sx - cloud.radius, sy - cloud.radius, cloud.radius * 2, cloud.radius * 2);
  }

  for (const star of world.stars) {
    const sx = star.x - view.cameraX * star.depth;
    const sy = star.y - view.cameraY * star.depth;
    const wrappedX = ((sx % 2600) + 2600) % 2600 - 400;
    const wrappedY = ((sy % 1800) + 1800) % 1800 - 400;
    if (wrappedX < -10 || wrappedX > view.width + 10 || wrappedY < -10 || wrappedY > view.height + 10) continue;
    const twinkle = 0.6 + 0.4 * Math.sin(world.time * 1.7 + star.twinkle);
    ctx.globalAlpha = twinkle;
    ctx.fillStyle = '#dfeaff';
    ctx.fillRect(wrappedX, wrappedY, star.size, star.size);
  }
  ctx.globalAlpha = 1;
}

/** The Meridian star: glowing core, corona and a flare-danger ring when warned. */
export function drawStar(ctx, view, world, flareWarned) {
  const sx = world.star.x - view.cameraX;
  const sy = world.star.y - view.cameraY;
  const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, world.star.radius * 2.4);
  glow.addColorStop(0, 'rgba(255, 236, 170, 0.95)');
  glow.addColorStop(0.35, 'rgba(255, 176, 66, 0.55)');
  glow.addColorStop(1, 'rgba(255, 120, 40, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sx - world.star.radius * 2.4, sy - world.star.radius * 2.4, world.star.radius * 4.8, world.star.radius * 4.8);
  ctx.fillStyle = '#ffdf8a';
  ctx.beginPath();
  ctx.arc(sx, sy, world.star.radius * 0.62, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff6cf';
  ctx.beginPath();
  ctx.arc(sx, sy, world.star.radius * 0.45, 0, Math.PI * 2);
  ctx.fill();

  if (flareWarned) {
    ctx.strokeStyle = 'rgba(255, 90, 60, 0.55)';
    ctx.setLineDash([10, 8]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, FLARE_DANGER_RADIUS, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

/** One planet, drawn in code per kind: bands, craters, rings, glow. */
export function drawPlanet(ctx, view, world, planet) {
  const pos = planetPosition(planet);
  const sx = pos.x - view.cameraX;
  const sy = pos.y - view.cameraY;
  const r = planet.radius;
  if (sx < -r * 3 || sx > view.width + r * 3 || sy < -r * 3 || sy > view.height + r * 3) return;

  // Orbit path.
  ctx.strokeStyle = 'rgba(140, 180, 255, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(-view.cameraX, -view.cameraY, planet.orbit, 0, Math.PI * 2);
  ctx.stroke();

  // Atmosphere glow.
  const glow = ctx.createRadialGradient(sx, sy, r * 0.7, sx, sy, r * 1.45);
  glow.addColorStop(0, 'rgba(0,0,0,0)');
  glow.addColorStop(1, planet.tint + '44');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(sx, sy, r * 1.45, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.clip();

  const base = ctx.createRadialGradient(sx - r * 0.35, sy - r * 0.4, r * 0.1, sx, sy, r * 1.1);
  base.addColorStop(0, shadeColor(planet.tint, 1.35));
  base.addColorStop(0.6, planet.tint);
  base.addColorStop(1, shadeColor(planet.tint, 0.45));
  ctx.fillStyle = base;
  ctx.fillRect(sx - r, sy - r, r * 2, r * 2);

  if (planet.kind === 'gas') {
    for (const band of planet.bands) {
      ctx.fillStyle = band.shade > 0.5 ? 'rgba(255,240,200,0.35)' : 'rgba(120,70,20,0.30)';
      ctx.fillRect(sx - r, sy + band.y * r, r * 2, band.h * r);
    }
    // Great storm spot.
    ctx.fillStyle = 'rgba(220, 90, 40, 0.55)';
    ctx.beginPath();
    ctx.ellipse(sx + r * 0.3, sy + r * 0.25, r * 0.26, r * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (planet.kind === 'lava') {
    ctx.strokeStyle = 'rgba(255, 220, 120, 0.8)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(sx - r + i * r * 0.4, sy - r * 0.5 + i * r * 0.3);
      ctx.bezierCurveTo(sx - r * 0.3, sy + i * r * 0.2, sx + r * 0.2, sy - r * 0.2 + i * r * 0.25, sx + r * 0.9, sy + r * 0.1 + i * r * 0.18);
      ctx.stroke();
    }
  } else {
    // Craters / surface marks for rocky, ice, desert and ocean worlds.
    for (const crater of planet.craters) {
      const cx = sx + Math.cos(crater.a) * crater.d * r;
      const cy = sy + Math.sin(crater.a) * crater.d * r;
      ctx.fillStyle = planet.kind === 'ice' ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.arc(cx, cy, crater.r * r, 0, Math.PI * 2);
      ctx.fill();
    }
    if (planet.kind === 'ocean') {
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.ellipse(sx - r * 0.5 + i * r * 0.28, sy - r * 0.55 + (i % 2) * r * 0.5, r * 0.3, r * 0.08, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();

  // Rings for the ringed world.
  if (planet.kind === 'ringed') {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(-0.42);
    ctx.strokeStyle = 'rgba(220, 200, 160, 0.75)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.7, r * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 245, 220, 0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.45, r * 0.34, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Name + survey state.
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = planet.scanned ? '#8ff0b3' : '#eaf3ff';
  ctx.fillText(planet.scanned ? `✓ ${planet.name}` : planet.name, sx, sy - r - 12);
  if (planet.scanned) {
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillStyle = COLORS.hudDim;
    ctx.fillText('surveyed', sx, sy - r - 28);
  }
}

/** Anomalies: wreck, monolith, fuel vent, signal — each with its own glyph. */
export function drawAnomaly(ctx, view, anomaly) {
  const sx = anomaly.x - view.cameraX;
  const sy = anomaly.y - view.cameraY;
  if (sx < -60 || sx > view.width + 60 || sy < -60 || sy > view.height + 60) return;
  const pulse = 0.5 + 0.5 * Math.sin(Date.now() / 350 + anomaly.x);
  ctx.strokeStyle = anomaly.scanned ? 'rgba(143, 240, 179, 0.8)' : `rgba(255, 209, 102, ${0.5 + pulse * 0.4})`;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.arc(sx, sy, anomaly.radius + 10 + pulse * 4, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = anomaly.scanned ? '#8ff0b3' : '#ffd166';
  ctx.save();
  ctx.translate(sx, sy);
  if (anomaly.kind === 'wreck') {
    ctx.rotate(0.5);
    ctx.fillRect(-14, -5, 28, 10);
    ctx.fillRect(6, -9, 10, 18);
  } else if (anomaly.kind === 'monolith') {
    ctx.fillRect(-6, -18, 12, 36);
  } else if (anomaly.kind === 'vent') {
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7df9ff';
    ctx.beginPath();
    ctx.arc(0, 0, 16 + pulse * 5, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(10, 10);
    ctx.lineTo(-10, 10);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  ctx.font = '600 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = anomaly.scanned ? '#8ff0b3' : '#ffe9a8';
  ctx.fillText(anomaly.scanned ? `✓ ${anomaly.name}` : anomaly.name, sx, sy - anomaly.radius - 22);
}

/** Drifting asteroids, tumbling grey rock. */
export function drawAsteroids(ctx, view, world) {
  for (const rock of world.asteroids) {
    const sx = rock.x - view.cameraX;
    const sy = rock.y - view.cameraY;
    if (sx < -40 || sx > view.width + 40 || sy < -40 || sy > view.height + 40) continue;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(rock.angle);
    ctx.fillStyle = '#8a8f9a';
    ctx.beginPath();
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const rr = rock.radius * (0.75 + 0.25 * Math.sin(i * 2.7));
      const px = Math.cos(a) * rr;
      const py = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.arc(-rock.radius * 0.2, -rock.radius * 0.1, rock.radius * 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/** The survey ship: a small dart with engine glow and a scan beam when scanning. */
export function drawShip(ctx, view, pilot, thrusting, scanBeam) {
  const sx = pilot.x - view.cameraX;
  const sy = pilot.y - view.cameraY;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(pilot.angle + Math.PI / 2);

  if (thrusting) {
    const flicker = 10 + Math.random() * 8;
    const flame = ctx.createLinearGradient(0, 10, 0, 10 + flicker + 14);
    flame.addColorStop(0, 'rgba(255, 220, 120, 0.95)');
    flame.addColorStop(1, 'rgba(255, 90, 40, 0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-5, 10);
    ctx.lineTo(0, 10 + flicker + 14);
    ctx.lineTo(5, 10);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = '#e8eef7';
  ctx.beginPath();
  ctx.moveTo(0, -16);
  ctx.lineTo(10, 10);
  ctx.lineTo(4, 6);
  ctx.lineTo(-4, 6);
  ctx.lineTo(-10, 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#3a6ea8';
  ctx.beginPath();
  ctx.arc(0, -4, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(-11, 4, 3, 6);
  ctx.fillRect(8, 4, 3, 6);
  ctx.restore();

  // Autopilot target line.
  if (pilot.target) {
    const tx = pilot.target.pos.x - view.cameraX;
    const ty = pilot.target.pos.y - view.cameraY;
    ctx.strokeStyle = 'rgba(125, 249, 255, 0.4)';
    ctx.setLineDash([4, 6]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Scan beam: expanding rings from the ship to the target.
  if (scanBeam) {
    const tx = scanBeam.x - view.cameraX;
    const ty = scanBeam.y - view.cameraY;
    const pulse = 1 - scanBeam.progress;
    ctx.strokeStyle = `rgba(125, 249, 255, ${0.25 + pulse * 0.6})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.strokeStyle = `rgba(125, 249, 255, ${0.7 * pulse + 0.2})`;
    ctx.beginPath();
    ctx.arc(tx, ty, 12 + scanBeam.progress * 46, 0, Math.PI * 2);
    ctx.stroke();
    // Scan progress ring around the target.
    ctx.strokeStyle = COLORS.scanBeam;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(tx, ty, scanBeam.radius + 14, -Math.PI / 2, -Math.PI / 2 + scanBeam.progress * Math.PI * 2);
    ctx.stroke();
  }
}

/** Top HUD bar: fuel, hull, minerals, credits, survey data and catalogue progress. */
export function drawHud(ctx, view, pilot, world) {
  const pad = 14;
  const barW = view.width - pad * 2;
  ctx.fillStyle = COLORS.hudPanel;
  roundRect(ctx, pad, pad, barW, 54, 10);
  ctx.fill();
  ctx.strokeStyle = COLORS.hudBorder;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = COLORS.accent;
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText('ASTRA SURVEYOR', pad + 12, pad + 18);
  ctx.fillStyle = COLORS.hudDim;
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText('Meridian system survey', pad + 12, pad + 40);

  const total = world.planets.length + world.anomalies.length;
  const done = total - remainingSurveyCount(world);
  drawResourceBar(ctx, pad + 230, pad + 12, 120, 'FUEL', pilot.fuel, 100, pilot.fuel < FUEL_LOW_WARNING ? COLORS.fuelLow : COLORS.fuelGood);
  drawResourceBar(ctx, pad + 395, pad + 12, 110, 'HULL', pilot.hull, 100, '#7fb8ff');
  drawStat(ctx, pad + 545, pad, 'MINERALS', `${pilot.minerals}`);
  drawStat(ctx, pad + 640, pad, 'CREDITS', `${pilot.credits}`);
  drawStat(ctx, pad + 735, pad, 'SURVEY DATA', `${pilot.data}`);
  ctx.fillStyle = COLORS.hudText;
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText(`CATALOGUE ${done}/${total}`, pad + 860, pad + 27);

  // Flare warning strip.
  if (pilot.flareWarned) {
    ctx.fillStyle = 'rgba(255, 80, 50, 0.85)';
    roundRect(ctx, pad, pad + 62, barW, 26, 8);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('⚠ SOLAR FLARE INBOUND — move away from the star!', view.width / 2, pad + 76);
    ctx.textAlign = 'left';
  }
  ctx.textBaseline = 'alphabetic';
}

function drawResourceBar(ctx, x, y, w, label, value, max, color) {
  ctx.fillStyle = COLORS.hudDim;
  ctx.font = '600 10px system-ui, sans-serif';
  ctx.fillText(label, x, y + 5);
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  roundRect(ctx, x, y + 12, w, 10, 5);
  ctx.fill();
  ctx.fillStyle = color;
  roundRect(ctx, x, y + 12, Math.max(4, (w * value) / max), 10, 5);
  ctx.fill();
  ctx.fillStyle = COLORS.hudText;
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillText(`${Math.ceil(value)}`, x + w + 8, y + 17);
}

function drawStat(ctx, x, y, label, value) {
  ctx.fillStyle = COLORS.hudDim;
  ctx.font = '600 10px system-ui, sans-serif';
  ctx.fillText(label, x, y + 17);
  ctx.fillStyle = COLORS.hudText;
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText(value, x, y + 38);
}

/** Wrap `text` to lines that fit `maxWidth`, at most `maxLines` (last line gets …). */
function wrapLogText(ctx, text, maxWidth, maxLines) {  const words = text.split(' ');
  const lines = [];
  let current = '';
  for (const word of words) {
    const trial = current === '' ? word : `${current} ${word}`;
    if (ctx.measureText(trial).width <= maxWidth || current === '') {
      current = trial;
    } else {
      lines.push(current);
      current = word;
      if (lines.length === maxLines) break;
    }
  }
  if (lines.length < maxLines && current !== '') lines.push(current);
  else if (lines.length === maxLines && current !== '') lines[lines.length - 1] += ' …';
  return lines;
}
/** Right-hand log panel: the newest discoveries, newest first. */
export function drawLogPanel(ctx, view, pilot) {
  const w = 300;
  const x = view.width - w - 14;
  const y = 84;
  const h = 218;
  ctx.fillStyle = COLORS.hudPanel;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = COLORS.hudBorder;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = COLORS.accent;
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('📡 SURVEY LOG', x + 12, y + 22);
  ctx.strokeStyle = COLORS.hudBorder;
  ctx.beginPath();
  ctx.moveTo(x + 12, y + 32);
  ctx.lineTo(x + w - 12, y + 32);
  ctx.stroke();

  ctx.font = '12px system-ui, sans-serif';
  const entries = pilot.log.slice(-5).reverse();
  if (entries.length === 0) {
    ctx.fillStyle = COLORS.hudDim;
    ctx.fillText('No discoveries yet.', x + 12, y + 58);
    ctx.fillText('Fly to a planet and press SPACE', x + 12, y + 78);
    ctx.fillText('to scan it.', x + 12, y + 98);
  } else {
    let lineY = y + 54;
    entries.forEach((entry, i) => {
      const wrapped = wrapLogText(ctx, `› ${entry}`, w - 24, 2);
      ctx.fillStyle = i === 0 ? COLORS.logNew : COLORS.hudText;
      for (const line of wrapped) {
        if (lineY > y + h - 10) return;
        ctx.fillText(line, x + 12, lineY);
        lineY += 16;
      }
      lineY += 4;
    });
  }
}

/** Bottom hint bar: controls, contextual prompt, scan range hint. */
export function drawHintBar(ctx, view, hint) {
  ctx.fillStyle = COLORS.hudPanel;
  roundRect(ctx, 14, view.height - 44, view.width - 28, 30, 8);
  ctx.fill();
  ctx.fillStyle = COLORS.hudText;
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(hint, view.width / 2, view.height - 25);
  ctx.textAlign = 'left';
}

/** Title screen over the live starfield. */
export function drawTitleScreen(ctx, view, world) {
  ctx.fillStyle = 'rgba(4, 8, 20, 0.55)';
  ctx.fillRect(0, 0, view.width, view.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 64px system-ui, sans-serif';
  ctx.fillText('ASTRA SURVEYOR', view.width / 2, view.height / 2 - 110);
  ctx.fillStyle = COLORS.accent;
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillText('Chart the Meridian system. Scan every world. Bring the catalogue home.', view.width / 2, view.height / 2 - 70);
  ctx.fillStyle = COLORS.hudText;
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('WASD / arrows — thrust      Click a planet — set course      SPACE — scan / harvest', view.width / 2, view.height / 2 - 30);
  ctx.fillText('M — star map      P — pause      R — restart', view.width / 2, view.height / 2 - 4);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.fillText('— CLICK OR PRESS ENTER TO LAUNCH —', view.width / 2, view.height / 2 + 48);
  ctx.fillStyle = COLORS.hudDim;
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('Fuel is life: scoop gas giants and fuel vents to keep flying. Solar flares bite near the star.', view.width / 2, view.height / 2 + 82);
  ctx.textAlign = 'left';
}

/** Full-system star map overlay. */
export function drawStarMap(ctx, view, world, pilot) {
  ctx.fillStyle = 'rgba(3, 6, 16, 0.88)';
  ctx.fillRect(0, 0, view.width, view.height);
  const cx = view.width / 2;
  const cy = view.height / 2;
  const scale = Math.min(view.width, view.height) / 2 / 4200;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 24px system-ui, sans-serif';
  ctx.fillText('STAR MAP — MERIDIAN SYSTEM', cx, 52);
  ctx.fillStyle = COLORS.hudDim;
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('M or click to close — click a body to set course', cx, 76);

  // Orbit circles.
  for (const planet of world.planets) {
    ctx.strokeStyle = 'rgba(140,180,255,0.25)';
    ctx.beginPath();
    ctx.arc(cx, cy, planet.orbit * scale, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Star.
  ctx.fillStyle = '#ffdf8a';
  ctx.beginPath();
  ctx.arc(cx, cy, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.hudText;
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('Meridian', cx, cy + 28);

  for (const planet of world.planets) {
    const pos = planetPosition(planet);
    const px = cx + pos.x * scale;
    const py = cy + pos.y * scale;
    ctx.fillStyle = planet.tint;
    ctx.beginPath();
    ctx.arc(px, py, Math.max(5, planet.radius * scale * 2.2), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = planet.scanned ? '#8ff0b3' : '#eaf3ff';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(planet.scanned ? `✓ ${planet.name}` : planet.name, px, py - 12);
  }
  for (const anomaly of world.anomalies) {
    const px = cx + anomaly.x * scale;
    const py = cy + anomaly.y * scale;
    ctx.fillStyle = anomaly.scanned ? '#8ff0b3' : '#ffd166';
    ctx.beginPath();
    ctx.arc(px, py, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = anomaly.scanned ? '#8ff0b3' : '#ffe9a8';
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText(anomaly.name, px, py - 10);
  }
  // Ship marker.
  const sx = cx + pilot.x * scale;
  const sy = cy + pilot.y * scale;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(sx, sy - 8);
  ctx.lineTo(sx + 6, sy + 6);
  ctx.lineTo(sx - 6, sy + 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = COLORS.hudText;
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('YOU', sx, sy + 22);
  ctx.textAlign = 'left';
}

/** Pause overlay. */
export function drawPaused(ctx, view) {
  ctx.fillStyle = 'rgba(3, 6, 16, 0.6)';
  ctx.fillRect(0, 0, view.width, view.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 40px system-ui, sans-serif';
  ctx.fillText('PAUSED', view.width / 2, view.height / 2);
  ctx.fillStyle = COLORS.hudText;
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('Press P to resume', view.width / 2, view.height / 2 + 36);
  ctx.textAlign = 'left';
}

/** Victory / game-over end screens with the final tally. */
export function drawEndScreen(ctx, view, pilot, world, won) {
  ctx.fillStyle = won ? 'rgba(6, 24, 14, 0.82)' : 'rgba(24, 6, 6, 0.82)';
  ctx.fillRect(0, 0, view.width, view.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#8ff0b3' : '#ff8a8a';
  ctx.font = '800 52px system-ui, sans-serif';
  ctx.fillText(won ? 'SURVEY COMPLETE' : 'MISSION LOST', view.width / 2, view.height / 2 - 90);
  ctx.fillStyle = '#ffffff';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText(
    won
      ? 'Every world and anomaly in the Meridian system is in the catalogue.'
      : pilot.fuel <= 0
        ? 'Out of fuel, adrift between the stars.'
        : 'Hull breached — the surveyor is gone.',
    view.width / 2,
    view.height / 2 - 50,
  );
  const total = world.planets.length + world.anomalies.length;
  const done = total - remainingSurveyCount(world);
  ctx.fillStyle = COLORS.hudText;
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText(`Catalogue: ${done}/${total}   •   Survey data: ${pilot.data}   •   Minerals: ${pilot.minerals}   •   Credits: ${pilot.credits}`, view.width / 2, view.height / 2 - 8);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText('Press R to fly again', view.width / 2, view.height / 2 + 44);
  ctx.textAlign = 'left';
}

/** Scan-range hint ring around a nearby unscanned body. */
export function drawScanHint(ctx, view, pos, radius) {
  const sx = pos.x - view.cameraX;
  const sy = pos.y - view.cameraY;
  ctx.strokeStyle = 'rgba(125, 249, 255, 0.35)';
  ctx.setLineDash([6, 6]);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(sx, sy, radius + SCAN_RANGE, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
}
