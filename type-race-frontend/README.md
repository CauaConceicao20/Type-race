# TypeRace frontend

Frontend multiplayer React + TypeScript. A comunicação é feita com gRPC-Web no formato `grpcwebtext`, através do Envoy. O backend Java continua sendo a autoridade para matchmaking, validação dos caracteres, progresso e vencedor.

## Requisitos

- Java 21 e Maven para o backend (`../type-race`).
- Node.js 22+ e Yarn 4 para o frontend.
- Envoy instalado no sistema.
- `protoc` 3.25+ para regenerar os stubs. O script também reaproveita o `protoc` 3.25.9 do cache Maven, se existir.

## Gerar o cliente protobuf

O contrato fonte é `../type-race/src/main/proto/game.proto`. Os arquivos gerados ficam em `src/generated` e são versionáveis. Gere novamente após qualquer mudança do `.proto`:

```bash
cd type-race-frontend
yarn install
yarn proto:generate
```

O comando baixa `protoc-gen-grpc-web` 2.1.1 para `.tools/` (ignorado pelo Git) na primeira execução e valida seu checksum. `@protocolbuffers/protoc-gen-js` é instalado pelo Yarn; se scripts de pacotes estiverem desabilitados, habilite o script de instalação desse pacote e rode `yarn install` novamente para baixar o executável oficial.

## Iniciar os componentes

Execute cada serviço em um terminal próprio, a partir da raiz do projeto.

### 1. Backend Java

```bash
cd type-race
mvn clean compile
mvn dependency:build-classpath -Dmdep.outputFile=target/classpath.txt
CP="target/classes:$(cat target/classpath.txt)"
java -cp "$CP" org.typerace.server.GrpcServer
```

O servidor gRPC escuta em `localhost:50051`.

### 2. Envoy

Este ambiente usa Ubuntu 26.04, ainda sem pacote no repositório Envoy. O binário estático oficial 1.37.11 foi usado para validar a configuração. Para instalar no usuário sem alterar o sistema:

```bash
mkdir -p ~/.local/bin
curl -L --fail https://github.com/envoyproxy/envoy/releases/download/v1.37.11/envoy-1.37.11-linux-x86_64 -o ~/.local/bin/envoy
chmod +x ~/.local/bin/envoy
```

Em seguida, em um terminal:

```bash
cd type-race
envoy --mode validate -c envoy.yaml
envoy -c envoy.yaml --log-level info
```

O listener gRPC-Web fica em `http://localhost:8080`, e o Envoy encaminha para `127.0.0.1:50051` usando HTTP/2. A interface administrativa local fica em `http://127.0.0.1:9901`.

O projeto Envoy recomenda usar os binários estáticos de release quando não houver pacote adequado; consulte a [página oficial de instalação](https://www.envoyproxy.io/docs/envoy/latest/start/install) para outras arquiteturas e versões.

### 3. Frontend

```bash
cd type-race-frontend
yarn install
yarn dev
```

Abra o endereço Vite indicado no terminal (normalmente `http://localhost:5173`). O cliente usa `http://localhost:8080` por padrão. Para mudar:

```bash
VITE_GRPC_WEB_URL=http://localhost:8080 yarn dev
```

## Execução em rede local — demonstração presencial

Use o notebook Ubuntu como servidor. Os computadores clientes precisam apenas de navegador e acesso à mesma rede local. O script `../start-typerace.sh` compila o backend, valida e inicia Envoy e inicia Vite, mostrando o IP e os endereços de acesso. Ele verifica as portas antes de iniciar e encerra somente os processos iniciados por ele ao pressionar Ctrl+C.

No notebook servidor, a partir da raiz do repositório:

```bash
chmod +x start-typerace.sh
./start-typerace.sh
```

O script detecta o IPv4 privado por padrão. Se houver várias interfaces/VPN e ele escolher o endereço errado, descubra o endereço com `ip -4 addr` ou `ip -4 route` e informe-o explicitamente:

```bash
TYPERACE_HOST_IP=192.168.1.105 ./start-typerace.sh
```

Os clientes devem abrir no navegador o endereço impresso pelo script, por exemplo `http://192.168.1.105:5173`. O frontend deriva por padrão o endereço do Envoy do host da página, na porta 8080; `VITE_GRPC_WEB_URL` é configurada pelo script. Em execução manual, pode-se definir a variável antes de `yarn dev`.

### Portas e firewall

- TCP 5173: Vite, acessível aos navegadores na rede local.
- TCP 8080: Envoy/gRPC-Web, acessível aos navegadores na rede local.
- TCP 50051: backend Java, ligado somente a `127.0.0.1`; não deve ser liberado para a rede.
- TCP 9901: administração/health do Envoy, ligada somente a `127.0.0.1`; não deve ser liberada para a rede.

O script não altera firewall. Confira o estado e o nome da interface/sub-rede antes de criar regras. Exemplo para uma rede `192.168.1.0/24` ligada à interface `wlp2s0` (substitua os valores pelos da sua rede):

```bash
sudo ufw status verbose
sudo ufw allow in on wlp2s0 from 192.168.1.0/24 to any port 5173 proto tcp
sudo ufw allow in on wlp2s0 from 192.168.1.0/24 to any port 8080 proto tcp
sudo ufw status numbered
```

Não habilite o UFW durante a apresentação sem antes revisar as regras e a política existentes. Se o UFW estiver inativo, essas regras não são necessárias para ele; outras ferramentas de firewall ainda podem filtrar conexões.

### Iniciar manualmente

Em terminais separados no notebook servidor:

```bash
cd type-race
mvn clean compile
mvn dependency:build-classpath -Dmdep.outputFile=target/classpath.txt
CP="target/classes:$(cat target/classpath.txt)"
java -cp "$CP" org.typerace.server.GrpcServer
```

```bash
cd type-race
envoy --mode validate -c envoy.yaml
envoy -c envoy.yaml --log-level info
```

```bash
cd type-race-frontend
VITE_GRPC_WEB_URL=http://192.168.1.105:8080 yarn dev --host 0.0.0.0 --port 5173 --strictPort
```

Troque `192.168.1.105` pelo IPv4 privado real. O servidor Java permanece local ao notebook, e Envoy encaminha para `127.0.0.1:50051`.

### Partida em dois computadores e diagnóstico

1. Inicie os serviços no notebook e confirme que aparece “TypeRace pronto para a demonstração”.
2. Nos dois computadores, abra `http://IP-PRIVADO-DO-NOTEBOOK:5173` e clique em **Encontrar partida**.
3. O primeiro navegador aguarda o adversário. Quando o segundo entra, ambos recebem o início pelo `WatchGame`; digitem a frase para disputar a corrida.
4. Para encerrar, pressione Ctrl+C no terminal do script.

Se um cliente não conectar, confirme que ambos estão na mesma rede (sem isolamento entre clientes Wi-Fi), que o IP não mudou e que as portas 5173 e 8080 estão permitidas. No notebook, use `ip -4 addr`, `sudo ss -ltnp`, `curl -i http://127.0.0.1:5173/` e `curl -i http://127.0.0.1:9901/ready`. Consulte os logs em `/tmp/typerace-logs-*`. Não exponha a porta 50051: ela é necessária somente para Envoy no notebook.

## Validar com dois jogadores

1. Inicie backend, Envoy e frontend nos três terminais acima.
2. Abra `http://localhost:5173` em duas sessões de navegador (por exemplo, janela normal e anônima).
3. Clique em **Encontrar partida** nas duas sessões.
4. O primeiro cliente aguarda na sala; quando o segundo entra, ambos recebem `game_started` pelo `WatchGame` e a corrida abre.
5. Digite a frase nos dois clientes. O frontend envia um `SendProgress` por caractere, em sequência, e usa os resultados do servidor para o próprio progresso. O progresso do rival, o encerramento e o vencedor chegam pelo stream.
6. Verifique o resultado em ambas as sessões e os logs do backend/Envoy.

Um jogador sem adversário continua aguardando até o timeout configurado no backend. Clicar em **Sair da sala** cancela `WatchGame` e notifica a desconexão ao backend.

## Integração implementada

- `JoinGame`: cria a sessão real, recebendo `player_id`, `game_id`, nome, frase e estado de início.
- `WatchGame`: acompanha o estado inicial, o adversário, ambos os progressos e o resultado final.
- `SendProgress`: envia caracteres ao servidor com o `game_id` da sessão; as chamadas são serializadas para manter a ordem da digitação.
- `SendMessage` permanece disponível no contrato e no stub gerado, mas não é necessário no fluxo de corrida.
- A tela, pista, animações e música originais foram preservadas. WPM é uma estimativa calculada no navegador porque o contrato não envia essa métrica.
