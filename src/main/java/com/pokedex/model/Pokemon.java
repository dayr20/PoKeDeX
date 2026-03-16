package com.pokedex.model;

import java.util.List;

public record Pokemon(
        int id,
        String name,
        List<String> types,
        String sprite,
        String spriteShiny,
        int height,
        int weight,
        List<Stat> stats,
        List<String> abilities,
        String speciesUrl
) {
    public record Stat(String name, int value) {}
}
