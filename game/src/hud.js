// The instrument panel, drawn on a 2D canvas over the 3D view: round
// airspeed and altitude gauges with needles, an artificial horizon, a
// compass strip, throttle / fuel / hull bars, the mission banner, a target
// marker, and warnings. In cockpit view the gauges sit on a dark panel; in
// chase view they float on translucent cards. Everything is code-drawn.

import { GAUGE_FONT, PALETTE, clamp, toFeet, toKnots } from './config.js';

const INK = PALETTE.hudInk;
const DIM = PALETTE.hudDim;
const ACCENT = PALETTE.hudAccent;
const PANEL = PALETTE.hudPanel;
const WARN = PALETTE.warn;

function gaugeFace(ctx, x, y, r, label) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = '#17110c';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#4a3a28';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, r - 4, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 176, 46, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = DIM;
  ctx.font = `600 ${Math.round(r * 0.24)}px ${GAUGE_FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(label, x, y + r * 0.52);
}

function needle(ctx, x, y, r, angle, color) {
  ctx.beginPath();
  ctx.moveTo(x - Math.cos(angle) * r * 0.18, y - Math.sin(angle) * r * 0.18);
  ctx.lineTo(x + Math.cos(angle) * r * 0.78, y + Math.sin(angle) * r * 0.78);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, r * 0.07);
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, r * 0.11, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

function ticks(ctx, x, y, r, count, majorEvery, labelFn) {
  ctx.fillStyle = INK;
  ctx.strokeStyle = INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i <= count; i += 1) {
    const t = i / count;
    const angle = Math.PI * 0.75 + t * Math.PI * 1.5;
    const major = i % majorEvery === 0;
    const inner = r * (major ? 0.72 : 0.8);
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(angle) * inner, y + Math.sin(angle) * inner);
    ctx.lineTo(x + Math.cos(angle) * r * 0.88, y + Math.sin(angle) * r * 0.88);
    ctx.lineWidth = major ? 2 : 1;
    ctx.stroke();
    if (major && labelFn) {
      ctx.font = `600 ${Math.round(r * 0.22)}px ${GAUGE_FONT}`;
      ctx.fillText(labelFn(t), x + Math.cos(angle) * r * 0.55, y + Math.sin(angle) * r * 0.55);
    }
  }
  ctx.textBaseline = 'alphabetic';
}

function bar(ctx, x, y, w, h, fraction, color, label, valueText) {
  ctx.fillStyle = 'rgba(10, 8, 6, 0.65)';
  ctx.fillRect(x - 4, y - 4, w + 8, h + 22);
  ctx.fillStyle = DIM;
  ctx.font = `600 10px ${GAUGE_FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y - 6 + 12);
  ctx.fillStyle = '#241a10';
  ctx.fillRect(x, y + 8, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y + 8, w * clamp(fraction, 0, 1), h);
  ctx.fillStyle = INK;
  ctx.textAlign = 'right';
  ctx.fillText(valueText, x + w, y - 6 + 12);
  ctx.textAlign = 'left';
}

export function createHud(canvas) {
  const ctx = canvas.getContext('2d');
  let width = 1280;
  let height = 720;
  let messageText = '';
  let messageUntil = 0;
  let damageFlash = 0;
  const projected = { x: 0, y: 0, behind: false };

  function compassStrip(state) {
    const w = Math.min(420, width * 0.42);
    const x0 = width / 2 - w / 2;
    const y = 14;
    ctx.fillStyle = PANEL;
    ctx.fillRect(x0, y, w, 34);
    ctx.strokeStyle = 'rgba(255, 176, 46, 0.4)';
    ctx.strokeRect(x0, y, w, 34);
    const heading = state.headingDeg;
    const pxPerDeg = w / 90;
    ctx.textAlign = 'center';
    for (let d = -50; d <= 50; d += 5) {
      const deg = ((Math.round(heading / 5) * 5 + d) % 360 + 360) % 360;
      const x = width / 2 + d * pxPerDeg + (Math.round(heading / 5) * 5 - heading) * pxPerDeg;
      if (x < x0 + 4 || x > x0 + w - 4) continue;
      const major = deg % 30 === 0;
      ctx.strokeStyle = major ? INK : DIM;
      ctx.beginPath();
      ctx.moveTo(x, y + 22);
      ctx.lineTo(x, y + (major ? 12 : 17));
      ctx.stroke();
      if (major) {
        const names = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
        ctx.fillStyle = names[deg] ? ACCENT : INK;
        ctx.font = `700 12px ${GAUGE_FONT}`;
        ctx.fillText(names[deg] || String(deg / 10), x, y + 11);
      }
    }
    // Current heading boxed at the centre.
    ctx.fillStyle = ACCENT;
    ctx.beginPath();
    ctx.moveTo(width / 2 - 6, y + 34);
    ctx.lineTo(width / 2 + 6, y + 34);
    ctx.lineTo(width / 2, y + 40);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.font = `700 15px ${GAUGE_FONT}`;
    ctx.fillText(`${String(Math.round(heading)).padStart(3, '0')}°`, width / 2, y + 56);
    ctx.textAlign = 'left';
  }

  function airspeedGauge(state, x, y, r) {
    gaugeFace(ctx, x, y, r, 'KNOTS');
    ticks(ctx, x, y, r, 16, 4, (t) => String(Math.round(t * 160)));
    // Stall arc in red at the slow end.
    ctx.beginPath();
    ctx.arc(x, y, r * 0.84, Math.PI * 0.75, Math.PI * 0.75 + (34 / 160) * Math.PI * 1.5);
    ctx.strokeStyle = WARN;
    ctx.lineWidth = 3;
    ctx.stroke();
    const knots = toKnots(state.speed);
    const angle = Math.PI * 0.75 + clamp(knots / 160, 0, 1) * Math.PI * 1.5;
    needle(ctx, x, y, r, angle, ACCENT);
    ctx.fillStyle = INK;
    ctx.font = `700 ${Math.round(r * 0.34)}px ${GAUGE_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(String(Math.round(knots)), x, y + r * 0.34);
    ctx.textAlign = 'left';
  }

  function altimeter(state, x, y, r) {
    gaugeFace(ctx, x, y, r, 'ALT FT');
    ticks(ctx, x, y, r, 10, 1, (t) => String(Math.round(t * 10)));
    const feet = toFeet(Math.max(0, state.altitude));
    const angle = -Math.PI / 2 + ((feet % 1000) / 1000) * Math.PI * 2;
    needle(ctx, x, y, r, angle, ACCENT);
    ctx.fillStyle = INK;
    ctx.font = `700 ${Math.round(r * 0.3)}px ${GAUGE_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(String(Math.round(feet)), x, y + r * 0.34);
    ctx.textAlign = 'left';
  }

  function horizon(state, x, y, r) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(x, y);
    ctx.rotate(-state.roll);
    const pitchPx = clamp(state.pitch, -0.7, 0.7) * r * 1.1;
    ctx.fillStyle = '#5d7fb8';
    ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
    ctx.fillStyle = '#7a5a34';
    ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
    ctx.fillStyle = '#ffe9c4';
    ctx.fillRect(-r * 1.6, pitchPx - 1, r * 3.2, 2);
    ctx.restore();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.strokeStyle = '#4a3a28';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Fixed aircraft symbol.
    ctx.strokeStyle = ACCENT;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - r * 0.55, y);
    ctx.lineTo(x - r * 0.18, y);
    ctx.moveTo(x + r * 0.18, y);
    ctx.lineTo(x + r * 0.55, y);
    ctx.stroke();
    ctx.fillStyle = ACCENT;
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = DIM;
    ctx.font = `600 ${Math.round(r * 0.2)}px ${GAUGE_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('HORIZON', x, y + r + 14);
    ctx.textAlign = 'left';
  }

  function missionBanner(mission) {
    if (!mission) return;
    ctx.fillStyle = PANEL;
    ctx.fillRect(14, 14, 300, 86);
    ctx.strokeStyle = 'rgba(255, 176, 46, 0.4)';
    ctx.strokeRect(14, 14, 300, 86);
    ctx.fillStyle = ACCENT;
    ctx.font = `700 15px ${GAUGE_FONT}`;
    ctx.fillText(mission.name.toUpperCase(), 26, 38);
    ctx.fillStyle = INK;
    ctx.font = `500 13px ${GAUGE_FONT}`;
    ctx.fillText(mission.objective, 26, 58);
    ctx.fillStyle = DIM;
    ctx.font = `600 13px ${GAUGE_FONT}`;
    ctx.fillText(mission.progress, 26, 78);
    ctx.fillStyle = INK;
    ctx.textAlign = 'right';
    ctx.font = `700 16px ${GAUGE_FONT}`;
    ctx.fillText(mission.timer, 302, 38);
    ctx.fillStyle = ACCENT;
    ctx.fillText(String(mission.score), 302, 60);
    ctx.fillStyle = DIM;
    ctx.font = `600 10px ${GAUGE_FONT}`;
    ctx.fillText('SCORE', 302, 74);
    ctx.textAlign = 'left';
  }

  function targetMarker(state, mission, camera, THREE) {
    if (!mission || !mission.target) return;
    const t = mission.target;
    const v = new THREE.Vector3(t.x, t.y, t.z);
    const dist = Math.round(v.distanceTo(state.pos));
    v.project(camera);
    projected.behind = v.z > 1;
    projected.x = (v.x * 0.5 + 0.5) * width;
    projected.y = (-v.y * 0.5 + 0.5) * height;
    const margin = 46;
    const clampedX = clamp(projected.x, margin, width - margin);
    const clampedY = clamp(projected.y, margin + 40, height - margin);
    const off = projected.behind || clampedX !== projected.x || clampedY !== projected.y;
    const x = projected.behind ? width - clampedX : clampedX;
    const y = clampedY;
    ctx.save();
    ctx.translate(x, y);
    if (off) {
      const ang = Math.atan2(projected.y - height / 2, (projected.behind ? width - projected.x : projected.x) - width / 2);
      ctx.rotate(ang);
      ctx.fillStyle = ACCENT;
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(-6, -8);
      ctx.lineTo(-6, 8);
      ctx.fill();
      ctx.rotate(-ang);
    } else {
      ctx.strokeStyle = ACCENT;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(12, 0);
      ctx.lineTo(0, 12);
      ctx.lineTo(-12, 0);
      ctx.closePath();
      ctx.stroke();
    }
    ctx.fillStyle = INK;
    ctx.font = `600 11px ${GAUGE_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`${t.label} ${dist}m`, 0, 26);
    ctx.restore();
    ctx.textAlign = 'left';
  }

  function warnings(state, time) {
    ctx.textAlign = 'center';
    if (state.stalled && Math.sin(time * 10) > -0.2) {
      ctx.fillStyle = WARN;
      ctx.font = `800 30px ${GAUGE_FONT}`;
      ctx.fillText('STALL', width / 2, height * 0.34);
    }
    if (state.fuel < 18 && state.fuel > 0) {
      ctx.fillStyle = WARN;
      ctx.font = `700 16px ${GAUGE_FONT}`;
      ctx.fillText('LOW FUEL — LAND TO REFUEL', width / 2, height * 0.4);
    }
    if (state.fuel <= 0 && !state.onGround) {
      ctx.fillStyle = WARN;
      ctx.font = `700 16px ${GAUGE_FONT}`;
      ctx.fillText('ENGINE OUT — GLIDE TO A LANDING', width / 2, height * 0.4);
    }
    ctx.textAlign = 'left';
  }

  function centreMessage(time) {
    if (!messageText || time > messageUntil) return;
    const left = messageUntil - time;
    ctx.globalAlpha = clamp(left / 0.6, 0, 1);
    ctx.fillStyle = INK;
    ctx.font = `700 24px ${GAUGE_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(messageText, width / 2, height * 0.24);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  }

  return {
    resize(w, h) {
      width = w;
      height = h;
      canvas.width = w;
      canvas.height = h;
    },
    message(text, time, seconds) {
      messageText = text;
      messageUntil = time + (seconds || 2.4);
    },
    flashDamage(amount) {
      damageFlash = Math.min(0.55, damageFlash + amount);
    },
    draw(state, mission, camera, cockpit, time, THREE) {
      ctx.clearRect(0, 0, width, height);

      if (cockpit) {
        // Dashboard silhouette across the bottom of the frame.
        ctx.fillStyle = '#14100c';
        ctx.beginPath();
        ctx.moveTo(0, height);
        ctx.lineTo(0, height * 0.74);
        ctx.quadraticCurveTo(width / 2, height * 0.66, width, height * 0.74);
        ctx.lineTo(width, height);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 176, 46, 0.25)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      const gaugeR = cockpit ? 62 : 56;
      const baseY = cockpit ? height - 92 : height - 96;
      airspeedGauge(state, 96, baseY, gaugeR);
      altimeter(state, width - 96, baseY, gaugeR);
      horizon(state, width / 2, baseY, gaugeR - 4);

      bar(ctx, 26, baseY + gaugeR + 16, 140, 9, state.throttle, ACCENT, 'THROTTLE', `${Math.round(state.throttle * 100)}%`);
      bar(ctx, width - 166, baseY + gaugeR + 16, 140, 9, state.fuel / 100,
        state.fuel < 18 ? WARN : '#7ee787', 'FUEL', `${Math.round(state.fuel)}`);
      bar(ctx, width - 166, baseY - gaugeR - 34, 140, 9, state.hull / 100,
        state.hull < 35 ? WARN : '#9ecbff', 'HULL', `${Math.round(state.hull)}`);

      // Vertical speed readout under the horizon.
      const vs = state.verticalSpeed;
      ctx.fillStyle = INK;
      ctx.font = `700 14px ${GAUGE_FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(`VS ${vs >= 0 ? '+' : ''}${vs.toFixed(1)} m/s`, width / 2, baseY + gaugeR + 34);
      ctx.textAlign = 'left';

      // Flight path marker at screen centre.
      ctx.strokeStyle = 'rgba(255, 233, 196, 0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(width / 2, height / 2, 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(width / 2 - 22, height / 2);
      ctx.lineTo(width / 2 - 12, height / 2);
      ctx.moveTo(width / 2 + 12, height / 2);
      ctx.lineTo(width / 2 + 22, height / 2);
      ctx.stroke();

      compassStrip(state);
      missionBanner(mission);
      targetMarker(state, mission, camera, THREE);
      warnings(state, time);
      centreMessage(time);

      if (damageFlash > 0.01) {
        ctx.fillStyle = `rgba(200, 30, 20, ${damageFlash})`;
        ctx.fillRect(0, 0, width, height);
        damageFlash *= 0.92;
      }
    },
  };
}
