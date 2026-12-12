package hu.szte.familytree.integracio;

import com.jayway.jsonpath.JsonPath;
import hu.szte.familytree.model.GedcomAdatbazis;
import hu.szte.familytree.service.GedcomParserService;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// A családfa kézi szerkesztése (CRUD) és a tulajdonosi jogosultság (7. sprint)
class SzerkesztesIT extends Neo4jIntegracioTeszt {

    private static final String FELHASZNALO = "X-Felhasznalo";

    private static String torzs(ResultActions r) throws Exception {
        return r.andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
    }

    private ResultActions kuld(org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder keres,
                               String felhasznalo, String json) throws Exception {
        if (felhasznalo != null) keres.header(FELHASZNALO, felhasznalo);
        return mockMvc.perform(keres.contentType(MediaType.APPLICATION_JSON).content(json));
    }

    private long uresFa(String nev, String tulajdonos) throws Exception {
        return szam(torzs(kuld(post("/api/csaladfak"), tulajdonos, "{\"nev\": \"%s\"}".formatted(nev))
                .andExpect(status().isCreated())), "$.id");
    }

    private long ujSzemely(long faId, String tulajdonos, String vezeteknev, String keresztnev, String szuletes) throws Exception {
        String json = """
                {"vezeteknev": "%s", "keresztnev": "%s", "nem": "M", "szuletesiDatum": "%s"}""".formatted(vezeteknev, keresztnev, szuletes);
        return szam(torzs(kuld(post("/api/csaladfak/{faId}/szemelyek", faId), tulajdonos, json).andExpect(status().isCreated())), "$.id");
    }

    private ResultActions csalad(long faId, String tulajdonos, List<Long> szulok, List<Long> gyermekek) throws Exception {
        return kuld(post("/api/csaladfak/{faId}/csaladok", faId), tulajdonos,
                "{\"szuloIdk\": %s, \"gyermekIdk\": %s, \"hazassagDatum\": \"1866\"}".formatted(szulok, gyermekek));
    }

    @Test
    void uresFaLetrehozasaAtnevezeseJogosultsaggal() throws Exception {
        String valasz = torzs(kuld(post("/api/csaladfak"), "anna", "{\"nev\": \"Saját fa\"}").andExpect(status().isCreated()));
        long faId = szam(valasz, "$.id");
        assertEquals("anna", JsonPath.read(valasz, "$.tulajdonos"));
        assertEquals(0, szam(valasz, "$.szemelyDb"));

        kuld(patch("/api/csaladfak/{id}", faId), "anna", "{\"nev\": \"Átnevezett fa\"}").andExpect(status().isNoContent());
        List<String> nevek = JsonPath.read(lekeres("/api/csaladfak"), "$[*].nev");
        assertEquals(List.of("Átnevezett fa"), nevek);

        kuld(patch("/api/csaladfak/{id}", faId), "bela", "{\"nev\": \"Béla fája\"}")
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.hiba").value("Ezt a családfát csak a tulajdonosa (anna) szerkesztheti"));
        kuld(post("/api/csaladfak"), null, "{\"nev\": \"Fejléc nélkül\"}").andExpect(status().isForbidden());
        kuld(post("/api/csaladfak"), "anna", "{\"nev\": \"  \"}").andExpect(status().isBadRequest());
    }

    @Test
    void ekezetesFelhasznalonevURLKodolvaIsMukodik() throws Exception {
        String odon = "%C3%96d%C3%B6n"; // "Ödön" – az "ö" a fejlécben csak URL-kódolva utazhat
        long faId = uresFa("Ödön fája", odon);
        assertEquals("Ödön", JsonPath.read(lekeres("/api/csaladfak"), "$[0].tulajdonos"));
        kuld(patch("/api/csaladfak/{id}", faId), odon, "{\"nev\": \"Új név\"}").andExpect(status().isNoContent());
    }

    @Test
    void szemelyLetrehozasaModositasaTorlese() throws Exception {
        long faId = uresFa("Teszt", "anna");
        String letrehozott = torzs(kuld(post("/api/csaladfak/{faId}/szemelyek", faId), "anna", """
                {"vezeteknev": " Kovács ", "keresztnev": "István", "nem": "m", "szuletesiDatum": "12 MAR 1842"}""")
                .andExpect(status().isCreated()));
        long id = szam(letrehozott, "$.id");
        assertEquals("@I1@", JsonPath.read(letrehozott, "$.gedcomId"));
        assertEquals("Kovács", JsonPath.read(letrehozott, "$.vezeteknev"));
        assertEquals("M", JsonPath.read(letrehozott, "$.nem"));
        assertEquals(1842, szam(letrehozott, "$.szuletesiEv"));
        assertEquals("@I2@", JsonPath.read(lekeres("/api/szemelyek/{id}", ujSzemely(faId, "anna", "Szabó", "Erzsébet", "1846")), "$.gedcomId"));

        String modositott = torzs(kuld(put("/api/szemelyek/{id}", id), "anna", """
                {"vezeteknev": "Kovács", "keresztnev": "István", "nem": "M", "szuletesiDatum": "ABT 1843", "halalozasiDatum": "1910"}""")
                .andExpect(status().isOk()));
        assertEquals(1843, szam(modositott, "$.szuletesiEv"));
        assertEquals("1910", JsonPath.read(modositott, "$.halalozasiDatum"));
        String kulcs = neo4jClient.query("MATCH (sz:Szemely) WHERE id(sz) = $id RETURN sz.egyezesKulcs")
                .bind(id).to("id").fetchAs(String.class).one().orElseThrow();
        assertEquals("kovács|istván|1843", kulcs);

        kuld(put("/api/szemelyek/{id}", id), "anna", "{\"vezeteknev\": \"\", \"keresztnev\": \" \"}").andExpect(status().isBadRequest());
        kuld(put("/api/szemelyek/{id}", id), "anna", "{\"vezeteknev\": \"Kovács\", \"nem\": \"X\"}").andExpect(status().isBadRequest());
        kuld(put("/api/szemelyek/{id}", id), "bela", "{\"vezeteknev\": \"Hamis\"}").andExpect(status().isForbidden());

        mockMvc.perform(delete("/api/szemelyek/{id}", id).header(FELHASZNALO, "anna")).andExpect(status().isNoContent());
        mockMvc.perform(get("/api/szemelyek/{id}", id)).andExpect(status().isNotFound());
    }

    @Test
    void csaladLetrehozasaModositasaEsAkiuruloCsaladTorlese() throws Exception {
        long faId = uresFa("Teszt", "anna");
        long apa = ujSzemely(faId, "anna", "Kovács", "István", "1842");
        long anya = ujSzemely(faId, "anna", "Szabó", "Erzsébet", "1846");
        long gyerek1 = ujSzemely(faId, "anna", "Kovács", "János", "1868");
        long gyerek2 = ujSzemely(faId, "anna", "Kovács", "Anna", "1871");

        String cs = torzs(csalad(faId, "anna", List.of(apa, anya), List.of(gyerek1)).andExpect(status().isCreated()));
        long csId = szam(cs, "$.id");
        assertEquals("@F1@", JsonPath.read(cs, "$.gedcomId"));
        assertEquals("1866", JsonPath.read(cs, "$.hazassagDatum"));

        // új gyermek a családban
        String modositott = torzs(kuld(put("/api/csaladok/{id}", csId), "anna",
                "{\"szuloIdk\": [%d, %d], \"gyermekIdk\": [%d, %d], \"hazassagDatum\": \"1866\"}".formatted(apa, anya, gyerek1, gyerek2))
                .andExpect(status().isOk()));
        assertEquals(Set.of(gyerek1, gyerek2), szamok(modositott, "$.gyermekIdk[*]"));
        String graf = lekeres("/api/csaladfak/{id}/graf", faId);
        assertEquals(4, szam(graf, "$.szemelyek.length()"));
        assertEquals(Set.of(apa, anya), szamok(graf, "$.csaladok[0].szuloIdk[*]"));

        // a tagok törlésével: két tag még család (gyermektelen házaspár), egy tag már nem
        for (long id : new long[]{gyerek1, gyerek2}) {
            mockMvc.perform(delete("/api/szemelyek/{id}", id).header(FELHASZNALO, "anna")).andExpect(status().isNoContent());
        }
        assertEquals(1, darab("MATCH (cs:Csalad) RETURN count(cs)"));
        mockMvc.perform(delete("/api/szemelyek/{id}", anya).header(FELHASZNALO, "anna")).andExpect(status().isNoContent());
        assertEquals(0, darab("MATCH (cs:Csalad) RETURN count(cs)"));

        // család törlése közvetlenül
        long uj = szam(torzs(csalad(faId, "anna", List.of(apa), List.of(ujSzemely(faId, "anna", "Kovács", "Péter", "1874")))
                .andExpect(status().isCreated())), "$.id");
        mockMvc.perform(delete("/api/csaladok/{id}", uj).header(FELHASZNALO, "bela")).andExpect(status().isForbidden());
        mockMvc.perform(delete("/api/csaladok/{id}", uj).header(FELHASZNALO, "anna")).andExpect(status().isNoContent());
        assertEquals(0, darab("MATCH (cs:Csalad) RETURN count(cs)"));
    }

    @Test
    void ervenytelenCsaladokElutasitva() throws Exception {
        long faId = uresFa("Teszt", "anna");
        long a = ujSzemely(faId, "anna", "A", "A", "1900");
        long b = ujSzemely(faId, "anna", "B", "B", "1900");
        long c = ujSzemely(faId, "anna", "C", "C", "1900");
        long masikFa = uresFa("Másik", "anna");
        long idegen = ujSzemely(masikFa, "anna", "Idegen", "I", "1900");

        csalad(faId, "anna", List.of(a, b, c), List.of()).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.hiba").value("Egy családnak legfeljebb két szülője lehet"));
        csalad(faId, "anna", List.of(a), List.of(a, b)).andExpect(status().isBadRequest());
        csalad(faId, "anna", List.of(a), List.of()).andExpect(status().isBadRequest());
        csalad(faId, "anna", List.of(a), List.of(idegen)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.hiba").value("A családba csak ugyanennek a családfának a személyei kerülhetnek"));
        csalad(faId, "anna", List.of(a), List.of(999_999_999L)).andExpect(status().isBadRequest());
        csalad(faId, "bela", List.of(a), List.of(b)).andExpect(status().isForbidden());
        assertEquals(0, darab("MATCH (cs:Csalad) RETURN count(cs)"));
    }

    @Test
    void korkorosRokonsagotNemEngedEsVisszagorget() throws Exception {
        long faId = uresFa("Teszt", "anna");
        long nagyapa = ujSzemely(faId, "anna", "K", "Nagyapa", "1840");
        long apa = ujSzemely(faId, "anna", "K", "Apa", "1870");
        long unoka = ujSzemely(faId, "anna", "K", "Unoka", "1900");
        csalad(faId, "anna", List.of(nagyapa), List.of(apa)).andExpect(status().isCreated());
        long cs2 = szam(torzs(csalad(faId, "anna", List.of(apa), List.of(unoka)).andExpect(status().isCreated())), "$.id");

        // az unoka nem lehet a nagyapa szülője
        csalad(faId, "anna", List.of(unoka), List.of(nagyapa)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.hiba").value("Körkörös rokonság: a gyermek nem lehet a saját szülőjének az őse"));
        assertEquals(2, darab("MATCH (cs:Csalad) RETURN count(cs)"));

        // módosításnál sem: a nagyapa nem lehet az apa gyermeke; a hiba után a család változatlan
        kuld(put("/api/csaladok/{id}", cs2), "anna", "{\"szuloIdk\": [%d], \"gyermekIdk\": [%d, %d]}".formatted(apa, unoka, nagyapa))
                .andExpect(status().isBadRequest());
        assertEquals(Set.of(unoka), szamok(lekeres("/api/csaladok/{id}", cs2), "$.gyermekIdk[*]"));
    }

    @Test
    void aSzerkesztesFrissitiAzEgyezeseket() throws Exception {
        long annaFa = uresFa("Anna fája", "anna");
        ujSzemely(annaFa, "anna", "Kovács", "István", "1842");
        long belaFa = uresFa("Béla fája", "bela");
        long belaIstvan = ujSzemely(belaFa, "bela", "KOVÁCS", "István", "12 MAR 1842");
        assertEquals(1, szam(lekeres("/api/egyezesek?tulajdonos=anna"), "$.egyezesek.length()"));

        // más születési év: az egyezés megszűnik; visszaírva újra létrejön
        kuld(put("/api/szemelyek/{id}", belaIstvan), "bela", "{\"vezeteknev\": \"Kovács\", \"keresztnev\": \"István\", \"szuletesiDatum\": \"1843\"}")
                .andExpect(status().isOk());
        assertEquals(0, szam(lekeres("/api/egyezesek?tulajdonos=anna"), "$.egyezesek.length()"));
        kuld(put("/api/szemelyek/{id}", belaIstvan), "bela", "{\"vezeteknev\": \"Kovács\", \"keresztnev\": \"István\", \"szuletesiDatum\": \"1842\"}")
                .andExpect(status().isOk());
        assertEquals(1, szam(lekeres("/api/egyezesek?tulajdonos=bela"), "$.egyezesek.length()"));
    }

    @Test
    void aKezzelEpitettFaExportalhato() throws Exception {
        long faId = uresFa("Kézi fa", "anna");
        long apa = ujSzemely(faId, "anna", "Kovács", "István", "1842");
        long gyerek = ujSzemely(faId, "anna", "Kovács", "János", "1868");
        csalad(faId, "anna", List.of(apa), List.of(gyerek)).andExpect(status().isCreated());

        String ged = lekeres("/api/csaladfak/{id}/export", faId);
        GedcomAdatbazis adat = new GedcomParserService().parseGedcom(new ByteArrayInputStream(ged.getBytes(StandardCharsets.UTF_8)));
        assertEquals(2, adat.getSzemelyek().size());
        assertEquals(1, adat.getCsaladok().size());
        assertEquals("István", adat.getSzemelyek().get("@I1@").getKeresztnev());
        assertEquals(List.of("@I2@"), adat.getCsaladok().get("@F1@").getChilIds());
    }
}
