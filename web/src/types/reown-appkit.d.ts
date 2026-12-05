declare module "@reown/appkit/react" {
  export function createAppKit(options: Record<string, unknown>): {
    open(options?: Record<string, unknown>): void;
  };
}
