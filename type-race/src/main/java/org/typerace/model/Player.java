package org.typerace.model;

public class Player {

    private final String id;
    private final String name;
    private int currentPosition;
    private int progress;

    public Player(String id, String name) {
        this.id = id;
        this.name = name;
        this.currentPosition = 0;
        this.progress = 0;
    }

    public String getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    public int getCurrentPosition() {
        return currentPosition;
    }

    public int getProgress() {
        return progress;
    }

    public void advancePosition(int newProgress) {
        this.currentPosition++;
        this.progress = newProgress;
    }
}