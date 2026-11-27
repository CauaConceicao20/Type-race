package org.typerace.manager;

import io.grpc.Status;
import org.typerace.exception.PlayerAlreadyExistsException;
import org.typerace.model.GameRoom;
import org.typerace.model.Player;
import org.typerace.model.ProgressResult;

import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;

public class GameManager {

    private static final long DEFAULT_WAITING_TIMEOUT_SECONDS = 120;
    private static final long DEFAULT_INACTIVITY_TIMEOUT_SECONDS = 300;
    private static final long DEFAULT_FINISHED_RETENTION_SECONDS = 30;

    private final long waitingTimeoutSeconds = positiveProperty(
            "typerace.game.waitingTimeoutSeconds", DEFAULT_WAITING_TIMEOUT_SECONDS);
    private final long inactivityTimeoutSeconds = positiveProperty(
            "typerace.game.inactivityTimeoutSeconds", DEFAULT_INACTIVITY_TIMEOUT_SECONDS);
    private final long finishedRetentionSeconds = positiveProperty(
            "typerace.game.finishedRetentionSeconds", DEFAULT_FINISHED_RETENTION_SECONDS);

    private final Map<String, GameRoom> rooms = new ConcurrentHashMap<>();
    private final Map<String, GameRoom> playerRooms = new ConcurrentHashMap<>();
    private final Map<String, ScheduledFuture<?>> roomTimeouts = new ConcurrentHashMap<>();
    private final Map<String, Long> timeoutGenerations = new ConcurrentHashMap<>();
    private final ScheduledExecutorService scheduler = Executors.newSingleThreadScheduledExecutor(runnable -> {
        Thread thread = new Thread(runnable, "typerace-room-cleanup");
        thread.setDaemon(true);
        return thread;
    });

    public synchronized GameRoom joinGame(Player player) {
        validatePlayer(player);
        if (playerRooms.containsKey(player.getId())) {
            throw new PlayerAlreadyExistsException("O jogador já está associado a uma partida.");
        }

        for (GameRoom room : rooms.values()) {
            if (room.getGame().canAcceptPlayer()) {
                room.getGame().addPlayer(player);
                playerRooms.put(player.getId(), room);
                if (room.getGame().isStarted()) {
                    scheduleTimeout(room, inactivityTimeoutSeconds, TimeoutKind.INACTIVE);
                }
                return room;
            }
        }

        GameRoom room = createRoom();
        room.getGame().addPlayer(player);
        playerRooms.put(player.getId(), room);
        scheduleTimeout(room, waitingTimeoutSeconds, TimeoutKind.WAITING);
        return room;
    }

    public synchronized GameRoom createRoom() {
        String roomId = UUID.randomUUID().toString();
        GameRoom room = new GameRoom(roomId);
        rooms.put(roomId, room);
        return room;
    }

    public GameRoom getRoom(String roomId) { return rooms.get(roomId); }
    public GameRoom getPlayerRoom(String playerId) { return playerRooms.get(playerId); }
    public int getActiveRoomCount() { return rooms.size(); }

    /** Refreshes the applicable lifecycle timer after game activity. */
    public synchronized void recordActivity(GameRoom room) {
        if (!isCurrentRoom(room)) return;
        if (room.getGame().isFinished()) {
            retainFinishedRoom(room);
        } else if (room.getGame().isStarted()) {
            scheduleTimeout(room, inactivityTimeoutSeconds, TimeoutKind.INACTIVE);
        }
    }

    /** Applies input and rearms its timeout atomically against timeout expiry. */
    public synchronized ProgressResult submitCharacter(
            GameRoom room, String playerId, String typedCharacter) {
        if (!isCurrentRoom(room) || playerRooms.get(playerId) != room) {
            throw new IllegalStateException("Jogador não está associado a uma partida ativa.");
        }

        ProgressResult result = room.getGame().updatePlayerCharacter(playerId, typedCharacter);
        if (room.getGame().isFinished()) {
            scheduleTimeout(room, finishedRetentionSeconds, TimeoutKind.FINISHED);
        } else if (room.getGame().isStarted()) {
            scheduleTimeout(room, inactivityTimeoutSeconds, TimeoutKind.INACTIVE);
        }
        return result;
    }

    public synchronized void handleDisconnect(GameRoom room, String playerId) {
        if (!isCurrentRoom(room)) return;
        room.getGame().handlePlayerDisconnect(playerId);
        playerRooms.remove(playerId, room);

        if (room.getGame().isFinished()) {
            retainFinishedRoom(room);
        } else if (room.getGame().getPlayerCount() == 0) {
            removeRoomInternal(room);
        } else {
            scheduleTimeout(room, waitingTimeoutSeconds, TimeoutKind.WAITING);
        }
    }

    public synchronized void removeFinishedRoomIfUnused(GameRoom room) {
        if (isCurrentRoom(room) && room.getGame().isFinished()) {
            releasePlayerMappings(room);
            if (!room.hasActiveObservers()) {
                retainFinishedRoom(room);
            }
        }
    }

    private void expire(GameRoom expectedRoom, long generation, TimeoutKind kind) {
        synchronized (this) {
            String roomId = expectedRoom.getId();
            if (!isCurrentRoom(expectedRoom)
                    || !Long.valueOf(generation).equals(timeoutGenerations.get(roomId))) return;

            roomTimeouts.remove(roomId);
            timeoutGenerations.remove(roomId);

            if (kind == TimeoutKind.WAITING) {
                if (expectedRoom.getGame().isStarted() || expectedRoom.getGame().isFinished()) return;
                expectedRoom.closeObservers(Status.DEADLINE_EXCEEDED
                        .withDescription("A sala expirou enquanto aguardava outro jogador."));
                removeRoomInternal(expectedRoom);
                return;
            }

            if (kind == TimeoutKind.INACTIVE && expectedRoom.getGame().isStarted()
                    && !expectedRoom.getGame().isFinished()) {
                expectedRoom.getGame().finishForInactivity();
                expectedRoom.publishCurrentState();
            }

            if (expectedRoom.getGame().isFinished()) {
                expectedRoom.publishCurrentState();
                releasePlayerMappings(expectedRoom);
                if (expectedRoom.hasActiveObservers()) {
                    scheduleTimeout(expectedRoom, finishedRetentionSeconds, TimeoutKind.FINISHED);
                } else if (kind == TimeoutKind.FINISHED) {
                    removeRoomInternal(expectedRoom);
                } else {
                    retainFinishedRoom(expectedRoom);
                }
            }
        }
    }

    private void scheduleTimeout(GameRoom room, long delaySeconds, TimeoutKind kind) {
        cancelTimeout(room.getId());
        long generation = timeoutGenerations.getOrDefault(room.getId(), 0L) + 1;
        timeoutGenerations.put(room.getId(), generation);
        ScheduledFuture<?> future = scheduler.schedule(
                () -> expire(room, generation, kind), delaySeconds, TimeUnit.SECONDS);
        roomTimeouts.put(room.getId(), future);
    }

    private void cancelTimeout(String roomId) {
        ScheduledFuture<?> old = roomTimeouts.remove(roomId);
        if (old != null) old.cancel(false);
        timeoutGenerations.merge(roomId, 1L, Long::sum);
    }

    private boolean isCurrentRoom(GameRoom room) {
        return room != null && rooms.get(room.getId()) == room;
    }

    private void removeRoomInternal(GameRoom room) {
        cancelTimeout(room.getId());
        releasePlayerMappings(room);
        rooms.remove(room.getId(), room);
        timeoutGenerations.remove(room.getId());
        System.out.println("Sala " + room.getId() + " removida do gerenciador.");
    }

    private void retainFinishedRoom(GameRoom room) {
        if (!isCurrentRoom(room) || !room.getGame().isFinished()) return;
        releasePlayerMappings(room);
        scheduleTimeout(room, finishedRetentionSeconds, TimeoutKind.FINISHED);
        System.out.println("Sala " + room.getId() + " retida por "
                + finishedRetentionSeconds + " segundos após o término.");
    }

    private void releasePlayerMappings(GameRoom room) {
        Player player1 = room.getGame().getPlayer1();
        Player player2 = room.getGame().getPlayer2();
        if (player1 != null) playerRooms.remove(player1.getId(), room);
        if (player2 != null) playerRooms.remove(player2.getId(), room);
    }

    private static void validatePlayer(Player player) {
        if (player == null) throw new IllegalArgumentException("Jogador inválido.");
        if (player.getId() == null || player.getId().isBlank()) {
            throw new IllegalArgumentException("ID do jogador não pode ser vazio.");
        }
        if (player.getName() == null || player.getName().isBlank()) {
            throw new IllegalArgumentException("Nome do jogador não pode ser vazio.");
        }
    }

    private static long positiveProperty(String key, long defaultValue) {
        String configured = System.getProperty(key);
        if (configured == null) return defaultValue;
        try {
            long value = Long.parseLong(configured);
            return value > 0 ? value : defaultValue;
        } catch (NumberFormatException ignored) {
            return defaultValue;
        }
    }

    private enum TimeoutKind { WAITING, INACTIVE, FINISHED }
}
