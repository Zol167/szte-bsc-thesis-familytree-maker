package hu.szte.familytree.service;

import hu.szte.familytree.dto.CsaladDto;
import hu.szte.familytree.dto.CsaladKeres;
import hu.szte.familytree.dto.SzemelyDto;
import hu.szte.familytree.dto.SzemelyKeres;
import org.neo4j.driver.Value;
import org.springframework.data.neo4j.core.Neo4jClient;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.HashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

// A családfa kézi szerkesztése (CRUD): személyek és családok (rokoni kapcsolatok) létrehozása,
// módosítása és törlése. A jogosultságot a vezérlő ellenőrzi (JogosultsagService); itt az adatok
// érvényessége a feladat: minden tag ugyanabból a fából, és nem jöhet létre körkörös rokonság.
@Service
public class SzerkesztesService {

    private static final Pattern SZAM = Pattern.compile("\\d+");

    private final Neo4jClient neo4jClient;
    private final UtkozesDetektaloService utkozesDetektalo;

    public SzerkesztesService(Neo4jClient neo4jClient, UtkozesDetektaloService utkozesDetektalo) {
        this.neo4jClient = neo4jClient;
        this.utkozesDetektalo = utkozesDetektalo;
    }

    // --- személyek ---

    public SzemelyDto szemely(Long id) {
        return neo4jClient.query("MATCH (sz:Szemely) WHERE id(sz) = $id RETURN sz {.*, id: id(sz)} AS sz")
                .bind(id).to("id")
                .fetchAs(SzemelyDto.class)
                .mappedBy((tipusok, sor) -> szemelyDto(sor.get("sz")))
                .one()
                .orElseThrow(() -> nemTalalhato("személy", id));
    }

    @Transactional("transactionManager")
    public SzemelyDto szemelyLetrehozasa(Long faId, SzemelyKeres keres) {
        Map<String, Object> adat = tulajdonsagok(keres.normalizalt());
        adat.put("gedcomId", kovetkezoAzonosito(faId, "Szemely", 'I'));
        Long id = neo4jClient.query("""
                        MATCH (f:Csaladfa) WHERE id(f) = $faId
                        CREATE (f)-[:TARTALMAZ]->(sz:Szemely)
                        SET sz = $adat
                        RETURN id(sz)""")
                .bindAll(Map.of("faId", faId, "adat", adat))
                .fetchAs(Long.class)
                .one()
                .orElseThrow(() -> nemTalalhato("családfa", faId));
        utkozesDetektalo.szemelyEllenorzese(id);
        return szemely(id);
    }

    // A név vagy a születési év változása az ütközés-detektálást is érinti: az egyezési kulcs újraszámolódik,
    // az elavult egyezések törlődnek, az újak létrejönnek
    @Transactional("transactionManager")
    public SzemelyDto szemelyModositasa(Long id, SzemelyKeres keres) {
        neo4jClient.query("MATCH (sz:Szemely) WHERE id(sz) = $id SET sz += $adat") // a null érték törli a tulajdonságot
                .bindAll(Map.of("id", id, "adat", tulajdonsagok(keres.normalizalt())))
                .run();
        utkozesDetektalo.szemelyEllenorzese(id);
        return szemely(id);
    }

    // A személy törlésével a kapcsolatai (családtagság, fotócímkék, egyezések) is megszűnnek; azok a
    // családjai, amelyeknek ezután kettőnél kevesebb tagja maradna, szintén törlődnek
    @Transactional("transactionManager")
    public void szemelyTorlese(Long id) {
        neo4jClient.query("""
                        MATCH (sz:Szemely) WHERE id(sz) = $id
                        OPTIONAL MATCH (sz)-[:SZULO_A]->(sajat:Csalad)
                        OPTIONAL MATCH (szulo:Csalad)-[:GYERMEKE]->(sz)
                        WITH sz, collect(DISTINCT sajat) + collect(DISTINCT szulo) AS csaladok
                        DETACH DELETE sz
                        WITH csaladok
                        UNWIND csaladok AS cs
                        WITH DISTINCT cs
                        WHERE COUNT { (:Szemely)-[:SZULO_A]->(cs) } + COUNT { (cs)-[:GYERMEKE]->(:Szemely) } < 2
                        DETACH DELETE cs""")
                .bind(id).to("id")
                .run();
    }

    // --- családok (rokoni kapcsolatok) ---

    public CsaladDto csalad(Long id) {
        return neo4jClient.query("""
                        MATCH (cs:Csalad) WHERE id(cs) = $id
                        RETURN id(cs) AS id, cs.gedcomId AS gedcomId, cs.hazassagDatum AS hazassagDatum,
                               [(sz:Szemely)-[:SZULO_A]->(cs) | id(sz)] AS szulok,
                               [(cs)-[:GYERMEKE]->(gy:Szemely) | id(gy)] AS gyermekek""")
                .bind(id).to("id")
                .fetchAs(CsaladDto.class)
                .mappedBy((tipusok, sor) -> new CsaladDto(
                        sor.get("id").asLong(),
                        sor.get("gedcomId").asString(null),
                        sor.get("hazassagDatum").asString(null),
                        sor.get("szulok").asList(Value::asLong),
                        sor.get("gyermekek").asList(Value::asLong)))
                .one()
                .orElseThrow(() -> nemTalalhato("család", id));
    }

    @Transactional("transactionManager")
    public CsaladDto csaladLetrehozasa(Long faId, CsaladKeres keres) {
        CsaladKeres k = keres.ellenorzott();
        tagokEllenorzese(faId, k);
        Map<String, Object> adat = new HashMap<>();
        adat.put("gedcomId", kovetkezoAzonosito(faId, "Csalad", 'F'));
        adat.put("hazassagDatum", k.hazassagDatum());
        Long id = neo4jClient.query("""
                        MATCH (f:Csaladfa) WHERE id(f) = $faId
                        CREATE (f)-[:TARTALMAZ]->(cs:Csalad)
                        SET cs = $adat
                        RETURN id(cs)""")
                .bindAll(Map.of("faId", faId, "adat", adat))
                .fetchAs(Long.class)
                .one()
                .orElseThrow(() -> nemTalalhato("családfa", faId));
        tagokBekotese(id, k);
        korEllenorzes(id);
        return csalad(id);
    }

    // A család tagjainak teljes cseréje (pl. új gyermek, egy szülő eltávolítása) és a házasság dátuma
    @Transactional("transactionManager")
    public CsaladDto csaladModositasa(Long id, Long faId, CsaladKeres keres) {
        CsaladKeres k = keres.ellenorzott();
        tagokEllenorzese(faId, k);
        neo4jClient.query("MATCH (:Szemely)-[r:SZULO_A]->(cs:Csalad) WHERE id(cs) = $id DELETE r").bind(id).to("id").run();
        neo4jClient.query("MATCH (cs:Csalad)-[r:GYERMEKE]->(:Szemely) WHERE id(cs) = $id DELETE r").bind(id).to("id").run();
        Map<String, Object> parameterek = new HashMap<>();
        parameterek.put("id", id);
        parameterek.put("datum", k.hazassagDatum());
        neo4jClient.query("MATCH (cs:Csalad) WHERE id(cs) = $id SET cs.hazassagDatum = $datum").bindAll(parameterek).run();
        tagokBekotese(id, k);
        korEllenorzes(id);
        return csalad(id);
    }

    public void csaladTorlese(Long id) {
        neo4jClient.query("MATCH (cs:Csalad) WHERE id(cs) = $id DETACH DELETE cs").bind(id).to("id").run();
    }

    // Egy családba csak ugyanannak a fának a személyei kerülhetnek
    private void tagokEllenorzese(Long faId, CsaladKeres k) {
        long talalt = neo4jClient.query("""
                        MATCH (f:Csaladfa)-[:TARTALMAZ]->(sz:Szemely)
                        WHERE id(f) = $faId AND id(sz) IN $idk
                        RETURN count(sz)""")
                .bindAll(Map.of("faId", faId, "idk", k.tagok()))
                .fetchAs(Long.class)
                .one()
                .orElse(0L);
        if (talalt != k.tagok().size()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "A családba csak ugyanennek a családfának a személyei kerülhetnek");
        }
    }

    private void tagokBekotese(Long csaladId, CsaladKeres k) {
        neo4jClient.query("""
                        MATCH (cs:Csalad) WHERE id(cs) = $id
                        UNWIND $szulok AS szuloId
                        MATCH (sz:Szemely) WHERE id(sz) = szuloId
                        CREATE (sz)-[:SZULO_A]->(cs)""")
                .bindAll(Map.of("id", csaladId, "szulok", k.szuloIdk()))
                .run();
        neo4jClient.query("""
                        MATCH (cs:Csalad) WHERE id(cs) = $id
                        UNWIND $gyermekek AS gyermekId
                        MATCH (gy:Szemely) WHERE id(gy) = gyermekId
                        CREATE (cs)-[:GYERMEKE]->(gy)""")
                .bindAll(Map.of("id", csaladId, "gyermekek", k.gyermekIdk()))
                .run();
    }

    // Körkörös rokonság: egy gyermek nem lehet a saját szülőjének őse (különben valaki a saját őse lenne).
    // Minden új kör átmegy ezen a családon, ezért elég a család gyermekeiből a szülőkig vezető utat keresni.
    // A hibával a tranzakció visszagördül, így a módosítás nem marad meg.
    private void korEllenorzes(Long csaladId) {
        long korok = neo4jClient.query("""
                        MATCH (szulo:Szemely)-[:SZULO_A]->(cs:Csalad)-[:GYERMEKE]->(gy:Szemely)
                        WHERE id(cs) = $id AND EXISTS { (gy)-[:SZULO_A|GYERMEKE*]->(szulo) }
                        RETURN count(*)""")
                .bind(csaladId).to("id")
                .fetchAs(Long.class)
                .one()
                .orElse(0L);
        if (korok > 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Körkörös rokonság: a gyermek nem lehet a saját szülőjének az őse");
        }
    }

    // A fa következő szabad GEDCOM azonosítója (pl. @I40@), hogy az exportált fájl is érvényes legyen
    private String kovetkezoAzonosito(Long faId, String cimke, char betu) {
        String cypher = "MATCH (f:Csaladfa)-[:TARTALMAZ]->(n:%s) WHERE id(f) = $faId RETURN n.gedcomId"
                .formatted(cimke.equals("Csalad") ? "Csalad" : "Szemely");
        long max = neo4jClient.query(cypher)
                .bind(faId).to("faId")
                .fetchAs(String.class)
                .all()
                .stream()
                .filter(java.util.Objects::nonNull)
                .mapToLong(SzerkesztesService::szamResz)
                .max()
                .orElse(0);
        return "@" + betu + (max + 1) + "@";
    }

    private static long szamResz(String gedcomId) {
        Matcher m = SZAM.matcher(gedcomId);
        try {
            return m.find() ? Long.parseLong(m.group()) : 0;
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    private static Map<String, Object> tulajdonsagok(SzemelyKeres k) {
        Integer ev = GedcomParserService.evKinyerese(k.szuletesiDatum());
        Map<String, Object> adat = new HashMap<>();
        adat.put("keresztnev", k.keresztnev());
        adat.put("vezeteknev", k.vezeteknev());
        adat.put("nem", k.nem());
        adat.put("szuletesiDatum", k.szuletesiDatum());
        adat.put("szuletesiEv", ev);
        adat.put("halalozasiDatum", k.halalozasiDatum());
        adat.put("egyezesKulcs", EgyezesKulcs.keszit(k.vezeteknev(), k.keresztnev(), ev));
        return adat;
    }

    private static SzemelyDto szemelyDto(Value v) {
        return new SzemelyDto(
                v.get("id").asLong(),
                v.get("gedcomId").asString(null),
                v.get("keresztnev").asString(null),
                v.get("vezeteknev").asString(null),
                v.get("nem").asString(null),
                v.get("szuletesiDatum").asString(null),
                v.get("szuletesiEv").isNull() ? null : v.get("szuletesiEv").asInt(),
                v.get("halalozasiDatum").asString(null));
    }

    private static ResponseStatusException nemTalalhato(String mi, Long id) {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Nincs ilyen " + mi + ": " + id);
    }
}
