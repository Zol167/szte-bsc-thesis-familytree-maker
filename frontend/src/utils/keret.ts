import type { Keret, ProfilkepDto } from '../api/tipusok'

// A legkisebb címkekeret a kép méretéhez képest (a véletlen kattintás ne hozzon létre címkét)
export const MIN_KERET = 0.02

// Egérrel húzott téglalap (a kép elemen belüli képpont-koordináták) → a kép méretéhez viszonyított,
// 0–1 közé szorított keret, ahogy a backend várja. Túl kicsi húzásnál null.
export function keretHuzasbol(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  kepSzelesseg: number,
  kepMagassag: number,
): Keret | null {
  if (kepSzelesseg <= 0 || kepMagassag <= 0) return null
  const szorit = (v: number) => Math.min(1, Math.max(0, v))
  const bal = szorit(Math.min(x1, x2) / kepSzelesseg)
  const jobb = szorit(Math.max(x1, x2) / kepSzelesseg)
  const fent = szorit(Math.min(y1, y2) / kepMagassag)
  const lent = szorit(Math.max(y1, y2) / kepMagassag)
  if (jobb - bal < MIN_KERET || lent - fent < MIN_KERET) return null
  return { x: bal, y: fent, szelesseg: jobb - bal, magassag: lent - fent }
}

// Keret → CSS pozíció a kép fölött (százalékban, így a kép bármilyen méretben jól jelenik meg)
export function keretStilus(k: Keret): Record<string, string> {
  const szazalek = (v: number) => `${(v * 100).toFixed(3)}%`
  return { left: szazalek(k.x), top: szazalek(k.y), width: szazalek(k.szelesseg), height: szazalek(k.magassag) }
}

// A profilkép kivágása SVG-ben: a képet a természetes pixelméretében rajzoljuk, a viewBox pedig a
// keretet választja ki, így a kivágás torzítás nélküli. Ismeretlen méretnél (pl. WebP) a kép 1×1-es
// egységnégyzetbe kerül, és a viewBox közvetlenül a relatív keret (enyhe torzítás lehetséges).
export function profilkepKivagas(p: ProfilkepDto): { viewBox: string; kepSzelesseg: number; kepMagassag: number } {
  const w = p.kepSzelesseg ?? 1
  const h = p.kepMagassag ?? 1
  return { viewBox: `${p.x * w} ${p.y * h} ${p.szelesseg * w} ${p.magassag * h}`, kepSzelesseg: w, kepMagassag: h }
}
