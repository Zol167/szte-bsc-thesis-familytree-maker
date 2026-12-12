package hu.szte.familytree.controller;

import hu.szte.familytree.dto.CsaladfaGrafDto;
import hu.szte.familytree.dto.CsaladfaKeres;
import hu.szte.familytree.dto.CsaladfaOsszegzesDto;
import hu.szte.familytree.service.CsaladfaService;
import hu.szte.familytree.service.JogosultsagService;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;

@RestController
@RequestMapping("/api/csaladfak")
@CrossOrigin(origins = "*") // Engedélyezi, hogy a Vue.js (másik porton) hozzáférjen az adatokhoz
public class CsaladfaController {

    private final CsaladfaService csaladfaService;

    private final JogosultsagService jogosultsag;

    public CsaladfaController(CsaladfaService csaladfaService, JogosultsagService jogosultsag) {
        this.csaladfaService = csaladfaService;
        this.jogosultsag = jogosultsag;
    }

    // Üres családfa (JSON: {"nev": ...}); a tulajdonosa a kérést küldő felhasználó
    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public CsaladfaOsszegzesDto uresFa(@RequestBody CsaladfaKeres keres, @RequestHeader(value = JogosultsagService.FEJLEC, required = false) String felhasznalo) {
        return csaladfaService.uresFa(keres.nev(), jogosultsag.felhasznalo(felhasznalo));
    }

    @PatchMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void atnevezes(@PathVariable Long id, @RequestBody CsaladfaKeres keres, @RequestHeader(value = JogosultsagService.FEJLEC, required = false) String felhasznalo) {
        jogosultsag.faSzerkesztese(id, felhasznalo);
        csaladfaService.atnevezes(id, keres.nev());
    }

    // GEDCOM feltöltés: multipart/form-data, mezők: fajl, nev, tulajdonos.
    // A válasz egyezesDb mezője az importkor talált lehetséges egyezések száma más felhasználók fáival.
    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public CsaladfaOsszegzesDto importalas(@RequestParam("fajl") MultipartFile fajl,
                                           @RequestParam String nev,
                                           @RequestParam String tulajdonos) throws IOException {
        try (InputStream is = fajl.getInputStream()) {
            return csaladfaService.importalas(is, nev, tulajdonos);
        }
    }

    @GetMapping
    public List<CsaladfaOsszegzesDto> listazas() {
        return csaladfaService.osszegzesek();
    }

    // Lapos csomópont + él lista a frontend elrendező algoritmusa számára
    @GetMapping("/{id}/graf")
    public CsaladfaGrafDto graf(@PathVariable Long id) {
        return csaladfaService.graf(id);
    }

    @GetMapping("/{id}/export")
    public ResponseEntity<byte[]> export(@PathVariable Long id) {
        byte[] tartalom = csaladfaService.export(id).getBytes(StandardCharsets.UTF_8);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"csaladfa-" + id + ".ged\"")
                .contentType(new MediaType("text", "plain", StandardCharsets.UTF_8))
                .body(tartalom);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void torles(@PathVariable Long id, @RequestHeader(value = JogosultsagService.FEJLEC, required = false) String felhasznalo) {
        jogosultsag.faSzerkesztese(id, felhasznalo);
        csaladfaService.torles(id);
    }
}
