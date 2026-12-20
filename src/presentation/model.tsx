import { cloneElement, isValidElement, type CSSProperties, type ReactElement, type ReactNode } from 'react'
import type { PresentationContent } from './types'

/**
 * Modèle de présentation client : diaporama, fiches par rôle, déroulé et liste de démarrage,
 * tirés des informations du client. Une fonction désactivée retire ses diapositives et ses étapes.
 * La langue (fr/en) suit le sélecteur de langue de l'interface, passée par la vue.
 */

export interface Slide {
  id?: string
  /** Couverture (fond de la couleur du client) */
  cover?: boolean
  /** Capture de l'app (téléphone) ou du site (écran), à droite du texte */
  phone?: string
  screen?: string
  body: ReactNode
  /** À dire, affiché par la touche N en présentation */
  notes: string
}

export interface SheetStep {
  title: string
  image?: string
  /** Capture de téléphone (haute) plutôt que d'ordinateur */
  tall?: boolean
  text: ReactNode
}

export interface Sheet {
  role: string
  title: string
  subtitle: string
  steps: SheetStep[]
  help: string[]
}

export interface RunRow {
  when: string
  duration: string
  what: string
  screen: string
  tip: string
}

export interface PresentationModel {
  name: string
  slides: Slide[]
  sheets: Sheet[]
  run: RunRow[]
  start: { title: string; text: string }[]
}

const app = (f: string) => `/presentation/app/${f}.webp`
const web = (f: string) => `/presentation/web/${f}.webp`

/** « a, b et c » / "a, b and c" */
export const joinList = (items: string[], and = ' et ') =>
  items.length > 1 ? `${items.slice(0, -1).join(', ')}${and}${items[items.length - 1]}` : (items[0] ?? '')

const clean = (items: string[]) => items.map((s) => s.trim()).filter(Boolean)

/** Espaces insécables du français : « ? », « : », « ! », « ; » et les guillemets ne passent jamais seuls à la ligne. */
export const frenchSpaces = (text: string) => text.replace(/\s+([?!:;»])/g, '\u00a0$1').replace(/«\s+/g, '«\u00a0')

/** Applique les espaces insécables à tout le texte d'un contenu (chaînes et éléments imbriqués). */
export function typo(node: ReactNode): ReactNode {
  if (typeof node === 'string') return frenchSpaces(node)
  if (Array.isArray(node)) return node.map(typo)
  if (isValidElement(node)) {
    const element = node as ReactElement<{ children?: ReactNode }>
    const children = element.props.children
    if (children === undefined) return element
    // Enfants écrits côte à côte : transmis un par un (pas comme une liste, qui demanderait des clés).
    return Array.isArray(children)
      ? cloneElement(element, undefined, ...children.map(typo))
      : cloneElement(element, undefined, typo(children))
  }
  return node
}

/** Date de la réunion en toutes lettres, ou aujourd'hui, dans la langue demandée. */
export function meetingLabel(date: string | null, en = false) {
  const at = date ? new Date(`${date}T12:00:00`) : new Date()
  return at.toLocaleDateString(en ? 'en' : 'fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
}

export function buildPresentation(c: PresentationContent, lang = 'fr'): PresentationModel {
  const en = lang.startsWith('en')
  /** Choix du texte selon la langue de l'interface. */
  const tx = (fr: string, enText: string) => (en ? enText : fr)
  const jl = (items: string[]) => joinList(items, en ? ' and ' : ' et ')

  const M = c.modules
  const name = c.clientName.trim() || tx('votre entreprise', 'your company')
  const areas = clean(c.areas)
  const area = areas[0] ?? tx('son quartier', 'their area')
  const products = clean(c.products)
  const agent = c.agentName.trim() || 'Koffi'
  const outlets = c.outletWord.trim() || tx('points de vente', 'points of sale')
  const support = [c.supportEmail.trim(), c.supportPhone.trim()].filter(Boolean).join(' · ')
  /** « Votre chef d’équipe », « Vos 3 chefs d’équipe » / "Your team lead", "Your 3 team leads". */
  const yours = (n: number, one: string, many: string, oneEn: string, manyEn: string) =>
    en
      ? n === 1
        ? `Your ${oneEn}`
        : n > 1
          ? `Your ${n} ${manyEn}`
          : `Your ${manyEn}`
      : n === 1
        ? `Votre ${one}`
        : n > 1
          ? `Vos ${n} ${many}`
          : `Vos ${many}`
  // Les deux modules ensemble : numérotés comme des chapitres ; un seul : son nom suffit.
  const both = M.missions && M.outlets
  const missionsTag = both ? tx('Module 1 · Missions', 'Module 1 · Missions') : 'Missions'
  const outletsTag = both ? tx('Module 2 · Points de vente', 'Module 2 · Points of sale') : tx('Points de vente', 'Points of sale')
  const areaList = areas.length > 5 ? `${areas.slice(0, 5).join(', ')}…` : jl(areas)

  const slides: (Slide | false)[] = [
    {
      id: 'cover',
      cover: true,
      body: (
        <>
          <h3>
            {tx('Vos équipes terrain,', 'Your field teams,')}
            <br />
            {tx('sous vos yeux.', 'before your eyes.')}
          </h3>
          <p>
            {tx('Présentation pour ', 'Presentation for ')}
            {name}
            {c.trade.trim() ? `, ${c.trade.trim()}` : ''} · {meetingLabel(c.meetingDate, en)}
          </p>
        </>
      ),
      notes: tx(
        `Se présenter simplement. Annoncer la durée (environ 30 minutes, puis vos questions) et le programme.`,
        `Introduce yourself simply. State the length (about 30 minutes, then your questions) and the agenda.`,
      ),
    },
    {
      id: 'questions',
      body: (
        <>
          <div className="pxp-kicker">{tx('Aujourd’hui chez ', 'Today at ')}{name}</div>
          <h3>{tx('Les questions que vous vous posez chaque jour', 'The questions you ask yourself every day')}</h3>
          <div className="pxp-bubbles">
            <div>
              {tx('Où sont mes agents, en ce moment ?', 'Where are my agents right now?')}
              <small>{tx('Sans les appeler un par un.', 'Without calling them one by one.')}</small>
            </div>
            <div>
              {tx('Ont-ils vraiment visité les clients ?', 'Did they really visit the clients?')}
              <small>{tx('Avec une preuve, pas seulement une parole.', 'With proof, not just their word.')}</small>
            </div>
            <div>
              {M.orders
                ? tx('Combien ont-ils vendu aujourd’hui ?', 'How much did they sell today?')
                : tx('Qu’ont-ils fait aujourd’hui ?', 'What did they do today?')}
              <small>{tx('Sans attendre le rapport papier.', 'Without waiting for the paper report.')}</small>
            </div>
            <div>
              {M.pay
                ? tx('Qui mérite une prime ce mois-ci ?', 'Who deserves a bonus this month?')
                : tx('Qui a bien travaillé ce mois-ci ?', 'Who worked well this month?')}
              <small>{tx('Avec des chiffres justes, pour tous.', 'With fair figures, for everyone.')}</small>
            </div>
          </div>
        </>
      ),
      notes: tx(
        `Poser vraiment la question au client : « Laquelle de ces questions vous pose le plus de soucis aujourd'hui ? ». Le laisser parler : on s'appuiera sur sa réponse pendant la démonstration.`,
        `Actually ask the client: “Which of these questions worries you most today?” Let them talk: we'll build on their answer during the demo.`,
      ),
    },
    {
      body: (
        <>
          <div className="pxp-kicker">{tx('PerformX en une phrase', 'PerformX in one sentence')}</div>
          <h3>{tx('Une application qui répond à ces questions, chaque jour, toute seule.', 'An app that answers these questions, every day, on its own.')}</h3>
          <div className="pxp-cards">
            <div>
              <span className="pxp-emoji">💻</span>
              <b>{tx('Vous, le responsable', 'You, the manager')}</b>
              <span>
                {tx('Sur l’ordinateur : vous voyez toute l’équipe, les rapports', 'On the computer: you see the whole team, the reports')}
                {M.pay ? tx(' et la paie', ' and payroll') : ''}.
              </span>
            </div>
            <div>
              <span className="pxp-emoji">📱</span>
              <b>{yours(c.leads, 'chef d’équipe', 'chefs d’équipe', 'team lead', 'team leads')}</b>
              <span>{tx('Sur le téléphone : ils suivent leurs agents et reçoivent les alertes.', 'On the phone: they track their agents and receive alerts.')}</span>
            </div>
            <div>
              <span className="pxp-emoji">📱</span>
              <b>{yours(c.agents, 'agent', 'agents', 'agent', 'agents')}</b>
              <span>{tx('Sur le téléphone : l’app les guide, du matin jusqu’au soir.', 'On the phone: the app guides them, from morning to evening.')}</span>
            </div>
          </div>
        </>
      ),
      notes: tx(
        `Insister : chacun a SON outil, simple. Les agents n'ont rien à apprendre de compliqué : quelques boutons, toujours les mêmes. Demander : « Qui sera chef d'équipe chez vous ? »`,
        `Stress it: everyone has THEIR own simple tool. Agents have nothing complicated to learn: a few buttons, always the same. Ask: “Who will be a team lead on your side?”`,
      ),
    },
    {
      id: 'day',
      body: (
        <>
          <div className="pxp-kicker">{tx('Une journée chez ', 'A day at ')}{name}</div>
          <h3>{tx('Suivons ', 'Let’s follow ')}{agent}{tx(', du matin au soir.', ', from morning to evening.')}</h3>
          <div className="pxp-timeline">
            <div>
              <b>07:45</b>
              <span>{tx('Il démarre sa journée', 'He starts his day')}</span>
            </div>
            {M.missions && (
              <div>
                <b>08:15</b>
                <span>{tx('Il voit ses missions', 'He sees his missions')}</span>
              </div>
            )}
            {M.missions && !M.outlets && (
              <div>
                <b>10:00</b>
                <span>{tx('Il remplit un formulaire', 'He fills in a form')}</span>
              </div>
            )}
            {M.outlets && (
              <>
                <div>
                  <b>08:30</b>
                  <span>{tx('Il suit sa tournée', 'He follows his route')}</span>
                </div>
                <div>
                  <b>09:10</b>
                  <span>{tx('Il visite un client', 'He visits a client')}</span>
                </div>
              </>
            )}
            {M.orders && (
              <div>
                <b>09:35</b>
                <span>{tx('Il prend une commande', 'He takes an order')}</span>
              </div>
            )}
            <div>
              <b>11:00</b>
              <span>{tx('Le chef suit en direct', 'The lead follows live')}</span>
            </div>
            <div>
              <b>18:00</b>
              <span>{tx('Vous recevez le bilan', 'You get the summary')}</span>
            </div>
          </div>
        </>
      ),
      notes: tx(
        `Annoncer le fil rouge : on va vivre une vraie journée de ${agent}, agent sur la zone ${area}.`,
        `Set up the storyline: we'll live through a real day of ${agent}, an agent in the ${area} area.`,
      ),
    },
    {
      phone: app('01-journee'),
      body: (
        <>
          <div className="pxp-kicker">{tx('07:45 · Le matin', '07:45 · Morning')}</div>
          <h3>{agent}{tx(' démarre sa journée', ' starts his day')}</h3>
          <ul>
            <li>
              {tx('Il choisit son quartier, par exemple ', 'He picks his area, for example ')}
              <strong>{area}</strong>.
            </li>
            <li>
              {tx('Un seul bouton : ', 'A single button: ')}
              <strong>{tx('« Démarrer ma journée »', '“Start my day”')}</strong>.
            </li>
            <li>{tx('Son temps de travail est compté tout seul, pauses comprises.', 'His working time is counted automatically, breaks included.')}</li>
            <li>{tx('Sa position n’est partagée que pendant sa journée, jamais en dehors.', 'His location is shared only during his day, never outside it.')}</li>
          </ul>
        </>
      ),
      notes: tx(
        `Point important pour les agents (et souvent une crainte) : on ne les suit PAS en dehors du travail. Le suivi s'arrête quand ils terminent leur journée.`,
        `Important point for agents (and often a worry): we do NOT track them outside of work. Tracking stops when they end their day.`,
      ),
    },
    M.missions && {
      id: 'missions',
      body: (
        <>
          <div className="pxp-kicker">{missionsTag}</div>
          <h3>{tx('Une mission, c’est un objectif clair pour vos équipes', 'A mission is a clear goal for your teams')}</h3>
          <div className="pxp-cards">
            <div>
              <span className="pxp-emoji">📝</span>
              <b>{tx('Un formulaire', 'A form')}</b>
              <span>{tx('Vos propres questions, remplies sur place : visite, relevé de prix, audit, encaissement…', 'Your own questions, filled in on the spot: visit, price check, audit, collection…')}</span>
            </div>
            <div>
              <span className="pxp-emoji">🎯</span>
              <b>{tx('Un objectif', 'A goal')}</b>
              <span>{tx('Un nombre (120 visites), un montant (3 000 000 FCFA de commandes) ou une validation par le chef.', 'A number (120 visits), an amount (3,000,000 FCFA of orders) or a validation by the lead.')}</span>
            </div>
            <div>
              <span className="pxp-emoji">📍</span>
              <b>{tx('Pour qui, où, jusqu’à quand', 'For whom, where, until when')}</b>
              <span>
                {tx('Une équipe ou un agent, des quartiers', 'A team or an agent, areas')}
                {areas.length ? ` (${areas.slice(0, 2).join(', ')}${areas.length > 2 ? '…' : ''})` : ''}
                {tx(', une échéance.', ', a deadline.')}
              </span>
            </div>
          </div>
        </>
      ),
      notes: tx(
        `Donner un exemple pour ${name} : « Équipe Nord : 120 visites de ${outlets} cette semaine${areas[0] ? ` à ${areas[0]}` : ''} ». L'avancement se calcule tout seul, à chaque formulaire.`,
        `Give an example for ${name}: “North team: 120 visits of ${outlets} this week${areas[0] ? ` in ${areas[0]}` : ''}.” Progress is computed automatically, with each form.`,
      ),
    },
    M.missions && {
      phone: app('06-agent-missions'),
      body: (
        <>
          <div className="pxp-kicker">{missionsTag}{tx(' · Côté agent', ' · Agent side')}</div>
          <h3>{tx('Chaque agent sait ce qu’on attend de lui', 'Every agent knows what’s expected of them')}</h3>
          <ul>
            <li>
              {tx('Ses missions du moment : celles de ', 'Their current missions: those of ')}
              <strong>{tx('son équipe', 'their team')}</strong>
              {tx(' et les siennes.', ' and their own.')}
            </li>
            <li>
              {tx('Un ', 'A ')}
              <strong>{tx('objectif chiffré', 'measurable goal')}</strong>
              {tx(' et une échéance : « 120 visites cette semaine ».', ' and a deadline: “120 visits this week”.')}
            </li>
            <li>{tx('L’avancement se met à jour à chaque formulaire envoyé.', 'Progress updates with every form sent.')}</li>
            <li>{tx('Plus besoin d’appeler le chef pour savoir quoi faire.', 'No more calling the lead to know what to do.')}</li>
          </ul>
        </>
      ),
      notes: tx(
        `Les missions, c'est la réponse à « Qu'ont-ils fait aujourd'hui ? » : un objectif clair pour l'agent, un avancement chiffré pour vous.`,
        `Missions answer “What did they do today?”: a clear goal for the agent, measurable progress for you.`,
      ),
    },
    M.missions && {
      phone: app('41-agent-visite'),
      body: (
        <>
          <div className="pxp-kicker">{missionsTag}{tx(' · Sur place', ' · On site')}</div>
          <h3>{agent}{tx(' remplit le formulaire, sur place', ' fills in the form, on site')}</h3>
          <ul>
            <li>
              <strong>{tx('Vos questions à vous', 'Your own questions')}</strong>
              {tx(' : texte, choix, nombre, date, photo.', ': text, choice, number, date, photo.')}
            </li>
            <li>{tx('Sa présence sur place est vérifiée par la position du téléphone.', 'Their presence on site is verified by the phone’s location.')}</li>
            <li>{tx('Sans réseau, le formulaire est gardé et envoyé plus tard.', 'With no network, the form is kept and sent later.')}</li>
            <li>{tx('Le chef peut le refuser, avec un motif : l’agent est prévenu.', 'The lead can reject it, with a reason: the agent is notified.')}</li>
          </ul>
        </>
      ),
      notes: tx(
        `Insister : le formulaire est fait sur mesure pour le client (prospection, relevé de prix, audit, collecte…). On le prépare ensemble la première semaine.`,
        `Stress it: the form is tailored to the client (prospecting, price checks, audits, collection…). We build it together in the first week.`,
      ),
    },
    M.missions && {
      screen: web('missions'),
      body: (
        <>
          <div className="pxp-kicker">{missionsTag}{tx(' · Côté responsable', ' · Manager side')}</div>
          <h3>{tx('Vous fixez les objectifs', 'You set the goals')}</h3>
          <ul>
            <li>{tx('Pour une équipe, un agent, des quartiers.', 'For a team, an agent, areas.')}</li>
            <li>
              {tx('Objectif : un ', 'Goal: a ')}
              <strong>{tx('nombre de visites', 'number of visits')}</strong>
              {tx(', un ', ', an ')}
              <strong>{tx('montant', 'amount')}</strong>
              {tx(' ou une validation.', ' or a validation.')}
            </li>
            <li>{tx('À faire, en cours, atteinte : d’un coup d’œil.', 'To do, in progress, reached: at a glance.')}</li>
            {M.pay && <li>{tx('Une prime liée à l’objectif atteint.', 'A bonus tied to the goal reached.')}</li>}
          </ul>
        </>
      ),
      notes: tx(
        `Montrer une mission en direct pendant la démo : sa barre d'avancement bouge dès qu'un agent envoie un formulaire.`,
        `Show a mission live during the demo: its progress bar moves as soon as an agent sends a form.`,
      ),
    },
    M.missions && {
      screen: web('statistiques'),
      body: (
        <>
          <div className="pxp-kicker">{missionsTag}{tx(' · Les résultats', ' · The results')}</div>
          <h3>{tx('Vos chiffres, sans papier', 'Your figures, without paper')}</h3>
          <ul>
            <li>{tx('Tous les formulaires reçus, validés ou refusés par les chefs.', 'Every form received, approved or rejected by the leads.')}</li>
            <li>{tx('Les réponses additionnées question par question.', 'Answers added up question by question.')}</li>
            <li>{tx('Par période, équipe, quartier ou agent.', 'By period, team, area or agent.')}</li>
            <li>{tx('Export Excel en un clic.', 'Excel export in one click.')}</li>
          </ul>
        </>
      ),
      notes: tx(
        `Faire le lien avec la question 4 : des chiffres justes pour tous, pour récompenser les meilleurs.`,
        `Tie it back to question 4: fair figures for everyone, to reward the best.`,
      ),
    },
    M.outlets && {
      phone: app('02-tournee'),
      body: (
        <>
          <div className="pxp-kicker">{outletsTag}{tx(' · 08:30 · Le départ', ' · 08:30 · The start')}</div>
          <h3>{tx('La tournée est tracée', 'The route is mapped out')}</h3>
          <ul>
            <li>{tx('La liste des ', 'The list of ')}{outlets}{tx(' à visiter aujourd’hui.', ' to visit today.')}</li>
            <li>{tx('Dans le bon ordre, pour faire moins de route.', 'In the right order, to drive less.')}</li>
            <li>
              {tx('Le trajet s’ouvre dans ', 'The route opens in ')}
              <strong>Google Maps</strong>
              {tx(' en un geste.', ' in one tap.')}
            </li>
            <li>{tx('Les clients en retard de visite sont signalés.', 'Clients overdue for a visit are flagged.')}</li>
          </ul>
        </>
      ),
      notes: tx(
        `Montrer que l'agent gagne du temps : plus besoin de réfléchir à son itinéraire.`,
        `Show the agent saves time: no more figuring out their own route.`,
      ),
    },
    M.outlets && {
      phone: app('03-fiche-point-de-vente'),
      body: (
        <>
          <div className="pxp-kicker">{outletsTag}{tx(' · 09:10 · Chez le client', ' · 09:10 · At the client')}</div>
          <h3>{tx('Tout sur le client, avant d’entrer', 'Everything about the client, before walking in')}</h3>
          <ul>
            <li>{tx('Son nom, son gérant, son téléphone, un repère.', 'Their name, their manager, their phone, a landmark.')}</li>
            <li>{tx('Sa dernière visite et ce qui s’y est passé.', 'Their last visit and what happened there.')}</li>
            <li>
              {agent}{tx(' touche ', ' taps ')}
              <strong>{tx('« Visiter »', '“Visit”')}</strong>
              {tx(' : sa présence sur place est vérifiée.', ': their presence on site is verified.')}
            </li>
          </ul>
        </>
      ),
      notes: tx(
        `La visite n'est validée que si l'agent est vraiment chez le client (à 50 m près). C'est la « preuve » de la question 2.`,
        `The visit is only validated if the agent is really at the client (within 50 m). That's the “proof” from question 2.`,
      ),
    },
    M.outlets && {
      phone: app('04-releve-produits'),
      body: (
        <>
          <div className="pxp-kicker">{outletsTag}{tx(' · 09:25 · Le relevé', ' · 09:25 · The survey')}</div>
          <h3>{tx('Stocks et prix relevés sur place', 'Stock and prices recorded on site')}</h3>
          <ul>
            <li>
              {tx('Pour chaque produit', 'For each product')}
              {products.length ? (
                <>
                  {' '}
                  (<strong>{jl(products.slice(0, 3))}</strong>…)
                </>
              ) : null}
              {'\u00a0'}{tx(': présent ou non, stock, prix.', ': in stock or not, stock level, price.')}
            </li>
            <li>
              {tx('Les ', 'Any ')}
              <strong>{tx('ruptures', 'stockouts')}</strong>
              {tx(' sont signalées tout de suite.', ' are flagged right away.')}
            </li>
            <li>{tx('Les produits concurrents aussi.', 'Competitor products too.')}</li>
            <li>{tx('Une photo du rayon peut être demandée.', 'A shelf photo can be required.')}</li>
          </ul>
        </>
      ),
      notes: tx(
        `Demander au client : « Aujourd'hui, comment savez-vous qu'un client est en rupture ? ». Ici il le sait le jour même.`,
        `Ask the client: “Today, how do you know a client is out of stock?” Here they know the same day.`,
      ),
    },
    M.orders && {
      phone: app('05-commande'),
      body: (
        <>
          <div className="pxp-kicker">{outletsTag}{tx(' · 09:35 · La commande', ' · 09:35 · The order')}</div>
          <h3>{tx('La commande est prise', 'The order is taken')}</h3>
          <ul>
            <li>{tx('Les prix du client sont déjà là.', 'The client’s prices are already there.')}</li>
            <li>{tx('Les casiers et cartons se calculent tout seuls.', 'Crates and cartons are calculated automatically.')}</li>
            <li>{tx('Le total s’affiche en direct.', 'The total shows live.')}</li>
            <li>{tx('Ensuite : livrée ? payée ? Tout est suivi.', 'Then: delivered? paid? Everything is tracked.')}</li>
          </ul>
        </>
      ),
      notes: tx(
        `Même sans réseau, la commande est gardée sur le téléphone et envoyée dès que le réseau revient. Rien n'est perdu.`,
        `Even with no network, the order is kept on the phone and sent as soon as the network returns. Nothing is lost.`,
      ),
    },
    {
      phone: app('06-chef-en-direct'),
      body: (
        <>
          <div className="pxp-kicker">{tx('11:00 · Le chef d’équipe', '11:00 · The team lead')}</div>
          <h3>{tx('Le chef suit son équipe en direct', 'The lead follows their team live')}</h3>
          <ul>
            <li>{tx('Tous ses agents sur la carte, avec leur quartier.', 'All their agents on the map, with their area.')}</li>
            <li>{tx('Qui travaille, qui est en pause, qui n’a pas commencé.', 'Who’s working, who’s on a break, who hasn’t started.')}</li>
            <li>{tx('Il appelle un agent d’un seul geste.', 'They call an agent in one tap.')}</li>
          </ul>
        </>
      ),
      notes: tx(
        `Le chef n'a plus besoin d'appeler pour savoir où sont ses agents : il regarde.`,
        `The lead no longer needs to call to know where their agents are: they just look.`,
      ),
    },
    {
      phone: app('31-chef-alertes'),
      body: (
        <>
          <div className="pxp-kicker">{tx('Les alertes', 'Alerts')}</div>
          <h3>{tx('PerformX vous prévient quand quelque chose ne va pas', 'PerformX warns you when something’s wrong')}</h3>
          <ul>
            <li>
              <span className="pxp-tag pxp-bad">{tx('Hors zone', 'Out of zone')}</span> {tx('l’agent a quitté son quartier.', 'the agent has left their area.')}
            </li>
            <li>
              <span className="pxp-tag pxp-bad">{tx('Signal perdu', 'Signal lost')}</span> {tx('plus de position depuis un moment.', 'no location for a while.')}
            </li>
            <li>
              <span className="pxp-tag pxp-bad">{tx('Position suspecte', 'Suspicious location')}</span> {tx('une fausse position est utilisée.', 'a fake location is being used.')}
            </li>
            <li>
              <span className="pxp-tag pxp-warn">{tx('Pas démarrée', 'Not started')}</span> {tx('la journée n’a pas commencé à l’heure.', 'the day didn’t start on time.')}
            </li>
            <li>
              <span className="pxp-tag pxp-warn">{tx('Immobile', 'Not moving')}</span> {tx('l’agent ne bouge plus depuis longtemps.', 'the agent hasn’t moved for a long time.')}
            </li>
          </ul>
        </>
      ),
      notes: tx(
        `Rassurer : les alertes ne sont pas là pour punir, mais pour aider (un agent en difficulté, un téléphone en panne...). Le chef note ce qu'il a fait.`,
        `Reassure: alerts aren't there to punish, but to help (an agent in trouble, a dead phone…). The lead records what they did.`,
      ),
    },
    {
      id: 'report',
      screen: web('rapport'),
      body: (
        <>
          <div className="pxp-kicker">{tx('18:00 · Le bilan', '18:00 · The summary')}</div>
          <h3>{tx('Chaque soir, le bilan de la journée', 'Every evening, the day’s summary')}</h3>
          <ul>
            <li>{tx('Qui a travaillé, combien d’heures, dans quel quartier.', 'Who worked, how many hours, in which area.')}</li>
            <li>
              {M.outlets ? tx('Les visites et les relevés', 'Visits and surveys') : tx('Les formulaires envoyés', 'Forms sent')}
              {M.orders ? tx(', les ventes', ', sales') : ''}.
            </li>
            <li>{tx('Les alertes de la journée.', 'The day’s alerts.')}</li>
            <li>{tx('Envoyé tout seul aux responsables.', 'Sent automatically to the managers.')}</li>
          </ul>
        </>
      ),
      notes: tx(
        `C'est la réponse à toutes les questions du début, sans aucun papier.`,
        `This answers all the questions from the start, with no paper at all.`,
      ),
    },
    {
      id: 'dashboard',
      screen: web('en-direct'),
      body: (
        <>
          <div className="pxp-kicker">{tx('Sur votre ordinateur', 'On your computer')}</div>
          <h3>{tx('Votre tableau de bord', 'Your dashboard')}</h3>
          <ul>
            <li>{tx('La carte en direct de toute l’équipe.', 'The live map of the whole team.')}</li>
            <li>{tx('Les rapports, les statistiques, les exports Excel.', 'Reports, statistics, Excel exports.')}</li>
            <li>{tx('Vous ajoutez un agent ou un quartier en quelques clics.', 'You add an agent or an area in a few clicks.')}</li>
            <li>
              {tx('Adresse : ', 'Address: ')}
              <strong>performx.online</strong>
            </li>
          </ul>
        </>
      ),
      notes: tx(
        `Ici, basculer sur l'ordinateur et faire la démonstration en direct (voir le déroulé).`,
        `Here, switch to the computer and run the live demo (see the agenda).`,
      ),
    },
    M.pay && {
      phone: app('18-agent-mes-gains'),
      body: (
        <>
          <div className="pxp-kicker">{tx('La rémunération', 'Pay')}</div>
          <h3>{tx('La paie calculée toute seule, sans discussion', 'Pay calculated automatically, no arguments')}</h3>
          <ul>
            <li>
              {tx('Selon vos règles : jours travaillés, ', 'By your rules: days worked, ')}
              {M.outlets ? tx('visites, ', 'visits, ') : ''}
              {M.orders ? tx('ventes, ', 'sales, ') : ''}
              {tx('primes.', 'bonuses.')}
            </li>
            <li>{tx('Chaque agent voit ce qu’il a gagné, au jour le jour.', 'Each agent sees what they’ve earned, day by day.')}</li>
            <li>{tx('Le chef propose une prime, vous validez.', 'The lead proposes a bonus, you approve it.')}</li>
          </ul>
        </>
      ),
      notes: tx(
        `Argument fort pour les agents : ils voient eux-mêmes leurs gains, c'est motivant et ça évite les litiges en fin de mois.`,
        `Strong point for agents: they see their own earnings, which is motivating and avoids end-of-month disputes.`,
      ),
    },
    {
      id: 'data',
      body: (
        <>
          <div className="pxp-kicker">{tx('Vos données', 'Your data')}</div>
          <h3>{tx('Protégées et à vous', 'Protected and yours')}</h3>
          <ul>
            <li>{tx('Chacun ne voit que ce qui le concerne : l’agent ses données, le chef son équipe.', 'Everyone sees only what concerns them: the agent their data, the lead their team.')}</li>
            <li>{tx('La position des agents n’est enregistrée que pendant leur journée de travail.', 'Agents’ location is recorded only during their workday.')}</li>
            <li>{tx('Les échanges sont chiffrés, et l’app peut se verrouiller par code ou empreinte.', 'Communications are encrypted, and the app can be locked with a passcode or fingerprint.')}</li>
            <li>{tx('Vos données ne sont jamais revendues, ni utilisées pour de la publicité.', 'Your data is never resold or used for advertising.')}</li>
          </ul>
        </>
      ),
      notes: tx(
        `Rappeler au client qu'il doit informer ses agents du suivi pendant le travail (c'est aussi la loi). Nous fournissons un modèle de note d'information.`,
        `Remind the client they must inform their agents about tracking during work (it's also the law). We provide a notice template.`,
      ),
    },
    {
      id: 'start',
      body: (
        <>
          <div className="pxp-kicker">{tx('Le démarrage', 'Getting started')}</div>
          <h3>{tx('Un mois pour être prêts', 'One month to be ready')}</h3>
          <div className="pxp-timeline">
            <div>
              <b>{tx('Semaine 1', 'Week 1')}</b>
              <span>{tx('Nous configurons tout avec vous.', 'We set everything up with you.')}</span>
            </div>
            <div>
              <b>{tx('Semaine 2', 'Week 2')}</b>
              <span>{tx('Formation des chefs et de 2 ou 3 agents pilotes.', 'Training for the leads and 2 or 3 pilot agents.')}</span>
            </div>
            <div>
              <b>{tx('Semaine 3', 'Week 3')}</b>
              <span>{tx('Toute l’équipe sur le terrain avec PerformX.', 'The whole team in the field with PerformX.')}</span>
            </div>
            <div>
              <b>{tx('Semaine 4', 'Week 4')}</b>
              <span>{tx('Premier bilan ensemble, et ajustements.', 'First review together, and adjustments.')}</span>
            </div>
          </div>
        </>
      ),
      notes: tx(
        `Proposer une date de démarrage concrète avant de quitter la réunion.`,
        `Propose a concrete start date before leaving the meeting.`,
      ),
    },
    {
      id: 'support',
      body: (
        <>
          <div className="pxp-kicker">{tx('À vos côtés', 'By your side')}</div>
          <h3>{tx('Vous n’êtes jamais seul', 'You’re never alone')}</h3>
          <ul>
            <li>
              {tx('Des ', '')}
              <strong>{tx('fiches imprimées', 'Printed cards')}</strong>
              {tx(' pour chaque rôle, à garder près de soi.', ' for each role, to keep close by.')}
            </li>
            <li>
              {tx('Une ', 'On-site ')}
              <strong>{tx('formation', 'training')}</strong>
              {tx(' sur place pour les chefs et les agents.', ' for the leads and the agents.')}
            </li>
            <li>
              {tx('Une aide dans l’app et sur ', 'Help in the app and at ')}
              <strong>performx.online/assistance</strong>.
            </li>
            {support && <li>{tx('Une question ? ', 'A question? ')}{support}</li>}
          </ul>
        </>
      ),
      notes: tx(`Remettre les fiches imprimées maintenant.`, `Hand out the printed cards now.`),
    },
    {
      id: 'end',
      cover: true,
      body: (
        <>
          <h3>
            {tx('Merci.', 'Thank you.')}
            <br />
            {tx('Vos questions ?', 'Your questions?')}
          </h3>
          {support && <p>{support}</p>}
        </>
      ),
      notes: tx(
        `Répondre aux questions, puis conclure par la date de démarrage.`,
        `Answer the questions, then close with the start date.`,
      ),
    },
  ]

  const sheets: Sheet[] = [
    {
      role: tx('Agent', 'Agent'),
      title: tx('Ma journée avec PerformX', 'My day with PerformX'),
      subtitle: `${name} · ${tx('sur mon téléphone', 'on my phone')}`,
      steps: [
        {
          title: tx('Installer l’app', 'Install the app'),
          text: tx('Votre chef vous donne le lien. Installez « PerformX », puis ouvrez-la.', 'Your lead gives you the link. Install “PerformX”, then open it.'),
        },
        {
          title: tx('Me connecter', 'Sign in'),
          image: app('01-connexion'),
          tall: true,
          text: (
            <>
              {tx('Tapez votre ', 'Type your ')}
              <b>{tx('numéro de téléphone', 'phone number')}</b>
              {tx(' et le ', ' and the ')}
              <b>{tx('mot de passe', 'password')}</b>
              {tx(' donné par votre chef.', ' given by your lead.')}
            </>
          ),
        },
        {
          title: tx('Choisir mon quartier', 'Choose my area'),
          image: app('07-choix-zone'),
          tall: true,
          text: (
            <>
              {tx('Le matin, touchez ', 'In the morning, tap ')}
              <b>{tx('« Choisir ma zone »', '“Choose my zone”')}</b>
              {tx(', par exemple ', ', for example ')}{area}.
            </>
          ),
        },
        {
          title: tx('Démarrer ma journée', 'Start my day'),
          image: app('01-journee'),
          tall: true,
          text: (
            <>
              {tx('Touchez ', 'Tap ')}
              <b>{tx('« Démarrer ma journée »', '“Start my day”')}</b>
              {tx('. Gardez votre téléphone avec vous, l’app peut rester en arrière-plan.', '. Keep your phone with you, the app can stay in the background.')}
            </>
          ),
        },
        ...(M.missions
          ? [
              {
                title: tx('Voir mes missions', 'See my missions'),
                image: app('06-agent-missions'),
                tall: true,
                text: (
                  <>
                    {tx('Onglet ', 'Tab ')}
                    <b>{tx('« Missions »', '“Missions”')}</b>
                    {tx(' : ce qu’on attend de vous aujourd’hui.', ': what’s expected of you today.')}
                  </>
                ),
              },
            ]
          : []),
        ...(M.outlets
          ? [
              {
                title: tx('Visiter un client', 'Visit a client'),
                image: app('03-fiche-point-de-vente'),
                tall: true,
                text: (
                  <>
                    {tx('Ouvrez le point de vente, touchez ', 'Open the point of sale, tap ')}
                    <b>{tx('« Visiter »', '“Visit”')}</b>
                    {tx(' une fois sur place, remplissez le relevé.', ' once on site, fill in the survey.')}
                  </>
                ),
              },
            ]
          : []),
        ...(M.orders
          ? [
              {
                title: tx('Prendre une commande', 'Take an order'),
                image: app('05-commande'),
                tall: true,
                text: (
                  <>
                    {tx('Sur la fiche du client, touchez ', 'On the client’s page, tap ')}
                    <b>{tx('« Commander »', '“Order”')}</b>
                    {tx(', choisissez les quantités, envoyez.', ', choose the quantities, send.')}
                  </>
                ),
              },
            ]
          : []),
        {
          title: tx('Pause et fin de journée', 'Break and end of day'),
          image: app('04-agent-en-journee'),
          tall: true,
          text: (
            <>
              <b>{tx('« Pause »', '“Break”')}</b>
              {tx(' pour une pause, ', ' for a break, ')}
              <b>{tx('« Terminer »', '“Finish”')}</b>
              {tx(' le soir : le suivi s’arrête.', ' in the evening: tracking stops.')}
            </>
          ),
        },
      ],
      help: [
        tx('Pas de réseau ? Continuez : tout est gardé sur le téléphone et envoyé au retour du réseau.', 'No network? Keep going: everything is kept on the phone and sent when the network returns.'),
        tx('Mot de passe oublié ? Demandez à votre chef d’équipe, il le réinitialise.', 'Forgot your password? Ask your team lead, they reset it.'),
        tx('Message « hors zone » ? Revenez dans votre quartier, ou demandez à votre chef de changer de zone.', 'An “out of zone” message? Return to your area, or ask your lead to change your zone.'),
      ],
    },
    {
      role: tx('Chef d’équipe', 'Team lead'),
      title: tx('Suivre mon équipe avec PerformX', 'Track my team with PerformX'),
      subtitle: `${name} · ${tx('sur mon téléphone', 'on my phone')}`,
      steps: [
        {
          title: tx('Me connecter', 'Sign in'),
          image: app('01-connexion'),
          tall: true,
          text: tx('Avec votre numéro de téléphone et votre mot de passe.', 'With your phone number and your password.'),
        },
        {
          title: tx('Voir mon équipe', 'See my team'),
          image: app('08-chef-equipe'),
          tall: true,
          text: (
            <>
              {tx('Onglet ', 'Tab ')}
              <b>{tx('« Équipe »', '“Team”')}</b>
              {tx(' : qui travaille, qui est en pause, qui n’a pas commencé.', ': who’s working, who’s on a break, who hasn’t started.')}
            </>
          ),
        },
        {
          title: tx('Suivre sur la carte', 'Follow on the map'),
          image: app('11-chef-carte'),
          tall: true,
          text: (
            <>
              {tx('Onglet ', 'Tab ')}
              <b>{tx('« Carte »', '“Map”')}</b>
              {tx(' : tous vos agents, en direct. Touchez un agent pour l’appeler.', ': all your agents, live. Tap an agent to call them.')}
            </>
          ),
        },
        {
          title: tx('Traiter une alerte', 'Handle an alert'),
          image: app('31-chef-alertes'),
          tall: true,
          text: tx('Une alerte arrive en notification. Ouvrez-la, appelez l’agent, notez ce que vous avez fait.', 'An alert arrives as a notification. Open it, call the agent, record what you did.'),
        },
        {
          title: tx('Valider une demande de zone', 'Approve a zone request'),
          image: app('09-chef-demandes'),
          tall: true,
          text: (
            <>
              {tx('Onglet ', 'Tab ')}
              <b>{tx('« Demandes »', '“Requests”')}</b>
              {tx(' : acceptez ou refusez le quartier demandé par un agent.', ': accept or reject the area an agent requests.')}
            </>
          ),
        },
        {
          title: tx('Envoyer un message', 'Send a message'),
          image: app('34-chef-message'),
          tall: true,
          text: (
            <>
              <b>{tx('« Message à l’équipe »', '“Message to the team”')}</b>
              {tx(' : une consigne arrive sur le téléphone de tous vos agents.', ': an instruction reaches every agent’s phone.')}
            </>
          ),
        },
        {
          title: tx('Le bilan du soir', 'The evening summary'),
          image: app('33-chef-bilan'),
          tall: true,
          text: (
            <>
              <b>{tx('« Bilan du jour »', '“Day summary”')}</b>
              {tx(' : heures, visites, alertes de votre équipe.', ': hours, visits, alerts for your team.')}
            </>
          ),
        },
      ],
      help: [
        tx('Un agent ne peut pas se connecter ? Vérifiez son numéro, ou demandez au responsable de réinitialiser son mot de passe.', 'An agent can’t sign in? Check their number, or ask the manager to reset their password.'),
        tx('« Signal perdu » : appelez l’agent, son téléphone est peut-être éteint ou sans batterie.', '“Signal lost”: call the agent, their phone may be off or out of battery.'),
        tx('Une question sur l’app : performx.online/assistance.', 'A question about the app: performx.online/assistance.'),
      ],
    },
    {
      role: tx('Responsable', 'Manager'),
      title: tx('Piloter avec PerformX', 'Manage with PerformX'),
      subtitle: `${name} · ${tx('sur l’ordinateur, à l’adresse performx.online', 'on the computer, at performx.online')}`,
      steps: [
        {
          title: tx('Me connecter', 'Sign in'),
          image: web('connexion'),
          text: (
            <>
              {tx('Ouvrez ', 'Open ')}
              <b>performx.online</b>
              {tx(', cliquez sur « Se connecter », entrez votre e-mail et votre mot de passe.', ', click “Sign in”, enter your email and your password.')}
            </>
          ),
        },
        {
          title: tx('Voir l’équipe en direct', 'See the team live'),
          image: web('en-direct'),
          text: (
            <>
              <b>{tx('« En direct »', '“Live”')}</b>
              {tx(' : la carte de tous les agents, les alertes et les demandes.', ': the map of all agents, the alerts and the requests.')}
            </>
          ),
        },
        {
          title: tx('Ajouter un agent', 'Add an agent'),
          image: web('equipe'),
          text: (
            <>
              <b>{tx('« Équipe »', '“Team”')}</b>
              {tx(' → « Nouvel utilisateur » : nom, numéro, groupe. Il reçoit son mot de passe.', ' → “New user”: name, number, group. They receive their password.')}
            </>
          ),
        },
        {
          title: tx('Créer un quartier', 'Create an area'),
          image: web('zones'),
          text: (
            <>
              <b>{tx('« Zones »', '“Zones”')}</b>
              {tx(' → dessinez le quartier sur la carte, donnez-lui un nom.', ' → draw the area on the map, give it a name.')}
            </>
          ),
        },
        ...(M.missions
          ? [
              {
                title: tx('Créer une mission', 'Create a mission'),
                image: web('missions'),
                text: (
                  <>
                    <b>{tx('« Missions »', '“Missions”')}</b>
                    {tx(' : un objectif, des quartiers, une date. Les agents la voient aussitôt.', ': a goal, areas, a date. Agents see it right away.')}
                  </>
                ),
              },
            ]
          : []),
        ...(M.outlets
          ? [
              {
                title: tx('Mes points de vente', 'My points of sale'),
                image: web('points-de-vente'),
                text: (
                  <>
                    <b>{tx('« Points de vente »', '“Points of sale”')}</b>
                    {tx(' : tous vos clients, importables depuis un fichier Excel.', ': all your clients, importable from an Excel file.')}
                  </>
                ),
              },
            ]
          : []),
        ...(M.orders
          ? [
              {
                title: tx('Les commandes', 'Orders'),
                image: web('commandes'),
                text: (
                  <>
                    <b>{tx('« Commandes »', '“Orders”')}</b>
                    {tx(' : à livrer, livrées, payées. Exportables.', ': to deliver, delivered, paid. Exportable.')}
                  </>
                ),
              },
            ]
          : []),
        {
          title: tx('Rapports et exports', 'Reports and exports'),
          image: web('rapport'),
          text: (
            <>
              <b>{tx('« Rapports »', '“Reports”')}</b>
              {tx(' : bilan du jour, historique, statistiques, exports Excel.', ': day summary, history, statistics, Excel exports.')}
            </>
          ),
        },
        ...(M.pay
          ? [
              {
                title: tx('La rémunération', 'Pay'),
                image: web('paie'),
                text: (
                  <>
                    <b>{tx('« Rémunération »', '“Pay”')}</b>
                    {tx(' : vos règles, la paie calculée, à valider en fin de mois.', ': your rules, pay calculated, to approve at month end.')}
                  </>
                ),
              },
            ]
          : []),
      ],
      help: [
        tx('Un agent a perdu son mot de passe : « Équipe » → l’agent → « Réinitialiser le mot de passe ».', 'An agent lost their password: “Team” → the agent → “Reset password”.'),
        tx('Un agent quitte l’entreprise : désactivez son compte, son historique est gardé.', 'An agent leaves the company: deactivate their account, their history is kept.'),
        ...(support ? [tx(`Besoin d’aide : ${support}`, `Need help: ${support}`)] : []),
      ],
    },
  ]

  const start = [
    {
      title: tx('La liste des agents et chefs', 'The list of agents and leads'),
      text: tx('Nom, prénom, numéro de téléphone, équipe. Un tableau Excel suffit.', 'Last name, first name, phone number, team. An Excel sheet is enough.'),
    },
    {
      title: tx('Les quartiers de travail', 'The work areas'),
      text: en
        ? `${areas.length ? `${areaList}: w` : 'W'}e draw them together on the map.`
        : `${areas.length ? `${areaList} : n` : 'N'}ous les dessinons ensemble sur la carte.`,
    },
    M.outlets && {
      title: tx('La liste des clients', 'The list of clients'),
      text: tx('Nom, quartier, téléphone, catégorie. Fichier Excel.', 'Name, area, phone, category. Excel file.'),
    },
    M.orders && {
      title: tx('Les produits et les prix', 'Products and prices'),
      text: tx('Par type de client si les prix diffèrent.', 'By client type if prices differ.'),
    },
    M.missions && {
      title: tx('Les missions du mois', 'This month’s missions'),
      text: tx('Ce que chaque équipe doit accomplir (visites, relevés, objectifs).', 'What each team must achieve (visits, surveys, goals).'),
    },
    M.pay && {
      title: tx('Les règles de rémunération', 'The pay rules'),
      text: tx('Fixe, prime par jour, par visite ou par vente, plafonds.', 'Base, bonus per day, per visit or per sale, caps.'),
    },
    {
      title: tx('Les téléphones des agents', 'The agents’ phones'),
      text: tx('Android ou iPhone récents, avec Internet. L’app s’installe en 2 minutes.', 'Recent Android or iPhone, with Internet. The app installs in 2 minutes.'),
    },
    {
      title: tx('La note d’information aux agents', 'The notice to agents'),
      text: tx('Nous vous fournissons le modèle : suivi pendant la journée de travail seulement.', 'We provide the template: tracking during the workday only.'),
    },
  ].filter((x): x is { title: string; text: string } => !!x)

  const list = slides.filter((s): s is Slide => !!s)

  // Programme de la réunion (les numéros de diapositives sont posés une fois le diaporama complet).
  const agenda: [string, string, string, string, string][] = [
    ['0:00', '3 min', tx('Accueil, présentation, plan de la réunion', 'Welcome, intro, meeting plan'), 'cover', tx('Annoncer : 30 minutes de présentation, puis vos questions.', 'Announce: 30 minutes of presentation, then your questions.')],
    ['0:03', '5 min', tx('Ses questions d’aujourd’hui', 'Their questions today'), 'questions:day-1', tx('Faire parler le client : quelle question lui coûte le plus ?', 'Get the client talking: which question costs them the most?')],
    [
      '0:08',
      '12 min',
      both ? tx('Une journée avec PerformX : les missions, puis les points de vente', 'A day with PerformX: missions, then points of sale') : tx('Une journée avec PerformX', 'A day with PerformX'),
      'day:report',
      tx(`Raconter la journée de « ${agent}, agent sur la zone ${area} ». Une idée par diapo.`, `Tell the day of “${agent}, an agent in the ${area} area.” One idea per slide.`),
    ],
    [
      '0:20',
      '8 min',
      tx('Démonstration en direct sur l’ordinateur', 'Live demo on the computer'),
      'dashboard:data-1',
      tx('Montrer la carte en direct, une mission qui avance, une alerte, le bilan du jour.', 'Show the live map, a mission progressing, an alert, the day summary.'),
    ],
    ['0:28', '5 min', tx('Démonstration sur le téléphone', 'Demo on the phone'), '', tx('Faire démarrer une journée au client lui-même, sur un téléphone de démo.', 'Have the client start a day themselves, on a demo phone.')],
    ['0:33', '4 min', tx('Vos données', 'Your data'), 'data', tx('Rassurer : chacun ne voit que ce qui le concerne, et rien en dehors du travail.', 'Reassure: everyone sees only what concerns them, and nothing outside work.')],
    [
      '0:37',
      '5 min',
      tx('Démarrage et accompagnement', 'Getting started and support'),
      'checklist:end-1',
      tx('Remettre les fiches imprimées et la liste de démarrage. Fixer une date.', 'Hand out the printed cards and the getting-started checklist. Set a date.'),
    ],
    ['0:42', '…', tx('Questions', 'Questions'), 'end', tx('Noter chaque question : elles serviront pour la formation.', 'Note every question: they’ll be useful for training.')],
  ]

  // Liste de démarrage et fiches : aussi visibles en présentation.
  const insertAfter = (id: string, ...items: Slide[]) => list.splice(list.findIndex((s) => s.id === id) + 1, 0, ...items)
  insertAfter('data', {
    id: 'checklist',
    body: (
      <>
        <div className="pxp-kicker">{tx('La liste de démarrage', 'The getting-started checklist')}</div>
        <h3>{tx('À préparer ensemble', 'To prepare together')}</h3>
        <ul className="pxp-slide-check">
          {start.map((s) => (
            <li key={s.title}>
              <b>{s.title}</b>
              <span>{s.text}</span>
            </li>
          ))}
        </ul>
      </>
    ),
    notes: tx(
      `Parcourir la liste avec le client et noter qui, chez lui, s'occupe de chaque point. Fixer ensemble une date de remise des informations.`,
      `Go through the list with the client and note who, on their side, handles each item. Agree together on a date to hand over the information.`,
    ),
  })
  insertAfter(
    'support',
    ...sheets.flatMap((sheet) => {
      const steps = sheet.steps.map((step, i) => ({ ...step, n: i + 1 }))
      const count = Math.ceil(steps.length / 5)
      const size = Math.ceil(steps.length / count)
      const parts = Array.from({ length: count }, (_, i) => steps.slice(i * size, i * size + size))
      return parts.map((part, k): Slide => ({
        body: (
          <>
            <div className="pxp-kicker">
              {tx('Fiche ', 'Card: ')}
              {sheet.role}
              {parts.length > 1 ? ` · ${k + 1}/${parts.length}` : ''}
            </div>
            <h3>{sheet.title}</h3>
            <div className="pxp-slide-steps" style={{ '--pxp-cols': size } as CSSProperties}>
              {part.map((step) => (
                <div key={step.n}>
                  <div className={`pxp-shot ${step.image ? (step.tall ? 'pxp-tall' : '') : 'pxp-empty'}`}>
                    {step.image ? <img src={step.image} alt="" loading="lazy" /> : <span aria-hidden>📲</span>}
                  </div>
                  <div className="pxp-step-title">
                    <span className="pxp-n">{step.n}</span>
                    {step.title}
                  </div>
                  <p>{step.text}</p>
                </div>
              ))}
            </div>
          </>
        ),
        notes: tx(
          `Montrer la fiche imprimée en même temps : c'est exactement la même chose, à garder près de soi.`,
          `Show the printed card at the same time: it's exactly the same, to keep close by.`,
        ),
      }))
    }),
  )

  const at = (ref: string) => {
    const [id, offset] = ref.split('-')
    return list.findIndex((s) => s.id === id) + 1 - (offset ? Number(offset) : 0)
  }
  const screen = (ref: string) => {
    if (!ref) return tx('App PerformX', 'PerformX app')
    const [a, b] = ref.split(':')
    if (!b) return tx(`Diapo ${at(a)}`, `Slide ${at(a)}`)
    const range = at(a) === at(b) ? tx(`Diapo ${at(a)}`, `Slide ${at(a)}`) : tx(`Diapos ${at(a)} à ${at(b)}`, `Slides ${at(a)} to ${at(b)}`)
    return a === 'dashboard' ? tx(`${range}, puis performx.online`, `${range}, then performx.online`) : range
  }
  const run = agenda.map(([when, duration, what, ref, tip]) => ({ when, duration, what, screen: screen(ref), tip }))

  // Typographie française seulement ; en anglais, pas d'espaces insécables à poser.
  const T = en ? (n: ReactNode) => n : typo
  const S = en ? (s: string) => s : frenchSpaces

  return {
    name,
    slides: list.map((slide) => ({ ...slide, body: T(slide.body), notes: S(slide.notes) })),
    sheets: sheets.map((sheet) => ({
      ...sheet,
      subtitle: S(sheet.subtitle),
      steps: sheet.steps.map((step) => ({ ...step, text: T(step.text) })),
      help: sheet.help.map(S),
    })),
    run: run.map((r) => ({ ...r, what: S(r.what), tip: S(r.tip) })),
    start: start.map((item) => ({ title: S(item.title), text: S(item.text) })),
  }
}
