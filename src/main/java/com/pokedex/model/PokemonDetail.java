package com.pokedex.model;

import java.util.List;

public record PokemonDetail(
        int id,
        String name,
        List<String> types,
        String sprite,
        String spriteShiny,
        int height,
        int weight,
        List<Pokemon.Stat> stats,
        List<String> abilities,
        String description,
        List<Evolution> evolutions,
        List<Move> moves
) {
    public record Evolution(int id, String name, String sprite, String condition) {}

    public record Move(String name, String learnMethod, int level) {}
}
