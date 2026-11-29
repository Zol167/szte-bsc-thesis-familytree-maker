// A komponensek közös típusai

// A fán kiemelt személyek és az őket összekötő családok (a többi elem halványabb)
export interface Kiemeles {
  szemelyek: Set<number>
  csaladok: Set<number>
}

// A kiválasztott személy rokonsági kiemelése a fán
export type KiemelesMod = 'osok' | 'leszarmazottak' | null
