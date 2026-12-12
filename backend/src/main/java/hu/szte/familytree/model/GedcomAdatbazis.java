package hu.szte.familytree.model;

import java.util.List;
import java.util.Map;

// A GEDCOM parser eredménye: a személyek és a családok (GEDCOM azonosító szerint), a fájl felismert
// karakterkészlete, és a beolvasás közben talált, de kezelt hibák (pl. ismeretlen személyre mutató hivatkozás)
public class GedcomAdatbazis {
    private final Map<String, Szemely> szemelyek;
    private final Map<String, Csalad> csaladok;
    private final String karakterkeszlet;
    private final List<String> figyelmeztetesek;

    public GedcomAdatbazis(Map<String, Szemely> szemelyek, Map<String, Csalad> csaladok) {
        this(szemelyek, csaladok, "UTF-8", List.of());
    }

    public GedcomAdatbazis(Map<String, Szemely> szemelyek, Map<String, Csalad> csaladok,
                           String karakterkeszlet, List<String> figyelmeztetesek) {
        this.szemelyek = szemelyek;
        this.csaladok = csaladok;
        this.karakterkeszlet = karakterkeszlet;
        this.figyelmeztetesek = figyelmeztetesek;
    }

    public Map<String, Szemely> getSzemelyek() { return szemelyek; }
    public Map<String, Csalad> getCsaladok() { return csaladok; }
    public String getKarakterkeszlet() { return karakterkeszlet; }
    public List<String> getFigyelmeztetesek() { return figyelmeztetesek; }
}
