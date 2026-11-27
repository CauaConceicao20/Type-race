package org.typerace.service;

import com.typerace.grpc.GameServiceGrpc;
import com.typerace.grpc.GameUpdate;
import com.typerace.grpc.JoinGameRequest;
import com.typerace.grpc.JoinGameResponse;
import com.typerace.grpc.MessageRequest;
import com.typerace.grpc.MessageResponse;
import com.typerace.grpc.SendProgressRequest;
import com.typerace.grpc.SendProgressResponse;
import com.typerace.grpc.WatchGameRequest;
import io.grpc.Status;
import io.grpc.stub.ServerCallStreamObserver;
import io.grpc.stub.StreamObserver;
import java.util.concurrent.atomic.AtomicBoolean;
import org.typerace.exception.PlayerAlreadyExistsException;
import org.typerace.manager.GameManager;
import org.typerace.model.GameRoom;
import org.typerace.model.Player;
import org.typerace.model.ProgressResult;

public class GameServiceImpl extends GameServiceGrpc.GameServiceImplBase {

    private final GameManager gameManager = new GameManager();

    @Override
    public void sendMessage(MessageRequest request, StreamObserver<MessageResponse> responseObserver) {
        MessageResponse response = MessageResponse.newBuilder()
                .setResponse("Mensagem recebida pelo servidor!").build();
        responseObserver.onNext(response);
        responseObserver.onCompleted();
    }

    @Override
    public void joinGame(JoinGameRequest request, StreamObserver<JoinGameResponse> responseObserver) {
        Player player = new Player(request.getPlayerId(), request.getPlayerName());
        try {
            GameRoom room = gameManager.joinGame(player);
            JoinGameResponse response = JoinGameResponse.newBuilder()
                    .setPlayerId(player.getId())
                    .setPlayerName(player.getName())
                    .setWaitingForOpponent(!room.getGame().isStarted())
                    .setGameStarted(room.getGame().isStarted())
                    .setTextToType(room.getGame().getTextToType())
                    .setGameId(room.getId())
                    .build();
            responseObserver.onNext(response);
            responseObserver.onCompleted();
            room.publishCurrentState();
            gameManager.recordActivity(room);
            System.out.println(player.getName() + " entrou na sala " + room.getId());
        } catch (PlayerAlreadyExistsException exception) {
            fail(responseObserver, Status.ALREADY_EXISTS, exception.getMessage());
        } catch (IllegalArgumentException exception) {
            fail(responseObserver, Status.INVALID_ARGUMENT, exception.getMessage());
        } catch (IllegalStateException exception) {
            fail(responseObserver, Status.FAILED_PRECONDITION, exception.getMessage());
        }
    }

    @Override
    public void sendProgress(SendProgressRequest request,
                             StreamObserver<SendProgressResponse> responseObserver) {
        String playerId = request.getPlayerId();
        if (playerId.isBlank()) {
            fail(responseObserver, Status.INVALID_ARGUMENT, "ID do jogador não pode ser vazio.");
            return;
        }
        GameRoom room = gameManager.getPlayerRoom(playerId);
        if (room == null) {
            fail(responseObserver, Status.NOT_FOUND, "Jogador não está associado a uma sala.");
            return;
        }
        if (request.getGameId().isBlank()) {
            fail(responseObserver, Status.INVALID_ARGUMENT, "game_id não pode ser vazio.");
            return;
        }
        if (!room.getId().equals(request.getGameId())) {
            fail(responseObserver, Status.NOT_FOUND, "Sala não encontrada para esse jogador.");
            return;
        }
        if (!room.getGame().hasPlayer(playerId)) {
            fail(responseObserver, Status.PERMISSION_DENIED, "Jogador não pertence à sala.");
            return;
        }

        try {
            ProgressResult result = gameManager.submitCharacter(
                    room, playerId, request.getTypedCharacter());
            responseObserver.onNext(SendProgressResponse.newBuilder()
                    .setPlayerId(playerId)
                    .setProgress(result.progress())
                    .setCorrect(result.correct())
                    .setExpectedCharacter(result.expectedCharacter())
                    .build());
            responseObserver.onCompleted();
            if (result.correct()) room.publishCurrentState();
            if (room.getGame().isFinished()) {
                room.publishCurrentState();
                gameManager.removeFinishedRoomIfUnused(room);
            }
        } catch (IllegalArgumentException exception) {
            fail(responseObserver, Status.INVALID_ARGUMENT, exception.getMessage());
        } catch (IllegalStateException exception) {
            fail(responseObserver, Status.FAILED_PRECONDITION, exception.getMessage());
        }
    }

    @Override
    public void watchGame(WatchGameRequest request, StreamObserver<GameUpdate> responseObserver) {
        String playerId = request.getPlayerId();
        if (playerId.isBlank()) {
            fail(responseObserver, Status.INVALID_ARGUMENT, "ID do jogador não pode ser vazio.");
            return;
        }
        GameRoom room = gameManager.getPlayerRoom(playerId);
        if (room == null) {
            fail(responseObserver, Status.NOT_FOUND, "Jogador não está associado a uma sala.");
            return;
        }
        if (request.getGameId().isBlank()) {
            fail(responseObserver, Status.INVALID_ARGUMENT, "game_id não pode ser vazio.");
            return;
        }
        if (!room.getId().equals(request.getGameId())) {
            fail(responseObserver, Status.NOT_FOUND, "Sala não encontrada para esse jogador.");
            return;
        }
        if (!room.getGame().hasPlayer(playerId)) {
            fail(responseObserver, Status.PERMISSION_DENIED, "Jogador não pertence à sala.");
            return;
        }

        ServerCallStreamObserver<GameUpdate> serverObserver =
                (ServerCallStreamObserver<GameUpdate>) responseObserver;
        AtomicBoolean observerRegistered = new AtomicBoolean(false);
        AtomicBoolean cancellationBeforeRegistration = new AtomicBoolean(false);
        serverObserver.setOnCancelHandler(() -> {
            if (!observerRegistered.get()) {
                cancellationBeforeRegistration.set(true);
                if (!observerRegistered.get()) return;
            }
            handleStreamCancellation(room, playerId, responseObserver);
        });

        if (!room.registerObserver(playerId, responseObserver)) {
            fail(responseObserver, Status.ALREADY_EXISTS,
                    "O jogador já possui acompanhamento ativo.");
            return;
        }
        observerRegistered.set(true);
        gameManager.recordActivity(room);
        if (room.getGame().isFinished()) {
            gameManager.removeFinishedRoomIfUnused(room);
        }
        if (cancellationBeforeRegistration.get() || serverObserver.isCancelled()) {
            handleStreamCancellation(room, playerId, responseObserver);
        }
    }

    private void handleStreamCancellation(GameRoom room, String playerId,
                                          StreamObserver<GameUpdate> observer) {
        if (room.removeObserver(playerId, observer)) handlePlayerDeparture(room, playerId);
    }

    private void handlePlayerDeparture(GameRoom room, String playerId) {
        System.out.println("Jogador " + playerId + " desconectou da sala " + room.getId());
        gameManager.handleDisconnect(room, playerId);
        room.publishCurrentState();
        if (room.getGame().isFinished()) {
            gameManager.removeFinishedRoomIfUnused(room);
        } else {
            gameManager.recordActivity(room);
        }
    }

    private static void fail(StreamObserver<?> observer, Status status, String description) {
        observer.onError(status.withDescription(description).asRuntimeException());
    }
}
