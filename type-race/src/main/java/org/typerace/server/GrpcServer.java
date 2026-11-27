package org.typerace.server;

import org.typerace.service.GameServiceImpl;

import io.grpc.Server;
import io.grpc.netty.shaded.io.grpc.netty.NettyServerBuilder;
import java.net.InetSocketAddress;

public class GrpcServer {
    public static void main(String[] args) throws Exception {

        Server server = NettyServerBuilder
                .forAddress(new InetSocketAddress("127.0.0.1", 50051))
                .addService(new GameServiceImpl())
                .build();

        server.start();

        Runtime.getRuntime().addShutdownHook(new Thread(() -> {
            System.out.println("Encerrando servidor gRPC...");

            server.shutdown();
        }));

        System.out.println("Servidor gRPC iniciado na porta 50051");

        server.awaitTermination();
    }
}
