package org.typerace.client;

import com.typerace.grpc.GameServiceGrpc;
import com.typerace.grpc.GameUpdate;
import com.typerace.grpc.JoinGameRequest;
import com.typerace.grpc.JoinGameResponse;
import com.typerace.grpc.SendProgressRequest;
import com.typerace.grpc.SendProgressResponse;
import com.typerace.grpc.WatchGameRequest;

import io.grpc.ManagedChannel;
import io.grpc.ManagedChannelBuilder;
import io.grpc.StatusRuntimeException;
import io.grpc.stub.StreamObserver;

import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

public class GrpcClient {

    public static void main(String[] args) throws InterruptedException {

        if (args.length < 2) {
            printUsage();
            return;
        }

        String playerId = args[0];
        String playerName = args[1];
        boolean waitWithoutTyping = false;
        long disconnectAfterSeconds = -1;

        for (int index = 2; index < args.length; index++) {
            String option = args[index];
            if (option.equals("--wait")) {
                waitWithoutTyping = true;
            } else if (option.startsWith("--disconnect-after=")) {
                try {
                    disconnectAfterSeconds = Long.parseLong(
                            option.substring("--disconnect-after=".length()));
                    if (disconnectAfterSeconds < 0) {
                        throw new NumberFormatException("valor negativo");
                    }
                } catch (NumberFormatException exception) {
                    System.err.println("Tempo de desconexão inválido: " + option);
                    printUsage();
                    return;
                }
            } else {
                System.err.println("Opção desconhecida: " + option);
                printUsage();
                return;
            }
        }

        if (waitWithoutTyping && disconnectAfterSeconds >= 0) {
            System.err.println("Use --wait ou --disconnect-after, não os dois juntos.");
            printUsage();
            return;
        }

        ManagedChannel channel = ManagedChannelBuilder
                .forAddress("localhost", 50051)
                .usePlaintext()
                .build();

        GameServiceGrpc.GameServiceBlockingStub blockingStub =
                GameServiceGrpc.newBlockingStub(channel);

        GameServiceGrpc.GameServiceStub asyncStub =
                GameServiceGrpc.newStub(channel);

        CountDownLatch gameStartedLatch = new CountDownLatch(1);
        CountDownLatch streamClosedLatch = new CountDownLatch(1);
        AtomicBoolean gameFinished = new AtomicBoolean(false);
        AtomicBoolean intentionalDisconnect = new AtomicBoolean(false);

        try {
            // 1. Entra na partida
            JoinGameRequest joinRequest = JoinGameRequest.newBuilder()
                    .setPlayerId(playerId)
                    .setPlayerName(playerName)
                    .build();

            JoinGameResponse joinResponse;

            try {
                joinResponse = blockingStub.joinGame(joinRequest);
            } catch (StatusRuntimeException exception) {
                System.out.println("Não foi possível entrar na partida: "
                        + exception.getStatus().getDescription());
                return;
            }

            System.out.println("Jogador " + joinResponse.getPlayerName()
                    + " entrou na partida.");

            if (joinResponse.getWaitingForOpponent()) {
                System.out.println("Aguardando outro jogador...");
            }

            String textToType = joinResponse.getTextToType();

            // 2. Começa a acompanhar as atualizações da partida
            String gameId = joinResponse.getGameId();
            if (gameId.isBlank()) {
                System.err.println("O servidor retornou um game_id vazio.");
                return;
            }

            WatchGameRequest watchRequest = WatchGameRequest.newBuilder()
                    .setPlayerId(playerId)
                    .setGameId(gameId)
                    .build();

            asyncStub.watchGame(watchRequest, new StreamObserver<GameUpdate>() {

                @Override
                public void onNext(GameUpdate update) {
                    if (update.getGameStarted()) {
                        gameStartedLatch.countDown();
                    }

                    System.out.println("\n--- Estado da partida ---");
                    System.out.println("Jogador 1: "
                            + update.getPlayer1Progress() + "%");
                    System.out.println("Jogador 2: "
                            + update.getPlayer2Progress() + "%");

                    if (update.getFinished()) {
                        gameFinished.set(true);

                        if (update.getWinnerId().isBlank()) {
                            System.out.println("Partida encerrada por inatividade.");
                        } else if (update.getWinnerId().equals(playerId)) {
                            System.out.println("Você venceu!");
                        } else {
                            System.out.println("Você perdeu! Vencedor: "
                                    + update.getWinnerId());
                        }
                    }
                }

                @Override
                public void onError(Throwable throwable) {
                    if (intentionalDisconnect.get()) {
                        System.out.println("Stream encerrado pela desconexão programada.");
                    } else {
                        System.out.println("Erro no acompanhamento da partida: "
                                + throwable.getMessage());
                    }

                    gameFinished.set(true);
                    gameStartedLatch.countDown();
                    streamClosedLatch.countDown();
                }

                @Override
                public void onCompleted() {
                    System.out.println("Acompanhamento da partida encerrado.");
                    streamClosedLatch.countDown();
                }
            });

            // 3. Aguarda a partida começar
            boolean started = gameStartedLatch.await(125, TimeUnit.SECONDS);

            if (!started) {
                System.out.println("Tempo limite aguardando outro jogador.");
                return;
            }

            if (gameFinished.get()) {
                return;
            }

            if (waitWithoutTyping) {
                System.out.println("Modo sem digitação: aguardando o encerramento da partida.");
                streamClosedLatch.await();
                return;
            }

            if (disconnectAfterSeconds >= 0) {
                System.out.println("Desconexão programada em "
                        + disconnectAfterSeconds + " segundos.");
                Thread.sleep(TimeUnit.SECONDS.toMillis(disconnectAfterSeconds));
                if (gameFinished.get()) {
                    System.out.println("A partida terminou antes da desconexão programada.");
                    return;
                }
                System.out.println("Desconectando do servidor agora.");
                intentionalDisconnect.set(true);
                channel.shutdownNow();
                channel.awaitTermination(5, TimeUnit.SECONDS);
                return;
            }

            System.out.println("\nPartida iniciada! Digite a frase:");

            // 4. Simula a digitação da frase
            int position = 0;
            boolean errorInjected = false;

            while (position < textToType.length() && !gameFinished.get()) {

                char character = textToType.charAt(position);

                // Simula um erro proposital na posição 5 do jogador 1
                if (playerId.equals("1") && position == 5 && !errorInjected) {
                    character = 'X';
                    errorInjected = true;
                }

                SendProgressRequest progressRequest = SendProgressRequest.newBuilder()
                        .setPlayerId(playerId)
                        .setTypedCharacter(String.valueOf(character))
                        .setGameId(gameId)
                        .build();

                try {
                    SendProgressResponse progressResponse =
                            blockingStub.sendProgress(progressRequest);

                    if (progressResponse.getCorrect()) {
                        position++;
                    } else {
                        System.out.println("Caractere incorreto. Esperado: "
                                + progressResponse.getExpectedCharacter());
                    }

                } catch (StatusRuntimeException exception) {
                    System.out.println("Não foi possível enviar o progresso: "
                            + exception.getStatus().getDescription());
                    break;
                }

                // Simula velocidades diferentes entre os jogadores
                if (playerId.equals("1")) {
                    Thread.sleep(100);
                } else {
                    Thread.sleep(300);
                }
            }

            // 5. Aguarda o encerramento do streaming
            boolean streamClosed = streamClosedLatch.await(30, TimeUnit.SECONDS);

            if (!streamClosed) {
                System.out.println("Tempo limite aguardando encerramento do streaming.");
            }

        } finally {
            channel.shutdown();

            if (!channel.awaitTermination(5, TimeUnit.SECONDS)) {
                channel.shutdownNow();

                if (!channel.awaitTermination(5, TimeUnit.SECONDS)) {
                    System.err.println("O canal gRPC não encerrou corretamente.");
                }
            }
        }
    }

    private static void printUsage() {
        System.out.println("Uso: GrpcClient <playerId> <playerName> [opção]");
        System.out.println("  sem opção                 digita automaticamente (modo normal)");
        System.out.println("  --wait                    aguarda a partida sem digitar");
        System.out.println("  --disconnect-after=<seg>  desconecta após o início e o prazo indicado");
    }
}
