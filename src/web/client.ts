// Browser glue for the voice page, bundled to public/app.js. Excluded from coverage like the
// entry points: the decisions it relies on live in speech-text.ts and protocol.ts, which are tested.
// Push to talk: the microphone is on only while the user holds Space or the talk button. Pressing
// while the agent speaks cuts its speech off first, so the microphone never hears it.
import { parseServerMessage, type ServerMessage } from '../server/protocol.js';
import { joinTranscript, sessionUrl } from './speech-text.js';

interface RecognitionAlternative {
  readonly transcript: string;
}
interface RecognitionResult {
  readonly isFinal: boolean;
  readonly length: number;
  readonly [index: number]: RecognitionAlternative | undefined;
}
interface RecognitionEvent {
  readonly resultIndex: number;
  readonly results: {
    readonly length: number;
    readonly [index: number]: RecognitionResult | undefined;
  };
}
interface Recognition {
  abort(): void;
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: RecognitionEvent) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { readonly error: string }) => void) | null;
  start(): void;
  stop(): void;
}
type RecognitionConstructor = new () => Recognition;

function isConstructor(value: unknown): value is RecognitionConstructor {
  return typeof value === 'function';
}

function recognitionConstructor(): RecognitionConstructor | undefined {
  const value: unknown =
    Reflect.get(window, 'SpeechRecognition') ?? Reflect.get(window, 'webkitSpeechRecognition');
  return isConstructor(value) ? value : undefined;
}

function element<T extends HTMLElement>(id: string, type: new () => T): T {
  const found = document.getElementById(id);
  if (!(found instanceof type)) throw new Error(`Missing #${id}`);
  return found;
}

const screen = element('screen', HTMLImageElement);
const placeholder = element('placeholder', HTMLDivElement);
const status = element('status', HTMLParagraphElement);
const startButton = element('start', HTMLButtonElement);
const talkButton = element('talk', HTMLButtonElement);
const transcript = element('transcript', HTMLOListElement);
const actions = element('actions', HTMLOListElement);
const typed = element('typed', HTMLFormElement);
const typedText = element('typed-text', HTMLInputElement);
const hearing = element('hearing', HTMLParagraphElement);

const PROMPT_TO_TALK = 'Hold Space (or the button) to talk.';
const AGENT_SPEAKING = 'Agent speaking. Hold Space to interrupt.';

let socket: WebSocket | undefined;
let ready = false;
let agentTalking = false;
let holding = false;
// The key or button is down (holding means the microphone is actually on).
let pressed = false;
let micReady = false;
// The next words were spoken over the agent's reply.
let interrupting = false;
// From the moment the user presses to talk until the server has their words, the agent's
// sentences belong to the reply they cut off: they wait here and are dropped once new words are
// sent. If the user ends up saying nothing, they play after all.
let muted = false;
interface HeldLine {
  readonly text: string;
  readonly line: HTMLLIElement;
}
const heldSpeech: HeldLine[] = [];
let recognition: Recognition | undefined;
let heardSoFar = '';
let talkPoll: number | undefined;
// Held so Chrome can't garbage-collect queued utterances (it then loses their events).
const queued = new Set<SpeechSynthesisUtterance>();

function setStatus(text: string): void {
  status.textContent = text;
}

function showHearing(text: string): void {
  hearing.textContent = text === '' ? '' : `Hearing: ${text}`;
}

function addLine(list: HTMLOListElement, className: string, text: string): HTMLLIElement {
  const item = document.createElement('li');
  item.className = className;
  item.textContent = text;
  list.append(item);
  item.scrollIntoView({ block: 'end' });
  return item;
}

function send(text: string, interrupted = false): void {
  if (socket?.readyState !== WebSocket.OPEN) return;
  socket.send(JSON.stringify({ type: 'user', text, interrupted }));
}

function refreshTalkButton(): void {
  talkButton.hidden = !ready;
  talkButton.disabled = !ready;
  talkButton.classList.toggle('active', holding);
  talkButton.textContent = holding ? 'Listening… let go to send' : 'Hold to talk (Space)';
}

// Speaking --------------------------------------------------------------------------------------

/** Silences the agent: what it is saying now and whatever is left of that reply. */
function muteAgent(): void {
  muted = true;
  window.speechSynthesis.cancel();
  if (agentTalking) stopAgentTalking();
  dropHeldSpeech();
}

/** The user said nothing after all: play what was held back and let the agent speak again. */
function unmuteAgent(): void {
  muted = false;
  for (const { text } of heldSpeech.splice(0)) speak(text);
}

/** Marks the held sentences in the transcript as never spoken. */
function dropHeldSpeech(): void {
  for (const { line } of heldSpeech.splice(0)) line.classList.add('unspoken');
}

function say(text: string): void {
  const line = addLine(transcript, 'agent', text);
  if (muted) {
    heldSpeech.push({ text, line });
    return;
  }
  speak(text);
}

function speak(text: string): void {
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'en-US';
  utterance.onend = () => queued.delete(utterance);
  utterance.onerror = () => queued.delete(utterance);
  queued.add(utterance);
  if (!agentTalking) startAgentTalking();
  window.speechSynthesis.speak(utterance);
}

function startAgentTalking(): void {
  agentTalking = true;
  setStatus(AGENT_SPEAKING);
  refreshTalkButton();
  // Polled rather than event-driven: Chrome sometimes never fires an utterance's end event.
  talkPoll = window.setInterval(() => {
    if (window.speechSynthesis.speaking || window.speechSynthesis.pending) return;
    stopAgentTalking();
    if (ready) setStatus(PROMPT_TO_TALK);
  }, 150);
}

function stopAgentTalking(): void {
  window.clearInterval(talkPoll);
  queued.clear();
  agentTalking = false;
  refreshTalkButton();
}

// Listening -------------------------------------------------------------------------------------

/** Browsers allow speech output only after the user has interacted with the page. */
function unlockAudio(): void {
  window.speechSynthesis.speak(new SpeechSynthesisUtterance(''));
}

/** Asked on the first press rather than on load, so the permission prompt has a reason. */
async function enableMicrophone(): Promise<void> {
  setStatus('Please allow the microphone.');
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((track) => {
      track.stop();
    });
  } catch {
    setStatus('No microphone access. You can type below instead.');
    return;
  }
  micReady = true;
  if (pressed && ready && !agentTalking) {
    beginListening();
    return;
  }
  setStatus(`Microphone ready. ${PROMPT_TO_TALK}`);
}

function pressToTalk(): void {
  if (pressed) return;
  pressed = true;
  if (holding || !ready) return;
  if (agentTalking) interrupting = true;
  muteAgent();
  if (!micReady) {
    unlockAudio();
    void enableMicrophone();
    return;
  }
  beginListening();
}

function beginListening(): void {
  const Constructor = recognitionConstructor();
  if (Constructor === undefined) {
    setStatus('This browser has no speech recognition (try Chrome or Edge). Type below instead.');
    return;
  }
  holding = true;
  heardSoFar = '';
  const current = new Constructor();
  current.continuous = true;
  current.interimResults = true;
  current.lang = 'en-US';
  current.onresult = (event) => {
    const pieces = Array.from(event.results, (result) => result?.[0]).filter(
      (alternative) => alternative !== undefined,
    );
    heardSoFar = joinTranscript(pieces);
    showHearing(heardSoFar);
  };
  current.onerror = (event) => {
    console.debug('[voice] recognition error', event.error);
    if (event.error === 'not-allowed')
      setStatus('Microphone access was blocked. Type below instead.');
  };
  // Fires after release, once Chrome has finalised the words.
  current.onend = () => {
    if (recognition !== current) return;
    recognition = undefined;
    showHearing('');
    if (heardSoFar === '') {
      interrupting = false;
      setStatus(`I didn't catch anything. ${PROMPT_TO_TALK}`);
      unmuteAgent();
      return;
    }
    console.debug('[voice] sending', heardSoFar, interrupting ? '(interrupting)' : '');
    // Stays muted until the server echoes these words back ('heard').
    dropHeldSpeech();
    send(heardSoFar, interrupting);
    interrupting = false;
  };
  recognition = current;
  current.start();
  setStatus('Listening… let go when you are done.');
  refreshTalkButton();
}

function releaseToSend(): void {
  pressed = false;
  if (!holding) {
    // Let go before listening began (e.g. the microphone prompt was still open).
    if (recognition === undefined && muted) {
      interrupting = false;
      unmuteAgent();
    }
    return;
  }
  holding = false;
  recognition?.stop();
  setStatus('Working on it…');
  refreshTalkButton();
}

function isTalkKey(event: KeyboardEvent): boolean {
  return event.code === 'Space' && event.target !== typedText;
}

// Session ---------------------------------------------------------------------------------------

const TOOL_LABELS: Readonly<Record<string, string>> = {
  find_accounts: 'Searching accounts',
  open_account: 'Opening the account',
  open_call_form: 'Opening Schedule Call',
  set_contact: 'Choosing the contact',
  set_start: 'Setting the start',
  set_duration: 'Setting the duration',
  read_back: 'Reading the form back',
  save_call: 'Saving the call',
  cancel_call_form: 'Cancelling the form',
};

function show(message: ServerMessage): void {
  switch (message.type) {
    case 'frame':
      screen.src = `data:image/jpeg;base64,${message.jpeg}`;
      screen.hidden = false;
      placeholder.hidden = true;
      return;
    case 'ready':
      ready = true;
      setStatus(`Ready. ${PROMPT_TO_TALK}`);
      typed.hidden = false;
      refreshTalkButton();
      return;
    case 'busy':
      setStatus('Someone else is using the demo right now. Please try again in a few minutes.');
      return;
    case 'heard':
      // Anything said from here on answers the new words.
      dropHeldSpeech();
      muted = false;
      addLine(transcript, 'user', message.text);
      setStatus('Working on it…');
      return;
    case 'said':
      say(message.text);
      return;
    case 'tool': {
      const label = TOOL_LABELS[message.name] ?? message.name;
      const suffix =
        message.status === 'started'
          ? '…'
          : message.status === 'ok'
            ? ' ✓'
            : ` ✗ ${message.detail}`;
      addLine(actions, message.status, `${label}${suffix}`);
      return;
    }
    case 'ended':
      endSession(message.reason === 'closed' ? 'Session ended.' : message.reason);
      return;
  }
}

function endSession(reason: string): void {
  ready = false;
  holding = false;
  recognition?.abort();
  recognition = undefined;
  window.speechSynthesis.cancel();
  heldSpeech.length = 0;
  muted = false;
  stopAgentTalking();
  showHearing('');
  setStatus(reason);
  typed.hidden = true;
  startButton.hidden = false;
}

/** Connects straight away, so the CRM browser boots while the visitor reads the page. */
function start(): void {
  startButton.hidden = true;
  transcript.replaceChildren();
  actions.replaceChildren();
  setStatus('Starting the CRM browser… this takes about 10 seconds.');
  socket = new WebSocket(sessionUrl(window.location));
  socket.onmessage = (event) => {
    if (typeof event.data !== 'string') return;
    const message = parseServerMessage(event.data);
    if (message !== undefined) show(message);
  };
  socket.onclose = () => {
    if (ready) endSession('Session ended.');
    startButton.hidden = false;
  };
}

startButton.addEventListener('click', start);
start();
talkButton.addEventListener('pointerdown', pressToTalk);
for (const name of ['pointerup', 'pointerleave', 'pointercancel']) {
  talkButton.addEventListener(name, releaseToSend);
}
window.addEventListener('keydown', (event) => {
  if (!isTalkKey(event)) return;
  event.preventDefault();
  if (!event.repeat) pressToTalk();
});
window.addEventListener('keyup', (event) => {
  if (!isTalkKey(event)) return;
  event.preventDefault();
  releaseToSend();
});
window.addEventListener('blur', releaseToSend);
typed.addEventListener('submit', (event) => {
  event.preventDefault();
  const text = typedText.value.trim();
  if (text === '') return;
  unlockAudio();
  const cutOff = agentTalking;
  muteAgent();
  send(text, cutOff);
  typedText.value = '';
});
