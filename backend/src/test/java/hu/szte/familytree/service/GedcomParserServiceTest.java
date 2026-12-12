package hu.szte.familytree.service;

import hu.szte.familytree.model.Csalad;
import hu.szte.familytree.model.GedcomAdatbazis;
import hu.szte.familytree.model.Szemely;
import org.junit.jupiter.api.Test;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class GedcomParserServiceTest {

    private final GedcomParserService parser = new GedcomParserService();

    private GedcomAdatbazis dummy() {
        InputStream is = getClass().getResourceAsStream("/dummy.ged");
        assertNotNull(is, "dummy.ged nem található a classpath-on");
        return parser.parseGedcom(is);
    }

    private GedcomAdatbazis szovegbol(String gedcom) {
        return parser.parseGedcom(new ByteArrayInputStream(gedcom.getBytes(StandardCharsets.UTF_8)));
    }

    @Test
    void dummyFajlSzemelyekEsCsaladok() {
        GedcomAdatbazis adat = dummy();
        assertEquals(3, adat.getSzemelyek().size());
        assertEquals(2, adat.getCsaladok().size());
    }

    @Test
    void nevVezeteknevPerjelekKozott() {
        Szemely robert = dummy().getSzemelyek().get("@I1@");
        assertEquals("Robert Eugene", robert.getKeresztnev());
        assertEquals("Williams", robert.getVezeteknev());
        assertEquals("M", robert.getNem());
        assertEquals("2 Oct 1822", robert.getSzuletesiDatum());
        assertEquals(1822, robert.getSzuletesiEv());
        assertEquals("14 Apr 1905", robert.getHalalozasiDatum());
    }

    @Test
    void bizonytalanDatumbolIsKinyeriAzEvet() {
        Szemely mary = dummy().getSzemelyek().get("@I2@");
        assertEquals("BEF 1828", mary.getSzuletesiDatum());
        assertEquals(1828, mary.getSzuletesiEv());
    }

    @Test
    void csaladHivatkozasokEsHazassagDatum() {
        GedcomAdatbazis adat = dummy();
        Csalad f1 = adat.getCsaladok().get("@F1@");
        assertEquals("@I1@", f1.getHusbId());
        assertEquals("@I2@", f1.getWifeId());
        assertEquals(List.of("@I3@"), f1.getChilIds());
        assertEquals("Dec 1859", f1.getHazassagDatum());

        Csalad f2 = adat.getCsaladok().get("@F2@");
        assertEquals("@I1@", f2.getHusbId());
        assertNull(f2.getWifeId());
    }

    @Test
    void masRekordokNemIrjakFelulAzElozoSzemelyt() {
        GedcomAdatbazis adat = szovegbol("""
                0 HEAD
                0 @I1@ INDI
                1 NAME Anna /Nagy/
                0 @R1@ REPO
                1 NAME Családi Levéltár
                0 @S1@ SOUR
                1 DATA
                2 DATE 1900
                0 TRLR
                """);
        Szemely anna = adat.getSzemelyek().get("@I1@");
        assertEquals("Anna", anna.getKeresztnev());
        assertEquals("Nagy", anna.getVezeteknev());
        assertNull(anna.getSzuletesiDatum());
    }

    @Test
    void magyarNevsorrendEsEkezetek() {
        GedcomAdatbazis adat = szovegbol("""
                0 @I1@ INDI
                1 NAME /Kovács/ János Ödön
                1 BIRT
                2 DATE 1901
                0 TRLR
                """);
        Szemely janos = adat.getSzemelyek().get("@I1@");
        assertEquals("János Ödön", janos.getKeresztnev());
        assertEquals("Kovács", janos.getVezeteknev());
        assertEquals(1901, janos.getSzuletesiEv());
    }

    @Test
    void utf8BomAFajlElejen() {
        GedcomAdatbazis adat = szovegbol("\uFEFF0 @I1@ INDI\n1 NAME Éva /Szabó/\n0 TRLR\n");
        assertEquals("Szabó", adat.getSzemelyek().get("@I1@").getVezeteknev());
    }

    @Test
    void duplikaltGyermekHivatkozasCsakEgyszer() {
        GedcomAdatbazis adat = szovegbol("""
                0 @I1@ INDI
                0 @F1@ FAM
                1 CHIL @I1@
                1 CHIL @I1@
                0 TRLR
                """);
        assertEquals(List.of("@I1@"), adat.getCsaladok().get("@F1@").getChilIds());
    }

    @Test
    void hibasSzintszamKivetelSorszammal() {
        GedcomParseException e = assertThrows(GedcomParseException.class, () -> szovegbol("""
                0 @I1@ INDI
                X NAME Hibás /Sor/
                """));
        assertEquals(2, e.getSorSzam());
    }

    @Test
    void evKinyerese() {
        assertEquals(1822, GedcomParserService.evKinyerese("2 Oct 1822"));
        assertEquals(1820, GedcomParserService.evKinyerese("FROM Jan 1820 TO DEC 1825"));
        assertEquals(987, GedcomParserService.evKinyerese("ABT 987"));
        assertNull(GedcomParserService.evKinyerese("unknown"));
        assertNull(GedcomParserService.evKinyerese(null));
    }

    // --- 7. sprint: valós, hiányos és aszimmetrikus fájlok ---

    @Test
    void aszimmetrikusKapcsolatok_csakASzemelyOldalanJelolve() {
        GedcomAdatbazis adat = szovegbol("""
                0 HEAD
                0 @I1@ INDI
                1 NAME Apa /Nagy/
                1 SEX M
                1 FAMS @F1@
                0 @I2@ INDI
                1 NAME Anya /Kis/
                1 SEX F
                1 FAMS @F1@
                0 @I3@ INDI
                1 NAME Gyerek /Nagy/
                1 FAMC @F1@
                0 @F1@ FAM
                1 MARR
                2 DATE 1900
                0 TRLR
                """);
        Csalad f1 = adat.getCsaladok().get("@F1@");
        assertEquals("@I1@", f1.getHusbId());
        assertEquals("@I2@", f1.getWifeId());
        assertEquals(List.of("@I3@"), f1.getChilIds());
        assertTrue(adat.getFigyelmeztetesek().get(0).startsWith("3 kapcsolat csak a személy rekordjában"));
    }

    @Test
    void famRekordNelkuliCsaladotLetrehoz() {
        GedcomAdatbazis adat = szovegbol("""
                0 HEAD
                0 @I1@ INDI
                1 NAME Szülő /Egy/
                1 FAMS @F9@
                0 @I2@ INDI
                1 NAME Gyerek /Egy/
                1 FAMC @F9@
                0 TRLR
                """);
        Csalad f9 = adat.getCsaladok().get("@F9@");
        assertNotNull(f9);
        assertEquals("@I1@", f9.getHusbId());
        assertEquals(List.of("@I2@"), f9.getChilIds());
        assertTrue(adat.getFigyelmeztetesek().stream().anyMatch(f -> f.contains("nem volt FAM rekordja") && f.contains("@F9@")));
    }

    @Test
    void nemLetezoSzemelyreMutatoHivatkozasFigyelmeztet() {
        GedcomAdatbazis adat = szovegbol("""
                0 HEAD
                0 @I1@ INDI
                1 NAME Egyetlen /Személy/
                0 @F1@ FAM
                1 HUSB @I1@
                1 WIFE @I404@
                1 CHIL @I405@
                0 TRLR
                """);
        assertTrue(adat.getFigyelmeztetesek().stream().anyMatch(f -> f.startsWith("2 hivatkozás nem létező személyre") && f.contains("@I404@")));
    }

    @Test
    void perjelNelkuliNevAGivnEsSurnAlrekordokbol() {
        GedcomAdatbazis adat = szovegbol("""
                0 HEAD
                0 @I1@ INDI
                1 NAME John Smith
                2 GIVN John
                2 SURN Smith
                0 @I2@ INDI
                1 NAME
                2 GIVN Csak
                2 SURN Alrekord
                0 TRLR
                """);
        assertEquals("John", adat.getSzemelyek().get("@I1@").getKeresztnev());
        assertEquals("Smith", adat.getSzemelyek().get("@I1@").getVezeteknev());
        assertEquals("Csak", adat.getSzemelyek().get("@I2@").getKeresztnev());
        assertEquals("Alrekord", adat.getSzemelyek().get("@I2@").getVezeteknev());
    }

    @Test
    void tobbSzokozTabulatorEsKisbetusNem() {
        GedcomAdatbazis adat = szovegbol("0 HEAD\n0 @I1@ INDI\n1  NAME\tAnna   /Nagy/\n1 SEX f\n0 TRLR\n");
        Szemely anna = adat.getSzemelyek().get("@I1@");
        assertEquals("Anna", anna.getKeresztnev());
        assertEquals("Nagy", anna.getVezeteknev());
        assertEquals("F", anna.getNem());
    }

    @Test
    void regiMacSorvegek() {
        GedcomAdatbazis adat = szovegbol("0 HEAD\r0 @I1@ INDI\r1 NAME Anna /Nagy/\r0 TRLR\r");
        assertEquals("Nagy", adat.getSzemelyek().get("@I1@").getVezeteknev());
    }

    @Test
    void utf16Fajl() {
        GedcomAdatbazis adat = parser.parseGedcom(new ByteArrayInputStream(
                "﻿0 HEAD\r\n1 CHAR UNICODE\r\n0 @I1@ INDI\r\n1 NAME Ödön /Kovács/\r\n0 TRLR\r\n".getBytes(StandardCharsets.UTF_16LE)));
        assertEquals("UTF-16LE", adat.getKarakterkeszlet());
        assertEquals("Ödön", adat.getSzemelyek().get("@I1@").getKeresztnev());
    }

    @Test
    void nemGedcomFajlErthetoHibaval() {
        GedcomParseException e = assertThrows(GedcomParseException.class, () -> szovegbol("Név;Születés\nKovács;1900\n"));
        assertTrue(e.getMessage().startsWith("A fájl nem GEDCOM formátumú"));
    }
}
