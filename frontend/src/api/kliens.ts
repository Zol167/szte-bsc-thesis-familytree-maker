import type {
  CsaladfaGrafDto,
  CsaladfaOsszegzesDto,
  EgyezesListaDto,
  KepDto,
  Keret,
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

async function lekeres<T>(utvonal: string, beallitasok: RequestInit = {}): Promise<T> {
  let valasz: Response
  try {
    valasz = await fetch(API_CIM + utvonal, beallitasok)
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
