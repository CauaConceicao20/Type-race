package org.typerace.model;

import org.typerace.exception.PlayerAlreadyExistsException;
import com.typerace.grpc.GameUpdate;

public class Game {

    private Player player1;
    private Player player2;

    private final String textToType =
            "O desenvolvimento de software exige prática e dedicação.";

    private boolean started;
    private boolean finished;
    private String winnerId;

    public Game() {
        this.started = false;
        this.finished = false;
        this.winnerId = null;
    }

    public synchronized Player getPlayer1() {
        return player1;
    }

    public synchronized Player getPlayer2() {
        return player2;
    }

    public synchronized boolean isStarted() {
        return started;
    }

    public synchronized boolean isFinished() {
        return finished;
    }

    public synchronized boolean canAcceptPlayer() {
        return !started && !finished && (player1 == null || player2 == null);
    }

    public synchronized int getPlayerCount() {
        return (player1 == null ? 0 : 1) + (player2 == null ? 0 : 1);
    }

    public synchronized boolean hasPlayer(String playerId) {
        return playerId != null && containsPlayer(playerId);
    }

    public synchronized void finishForInactivity() {
        if (started && !finished) {
            finished = true;
            winnerId = null;
        }
    }

    public synchronized String getWinnerId() {
        return winnerId;
    }

    public synchronized String getTextToType() {
        return textToType;
    }

    public synchronized void addPlayer(Player player) {
        if (player == null) {
            throw new IllegalArgumentException("Jogador inválido.");
        }

        if (player.getId() == null || player.getId().isBlank()) {
            throw new IllegalArgumentException("ID do jogador não pode ser vazio.");
        }

        if (player.getName() == null || player.getName().isBlank()) {
            throw new IllegalArgumentException("Nome do jogador não pode ser vazio.");
        }

        if (started || finished) {
            throw new IllegalStateException("A partida não aceita novos jogadores.");
        }

        if (containsPlayer(player.getId())) {
            throw new PlayerAlreadyExistsException(
                    "ID de jogador já está em uso."
            );
        }

        if (player1 == null) {
            player1 = player;
        } else if (player2 == null) {
            player2 = player;
        } else {
            throw new IllegalStateException("A partida está cheia.");
        }

        // A partida começa somente quando os dois espaços estão ocupados.
        if (player1 != null && player2 != null) {
            started = true;
        }
    }

    private boolean containsPlayer(String playerId) {
        return (player1 != null && player1.getId().equals(playerId))
                || (player2 != null && player2.getId().equals(playerId));
    }

    public synchronized void handlePlayerDisconnect(String playerId) {
        if (playerId == null) {
            return;
        }

        if (player1 != null && player1.getId().equals(playerId)) {
            if (!started) {
                player1 = null;
                return;
            }

            if (!finished) {
                finished = true;
                winnerId = player2 != null ? player2.getId() : null;
            }

            return;
        }

        if (player2 != null && player2.getId().equals(playerId)) {
            if (!started) {
                player2 = null;
                return;
            }

            if (!finished) {
                finished = true;
                winnerId = player1 != null ? player1.getId() : null;
            }
        }
    }

    public synchronized ProgressResult updatePlayerCharacter(
            String playerId,
            String typedCharacter
    ) {
        if (!started) {
            throw new IllegalStateException("A partida ainda não começou.");
        }

        if (finished) {
            throw new IllegalStateException("A partida já terminou.");
        }

        if (typedCharacter == null || typedCharacter.length() != 1) {
            throw new IllegalArgumentException(
                    "Envie apenas um caractere por tentativa."
            );
        }

        Player player = null;

        if (player1 != null && player1.getId().equals(playerId)) {
            player = player1;
        } else if (player2 != null && player2.getId().equals(playerId)) {
            player = player2;
        }

        if (player == null) {
            throw new IllegalArgumentException("Jogador não encontrado.");
        }

        int position = player.getCurrentPosition();

        if (position >= textToType.length()) {
            throw new IllegalStateException(
                    "O jogador já completou a frase."
            );
        }

        char expectedCharacter = textToType.charAt(position);
        char receivedCharacter = typedCharacter.charAt(0);

        if (receivedCharacter != expectedCharacter) {
            return new ProgressResult(
                    false,
                    String.valueOf(expectedCharacter),
                    player.getProgress(),
                    false
            );
        }

        int newProgress =
                ((position + 1) * 100) / textToType.length();

        player.advancePosition(newProgress);

        if (player.getCurrentPosition() == textToType.length()) {
            finished = true;
            winnerId = playerId;
        }

        return new ProgressResult(
                true,
                String.valueOf(expectedCharacter),
                player.getProgress(),
                finished
        );
    }

    public synchronized GameUpdate getGameUpdate(String gameId) {
        return GameUpdate.newBuilder()
                .setGameId(gameId)
                .setGameStarted(started)
                .setPlayer1Progress(
                        player1 != null ? player1.getProgress() : 0
                )
                .setPlayer2Progress(
                        player2 != null ? player2.getProgress() : 0
                )
                .setFinished(finished)
                .setWinnerId(winnerId != null ? winnerId : "")
                .setPlayer1Id(
                        player1 != null ? player1.getId() : ""
                )
                .setPlayer1Name(
                        player1 != null ? player1.getName() : ""
                )
                .setPlayer2Id(
                        player2 != null ? player2.getId() : ""
                )
                .setPlayer2Name(
                        player2 != null ? player2.getName() : ""
                )
                .build();
    }
}
