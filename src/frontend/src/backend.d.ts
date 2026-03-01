import type { Principal } from "@icp-sdk/core/principal";
export interface Some<T> {
    __kind__: "Some";
    value: T;
}
export interface None {
    __kind__: "None";
}
export type Option<T> = Some<T> | None;
export interface CommandEntry {
    text: string;
    timestamp: Time;
}
export type Time = bigint;
export interface backendInterface {
    addCommand(text: string, timestamp: Time): Promise<void>;
    getRecentCommands(): Promise<Array<CommandEntry>>;
}
