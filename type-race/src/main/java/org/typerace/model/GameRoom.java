package org.typerace.model;

import com.typerace.grpc.GameUpdate;
import io.grpc.Status;
import io.grpc.stub.StreamObserver;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/** A room owns its streams so updates are delivered in one ordered sequence. */
public class GameRoom {

    private final String id;
    private final Game game;
    private final Map<String, ObserverSession> observers = new ConcurrentHashMap<>();

    /* Serializes initial snapshots, updates and terminal events within this room. */
    private final Object deliveryLock = new Object();

    public GameRoom(String id) {
        this.id = id;
        this.game = new Game();
    }

    public String getId() { return id; }
    public Game getGame() { return game; }

    public boolean registerObserver(String playerId, StreamObserver<GameUpdate> observer) {
        synchronized (deliveryLock) {
            ObserverSession session = new ObserverSession(observer);
            if (observers.putIfAbsent(playerId, session) != null) {
                return false;
            }
            GameUpdate snapshot = game.getGameUpdate(id);
            session.send(snapshot);
            if (snapshot.getFinished()) {
                session.complete();
                observers.remove(playerId, session);
            }
            return true;
        }
    }

    public boolean removeObserver(String playerId, StreamObserver<GameUpdate> observer) {
        synchronized (deliveryLock) {
            ObserverSession session = observers.get(playerId);
            return session != null && session.observer == observer
                    && observers.remove(playerId, session);
        }
    }

    /** Sends one snapshot to every stream and closes them after the terminal snapshot. */
    public GameUpdate publishCurrentState() {
        synchronized (deliveryLock) {
            GameUpdate update = game.getGameUpdate(id);
            observers.forEach((playerId, session) -> {
                if (session.send(update) && update.getFinished()) {
                    session.complete();
                    observers.remove(playerId, session);
                }
            });
            return update;
        }
    }

    /** Closes streams with a status, used when a waiting room expires. */
    public void closeObservers(Status status) {
        synchronized (deliveryLock) {
            observers.forEach((playerId, session) -> {
                session.fail(status);
                observers.remove(playerId, session);
            });
        }
    }

    public boolean hasActiveObservers() {
        return observers.values().stream().anyMatch(ObserverSession::isOpen);
    }

    private static final class ObserverSession {
        private final StreamObserver<GameUpdate> observer;
        private GameUpdate lastUpdate;
        private boolean closed;

        private ObserverSession(StreamObserver<GameUpdate> observer) {
            this.observer = observer;
        }

        private synchronized boolean send(GameUpdate update) {
            if (closed || update.equals(lastUpdate)) return !closed;
            try {
                observer.onNext(update);
                lastUpdate = update;
                return true;
            } catch (RuntimeException exception) {
                closed = true;
                return false;
            }
        }

        private synchronized void complete() {
            if (closed) return;
            closed = true;
            try { observer.onCompleted(); } catch (RuntimeException ignored) { }
        }

        private synchronized boolean isOpen() { return !closed; }

        private synchronized void fail(Status status) {
            if (closed) return;
            closed = true;
            try { observer.onError(status.asRuntimeException()); }
            catch (RuntimeException ignored) { }
        }
    }
}
