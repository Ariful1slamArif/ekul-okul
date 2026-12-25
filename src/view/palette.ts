/** Colours. Each river has its own season; ink and the warning colours never change. */
export interface Palette {
  crops: [string, string, string, string];
  cropMarks: [string, string, string, string];
  sand: string;
  silt: string;
  siltMark: string;
  water: string;
  waterDeep: string;
  waterLine: string;
  lake: string;
  frame: string;
  frameMark: string;
  page: string;
}

export const INK = '#1b1730';
export const PAPER = '#fff7e2';
export const DANGER = '#d8232f';
export const GOLD = '#ffd23f';
export const SAFE = '#127a4a';

export const PALETTES: readonly Palette[] = [
  { // Teesta, winter mustard
    crops: ['#f5b81f', '#86b84a', '#bcd24f', '#dca765'], cropMarks: ['#fff0a3', '#4f8a2c', '#7ea52c', '#b77d3c'],
    sand: '#ecd6a6', silt: '#cdb07a', siltMark: '#9c7d45', water: '#1f63a8', waterDeep: '#174c86', waterLine: '#a9d6f5', lake: '#2f8f9e',
    frame: '#d8322f', frameMark: '#ffcf3f', page: '#17325c',
  },
  { // Dharla, monsoon green
    crops: ['#3f9c57', '#7fbb45', '#b4d146', '#55b08c'], cropMarks: ['#1f6c39', '#4d8a22', '#7fa023', '#2b7f60'],
    sand: '#e3d3a0', silt: '#c3a86f', siltMark: '#8f7440', water: '#146f86', waterDeep: '#0e5568', waterLine: '#a7e6ea', lake: '#3d64ad',
    frame: '#e0572b', frameMark: '#ffe08a', page: '#0f4237',
  },
  { // Jamuna, sand and autumn grass
    crops: ['#e6c878', '#c5d06a', '#93bd62', '#f3e2b3'], cropMarks: ['#ffffff', '#8c9c34', '#5e8c36', '#d1b26c'],
    sand: '#f0dfb2', silt: '#c7a56b', siltMark: '#90703a', water: '#3a72bd', waterDeep: '#2b5796', waterLine: '#cfe5ff', lake: '#1f8a86',
    frame: '#0d7f6d', frameMark: '#ffe9a6', page: '#143a5e',
  },
  { // Padma, harvest gold
    crops: ['#efae25', '#dd8433', '#c0b840', '#f5d162'], cropMarks: ['#fff1b0', '#a9571a', '#8a8420', '#cf9a26'],
    sand: '#eccf97', silt: '#b98f55', siltMark: '#815d2c', water: '#26509b', waterDeep: '#1b3b77', waterLine: '#b9d2ff', lake: '#267f7a',
    frame: '#a91f36', frameMark: '#ffc83d', page: '#3b1330',
  },
  { // Meghna, late evening
    crops: ['#4f8f7c', '#7aa35d', '#a7a65a', '#6c7fae'], cropMarks: ['#2f6757', '#4b7634', '#77762f', '#4a5a88'],
    sand: '#c9b8a2', silt: '#a78a6c', siltMark: '#6f5539', water: '#3036a0', waterDeep: '#22277a', waterLine: '#b8c1ff', lake: '#1c7f92',
    frame: '#efa11f', frameMark: '#5a1846', page: '#1c1846',
  },
];

export const ROOFS = ['#e23b34', '#2f7fd0', '#f2c230', '#28a06a', '#e8772e', '#8c4fb5', '#e56aa0', '#37b0b8', '#a63a2a', '#5b6fd6', '#9aa52a', '#c94f7c'] as const;
