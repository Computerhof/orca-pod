// What an orca thinks out loud. Pure: no Orca API, no DOM. The lines know nothing about what
// the agent really does (the Pod reads no terminal text); they fit the mood, not the task.
import type { Lang } from '../i18n'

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
  | 'turtle'
  /** A helper at work: a session Orca runs by itself. */
  | 'helping'
  /** What a glimpse of the terminal showed (only with the "Read terminals" setting). */
  | 'testsRed'
  | 'testsGreen'
  | 'erroring'
  | 'committing'
  | 'installing'
  | 'building'
  | 'searching'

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
  turtle: ['Die hat Zeit.', 'Hallo, Oma.', 'Schneller geht nicht?'],
  helping: ['Bin schon dran!', 'Wird erledigt.', 'Ich mach das.', 'Gleich fertig, Chef.', 'Zack, zack.', 'Kein Problem.'],
  testsRed: ['Tests rot, Stimmung auch.', 'Das war vorhin grün.', 'Rot ist auch eine Farbe.', 'Noch mal von vorn.'],
  testsGreen: ['Alles grün!', 'Tests laufen. Ich auch.', 'Grün steht mir.', 'Na also.'],
  erroring: ['Das stand so nicht im Plan.', 'Fehler? Welcher Fehler?', 'Hoppla.', 'Moment, das krieg ich hin.'],
  committing: ['Ab damit ins Repo.', 'Commit und weg.', 'Für die Nachwelt.', 'Das bleibt jetzt so.'],
  installing: ['Noch ein Paket …', 'Das halbe Internet lädt.', 'node_modules wird satt.', 'Abhängigkeiten, überall.'],
  building: ['Es baut. Ich warte.', 'Kompiliert noch.', 'Gleich fertig gebaut.', 'Bitte nicht wackeln.'],
  searching: ['Wo steckt das nur?', 'Nadel, Heuhaufen.', 'Irgendwo muss es sein.', 'Suchen, suchen, suchen.']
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
  turtle: ['No rush there.', 'Hello, grandma.', 'Is that top speed?'],
  helping: ['On it!', 'Consider it done.', 'Leave it to me.', 'Nearly there, boss.', 'Chop, chop.', 'No problem.'],
  testsRed: ['Tests red, mood too.', 'That was green before.', 'Red is a colour too.', 'Once more from the top.'],
  testsGreen: ['All green!', 'Tests pass. So do I.', 'Green suits me.', 'There we go.'],
  erroring: ['That was not the plan.', 'Error? What error?', 'Whoops.', 'Hang on, I can fix it.'],
  committing: ['Off to the repo.', 'Commit and gone.', 'For posterity.', 'That stays now.'],
  installing: ['One more package …', 'Half the internet loads.', 'node_modules grows.', 'Dependencies everywhere.'],
  building: ['It builds. I wait.', 'Still compiling.', 'Nearly built.', 'Nobody move.'],
  searching: ['Where is it hiding?', 'Needle, haystack.', 'It must be somewhere.', 'Search, search, search.']
}

const FR: Sayings = {
  working: [
    'Encore un poisson …',
    'Je le tiens presque.',
    'Hareng ou maquereau ?',
    'J’en étais où ?',
    'Ça compilera, promis.',
    'Je chasse, donc je suis.',
    'Des tests ? Quels tests ?',
    'Un banc, puis la pause.',
    'Chut, je réfléchis.',
    'Ça tourne. Ça nage. Ça va.'
  ],
  eager: [
    'Des sardines, encore.',
    'Je n’abandonne pas.',
    'Ce banc ne finit jamais.',
    'Qui a commandé ça ?',
    'Un café serait bienvenu.'
  ],
  asking: ['Allô ?', 'Coucou !', 'Juste une petite question …', 'Tu as une minute ?', 'Je te vois, tu sais.'],
  impatient: ['ALLÔ ?!', 'J’attends …', 'Y a quelqu’un ?', 'Je devine ?', 'Toc, toc.', 'Je peux crier plus fort.'],
  finished: ['Journée finie.', 'Ça s’est bien passé.', 'Fini. Des applaudissements ?', 'J’étais bonne ?', 'Au suivant.', 'Atterrissage parfait.'],
  dozing: ['Zzz … poisson …', 'Cinq minutes de plus.', 'Réveille-moi si besoin.', 'Je rêve de saumon.'],
  failed: ['Aïe.', 'C’était le poisson.', 'Je suis bien, ici.', 'C’est la faute de l’eau.', 'Chez moi, ça marchait.'],
  cheer: ['Beau saut !', 'Frimeur.', '10 points !', 'Moi aussi, je sais.', 'Plouf.'],
  ouch: ['Outch.', 'Courage.', 'Ça arrive aux meilleurs.', 'Oh.'],
  boat: ['Des touristes.', 'Tous, faites coucou.', 'Encore eux.'],
  seal: ['Un petit creux ?', 'Tiens, salut.', 'Je regarde, c’est tout.'],
  jelly: ['Pas comestible.', 'Gluant.', 'Encore celle-là.'],
  turtle: ['Elle a le temps.', 'Salut, mamie.', 'C’est sa vitesse max ?'],
  helping: ['J’y suis !', 'C’est comme fait.', 'Laisse-moi faire.', 'Presque fini, chef.', 'Hop, hop.', 'Aucun souci.'],
  testsRed: ['Tests rouges, moral aussi.', 'C’était vert avant.', 'Le rouge est une couleur.', 'On reprend depuis le début.'],
  testsGreen: ['Tout est vert !', 'Tests OK. Moi aussi.', 'Le vert me va bien.', 'Voilà.'],
  erroring: ['Ce n’était pas prévu.', 'Erreur ? Quelle erreur ?', 'Oups.', 'Une seconde, je gère.'],
  committing: ['Direction le dépôt.', 'Commit et file.', 'Pour la postérité.', 'Ça reste comme ça.'],
  installing: ['Encore un paquet …', 'Tout Internet se charge.', 'node_modules grossit.', 'Des dépendances partout.'],
  building: ['Ça build. J’attends.', 'Ça compile encore.', 'Bientôt construit.', 'Personne ne bouge.'],
  searching: ['Où est-ce caché ?', 'Aiguille, meule de foin.', 'Ça doit être quelque part.', 'Chercher, chercher …']
}

const ES: Sayings = {
  working: [
    'Solo un pez más …',
    'Ya casi lo tengo.',
    '¿Arenque o caballa?',
    '¿Por dónde iba?',
    'Compilará, seguro.',
    'Cazo, luego existo.',
    '¿Pruebas? ¿Qué pruebas?',
    'Un banco más y paro.',
    'Shh, estoy pensando.',
    'Corre. Nada. Vale.'
  ],
  eager: ['Horas de sardinas.', 'No me rindo.', 'Este banco no acaba.', '¿Quién pidió esto?', 'Un café vendría bien.'],
  asking: ['¿Hola?', '¡Cucú!', 'Una preguntita nada más …', '¿Tienes un segundo?', 'Te estoy viendo.'],
  impatient: ['¡¿HOLA?!', 'Sigo esperando …', '¿Hay alguien?', '¿Adivino?', 'Toc, toc.', 'Puedo gritar más.'],
  finished: ['Jornada terminada.', 'Salió bien.', 'Listo. ¿Aplausos?', '¿Lo hice bien?', 'El siguiente, por favor.', 'Aterrizaje perfecto.'],
  dozing: ['Zzz … pez …', 'Cinco minutos más.', 'Despiértame si hace falta.', 'Sueño con salmón.'],
  failed: ['Ay.', 'Fue el pez.', 'Aquí estoy cómoda.', 'Culpa del agua.', 'A mí me funcionaba.'],
  cheer: ['¡Buen salto!', 'Presumido.', '¡10 puntos!', 'Yo también puedo.', 'Chof.'],
  ouch: ['Uf, qué dolor.', 'Ánimo.', 'Le pasa al mejor.', 'Oh.'],
  boat: ['Turistas.', 'Saluden todos.', 'Otra vez ellos.'],
  seal: ['¿Un tentempié?', 'Vaya, hola.', 'Solo miro.'],
  jelly: ['No se come.', 'Gelatinosa.', 'Esa otra vez.'],
  turtle: ['Ella sin prisa.', 'Hola, abuela.', '¿No va más rápido?'],
  helping: ['¡En ello!', 'Dalo por hecho.', 'Yo me encargo.', 'Casi listo, jefe.', 'Ahora mismo.', 'Sin problema.'],
  testsRed: ['Pruebas rojas, humor rojo.', 'Antes estaba en verde.', 'El rojo también es color.', 'Otra vez desde el principio.'],
  testsGreen: ['¡Todo en verde!', 'Pasan las pruebas. Y yo.', 'El verde me sienta bien.', 'Así me gusta.'],
  erroring: ['Eso no estaba previsto.', '¿Error? ¿Qué error?', 'Ups.', 'Espera, esto lo arreglo.'],
  committing: ['Al repositorio con él.', 'Commit y listo.', 'Para la posteridad.', 'Esto ya no cambia.'],
  installing: ['Otro paquete más …', 'Medio internet se descarga.', 'node_modules engorda.', 'Dependencias por doquier.'],
  building: ['Está compilando. Espero.', 'Aún compilando.', 'Casi construido.', 'Que nadie se mueva.'],
  searching: ['¿Dónde se esconde?', 'Aguja en un pajar.', 'Tiene que estar por ahí.', 'Buscar y buscar …']
}

const IT: Sayings = {
  working: [
    'Ancora un pesce …',
    'Quasi preso.',
    'Aringa o sgombro?',
    'Dov’ero rimasta?',
    'Compilerà, di sicuro.',
    'Caccio, dunque sono.',
    'Test? Quali test?',
    'Un branco e poi pausa.',
    'Shh, sto pensando.',
    'Gira. Nuota. Va bene.'
  ],
  eager: ['Ore di sole sardine.', 'Non mollo.', 'Questo branco non finisce.', 'Chi l’ha ordinato?', 'Un caffè ci vorrebbe.'],
  asking: ['Ehi?', 'Cucù!', 'Solo una domandina …', 'Hai un attimo?', 'Ti vedo, sai.'],
  impatient: ['EHI?!', 'Sto ancora aspettando …', 'C’è qualcuno?', 'Provo a indovinare?', 'Toc, toc.', 'Posso urlare più forte.'],
  finished: ['Giornata finita.', 'È andata bene.', 'Fatto. Applausi?', 'Sono stata brava?', 'Il prossimo, grazie.', 'Atterraggio perfetto.'],
  dozing: ['Zzz … pesce …', 'Ancora cinque minuti.', 'Svegliami se serve.', 'Sogno il salmone.'],
  failed: ['Ahi.', 'Era colpa del pesce.', 'Qui sto comoda.', 'Colpa dell’acqua.', 'A me funzionava.'],
  cheer: ['Bel salto!', 'Che sbruffone.', '10 punti!', 'Lo so fare anch’io.', 'Splash.'],
  ouch: ['Ahia.', 'Su con la vita.', 'Capita ai migliori.', 'Oh.'],
  boat: ['Turisti.', 'Salutate tutti.', 'Di nuovo loro.'],
  seal: ['Uno spuntino?', 'Oh, ciao.', 'Sto solo guardando.'],
  jelly: ['Non si mangia.', 'Gelatinosa.', 'Ancora quella.'],
  turtle: ['Lei ha tempo.', 'Ciao, nonna.', 'Più veloce non va?'],
  helping: ['Ci penso io!', 'Considera fatto.', 'Lascia fare a me.', 'Quasi finito, capo.', 'Subito, subito.', 'Nessun problema.'],
  testsRed: ['Test rossi, umore pure.', 'Prima era verde.', 'Il rosso è un colore.', 'Di nuovo da capo.'],
  testsGreen: ['Tutto verde!', 'Test ok. Anch’io.', 'Il verde mi dona.', 'Ecco fatto.'],
  erroring: ['Non era previsto.', 'Errore? Quale errore?', 'Ops.', 'Un attimo, lo sistemo.'],
  committing: ['Via nel repository.', 'Commit e via.', 'Per i posteri.', 'Ora resta così.'],
  installing: ['Un altro pacchetto …', 'Mezzo internet si scarica.', 'node_modules ingrassa.', 'Dipendenze ovunque.'],
  building: ['Sta compilando. Aspetto.', 'Ancora in compilazione.', 'Quasi costruito.', 'Nessuno si muova.'],
  searching: ['Dove si nasconde?', 'Ago nel pagliaio.', 'Deve essere qui intorno.', 'Cerca, cerca, cerca.']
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

const FR_TIMED: Timed = {
  morning: {
    working: ['Orque matinale, poisson frais.', 'Encore à moitié réveillée.', 'Bonjour, le banc.'],
    finished: ['Fini avant le petit-déj.', 'Bon début de journée.'],
    dozing: ['Pas encore bien réveillée.', 'Trop tôt pour moi.']
  },
  evening: {
    working: ['Celui-là, puis j’arrête.', 'Le soleil part, je reste.', 'Le dîner attendra.'],
    finished: ['Fini au coucher du soleil.', 'Belle soirée pour ça.'],
    dozing: ['Joli coucher de soleil.', 'Ça devient calme.']
  },
  night: {
    working: ['Équipe de nuit.', 'Personne ne dort ici ?', 'On chasse bien dans le noir.', 'La lune regarde.'],
    eager: ['Il est minuit passé.', 'Demain, je serai crevée.'],
    asking: ['Tu ne dors pas ?', 'Psst … une question.'],
    finished: ['Fini. Bonne nuit.', 'Allez, au lit.'],
    dozing: ['Bonne nuit.', 'Lune levée, baleine couchée.', 'Dormez bien, tous.']
  }
}

const ES_TIMED: Timed = {
  morning: {
    working: ['La orca madrugadora pesca.', 'Aún despertando.', 'Buenos días, banco.'],
    finished: ['Listo antes del desayuno.', 'Buen comienzo de día.'],
    dozing: ['Aún no estoy despierta.', 'Es muy temprano.']
  },
  evening: {
    working: ['Este y lo dejo.', 'Se va el sol, yo sigo.', 'La cena puede esperar.'],
    finished: ['Listo al atardecer.', 'Buena tarde para esto.'],
    dozing: ['Qué bonito atardecer.', 'Ya se hace el silencio.']
  },
  night: {
    working: ['Turno de noche.', '¿Aquí no duerme nadie?', 'De noche se caza bien.', 'La luna nos mira.'],
    eager: ['Es plena madrugada.', 'Mañana estaré rendida.'],
    asking: ['¿Sigues despierto?', 'Psst … una pregunta.'],
    finished: ['Listo. Buenas noches.', 'Ahora sí, a la cama.'],
    dozing: ['Buenas noches.', 'Luna arriba, ballena abajo.', 'Que durmáis bien.']
  }
}

const IT_TIMED: Timed = {
  morning: {
    working: ['Chi si sveglia, pesca.', 'Mi sto ancora svegliando.', 'Buongiorno, branco.'],
    finished: ['Finito prima di colazione.', 'Bell’inizio di giornata.'],
    dozing: ['Non sono ancora sveglia.', 'È troppo presto.']
  },
  evening: {
    working: ['Questo e poi basta.', 'Il sole cala, io resto.', 'La cena può aspettare.'],
    finished: ['Finito al tramonto.', 'Bella serata per questo.'],
    dozing: ['Bel tramonto, questo.', 'Si fa silenzio ormai.']
  },
  night: {
    working: ['Turno di notte.', 'Qui non dorme nessuno?', 'Al buio si caccia bene.', 'La luna ci guarda.'],
    eager: ['È notte fonda.', 'Domani sarò stanca.'],
    asking: ['Sei ancora sveglio?', 'Psst … una domanda.'],
    finished: ['Fatto. Buonanotte.', 'Ora a letto, però.'],
    dozing: ['Buonanotte.', 'Luna su, balena giù.', 'Dormite bene, tutti.']
  }
}

const SAYINGS: Record<Lang, Sayings> = { de: DE, en: EN, fr: FR, es: ES, it: IT }
const TIMED: Record<Lang, Timed> = { de: DE_TIMED, en: EN_TIMED, fr: FR_TIMED, es: ES_TIMED, it: IT_TIMED }

export function sayingsOf(lang: Lang): Sayings {
  return SAYINGS[lang]
}

export function timedOf(lang: Lang): Timed {
  return TIMED[lang]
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
