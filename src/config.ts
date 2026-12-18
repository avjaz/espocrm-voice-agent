import { z } from 'zod';

const configSchema = z.object({
  ESPO_BASE_URL: z.url().default('https://demo.us.espocrm.com'),
  HEADLESS: z.stringbool().default(false),
  TIMEOUT_MS: z.coerce.number().int().positive().default(30_000),
  TYPING_DELAY_MS: z.coerce.number().int().nonnegative().default(60),
  AGENT_MODEL: z.string().min(1).default('claude-haiku-5-5'),
  AGENT_MAX_STEPS: z.coerce.number().int().positive().default(12),
  PORT: z.coerce.number().int().positive().default(8080),
  ACCESS_TOKEN: z.string().trim().default(''),
  SESSION_MINUTES: z.coerce.number().positive().default(15),
  SESSION_IDLE_MINUTES: z.coerce.number().positive().default(3),
});

export interface AppConfig {
  readonly baseUrl: string;
  readonly headless: boolean;
  readonly timeoutMs: number;
  readonly typingDelayMs: number;
}

export interface AgentConfig {
  readonly model: string;
  readonly maxSteps: number;
}

export interface ServerConfig {
  readonly port: number;
  /** Empty means no token is required (local use only). */
  readonly accessToken: string;
  readonly sessionMinutes: number;
  readonly idleMinutes: number;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = configSchema.parse(env);
  return Object.freeze({
    baseUrl: parsed.ESPO_BASE_URL.replace(/\/$/, ''),
    headless: parsed.HEADLESS,
    timeoutMs: parsed.TIMEOUT_MS,
    typingDelayMs: parsed.TYPING_DELAY_MS,
  });
}

export function loadAgentConfig(env: NodeJS.ProcessEnv = process.env): AgentConfig {
  const parsed = configSchema.parse(env);
  return Object.freeze({ model: parsed.AGENT_MODEL, maxSteps: parsed.AGENT_MAX_STEPS });
}

export function loadServerConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const parsed = configSchema.parse(env);
  return Object.freeze({
    port: parsed.PORT,
    accessToken: parsed.ACCESS_TOKEN,
    sessionMinutes: parsed.SESSION_MINUTES,
    idleMinutes: parsed.SESSION_IDLE_MINUTES,
  });
}

/** Loads `.env` from the working directory when there is one; the real environment wins. */
export function loadDotEnv(path = '.env'): void {
  try {
    process.loadEnvFile(path);
  } catch (e) {
    if (!(e instanceof Error && 'code' in e && e.code === 'ENOENT')) throw e;
  }
}
