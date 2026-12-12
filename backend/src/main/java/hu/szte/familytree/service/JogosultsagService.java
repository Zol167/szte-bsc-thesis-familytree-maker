package hu.szte.familytree.service;

import org.springframework.data.neo4j.core.Neo4jClient;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.Map;

// Szerkesztési jogosultság: egy családfát (és a benne lévő személyeket, családokat, fotókat) csak a
// tulajdonosa módosíthatja. Bejelentkezés nincs (a szakdolgozat hatókörén kívül esik): a felület a
// kiválasztott felhasználó nevét az X-Felhasznalo fejlécben küldi, URL-kódolva, mert a HTTP fejléc csak
// Latin-1 karaktereket engedne (az "ő" és "ű" már nem férne bele).
@Service
public class JogosultsagService {

    public static final String FEJLEC = "X-Felhasznalo";

    private final Neo4jClient neo4jClient;

    public JogosultsagService(Neo4jClient neo4jClient) {
        this.neo4jClient = neo4jClient;
    }

    // A kérést küldő felhasználó (a dekódolt fejléc); ha nincs megadva, nem szerkeszthet
    public String felhasznalo(String fejlec) {
        String nev = fejlec == null ? null : URLDecoder.decode(fejlec, StandardCharsets.UTF_8).strip();
        if (nev == null || nev.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "A szerkesztéshez meg kell adni a felhasználót (" + FEJLEC + " fejléc)");
        }
        return nev;
    }

    // A fa szerkesztése: csak a tulajdonos
    public void faSzerkesztese(Long faId, String fejlec) {
        String tulajdonos = neo4jClient.query("MATCH (f:Csaladfa) WHERE id(f) = $id RETURN f.tulajdonos")
                .bind(faId).to("id")
                .fetchAs(String.class)
                .one()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Nincs ilyen családfa: " + faId));
        ellenorzes(tulajdonos, fejlec);
    }

    // Egy személy, család vagy fotó szerkesztése: a fája tulajdonosa. Eredmény: a fa azonosítója.
    public Long elemSzerkesztese(Long elemId, String elemNeve, String fejlec) {
        Map<String, Object> fa = neo4jClient.query("""
                        MATCH (f:Csaladfa)-[:TARTALMAZ]->(n) WHERE id(n) = $id
                        RETURN id(f) AS faId, f.tulajdonos AS tulajdonos""")
                .bind(elemId).to("id")
                .fetch()
                .one()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Nincs ilyen " + elemNeve + ": " + elemId));
        ellenorzes((String) fa.get("tulajdonos"), fejlec);
        return ((Number) fa.get("faId")).longValue();
    }

    private void ellenorzes(String tulajdonos, String fejlec) {
        if (!felhasznalo(fejlec).equals(tulajdonos)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Ezt a családfát csak a tulajdonosa (" + tulajdonos + ") szerkesztheti");
        }
    }
}
