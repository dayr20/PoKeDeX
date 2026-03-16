package com.pokedex.controller;

import com.pokedex.model.Encounter;
import com.pokedex.model.Pokemon;
import com.pokedex.model.PokemonDetail;
import com.pokedex.service.PokemonService;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@Controller
public class PokemonController {

    private final PokemonService pokemonService;

    public PokemonController(PokemonService pokemonService) {
        this.pokemonService = pokemonService;
    }

    /**
     * Page principale - sert le template Thymeleaf
     */
    @GetMapping("/")
    public String index() {
        return "index";
    }

    /**
     * API - Récupérer un lot de Pokémon
     */
    @GetMapping("/api/pokemon")
    @ResponseBody
    public ResponseEntity<List<Pokemon>> getPokemonBatch(
            @RequestParam(defaultValue = "0") int offset,
            @RequestParam(defaultValue = "40") int limit) {
        List<Pokemon> pokemon = pokemonService.getPokemonBatch(offset, limit);
        return ResponseEntity.ok(pokemon);
    }

    /**
     * API - Récupérer le détail d'un Pokémon
     */
    @GetMapping("/api/pokemon/{id}")
    @ResponseBody
    public ResponseEntity<PokemonDetail> getPokemonDetail(@PathVariable int id) {
        PokemonDetail detail = pokemonService.getPokemonDetail(id);
        if (detail == null) {
            return ResponseEntity.notFound().build();
        }
        return ResponseEntity.ok(detail);
    }

    /**
     * API - Récupérer les localisations d'un Pokémon
     */
    @GetMapping("/api/pokemon/{id}/encounters")
    @ResponseBody
    public ResponseEntity<List<Encounter>> getEncounters(@PathVariable int id) {
        List<Encounter> encounters = pokemonService.getEncounters(id);
        return ResponseEntity.ok(encounters);
    }
}
