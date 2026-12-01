// What an orca thinks out loud. Pure: no Orca API, no DOM. The lines know nothing about what
// the agent really does (the Pod reads no terminal text); they fit the mood, not the task.

/** The moment a line belongs to. */
export type Mood =
  | 'working'
  | 'eager'
  | 'asking'
  | 'impatient'
  | 'finished'
  | 'dozing'
  | 'failed'
  /** Someone else just breached. */
  | 'cheer'
  /** Someone else just sank. */
  | 'ouch'
  | 'boat'
  | 'seal'
  | 'jelly'
  /** A helper at work: a session Orca runs by itself. */
  | 'helping'

export type Sayings = Record<Mood, readonly string[]>

/** A thought bubble is small: a line longer than this does not fit. */
export const MAX_SAYING = 30

const DE: Sayings = {
  working: [
    'Nur noch ein Fisch …',
    'Gleich hab ich ihn.',
    'Hering oder Makrele?',
    'Wo war ich?',
    'Das kompiliert bestimmt.',
    'Ich jage, also bin ich.',
    'Tests? Welche Tests?',
    'Noch ein Schwarm, dann Pause.',
    'Nicht stören, ich denke.',
    'Läuft. Schwimmt. Passt.'
  ],
  eager: [
    'Seit Stunden nur Sardinen.',
    'Ich geb nicht auf.',
    'Der Schwarm wird nie kleiner.',
    'Wer hat das bestellt?',
    'Kaffee wäre jetzt gut.'
  ],
  asking: ['Hallo?', 'Kuckuck!', 'Nur eine kleine Frage …', 'Hast du kurz?', 'Ich seh dich doch.'],
  impatient: ['HALLO?!', 'Ich warte …', 'Noch da?', 'Soll ich raten?', 'Klopf, klopf.', 'Ich kann auch lauter.'],
  finished: ['Feierabend.', 'Lief doch.', 'Fertig. Applaus?', 'War ich gut?', 'Nächster bitte.', 'Sauber gelandet.'],
  dozing: ['Zzz … Fisch …', 'Fünf Minuten noch.', 'Weck mich, wenn was ist.', 'Träume von Lachs.'],
  failed: ['Aua.', 'Das war der Fisch.', 'Ich lieg hier gut.', 'Lag am Wasser.', 'Bei mir lief es.'],
  cheer: ['Schön gesprungen!', 'Angeber.', '10 Punkte!', 'Das kann ich auch.', 'Platsch.'],
  ouch: ['Autsch.', 'Kopf hoch.', 'Passiert den Besten.', 'Oh.'],
  boat: ['Touristen.', 'Winkt mal alle.', 'Schon wieder die.'],
  seal: ['Snack?', 'Na, du?', 'Nur gucken.'],
  jelly: ['Nicht essbar.', 'Glibber.', 'Die schon wieder.'],
  helping: ['Bin schon dran!', 'Wird erledigt.', 'Ich mach das.', 'Gleich fertig, Chef.', 'Zack, zack.', 'Kein Problem.']
}

const EN: Sayings = {
  working: [
    'Just one more fish …',
    'Almost got it.',
    'Herring or mackerel?',
    'Where was I?',
    'It will compile.',
    'I hunt, therefore I am.',
    'Tests? What tests?',
    'One more school, then lunch.',
    'Shh, thinking.',
    'Runs. Swims. Fine.'
  ],
  eager: [
    'Sardines for hours.',
    'Not giving up.',
    'This school never ends.',
    'Who ordered this?',
    'Coffee would be nice.'
  ],
  asking: ['Hello?', 'Peekaboo!', 'Just a tiny question …', 'Got a second?', 'I can see you.'],
  impatient: ['HELLO?!', 'Still waiting …', 'Anyone there?', 'Shall I guess?', 'Knock, knock.', 'I can be louder.'],
  finished: ['Done for the day.', 'Went well.', 'Done. Applause?', 'Was I good?', 'Next, please.', 'Stuck the landing.'],
  dozing: ['Zzz … fish …', 'Five more minutes.', 'Wake me if needed.', 'Dreaming of salmon.'],
  failed: ['Ouch.', 'It was the fish.', 'Comfy down here.', 'Blame the water.', 'Worked for me.'],
  cheer: ['Nice jump!', 'Show-off.', '10 points!', 'I can do that too.', 'Splash.'],
  ouch: ['Ouch.', 'Chin up.', 'Happens to the best.', 'Oh.'],
  boat: ['Tourists.', 'Everybody wave.', 'Them again.'],
  seal: ['Snack?', 'Well, hello.', 'Just looking.'],
  jelly: ['Not edible.', 'Wobbly.', 'That one again.'],
  helping: ['On it!', 'Consider it done.', 'Leave it to me.', 'Nearly there, boss.', 'Chop, chop.', 'No problem.']
}

export function sayingsOf(lang: 'de' | 'en'): Sayings {
  return lang === 'de' ? DE : EN
}

/** One line for the mood; `pick` is a number from 0 up to (not including) 1. */
export function sayingFor(sayings: Sayings, mood: Mood, pick: number): string | null {
  const lines = sayings[mood]
  return lines[Math.min(lines.length - 1, Math.floor(Math.max(0, pick) * lines.length))] ?? null
}
