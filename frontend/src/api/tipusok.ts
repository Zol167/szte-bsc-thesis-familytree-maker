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
}
