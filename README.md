## Execução manual do TypeRace em rede local

Esta seção explica como executar o TypeRace utilizando um computador como servidor e outros computadores como clientes.

### 1. Arquitetura de execução

A máquina servidora executa os três componentes:

- **Backend Java**: gerencia as partidas e os jogadores.
- **Envoy**: recebe as requisições gRPC-Web e encaminha para o backend Java.
- **Frontend React**: disponibiliza a interface do jogo.

As máquinas clientes precisam apenas de um navegador e conexão com a mesma rede local do servidor.

```text
             MÁQUINA SERVIDORA (UBUNTU)
        ┌─────────────────────────────────┐
        │  Frontend React       :5173     │
        │  Envoy                :8080     │
        │  Backend Java         :50051    │
        └────────────────┬────────────────┘
                         │
                    Rede local
                 ┌───────┴───────┐
                 │               │
           MÁQUINA 1        MÁQUINA 2
           Navegador        Navegador
           Jogador 1        Jogador 2
```

### 2. Pré-requisitos

Na máquina servidora:

- Java 21
- Maven
- Node.js
- Yarn
- Envoy
- Dependências do projeto instaladas

> **Nota:** Os clientes não precisam instalar nenhuma dessas ferramentas.

### 3. Iniciar o backend Java

Abra um terminal na raiz do projeto backend:

```bash
cd ~/projects/faculdade/Type-race/type-race
```

Compile o projeto:

```bash
mvn clean compile
```

Gere o classpath das dependências:

```bash
mvn dependency:build-classpath -Dmdep.outputFile=/tmp/typerace-classpath.txt
```

Inicie o servidor:

```bash
java -cp "target/classes:$(cat /tmp/typerace-classpath.txt)" org.typerace.server.GrpcServer
```

O backend ficará disponível localmente na porta `50051`. Mantenha esse terminal aberto.

### 4. Iniciar o Envoy

Abra um segundo terminal:

```bash
cd ~/projects/faculdade/Type-race/type-race
```

Inicie o Envoy:

```bash
envoy -c envoy.yaml
```

O Envoy ficará disponível na porta `8080`, recebendo as requisições dos clientes e encaminhando-as para o backend Java. Mantenha esse terminal aberto.

### 5. Iniciar o frontend React

Abra um terceiro terminal:

```bash
cd ~/projects/faculdade/Type-race/type-race-frontend
```

Inicie o frontend:

```bash
yarn dev --host 0.0.0.0
```

O Vite ficará disponível na porta `5173`, permitindo acesso por outros dispositivos da rede local. Mantenha esse terminal aberto.

### 6. Descobrir o IP da máquina servidora

Abra outro terminal e execute:

```bash
hostname -I
```

Exemplo de resultado:

```text
192.168.1.105
```

Esse é o endereço IP privado que será utilizado pelos computadores clientes.

### 7. Configurar o firewall

Se o UFW estiver ativo, permita o acesso às portas do frontend e do Envoy pela rede local.

Exemplo para uma rede `192.168.1.0/24`:

```bash
sudo ufw allow from 192.168.1.0/24 to any port 5173 proto tcp
sudo ufw allow from 192.168.1.0/24 to any port 8080 proto tcp
```

Ajuste a sub-rede conforme a rede utilizada. A porta `50051` não precisa ser exposta aos clientes, pois o Envoy acessa o backend localmente.

### 8. Acessar pelos computadores clientes

Nos computadores que participarão da partida:

1. Conecte-os à mesma rede local da máquina servidora.
2. Abra um navegador.
3. Acesse o endereço do frontend utilizando o IP da máquina servidora:

```text
http://192.168.1.105:5173
```

Não é necessário instalar ou executar o projeto nas máquinas clientes.

### 9. Testar uma partida

1. Abra o TypeRace no navegador da primeira máquina.
2. Abra o mesmo endereço no navegador da segunda máquina.
3. Clique em **Encontrar partida** nos dois computadores.
4. Aguarde o início da partida.
5. Digite a frase apresentada.
6. Verifique a atualização dos progressos e o resultado nos dois clientes.

### 10. Verificar as portas

Na máquina servidora, execute:

```bash
ss -lntp | grep -E '5173|8080|50051'
```

A configuração esperada é:

| Porta | Componente | Endereço esperado |
| :--- | :--- | :--- |
| `5173` | Vite | `0.0.0.0` |
| `8080` | Envoy | `0.0.0.0` |
| `50051` | Java gRPC | `127.0.0.1` |

### 11. Encerrar os serviços

Para encerrar cada componente, acesse seu respectivo terminal e pressione `Ctrl + C`. Faça isso nos terminais do frontend, Envoy e backend Java.

### 12. Possíveis problemas

| Problema | Possível solução |
| :--- | :--- |
| O navegador não consegue acessar o frontend | Verificar IP, porta `5173` e firewall |
| A interface abre, mas não conecta ao jogo | Verificar Envoy e porta `8080` |
| O Envoy não consegue acessar o backend | Verificar se o servidor Java está ativo na porta `50051` |
| CORS bloqueia as requisições | Verificar as origens permitidas no `envoy.yaml` |
| Os computadores não conseguem se comunicar | Verificar se estão na mesma rede e se não existe isolamento entre clientes |

> **Observação:** Redes Wi-Fi institucionais podem bloquear a comunicação direta entre dispositivos. Nesse caso, utilize outra rede local que permita a comunicação entre os computadores.
