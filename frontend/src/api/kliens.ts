import type {
  CsaladDto,
  CsaladfaGrafDto,
  CsaladfaOsszegzesDto,
  CsaladKeres,
  EgyezesListaDto,
  KepDto,
  Keret,
  SzemelyDto,
  SzemelyKeres,
} from './tipusok'

// Fejlesztés közben üres: a Vite a /api kéréseket a backendhez továbbítja (vite.config.ts).
// Külön kiszolgált build esetén a VITE_API_URL környezeti változóval adható meg a backend címe.
const API_CIM: string = import.meta.env.VITE_API_URL ?? ''

export class ApiHiba extends Error {
  constructor(
    message: string,
    readonly statusz: number,
  ) {
    super(message)
  }
}

// A módosító kérések a felhasználó nevét az X-Felhasznalo fejlécben viszik; a backend ez alapján csak
// a fa tulajdonosának enged szerkesztést. Bejelentkezés nincs (a dolgozat nem foglalkozik vele), a név
// a fejléc Felhasználó mezőjéből jön. A HTTP-fejléc csak Latin-1 karaktert vihet ("ő", "ű" nem), ezért
// URL-kódolva küldjük, a backend dekódolja.
export const FELHASZNALO_FEJLEC = 'X-Felhasznalo'
let aktualisFelhasznalo = ''

export function felhasznaloBeallitasa(nev: string) {
  aktualisFelhasznalo = nev.trim()
}

async function lekeres<T>(utvonal: string, beallitasok: RequestInit = {}): Promise<T> {
  const fejlecek = new Headers(beallitasok.headers)
  const modosito = (beallitasok.method ?? 'GET').toUpperCase() !== 'GET'
  if (modosito && aktualisFelhasznalo && !fejlecek.has(FELHASZNALO_FEJLEC)) {
    fejlecek.set(FELHASZNALO_FEJLEC, encodeURIComponent(aktualisFelhasznalo))
  }
  let valasz: Response
  try {
    valasz = await fetch(API_CIM + utvonal, { ...beallitasok, headers: fejlecek })
  } catch {
    throw new ApiHiba('A backend nem érhető el. Fut a Spring Boot alkalmazás (mvn spring-boot:run)?', 0)
  }
  if (!valasz.ok) {
    // a backend hibái egységesen {"hiba": "..."} formájúak
    const torzs = (await valasz.json().catch(() => null)) as { hiba?: string } | null
    throw new ApiHiba(torzs?.hiba ?? `A kérés sikertelen (HTTP ${valasz.status})`, valasz.status)
  }
  // 204 No Content: nincs törzs
  return (valasz.status === 204 ? undefined : await valasz.json()) as T
}

function json(metodus: string, torzs: unknown): RequestInit {
  return { method: metodus, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(torzs) }
}

// A backend által adott relatív kép-URL a böngésző számára (külön kiszolgált buildnél a backend címével)
export function kepCim(url: string): string {
  return API_CIM + url
}

// --- Családfák ---

export function csaladfakListaja(): Promise<CsaladfaOsszegzesDto[]> {
  return lekeres('/api/csaladfak')
}

export function csaladfaGraf(id: number): Promise<CsaladfaGrafDto> {
  return lekeres(`/api/csaladfak/${id}/graf`)
}

export function gedcomImport(fajl: File, nev: string, tulajdonos: string): Promise<CsaladfaOsszegzesDto> {
  const urlap = new FormData()
  urlap.append('fajl', fajl)
  urlap.append('nev', nev)
  urlap.append('tulajdonos', tulajdonos)
  return lekeres('/api/csaladfak', { method: 'POST', body: urlap })
}

export function csaladfaTorles(id: number): Promise<void> {
  return lekeres(`/api/csaladfak/${id}`, { method: 'DELETE' })
}

// Új, üres családfa a megadott tulajdonos nevében (ő szerkesztheti)
export function uresFa(nev: string, tulajdonos: string): Promise<CsaladfaOsszegzesDto> {
  const beallitasok = json('POST', { nev })
  ;(beallitasok.headers as Record<string, string>)[FELHASZNALO_FEJLEC] = encodeURIComponent(tulajdonos.trim())
  return lekeres('/api/csaladfak', beallitasok)
}

export function faAtnevezese(id: number, nev: string): Promise<void> {
  return lekeres(`/api/csaladfak/${id}`, json('PATCH', { nev }))
}

// --- Személyek és családok szerkesztése ---

export function szemelyLetrehozasa(faId: number, adat: SzemelyKeres): Promise<SzemelyDto> {
  return lekeres(`/api/csaladfak/${faId}/szemelyek`, json('POST', adat))
}

export function szemelyModositasa(id: number, adat: SzemelyKeres): Promise<SzemelyDto> {
  return lekeres(`/api/szemelyek/${id}`, json('PUT', adat))
}

// A személy kapcsolatai is törlődnek; az egyedül maradó tagú családok megszűnnek
export function szemelyTorlese(id: number): Promise<void> {
  return lekeres(`/api/szemelyek/${id}`, { method: 'DELETE' })
}

export function csaladLetrehozasa(faId: number, adat: CsaladKeres): Promise<CsaladDto> {
  return lekeres(`/api/csaladfak/${faId}/csaladok`, json('POST', adat))
}

export function csaladModositasa(id: number, adat: CsaladKeres): Promise<CsaladDto> {
  return lekeres(`/api/csaladok/${id}`, json('PUT', adat))
}

export function csaladTorlese(id: number): Promise<void> {
  return lekeres(`/api/csaladok/${id}`, { method: 'DELETE' })
}

// --- Fotók és címkék ---

export function faKepei(faId: number): Promise<KepDto[]> {
  return lekeres(`/api/csaladfak/${faId}/kepek`)
}

export function kepFeltoltes(faId: number, fajl: File, leiras: string): Promise<KepDto> {
  const urlap = new FormData()
  urlap.append('fajl', fajl)
  if (leiras.trim()) urlap.append('leiras', leiras.trim())
  return lekeres(`/api/csaladfak/${faId}/kepek`, { method: 'POST', body: urlap })
}

export function kepTorles(kepId: number): Promise<void> {
  return lekeres(`/api/kepek/${kepId}`, { method: 'DELETE' })
}

export function cimkezes(kepId: number, szemelyId: number, keret: Keret): Promise<KepDto> {
  return lekeres(`/api/kepek/${kepId}/cimkek/${szemelyId}`, json('PUT', keret))
}

export function cimkeTorles(kepId: number, szemelyId: number): Promise<void> {
  return lekeres(`/api/kepek/${kepId}/cimkek/${szemelyId}`, { method: 'DELETE' })
}

export function szemelyKepei(szemelyId: number): Promise<KepDto[]> {
  return lekeres(`/api/szemelyek/${szemelyId}/kepek`)
}

export function profilkepBeallitas(szemelyId: number, kepId: number): Promise<void> {
  return lekeres(`/api/szemelyek/${szemelyId}/profilkep`, json('PUT', { kepId }))
}

export function profilkepTorles(szemelyId: number): Promise<void> {
  return lekeres(`/api/szemelyek/${szemelyId}/profilkep`, { method: 'DELETE' })
}

// --- Értesítések (ütközés-detektálás) ---

export function egyezesek(tulajdonos: string): Promise<EgyezesListaDto> {
  return lekeres(`/api/egyezesek?tulajdonos=${encodeURIComponent(tulajdonos)}`)
}

export function egyezesOlvasott(id: number, tulajdonos: string): Promise<void> {
  return lekeres(`/api/egyezesek/${id}/olvasott?tulajdonos=${encodeURIComponent(tulajdonos)}`, { method: 'PATCH' })
}

export function mindOlvasott(tulajdonos: string): Promise<void> {
  return lekeres(`/api/egyezesek/olvasott?tulajdonos=${encodeURIComponent(tulajdonos)}`, { method: 'PATCH' })
}
