/** One piece of what speech recognition heard so far. */
export interface HeardPiece {
  readonly transcript: string;
}

/** Everything heard during one press of the talk key, as a single sentence. */
export function joinTranscript(pieces: readonly HeardPiece[]): string {
  return pieces
    .map((piece) => piece.transcript.trim())
    .filter((text) => text !== '')
    .join(' ');
}

export interface PageLocation {
  readonly protocol: string;
  readonly host: string;
  readonly search: string;
}

/** The session websocket on the same host, carrying the page's `k` access key along. */
export function sessionUrl(location: PageLocation): string {
  const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
  const key = new URLSearchParams(location.search).get('k') ?? '';
  return `${scheme}://${location.host}/session?k=${encodeURIComponent(key)}`;
}
