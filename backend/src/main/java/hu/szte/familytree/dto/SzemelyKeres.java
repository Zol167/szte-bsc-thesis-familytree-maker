package hu.szte.familytree.dto;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.util.Locale;
import java.util.Set;

// Személy létrehozása vagy módosítása. A dátumok GEDCOM formátumú szövegek ("1842", "12 MAR 1842",
// "ABT 1850"), mint az importált adatokban; a születési év ebből számolódik.
public record SzemelyKeres(String keresztnev, String vezeteknev, String nem, String szuletesiDatum, String halalozasiDatum) {

    private static final Set<String> NEMEK = Set.of("M", "F", "U");
    private static final int MAX_HOSSZ = 100;

    // Üres mezők null-ra, a fölösleges szóközök nélkül; hibás adatnál 400
    public SzemelyKeres normalizalt() {
        String kereszt = szoveg(keresztnev, "keresztnév");
        String vezetek = szoveg(vezeteknev, "vezetéknév");
        if (kereszt == null && vezetek == null) {
            hiba("Legalább a vezeték- vagy a keresztnevet meg kell adni");
        }
        String n = szoveg(nem, "nem");
        if (n != null) {
            n = n.toUpperCase(Locale.ROOT);
            if (!NEMEK.contains(n)) hiba("A nem értéke M (férfi), F (nő) vagy U (ismeretlen) lehet");
        }
        return new SzemelyKeres(kereszt, vezetek, n, szoveg(szuletesiDatum, "születési dátum"),
                szoveg(halalozasiDatum, "halálozási dátum"));
    }

    private static String szoveg(String ertek, String mezo) {
        if (ertek == null) return null;
        String s = ertek.strip().replaceAll("\\s+", " ");
        if (s.length() > MAX_HOSSZ) hiba("A(z) " + mezo + " legfeljebb " + MAX_HOSSZ + " karakter lehet");
        return s.isEmpty() ? null : s;
    }

    private static void hiba(String uzenet) {
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, uzenet);
    }
}
