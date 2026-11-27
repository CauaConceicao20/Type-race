package org.typerace.model;

public record ProgressResult(
        boolean correct,
        String expectedCharacter,
        int progress,
        boolean finished
) {
}