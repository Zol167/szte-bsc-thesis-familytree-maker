package hu.szte.familytree.service;

import java.text.Normalizer;
import java.util.Map;

import static java.util.Map.entry;

// ANSEL (ANSI Z39.47, a régi GEDCOM fájlok szabványos karakterkészlete) dekódolása.
// Az ASCII rész változatlan; a 0xA1–0xCF tartomány önálló betűket és jeleket ad (pl. Ł, Ø, ß), a
// 0xE0–0xFE tartomány pedig kombinált ékezeteket. Ezek az ANSEL-ben a betű ELŐTT állnak, a Unicode-ban
// utána: ezért az ékezetet a következő betű után írjuk, majd NFC-vel egy karakterré vonjuk össze
// (pl. 0xEE + "o" → "o" + U+030B → "ő").
final class AnselDekodolo {

    private AnselDekodolo() {
    }

    // önálló (nem kombinált) karakterek; a 0xC7/0xC8 a MARC-21, a 0xBE/0xBF/0xCF a GEDCOM kiterjesztése
    private static final Map<Integer, Character> ONALLO = Map.ofEntries(
            entry(0xA1, 'Ł'), entry(0xA2, 'Ø'), entry(0xA3, 'Đ'), entry(0xA4, 'Þ'),
            entry(0xA5, 'Æ'), entry(0xA6, 'Œ'), entry(0xA7, 'ʹ'), entry(0xA8, '·'),
            entry(0xA9, '♭'), entry(0xAA, '®'), entry(0xAB, '±'), entry(0xAC, 'Ơ'),
            entry(0xAD, 'Ư'), entry(0xAE, 'ʼ'), entry(0xB0, 'ʻ'), entry(0xB1, 'ł'),
            entry(0xB2, 'ø'), entry(0xB3, 'đ'), entry(0xB4, 'þ'), entry(0xB5, 'æ'),
            entry(0xB6, 'œ'), entry(0xB7, 'ʺ'), entry(0xB8, 'ı'), entry(0xB9, '£'),
            entry(0xBA, 'ð'), entry(0xBC, 'ơ'), entry(0xBD, 'ư'), entry(0xBE, '□'),
            entry(0xBF, '■'), entry(0xC0, '°'), entry(0xC1, 'ℓ'), entry(0xC2, '℗'),
            entry(0xC3, '©'), entry(0xC4, '♯'), entry(0xC5, '¿'), entry(0xC6, '¡'),
            entry(0xC7, 'ß'), entry(0xC8, '€'), entry(0xCF, 'ß'));

    // kombinált ékezetek (a betű előtt állnak)
    private static final Map<Integer, Character> KOMBINALT = Map.ofEntries(
            entry(0xE0, '\u0309'), // horog
            entry(0xE1, '\u0300'), // tompa ékezet (grave)
            entry(0xE2, '\u0301'), // éles ékezet (acute): á, é
            entry(0xE3, '\u0302'), // kalap (circumflex)
            entry(0xE4, '\u0303'), // hullám (tilde)
            entry(0xE5, '\u0304'), // hosszúságjel (macron)
            entry(0xE6, '\u0306'), // breve
            entry(0xE7, '\u0307'), // pont fölül
            entry(0xE8, '\u0308'), // umlaut, trema: ö, ü
            entry(0xE9, '\u030C'), // hacsek (caron)
            entry(0xEA, '\u030A'), // karika (ring)
            entry(0xEB, '\uFE20'), // ligatúra bal fele
            entry(0xEC, '\uFE21'), // ligatúra jobb fele
            entry(0xED, '\u0315'), // vessző jobbra fölül
            entry(0xEE, '\u030B'), // kettős éles ékezet: ő, ű
            entry(0xEF, '\u0310'), // candrabindu
            entry(0xF0, '\u0327'), // cédille
            entry(0xF1, '\u0328'), // ogonek
            entry(0xF2, '\u0323'), // pont alul
            entry(0xF3, '\u0324'), // két pont alul
            entry(0xF4, '\u0325'), // karika alul
            entry(0xF5, '\u0333'), // kettős aláhúzás
            entry(0xF6, '\u0332'), // aláhúzás
            entry(0xF7, '\u0326'), // vessző alul
            entry(0xF8, '\u031C'), // jobb oldali cédille
            entry(0xF9, '\u032E'), // breve alul
            entry(0xFA, '\uFE22'), // kettős hullám bal fele
            entry(0xFB, '\uFE23'), // kettős hullám jobb fele
            entry(0xFE, '\u0313')); // vessző fölül

    static String dekodolas(byte[] bajtok) {
        StringBuilder eredmeny = new StringBuilder(bajtok.length);
        StringBuilder fuggoJelek = new StringBuilder(); // a következő betűre váró ékezetek
        for (byte b : bajtok) {
            int kod = b & 0xFF;
            Character jel = KOMBINALT.get(kod);
            if (jel != null) {
                fuggoJelek.append(jel);
                continue;
            }
            char betu = kod < 0x80 ? (char) kod : ONALLO.getOrDefault(kod, '\uFFFD');
            if (betu == '\n' || betu == '\r') {
                eredmeny.append(fuggoJelek); // sor végén nincs mihez kapcsolni: a sor végére kerül
                fuggoJelek.setLength(0);
                eredmeny.append(betu);
            } else {
                eredmeny.append(betu).append(fuggoJelek);
                fuggoJelek.setLength(0);
            }
        }
        eredmeny.append(fuggoJelek);
        return Normalizer.normalize(eredmeny, Normalizer.Form.NFC);
    }
}
