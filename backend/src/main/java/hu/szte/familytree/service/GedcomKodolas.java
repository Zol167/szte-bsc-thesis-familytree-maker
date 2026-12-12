package hu.szte.familytree.service;

import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.Charset;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

// A GEDCOM fájl karakterkészletének felismerése és a szöveg dekódolása, a régi és hiányos fájlokra is.
// Sorrend: bájtsorrend-jel (BOM) → jel nélküli UTF-16 → csak ASCII → érvényes UTF-8 (sok program UTF-8-at
// ír akkor is, ha mást deklarál) → a fejléc "1 CHAR" sora szerint (ANSEL, IBMPC, ANSI, ...).
final class GedcomKodolas {

    private GedcomKodolas() {
    }

    record Eredmeny(String szoveg, String karakterkeszlet) {
    }

    private static final Pattern CHAR_SOR = Pattern.compile("^\\s*1\\s+CHAR\\s+(\\S+)", Pattern.MULTILINE | Pattern.CASE_INSENSITIVE);
    private static final Pattern LANG_SOR = Pattern.compile("^\\s*1\\s+LANG\\s+(\\S+)", Pattern.MULTILINE | Pattern.CASE_INSENSITIVE);

    static Eredmeny dekodolas(byte[] b) {
        if (b.length >= 3 && (b[0] & 0xFF) == 0xEF && (b[1] & 0xFF) == 0xBB && (b[2] & 0xFF) == 0xBF) {
            return new Eredmeny(new String(b, 3, b.length - 3, StandardCharsets.UTF_8), "UTF-8");
        }
        if (b.length >= 2 && (b[0] & 0xFF) == 0xFE && (b[1] & 0xFF) == 0xFF) {
            return new Eredmeny(new String(b, 2, b.length - 2, StandardCharsets.UTF_16BE), "UTF-16BE");
        }
        if (b.length >= 2 && (b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xFE) {
            return new Eredmeny(new String(b, 2, b.length - 2, StandardCharsets.UTF_16LE), "UTF-16LE");
        }
        // jel nélküli UTF-16: a fájl a "0 HEAD" sorral kezdődik, így minden második bájt 0
        if (b.length >= 2 && b[0] == 0 && b[1] == '0') return new Eredmeny(new String(b, StandardCharsets.UTF_16BE), "UTF-16BE");
        if (b.length >= 2 && b[0] == '0' && b[1] == 0) return new Eredmeny(new String(b, StandardCharsets.UTF_16LE), "UTF-16LE");

        // az ASCII-kompatibilis kódolásoknál a fejléc ASCII, így Latin-1-ként is olvasható
        String fejlec = new String(b, 0, Math.min(b.length, 8192), StandardCharsets.ISO_8859_1);
        String deklaralt = elso(CHAR_SOR, fejlec);
        String nyelv = elso(LANG_SOR, fejlec);

        if (csakAscii(b)) {
            return new Eredmeny(new String(b, StandardCharsets.US_ASCII), deklaralt == null ? "ASCII" : deklaralt + " (ASCII tartalom)");
        }
        if (ervenyesUtf8(b)) {
            boolean eltero = deklaralt != null && !deklaralt.startsWith("UTF") && !deklaralt.equals("UNICODE");
            return new Eredmeny(new String(b, StandardCharsets.UTF_8), eltero ? "UTF-8 (deklarálva: " + deklaralt + ")" : "UTF-8");
        }
        String kodolas = deklaralt == null ? "" : deklaralt;
        return switch (kodolas) {
            case "ANSEL" -> new Eredmeny(AnselDekodolo.dekodolas(b), "ANSEL");
            case "IBMPC", "IBM-PC", "IBM437", "CP437" -> egybajtos(b, "IBM437", "IBMPC (CP437)");
            case "ANSI", "WINDOWS-1252", "CP1252", "ASCII" -> "HUNGARIAN".equals(nyelv)
                    ? egybajtos(b, "windows-1250", kodolas + " (Windows-1250, magyar)")
                    : egybajtos(b, "windows-1252", kodolas + " (Windows-1252)");
            case "WINDOWS-1250", "CP1250" -> egybajtos(b, "windows-1250", "Windows-1250");
            case "ISO-8859-2", "LATIN2" -> egybajtos(b, "ISO-8859-2", "ISO-8859-2");
            case "ISO-8859-1", "LATIN1" -> egybajtos(b, "ISO-8859-1", "ISO-8859-1");
            case "MACINTOSH", "MACROMAN" -> egybajtos(b, "x-MacRoman", "Mac Roman");
            // ismeretlen deklaráció: a leggyakoribb egybájtos kódolás, ami minden bájtot el tud olvasni
            default -> egybajtos(b, "windows-1252", (deklaralt == null ? "ismeretlen" : deklaralt) + " → Windows-1252");
        };
    }

    private static Eredmeny egybajtos(byte[] b, String nev, String felirat) {
        Charset cs;
        try {
            cs = Charset.forName(nev);
        } catch (IllegalArgumentException e) {
            cs = StandardCharsets.ISO_8859_1;
        }
        return new Eredmeny(new String(b, cs), felirat);
    }

    private static String elso(Pattern minta, String szoveg) {
        Matcher m = minta.matcher(szoveg);
        return m.find() ? m.group(1).toUpperCase(Locale.ROOT) : null;
    }

    private static boolean csakAscii(byte[] b) {
        for (byte x : b) if (x < 0) return false;
        return true;
    }

    static boolean ervenyesUtf8(byte[] b) {
        try {
            StandardCharsets.UTF_8.newDecoder()
                    .onMalformedInput(CodingErrorAction.REPORT)
                    .onUnmappableCharacter(CodingErrorAction.REPORT)
                    .decode(ByteBuffer.wrap(b));
            return true;
        } catch (CharacterCodingException e) {
            return false;
        }
    }
}
