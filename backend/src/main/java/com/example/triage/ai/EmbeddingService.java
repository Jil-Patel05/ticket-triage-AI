package com.example.triage.ai;

public interface EmbeddingService {
    String modelName();
    float[] embedDocument(String title, String description);
    float[] embedQuery(String query);
}
