// Articulated multi-part 3D soccer player factory with canvas-painted kits, limbs, and diegetic rings.
import * as THREE from 'three';

function createJerseyTexture(club, number, isKeeper) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  const mainCol = isKeeper ? club.keeperPrimary : club.primary;
  const secCol = isKeeper ? '#0f172a' : club.secondary;

  ctx.fillStyle = mainCol;
  ctx.fillRect(0, 0, 256, 256);

  if (!isKeeper) {
    if (club.pattern === 'sash') {
      ctx.fillStyle = secCol;
      ctx.beginPath();
      ctx.moveTo(0, 40);
      ctx.lineTo(256, 195);
      ctx.lineTo(256, 235);
      ctx.lineTo(0, 80);
      ctx.closePath();
      ctx.fill();
    } else if (club.pattern === 'chevron') {
      ctx.fillStyle = secCol;
      ctx.beginPath();
      ctx.moveTo(0, 75);
      ctx.lineTo(128, 138);
      ctx.lineTo(256, 75);
      ctx.lineTo(256, 110);
      ctx.lineTo(128, 173);
      ctx.lineTo(0, 110);
      ctx.closePath();
      ctx.fill();
    } else if (club.pattern === 'stripes') {
      ctx.fillStyle = secCol;
      for (let x = 24; x < 256; x += 64) ctx.fillRect(x, 0, 24, 256);
    } else {
      ctx.fillStyle = secCol;
      ctx.fillRect(0, 82, 256, 32);
      ctx.fillRect(0, 152, 256, 32);
    }
  } else {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 108, 256, 18);
  }

  // Collar band
  ctx.fillStyle = club.accent;
  ctx.fillRect(0, 0, 256, 16);

  // Back/front jersey number badge
  ctx.fillStyle = 'rgba(10, 14, 22, 0.72)';
  ctx.beginPath();
  ctx.arc(128, 134, 34, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 40px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(number), 128, 136);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const SKIN_TONES = [0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0xffdbac];
const HAIR_TONES = [0x1c1917, 0x451a03, 0x92400e, 0xd97706, 0x27272a];

export function createPlayerModel(club, slot, idx, isHome) {
  const isKeeper = slot.role === 'GK';
  const root = new THREE.Group();
  const visual = new THREE.Group();
  root.add(visual);

  const skinColor = SKIN_TONES[(idx + (isHome ? 0 : 2)) % SKIN_TONES.length];
  const hairColor = HAIR_TONES[(idx * 2 + (isHome ? 1 : 0)) % HAIR_TONES.length];

  const jerseyMat = new THREE.MeshStandardMaterial({
    map: createJerseyTexture(club, slot.number, isKeeper),
    roughness: 0.65,
    metalness: 0.05,
  });
  const shortsMat = new THREE.MeshStandardMaterial({
    color: isKeeper ? '#111827' : club.shorts,
    roughness: 0.72,
  });
  const sockMat = new THREE.MeshStandardMaterial({
    color: isKeeper ? club.keeperPrimary : club.primary,
    roughness: 0.7,
  });
  const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.65 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.85 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45, metalness: 0.2 });

  // Torso (slightly tapered athletic chest)
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.25, 0.74, 12), jerseyMat);
  torso.position.y = 1.24;
  torso.castShadow = true;
  visual.add(torso);

  // Pelvis / Shorts block
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.24, 0.28, 10), shortsMat);
  pelvis.position.y = 0.82;
  pelvis.castShadow = true;
  visual.add(pelvis);

  // Head + Hair cap
  const headGroup = new THREE.Group();
  headGroup.position.y = 1.82;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), skinMat);
  head.castShadow = true;
  headGroup.add(head);

  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.23, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
  hair.position.y = 0.03;
  hairGroupFix(hair);
  headGroup.add(hair);
  visual.add(headGroup);

  // Articulated Left & Right Legs (hip pivot -> thigh -> shin/sock -> boot)
  const makeLeg = (xOff) => {
    const hip = new THREE.Group();
    hip.position.set(xOff, 0.72, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.088, 0.34, 8), shortsMat);
    thigh.position.y = -0.16;
    thigh.castShadow = true;
    hip.add(thigh);

    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.068, 0.34, 8), sockMat);
    sock.position.y = -0.48;
    sock.castShadow = true;
    hip.add(sock);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.11, 0.26), bootMat);
    boot.position.set(0, -0.66, 0.05);
    boot.castShadow = true;
    hip.add(boot);

    visual.add(hip);
    return hip;
  };
  const leftLeg = makeLeg(-0.14);
  const rightLeg = makeLeg(0.14);

  // Articulated Left & Right Arms (with keeper gloves for GK)
  const makeArm = (xOff) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(xOff, 1.5, 0);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.24, 8), jerseyMat);
    sleeve.position.y = -0.1;
    shoulder.add(sleeve);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.3, 8), skinMat);
    forearm.position.y = -0.34;
    shoulder.add(forearm);

    const handMat = isKeeper
      ? new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.4 })
      : skinMat;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(isKeeper ? 0.095 : 0.065, 8, 8), handMat);
    hand.position.y = -0.51;
    shoulder.add(hand);

    visual.add(shoulder);
    return shoulder;
  };
  const leftArm = makeArm(-0.37);
  const rightArm = makeArm(0.37);

  // Ground contact shadow disc
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.55, 16).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x05080f, transparent: true, opacity: 0.42, depthWrite: false }),
  );
  shadowDisc.position.y = 0.02;
  root.add(shadowDisc);

  // Diegetic active-player selection ring + stamina arc
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const selectRing = new THREE.Mesh(new THREE.RingGeometry(0.68, 0.86, 28).rotateX(-Math.PI / 2), ringMat);
  selectRing.position.y = 0.032;
  root.add(selectRing);

  const staminaMat = new THREE.MeshBasicMaterial({
    color: 0x10b981,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const staminaArc = new THREE.Mesh(new THREE.RingGeometry(0.92, 1.06, 28).rotateX(-Math.PI / 2), staminaMat);
  staminaArc.position.y = 0.034;
  root.add(staminaArc);

  // Pass-target / teammate press indicator triangle on turf
  const markerMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const targetDiamond = new THREE.Mesh(new THREE.RingGeometry(0.54, 0.66, 4).rotateX(-Math.PI / 2), markerMat);
  targetDiamond.position.y = 0.031;
  root.add(targetDiamond);

  // Overhead floating 3D diamond pointer for instant broadcast visibility
  const cursorGeo = new THREE.ConeGeometry(0.24, 0.42, 4);
  cursorGeo.rotateX(Math.PI);
  const cursorMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.9 });
  const overheadCursor = new THREE.Mesh(cursorGeo, cursorMat);
  overheadCursor.position.y = 2.48;
  overheadCursor.visible = false;
  root.add(overheadCursor);

  return {
    root,
    visual,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    selectRing,
    staminaArc,
    targetDiamond,
    overheadCursor,
    stridePhase: idx * 1.1,
  };
}

function hairGroupFix(hair) {
  hair.rotation.x = -0.18;
}

export function animatePlayerModel(model, player, delta) {
  model.root.position.set(player.x, 0, player.z);
  model.visual.rotation.y = player.facing;

  const speed = Math.hypot(player.vx, player.vz);
  if (player.diveTimer > 0) {
    // Diving goalkeeper horizontal stretch pose
    const side = player.diveDir >= 0 ? -1 : 1;
    model.visual.rotation.z = side * 1.28;
    model.visual.position.y = 0.45;
    model.leftArm.rotation.x = -2.4;
    model.rightArm.rotation.x = -2.4;
    model.leftLeg.rotation.x = 0.25;
    model.rightLeg.rotation.x = -0.25;
  } else if (player.tackleTimer > 0) {
    // Slide tackle lunge pose
    model.visual.rotation.x = -0.95;
    model.visual.position.y = 0.22;
    model.rightLeg.rotation.x = -1.1;
    model.leftLeg.rotation.x = 0.35;
  } else {
    model.visual.rotation.z *= 0.8;
    model.visual.rotation.x *= 0.8;
    model.visual.position.y = 0;

    if (speed > 0.4) {
      model.stridePhase += delta * (4.5 + speed * 1.05);
      const swing = Math.sin(model.stridePhase) * Math.min(0.85, speed * 0.075);
      model.leftLeg.rotation.x = swing;
      model.rightLeg.rotation.x = -swing;
      model.leftArm.rotation.x = -swing * 0.7;
      model.rightArm.rotation.x = swing * 0.7;
      model.visual.position.y = Math.abs(Math.cos(model.stridePhase)) * 0.06;
    } else {
      model.leftLeg.rotation.x *= 0.82;
      model.rightLeg.rotation.x *= 0.82;
      model.leftArm.rotation.x *= 0.82;
      model.rightArm.rotation.x *= 0.82;
    }

    if (player.kickAnimTimer > 0) {
      model.rightLeg.rotation.x = -1.25 * Math.sin((player.kickAnimTimer / 0.22) * Math.PI);
    }
  }

  // Diegetic selection & stamina rings (visible for controlled player AND active pressers)
  const stam = player.stamina / 100;
  const stamColor = stam > 0.5 ? 0x10b981 : stam > 0.24 ? 0xf59e0b : 0xf43f5e;
  if (player.isControlled) {
    model.selectRing.material.opacity = 0.95;
    model.selectRing.material.color.setHex(player.hasBall ? 0xfbbf24 : 0x38bdf8);
    model.staminaArc.material.opacity = 0.88;
    model.staminaArc.material.color.setHex(stamColor);
    model.staminaArc.scale.setScalar(0.84 + stam * 0.16);
  } else if (player.isPressing) {
    model.selectRing.material.opacity = 0.0;
    model.staminaArc.material.opacity = 0.72;
    model.staminaArc.material.color.setHex(stamColor);
    model.staminaArc.scale.setScalar(0.84 + stam * 0.16);
  } else {
    model.selectRing.material.opacity = 0;
    model.staminaArc.material.opacity = 0;
  }

  if (player.isPassTarget) {
    model.targetDiamond.material.opacity = 0.85;
    model.targetDiamond.material.color.setHex(0x38bdf8);
    model.targetDiamond.rotation.z += delta * 2.4;
  } else if (player.isPressing) {
    model.targetDiamond.material.opacity = 0.7;
    model.targetDiamond.material.color.setHex(0xf97316);
  } else {
    model.targetDiamond.material.opacity = 0;
  }

  // Overhead 3D cursor for controlled player, pass target, or pressing defender
  if (player.isControlled) {
    model.overheadCursor.visible = true;
    model.overheadCursor.material.color.setHex(0xfbbf24);
    model.overheadCursor.material.opacity = 0.95;
    model.overheadCursor.scale.setScalar(1.0);
    model.overheadCursor.position.y = 2.5 + Math.sin(model.stridePhase * 1.5) * 0.05;
    model.overheadCursor.rotation.y += delta * 2.2;
  } else if (player.isPassTarget) {
    model.overheadCursor.visible = true;
    model.overheadCursor.material.color.setHex(0x38bdf8);
    model.overheadCursor.material.opacity = 0.88;
    model.overheadCursor.scale.setScalar(0.8);
    model.overheadCursor.position.y = 2.45;
    model.overheadCursor.rotation.y += delta * 2.2;
  } else if (player.isPressing) {
    model.overheadCursor.visible = true;
    model.overheadCursor.material.color.setHex(0xf97316);
    model.overheadCursor.material.opacity = 0.84;
    model.overheadCursor.scale.setScalar(0.8);
    model.overheadCursor.position.y = 2.45;
    model.overheadCursor.rotation.y += delta * 2.2;
  } else {
    model.overheadCursor.visible = false;
  }
}
