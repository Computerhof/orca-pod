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

/** Lines that only fit a part of the day. They join the mood's other lines then, so an orca
 *  speaks of the hour now and again, not every time. */
export type Timed = Record<'morning' | 'evening' | 'night', Partial<Record<Mood, readonly string[]>>>

const DE_TIMED: Timed = {
  morning: {
    working: ['Früher Wal fängt den Fisch.', 'Erst mal wach werden.', 'Guten Morgen, Schwarm.'],
    finished: ['Vor dem Frühstück fertig.', 'Der Tag fängt gut an.'],
    dozing: ['Noch nicht ganz wach.', 'Zu früh für mich.']
  },
  evening: {
    working: ['Den noch, dann Schluss.', 'Die Sonne geht, ich bleib.', 'Abendbrot muss warten.'],
    finished: ['Pünktlich zum Sonnenuntergang.', 'Schöner Abend dafür.'],
    dozing: ['Schön, so ein Abendrot.', 'Langsam wird es still.']
  },
  night: {
    working: ['Nachtschicht.', 'Schläft hier keiner?', 'Im Dunkeln jagt es sich gut.', 'Der Mond schaut zu.'],
    eager: ['Es ist mitten in der Nacht.', 'Morgen bin ich müde.'],
    asking: ['Bist du noch wach?', 'Psst … eine Frage.'],
    finished: ['Fertig. Gute Nacht.', 'Jetzt aber ins Bett.'],
    dozing: ['Gute Nacht.', 'Mond an, Wal aus.', 'Schlaft gut, alle.']
  }
}

const EN_TIMED: Timed = {
  morning: {
    working: ['Early whale gets the fish.', 'Still waking up.', 'Morning, school.'],
    finished: ['Done before breakfast.', 'Good start to the day.'],
    dozing: ['Not quite awake yet.', 'Too early for me.']
  },
  evening: {
    working: ['This one, then I stop.', 'Sun leaves, I stay.', 'Dinner has to wait.'],
    finished: ['Done by sunset.', 'Lovely evening for it.'],
    dozing: ['Nice sunset, that.', 'Getting quiet now.']
  },
  night: {
    working: ['Night shift.', 'Does nobody sleep here?', 'Good hunting in the dark.', 'The moon is watching.'],
    eager: ['It is the middle of the night.', 'I will be tired tomorrow.'],
    asking: ['Are you still up?', 'Psst … a question.'],
    finished: ['Done. Good night.', 'Off to bed now.'],
    dozing: ['Good night.', 'Moon on, whale off.', 'Sleep well, everyone.']
  }
}

export function sayingsOf(lang: 'de' | 'en'): Sayings {
  return lang === 'de' ? DE : EN
}

export function timedOf(lang: 'de' | 'en'): Timed {
  return lang === 'de' ? DE_TIMED : EN_TIMED
}

/** One line for the mood; `pick` is a number from 0 up to (not including) 1. `also` are lines
 *  that fit right now on top of the mood's own. */
export function sayingFor(
  sayings: Sayings,
  mood: Mood,
  pick: number,
  also: readonly string[] = []
): string | null {
  const lines = [...sayings[mood], ...also]
  return lines[Math.min(lines.length - 1, Math.floor(Math.max(0, pick) * lines.length))] ?? null
}
