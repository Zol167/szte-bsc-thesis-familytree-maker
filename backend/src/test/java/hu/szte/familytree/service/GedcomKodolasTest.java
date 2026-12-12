package hu.szte.familytree.service;

import org.junit.jupiter.api.Test;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;

import static org.junit.jupiter.api.Assertions.*;

class GedcomKodolasTest {

    // szöveg és nyers bájtok összefűzése (a nem ASCII bájtokat pontosan így írja a régi program)
    private static byte[] bajtok(Object... reszek) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        for (Object r : reszek) {
            if (r instanceof String s) out.writeBytes(s.getBytes(StandardCharsets.US_ASCII));
            else out.write((Integer) r);
        }
        return out.toByteArray();
    }

    @Test
    void utf16KisVegu_bajtsorrendJellel() {
        byte[] b = "\uFEFF0 HEAD\n1 CHAR UNICODE\n0 @I1@ INDI\n1 NAME Ödön /Kovács/\n".getBytes(StandardCharsets.UTF_16LE);
        GedcomKodolas.Eredmeny e = GedcomKodolas.dekodolas(b);
        assertEquals("UTF-16LE", e.karakterkeszlet());
        assertTrue(e.szoveg().startsWith("0 HEAD"));
        assertTrue(e.szoveg().contains("Ödön /Kovács/"));
    }

    @Test
    void utf16NagyVegu_jelNelkul() {
        byte[] b = "0 HEAD\n1 NAME Ödön /Kovács/\n".getBytes(StandardCharsets.UTF_16BE);
        GedcomKodolas.Eredmeny e = GedcomKodolas.dekodolas(b);
        assertEquals("UTF-16BE", e.karakterkeszlet());
        assertTrue(e.szoveg().contains("Ödön /Kovács/"));
    }

    @Test
    void utf8BajtsorrendJellel() {
        byte[] b = "\uFEFF0 HEAD\n1 NAME Ödön\n".getBytes(StandardCharsets.UTF_8);
        GedcomKodolas.Eredmeny e = GedcomKodolas.dekodolas(b);
        assertEquals("UTF-8", e.karakterkeszlet());
        assertTrue(e.szoveg().startsWith("0 HEAD"));
    }

    @Test
    void ansel_azEkezetABetuElottAll() {
        // 0xE2 éles ékezet, 0xEE kettős éles ékezet, 0xE8 umlaut, 0xA1 Ł, 0xCF ß
        byte[] b = bajtok("0 HEAD\n1 CHAR ANSEL\n1 NAME Kov", 0xE2, "acs ", 0xEE, "Odon ", 0xE8, "uber ",
                0xA1, "odz Stra", 0xCF, "e\n");
        GedcomKodolas.Eredmeny e = GedcomKodolas.dekodolas(b);
        assertEquals("ANSEL", e.karakterkeszlet());
        assertTrue(e.szoveg().contains("Kovács Ődon über Łodz Straße"), e.szoveg());
    }

    @Test
    void ibmpc_dosKodlap() {
        byte[] b = bajtok("0 HEAD\n1 CHAR IBMPC\n1 NAME Ren", 0x82, " /M", 0x81, "ller/\n");
        GedcomKodolas.Eredmeny e = GedcomKodolas.dekodolas(b);
        assertTrue(e.szoveg().contains("René /Müller/"), e.szoveg());
    }

    @Test
    void ansi_magyarNyelvnelKozepEuropaiKodlap() {
        // 0xF5 a Windows-1250-ben ő, a Windows-1252-ben õ
        byte[] magyar = bajtok("0 HEAD\n1 CHAR ANSI\n1 LANG Hungarian\n1 NAME ", 0xF5, "z\n");
        byte[] nyugati = bajtok("0 HEAD\n1 CHAR ANSI\n1 NAME ", 0xE9, "va\n");
        assertTrue(GedcomKodolas.dekodolas(magyar).szoveg().contains("őz"));
        assertTrue(GedcomKodolas.dekodolas(nyugati).szoveg().contains("éva"));
    }

    @Test
    void aValodiUtf8ElsobbsegetKapATevesDeklaracioval_szemben() {
        byte[] b = "0 HEAD\n1 CHAR ANSEL\n1 NAME Ödön\n".getBytes(StandardCharsets.UTF_8);
        GedcomKodolas.Eredmeny e = GedcomKodolas.dekodolas(b);
        assertEquals("UTF-8 (deklarálva: ANSEL)", e.karakterkeszlet());
        assertTrue(e.szoveg().contains("Ödön"));
    }

    @Test
    void csakAsciiTartalom() {
        assertEquals("ANSEL (ASCII tartalom)",
                GedcomKodolas.dekodolas("0 HEAD\n1 CHAR ANSEL\n".getBytes(StandardCharsets.US_ASCII)).karakterkeszlet());
    }
}
