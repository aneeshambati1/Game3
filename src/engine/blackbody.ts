import * as THREE from 'three';

/**
 * Maps a body color and kind into physical shader parameters (hot/mid/cool plasma colors
 * for stars, or biome index & atmosphere scatter hue for rocky/giant worlds).
 */
export interface StarPalette {
  hot: THREE.Color;
  mid: THREE.Color;
  cool: THREE.Color;
  corona: THREE.Color;
  light: THREE.Color;
}

export function getStarPalette(hex: string): StarPalette {
  const lower = hex.toLowerCase();
  if (lower.includes('93c5fd') || lower.includes('60a5fa')) {
    // O/B blue-white supergiant (~16,000K)
    return {
      hot: new THREE.Color('#f0f8ff'),
      mid: new THREE.Color('#7cc4ff'),
      cool: new THREE.Color('#2563eb'),
      corona: new THREE.Color('#60a5fa'),
      light: new THREE.Color('#cfe7ff'),
    };
  }
  if (lower.includes('ff8c69') || lower.includes('ff9b7b')) {
    // K/M red-orange dwarf (~3,800K)
    return {
      hot: new THREE.Color('#fff2dc'),
      mid: new THREE.Color('#ff814a'),
      cool: new THREE.Color('#9a250b'),
      corona: new THREE.Color('#ff6a38'),
      light: new THREE.Color('#ffcaa8'),
    };
  }
  // G-type solar star (~5,800K)
  return {
    hot: new THREE.Color('#fffdf2'),
    mid: new THREE.Color('#ffba49'),
    cool: new THREE.Color('#c8470a'),
    corona: new THREE.Color('#ffae42'),
    light: new THREE.Color('#ffe9c2'),
  };
}

/**
 * Selects procedural planet biome id from kind and primary surface color:
 * 0 = ocean terrestrial, 1 = arid/desert rocky, 2 = banded gas giant, 3 = icy moonlet
 */
export function selectBiomeIndex(kind: string, hex: string): number {
  if (kind === 'giant') return 2;
  if (kind === 'moonlet') return 3;
  const lower = hex.toLowerCase();
  if (lower.includes('d98a5f') || lower.includes('c8b489') || lower.includes('c99364')) {
    return 1;
  }
  return 0;
}

export function getAtmosphereColor(kind: string, hex: string): THREE.Color {
  if (kind === 'giant') {
    if (hex.toLowerCase().includes('74b3c9')) return new THREE.Color('#67b8d6');
    return new THREE.Color('#e6b87d');
  }
  if (kind === 'rocky') {
    if (hex.toLowerCase().includes('d98a5f')) return new THREE.Color('#e88d55');
    if (hex.toLowerCase().includes('72b8a3')) return new THREE.Color('#5eead4');
    return new THREE.Color('#4ca8ff');
  }
  return new THREE.Color('#94a3b8');
}
