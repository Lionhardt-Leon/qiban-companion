/* Chibi proportion scale blender with foot-ground compensation for Snowbreak 3D characters. */
import * as THREE from 'three';

const CHIBI_BONE_FACTORS = [
  ['Bip001-Pelvis', 0.66],
  ['Bip001-L-Thigh', 0.80],
  ['Bip001-R-Thigh', 0.80],
  ['Bip001-L-Foot', 1.24],
  ['Bip001-R-Foot', 1.24],
  ['Bip001-L-UpperArm', 0.84],
  ['Bip001-R-UpperArm', 0.84],
  ['Bip001-L-Hand', 1.22],
  ['Bip001-R-Hand', 1.22],
  ['Bip001-Neck', 0.86],
  ['Bip001-Head', 2.22]
];

export function createChibiController(root, group, { isArActive = () => false } = {}) {
  let proportionMode = 'normal';
  let chibiBlend = 0;
  let chibiTarget = 0;
  let chibiSaved = [];
  let chibiRootApplied = false;
  let chibiLastNow = performance.now();
  const chibiRootSavedPos = new THREE.Vector3();
  const chibiFootL = root.getObjectByName('Bip001-L-Foot');
  const chibiFootR = root.getObjectByName('Bip001-R-Foot');
  const chibiBoneSpecs = CHIBI_BONE_FACTORS
    .map(([name, factor]) => ({ bone: root.getObjectByName(name), factor }))
    .filter(item => item.bone);

  function restore() {
    for (const s of chibiSaved) {
      s.bone.scale.copy(s.base);
    }
    chibiSaved = [];
    if (chibiRootApplied) {
      root.position.copy(chibiRootSavedPos);
      chibiRootApplied = false;
    }
  }

  function apply() {
    const now = performance.now();
    const dt = Math.min(0.25, Math.max(0.001, (now - chibiLastNow) / 1000));
    chibiLastNow = now;
    chibiBlend += (chibiTarget - chibiBlend) * (1 - Math.exp(-dt * 10));
    if (Math.abs(chibiBlend - chibiTarget) < 0.002) chibiBlend = chibiTarget;
    if (chibiBlend <= 0.001 || !chibiBoneSpecs.length) return;
    const w = chibiBlend * chibiBlend * (3 - 2 * chibiBlend);
    group.updateMatrixWorld(true);
    const beforeFootY = (chibiFootL && chibiFootR)
      ? Math.min(chibiFootL.getWorldPosition(new THREE.Vector3()).y, chibiFootR.getWorldPosition(new THREE.Vector3()).y)
      : null;
    chibiRootSavedPos.copy(root.position);
    chibiRootApplied = true;
    for (const { bone, factor } of chibiBoneSpecs) {
      const base = bone.scale.clone();
      chibiSaved.push({ bone, base });
      bone.scale.multiplyScalar(THREE.MathUtils.lerp(1, factor, w));
    }
    group.updateMatrixWorld(true);
    if (beforeFootY !== null) {
      const afterFootY = Math.min(
        chibiFootL.getWorldPosition(new THREE.Vector3()).y,
        chibiFootR.getWorldPosition(new THREE.Vector3()).y
      );
      const drop = beforeFootY - afterFootY;
      root.position.y += drop * (isArActive() ? 1.0 : 0.88);
    }
    group.updateMatrixWorld(true);
    const skelSeen = new Set();
    root.traverse(m => {
      if (m.isSkinnedMesh && !skelSeen.has(m.skeleton)) {
        m.skeleton.update();
        skelSeen.add(m.skeleton);
      }
    });
  }

  function setMode(mode) {
    proportionMode = mode === 'chibi' ? 'chibi' : 'normal';
    chibiTarget = proportionMode === 'chibi' ? 1 : 0;
    return { mode: proportionMode, blend: chibiBlend };
  }

  function state() {
    return { mode: proportionMode, blend: chibiBlend };
  }

  return { restore, apply, setMode, state };
}
