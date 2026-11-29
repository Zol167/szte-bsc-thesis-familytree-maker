// A rajz nézetének (nagyítás és eltolás) matematikája, tiszta függvényekként.
// Egy rajzbeli (x, y) pont a képernyőn: (x · skala + nezet.x, y · skala + nezet.y).
export interface Nezet {
  skala: number
  x: number
  y: number
}

export const MIN_SKALA = 0.1
export const MAX_SKALA = 3

export function korlatoz(skala: number): number {
  return Math.min(MAX_SKALA, Math.max(MIN_SKALA, skala))
}

// Nagyítás egy képernyőpont körül (pl. az egérmutató alatt): a pont alatti rajzrészlet a helyén marad
export function nagyitasPontKorul(n: Nezet, szorzo: number, px: number, py: number): Nezet {
  const skala = korlatoz(n.skala * szorzo)
  const arany = skala / n.skala
  return { skala, x: px - (px - n.x) * arany, y: py - (py - n.y) * arany }
}

// A teljes rajz beillesztése a nézetbe (vízszintesen középre, felülre igazítva). Nagyítani nem nagyít
// a természetes méret fölé (maxSkala), hogy a kis fák ne legyenek óriásiak.
export function illesztes(
  rajzSzelesseg: number,
  rajzMagassag: number,
  nezetSzelesseg: number,
  nezetMagassag: number,
  margo = 24,
  maxSkala = 1,
): Nezet {
  if (rajzSzelesseg <= 0 || rajzMagassag <= 0 || nezetSzelesseg <= 0 || nezetMagassag <= 0) {
    return { skala: 1, x: margo, y: margo }
  }
  const skala = korlatoz(
    Math.min((nezetSzelesseg - 2 * margo) / rajzSzelesseg, (nezetMagassag - 2 * margo) / rajzMagassag, maxSkala),
  )
  return { skala, x: (nezetSzelesseg - rajzSzelesseg * skala) / 2, y: margo }
}

// Egy rajzbeli pont a nézet közepére kerül (változatlan nagyítással)
export function kozepre(n: Nezet, rx: number, ry: number, nezetSzelesseg: number, nezetMagassag: number): Nezet {
  return { skala: n.skala, x: nezetSzelesseg / 2 - rx * n.skala, y: nezetMagassag / 2 - ry * n.skala }
}

export function eltolas(n: Nezet, dx: number, dy: number): Nezet {
  return { skala: n.skala, x: n.x + dx, y: n.y + dy }
}
