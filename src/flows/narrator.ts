/** Whatever tells the user what is happening: the console now, the voice later. */
export interface Narrator {
  say(text: string): void;
}
