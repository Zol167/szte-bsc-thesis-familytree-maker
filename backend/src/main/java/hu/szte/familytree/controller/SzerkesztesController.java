package hu.szte.familytree.controller;

import hu.szte.familytree.dto.CsaladDto;
import hu.szte.familytree.dto.CsaladKeres;
import hu.szte.familytree.dto.SzemelyDto;
import hu.szte.familytree.dto.SzemelyKeres;
import hu.szte.familytree.service.JogosultsagService;
import hu.szte.familytree.service.SzerkesztesService;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

// A családfa kézi szerkesztése (CRUD): személyek és családok. Olvasni bárki olvashat, módosítani csak a
// fa tulajdonosa (X-Felhasznalo fejléc, lásd JogosultsagService).
@RestController
@RequestMapping("/api")
@CrossOrigin(origins = "*")
public class SzerkesztesController {

    private final SzerkesztesService szerkesztes;
    private final JogosultsagService jogosultsag;

    public SzerkesztesController(SzerkesztesService szerkesztes, JogosultsagService jogosultsag) {
        this.szerkesztes = szerkesztes;
        this.jogosultsag = jogosultsag;
    }

    // --- személyek ---

    @PostMapping("/csaladfak/{faId}/szemelyek")
    @ResponseStatus(HttpStatus.CREATED)
    public SzemelyDto szemelyLetrehozasa(@PathVariable Long faId, @RequestBody SzemelyKeres keres,
                                         @RequestHeader(value = JogosultsagService.FEJLEC, required = false) String felhasznalo) {
        jogosultsag.faSzerkesztese(faId, felhasznalo);
        return szerkesztes.szemelyLetrehozasa(faId, keres);
    }

    @GetMapping("/szemelyek/{id}")
    public SzemelyDto szemely(@PathVariable Long id) {
        return szerkesztes.szemely(id);
    }

    @PutMapping("/szemelyek/{id}")
    public SzemelyDto szemelyModositasa(@PathVariable Long id, @RequestBody SzemelyKeres keres,
                                        @RequestHeader(value = JogosultsagService.FEJLEC, required = false) String felhasznalo) {
        jogosultsag.elemSzerkesztese(id, "személy", felhasznalo);
        return szerkesztes.szemelyModositasa(id, keres);
    }

    @DeleteMapping("/szemelyek/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void szemelyTorlese(@PathVariable Long id,
                               @RequestHeader(value = JogosultsagService.FEJLEC, required = false) String felhasznalo) {
        jogosultsag.elemSzerkesztese(id, "személy", felhasznalo);
        szerkesztes.szemelyTorlese(id);
    }

    // --- családok (rokoni kapcsolatok) ---

    @PostMapping("/csaladfak/{faId}/csaladok")
    @ResponseStatus(HttpStatus.CREATED)
    public CsaladDto csaladLetrehozasa(@PathVariable Long faId, @RequestBody CsaladKeres keres,
                                       @RequestHeader(value = JogosultsagService.FEJLEC, required = false) String felhasznalo) {
        jogosultsag.faSzerkesztese(faId, felhasznalo);
        return szerkesztes.csaladLetrehozasa(faId, keres);
    }

    @GetMapping("/csaladok/{id}")
    public CsaladDto csalad(@PathVariable Long id) {
        return szerkesztes.csalad(id);
    }

    @PutMapping("/csaladok/{id}")
    public CsaladDto csaladModositasa(@PathVariable Long id, @RequestBody CsaladKeres keres,
                                      @RequestHeader(value = JogosultsagService.FEJLEC, required = false) String felhasznalo) {
        Long faId = jogosultsag.elemSzerkesztese(id, "család", felhasznalo);
        return szerkesztes.csaladModositasa(id, faId, keres);
    }

    @DeleteMapping("/csaladok/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void csaladTorlese(@PathVariable Long id,
                              @RequestHeader(value = JogosultsagService.FEJLEC, required = false) String felhasznalo) {
        jogosultsag.elemSzerkesztese(id, "család", felhasznalo);
        szerkesztes.csaladTorlese(id);
    }
}
