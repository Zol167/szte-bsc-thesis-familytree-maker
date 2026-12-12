package hu.szte.familytree.service;

import hu.szte.familytree.model.Csalad;
import hu.szte.familytree.model.GedcomAdatbazis;
import hu.szte.familytree.model.Szemely;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
public class GedcomParserService {

    private static final Pattern EV_MINTA = Pattern.compile("\\b(\\d{3,4})\\b");
    private static final Pattern SOR_VEGE = Pattern.compile("\\r\\n|\\r|\\n"); // Windows, régi Mac, Unix
    private static final int MAX_PELDA = 5; // ennyi példát sorolunk fel egy figyelmeztetésben

    public GedcomAdatbazis parseGedcom(InputStream inputStream) {
        byte[] bajtok;
        try {
            bajtok = inputStream.readAllBytes();
        } catch (IOException e) {
            throw new GedcomParseException("A GEDCOM fájl nem olvasható", e);
        }
        GedcomKodolas.Eredmeny dekodolt = GedcomKodolas.dekodolas(bajtok);
        return feldolgozas(dekodolt.szoveg(), dekodolt.karakterkeszlet());
    }

    private GedcomAdatbazis feldolgozas(String szoveg, String karakterkeszlet) {
        // LinkedHashMap: megtartja a fájlbeli sorrendet (exportnál és tesztelésnél hasznos)
        Map<String, Szemely> szemelyek = new LinkedHashMap<>();
        Map<String, Csalad> csaladok = new LinkedHashMap<>();
        // a személy oldali családhivatkozások (FAMC: gyermekként, FAMS: szülőként) a végső egyeztetéshez
        Map<String, List<String>> famc = new LinkedHashMap<>();
        Map<String, List<String>> fams = new LinkedHashMap<>();
        Map<String, String[]> nevReszek = new LinkedHashMap<>(); // az első NAME alatti GIVN és SURN
        Set<String> duplikalt = new LinkedHashSet<>();

        Szemely aktualisSzemely = null;
        Csalad aktualisCsalad = null;
        String aktualisTagLevel1 = "";
        boolean elsoNevAlatt = false;
        boolean elsoSor = true; // az első nem üres sor: ha az sem GEDCOM, a fájl egésze nem az
        int sorSzam = 0;

        for (String line : SOR_VEGE.split(szoveg, -1)) {
            sorSzam++;
            if (sorSzam == 1 && line.startsWith("\uFEFF")) {
                line = line.substring(1); // UTF-8 BOM eltávolítása
            }
            if (line.isBlank()) continue;

            // a mezők között a szabvány egy szóközt ír elő, de sok program többet vagy tabulátort használ
            String[] parts = line.strip().split("\\s+", 3);
            Integer level = parts.length < 2 ? null : szintszam(parts[0]);
            if (level == null) {
                if (elsoSor) {
                    throw new GedcomParseException("A fájl nem GEDCOM formátumú: az első sor nem „szint címke” alakú", sorSzam);
                }
                throw new GedcomParseException(parts.length < 2
                        ? "Hiányos GEDCOM sor: '" + line + "'"
                        : "Érvénytelen szintszám: '" + parts[0] + "'", sorSzam);
            }
            elsoSor = false;
            String tagOrId = parts[1];
            String value = parts.length > 2 ? parts[2].strip() : "";

            if (level == 0) {
                // Minden új 0-s rekord lezárja az előzőt; a nem kezelt rekordok (SOUR, REPO, SUBM, NOTE...)
                // alsóbb szintű sorai így nem írhatják felül az előző személy adatait.
                aktualisSzemely = null;
                aktualisCsalad = null;
                aktualisTagLevel1 = "";

                if (value.equals("INDI")) {
                    if (szemelyek.containsKey(tagOrId)) duplikalt.add(tagOrId);
                    aktualisSzemely = new Szemely();
                    aktualisSzemely.setGedcomId(tagOrId);
                    szemelyek.put(tagOrId, aktualisSzemely);
                } else if (value.equals("FAM")) {
                    if (csaladok.containsKey(tagOrId)) duplikalt.add(tagOrId);
                    aktualisCsalad = new Csalad(tagOrId);
                    csaladok.put(tagOrId, aktualisCsalad);
                }
            } else if (level == 1) {
                aktualisTagLevel1 = tagOrId; // BIRT, DEAT, MARR vagy NAME megjegyzése a kettes szinthez
                elsoNevAlatt = false;
                if (aktualisSzemely != null) {
                    String id = aktualisSzemely.getGedcomId();
                    switch (tagOrId) {
                        case "NAME" -> {
                            // csak az első név számít; a későbbiek (pl. házassági név) kimaradnak
                            if (!nevReszek.containsKey(id)) {
                                String[] nev = nevFelbontasa(value);
                                aktualisSzemely.setKeresztnev(nev[0]);
                                aktualisSzemely.setVezeteknev(nev[1]);
                                nevReszek.put(id, new String[2]);
                                elsoNevAlatt = true;
                            }
                        }
                        case "SEX" -> {
                            if (!value.isEmpty()) aktualisSzemely.setNem(value.substring(0, 1).toUpperCase(Locale.ROOT));
                        }
                        case "FAMC" -> famc.computeIfAbsent(id, k -> new ArrayList<>()).add(value);
                        case "FAMS" -> fams.computeIfAbsent(id, k -> new ArrayList<>()).add(value);
                        default -> { }
                    }
                } else if (aktualisCsalad != null) {
                    if (tagOrId.equals("HUSB")) aktualisCsalad.setHusbId(value);
                    else if (tagOrId.equals("WIFE")) aktualisCsalad.setWifeId(value);
                    else if (tagOrId.equals("CHIL")) aktualisCsalad.addChilId(value);
                }
            } else if (level == 2) {
                if (aktualisSzemely != null && elsoNevAlatt && (tagOrId.equals("GIVN") || tagOrId.equals("SURN"))) {
                    nevReszek.get(aktualisSzemely.getGedcomId())[tagOrId.equals("GIVN") ? 0 : 1] = value;
                } else if (tagOrId.equals("DATE")) {
                    if (aktualisSzemely != null) {
                        if (aktualisTagLevel1.equals("BIRT")) {
                            aktualisSzemely.setSzuletesiDatum(value);
                            aktualisSzemely.setSzuletesiEv(evKinyerese(value));
                        } else if (aktualisTagLevel1.equals("DEAT")) {
                            aktualisSzemely.setHalalozasiDatum(value);
                        }
                    } else if (aktualisCsalad != null && aktualisTagLevel1.equals("MARR")) {
                        aktualisCsalad.setHazassagDatum(value);
                    }
                }
            }
        }

        List<String> figyelmeztetesek = new ArrayList<>();
        nevReszekPotlasa(szemelyek, nevReszek);
        kapcsolatokEgyeztetese(szemelyek, csaladok, famc, fams, figyelmeztetesek);
        ismeretlenHivatkozasok(szemelyek, csaladok, figyelmeztetesek);
        if (!duplikalt.isEmpty()) {
            figyelmeztetesek.add(duplikalt.size() + " azonosító többször szerepel, az utolsó rekord érvényes: " + peldak(duplikalt));
        }
        return new GedcomAdatbazis(szemelyek, csaladok, karakterkeszlet, figyelmeztetesek);
    }

    // Ha a NAME értékéből hiányzik a vezeték- vagy keresztnév (pl. nincs "/.../" jelölés), a GIVN és
    // SURN alrekord pótolja
    private static void nevReszekPotlasa(Map<String, Szemely> szemelyek, Map<String, String[]> nevReszek) {
        nevReszek.forEach((id, reszek) -> {
            Szemely sz = szemelyek.get(id);
            if (sz == null) return;
            boolean vanSurn = reszek[1] != null && !reszek[1].isBlank();
            if (vanSurn && sz.getVezeteknev() == null) {
                // "John Smith" + SURN Smith: a vezetéknév a keresztnév végéről átkerül a helyére
                String surn = reszek[1].strip();
                String kereszt = sz.getKeresztnev();
                if (kereszt != null && kereszt.endsWith(" " + surn)) {
                    sz.setKeresztnev(kereszt.substring(0, kereszt.length() - surn.length()).strip());
                } else if (kereszt != null && kereszt.equals(surn)) {
                    sz.setKeresztnev(null);
                }
                sz.setVezeteknev(surn);
            }
            if (reszek[0] != null && !reszek[0].isBlank() && sz.getKeresztnev() == null) {
                sz.setKeresztnev(reszek[0].strip());
            }
        });
    }

    // Aszimmetrikus fájlok: a kapcsolatot a szabvány szerint mindkét oldalon jelölni kell (a személynél
    // FAMC/FAMS, a családnál CHIL/HUSB/WIFE), de sok program csak az egyik oldalt írja. Ami csak a
    // személynél szerepel, azt a családhoz is hozzáadjuk; a FAM rekord nélküli családot létrehozzuk.
    private static void kapcsolatokEgyeztetese(Map<String, Szemely> szemelyek, Map<String, Csalad> csaladok,
                                               Map<String, List<String>> famc, Map<String, List<String>> fams,
                                               List<String> figyelmeztetesek) {
        Set<String> letrehozott = new LinkedHashSet<>();
        Set<String> tulSokSzulo = new LinkedHashSet<>();
        int potolt = 0;

        for (var bejegyzes : famc.entrySet()) {
            for (String csaladId : bejegyzes.getValue()) {
                Csalad cs = csaladok.computeIfAbsent(csaladId, k -> {
                    letrehozott.add(k);
                    return new Csalad(k);
                });
                if (!cs.getChilIds().contains(bejegyzes.getKey())) {
                    cs.addChilId(bejegyzes.getKey());
                    potolt++;
                }
            }
        }
        for (var bejegyzes : fams.entrySet()) {
            String szemelyId = bejegyzes.getKey();
            String nem = szemelyek.get(szemelyId).getNem();
            for (String csaladId : bejegyzes.getValue()) {
                Csalad cs = csaladok.computeIfAbsent(csaladId, k -> {
                    letrehozott.add(k);
                    return new Csalad(k);
                });
                if (szemelyId.equals(cs.getHusbId()) || szemelyId.equals(cs.getWifeId())) continue;
                if ("M".equals(nem) && cs.getHusbId() == null) cs.setHusbId(szemelyId);
                else if ("F".equals(nem) && cs.getWifeId() == null) cs.setWifeId(szemelyId);
                else if (cs.getHusbId() == null) cs.setHusbId(szemelyId);
                else if (cs.getWifeId() == null) cs.setWifeId(szemelyId);
                else {
                    tulSokSzulo.add(csaladId);
                    continue;
                }
                potolt++;
            }
        }
        if (potolt > 0) {
            figyelmeztetesek.add(potolt + " kapcsolat csak a személy rekordjában szerepelt (FAMC/FAMS), a családhoz hozzáadtuk");
        }
        if (!letrehozott.isEmpty()) {
            figyelmeztetesek.add(letrehozott.size() + " családnak nem volt FAM rekordja, a hivatkozásokból hoztuk létre: "
                    + peldak(letrehozott));
        }
        if (!tulSokSzulo.isEmpty()) {
            figyelmeztetesek.add(tulSokSzulo.size() + " családban kettőnél több szülő szerepelt, a többletet kihagytuk: "
                    + peldak(tulSokSzulo));
        }
    }

    private static void ismeretlenHivatkozasok(Map<String, Szemely> szemelyek, Map<String, Csalad> csaladok,
                                               List<String> figyelmeztetesek) {
        Set<String> ismeretlen = new LinkedHashSet<>();
        for (Csalad cs : csaladok.values()) {
            for (String id : new String[]{cs.getHusbId(), cs.getWifeId()}) {
                if (id != null && !szemelyek.containsKey(id)) ismeretlen.add(id);
            }
            for (String id : cs.getChilIds()) if (!szemelyek.containsKey(id)) ismeretlen.add(id);
        }
        if (!ismeretlen.isEmpty()) {
            figyelmeztetesek.add(ismeretlen.size() + " hivatkozás nem létező személyre mutat, kihagytuk: " + peldak(ismeretlen));
        }
    }

    private static Integer szintszam(String szoveg) {
        try {
            return Integer.parseInt(szoveg);
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static String peldak(Set<String> elemek) {
        List<String> lista = elemek.stream().limit(MAX_PELDA).toList();
        return String.join(", ", lista) + (elemek.size() > MAX_PELDA ? ", …" : "");
    }

    // GEDCOM névformátum: a vezetéknév perjelek között áll, bárhol a névben.
    // "Robert Eugene /Williams/" -> [Robert Eugene, Williams]; "/Kovács/ János" -> [János, Kovács]
    static String[] nevFelbontasa(String nev) {
        int elso = nev.indexOf('/');
        int masodik = elso >= 0 ? nev.indexOf('/', elso + 1) : -1;
        if (elso < 0) {
            return new String[]{uresbolNull(nev.replaceAll("\\s+", " ")), null};
        }
        if (masodik < 0) {
            masodik = nev.length(); // lezáratlan perjel: a vezetéknév a sor végéig tart
        }
        String vezeteknev = nev.substring(elso + 1, masodik);
        String keresztnev = nev.substring(0, elso) + " " + (masodik < nev.length() ? nev.substring(masodik + 1) : "");
        return new String[]{uresbolNull(keresztnev.replaceAll("\\s+", " ")), uresbolNull(vezeteknev.replaceAll("\\s+", " "))};
    }

    // Az első 3-4 jegyű szám a dátumban: "BEF 1828" -> 1828, "2 Oct 1822" -> 1822
    public static Integer evKinyerese(String datum) {
        if (datum == null) return null;
        Matcher m = EV_MINTA.matcher(datum);
        return m.find() ? Integer.valueOf(m.group(1)) : null;
    }

    private static String uresbolNull(String s) {
        String t = s.trim();
        return t.isEmpty() ? null : t;
    }
}
