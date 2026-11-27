# TypeRace backend

Backend Java gRPC do TypeRace. Os comandos abaixo devem ser executados nesta pasta, onde fica o `pom.xml`.

## Compilar e preparar o classpath

```bash
mvn clean compile
mvn dependency:build-classpath -Dmdep.outputFile=target/classpath.txt
```

O comando `dependency:build-classpath` escreve o classpath das dependências Maven em `target/classpath.txt`.
Defina `CP` em cada terminal usado para iniciar o servidor ou um cliente:

```bash
CP="target/classes:$(cat target/classpath.txt)"
```

## Iniciar o servidor

Em um terminal:

```bash
java -cp "$CP" org.typerace.server.GrpcServer
```

O servidor escuta na porta `50051`.

## Modos do cliente de demonstração

Abra outro terminal para cada jogador. O formato é:

```bash
java -cp "$CP" org.typerace.client.GrpcClient <playerId> <playerName> [opção]
```

- Sem opção: entra, aguarda o adversário, digita automaticamente e exibe o resultado.
- `--wait`: entra e acompanha a partida sem enviar caracteres. O processo permanece conectado até o servidor encerrar o stream.
- `--disconnect-after=<segundos>`: entra, aguarda o início e fecha a conexão depois do prazo. Não digita durante esse intervalo.

Exemplos:

```bash
java -cp "$CP" org.typerace.client.GrpcClient jogador-1 Ana
java -cp "$CP" org.typerace.client.GrpcClient jogador-2 Beto --wait
java -cp "$CP" org.typerace.client.GrpcClient jogador-3 Carla --disconnect-after=3
```

Use IDs diferentes para jogadores que estejam tentando entrar ao mesmo tempo. O ID `1` mantém o comportamento de demonstração existente: velocidade maior e um erro proposital de digitação.

## Configurar timeouts para validação

Os valores padrão permanecem adequados para a execução normal. As propriedades aceitam valores positivos em segundos:

| Propriedade | Padrão | Efeito |
| --- | ---: | --- |
| `typerace.game.waitingTimeoutSeconds` | 120 | Remove sala que não encontrou adversário. |
| `typerace.game.inactivityTimeoutSeconds` | 300 | Encerra partida iniciada sem atividade. |
| `typerace.game.finishedRetentionSeconds` | 30 | Mantém a sala finalizada em memória antes da remoção. |

Para facilitar a validação, inicie o servidor com valores menores:

```bash
java \
  -Dtyperace.game.waitingTimeoutSeconds=10 \
  -Dtyperace.game.inactivityTimeoutSeconds=8 \
  -Dtyperace.game.finishedRetentionSeconds=5 \
  -cp "$CP" \
  org.typerace.server.GrpcServer
```

As propriedades são opções da JVM e precisam aparecer antes da classe principal. Valor ausente, inválido ou menor que 1 mantém o padrão correspondente.

## Roteiro de validação manual

### Expiração aguardando adversário

1. Inicie o servidor com `typerace.game.waitingTimeoutSeconds=10`.
2. Execute apenas um cliente, por exemplo `java -cp "$CP" org.typerace.client.GrpcClient espera Solo`.
3. Aguarde o prazo. O cliente recebe `DEADLINE_EXCEEDED` e o servidor registra a remoção da sala.

### Inatividade após o início

1. Inicie o servidor com `typerace.game.inactivityTimeoutSeconds=8`.
2. Em dois terminais, inicie clientes com IDs diferentes e opção `--wait`.
3. Após ambos entrarem, a partida começa, mas nenhum envia caracteres. Os dois recebem o estado final de inatividade e seus streams encerram.

### Desconexão durante partida

1. Inicie um cliente no modo normal.
2. Inicie o adversário com `--disconnect-after=3`.
3. Depois de a partida começar, o segundo cliente fecha a conexão; o primeiro deve receber a vitória por desconexão.

### Retenção da sala finalizada

1. Inicie o servidor com `typerace.game.finishedRetentionSeconds=5`.
2. Complete uma partida com dois clientes no modo normal.
3. Observe no log do servidor a mensagem de retenção e, aproximadamente cinco segundos depois, a remoção da sala.
4. Os IDs dos jogadores são liberados quando a partida termina, então podem entrar em uma nova partida durante a retenção da sala anterior.

### Duas partidas simultâneas

1. Inicie os clientes 1 e 2.
2. Antes de a primeira partida terminar, inicie os clientes 3 e 4.
3. Confirme no log que cada par entrou em uma sala diferente e que ambas encerraram independentemente.
