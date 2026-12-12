package hu.szte.familytree.dto;

import hu.szte.familytree.model.Csaladfa;

import java.time.LocalDateTime;
import java.util.List;

// egyezesDb: a fa személyeit érintő lehetséges egyezések (ütközések) száma más felhasználók fáival.
// karakterkeszlet, figyelmeztetesek: csak importáláskor (a GEDCOM fájl felismert kódolása és a beolvasáskor
// kezelt hiányosságok); a listázásnál null, illetve üres.
public record CsaladfaOsszegzesDto(Long id, String nev, String tulajdonos, LocalDateTime importIdo,
                                   long szemelyDb, long csaladDb, long egyezesDb,
                                   String karakterkeszlet, List<String> figyelmeztetesek) {

    public static CsaladfaOsszegzesDto bol(Csaladfa fa, long egyezesDb) {
        return bol(fa, egyezesDb, null, List.of());
    }

    public static CsaladfaOsszegzesDto bol(Csaladfa fa, long egyezesDb, String karakterkeszlet, List<String> figyelmeztetesek) {
        return new CsaladfaOsszegzesDto(fa.getId(), fa.getNev(), fa.getTulajdonos(), fa.getImportIdo(),
                fa.getSzemelyek().size(), fa.getCsaladok().size(), egyezesDb, karakterkeszlet, figyelmeztetesek);
    }
}
