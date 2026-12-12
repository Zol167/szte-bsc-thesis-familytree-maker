package hu.szte.familytree.service;

import hu.szte.familytree.model.Csalad;
import hu.szte.familytree.model.Csaladfa;
import hu.szte.familytree.model.GedcomAdatbazis;
import hu.szte.familytree.model.Szemely;
import org.springframework.data.neo4j.core.Neo4jClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.IdentityHashMap;
import java.util.List;
import java.util.Map;

@Service
public class GrafEpitoService {

    // Az import eredménye: a mentett fa (azonosítóval), a fájl felismert karakterkészlete és a parser
    // figyelmeztetései (pl. hiányos hivatkozások), hogy a felület meg tudja mutatni őket
    public record ImportEredmeny(Csaladfa fa, String karakterkeszlet, List<String> figyelmeztetesek) {
    }

    private final GedcomParserService parserService;
    private final Neo4jClient neo4jClient;

    // Spring Dependency Injection konstruktoron keresztül
    public GrafEpitoService(GedcomParserService parserService, Neo4jClient neo4jClient) {
        this.parserService = parserService;
        this.neo4jClient = neo4jClient;
    }

    // Tisztán memóriabeli lépés (adatbázis nélkül tesztelhető): a parser szöveges GEDCOM
    // hivatkozásait (HUSB, WIFE, CHIL) valódi objektum-kapcsolatokká alakítja.
    public Csaladfa csaladfaEpitese(GedcomAdatbazis adat, String nev, String tulajdonos) {
        Map<String, Szemely> szemelyek = adat.getSzemelyek();
        Csaladfa fa = new Csaladfa(nev, tulajdonos);
        fa.getSzemelyek().addAll(szemelyek.values());
        // Az ütközés-detektálás kulcsa importkor készül el (normalizált név + születési év)
        for (Szemely szemely : szemelyek.values()) {
            szemely.setEgyezesKulcs(EgyezesKulcs.keszit(szemely));
        }

        for (Csalad csalad : adat.getCsaladok().values()) {
            csalad.getSzulok().clear();
            csalad.getGyermekek().clear();

            hozzaadNemDuplikalt(csalad.getSzulok(), szemelyek.get(csalad.getHusbId()));
            hozzaadNemDuplikalt(csalad.getSzulok(), szemelyek.get(csalad.getWifeId()));
            for (String gyerekId : csalad.getChilIds()) {
                hozzaadNemDuplikalt(csalad.getGyermekek(), szemelyek.get(gyerekId));
            }
            fa.getCsaladok().add(csalad);
        }
        return fa;
    }

    // Biztosítja, hogy vagy minden elmentődik, vagy hiba esetén semmi (Rollback)
    @Transactional("transactionManager")
    public ImportEredmeny importalas(InputStream gedcom, String nev, String tulajdonos) {
        GedcomAdatbazis adat = parserService.parseGedcom(gedcom);
        Csaladfa fa = csaladfaEpitese(adat, nev, tulajdonos);
        fa.setId(kotegeltMentes(fa));
        return new ImportEredmeny(fa, adat.getKarakterkeszlet(), adat.getFigyelmeztetesek());
    }

    // Kötegelt mentés négy Cypher utasítással (fa, személyek, családok, kapcsolatok), UNWIND-dal.
    // A Spring Data Neo4j kaszkádolt mentése csomópontonként és kapcsolatonként küldött külön utasítást:
    // egy 3000 fős fánál ez kb. 10 000 adatbázis-kérés és 15–18 másodperc volt (7. sprint, stresszteszt).
    private Long kotegeltMentes(Csaladfa fa) {
        Long faId = neo4jClient.query("""
                        CREATE (f:Csaladfa {nev: $nev, tulajdonos: $tulajdonos, importIdo: $importIdo})
                        RETURN id(f)""")
                .bindAll(Map.of("nev", fa.getNev(), "tulajdonos", fa.getTulajdonos(), "importIdo", fa.getImportIdo()))
                .fetchAs(Long.class)
                .one()
                .orElseThrow();

        // a létrehozott csomópontok azonosítói a bemenet sorrendjében (i) jönnek vissza
        List<Map<String, Object>> szemelyAdatok = fa.getSzemelyek().stream().map(GrafEpitoService::szemelyTulajdonsagok).toList();
        List<Long> szemelyIdk = letrehozas(faId, "Szemely", szemelyAdatok);
        Map<Szemely, Long> szemelyId = new IdentityHashMap<>();
        for (int i = 0; i < szemelyIdk.size(); i++) szemelyId.put(fa.getSzemelyek().get(i), szemelyIdk.get(i));

        List<Map<String, Object>> csaladAdatok = fa.getCsaladok().stream().map(cs -> {
            Map<String, Object> adat = new HashMap<>();
            adat.put("gedcomId", cs.getGedcomId());
            adat.put("hazassagDatum", cs.getHazassagDatum());
            return adat;
        }).toList();
        List<Long> csaladIdk = letrehozas(faId, "Csalad", csaladAdatok);

        List<List<Long>> szuloElek = new ArrayList<>();
        List<List<Long>> gyermekElek = new ArrayList<>();
        for (int i = 0; i < csaladIdk.size(); i++) {
            Csalad cs = fa.getCsaladok().get(i);
            for (Szemely sz : cs.getSzulok()) szuloElek.add(List.of(szemelyId.get(sz), csaladIdk.get(i)));
            for (Szemely sz : cs.getGyermekek()) gyermekElek.add(List.of(csaladIdk.get(i), szemelyId.get(sz)));
        }
        neo4jClient.query("""
                        UNWIND $elek AS el
                        MATCH (sz:Szemely) WHERE id(sz) = el[0]
                        MATCH (cs:Csalad) WHERE id(cs) = el[1]
                        CREATE (sz)-[:SZULO_A]->(cs)""")
                .bind(szuloElek).to("elek")
                .run();
        neo4jClient.query("""
                        UNWIND $elek AS el
                        MATCH (cs:Csalad) WHERE id(cs) = el[0]
                        MATCH (gy:Szemely) WHERE id(gy) = el[1]
                        CREATE (cs)-[:GYERMEKE]->(gy)""")
                .bind(gyermekElek).to("elek")
                .run();
        return faId;
    }

    // A címke paraméterként nem adható át, ezért a két ismert címke közül választunk
    private List<Long> letrehozas(Long faId, String cimke, List<Map<String, Object>> adatok) {
        if (adatok.isEmpty()) return List.of();
        String cypher = """
                MATCH (f:Csaladfa) WHERE id(f) = $faId
                UNWIND range(0, size($adatok) - 1) AS i
                CREATE (f)-[:TARTALMAZ]->(n:%s)
                SET n = $adatok[i]
                RETURN i, id(n) AS id ORDER BY i""".formatted(cimke.equals("Csalad") ? "Csalad" : "Szemely");
        return neo4jClient.query(cypher)
                .bindAll(Map.of("faId", faId, "adatok", adatok))
                .fetchAs(Long.class)
                .mappedBy((tipusok, sor) -> sor.get("id").asLong())
                .all()
                .stream()
                .toList();
    }

    static Map<String, Object> szemelyTulajdonsagok(Szemely sz) {
        Map<String, Object> adat = new HashMap<>(); // HashMap: a hiányzó adat null, és nem lesz tulajdonság
        adat.put("gedcomId", sz.getGedcomId());
        adat.put("keresztnev", sz.getKeresztnev());
        adat.put("vezeteknev", sz.getVezeteknev());
        adat.put("nem", sz.getNem());
        adat.put("szuletesiDatum", sz.getSzuletesiDatum());
        adat.put("szuletesiEv", sz.getSzuletesiEv());
        adat.put("halalozasiDatum", sz.getHalalozasiDatum());
        adat.put("egyezesKulcs", sz.getEgyezesKulcs());
        return adat;
    }

    private static void hozzaadNemDuplikalt(List<Szemely> lista, Szemely szemely) {
        // null: a GEDCOM nem létező személyre hivatkozik (hiányos fájl) -> kihagyjuk
        if (szemely != null && !lista.contains(szemely)) {
            lista.add(szemely);
        }
    }
}
