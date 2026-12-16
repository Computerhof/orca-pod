// Every sentence the Pod says, in German, English, French, Spanish and Italian. Pure: no Orca API, no DOM.
import type { Day } from './core/day'
import type { Feat } from './core/feats'
import { needsYou } from './core/behavior'
import type { Finding } from './core/cleaner'
import type { Agent, Summary } from './core/types'
import { vendorOf } from './core/vendor'

/** The languages the Pod speaks: the one list every other language table is checked against. */
export const LANGS = ['de', 'en', 'fr', 'es', 'it'] as const
export type Lang = (typeof LANGS)[number]

/** Orca's locale is a BCP-47 tag; speakers of a language the Pod knows get it, everyone else English. */
export function langOf(locale: string | null | undefined): Lang {
  const primary = locale?.toLowerCase().split(/[-_]/)[0]
  return LANGS.find((lang) => lang === primary) ?? 'en'
}

/** French, Spanish, Italian and German write a decimal comma. */
function decimalComma(lang: Lang): boolean {
  return lang !== 'en'
}

const RAW = {
  de: {
    empty: 'Kein Orca unterwegs',
    orcas: (n: number) => (n === 1 ? '1 Orca' : `${n} Orcas`),
    working: (n: number) => (n === 1 ? '1 jagt' : `${n} jagen`),
    blocked: (n: number) => (n === 1 ? '1 wartet auf dich' : `${n} warten auf dich`),
    succeeded: (n: number) => `${n} fertig`,
    failed: (n: number) => `${n} gescheitert`,
    ended: (n: number) => (n === 1 ? '1 ruht' : `${n} ruhen`),
    workspaces: (n: number) => (n === 1 ? '1 Workspace' : `${n} Workspaces`),
    project: { label: 'Projekt', all: 'Alle Projekte' },
    notify: (name: string) => `${name} braucht dich`,
    go: { click: 'Klick: zum Agenten', double: 'Doppelklick: zum Agenten' },
    cleaner: {
      name: 'Putzerfisch',
      clean: 'Alles sauber.',
      today: (parts: string) => `Heute: ${parts}`,
      feats: 'Erfolge',
      week: (ended: number, failed: number) => `Letzte 7 Tage: ${ended} beendet, davon ${failed} gescheitert`,
      asked: (n: number) => (n === 1 ? '1 Rückfrage' : `${n} Rückfragen`),
      found: (n: number) => (n === 1 ? '1 Hinweis' : `${n} Hinweise`),
      forgotten: (name: string, time: string) => `${name} wartet seit ${time} auf dich`,
      stuck: (name: string, time: string) => `${name} jagt, aber seit ${time} ohne Lebenszeichen`,
      interrupted: (name: string, time: string) => `${name} wurde vor ${time} mitten in der Arbeit beendet`,
      resume: 'Wieder aufnehmen',
      resuming: 'Wird wieder aufgenommen …',
      notResumed: 'Die Sitzung ließ sich nicht aufnehmen.',
      notice: (name: string) => `${name} meldet im Terminal ein Update: neu starten`,
      tokens: (amount: string) => `${amount} Tokens`,
      units: ['Tsd.', 'Mio.', 'Mrd.'],
      automations: 'Automationen',
      inTime: (name: string, time: string) => `${name} in ${time}`,
      weeklyPrompt:
        'Wöchentlicher Aufräum-Lauf des Pods. Prüfe, welche Orca-Workspaces (Git-Worktrees) seit über 30 Tagen unberührt sind und gefahrlos entfernt werden könnten: `orca workspace cleanup preview` zeigt, was Orcas Aufräumregeln entfernen würden (nur die Vorschau, nicht ausführen), und Git zeigt je Worktree uncommittete Änderungen, nicht gepushte Commits und ob der Branch gemergt ist. Prüfe außerdem, wie viel Plattenplatz frei ist. Entferne und beende nichts: Schreibe nur eine kurze Liste mit Zustand, Größe und Empfehlung.',
      outdated: (name: string, runs: string, installed: string) =>
        `${name} läuft noch mit ${runs}, installiert ist ${installed}: neu starten`,
      memory: (free: string, total: string) => `Arbeitsspeicher knapp: ${free} von ${total} frei`,
      disk: (free: string, total: string) => `Platte fast voll: ${free} von ${total} frei`,
      dormant: (n: number, names: string, time: string) =>
        n === 1
          ? `Workspace ${names} seit ${time} unberührt`
          : `${n} Workspaces seit über 30 Tagen unberührt, der älteste seit ${time} (${names})`,
      dormantPrompt: (n: number, names: string) =>
        `In Orca liegen ${n} Workspaces (Git-Worktrees), die seit über 30 Tagen niemand angefasst hat, darunter: ${names}. Prüfe, welche gefahrlos entfernt werden können: \`orca workspace cleanup preview\` zeigt, was Orcas Aufräumregeln entfernen würden (nur die Vorschau, nicht ausführen), und Git zeigt je Worktree uncommittete Änderungen, nicht gepushte Commits und ob der Branch gemergt ist. Entferne nichts ohne meine ausdrückliche Zustimmung: Lege mir zuerst eine Liste mit Zustand, Größe und Empfehlung vor.`,
      tidy: 'Aufräum-Bot',
      starting: 'Bot wird gestartet …',
      restart: 'Neu starten',
      restarting: 'Wird neu gestartet …',
      notRestarted: 'Der Neustart hat nicht geklappt.',
      failed: 'Der Bot ließ sich nicht starten.',
      prompt: {
        memory: (free: string, total: string) =>
          `Der Arbeitsspeicher dieses Rechners ist knapp: ${free} von ${total} frei. Finde heraus, welche Prozesse am meisten belegen und welche davon entbehrlich sind (vergessene Dev-Server, Build-Prozesse, verwaiste Node- oder Docker-Prozesse). Wenn die Orca-Kommandozeile da ist, zeigt \`orca diagnostics memory\`, was Orca und seine Terminals belegen. Beende nichts ohne meine ausdrückliche Zustimmung: Lege mir zuerst eine Liste mit Belegung und Empfehlung vor.`,
        disk: (free: string, total: string) =>
          `Der Plattenplatz dieses Rechners ist knapp: ${free} von ${total} frei. Finde heraus, was am meisten Platz belegt und entbehrlich ist (alte Git-Worktrees, node_modules, Build-Ordner, Caches, temporäre Dateien, Docker-Images). Wenn die Orca-Kommandozeile da ist, zeigt \`orca workspace cleanup preview\`, welche Workspaces Orcas Aufräumregeln entfernen würden (nur die Vorschau, nicht ausführen). Lösche nichts ohne meine ausdrückliche Zustimmung: Lege mir zuerst eine Liste mit Größe und Empfehlung vor.`
      },
      stale: (name: string, time: string) => `${name} ist seit ${time} fertig und noch offen`,
      go: 'Hin',
      done: 'Erledigt',
      close: 'Schließen'
    },
    feat: {
      nightShift: ['Nachtschicht', 'Ein Durchgang endete mitten in der Nacht.'],
      earlyBird: ['Früher Wal', 'Ein Durchgang endete vor sieben Uhr früh.'],
      greenWave: ['Grüne Welle', 'Zehn Durchgänge am Stück ohne Fehlschlag.'],
      busyDay: ['Großer Fang', '25 Durchgänge an einem Tag.'],
      fullHouse: ['Volles Becken', 'Fünf Orcas jagten zugleich.'],
      steadyWeek: ['Ganze Woche', 'Sieben Tage am Stück wurde etwas fertig.']
    } satisfies Record<Feat, readonly [string, string]>,
    state: {
      working: 'jagt',
      blocked: 'braucht dich',
      waiting: 'fragt dich',
      success: 'fertig',
      failure: 'gescheitert',
      helper: 'Helfer',
      crew: 'Subagenten arbeiten noch',
      ended: 'ruht'
    }
  },
  en: {
    empty: 'No orca in sight',
    orcas: (n: number) => (n === 1 ? '1 orca' : `${n} orcas`),
    working: (n: number) => `${n} hunting`,
    blocked: (n: number) => (n === 1 ? '1 waiting for you' : `${n} waiting for you`),
    succeeded: (n: number) => `${n} done`,
    failed: (n: number) => `${n} failed`,
    ended: (n: number) => `${n} resting`,
    workspaces: (n: number) => (n === 1 ? '1 workspace' : `${n} workspaces`),
    project: { label: 'Project', all: 'All projects' },
    notify: (name: string) => `${name} needs you`,
    go: { click: 'Click: go to the agent', double: 'Double click: go to the agent' },
    cleaner: {
      name: 'Cleaner fish',
      clean: 'All clean.',
      today: (parts: string) => `Today: ${parts}`,
      feats: 'Feats',
      week: (ended: number, failed: number) => `Last 7 days: ${ended} ended, ${failed} of them failed`,
      asked: (n: number) => (n === 1 ? '1 question' : `${n} questions`),
      found: (n: number) => (n === 1 ? '1 note' : `${n} notes`),
      forgotten: (name: string, time: string) => `${name} has waited ${time} for you`,
      stuck: (name: string, time: string) => `${name} hunts, but gave no sign of life for ${time}`,
      interrupted: (name: string, time: string) => `${name} was ended ${time} ago in the middle of its work`,
      resume: 'Resume',
      resuming: 'Resuming …',
      notResumed: 'The session could not be resumed.',
      notice: (name: string) => `${name} reports an update in its terminal: restart it`,
      tokens: (amount: string) => `${amount} tokens`,
      units: ['k', 'M', 'B'],
      automations: 'Automations',
      inTime: (name: string, time: string) => `${name} in ${time}`,
      weeklyPrompt:
        'The Pod\'s weekly tidy-up. Check which Orca workspaces (Git worktrees) have lain untouched for over 30 days and could safely be removed: `orca workspace cleanup preview` shows what Orca\'s cleanup rules would remove (the preview only, do not run it), and Git shows for each worktree uncommitted changes, unpushed commits and whether the branch is merged. Also check how much disk space is free. Remove and end nothing: only write a short list with state, size and recommendation.',
      outdated: (name: string, runs: string, installed: string) =>
        `${name} still runs ${runs}, installed is ${installed}: restart it`,
      memory: (free: string, total: string) => `Short of memory: ${free} of ${total} free`,
      disk: (free: string, total: string) => `Disk nearly full: ${free} of ${total} free`,
      dormant: (n: number, names: string, time: string) =>
        n === 1
          ? `Workspace ${names} untouched for ${time}`
          : `${n} workspaces untouched for over 30 days, the oldest for ${time} (${names})`,
      dormantPrompt: (n: number, names: string) =>
        `Orca holds ${n} workspaces (Git worktrees) nobody has touched for over 30 days, among them: ${names}. Check which can go safely: \`orca workspace cleanup preview\` shows what Orca's cleanup rules would remove (the preview only, do not run them), and Git shows for each worktree uncommitted changes, unpushed commits and whether its branch is merged. Remove nothing without my explicit consent: first show me a list with state, size and a recommendation.`,
      tidy: 'Tidy-up bot',
      starting: 'Starting the bot …',
      restart: 'Restart',
      restarting: 'Restarting …',
      notRestarted: 'The restart did not work.',
      failed: 'The bot could not be started.',
      prompt: {
        memory: (free: string, total: string) =>
          `This machine is short of memory: ${free} of ${total} free. Find out which processes use the most and which of them can go (forgotten dev servers, build processes, orphaned Node or Docker processes). If the Orca command line is there, \`orca diagnostics memory\` shows what Orca and its terminals use. End nothing without my explicit consent: first show me a list with usage and a recommendation.`,
        disk: (free: string, total: string) =>
          `This machine is short of disk space: ${free} of ${total} free. Find out what uses the most space and can go (old Git worktrees, node_modules, build folders, caches, temporary files, Docker images). If the Orca command line is there, \`orca workspace cleanup preview\` shows which workspaces Orca's cleanup rules would remove (the preview only, do not run them). Delete nothing without my explicit consent: first show me a list with sizes and a recommendation.`
      },
      stale: (name: string, time: string) => `${name} finished ${time} ago and is still open`,
      go: 'Go',
      done: 'Done',
      close: 'Close'
    },
    feat: {
      nightShift: ['Night shift', 'A turn ended in the middle of the night.'],
      earlyBird: ['Early whale', 'A turn ended before seven in the morning.'],
      greenWave: ['Green wave', 'Ten turns in a row without a failure.'],
      busyDay: ['Big catch', '25 turns in one day.'],
      fullHouse: ['Full house', 'Five orcas hunted at once.'],
      steadyWeek: ['Whole week', 'Something got done seven days in a row.']
    } satisfies Record<Feat, readonly [string, string]>,
    state: {
      working: 'hunting',
      blocked: 'needs you',
      waiting: 'asks you',
      success: 'done',
      failure: 'failed',
      helper: 'helper',
      crew: 'subagents still at work',
      ended: 'resting'
    }
  },
  fr: {
    empty: 'Aucune orque en vue',
    orcas: (n: number) => (n === 1 ? '1 orque' : `${n} orques`),
    working: (n: number) => (n === 1 ? '1 chasse' : `${n} chassent`),
    blocked: (n: number) => (n === 1 ? '1 t’attend' : `${n} t’attendent`),
    succeeded: (n: number) => (n === 1 ? '1 terminé' : `${n} terminés`),
    failed: (n: number) => (n === 1 ? '1 échoué' : `${n} échoués`),
    ended: (n: number) => `${n} au repos`,
    workspaces: (n: number) => (n === 1 ? '1 workspace' : `${n} workspaces`),
    project: { label: 'Projet', all: 'Tous les projets' },
    notify: (name: string) => `${name} a besoin de toi`,
    go: { click: 'Clic : aller à l’agent', double: 'Double-clic : aller à l’agent' },
    cleaner: {
      name: 'Poisson nettoyeur',
      clean: 'Tout est propre.',
      today: (parts: string) => `Aujourd’hui : ${parts}`,
      feats: 'Exploits',
      week: (ended: number, failed: number) => `7 derniers jours : ${ended} terminés, dont ${failed} échoués`,
      asked: (n: number) => (n === 1 ? '1 question' : `${n} questions`),
      found: (n: number) => (n === 1 ? '1 remarque' : `${n} remarques`),
      forgotten: (name: string, time: string) => `${name} t’attend depuis ${time}`,
      stuck: (name: string, time: string) => `${name} chasse, mais aucun signe de vie depuis ${time}`,
      interrupted: (name: string, time: string) => `${name} a été arrêté il y a ${time} en plein travail`,
      resume: 'Reprendre',
      resuming: 'Reprise en cours …',
      notResumed: 'La session n’a pas pu être reprise.',
      notice: (name: string) => `${name} signale une mise à jour dans son terminal : à redémarrer`,
      tokens: (amount: string) => `${amount} tokens`,
      units: ['k', 'M', 'Md'],
      automations: 'Automatisations',
      inTime: (name: string, time: string) => `${name} dans ${time}`,
      weeklyPrompt:
        'Rangement hebdomadaire du Pod. Vérifie quels workspaces Orca (worktrees Git) sont intacts depuis plus de 30 jours et pourraient être supprimés sans risque : `orca workspace cleanup preview` montre ce que les règles de nettoyage d’Orca supprimeraient (l’aperçu seulement, ne l’exécute pas), et Git indique pour chaque worktree les modifications non commitées, les commits non poussés et si la branche est fusionnée. Vérifie aussi combien d’espace disque est libre. Ne supprime et n’arrête rien : écris seulement une courte liste avec l’état, la taille et une recommandation.',
      outdated: (name: string, runs: string, installed: string) =>
        `${name} tourne encore sous ${runs}, la version installée est ${installed} : à redémarrer`,
      memory: (free: string, total: string) => `Mémoire presque saturée : ${free} libres sur ${total}`,
      disk: (free: string, total: string) => `Disque presque plein : ${free} libres sur ${total}`,
      dormant: (n: number, names: string, time: string) =>
        n === 1
          ? `Workspace ${names} intact depuis ${time}`
          : `${n} workspaces intacts depuis plus de 30 jours, le plus ancien depuis ${time} (${names})`,
      dormantPrompt: (n: number, names: string) =>
        `Orca contient ${n} workspaces (worktrees Git) que personne n’a touchés depuis plus de 30 jours, dont : ${names}. Vérifie lesquels peuvent être supprimés sans risque : \`orca workspace cleanup preview\` montre ce que les règles de nettoyage d’Orca supprimeraient (l’aperçu seulement, ne l’exécute pas), et Git indique pour chaque worktree les modifications non commitées, les commits non poussés et si la branche est fusionnée. Ne supprime rien sans mon accord explicite : montre-moi d’abord une liste avec l’état, la taille et une recommandation.`,
      tidy: 'Bot de rangement',
      starting: 'Démarrage du bot …',
      restart: 'Redémarrer',
      restarting: 'Redémarrage en cours …',
      notRestarted: 'Le redémarrage a échoué.',
      failed: 'Le bot n’a pas pu démarrer.',
      prompt: {
        memory: (free: string, total: string) =>
          `La mémoire de cette machine est presque saturée : ${free} libres sur ${total}. Trouve quels processus en consomment le plus et lesquels sont superflus (serveurs de développement oubliés, processus de build, processus Node ou Docker orphelins). Si la ligne de commande d’Orca est présente, \`orca diagnostics memory\` montre ce qu’Orca et ses terminaux utilisent. N’arrête rien sans mon accord explicite : montre-moi d’abord une liste avec l’utilisation et une recommandation.`,
        disk: (free: string, total: string) =>
          `L’espace disque de cette machine est presque épuisé : ${free} libres sur ${total}. Trouve ce qui occupe le plus de place et peut disparaître (anciens worktrees Git, node_modules, dossiers de build, caches, fichiers temporaires, images Docker). Si la ligne de commande d’Orca est présente, \`orca workspace cleanup preview\` montre quels workspaces les règles de nettoyage d’Orca supprimeraient (l’aperçu seulement, ne l’exécute pas). Ne supprime rien sans mon accord explicite : montre-moi d’abord une liste avec les tailles et une recommandation.`
      },
      stale: (name: string, time: string) => `${name} a terminé il y a ${time} et reste ouvert`,
      go: 'Y aller',
      done: 'Fait',
      close: 'Fermer'
    },
    feat: {
      nightShift: ['Équipe de nuit', 'Un tour s’est terminé en pleine nuit.'],
      earlyBird: ['Baleine matinale', 'Un tour s’est terminé avant sept heures du matin.'],
      greenWave: ['Vague verte', 'Dix tours d’affilée sans échec.'],
      busyDay: ['Belle prise', '25 tours en une journée.'],
      fullHouse: ['Bassin plein', 'Cinq orques ont chassé en même temps.'],
      steadyWeek: ['Semaine complète', 'Quelque chose a été terminé sept jours de suite.']
    } satisfies Record<Feat, readonly [string, string]>,
    state: {
      working: 'chasse',
      blocked: 'a besoin de toi',
      waiting: 'te pose une question',
      success: 'terminé',
      failure: 'échoué',
      helper: 'aide',
      crew: 'sous-agents encore au travail',
      ended: 'au repos'
    }
  },
  es: {
    empty: 'Ninguna orca a la vista',
    orcas: (n: number) => (n === 1 ? '1 orca' : `${n} orcas`),
    working: (n: number) => (n === 1 ? '1 caza' : `${n} cazan`),
    blocked: (n: number) => (n === 1 ? '1 te espera' : `${n} te esperan`),
    succeeded: (n: number) => (n === 1 ? '1 terminado' : `${n} terminados`),
    failed: (n: number) => (n === 1 ? '1 fallido' : `${n} fallidos`),
    ended: (n: number) => `${n} descansando`,
    workspaces: (n: number) => (n === 1 ? '1 workspace' : `${n} workspaces`),
    project: { label: 'Proyecto', all: 'Todos los proyectos' },
    notify: (name: string) => `${name} te necesita`,
    go: { click: 'Clic: ir al agente', double: 'Doble clic: ir al agente' },
    cleaner: {
      name: 'Pez limpiador',
      clean: 'Todo limpio.',
      today: (parts: string) => `Hoy: ${parts}`,
      feats: 'Logros',
      week: (ended: number, failed: number) => `Últimos 7 días: ${ended} terminados, ${failed} de ellos fallidos`,
      asked: (n: number) => (n === 1 ? '1 pregunta' : `${n} preguntas`),
      found: (n: number) => (n === 1 ? '1 aviso' : `${n} avisos`),
      forgotten: (name: string, time: string) => `${name} te espera desde hace ${time}`,
      stuck: (name: string, time: string) => `${name} caza, pero sin señales de vida desde hace ${time}`,
      interrupted: (name: string, time: string) => `${name} se detuvo hace ${time} en plena tarea`,
      resume: 'Reanudar',
      resuming: 'Reanudando …',
      notResumed: 'No se pudo reanudar la sesión.',
      notice: (name: string) => `${name} avisa de una actualización en su terminal: reiniciar`,
      tokens: (amount: string) => `${amount} tokens`,
      units: ['mil', 'M', 'mil M'],
      automations: 'Automatizaciones',
      inTime: (name: string, time: string) => `${name} en ${time}`,
      weeklyPrompt:
        'Limpieza semanal del Pod. Comprueba qué workspaces de Orca (worktrees de Git) llevan más de 30 días sin tocarse y podrían eliminarse sin riesgo: `orca workspace cleanup preview` muestra lo que eliminarían las reglas de limpieza de Orca (solo la vista previa, no la ejecutes), y Git indica por cada worktree los cambios sin confirmar, los commits sin subir y si la rama está fusionada. Comprueba también cuánto espacio libre queda en disco. No elimines ni detengas nada: escribe solo una lista breve con el estado, el tamaño y una recomendación.',
      outdated: (name: string, runs: string, installed: string) =>
        `${name} sigue con ${runs}; la versión instalada es ${installed}: reiniciar`,
      memory: (free: string, total: string) => `Memoria casi agotada: ${free} libres de ${total}`,
      disk: (free: string, total: string) => `Disco casi lleno: ${free} libres de ${total}`,
      dormant: (n: number, names: string, time: string) =>
        n === 1
          ? `Workspace ${names} sin tocar desde hace ${time}`
          : `${n} workspaces sin tocar desde hace más de 30 días, el más antiguo desde hace ${time} (${names})`,
      dormantPrompt: (n: number, names: string) =>
        `Orca guarda ${n} workspaces (worktrees de Git) que nadie ha tocado en más de 30 días, entre ellos: ${names}. Comprueba cuáles pueden eliminarse sin riesgo: \`orca workspace cleanup preview\` muestra lo que eliminarían las reglas de limpieza de Orca (solo la vista previa, no las ejecutes), y Git indica por cada worktree los cambios sin confirmar, los commits sin subir y si su rama está fusionada. No elimines nada sin mi consentimiento explícito: primero muéstrame una lista con el estado, el tamaño y una recomendación.`,
      tidy: 'Bot de limpieza',
      starting: 'Iniciando el bot …',
      restart: 'Reiniciar',
      restarting: 'Reiniciando …',
      notRestarted: 'El reinicio no funcionó.',
      failed: 'No se pudo iniciar el bot.',
      prompt: {
        memory: (free: string, total: string) =>
          `A esta máquina le queda poca memoria: ${free} libres de ${total}. Averigua qué procesos consumen más y cuáles sobran (servidores de desarrollo olvidados, procesos de compilación, procesos huérfanos de Node o Docker). Si la línea de comandos de Orca está disponible, \`orca diagnostics memory\` muestra lo que usan Orca y sus terminales. No detengas nada sin mi consentimiento explícito: primero muéstrame una lista con el uso y una recomendación.`,
        disk: (free: string, total: string) =>
          `A esta máquina le queda poco espacio en disco: ${free} libres de ${total}. Averigua qué ocupa más espacio y puede eliminarse (worktrees de Git antiguos, node_modules, carpetas de compilación, cachés, archivos temporales, imágenes de Docker). Si la línea de comandos de Orca está disponible, \`orca workspace cleanup preview\` muestra qué workspaces eliminarían las reglas de limpieza de Orca (solo la vista previa, no las ejecutes). No borres nada sin mi consentimiento explícito: primero muéstrame una lista con los tamaños y una recomendación.`
      },
      stale: (name: string, time: string) => `${name} terminó hace ${time} y sigue abierto`,
      go: 'Ir',
      done: 'Hecho',
      close: 'Cerrar'
    },
    feat: {
      nightShift: ['Turno de noche', 'Un turno terminó en plena noche.'],
      earlyBird: ['Ballena madrugadora', 'Un turno terminó antes de las siete de la mañana.'],
      greenWave: ['Ola verde', 'Diez turnos seguidos sin fallos.'],
      busyDay: ['Gran captura', '25 turnos en un día.'],
      fullHouse: ['Acuario lleno', 'Cinco orcas cazaron a la vez.'],
      steadyWeek: ['Semana completa', 'Algo se terminó siete días seguidos.']
    } satisfies Record<Feat, readonly [string, string]>,
    state: {
      working: 'caza',
      blocked: 'te necesita',
      waiting: 'te pregunta',
      success: 'terminado',
      failure: 'fallido',
      helper: 'ayudante',
      crew: 'subagentes aún trabajando',
      ended: 'descansando'
    }
  },
  it: {
    empty: 'Nessuna orca in vista',
    orcas: (n: number) => (n === 1 ? '1 orca' : `${n} orche`),
    working: (n: number) => (n === 1 ? '1 caccia' : `${n} cacciano`),
    blocked: (n: number) => (n === 1 ? '1 ti aspetta' : `${n} ti aspettano`),
    succeeded: (n: number) => (n === 1 ? '1 finito' : `${n} finiti`),
    failed: (n: number) => (n === 1 ? '1 fallito' : `${n} falliti`),
    ended: (n: number) => `${n} a riposo`,
    workspaces: (n: number) => (n === 1 ? '1 workspace' : `${n} workspace`),
    project: { label: 'Progetto', all: 'Tutti i progetti' },
    notify: (name: string) => `${name} ha bisogno di te`,
    go: { click: 'Clic: vai all’agente', double: 'Doppio clic: vai all’agente' },
    cleaner: {
      name: 'Pesce pulitore',
      clean: 'Tutto pulito.',
      today: (parts: string) => `Oggi: ${parts}`,
      feats: 'Imprese',
      week: (ended: number, failed: number) => `Ultimi 7 giorni: ${ended} conclusi, di cui ${failed} falliti`,
      asked: (n: number) => (n === 1 ? '1 domanda' : `${n} domande`),
      found: (n: number) => (n === 1 ? '1 segnalazione' : `${n} segnalazioni`),
      forgotten: (name: string, time: string) => `${name} ti aspetta da ${time}`,
      stuck: (name: string, time: string) => `${name} caccia, ma nessun segno di vita da ${time}`,
      interrupted: (name: string, time: string) => `${name} è stato interrotto ${time} fa nel bel mezzo del lavoro`,
      resume: 'Riprendi',
      resuming: 'Ripresa in corso …',
      notResumed: 'Non è stato possibile riprendere la sessione.',
      notice: (name: string) => `${name} segnala un aggiornamento nel terminale: da riavviare`,
      tokens: (amount: string) => `${amount} token`,
      units: ['mila', 'Mln', 'Mld'],
      automations: 'Automazioni',
      inTime: (name: string, time: string) => `${name} tra ${time}`,
      weeklyPrompt:
        'Pulizia settimanale del Pod. Controlla quali workspace di Orca (worktree di Git) non vengono toccati da più di 30 giorni e potrebbero essere rimossi senza rischi: `orca workspace cleanup preview` mostra cosa rimuoverebbero le regole di pulizia di Orca (solo l’anteprima, non eseguirla), e Git indica per ogni worktree le modifiche non salvate in un commit, i commit non ancora inviati e se il ramo è stato unito. Controlla anche quanto spazio libero resta sul disco. Non rimuovere e non terminare nulla: scrivi solo un breve elenco con stato, dimensione e raccomandazione.',
      outdated: (name: string, runs: string, installed: string) =>
        `${name} gira ancora con ${runs}, quella installata è ${installed}: da riavviare`,
      memory: (free: string, total: string) => `Memoria quasi esaurita: ${free} liberi su ${total}`,
      disk: (free: string, total: string) => `Disco quasi pieno: ${free} liberi su ${total}`,
      dormant: (n: number, names: string, time: string) =>
        n === 1
          ? `Workspace ${names} intatto da ${time}`
          : `${n} workspace intatti da oltre 30 giorni, il più vecchio da ${time} (${names})`,
      dormantPrompt: (n: number, names: string) =>
        `In Orca ci sono ${n} workspace (worktree di Git) che nessuno tocca da oltre 30 giorni, tra cui: ${names}. Controlla quali possono essere rimossi senza rischi: \`orca workspace cleanup preview\` mostra cosa rimuoverebbero le regole di pulizia di Orca (solo l’anteprima, non eseguirla), e Git indica per ogni worktree le modifiche non salvate in un commit, i commit non ancora inviati e se il ramo è stato unito. Non rimuovere nulla senza il mio consenso esplicito: mostrami prima un elenco con stato, dimensione e raccomandazione.`,
      tidy: 'Bot delle pulizie',
      starting: 'Avvio del bot …',
      restart: 'Riavvia',
      restarting: 'Riavvio in corso …',
      notRestarted: 'Il riavvio non è riuscito.',
      failed: 'Non è stato possibile avviare il bot.',
      prompt: {
        memory: (free: string, total: string) =>
          `Questa macchina ha poca memoria: ${free} liberi su ${total}. Scopri quali processi ne usano di più e quali sono superflui (server di sviluppo dimenticati, processi di build, processi Node o Docker orfani). Se la riga di comando di Orca è presente, \`orca diagnostics memory\` mostra cosa usano Orca e i suoi terminali. Non terminare nulla senza il mio consenso esplicito: mostrami prima un elenco con utilizzo e raccomandazione.`,
        disk: (free: string, total: string) =>
          `Questa macchina ha poco spazio su disco: ${free} liberi su ${total}. Scopri cosa occupa più spazio e può essere eliminato (vecchi worktree di Git, node_modules, cartelle di build, cache, file temporanei, immagini Docker). Se la riga di comando di Orca è presente, \`orca workspace cleanup preview\` mostra quali workspace rimuoverebbero le regole di pulizia di Orca (solo l’anteprima, non eseguirla). Non eliminare nulla senza il mio consenso esplicito: mostrami prima un elenco con le dimensioni e una raccomandazione.`
      },
      stale: (name: string, time: string) => `${name} ha finito ${time} fa ed è ancora aperto`,
      go: 'Vai',
      done: 'Fatto',
      close: 'Chiudi'
    },
    feat: {
      nightShift: ['Turno di notte', 'Un giro è finito in piena notte.'],
      earlyBird: ['Balena mattiniera', 'Un giro è finito prima delle sette del mattino.'],
      greenWave: ['Onda verde', 'Dieci giri di fila senza un fallimento.'],
      busyDay: ['Gran bottino', '25 giri in un giorno.'],
      fullHouse: ['Vasca piena', 'Cinque orche a caccia insieme.'],
      steadyWeek: ['Settimana intera', 'Qualcosa è stato concluso per sette giorni di fila.']
    } satisfies Record<Feat, readonly [string, string]>,
    state: {
      working: 'caccia',
      blocked: 'ha bisogno di te',
      waiting: 'ti chiede',
      success: 'finito',
      failure: 'fallito',
      helper: 'aiutante',
      crew: 'subagenti ancora al lavoro',
      ended: 'a riposo'
    }
  }
}

/** Every language must have exactly the shape of English: a missing text is a type error. */
type Texts = typeof RAW.en
const TEXT: Record<Lang, Texts> = RAW

export function text(lang: Lang): Texts {
  return TEXT[lang]
}

export type StateTone = 'working' | 'blocked' | 'waiting' | 'success' | 'failure' | 'ended'

/** One word for how an agent is doing; the same six cases the summary counts. */
export function stateTone(agent: Pick<Agent, 'state' | 'outcome'>): StateTone {
  if (agent.state !== 'done') {
    return agent.state
  }
  if (agent.outcome === 'success') {
    return 'success'
  }
  return agent.outcome === 'failure' ? 'failure' : 'ended'
}

/** Name tag: the terminal title, else the workspace, else just "Orca". */
export function nameOf(agent: Pick<Agent, 'title' | 'workspaceName'>): string {
  return agent.title?.trim() || agent.workspaceName?.trim() || 'Orca'
}

/** "8 m", "2 h", "3 d": how long the agent has been in its state. */
export function since(stateStartedAt: number, now: number): string {
  const minutes = Math.max(0, Math.floor((now - stateStartedAt) / 60_000))
  if (minutes < 1) {
    return '<1 m'
  }
  if (minutes < 60) {
    return `${minutes} m`
  }
  const hours = Math.floor(minutes / 60)
  return hours < 48 ? `${hours} h` : `${Math.floor(hours / 24)} d`
}

/** One finding of the cleaner fish as a sentence. */
export function findingText(
  finding: Finding,
  agent: Pick<Agent, 'title' | 'workspaceName'> | undefined,
  now: number,
  lang: Lang
): string {
  const t = TEXT[lang].cleaner
  if (finding.kind === 'memory' || finding.kind === 'disk') {
    return t[finding.kind](bytes(finding.free ?? 0, lang), bytes(finding.total ?? 0, lang))
  }
  if (finding.kind === 'dormant') {
    return t.dormant(finding.count ?? 1, namesOf(finding), since(finding.since, now))
  }
  if (finding.kind === 'interrupted') {
    return t.interrupted(finding.names?.[0] ?? 'Orca', since(finding.since, now))
  }
  const name = agent ? nameOf(agent) : 'Orca'
  if (finding.kind === 'outdated') {
    return finding.runs && finding.installed
      ? t.outdated(name, finding.runs, finding.installed)
      : t.notice(name)
  }
  return t[finding.kind](name, since(finding.since, now))
}

/** "a, b, c …": the names a finding carries, with a mark when there are more. */
function namesOf(finding: Pick<Finding, 'count' | 'names'>): string {
  const names = finding.names ?? []
  return names.join(', ') + ((finding.count ?? names.length) > names.length ? ' …' : '')
}

/** "7.4 GB", in German, French, Spanish and Italian "7,4 GB". */
export function bytes(amount: number, lang: Lang): string {
  const value = (amount / 1024 ** 3).toFixed(1)
  return `${decimalComma(lang) ? value.replace('.', ',') : value} GB`
}

/** What the tidy-up agent is asked to do. */
export function tidyPrompt(
  kind: 'memory' | 'disk' | 'dormant',
  finding: Pick<Finding, 'free' | 'total' | 'count' | 'names'> | undefined,
  lang: Lang
): string {
  if (kind === 'dormant') {
    return TEXT[lang].cleaner.dormantPrompt(finding?.count ?? 0, finding ? namesOf(finding) : '')
  }
  return TEXT[lang].cleaner.prompt[kind](
    bytes(finding?.free ?? 0, lang),
    bytes(finding?.total ?? 0, lang)
  )
}

/** "1,2 Mio. Tokens", "340k tokens": a token count nobody needs to the last digit. */
export function tokensText(tokens: number, lang: Lang): string {
  const t = TEXT[lang].cleaner
  const steps = [1e9, 1e6, 1e3]
  const unit = steps.findIndex((step) => tokens >= step)
  if (unit < 0) {
    return t.tokens(String(Math.round(tokens)))
  }
  const value = tokens / steps[unit]!
  const digits = (value >= 100 ? value.toFixed(0) : value.toFixed(1)).replace(/\.0$/, '')
  const label = t.units[2 - unit]!
  return t.tokens(decimalComma(lang) ? `${digits.replace('.', ',')} ${label}` : `${digits}${label}`)
}

/** The automations that run next: "Automations: nightly in 12 min · report in 3 h". */
export function upcomingText(
  upcoming: readonly { name: string; nextRunAt: number }[],
  now: number,
  lang: Lang
): string | null {
  const t = TEXT[lang].cleaner
  const parts = upcoming.slice(0, 3).map((each) => t.inTime(each.name, since(now, each.nextRunAt)))
  return parts.length > 0 ? `${t.automations}: ${parts.join(' · ')}` : null
}

/** The fish's daily report in one line, or null when nothing happened yet today. */
export function dayText(day: Pick<Day, 'finished' | 'failed' | 'asked'>, lang: Lang): string | null {
  const t = TEXT[lang]
  const parts = [
    day.finished > 0 ? t.succeeded(day.finished) : null,
    day.failed > 0 ? t.failed(day.failed) : null,
    day.asked > 0 ? t.cleaner.asked(day.asked) : null
  ].filter((part): part is string => part !== null)
  return parts.length > 0 ? t.cleaner.today(parts.join(' · ')) : null
}

/** The week in words, for the pointer and for a screen reader. */
export function weekText(week: readonly Pick<Day, 'finished' | 'failed'>[], lang: Lang): string {
  const failed = week.reduce((sum, day) => sum + day.failed, 0)
  const ended = week.reduce((sum, day) => sum + day.finished, 0) + failed
  return TEXT[lang].cleaner.week(ended, failed)
}

/** What the pointer shows over the cleaner fish. */
export function cleanerCard(count: number, lang: Lang): string {
  const t = TEXT[lang].cleaner
  return `${t.name}\n${count === 0 ? t.clean : t.found(count)}`
}

/** What the pointer shows over an orca: who it is, where it lives, how it is doing and for how
 *  long, and how to get to its agent. Lines, top to bottom. */
export function cardOf(agent: Agent, now: number, lang: Lang): string {
  const t = TEXT[lang]
  const name = nameOf(agent)
  const workspace = agent.workspaceName?.trim()
  const lines = [name]
  if (workspace && workspace !== name) {
    lines.push(workspace)
  }
  const facts = [vendorOf(agent.kind).label, t.state[stateTone(agent)]]
  if (agent.helper) {
    facts.push(t.state.helper)
  }
  if (agent.crew) {
    facts.push(t.state.crew)
  }
  facts.push(since(agent.stateStartedAt, now))
  lines.push(facts.join(' · '))
  lines.push(needsYou(agent) ? t.go.click : t.go.double)
  return lines.join('\n')
}

/** A part of a line; `tone` lets a view colour it without parsing the sentence. */
export type Part = { text: string; tone: 'plain' | 'blocked' | 'success' | 'failure' }

/** The line under the tank: every count that is not zero, the pod size first. */
export function summaryParts(summary: Summary, lang: Lang): Part[] {
  const t = TEXT[lang]
  if (summary.total === 0) {
    return [{ text: t.empty, tone: 'plain' }]
  }
  const parts: Part[] = [{ text: t.orcas(summary.total), tone: 'plain' }]
  if (summary.working > 0) {
    parts.push({ text: t.working(summary.working), tone: 'plain' })
  }
  if (summary.blocked > 0) {
    parts.push({ text: t.blocked(summary.blocked), tone: 'blocked' })
  }
  if (summary.succeeded > 0) {
    parts.push({ text: t.succeeded(summary.succeeded), tone: 'success' })
  }
  if (summary.failed > 0) {
    parts.push({ text: t.failed(summary.failed), tone: 'failure' })
  }
  if (summary.ended > 0) {
    parts.push({ text: t.ended(summary.ended), tone: 'plain' })
  }
  return parts
}

/** The status bar has room for little: who needs you first, then who works. */
export function statusBarText(summary: Summary, lang: Lang): string {
  const t = TEXT[lang]
  if (summary.total === 0) {
    return 'Pod'
  }
  const parts: string[] = []
  if (summary.blocked > 0) {
    parts.push(t.blocked(summary.blocked))
  }
  if (summary.working > 0) {
    parts.push(t.working(summary.working))
  }
  return parts.length > 0 ? parts.join(' · ') : t.orcas(summary.total)
}

export type StatusTone = 'neutral' | 'warning' | 'danger'

/** Amber when an agent needs you: the one thing the status bar must not let you miss. */
export function statusBarTone(summary: Summary): StatusTone {
  return summary.blocked > 0 ? 'warning' : 'neutral'
}
