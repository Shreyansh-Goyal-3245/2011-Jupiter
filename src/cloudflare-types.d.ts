declare global {
  interface ExecutionContext {
    waitUntil(promise: Promise<unknown>): void;
    passThroughOnException(): void;
  }

  interface DurableObjectState {
    blockConcurrencyWhile(callback: () => unknown): Promise<void>;
    storage: {
      get(key: string): Promise<unknown>;
      put(key: string, value: unknown): Promise<void>;
      delete(key: string): Promise<void>;
    };
    id: { fromName(name: string): DurableObjectId };
  }

  interface DurableObjectId {
    toString(): string;
  }

  interface ExportedHandler<Env = any> {
    fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response>;
  }
}
