package com.example.triage.ai;

import org.springframework.ai.embedding.EmbeddingModel;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
class OllamaEmbeddingService implements EmbeddingService {
    private static final int MAX_CHARACTERS = 2000;
    private static final int DIMENSIONS = 768;

    private final EmbeddingModel model;
    private final String modelName;

    OllamaEmbeddingService(EmbeddingModel model, @Value("${spring.ai.ollama.embedding.options.model}") String modelName) {
        this.model = model;
        this.modelName = modelName;
    }

    @Override
    public String modelName() {
        return modelName;
    }

    @Override
    public float[] embedDocument(String title, String description) {
        return embed("search_document: ", title + "\n" + description);
    }

    @Override
    public float[] embedQuery(String query) {
        return embed("search_query: ", query);
    }

    private float[] embed(String prefix, String text) {
        int length = Math.min(MAX_CHARACTERS, text.codePointCount(0, text.length()));
        String input = text.substring(0, text.offsetByCodePoints(0, length));
        float[] vector = model.embed(modelName.split(":", 2)[0].equals("nomic-embed-text") ? prefix + input : input);
        if (vector.length != DIMENSIONS) {
            throw new IllegalStateException("Embedding model must return " + DIMENSIONS + " dimensions");
        }
        boolean nonzero = false;
        for (float value : vector) {
            if (!Float.isFinite(value)) throw new IllegalStateException("Embedding contains a non-finite value");
            nonzero |= value != 0;
        }
        if (!nonzero) throw new IllegalStateException("Embedding is empty");
        return vector;
    }
}
