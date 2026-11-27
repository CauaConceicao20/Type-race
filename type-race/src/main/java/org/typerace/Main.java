package org.typerace;

import com.typerace.grpc.*;
import io.grpc.ManagedChannel;
import io.grpc.ManagedChannelBuilder;

public class Main {
    public static void main(String[] args) {

        String playerId = args.length > 0 ? args[0] : "1";
        String playerName = args.length > 1 ? args[1] : "Jogador 1";

        ManagedChannel channel = ManagedChannelBuilder
                .forAddress("localhost", 50051)
                .usePlaintext()
                .build();

        try {
            GameServiceGrpc.GameServiceBlockingStub stub =
                    GameServiceGrpc.newBlockingStub(channel);

            JoinGameRequest joinRequest = JoinGameRequest.newBuilder()
                    .setPlayerId(playerId)
                    .setPlayerName(playerName)
                    .build();

            JoinGameResponse joinResponse = stub.joinGame(joinRequest);

            System.out.println(joinResponse.getPlayerName() + " entrou.");

            if (joinResponse.getWaitingForOpponent()) {
                System.out.println("Aguardando outro jogador...");
            }

            System.out.println(
                    "Frase para digitar: " + joinResponse.getTextToType()
            );

            if (joinResponse.getGameStarted()) {
                System.out.println("Partida iniciada!");
            } else {
                System.out.println("Aguardando outro jogador...");
            }

        } finally {
            channel.shutdown();
        }
    }
}