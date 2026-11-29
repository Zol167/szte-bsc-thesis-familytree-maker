package hu.szte.familytree.dto;

import hu.szte.familytree.model.Kep;
import hu.szte.familytree.model.Szemely;
import hu.szte.familytree.model.SzerepelRajta;

// A profilkép a fotó egy kivágása: a frontend az url-ről betöltött képből a keretet jeleníti meg.
// A kép pixelmérete ahhoz kell, hogy a kivágás torzítás nélkül, a valódi arányaiban jelenjen meg
// (a keret koordinátái a kép méretéhez viszonyítottak); null, ha a formátumból nem olvasható ki.
public record ProfilkepDto(Long szemelyId, Long kepId, String url,
                           double x, double y, double szelesseg, double magassag,
                           Integer kepSzelesseg, Integer kepMagassag) {

    public static ProfilkepDto bol(Szemely szemely, SzerepelRajta cimke) {
        Kep kep = cimke.getKep();
        return new ProfilkepDto(szemely.getId(), kep.getId(), KepDto.url(kep.getId()),
                cimke.getxPozicio(), cimke.getyPozicio(), cimke.getSzelesseg(), cimke.getMagassag(),
                kep.getSzelesseg(), kep.getMagassag());
    }
}
