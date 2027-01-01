/* Shared 3D WebGL resource disposal helper (skeleton.boneTexture, textures, materials, geometries, RTs). */

const MATERIAL_TEXTURE_SLOTS = [
  'map', 'alphaMap', 'aoMap', 'bumpMap', 'displacementMap', 'emissiveMap',
  'envMap', 'lightMap', 'metalnessMap', 'normalMap', 'roughnessMap',
  'specularMap', 'specularIntensityMap', 'specularColorMap',
  'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap',
  'sheenColorMap', 'sheenRoughnessMap', 'transmissionMap', 'thicknessMap',
  'iridescenceMap', 'iridescenceThicknessMap', 'anisotropyMap', 'matcap', 'gradientMap'
];

export function disposeTextureImage(texture) {
  if (!texture || typeof texture !== 'object') return;
  const image = texture.image;
  if (image && typeof image === 'object') {
    if ('onload' in image) image.onload = null;
    if ('onerror' in image) image.onerror = null;
    if (typeof image.close === 'function') {
      try { image.close(); } catch {}
    } else if (image.tagName === 'CANVAS') {
      image.width = 0;
      image.height = 0;
    } else if (typeof image.src === 'string') {
      if (image.src.startsWith('blob:') && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
        try { URL.revokeObjectURL(image.src); } catch {}
      }
      image.src = '';
    }
  }
  texture.image = null;
}

export function collectMaterialTextures(material, outSet) {
  if (!material || typeof material !== 'object') return;
  for (const slot of MATERIAL_TEXTURE_SLOTS) {
    const tex = material[slot];
    if (tex?.isTexture) outSet.add(tex);
  }
  const uniformBags = [
    material.uniforms,
    material.userData?.iosUniforms,
    material.userData?.shaderUniforms
  ];
  for (const bag of uniformBags) {
    if (!bag || typeof bag !== 'object') continue;
    for (const entry of Object.values(bag)) {
      const val = entry?.value;
      if (val?.isTexture) {
        outSet.add(val);
      } else if (Array.isArray(val)) {
        for (const item of val) {
          if (item?.isTexture) outSet.add(item);
        }
      }
    }
  }
  if (material.userData?.previewMap?.isTexture) {
    outSet.add(material.userData.previewMap);
  }
}

function clearMaterialTextureRefs(material, preserveTextures) {
  if (!material || typeof material !== 'object') return;
  for (const slot of MATERIAL_TEXTURE_SLOTS) {
    const tex = material[slot];
    if (tex?.isTexture && !preserveTextures.has(tex)) {
      material[slot] = null;
    }
  }
  const uniformBags = [
    material.uniforms,
    material.userData?.iosUniforms,
    material.userData?.shaderUniforms
  ];
  for (const bag of uniformBags) {
    if (!bag || typeof bag !== 'object') continue;
    for (const entry of Object.values(bag)) {
      if (entry?.value?.isTexture && !preserveTextures.has(entry.value)) {
        entry.value = null;
      } else if (Array.isArray(entry?.value)) {
        for (let i = 0; i < entry.value.length; i++) {
          if (entry.value[i]?.isTexture && !preserveTextures.has(entry.value[i])) {
            entry.value[i] = null;
          }
        }
      }
    }
  }
  if (material.userData?.previewMap?.isTexture && !preserveTextures.has(material.userData.previewMap)) {
    material.userData.previewMap = null;
  }
}

export function disposeObject3DResources(roots = [], {
  extraGeometries = [],
  extraMaterials = [],
  extraTextures = [],
  extraSkeletons = [],
  extraRenderTargets = [],
  preserveTextures = null,
  preserveMaterials = null,
  preserveGeometries = null
} = {}) {
  const keepTex = preserveTextures instanceof Set ? preserveTextures : new Set(preserveTextures || []);
  const keepMat = preserveMaterials instanceof Set ? preserveMaterials : new Set(preserveMaterials || []);
  const keepGeo = preserveGeometries instanceof Set ? preserveGeometries : new Set(preserveGeometries || []);

  const skeletons = new Set();
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  const renderTargets = new Set();

  for (const s of extraSkeletons || []) if (s) skeletons.add(s);
  for (const g of extraGeometries || []) if (g) geometries.add(g);
  for (const m of extraMaterials || []) if (m) materials.add(m);
  for (const t of extraTextures || []) if (t) textures.add(t);
  for (const rt of extraRenderTargets || []) if (rt) renderTargets.add(rt);

  const rootList = Array.isArray(roots) ? roots : [roots];
  for (const root of rootList) {
    if (!root || typeof root !== 'object') continue;
    if (root.background?.isTexture) textures.add(root.background);
    if (root.environment?.isTexture) textures.add(root.environment);
    const visit = node => {
      if (!node || typeof node !== 'object') return;
      if (node.isSkinnedMesh && node.skeleton) {
        skeletons.add(node.skeleton);
      }
      if (node.geometry) {
        geometries.add(node.geometry);
      }
      if (node.material) {
        const list = Array.isArray(node.material) ? node.material : [node.material];
        for (const mat of list) {
          if (mat) materials.add(mat);
        }
      }
      if (node.shadow?.map) {
        renderTargets.add(node.shadow.map);
      }
      if (node.isMesh && Array.isArray(node.morphTargetInfluences)) {
        node.morphTargetInfluences = null;
      }
    };
    if (typeof root.traverse === 'function') {
      root.traverse(visit);
    } else {
      visit(root);
    }
  }

  for (const mat of materials) {
    collectMaterialTextures(mat, textures);
  }

  let disposedBoneTextures = 0;
  let disposedSkeletons = 0;
  for (const skeleton of skeletons) {
    if (skeleton.boneTexture && !keepTex.has(skeleton.boneTexture)) {
      skeleton.boneTexture.dispose?.();
      skeleton.boneTexture = null;
      disposedBoneTextures++;
    }
    if (typeof skeleton.dispose === 'function') {
      skeleton.dispose();
    }
    if (skeleton.boneTexture && !keepTex.has(skeleton.boneTexture)) {
      skeleton.boneTexture = null;
    }
    disposedSkeletons++;
  }

  let disposedRenderTargets = 0;
  for (const rt of renderTargets) {
    rt.dispose?.();
    disposedRenderTargets++;
  }

  let disposedTextures = 0;
  for (const tex of textures) {
    if (keepTex.has(tex)) continue;
    tex.dispose?.();
    disposeTextureImage(tex);
    disposedTextures++;
  }

  let disposedMaterials = 0;
  for (const mat of materials) {
    if (keepMat.has(mat)) continue;
    clearMaterialTextureRefs(mat, keepTex);
    mat.dispose?.();
    disposedMaterials++;
  }

  let disposedGeometries = 0;
  for (const geo of geometries) {
    if (keepGeo.has(geo)) continue;
    geo.dispose?.();
    disposedGeometries++;
  }

  return {
    skeletons: disposedSkeletons,
    boneTextures: disposedBoneTextures,
    renderTargets: disposedRenderTargets,
    textures: disposedTextures,
    materials: disposedMaterials,
    geometries: disposedGeometries
  };
}

export function disposeStageInstance({
  renderer,
  roots = [],
  subsystems = [],
  collections = [],
  arrays = [],
  detachNodes = [],
  extraGeometries = [],
  extraMaterials = [],
  extraTextures = [],
  extraSkeletons = [],
  extraRenderTargets = []
} = {}) {
  renderer?.setAnimationLoop?.(null);
  for (const sub of subsystems) {
    sub?.dispose?.();
  }
  const summary = disposeObject3DResources(roots, {
    extraGeometries,
    extraMaterials,
    extraTextures,
    extraSkeletons,
    extraRenderTargets
  });
  for (const bag of collections) {
    bag?.clear?.();
  }
  for (const arr of arrays) {
    if (Array.isArray(arr)) arr.length = 0;
  }
  for (const node of detachNodes) {
    node?.removeFromParent?.();
  }
  renderer?.renderLists?.dispose?.();
  renderer?.dispose?.();
  return summary;
}
