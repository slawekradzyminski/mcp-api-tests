export interface ServerConfig {
  host: string;
  port: number;
  allowedHosts: string[];
  baseUrl: string | undefined;
  timeoutMs: number;
  maxBodyBytes: number;
  docsPath: string | undefined;
}
