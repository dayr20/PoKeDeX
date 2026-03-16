package com.pokedex.model;

import java.util.List;

public record Encounter(
        String location,
        List<VersionDetail> versions
) {
    public record VersionDetail(String version, int maxChance) {}
}
