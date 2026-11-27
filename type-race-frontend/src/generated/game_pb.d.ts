import * as jspb from 'google-protobuf'



export class MessageRequest extends jspb.Message {
  constructor();
  constructor(opt_data?: MessageRequest.AsObject);
  getPlayerName(): string;
  setPlayerName(value: string): MessageRequest;

  getMessage(): string;
  setMessage(value: string): MessageRequest;

  serializeBinary(): Uint8Array;
  toObject(includeInstance?: boolean): MessageRequest.AsObject;
  static toObject(includeInstance: boolean, msg: MessageRequest): MessageRequest.AsObject;
  static serializeBinaryToWriter(message: MessageRequest, writer: jspb.BinaryWriter): void;
  static deserializeBinary(bytes: Uint8Array): MessageRequest;
  static deserializeBinaryFromReader(message: MessageRequest, reader: jspb.BinaryReader): MessageRequest;
}

export namespace MessageRequest {
  export type AsObject = {
    playerName: string;
    message: string;
  };
}

export class MessageResponse extends jspb.Message {
  constructor();
  constructor(opt_data?: MessageResponse.AsObject);
  getResponse(): string;
  setResponse(value: string): MessageResponse;

  serializeBinary(): Uint8Array;
  toObject(includeInstance?: boolean): MessageResponse.AsObject;
  static toObject(includeInstance: boolean, msg: MessageResponse): MessageResponse.AsObject;
  static serializeBinaryToWriter(message: MessageResponse, writer: jspb.BinaryWriter): void;
  static deserializeBinary(bytes: Uint8Array): MessageResponse;
  static deserializeBinaryFromReader(message: MessageResponse, reader: jspb.BinaryReader): MessageResponse;
}

export namespace MessageResponse {
  export type AsObject = {
    response: string;
  };
}

export class JoinGameRequest extends jspb.Message {
  constructor();
  constructor(opt_data?: JoinGameRequest.AsObject);
  getPlayerId(): string;
  setPlayerId(value: string): JoinGameRequest;

  getPlayerName(): string;
  setPlayerName(value: string): JoinGameRequest;

  serializeBinary(): Uint8Array;
  toObject(includeInstance?: boolean): JoinGameRequest.AsObject;
  static toObject(includeInstance: boolean, msg: JoinGameRequest): JoinGameRequest.AsObject;
  static serializeBinaryToWriter(message: JoinGameRequest, writer: jspb.BinaryWriter): void;
  static deserializeBinary(bytes: Uint8Array): JoinGameRequest;
  static deserializeBinaryFromReader(message: JoinGameRequest, reader: jspb.BinaryReader): JoinGameRequest;
}

export namespace JoinGameRequest {
  export type AsObject = {
    playerId: string;
    playerName: string;
  };
}

export class JoinGameResponse extends jspb.Message {
  constructor();
  constructor(opt_data?: JoinGameResponse.AsObject);
  getPlayerId(): string;
  setPlayerId(value: string): JoinGameResponse;

  getPlayerName(): string;
  setPlayerName(value: string): JoinGameResponse;

  getWaitingForOpponent(): boolean;
  setWaitingForOpponent(value: boolean): JoinGameResponse;

  getGameStarted(): boolean;
  setGameStarted(value: boolean): JoinGameResponse;

  getTextToType(): string;
  setTextToType(value: string): JoinGameResponse;

  getGameId(): string;
  setGameId(value: string): JoinGameResponse;

  serializeBinary(): Uint8Array;
  toObject(includeInstance?: boolean): JoinGameResponse.AsObject;
  static toObject(includeInstance: boolean, msg: JoinGameResponse): JoinGameResponse.AsObject;
  static serializeBinaryToWriter(message: JoinGameResponse, writer: jspb.BinaryWriter): void;
  static deserializeBinary(bytes: Uint8Array): JoinGameResponse;
  static deserializeBinaryFromReader(message: JoinGameResponse, reader: jspb.BinaryReader): JoinGameResponse;
}

export namespace JoinGameResponse {
  export type AsObject = {
    playerId: string;
    playerName: string;
    waitingForOpponent: boolean;
    gameStarted: boolean;
    textToType: string;
    gameId: string;
  };
}

export class SendProgressRequest extends jspb.Message {
  constructor();
  constructor(opt_data?: SendProgressRequest.AsObject);
  getPlayerId(): string;
  setPlayerId(value: string): SendProgressRequest;

  getTypedCharacter(): string;
  setTypedCharacter(value: string): SendProgressRequest;

  getGameId(): string;
  setGameId(value: string): SendProgressRequest;

  serializeBinary(): Uint8Array;
  toObject(includeInstance?: boolean): SendProgressRequest.AsObject;
  static toObject(includeInstance: boolean, msg: SendProgressRequest): SendProgressRequest.AsObject;
  static serializeBinaryToWriter(message: SendProgressRequest, writer: jspb.BinaryWriter): void;
  static deserializeBinary(bytes: Uint8Array): SendProgressRequest;
  static deserializeBinaryFromReader(message: SendProgressRequest, reader: jspb.BinaryReader): SendProgressRequest;
}

export namespace SendProgressRequest {
  export type AsObject = {
    playerId: string;
    typedCharacter: string;
    gameId: string;
  };
}

export class SendProgressResponse extends jspb.Message {
  constructor();
  constructor(opt_data?: SendProgressResponse.AsObject);
  getPlayerId(): string;
  setPlayerId(value: string): SendProgressResponse;

  getProgress(): number;
  setProgress(value: number): SendProgressResponse;

  getCorrect(): boolean;
  setCorrect(value: boolean): SendProgressResponse;

  getExpectedCharacter(): string;
  setExpectedCharacter(value: string): SendProgressResponse;

  serializeBinary(): Uint8Array;
  toObject(includeInstance?: boolean): SendProgressResponse.AsObject;
  static toObject(includeInstance: boolean, msg: SendProgressResponse): SendProgressResponse.AsObject;
  static serializeBinaryToWriter(message: SendProgressResponse, writer: jspb.BinaryWriter): void;
  static deserializeBinary(bytes: Uint8Array): SendProgressResponse;
  static deserializeBinaryFromReader(message: SendProgressResponse, reader: jspb.BinaryReader): SendProgressResponse;
}

export namespace SendProgressResponse {
  export type AsObject = {
    playerId: string;
    progress: number;
    correct: boolean;
    expectedCharacter: string;
  };
}

export class WatchGameRequest extends jspb.Message {
  constructor();
  constructor(opt_data?: WatchGameRequest.AsObject);
  getPlayerId(): string;
  setPlayerId(value: string): WatchGameRequest;

  getGameId(): string;
  setGameId(value: string): WatchGameRequest;

  serializeBinary(): Uint8Array;
  toObject(includeInstance?: boolean): WatchGameRequest.AsObject;
  static toObject(includeInstance: boolean, msg: WatchGameRequest): WatchGameRequest.AsObject;
  static serializeBinaryToWriter(message: WatchGameRequest, writer: jspb.BinaryWriter): void;
  static deserializeBinary(bytes: Uint8Array): WatchGameRequest;
  static deserializeBinaryFromReader(message: WatchGameRequest, reader: jspb.BinaryReader): WatchGameRequest;
}

export namespace WatchGameRequest {
  export type AsObject = {
    playerId: string;
    gameId: string;
  };
}

export class GameUpdate extends jspb.Message {
  constructor();
  constructor(opt_data?: GameUpdate.AsObject);
  getGameStarted(): boolean;
  setGameStarted(value: boolean): GameUpdate;

  getPlayer1Progress(): number;
  setPlayer1Progress(value: number): GameUpdate;

  getPlayer2Progress(): number;
  setPlayer2Progress(value: number): GameUpdate;

  getFinished(): boolean;
  setFinished(value: boolean): GameUpdate;

  getWinnerId(): string;
  setWinnerId(value: string): GameUpdate;

  getGameId(): string;
  setGameId(value: string): GameUpdate;

  getPlayer1Id(): string;
  setPlayer1Id(value: string): GameUpdate;

  getPlayer1Name(): string;
  setPlayer1Name(value: string): GameUpdate;

  getPlayer2Id(): string;
  setPlayer2Id(value: string): GameUpdate;

  getPlayer2Name(): string;
  setPlayer2Name(value: string): GameUpdate;

  serializeBinary(): Uint8Array;
  toObject(includeInstance?: boolean): GameUpdate.AsObject;
  static toObject(includeInstance: boolean, msg: GameUpdate): GameUpdate.AsObject;
  static serializeBinaryToWriter(message: GameUpdate, writer: jspb.BinaryWriter): void;
  static deserializeBinary(bytes: Uint8Array): GameUpdate;
  static deserializeBinaryFromReader(message: GameUpdate, reader: jspb.BinaryReader): GameUpdate;
}

export namespace GameUpdate {
  export type AsObject = {
    gameStarted: boolean;
    player1Progress: number;
    player2Progress: number;
    finished: boolean;
    winnerId: string;
    gameId: string;
    player1Id: string;
    player1Name: string;
    player2Id: string;
    player2Name: string;
  };
}

