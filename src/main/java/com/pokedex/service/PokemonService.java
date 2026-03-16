package com.pokedex.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.pokedex.model.Encounter;
import com.pokedex.model.Pokemon;
import com.pokedex.model.PokemonDetail;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.http.client.reactive.ReactorClientHttpConnector;
import org.springframework.stereotype.Service;
import org.springframework.web.reactive.function.client.ExchangeStrategies;
import org.springframework.web.reactive.function.client.WebClient;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

@Service
public class PokemonService {

    private static final String API_BASE = "https://pokeapi.co/api/v2";

    private final WebClient webClient;

    public PokemonService(WebClient.Builder webClientBuilder) {
        // Increase buffer size to 16MB (PokéAPI responses can be large)
        ExchangeStrategies strategies = ExchangeStrategies.builder()
                .codecs(config -> config.defaultCodecs().maxInMemorySize(16 * 1024 * 1024))
                .build();

        this.webClient = webClientBuilder
                .baseUrl(API_BASE)
                .exchangeStrategies(strategies)
                .build();
    }

    /**
     * Fetch a batch of Pokemon (list view)
     */
    @Cacheable(value = "pokemonBatch", key = "#offset + '-' + #limit")
    public List<Pokemon> getPokemonBatch(int offset, int limit) {
        List<Pokemon> results = new ArrayList<>();

        for (int i = offset + 1; i <= Math.min(offset + limit, 1025); i++) {
            try {
                Pokemon pokemon = fetchPokemon(i);
                if (pokemon != null) {
                    results.add(pokemon);
                }
            } catch (Exception e) {
                // Skip failed Pokemon
            }
        }

        return results;
    }

    /**
     * Fetch a single Pokemon basic data
     */
    @Cacheable(value = "pokemon", key = "#id")
    public Pokemon fetchPokemon(int id) {
        JsonNode data = webClient.get()
                .uri("/pokemon/{id}", id)
                .retrieve()
                .bodyToMono(JsonNode.class)
                .block();

        if (data == null) return null;

        List<String> types = new ArrayList<>();
        data.get("types").forEach(t -> types.add(t.get("type").get("name").asText()));

        List<Pokemon.Stat> stats = new ArrayList<>();
        data.get("stats").forEach(s -> stats.add(new Pokemon.Stat(
                s.get("stat").get("name").asText(),
                s.get("base_stat").asInt()
        )));

        List<String> abilities = new ArrayList<>();
        data.get("abilities").forEach(a -> abilities.add(a.get("ability").get("name").asText()));

        // Sprite normal
        String sprite = null;
        JsonNode artwork = data.at("/sprites/other/official-artwork/front_default");
        if (!artwork.isMissingNode() && !artwork.isNull()) {
            sprite = artwork.asText();
        } else {
            sprite = data.at("/sprites/front_default").asText();
        }

        // Sprite shiny
        String spriteShiny = null;
        JsonNode artworkShiny = data.at("/sprites/other/official-artwork/front_shiny");
        if (!artworkShiny.isMissingNode() && !artworkShiny.isNull()) {
            spriteShiny = artworkShiny.asText();
        } else {
            JsonNode frontShiny = data.at("/sprites/front_shiny");
            if (!frontShiny.isMissingNode() && !frontShiny.isNull()) {
                spriteShiny = frontShiny.asText();
            }
        }

        return new Pokemon(
                data.get("id").asInt(),
                data.get("name").asText(),
                types,
                sprite,
                spriteShiny,
                data.get("height").asInt(),
                data.get("weight").asInt(),
                stats,
                abilities,
                data.get("species").get("url").asText()
        );
    }

    /**
     * Fetch full Pokemon detail with description, evolutions, and moves
     */
    @Cacheable(value = "pokemonDetail", key = "#id")
    public PokemonDetail getPokemonDetail(int id) {
        // Fetch raw Pokemon data for moves
        JsonNode rawData = webClient.get()
                .uri("/pokemon/{id}", id)
                .retrieve()
                .bodyToMono(JsonNode.class)
                .block();

        Pokemon pokemon = fetchPokemon(id);
        if (pokemon == null) return null;

        // Fetch species data for description
        String description = fetchDescription(pokemon.speciesUrl());
        List<PokemonDetail.Evolution> evolutions = fetchEvolutions(pokemon.speciesUrl());
        List<PokemonDetail.Move> moves = parseMoves(rawData);

        return new PokemonDetail(
                pokemon.id(),
                pokemon.name(),
                pokemon.types(),
                pokemon.sprite(),
                pokemon.spriteShiny(),
                pokemon.height(),
                pokemon.weight(),
                pokemon.stats(),
                pokemon.abilities(),
                description,
                evolutions,
                moves
        );
    }

    /**
     * Parse moves from raw Pokemon data
     */
    private List<PokemonDetail.Move> parseMoves(JsonNode data) {
        List<PokemonDetail.Move> moves = new ArrayList<>();
        if (data == null || data.get("moves") == null) return moves;

        for (JsonNode moveNode : data.get("moves")) {
            String moveName = moveNode.get("move").get("name").asText();

            for (JsonNode versionDetail : moveNode.get("version_group_details")) {
                String method = versionDetail.get("move_learn_method").get("name").asText();
                int level = versionDetail.get("level_learned_at").asInt();

                // Only keep the latest version group entry per method
                // Prioritize: level-up, machine (CT), tutor, egg
                if ("level-up".equals(method) || "machine".equals(method)
                        || "tutor".equals(method) || "egg".equals(method)) {
                    moves.add(new PokemonDetail.Move(moveName, method, level));
                    break; // Take only the first version group detail
                }
            }
        }

        // Sort: level-up by level, then machines, then others
        moves.sort(Comparator
                .comparing((PokemonDetail.Move m) -> switch (m.learnMethod()) {
                    case "level-up" -> 0;
                    case "machine" -> 1;
                    case "tutor" -> 2;
                    case "egg" -> 3;
                    default -> 4;
                })
                .thenComparingInt(PokemonDetail.Move::level)
                .thenComparing(PokemonDetail.Move::name)
        );

        return moves;
    }

    private String fetchDescription(String speciesUrl) {
        try {
            JsonNode species = webClient.get()
                    .uri(speciesUrl)
                    .retrieve()
                    .bodyToMono(JsonNode.class)
                    .block();

            if (species == null) return "Aucune description disponible.";

            // Try French first, then English
            JsonNode entries = species.get("flavor_text_entries");
            for (JsonNode entry : entries) {
                if ("fr".equals(entry.get("language").get("name").asText())) {
                    return entry.get("flavor_text").asText().replaceAll("[\\n\\f]", " ");
                }
            }
            for (JsonNode entry : entries) {
                if ("en".equals(entry.get("language").get("name").asText())) {
                    return entry.get("flavor_text").asText().replaceAll("[\\n\\f]", " ");
                }
            }
        } catch (Exception e) {
            // Ignore
        }
        return "Aucune description disponible.";
    }

    private List<PokemonDetail.Evolution> fetchEvolutions(String speciesUrl) {
        List<PokemonDetail.Evolution> evolutions = new ArrayList<>();
        try {
            JsonNode species = webClient.get()
                    .uri(speciesUrl)
                    .retrieve()
                    .bodyToMono(JsonNode.class)
                    .block();

            if (species == null || species.get("evolution_chain") == null) return evolutions;

            String evoUrl = species.get("evolution_chain").get("url").asText();

            JsonNode evoData = webClient.get()
                    .uri(evoUrl)
                    .retrieve()
                    .bodyToMono(JsonNode.class)
                    .block();

            if (evoData == null) return evolutions;

            parseEvoChain(evoData.get("chain"), evolutions);

        } catch (Exception e) {
            // Ignore
        }
        return evolutions;
    }

    private void parseEvoChain(JsonNode chain, List<PokemonDetail.Evolution> result) {
        String url = chain.get("species").get("url").asText();
        int id = extractIdFromUrl(url);
        String name = chain.get("species").get("name").asText();
        String sprite = "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/" + id + ".png";

        // Build evolution condition string
        String condition = "";
        JsonNode evolvesTo = chain.get("evolves_to");

        // For the CURRENT pokemon, we look at evolution_details from the chain itself
        JsonNode evoDetails = chain.get("evolution_details");
        if (evoDetails != null && evoDetails.isArray() && !evoDetails.isEmpty()) {
            condition = buildConditionString(evoDetails.get(0));
        }

        result.add(new PokemonDetail.Evolution(id, name, sprite, condition));

        if (evolvesTo != null && evolvesTo.isArray() && !evolvesTo.isEmpty()) {
            parseEvoChain(evolvesTo.get(0), result);
        }
    }

    /**
     * Build a human-readable condition string from evolution details
     */
    private String buildConditionString(JsonNode details) {
        List<String> conditions = new ArrayList<>();

        // Trigger type
        String trigger = details.has("trigger") && !details.get("trigger").isNull()
                ? details.get("trigger").get("name").asText() : "";

        // Level
        if (details.has("min_level") && !details.get("min_level").isNull()) {
            conditions.add("Niv. " + details.get("min_level").asInt());
        }

        // Item
        if (details.has("item") && !details.get("item").isNull()) {
            conditions.add(details.get("item").get("name").asText().replace("-", " "));
        }

        // Held item
        if (details.has("held_item") && !details.get("held_item").isNull()) {
            conditions.add("Objet: " + details.get("held_item").get("name").asText().replace("-", " "));
        }

        // Happiness
        if (details.has("min_happiness") && !details.get("min_happiness").isNull()) {
            conditions.add("Bonheur ≥ " + details.get("min_happiness").asInt());
        }

        // Time of day
        if (details.has("time_of_day") && !details.get("time_of_day").isNull()
                && !details.get("time_of_day").asText().isEmpty()) {
            String time = details.get("time_of_day").asText();
            conditions.add("day".equals(time) ? "Jour" : "Nuit");
        }

        // Known move
        if (details.has("known_move") && !details.get("known_move").isNull()) {
            conditions.add("Attaque: " + details.get("known_move").get("name").asText().replace("-", " "));
        }

        // Known move type
        if (details.has("known_move_type") && !details.get("known_move_type").isNull()) {
            conditions.add("Type attaque: " + details.get("known_move_type").get("name").asText());
        }

        // Location
        if (details.has("location") && !details.get("location").isNull()) {
            conditions.add("Lieu: " + details.get("location").get("name").asText().replace("-", " "));
        }

        // Trade
        if ("trade".equals(trigger) && conditions.isEmpty()) {
            conditions.add("Échange");
        }

        // Use item trigger
        if ("use-item".equals(trigger) && conditions.isEmpty()) {
            conditions.add("Objet spécial");
        }

        return String.join(", ", conditions);
    }

    /**
     * Fetch encounter locations for a Pokemon
     */
    @Cacheable(value = "encounters", key = "#id")
    public List<Encounter> getEncounters(int id) {
        try {
            JsonNode data = webClient.get()
                    .uri("/pokemon/{id}/encounters", id)
                    .retrieve()
                    .bodyToMono(JsonNode.class)
                    .block();

            if (data == null || !data.isArray()) return List.of();

            List<Encounter> encounters = new ArrayList<>();
            for (JsonNode loc : data) {
                String locationName = loc.get("location_area").get("name").asText()
                        .replace("-", " ");

                List<Encounter.VersionDetail> versions = new ArrayList<>();
                for (JsonNode vd : loc.get("version_details")) {
                    String version = vd.get("version").get("name").asText();
                    int chance = vd.get("max_chance").asInt();
                    versions.add(new Encounter.VersionDetail(version, chance));
                }

                encounters.add(new Encounter(locationName, versions));
            }
            return encounters;
        } catch (Exception e) {
            return List.of();
        }
    }

    private int extractIdFromUrl(String url) {
        String[] parts = url.split("/");
        for (int i = parts.length - 1; i >= 0; i--) {
            if (!parts[i].isEmpty()) {
                return Integer.parseInt(parts[i]);
            }
        }
        return 0;
    }
}
