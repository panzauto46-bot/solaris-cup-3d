// Authored 3D twilight terrace stadium: procedural pitch turf, deformable goal nets, LED boards, stands, floodlights, sky dome.
import * as THREE from 'three';
import { PITCH } from '../config/matchConfig.js';

function createPitchTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 1320;
  const ctx = canvas.getContext('2d');

  // Outer lush apron
  ctx.fillStyle = '#185932';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const marginX = 128;
  const marginY = 96;
  const pitchPxW = canvas.width - marginX * 2;
  const pitchPxH = canvas.height - marginY * 2;
  const stripes = 14;
  const stripeW = pitchPxW / stripes;

  for (let i = 0; i < stripes; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#1f7a44' : '#258b4e';
    ctx.fillRect(marginX + i * stripeW, marginY, stripeW + 1, pitchPxH);
  }

  // Subtle turf grain
  ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
  for (let i = 0; i < 1800; i += 1) {
    const gx = (i * 197) % canvas.width;
    const gy = (i * 313) % canvas.height;
    ctx.fillRect(gx, gy, 3, 2);
  }

  const worldToPxX = (wx) => marginX + ((wx + PITCH.halfLength) / PITCH.length) * pitchPxW;
  const worldToPxY = (wz) => marginY + ((wz + PITCH.halfWidth) / PITCH.width) * pitchPxH;
  const scaleX = pitchPxW / PITCH.length;
  const scaleY = pitchPxH / PITCH.width;

  ctx.strokeStyle = 'rgba(248, 250, 252, 0.94)';
  ctx.lineWidth = 5;

  // Touchlines, goal lines & halfway line
  ctx.strokeRect(marginX, marginY, pitchPxW, pitchPxH);
  ctx.beginPath();
  ctx.moveTo(worldToPxX(0), marginY);
  ctx.lineTo(worldToPxX(0), marginY + pitchPxH);
  ctx.stroke();

  // Center circle & spot
  ctx.beginPath();
  ctx.ellipse(worldToPxX(0), worldToPxY(0), PITCH.centerCircleRadius * scaleX, PITCH.centerCircleRadius * scaleY, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(worldToPxX(0), worldToPxY(0), 7, 0, Math.PI * 2);
  ctx.fill();

  // Penalty boxes, 6-yard boxes, penalty spots & D-arcs on both sides
  [-1, 1].forEach((side) => {
    const goalX = side * PITCH.halfLength;
    const boxLeft = side === -1 ? worldToPxX(goalX) : worldToPxX(goalX - PITCH.penaltyBoxDepth);
    const boxW = PITCH.penaltyBoxDepth * scaleX;
    const boxTop = worldToPxY(-PITCH.penaltyBoxWidth / 2);
    const boxH = PITCH.penaltyBoxWidth * scaleY;
    ctx.strokeRect(boxLeft, boxTop, boxW, boxH);

    const sixLeft = side === -1 ? worldToPxX(goalX) : worldToPxX(goalX - PITCH.sixYardDepth);
    const sixW = PITCH.sixYardDepth * scaleX;
    const sixTop = worldToPxY(-PITCH.sixYardWidth / 2);
    const sixH = PITCH.sixYardWidth * scaleY;
    ctx.strokeRect(sixLeft, sixTop, sixW, sixH);

    const spotX = worldToPxX(side * (PITCH.halfLength - PITCH.penaltySpotDist));
    const spotY = worldToPxY(0);
    ctx.beginPath();
    ctx.arc(spotX, spotY, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    const arcStart = side === -1 ? -0.92 : Math.PI - 0.92;
    const arcEnd = side === -1 ? 0.92 : Math.PI + 0.92;
    ctx.ellipse(spotX, spotY, 4.4 * scaleX, 4.4 * scaleY, 0, arcStart, arcEnd);
    ctx.stroke();
  });

  // Corner arcs
  const crX = PITCH.cornerRadius * scaleX;
  const crY = PITCH.cornerRadius * scaleY;
  [
    [marginX, marginY, 0, Math.PI / 2],
    [marginX + pitchPxW, marginY, Math.PI / 2, Math.PI],
    [marginX + pitchPxW, marginY + pitchPxH, Math.PI, Math.PI * 1.5],
    [marginX, marginY + pitchPxH, Math.PI * 1.5, Math.PI * 2],
  ].forEach(([cx, cy, s, e]) => {
    ctx.beginPath();
    ctx.ellipse(cx, cy, crX, crY, 0, s, e);
    ctx.stroke();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createLedTexture(text, bg, fg) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 64);
  ctx.fillStyle = fg;
  ctx.font = '900 22px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 33);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(4, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGoalNetTexture(repeatX, repeatY) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.88)';
  ctx.lineWidth = 5;
  for (let i = 0; i <= 128; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(128, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGoalAssembly(side) {
  const group = new THREE.Group();
  const sign = side; // -1 for left goal, +1 for right goal
  const lineX = sign * PITCH.halfLength;
  const halfW = PITCH.goalWidth / 2;
  const h = PITCH.goalHeight;
  const d = PITCH.goalDepth;
  const r = PITCH.postRadius;

  const postMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.45 });

  // Left and right goal posts + crossbar
  const postGeo = new THREE.CylinderGeometry(r, r, h, 12);
  const p1 = new THREE.Mesh(postGeo, postMat);
  p1.position.set(lineX, h / 2, -halfW);
  p1.castShadow = true;
  const p2 = new THREE.Mesh(postGeo, postMat);
  p2.position.set(lineX, h / 2, halfW);
  p2.castShadow = true;

  const barGeo = new THREE.CylinderGeometry(r, r, PITCH.goalWidth + r * 2, 12);
  barGeo.rotateX(Math.PI / 2);
  const bar = new THREE.Mesh(barGeo, postMat);
  bar.position.set(lineX, h, 0);
  bar.castShadow = true;

  // Rear support stanchions & base frame
  const rearX = lineX + sign * d;
  const backMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.4, metalness: 0.35 });
  const baseSideGeo = new THREE.CylinderGeometry(0.06, 0.06, d, 8);
  baseSideGeo.rotateZ(Math.PI / 2);
  [-halfW, halfW].forEach((z) => {
    const groundArm = new THREE.Mesh(baseSideGeo, backMat);
    groundArm.position.set(lineX + sign * (d / 2), 0.06, z);
    const topArm = new THREE.Mesh(baseSideGeo, backMat);
    topArm.position.set(lineX + sign * (d / 2), h - 0.1, z);
    const rearPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, h - 0.1, 8), backMat);
    rearPost.position.set(rearX, (h - 0.1) / 2, z);
    group.add(groundArm, topArm, rearPost);
  });
  const backBar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, PITCH.goalWidth, 8).rotateX(Math.PI / 2), backMat);
  backBar.position.set(rearX, 0.06, 0);
  group.add(p1, p2, bar, backBar);

  // Deformable back net mesh with woven alpha-mapped lattice texture
  const backNetMat = new THREE.MeshBasicMaterial({
    map: createGoalNetTexture(6, 3),
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const sideNetMat = new THREE.MeshBasicMaterial({
    map: createGoalNetTexture(2, 3),
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const topNetMat = new THREE.MeshBasicMaterial({
    map: createGoalNetTexture(2, 6),
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const backNetGeo = new THREE.PlaneGeometry(PITCH.goalWidth, h, 14, 7);
  backNetGeo.rotateY(sign === 1 ? -Math.PI / 2 : Math.PI / 2);
  const backNet = new THREE.Mesh(backNetGeo, backNetMat);
  backNet.position.set(rearX, h / 2, 0);
  backNet.userData.basePositions = backNetGeo.attributes.position.array.slice();
  group.add(backNet);

  // Side and roof net panels
  const sideNetGeo = new THREE.PlaneGeometry(d, h, 6, 6);
  [-halfW, halfW].forEach((z) => {
    const sNet = new THREE.Mesh(sideNetGeo, sideNetMat);
    sNet.position.set(lineX + sign * (d / 2), h / 2, z);
    group.add(sNet);
  });
  const topNetGeo = new THREE.PlaneGeometry(d, PITCH.goalWidth, 6, 12);
  topNetGeo.rotateX(Math.PI / 2);
  const topNet = new THREE.Mesh(topNetGeo, topNetMat);
  topNet.position.set(lineX + sign * (d / 2), h, 0);
  group.add(topNet);

  return { group, backNet, rippleStrength: 0, rippleZ: 0, rippleY: 1.4 };
}

export function buildStadium(scene) {
  const stadiumGroup = new THREE.Group();

  // Gradient twilight sky dome
  const skyGeo = new THREE.SphereGeometry(175, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {},
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec3 vWorldPos;
      void main() {
        float h = clamp(normalize(vWorldPos).y, 0.0, 1.0);
        vec3 horizon = vec3(0.92, 0.42, 0.24);
        vec3 mid = vec3(0.18, 0.22, 0.42);
        vec3 zenith = vec3(0.04, 0.07, 0.16);
        vec3 col = mix(horizon, mid, smoothstep(0.0, 0.24, h));
        col = mix(col, zenith, smoothstep(0.22, 0.72, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  stadiumGroup.add(new THREE.Mesh(skyGeo, skyMat));

  // Pitch surface + textured apron
  const apronW = PITCH.length + 14;
  const apronH = PITCH.width + 11;
  const pitchMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(apronW, apronH).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: createPitchTexture(), roughness: 0.88, metalness: 0.02 }),
  );
  pitchMesh.receiveShadow = true;
  stadiumGroup.add(pitchMesh);

  // Dark stadium floor plinth outside apron
  const plinth = new THREE.Mesh(
    new THREE.PlaneGeometry(180, 140).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x161d2b, roughness: 0.95 }),
  );
  plinth.position.y = -0.05;
  plinth.receiveShadow = true;
  stadiumGroup.add(plinth);

  // Goals with deformable nets
  const leftGoal = createGoalAssembly(-1);
  const rightGoal = createGoalAssembly(1);
  stadiumGroup.add(leftGoal.group, rightGoal.group);

  // Corner flags
  const flagMeshes = [];
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
  const flagMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, side: THREE.DoubleSide, roughness: 0.5 });
  [
    [-PITCH.halfLength, -PITCH.halfWidth],
    [PITCH.halfLength, -PITCH.halfWidth],
    [-PITCH.halfLength, PITCH.halfWidth],
    [PITCH.halfLength, PITCH.halfWidth],
  ].forEach(([cx, cz]) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.35, 8), poleMat);
    pole.position.set(cx, 0.675, cz);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.28), flagMat);
    flag.position.set(cx + 0.22, 1.18, cz);
    stadiumGroup.add(pole, flag);
    flagMeshes.push(flag);
  });

  // Glowing Perimeter LED Boards
  const normalLedTex = createLedTexture('SOLARIS CUP 3D  ·  TWILIGHT', '#0b1220', '#38bdf8');
  const goalLedTex = createLedTexture('GOAL!   SOLARIS CUP   GOAL!', '#991b1b', '#fef08a');
  const ledMat = new THREE.MeshBasicMaterial({ map: normalLedTex });

  const northLed = new THREE.Mesh(new THREE.BoxGeometry(PITCH.length + 6, 1.1, 0.35), ledMat);
  northLed.position.set(0, 0.55, -PITCH.halfWidth - 3.6);
  const southLed = new THREE.Mesh(new THREE.BoxGeometry(PITCH.length + 6, 1.1, 0.35), ledMat);
  southLed.position.set(0, 0.55, PITCH.halfWidth + 3.6);
  const westLed = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.1, PITCH.width + 6), ledMat);
  westLed.position.set(-PITCH.halfLength - 4.8, 0.55, 0);
  const eastLed = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.1, PITCH.width + 6), ledMat);
  eastLed.position.set(PITCH.halfLength + 4.8, 0.55, 0);
  stadiumGroup.add(northLed, southLed, westLed, eastLed);

  // Multi-tier Concrete Grandstands
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x263145, roughness: 0.85 });
  const tierDarkMat = new THREE.MeshStandardMaterial({ color: 0x1a2233, roughness: 0.9 });
  const buildStandWall = (w, d, x, z, tiers = 4) => {
    for (let t = 0; t < tiers; t += 1) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(w, 1.4, d), t % 2 === 0 ? concreteMat : tierDarkMat);
      step.position.set(x, 0.7 + t * 1.35, z + (z < 0 ? -t * 2.1 : t * 2.1));
      step.receiveShadow = true;
      stadiumGroup.add(step);
    }
  };
  buildStandWall(PITCH.length + 14, 2.2, 0, -PITCH.halfWidth - 6.2, 5);
  buildStandWall(PITCH.length + 14, 2.2, 0, PITCH.halfWidth + 6.2, 3);

  const buildEndStand = (xSign) => {
    for (let t = 0; t < 4; t += 1) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.4, PITCH.width + 10), t % 2 === 0 ? concreteMat : tierDarkMat);
      step.position.set(xSign * (PITCH.halfLength + 7.2 + t * 2.1), 0.7 + t * 1.35, 0);
      stadiumGroup.add(step);
    }
  };
  buildEndStand(-1);
  buildEndStand(1);

  // Metallic safety railings & lit aisle stair strips on grandstands
  const railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.7 });
  const stairGlowMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
  const northRail = new THREE.Mesh(new THREE.BoxGeometry(PITCH.length + 14, 0.09, 0.09), railMat);
  northRail.position.set(0, 1.85, -PITCH.halfWidth - 5.15);
  const southRail = new THREE.Mesh(new THREE.BoxGeometry(PITCH.length + 14, 0.09, 0.09), railMat);
  southRail.position.set(0, 1.85, PITCH.halfWidth + 5.15);
  const westRail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, PITCH.width + 10), railMat);
  westRail.position.set(-PITCH.halfLength - 6.15, 1.85, 0);
  const eastRail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, PITCH.width + 10), railMat);
  eastRail.position.set(PITCH.halfLength + 6.15, 1.85, 0);
  stadiumGroup.add(northRail, southRail, westRail, eastRail);

  [-19.2, -6.2, 6.8, 19.8].forEach((ax) => {
    for (let t = 0; t < 5; t += 1) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.06, 1.9), stairGlowMat);
      strip.position.set(ax, 1.43 + t * 1.35, -PITCH.halfWidth - 6.2 - t * 2.1);
      stadiumGroup.add(strip);
    }
  });

  // Four Sculpted Floodlight Towers with Emissive Light Banks & Soft Volumetric Beams
  const mastMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.6 });
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff8e7 });
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfff3d1,
    transparent: true,
    opacity: 0.048,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beamGeo = new THREE.CylinderGeometry(1.8, 12.5, 34, 14, 1, true);
  beamGeo.translate(0, -17, 0);
  beamGeo.rotateX(Math.PI / 2);

  [
    [-33, -24],
    [33, -24],
    [-33, 24],
    [33, 24],
  ].forEach(([tx, tz]) => {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.7, 22, 8), mastMat);
    mast.position.set(tx, 11, tz);
    const head = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.2, 0.9), mastMat);
    head.position.set(tx, 21.8, tz);
    head.lookAt(0, 0, 0);
    const lampFace = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.8), lampMat);
    lampFace.position.set(0, 0, 0.47);
    head.add(lampFace);

    const beam = new THREE.Mesh(beamGeo, beamMat);
    head.add(beam);
    stadiumGroup.add(mast, head);
  });

  // Cantilevered Curved Stadium Canopy Roof over North Grandstand (leaves twilight sky visible)
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.45, side: THREE.DoubleSide });
  const trimGlowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const roofDeck = new THREE.Mesh(new THREE.BoxGeometry(PITCH.length + 14, 0.35, 9.5), canopyMat);
  roofDeck.position.set(0, 9.6, -PITCH.halfWidth - 11.4);
  roofDeck.rotation.x = 0.14;
  const roofFascia = new THREE.Mesh(new THREE.BoxGeometry(PITCH.length + 14, 0.18, 0.25), trimGlowMat);
  roofFascia.position.set(0, 8.92, -PITCH.halfWidth - 6.7);
  stadiumGroup.add(roofDeck, roofFascia);

  for (let rx = -24; rx <= 24; rx += 12) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.45, 9.6, 0.55), mastMat);
    strut.position.set(rx, 4.8, -PITCH.halfWidth - 15.8);
    stadiumGroup.add(strut);
  }

  // Diegetic 3D Jumbotron Scoreboard centered atop the North Canopy
  const jCanvas = document.createElement('canvas');
  jCanvas.width = 512;
  jCanvas.height = 128;
  const jCtx = jCanvas.getContext('2d');
  const jTex = new THREE.CanvasTexture(jCanvas);
  jTex.colorSpace = THREE.SRGBColorSpace;
  const jumboFrame = new THREE.Mesh(new THREE.BoxGeometry(13.6, 3.3, 0.65), tierDarkMat);
  jumboFrame.position.set(0, 9.5, -PITCH.halfWidth - 6.6);
  const jumboScreen = new THREE.Mesh(new THREE.PlaneGeometry(12.8, 2.75), new THREE.MeshBasicMaterial({ map: jTex }));
  jumboScreen.position.set(0, 0, 0.34);
  jumboFrame.add(jumboScreen);
  stadiumGroup.add(jumboFrame);

  let lastJumboKey = '';
  const drawJumbo = (homeCode, homeScore, awayCode, awayScore, clockText, isGoal) => {
    const key = `${homeCode}:${homeScore}:${awayCode}:${awayScore}:${clockText}:${isGoal ? 1 : 0}`;
    if (key === lastJumboKey) return;
    lastJumboKey = key;
    jCtx.fillStyle = isGoal ? '#7f1d1d' : '#090d16';
    jCtx.fillRect(0, 0, 512, 128);
    jCtx.strokeStyle = isGoal ? '#fbbf24' : '#38bdf8';
    jCtx.lineWidth = 6;
    jCtx.strokeRect(4, 4, 504, 120);
    jCtx.fillStyle = '#fbbf24';
    jCtx.font = '800 22px sans-serif';
    jCtx.textAlign = 'center';
    jCtx.fillText(isGoal ? 'SOLARIS CUP · GOAL!' : `SOLARIS CUP 3D · ${clockText}`, 256, 32);
    jCtx.fillStyle = '#ffffff';
    jCtx.font = '900 54px sans-serif';
    jCtx.fillText(`${homeCode}  ${homeScore} - ${awayScore}  ${awayCode}`, 256, 94);
    jTex.needsUpdate = true;
  };
  drawJumbo('SOL', 0, 'COB', 0, '00:00', false);

  // Team Dugouts placed cleanly outside north LED perimeter
  [-11, 11].forEach((dx) => {
    const dugout = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.5, 1.8), tierDarkMat);
    dugout.position.set(dx, 0.75, -PITCH.halfWidth - 4.9);
    stadiumGroup.add(dugout);
  });

  scene.add(stadiumGroup);

  let goalLedTimer = 0;

  return {
    updateScoreboard(homeCode, homeScore, awayCode, awayScore, clockText, isGoal) {
      drawJumbo(homeCode, homeScore, awayCode, awayScore, clockText, isGoal);
    },
    triggerGoalVisual(side, ballY, ballZ) {
      goalLedTimer = 2.6;
      ledMat.map = goalLedTex;
      ledMat.needsUpdate = true;
      const g = side < 0 ? leftGoal : rightGoal;
      g.rippleStrength = 1.15;
      g.rippleY = ballY;
      g.rippleZ = ballZ;
    },
    update(delta, elapsed) {
      normalLedTex.offset.x = (elapsed * 0.06) % 1;
      goalLedTex.offset.x = (elapsed * 0.14) % 1;

      if (goalLedTimer > 0) {
        goalLedTimer -= delta;
        if (goalLedTimer <= 0) {
          ledMat.map = normalLedTex;
          ledMat.needsUpdate = true;
        }
      }

      // Corner flag flutter
      flagMeshes.forEach((f, idx) => {
        f.rotation.y = Math.sin(elapsed * 5.2 + idx) * 0.25;
      });

      // Vertex-deformable net ripple decay
      [leftGoal, rightGoal].forEach((g, idx) => {
        if (g.rippleStrength > 0.005) {
          g.rippleStrength = Math.max(0, g.rippleStrength - delta * 1.05);
          const pos = g.backNet.geometry.attributes.position;
          const base = g.backNet.userData.basePositions;
          const sign = idx === 0 ? -1 : 1;
          for (let i = 0; i < pos.count; i += 1) {
            const bx = base[i * 3];
            const by = base[i * 3 + 1];
            const bz = base[i * 3 + 2];
            const dist = Math.hypot(bz - g.rippleZ, by - (g.rippleY - PITCH.goalHeight / 2));
            const wave = Math.exp(-dist * 0.34) * Math.sin(elapsed * 26 - dist * 1.4) * g.rippleStrength * 1.15;
            pos.setXYZ(i, bx + sign * Math.abs(wave), by, bz);
          }
          pos.needsUpdate = true;
        }
      });
    },
  };
}
