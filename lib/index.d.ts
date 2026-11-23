import type { Context } from '@deepseek-ai/cordis';
export declare const name: string;
export declare const inject: string[];
export interface Config { maxSessions?: number; maxRecords?: number; staleAfterMs?: number; historyPath?: string; }
export declare function apply(ctx: Context, config?: Config): void;
