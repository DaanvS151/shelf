/** The log of this phone (diary.ts) in words for people. What a line says exactly is behind a tap. */
import type { Kind, Line } from './diary';
import { plural, volumeNumber } from './text';

const PREVIEW = import.meta.env.MODE === 'demo';

/** These are no problems. They are in the log to understand the others. */
const FACTS: Kind[] = ['phone', 'scan', 'room', 'reload'];
const SLOW_ROOM = 20; // pictures a second
export const isProblem = ({ kind, facts }: Line) => (kind === 'scan' ? facts.how === 'failed' : kind === 'room' ? Number(facts.fps ?? 60) < SLOW_ROOM : !FACTS.includes(kind));

const SCREENS: Record<string, string> = {
  home: 'Home',
  books: 'All books',
  book: 'A book',
  'all-series': 'All series',
  series: 'A series',
  author: 'A writer',
  unit: 'A bookcase',
  shelf: 'A shelf',
  item: 'A spine',
  explore: '3D room',
  popup: 'A pop-up book',
  popups: 'Pop-up books',
  genres: 'Genres',
  genre: 'A genre',
  surprise: 'Surprise me',
  blind: 'Blind date',
  colours: 'By colour',
  years: 'Through time',
  bookcases: 'Bookcases',
  scan: 'Scan',
  'scan-session': 'Scanning a shelf',
  review: 'Books to check',
  unnamed: 'Books without a name',
  find: 'Find a book',
  lens: 'Camera',
  typed: 'Do I have it?',
  taste: 'Tell your librarian what you like',
  next: 'What next?',
  ask: 'Librarian',
  chats: 'Chats',
  librarians: 'The librarians',
  more: 'Settings',
  you: 'What your librarians know',
  wishes: 'Wish list',
  history: 'History',
  lent: 'Lent out and away',
  people: 'People and phones',
  'new-place': 'New bookcase',
  problems: 'Problems on this phone',
};
/** Where it happened, or nothing for a screen that has no name. */
export const screenOf = ({ where }: Line) => SCREENS[where];

const asked = PREVIEW ? 'Claude' : 'The library at home';
const ANSWERS: Record<string, string> = {
  limit: `${asked} had too many questions for now`,
  permission: PREVIEW ? 'Claude may not be used here' : 'This phone wasn’t allowed to do that',
  refused: 'Something you asked for was refused',
  'too much': 'A question was too long to answer',
  'nothing said': 'An answer was empty',
  'nobody there': PREVIEW ? 'Claude can’t be used from this page' : 'The library at home didn’t answer',
  'too late': 'An answer never came',
  garbled: 'An answer couldn’t be read',
  connection: 'The connection broke',
  offline: 'There was no connection',
};
const REFUSED: Record<string, string> = {
  camera: 'The camera didn’t open',
  'camera app': 'The camera opened, but no photo came back',
  microphone: 'The microphone didn’t work',
  sound: 'An answer couldn’t be read aloud',
  '3D': 'This phone couldn’t show the 3D room',
};

const about = (seconds: unknown) => {
  const s = Math.max(1, Math.round(Number(seconds)));
  return s < 90 ? plural(s, 'second') : plural(Math.round(s / 60), 'minute');
};

/** What happened, in one line. */
export function told({ kind, facts }: Line): string {
  const { why, what, seconds } = facts;
  switch (kind) {
    case 'error':
      return 'Something in the app went wrong';
    case 'part':
      return 'A part of the app didn’t load';
    case 'answer':
      return why === 'slow' ? `An answer took ${about(seconds)}` : (ANSWERS[String(why)] ?? 'An answer didn’t come');
    case 'change':
      return why === 'not taken' ? 'A change wasn’t accepted' : 'Your changes couldn’t be saved right away';
    case 'photo':
      if (why === 'nothing found') return 'No book was found in a photo';
      if (why === 'not on this photo') return 'The book you looked for wasn’t in the photo';
      return why === 'can’t be opened' ? 'A photo couldn’t be opened' : what === 'the sharp photo' ? 'The camera gave a less sharp photo' : 'A photo couldn’t be read';
    case 'barcode':
      return why === 'nothing found' ? 'No book was found for a barcode' : 'A barcode couldn’t be looked up';
    case 'refused':
      return what === 'microphone' && why === 'heard nothing' ? 'The microphone heard nothing' : (REFUSED[String(what)] ?? 'Something wasn’t allowed');
    case 'lost':
      return 'The 3D room had to be drawn again';
    case 'plainer':
      return 'Something in the 3D room was drawn more simply';
    case 'start':
      return why === 'slow' ? `The app took ${about(seconds)} to open` : 'The app didn’t open';
    case 'freeze':
      return `The app stood still for ${about(seconds)}`;
    case 'zoom':
      return why ? 'Two fingers came together, as if the page was too large' : 'The page was zoomed in';
    case 'sideways':
      return 'The page moved sideways';
    case 'tap':
      return 'Three taps on the same spot did nothing';
    case 'reload':
      return 'The app was loaded again';
    case 'room':
      return isProblem({ kind, facts } as Line) ? 'The 3D room moved slowly' : 'You were in the 3D room';
    case 'scan':
      if (facts.how === 'undone') return 'You stopped a scan and threw it away';
      return facts.how === 'failed' ? 'A scan couldn’t be finished' : `A scan of ${plural(Number(facts.photos ?? 0), 'photo')}, ${facts.books === undefined ? 'finished' : plural(Number(facts.books), 'book')}`;
    case 'phone':
      return 'The app was opened';
    default:
      return 'Something happened'; // written by a newer version
  }
}

/** Everything the line says, for whoever repairs the app. */
export const inFull = ({ id: _, on, app, where, kind, at, last, n, facts }: Line): [name: string, is: string][] =>
  Object.entries({ kind, screen: where, first: at, last, times: n, ...facts, version: app, phone: facts.phone ? `${facts.phone} (${on})` : on }).flatMap(([name, is]): [string, string][] =>
    is === undefined || is === '' ? [] : [[name, typeof is === 'number' ? volumeNumber(is) : is]],
  );
