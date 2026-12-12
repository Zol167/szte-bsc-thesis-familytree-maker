package hu.szte.familytree.service;

import hu.szte.familytree.model.Csalad;
import hu.szte.familytree.model.Csaladfa;
import hu.szte.familytree.model.GedcomAdatbazis;
import hu.szte.familytree.model.Szemely;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertTrue;

// Stresszteszt valós, webről származó GEDCOM fájlokkal (7. sprint). A fájlok nincsenek a repóban
// (a licencük miatt sem), ezért a teszt csak akkor fut, ha megadjuk a könyvtárukat:
//   mvn test -Dtest=GedcomStresszTeszt -Dgedcom.mintak=<könyvtár> [-Dgedcom.jelentes=<kimeneti .md>]
// Fájlonként: beolvasás, gráfépítés, export és újbóli beolvasás (oda-vissza), és statisztika.
@EnabledIfSystemProperty(named = "gedcom.mintak", matches = ".+")
class GedcomStresszTeszt {

    private final GedcomParserService parser = new GedcomParserService();
    private final GrafEpitoService grafEpito = new GrafEpitoService(parser, null);
    private final GedcomExportService exporter = new GedcomExportService();

    @Test
    void valosGedcomFajlok() throws IOException {
        Path konyvtar = Path.of(System.getProperty("gedcom.mintak"));
        List<Path> fajlok;
        try (Stream<Path> s = Files.list(konyvtar)) {
            fajlok = s.filter(Files::isRegularFile).sorted().toList();
        }
        List<String> sorok = new ArrayList<>();
        sorok.add("| Fájl | Méret | Karakterkészlet | Személy | Család | Név nélkül | Hibás karakter | Születési év | "
                + "Ismeretlen hivatkozás | Figyelmeztetés | Oda-vissza | Idő |");
        sorok.add("|---|---|---|---|---|---|---|---|---|---|---|---|");
        int hibak = 0;
        for (Path fajl : fajlok) {
            String sor;
            try {
                sor = egyFajl(fajl);
            } catch (RuntimeException e) {
                hibak++;
                sor = "| " + fajl.getFileName() + " | " + Files.size(fajl) / 1024 + " KB | **HIBA:** "
                        + e.getClass().getSimpleName() + ": " + e.getMessage() + " |||||||||";
            }
            sorok.add(sor);
            System.out.println(sor);
        }
        String jelentes = System.getProperty("gedcom.jelentes");
        if (jelentes != null && !jelentes.isBlank()) {
            Files.write(Path.of(jelentes), sorok, StandardCharsets.UTF_8);
        }
        assertTrue(hibak == 0, hibak + " fájl beolvasása kivétellel megszakadt (részletek a jelentésben)");
    }

    private String egyFajl(Path fajl) throws IOException {
        byte[] tartalom = Files.readAllBytes(fajl);
        long kezdet = System.nanoTime();
        GedcomAdatbazis adat = parser.parseGedcom(new ByteArrayInputStream(tartalom));
        Csaladfa fa = grafEpito.csaladfaEpitese(adat, fajl.getFileName().toString(), "stressz");
        long idoMs = (System.nanoTime() - kezdet) / 1_000_000;

        Map<String, Szemely> szemelyek = adat.getSzemelyek();
        long nevNelkul = szemelyek.values().stream()
                .filter(sz -> sz.getKeresztnev() == null && sz.getVezeteknev() == null).count();
        long hibasKarakter = szemelyek.values().stream()
                .filter(sz -> tartalmazHibasKaraktert(sz.getKeresztnev()) || tartalmazHibasKaraktert(sz.getVezeteknev()))
                .count();
        long szuletesiEv = szemelyek.values().stream().filter(sz -> sz.getSzuletesiEv() != null).count();
        long ismeretlen = 0;
        for (Csalad cs : adat.getCsaladok().values()) {
            if (cs.getHusbId() != null && !szemelyek.containsKey(cs.getHusbId())) ismeretlen++;
            if (cs.getWifeId() != null && !szemelyek.containsKey(cs.getWifeId())) ismeretlen++;
            for (String gy : cs.getChilIds()) if (!szemelyek.containsKey(gy)) ismeretlen++;
        }

        // oda-vissza: export, majd újra beolvasva ugyanannyi személy, család és szülő–gyermek kapcsolat
        String export = exporter.exportalas(fa);
        GedcomAdatbazis ujra;
        try (InputStream is = new ByteArrayInputStream(export.getBytes(StandardCharsets.UTF_8))) {
            ujra = parser.parseGedcom(is);
        }
        Csaladfa ujraFa = grafEpito.csaladfaEpitese(ujra, "ujra", "stressz");
        boolean odaVissza = ujraFa.getSzemelyek().size() == fa.getSzemelyek().size()
                && ujraFa.getCsaladok().size() == fa.getCsaladok().size()
                && kapcsolatokSzama(ujraFa) == kapcsolatokSzama(fa);

        return "| %s | %d KB | %s | %d | %d | %d | %d | %d%% | %d | %d | %s | %d ms |".formatted(
                fajl.getFileName(), tartalom.length / 1024, adat.getKarakterkeszlet(), szemelyek.size(),
                adat.getCsaladok().size(), nevNelkul, hibasKarakter,
                szemelyek.isEmpty() ? 0 : Math.round(100.0 * szuletesiEv / szemelyek.size()), ismeretlen,
                adat.getFigyelmeztetesek().size(), odaVissza ? "rendben" : "**ELTÉR**", idoMs);
    }

    private static long kapcsolatokSzama(Csaladfa fa) {
        return fa.getCsaladok().stream().mapToLong(cs -> (long) cs.getSzulok().size() + cs.getGyermekek().size()).sum();
    }

    // U+FFFD: a dekódolás nem ismerte fel a bájtot (rossz karakterkészlet); vezérlőkarakter sem lehet névben
    private static boolean tartalmazHibasKaraktert(String s) {
        return s != null && s.chars().anyMatch(c -> c == 0xFFFD || (c < 0x20 && c != '\t'));
    }
}
