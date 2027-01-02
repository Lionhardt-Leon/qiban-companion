(() => {
  'use strict';

  function head(vectors) {
    return {
      duration: 3,
      poses: vectors.map((vec, i) => ({
        time: i * 3 / (vectors.length - 1),
        head: vec
      }))
    };
  }

  function plan(id) {
    const vectors = {
      gesture_nod: [[0, 0, 0], [0, 12, 0], [0, -4, 0], [0, 8, 0], [0, 0, 0]],
      gesture_shake: [[0, 0, 0], [-18, 0, 0], [18, 0, 0], [-10, 0, 0], [0, 0, 0]],
      gesture_tilt_left: [[0, 0, 0], [0, 0, -12], [0, 0, -12], [0, 0, 0]],
      gesture_tilt_right: [[0, 0, 0], [0, 0, 12], [0, 0, 12], [0, 0, 0]],
      gesture_look_left: [[0, 0, 0], [-25, 0, 0], [-25, 0, 0], [0, 0, 0]],
      gesture_look_right: [[0, 0, 0], [25, 0, 0], [25, 0, 0], [0, 0, 0]]
    };
    if (vectors[id]) {
      return head(vectors[id]);
    }
    if (id === 'gesture_shy') {
      return {
        duration: 4,
        poses: [
          { time: 0, head: [0, 0, 0], smile: 0 },
          { time: 1.2, head: [15, 8, -6], smile: 0.3 },
          { time: 2.8, head: [15, 8, -6], smile: 0.3 },
          { time: 4, head: [0, 0, 0], smile: 0 }
        ]
      };
    }
    if (id === 'gesture_bow') {
      return {
        duration: 3,
        poses: [
          { time: 0, head: [0, 0, 0], torso: [0, 0, 0] },
          { time: 1.2, head: [0, 8, 0], torso: [0, 10, 0] },
          { time: 3, head: [0, 0, 0], torso: [0, 0, 0] }
        ]
      };
    }
    if (id === 'gesture_open_arms') {
      return {
        duration: 4,
        poses: [
          { time: 0, leftHand: [0, 0, 0], rightHand: [0, 0, 0] },
          { time: 1.5, leftHand: [-0.55, 0.4, 0.12], rightHand: [0.55, 0.4, 0.12] },
          { time: 2.5, leftHand: [-0.55, 0.4, 0.12], rightHand: [0.55, 0.4, 0.12] },
          { time: 4, leftHand: [0, 0, 0], rightHand: [0, 0, 0] }
        ]
      };
    }
    if (id === 'gesture_wave_left' || id === 'gesture_wave_right') {
      const left = id.endsWith('left');
      const sign = left ? -1 : 1;
      const key = left ? 'leftHand' : 'rightHand';
      const frames = [
        [0, 0, 0],
        [sign * 0.3, 0.9, 0.15],
        [sign * 0.5, 0.85, 0.15],
        [sign * 0.2, 0.9, 0.15],
        [sign * 0.5, 0.85, 0.15],
        [0, 0, 0]
      ];
      return {
        duration: 4,
        poses: frames.map((vec, i) => ({
          time: i * 0.8,
          [key]: vec
        }))
      };
    }
    return null;
  }

  window.QibanHomeGestures = { plan };
})();
