package hu.szte.familytree.dto;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Objects;

// Család létrehozása vagy módosítása: a szülők (legfeljebb kettő), a gyermekek és a házasság dátuma.
// Egy házaspár gyermek nélkül is család; egy szülő a gyermekével szintén (pl. ismeretlen másik szülő).
public record CsaladKeres(List<Long> szuloIdk, List<Long> gyermekIdk, String hazassagDatum) {

    public CsaladKeres ellenorzott() {
        List<Long> szulok = egyedi(szuloIdk);
        List<Long> gyermekek = egyedi(gyermekIdk);
        if (szulok.size() > 2) {
            hiba("Egy családnak legfeljebb két szülője lehet");
        }
        if (gyermekek.stream().anyMatch(szulok::contains)) {
            hiba("Ugyanaz a személy nem lehet egyszerre szülő és gyermek ugyanabban a családban");
        }
        if (szulok.size() + gyermekek.size() < 2) {
            hiba("Egy családnak legalább két tagja kell legyen (két házastárs, vagy szülő és gyermek)");
        }
        String datum = hazassagDatum == null || hazassagDatum.isBlank() ? null : hazassagDatum.strip();
        if (datum != null && datum.length() > 100) {
            hiba("A házasság dátuma legfeljebb 100 karakter lehet");
        }
        return new CsaladKeres(szulok, gyermekek, datum);
    }

    public List<Long> tagok() {
        return java.util.stream.Stream.concat(szuloIdk.stream(), gyermekIdk.stream()).toList();
    }

    private static List<Long> egyedi(List<Long> idk) {
        return idk == null ? List.of() : idk.stream().filter(Objects::nonNull).distinct().toList();
    }

    private static void hiba(String uzenet) {
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, uzenet);
    }
}
