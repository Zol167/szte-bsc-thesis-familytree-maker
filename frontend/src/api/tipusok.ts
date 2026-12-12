// A backend DTO-inak (hu.szte.familytree.dto) TypeScript megfelelői

export interface SzemelyDto {
  id: number
  gedcomId: string | null
  keresztnev: string | null
  vezeteknev: string | null
  nem: string | null
  szuletesiDatum: string | null
  szuletesiEv: number | null
  halalozasiDatum: string | null
}

export interface CsaladDto {
  id: number
  gedcomId: string | null
  hazassagDatum: string | null
  szuloIdk: number[]
  gyermekIdk: number[]
}

export interface ProfilkepDto {
  szemelyId: number
  kepId: number
  url: string
  x: number
  y: number
  szelesseg: number
  magassag: number
  kepSzelesseg: number | null // a fotó pixelmérete a torzításmentes kivágáshoz
  kepMagassag: number | null
}

// Egy személy kerete egy fotón (a kép méretéhez viszonyított 0–1 koordinátákkal)
export interface CimkeDto {
  szemelyId: number
  keresztnev: string | null
  vezeteknev: string | null
  x: number
  y: number
  szelesseg: number
  magassag: number
  profilkep: boolean
}

export interface KepDto {
  id: number
  csaladfaId: number
  eredetiNev: string | null
  mimeTipus: string
  szelesseg: number | null
  magassag: number | null
  leiras: string | null
  feltoltIdo: string
  url: string
  cimkek: CimkeDto[]
}

export interface Keret {
  x: number
  y: number
  szelesseg: number
  magassag: number
}

export interface EgyezesDto {
  id: number
  letrehozva: string
  olvasott: boolean
  sajatSzemely: SzemelyDto
  sajatFaId: number
  sajatFaNev: string
  masikSzemely: SzemelyDto
  masikFaId: number
  masikFaNev: string
  masikTulajdonos: string
}

export interface EgyezesListaDto {
  olvasatlanDb: number
  egyezesek: EgyezesDto[]
}

export interface CsaladfaGrafDto {
  id: number
  nev: string
  tulajdonos: string
  szemelyek: SzemelyDto[]
  csaladok: CsaladDto[]
  profilkepek: ProfilkepDto[]
}

export interface CsaladfaOsszegzesDto {
  id: number
  nev: string
  tulajdonos: string
  importIdo: string
  szemelyDb: number
  csaladDb: number
  egyezesDb: number
  // csak az import válaszában: a felismert karakterkódolás és a fájl hiányosságainak kezelése
  karakterkeszlet: string | null
  figyelmeztetesek: string[]
}

// --- Szerkesztés (csak a fa tulajdonosa; a kliens az X-Felhasznalo fejlécben küldi a nevét) ---

// Személy létrehozása és módosítása; az üres (null) mező módosításkor törli a korábbi értéket
export interface SzemelyKeres {
  vezeteknev: string | null
  keresztnev: string | null
  nem: 'M' | 'F' | 'U' | null
  szuletesiDatum: string | null // GEDCOM-dátum, pl. "1842", "12 MAR 1842", "ABT 1900"
  halalozasiDatum: string | null
}

// Család létrehozása és módosítása: a tagok teljes listája (módosításkor a régit lecseréli)
export interface CsaladKeres {
  szuloIdk: number[] // legfeljebb kettő
  gyermekIdk: number[]
  hazassagDatum: string | null
}
