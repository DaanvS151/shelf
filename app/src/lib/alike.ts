/**
 * More like this: the books on these shelves that somebody who liked this one may like too, and why.
 * Everything comes from what the library knows: the kinds of a book, what it is about, its subjects,
 * its age and its length. Other books of the same writer or series are left out, they have a row already.
 */
import { fold, type Book, type Library } from '../data/library';
import type { Id, Work } from '../data/types';
import { isForReading, kindsOf } from './kinds';

export interface Alike {
  book: Book;
  /** What both have, in a few plain words. Only when it is certain. */
  why?: string;
}

const MOST = 8;
/** One book alone has to be a very good one. */
const GOOD = 0.8;
/** Less than this is no likeness; and more is needed when they are only the same kind of book. */
const ENOUGH = 0.68;
const ENOUGH_OF_A_KIND = 0.74;
const ENOUGH_OF_A_BROAD_KIND = 0.95;
/** And next to the best one it has to hold its own. */
const NEARLY = 0.66;

// --------------------------------------------------------------------------- what books are about

interface Theme {
  /** How it is said, after nothing else: "Also dragons". Without it a theme only counts. */
  say?: string;
  /** Of a book that isn't a story, when that is said in another way. */
  fact?: string;
  is: RegExp;
  /** Not of a story. */
  study?: boolean;
  /** How much it says about whether somebody likes both. */
  weight?: number;
}

const theme = (say: string | undefined, is: RegExp, weight = 1, fact?: string): Theme => ({ say, is, weight, fact });

/** Only for books that aren't a story: "psychology" is also what a catalogue says of a sad novel. */
const study = (say: string | undefined, is: RegExp, weight: number): Theme => ({ say, is, weight, study: true });

/** Where it happens: only when the text says "in" that place, not when somebody comes from there. */
function place(name: string, also = '', weight = 1): Theme {
  const all = [name.replace(/^the /, ''), also].filter(Boolean).join('|');
  const before = '(?:in|into|to|through|across|around|near|outside|(?:coast|north|south|east|west|streets|hills|mountains|deserts?|island|city|province) of)';
  return theme(
    `Also set in ${name}`,
    new RegExp(`\\b${before} (?:(?:the|a|an|its|old|modern|northern|southern|eastern|western|rural|remote|Victorian|medieval|occupied|ancient|\\w+teenth-century|[\\w-]+-century|\\d{4}s?) ){0,3}(?:${all})\\b(?!['’])|(?:^|[.\\n] ?)(?:${all})(?:,? in| \\(|,? \\d{4}|, fiction)`, 'm'),
    weight,
    `Also about ${name}`,
  );
}

const THEMES: Theme[] = [
  // Other worlds
  theme('Also dragons', /\bdragons?\b/i, 1.3),
  theme('Also wizards', /\bwizards?\b|\bmagicians?\b(?! of)/i, 1.2),
  theme('Also witches', /\bwitch(es)?\b/i, 1.2),
  theme('Also a school of magic', /(school|university|college|academy) (of|for) (magic|wizard|witch)|hogwarts|magic (school|college)/i, 1.8),
  theme('Also elves and dwarves', /\b(elf|elves|elven|dwar(f|fs|ves))\b/i, 1.2),
  theme('Also fairies', /\bfair(y|ies)\b(?! tale)|\bfaerie/i, 1.2),
  theme('Also fairy tales', /\bfairy[- ]tales?\b|\bfables?\b|folk ?tales?/i, 1.3),
  theme('Also an assassin', /\bassassins?\b/i, 1.2),
  theme('Also thieves', /\bthie(f|ves)\b|\bcon (man|men|artist)|\bpickpocket/i),
  theme('Also a prophecy', /\bprophec(y|ies)\b/i, 0.8),
  theme('Also another world', /another world|other worlds|parallel (world|earth|universe)|imaginary place/i),
  theme('Also vampires', /\bvampires?\b/i, 1.6),
  theme('Also ghosts', /\bghosts?\b|\bhaunt(ed|s|ing)\b(?! memor)/i, 1.2),
  theme('Also monsters', /\bmonsters?\b/i, 0.8),
  theme('Also zombies', /\bzombies?\b/i, 1.5),
  theme('Also King Arthur', /king arthur|camelot|\bmerlin\b/i, 1.6),
  theme('Also Greek myths', /greek (myth|gods|hero)|\btroy\b|trojan|achilles|odysseus|ulysses|mytholog/i, 1.6),
  theme('Also gods', /\bgods\b/i, 0.6),
  theme(undefined, /\b(empire|kingdom|throne|emperor|crown)\b/i, 0.4),
  theme(undefined, /\bmagic(al)?\b|\bspells?\b|enchant|sorcer/i, 0.7),
  // Science fiction
  theme('Also space travel', /space ?ships?|space ?craft|\b(to|on|round|around) (the moon|mars|venus)\b|\bplanets?\b|outer space|space (travel|flight)|galax(y|ies)/i, 1.6),
  theme('Also aliens', /\baliens?\b|extraterrestrial|martians?\b/i, 1.3),
  theme('Also time travel', /time[- ]travel|(travels?|goes|back) (back )?in(to)? (time|the past)\b/i, 1.6),
  theme('Also a dictatorship', /dystop|totalitarian|big brother|dictator(ship)?\b|secret police|\bregime\b|censorship|\bstalin|watch(es|ed) every/i, 1.2),
  theme('Also after a disaster', /post-?apocalyp|nuclear war|end of the world|surviv(ors|ed) .{0,40}(war|plague|disaster|sickness)|(war|plague|disaster|sickness) .{0,60}\bsurvivors\b/i, 1.3),
  theme('Also robots and machines', /\brobots?\b|artificial intelligence|\bcyborg/i, 1.2),
  // Crime and spies
  theme('Also a detective', /\bdetectives?\b|\bpoirot\b|miss marple|sherlock|\bsleuth/i, 1.3),
  theme('Also a murder', /\bmurder(s|ed|er|ers|ous)?\b|\bserial kill/i, 0.9),
  theme('Also spies', /\bsp(y|ies)\b|espionage|secret (agent|service)|intelligence (officer|service|agent)|double agent|\bcia\b|\bkgb\b|\bmi6\b/i, 1.4),
  theme('Also secret codes', /\bcryptograph|\bcodebreak|secret codes?|code[- ]break|\bcipher/i, 1.4),
  theme('Also a secret society', /secret (society|brotherhood|order)|illuminati|freemason|templar/i, 1.5),
  theme('Also a conspiracy', /conspirac(y|ies)|conspirators?/i),
  theme('Also a trial', /\bcourtroom|\b(on|the|his|her|a) trial\b|\bjury\b|\blawsuit|court case/i, 0.7),
  theme('Also prison', /\bprison(s|ers?)?\b|\bjail|\bconvicts?\b/i, 0.5),
  theme('Also gangsters', /\bgang(s|sters?)\b|\bmafia\b|bank robber|\boutlaws?\b/i),
  theme('Also terrorists', /terroris/i),
  theme('Also a kidnapping', /kidnap/i, 0.5),
  // Wars and times
  theme('Also the Second World War', /second world war|world war (ii|two|2|, 1939)|\bnazis?\b|\bhitler\b|holocaust|occupied (france|norway|holland|paris)|battle of britain|\bgestapo\b/i, 1.5),
  theme('Also the First World War', /[Ff]irst [Ww]orld [Ww]ar|World War (I|One|1)\b|World War, 1914|\bthe trenches\b|the Great War\b/, 1.5),
  theme('Also the Boer War', /(boer|anglo-boer|south african) war\b|boereoorlog/i, 1.6),
  theme('Also slavery', /\bslaves?\b|slavery|enslaved/i, 1.1),
  theme('Also Napoleon’s time', /napoleon/i, 1.2),
  theme('Also the French Revolution', /french revolution|\bguillotine|reign of terror|revolution, 1789/i, 1.5),
  theme('Also a revolution', /\brevolution(s|ary|aries)?\b(?! road)/i, 0.7),
  theme('Also the Middle Ages', /middle ages|medieval|\bknights?\b|twelfth[- ]century|thirteenth[- ]century|fourteenth[- ]century|crusade|\b1[1-4]\d\d\b/i, 1.1),
  theme('Also ancient Rome', /\b(ancient rome|roman (emperor|empire|times|republic)|emperors? .{0,20}rome|gladiator|julius caesar)\b/i, 1.4),
  theme('Also Jacobites', /jacobite/i, 1.6),
  theme('Also the Great Depression', /great depression|dust bowl|\bthe depression\b/i, 1.4),
  theme('Also a civil war', /\bcivil war\b/i, 0.7),
  theme('Also soldiers', /\bsoldiers?\b|\bregiment|\bplatoon|\bbattalion/i, 0.5),
  theme(undefined, /\bvictorian\b|nineteenth[- ]century|19th[- ]century/i, 0.6),
  // Life
  theme('Also a boarding school', /boarding[- ]school|public school|\bprep school|school for (boys|girls)|schoolboys?|schooldays/i, 1.5),
  theme('Also growing up', /\bgrow(s|ing)? up\b|coming[- ]of[- ]age|bildungsroman/i, 0.9),
  theme('Also an orphan', /\borphan(s|ed|age)?\b/i, 0.6),
  theme('Also brothers', /\bbrothers\b(?! grimm)/i, 0.7),
  theme('Also sisters', /\bsisters\b/i, 0.9),
  theme('Also fathers and sons', /fathers? and (his |their )?sons?\b|his (dying|dead|estranged) father\b/i, 0.9),
  theme('Also mothers and daughters', /mothers? and (her |their )?daughters?\b|her (dying|dead|estranged) mother\b/i, 1),
  theme('Also a family over many years', /generations|family saga|history of (a|the|his|her) family|family (history|chronicle)/i, 1.1),
  theme('Also a marriage in trouble', /unhappy marriage|(unhappily|loveless) marri|marriage (breaks|falls|is failing|goes wrong|falling)|\badulter|\baffair with|unfaithful/i, 1.1),
  theme('Also courtship', /courtship|mate selection|(find|choose|looking for|suitable)[\w ]{0,12} (husband|wife)|\bsuitors?\b|proposes?\b|proposal/i, 1.1),
  theme('Also a love that isn’t allowed', /forbidden (love|affair)|love .{0,30}(forbidden|not allowed)|star-cross/i, 1.1),
  theme('Also grief', /\bgrie(f|ving|ves)\b|mourning|loss \(psychology\)|bereave/i, 1),
  theme('Also family secrets', /family secrets?|(secrets?|truth) (of|about|in) (the|her|his|their) (family|parents|mother|father|past)/i, 1.1),
  theme('Also twins', /\btwins?\b/i, 1),
  theme('Also an inheritance', /\binherit(s|ed|ance)?\b/i, 0.8),
  theme('Also an old house', /country (house|home)|\bmanor\b|old house|big house|\bmansion/i, 0.8),
  theme('Also servants and masters', /\bservants?\b|\bgoverness|\bbutler\b|\bhousemaid/i, 0.7),
  theme('Also poverty', /\bpoverty\b|\bslums?\b|\bpoor (people|family|boy|girl)|debtors|workhouse|\bhomeless/i, 0.9),
  theme('Also immigrants', /\b(im)?migrants?\b|\bemigrat|refugees?/i, 1),
  theme('Also about race', /\brac(ism|ial|ist)\b|segregat|apartheid|race relations|different races/i, 1.1),
  theme('Also Jewish life', /\bjew(s|ish)?\b|\brabbi|\bhasid|yiddish/i, 1.4),
  theme('Also drugs', /\bdrugs\b|\bheroin\b|addict/i, 1.1),
  theme('Also an unusual mind', /autis|asperger|schizophren|mental (illness|hospital|institution)|\bmadness\b|multiple personalit|amnesia/i, 1.2),
  theme(undefined, /\bdoctors?\b(?! (faust|zhivago))|\bphysicians?\b|\bsurgeons?\b/i, 0.7),
  theme('Also a priest', /\bpriests?\b|\bclergy|\bnuns?\b|\bvicar|\bmonks?\b|monastery|\babbey\b/i, 0.9),
  theme('Also a missionary', /missionar/i, 1.2),
  theme('Also a teacher', /\bteach(es|er|ers)\b/i, 0.8),
  theme('Also the theatre', /\btheat(re|er)s?\b|\bactors\b/i, 0.8),
  theme('Also a painter', /\bpaint(er|ers|ing|ings)\b|\bartists?\b/i, 1.1),
  theme('Also music', /\bmusic(al|ian|ians)?\b|\bpianist|\bcellist|\bviolin|\bcello\b|\bpiano\b|orchestra/i, 1.1),
  theme('Also about books', /\bbooksh|\bbooksell|\blibrar(y|ies|ian)\b|rare books|old books|manuscripts?\b|books and reading|book (thief|collector)/i, 1.4),
  theme('Also a circus', /\bcircus|\bcarnival|\bfairground/i, 1.5),
  theme(undefined, /\bjournalis|\breporter/i, 0.7),
  theme('Also farm life', /\bfarm(s|er|ers|ing)?\b|\bplaas\b|\bpeasant/i, 0.5),
  theme(undefined, /\bchocolat|\brestaurant|\bcoffee\b|\bchefs?\b/i, 1),
  theme('Also a wager', /\bwagers?\b|\bbets?\b|\bgambl/i, 0.9),
  // Out and about
  theme('Also pirates', /\bpirates?\b|buccaneer/i, 1.5),
  theme('Also a treasure', /\btreasures?\b/i, 1.2),
  theme('Also a shipwreck', /shipwreck|\bcastaway|\bwrecked\b|stranded|desert(ed)? island|washed (up|ashore)/i, 1.5),
  theme('Also the sea', /\bat sea\b|\bsailors?\b|\bsail(s|ing|ed)?\b|\bship\b|\bwhal(e|es|ing)\b|\bcaptain .{0,20}ship|\bvoyages?\b|seafar|\bmutin/i, 1.2),
  theme('Also an island', /\bislands?\b/i, 0.7),
  theme('Also the South Seas', /south seas|\b(in|across|of) the (south )?pacific\b(?! crest)|pacific (ocean|island)|polynesia|\btahiti|\bsamoa|easter island/i, 1.4),
  theme('Also survival', /\bsurviv(e|es|al)\b/i, 0.9),
  theme('Also the wild', /\bwilderness\b|\bjungle\b|\bin the wild\b|\bwolves\b/i, 1),
  theme('Also a journey', /\bjourney(s|ed)?\b|\bexpedition/i, 0.6),
  theme('Also flying', /\bpilots?\b|\baeroplanes?\b|\baircraft\b|\bairman|\bairmen|\bflying\b|\bballoon\b/i, 1.3),
  theme('Also explorers', /\bexplor(er|ers|ation)\b/i, 1),
  theme('Also a lion', /\blions?\b|\blioness/i, 1),
  theme('Also a dog', /\bdogs?\b/i, 0.8),
  theme('Also animals', /\banimals\b/i, 0.9),
  theme('Also cowboys', /\bcowboys?\b|wild west|western stories|\branch\b/i, 1.1),
  theme('Also Native Americans', /native american|\bindians\b|mohican|\bojibw|\bsioux/i, 1.1),
  theme('Also walking', /\b(walks?|hik(es?|ing)|walking) (the|across|alone|through)\b/i, 0.8),
  // Not a story
  study('Also philosophy', /philosoph|\bsocrates\b|\bethics\b|how to live|\bthinkers?\b/i, 1.6),
  study('Also psychology', /\bpsycholog(y|ist|ists)\b(?!\))|human behaviou?r|\bthe brain\b/i, 1.2),
  study('Also economics', /\beconom(ics|ists?)\b/i, 1.2),
  study('Also archaeology', /archa?eolog|prehistor|etruscan/i, 1.5),
  study('Also about other peoples', /anthropolog|ethnolog/i, 1.2),
  study('Also statistics', /statistic|probabilit|\bforecast/i, 1.2),
  study('Also genes and evolution', /\bgene(s|tics?)?\b|\bevolution\b|\bdarwin/i, 1.5),
  study('Also physics', /\bphysic(s|ist|ists)\b|\bradioactiv|\buniverse began|big bang|nuclear (physics|age)|\batom(s|ic)?\b/i, 1.3),
  study('Also engineering', /\bengineer(s|ing)?\b/i, 1),
  study('Also a holy book', /holy book|sacred (text|book|script)|scriptures?\b|\bquran|\bqur'an|book of mormon|\bbybel\b|hindu/i, 1.3),
  study(undefined, /\bfaith\b|christian(ity)?\b|\bbelief in god|religio|\bbuddhis|\bzen\b/i, 0.9),
  study('Also baking', /\bbaking\b|\bbak(e|es)\b|\bbread\b|\bcakes?\b|desserts?\b|puddings?\b|\bnageregte/i, 1.3),
  study('Also whisky', /\bwhisk(e)?y/i, 2),
  study('Also cooking from Asia', /\bsushi\b|\basian? (cook|recipes|food)|(sri lankan?|korean?|japanese|thai|chinese|philippine|filipino) .{0,20}(food|cook|dish|recipes)/i, 1.6),
  theme('Also letters', /\bletters (of|to|from|by|between)\b|letter[- ]writing/i, 0.9),
  theme('Also a diary', /\bdiar(y|ies)\b/i, 0.9),
  study(undefined, /\bpolitic(s|al|ian|ians)\b|\bpresident\b/i, 0.7),
  theme('Also South African history', /(history of south africa|grensoorlog|border war|great trek|voortrek|dorsland)/i, 1.3),
  theme('Also revenge', /\brevenge\b|\bavenge|vengeance/i, 1),
  theme('Also a disappearance', /\bdisappear|\bvanish|goes missing|missing (person|girl|boy|child|woman|man)/i, 1),
  theme('Also a forest', /\bforests?\b|\bwoods\b|\bthe Bos\b/i, 1),
  theme('Also the bush', /\bgame (ranger|reserve|warden)|\bthe bush\b|\bsafari|big[- ]game/i, 1.3),
  theme(undefined, /\buniversit(y|ies)\b|\bprofessors?\b|\bcollege\b|\bstudents?\b/i, 0.7),
  theme('Also a group of friends', /(three|four|five|group of) (young |old |teenage )?(friends|boys|girls)|best friends?|friendship in/i, 0.7),
  // How it feels: never said, but it counts
  theme(undefined, /\babus(e|ed|ive)\b|\brap(e|ed)\b|suicid/i, 0.7),
  theme(undefined, /\b(teenage(r|d)?s?|thirteen|fourteen|fifteen|sixteen|seventeen)\b/i, 1),
  theme(undefined, /\b(society|aristocra\w+|gentry|duke|countess|baron|heiress)\b/i, 0.5),
  theme(undefined, /\b(village|small town|villagers)\b/i, 0.5),
  theme(undefined, /\bwars?\b|\bbattles?\b|\bthe front\b/i, 0.7),
  theme(undefined, /\bcrim(e|es|inals?)\b|\brobber|\bkillers?\b|\bconvict/i, 0.9),
  theme(undefined, /\b(killed|found dead|dead body|killers?|corpse|police)\b/i, 0.8),
  theme(undefined, /South Africa\w*|\bAfrika(ans|ner\w*)\b|apartheid|\bBoers?\b|Cape Town|Johannesburg|Pretoria|Free State|Karoo|Knysna|Transvaal|\bZulu|\bXhosa/, 1),
  theme(undefined, /\b(widow(er|s)?|housewife|divorc\w+|middle-aged)\b/i, 0.6),
  theme(undefined, /\b(Afghan\w*|Kabul|India|Pakistan|Bangladesh|Burma|China|Chinese|Shanghai|Japan(ese)?|Korea|Vietnam|Saigon|Iran(ian)?|Saudi|Nigeria\w*|Biafra|Uganda|Congo|Botswana|Sarajevo|Bosnia\w*|Hong Kong|Kyoto|Kerala|Bombay|Mumbai|Jeddah)\b/, 1.1),
  // The form
  theme('Also short stories', /short stor(y|ies)|\bstories (by|from|about|of|set|in)\b|\bkortverhale|collection of (\w+ )?stories/i, 0.9),
  theme('Also a satire', /\bsatir/i, 0.9),
  // Places
  place('Scotland', 'Edinburgh|Glasgow|Highlands|Aberdeen', 1.2),
  place('Ireland', 'Dublin|Belfast', 1.3),
  place('London', '', 0.5),
  place('France', 'Paris|Provence|Brittany|Normandy|Carcassonne|Languedoc|Pyrenees', 1.1),
  place('Spain', 'Barcelona|Madrid|Seville|Andalusia', 1.3),
  place('Italy', 'Rome|Florence|Venice|Naples|Tuscany|Sicily|Milan|Verona', 1.1),
  place('Germany', 'Berlin|Munich|Hamburg', 1.1),
  place('Russia', 'Moscow|St\\.? Petersburg|Siberia', 1.4),
  place('India', 'Bombay|Mumbai|Calcutta|Delhi|Kerala|Simla|Lahore', 1.5),
  place('Burma', 'Rangoon|Pegu', 1.5),
  place('China', 'Shanghai|Peking|Beijing|Hong Kong', 1.4),
  place('Japan', 'Tokyo|Kyoto', 1.5),
  place('Afghanistan', 'Kabul|Herat', 1.7),
  place('Vietnam', 'Saigon', 1.5),
  place('the Middle East', 'Iran|Iraq|Israel|Jerusalem|Lebanon|Saudi Arabia|Jeddah|Baghdad|Palestine', 1.2),
  place('Bosnia', 'Sarajevo|Yugoslavia', 1.7),
  place('Australia', 'Sydney|Melbourne|Queensland|the outback', 1.3),
  place('South Africa', 'Cape Town|Johannesburg|Pretoria|Durban|Knysna|(?:Great )?Karoo|Transvaal|Free State|Natal|Soweto|the Cape|Sophiatown|Kalahari', 1.3),
  place('Nigeria', 'Lagos|Biafra', 1.6),
  place('Kenya', 'Nairobi', 1.6),
  place('Africa', 'Uganda|Congo|Botswana|Namibia|Angola|Zimbabwe|Rhodesia|Zanzibar|Sierra Leone', 1.1),
  place('Mexico', '', 1.4),
  place('South America', 'Peru|Brazil|Argentina|Chile|Guiana|Venezuela|the Amazon', 1.3),
  place('New York', 'Manhattan|Brooklyn|Harlem', 0.7),
  place('California', 'Los Angeles|San Francisco|Monterey|Hollywood', 1.2),
  place('the American South', 'Mississippi|Alabama|Georgia|Virginia|South Carolina|Missouri|Louisiana|St\\.? Louis|New Orleans', 1.3),
  place('Boston', 'Massachusetts|New England', 1.1),
];

/** What is said of a book instead of what is in it: "it came out in Germany" says nothing about where it happens. */
const OF_THE_BOOK = /\b(published|came out|first appeared|editions?|translat\w+|prize|award\w*|best-?sell\w+|filmed|the film|movie|was born|were born|grew up in|pen name|printed|english version|won the)\b/i;
const sentences = (text: string) => text.split(/(?<=[.!?…]["”’']?)\s+|\n+/);

// --------------------------------------------------------------------------------------- the words

const EMPTY = new Set(
  `about above across after again against ago all almost alone along already also although always among and another any anyone anything are around as at away back be became because become becomes been before begin beginning begins behind being best better between beyond big both bring brings but by came can cannot come comes coming could did different do does doing done down during each early eight either else end ends enough even ever every everyone everything eye eyes face far few find finds first five follow following follows for form found four from full gave get gets getting give given gives go goes going gone good got great had half hand has have having he her here hers herself high him himself his hold how however i if in includes including into is it its itself just keep keeps kept knew know known knows large last later least leave leaves left less let life like little live lived lives long look looking lost made make makes making man many may me men might mind more most much must my name named near never new next night no nobody nor not nothing now of off often old on once one only or other others our out over own part people perhaps place put puts quite rather real really same say says second see seen sees set seven several shall she should show side since six small so some someone something soon still such take taken takes taking tell telling tells ten than that the their them themselves then there these they thing things think this those though three through time times to together told too took toward towards true try tries turn turns two under until up upon us very want wants was way we well went were what when where which while who whole whom whose why will with within without woman women work works world would year years yet you young your
  adventure afrikaans american author based bestselling book books british century chapter character characters classic collection complete contains describe described describes edition english famous fiction form general great greatest illustrated includes introduction juvenile language literary literature literatuur masterpiece modern novel novels original page pages popular published reader readers reading romans series short stories story subject tale tales title volume volumes winning writer writing written wrote accessible_book open_syllabus_project protected daisy large type nonfiction fiksie`.split(/\s+/),
);

/** A word without its ending, so that "sailors" and "sailor" are the same. Good enough to compare, not to show. */
function stem(word: string): string {
  let w = word.replace(/['’]s?$/, '');
  if (w.length > 4) w = w.replace(/ies$/, 'y').replace(/(ss|sh|ch|x|z)es$/, '$1').replace(/([^su])s$/, '$1');
  if (w.length > 6) w = w.replace(/(ing|ed)$/, '');
  return w.replace(/(.)\1$/, '$1').replace(/e$/, '');
}

const WORD = /[\p{L}][\p{L}\p{M}'’]*/gu;

/** Everything one book needs to be compared, apart from the rest of the library. */
interface Traits {
  /** How often a word is in it. */
  words: Map<string, number>;
  /** Written with a capital only: a name. */
  names: Set<string>;
  small: Set<string>;
  /** Which themes, by their number, and how much it is about that: 1 is most. */
  themes: Map<number, number>;
  kinds: string[];
  /** Somebody says what it is about: without that there is nothing to go on. */
  told: boolean;
  /** Not a story. Nobody says so of every book. */
  fact?: boolean;
  /** To study from. */
  textbook: boolean;
  /** A bible, or what another faith reads. */
  holy: boolean;
  /** Several books in one binding: it is a bit of everything. */
  mixed: boolean;
}

const TOLD = ['fantasy', 'space', 'love', 'modern', 'past', 'horror', 'stage', 'verse'];
const TRUE = ['history', 'science', 'food', 'travel', 'lives'];
const textOf = ({ work: { title, about, subjects = [] } }: Book) => [title, about, ...subjects].join('\n');
const A_POEM = /\b(greek|epic|long|narrative|famous) poem\b|collection of (his |her )?(poems|poetry)|^(poems|verse)\b/i;
const STAGE = /\bplays?\b|\bplaywright|\ba (\w+ )?(tragedy|comedy)\b|comedies|tragedies|theat(re|er)|\btoneel|\bon stage\b|\bdrama\b/i;
const VERSE = /\bpoe(m|ms|try|t|ts)\b|\bverses?\b|\bsonnets?\b|\bgedigte|\bepic\b/i;
/** Of what nobody gave a kind that tells. */
const USEFUL = /\b(devotional|proverbs|guide|manual|handbook|textbook|introduction to|dictionary|how to|advice|essays|quotations|bible)\b/i;
/** …and what says that it is a story after all. */
const STORY = /\bnovels?\b|\bstor(y|ies)\b|\btales?\b|fiction|\bepic\b/i;
/** Nobody is told to read the Bible because they liked a cookery book. */
const HOLY = /\b(bible|bybel|testament|qur'?an|koran|torah|gita|book of mormon)\b/i;
const TEXTBOOK = /\b(textbook|handbook|reference (book|work)|for students|course)\b/i;
function isFact(kinds: string[], said: string): boolean | undefined {
  if (kinds.some((k) => TOLD.includes(k))) return false;
  if (kinds.some((k) => TRUE.includes(k)) || USEFUL.test(said)) return true;
  if (STORY.test(said) || kinds.some((k) => k === 'crime' || k === 'thriller')) return false;
  return kinds.every((k) => k === 'afrikaans') || undefined;
}
const traitsOf = new WeakMap<Work, Traits>();

/**
 * The kinds of a book that nobody checked: also those of another edition of it, and those of nearly
 * everything its writer wrote.
 */
function kindsWith(library: Library, book: Book): string[] {
  const kinds = new Set(kindsOf(book));
  if (!book.work.kinds) {
    if (/science fiction/i.test(book.work.subjects?.join() ?? '') && kinds.delete('science')) kinds.add('space');
    const checked = book.authors.slice(0, 1).flatMap((a) => library.booksBy(a.id)).filter((b) => b.work.kinds);
    const name = main(book.work.title);
    const same = checked.filter(({ work }) => [work.title, book.work.title].map((t) => fold(t)).some((t) => t.includes(name) && t.includes(main(work.title))));
    const like = same.length ? same : checked;
    const each = new Map<string, number>();
    for (const b of like) for (const k of kindsOf(b)) count(each, k);
    for (const [k, n] of each) if (like.length > (same.length ? 0 : 1) && n >= 0.6 * like.length) kinds.add(k);
  }
  kinds.delete('short');
  // Who likes plays doesn't have to like poems. When nothing says which it is, it can be both.
  if (kinds.delete('plays')) {
    let [stage, verse] = [STAGE.test(textOf(book)), VERSE.test(textOf(book))];
    if (stage === verse) {
      // What the writer mostly wrote.
      const all = book.authors.slice(0, 1).flatMap((a) => library.booksBy(a.id)).map(textOf);
      const more = all.filter((t) => STAGE.test(t)).length - all.filter((t) => VERSE.test(t)).length;
      if (more) [stage, verse] = [more > 0, more < 0];
    }
    if (stage || !verse) kinds.add('stage');
    if (verse || !stage) kinds.add('verse');
  } else if (A_POEM.test(book.work.about ?? '')) kinds.add('verse');
  return [...kinds];
}

function traits(library: Library, book: Book): Traits {
  const known = traitsOf.get(book.work);
  if (known) return known;
  const { title, subtitle = '', about = '', subjects = [] } = book.work;
  const kinds = kindsWith(library, book);
  const words = new Map<string, number>();
  const names = new Set<string>();
  const small = new Set<string>();
  const add = (text: string, much: number, subject = false) => {
    for (const [word] of text.matchAll(WORD)) {
      const lower = word.toLowerCase();
      if (lower.length < 3 || EMPTY.has(lower)) continue;
      const w = stem(fold(lower));
      if (!subject) (word === lower ? small : names).add(w);
      else small.add(w);
      words.set(w, (words.get(w) ?? 0) + much);
    }
  };
  add(about, 1);
  add(subjects.join('\n'), 0.8, true);
  add(`${title} ${subtitle}`, 0.5);
  const told = sentences(about).filter((s) => !OF_THE_BOOK.test(s)).join('\n');
  const said = [about, ...subjects].join('\n');
  const early = sentences(told).slice(0, 2).join('\n');
  const heading = [`${title}\n${subtitle}`, ...subjects, kinds.includes('afrikaans') ? 'Afrikaans' : ''].join('\n');
  const themes = new Map<number, number>();
  const fact = isFact(kinds, said);
  THEMES.forEach(({ is, say, study }, n) => {
    if (study && fact === false) return;
    const [inText, inHeading] = [is.exec(told), is.test(heading)];
    if (!inText && !inHeading) return;
    const again = inText && is.test(told.slice(inText.index + inText[0].length));
    themes.set(n, Math.min(1, (say ? 0.5 : 0.7) + (inHeading ? 0.3 : 0) + (inText && is.test(early) ? 0.25 : 0) + (again ? 0.25 : 0)));
  });
  const made: Traits = {
    words,
    names,
    small,
    themes,
    kinds,
    told: about.length > 40 || subjects.length > 1 || kinds.includes('food'),
    fact,
    textbook: TEXTBOOK.test(`${title} ${subtitle} ${about}`),
    holy: fact !== false && HOLY.test(title),
    mixed: title.split(/ \/ |; /).length > 2,
  };
  traitsOf.set(book.work, made);
  return made;
}

// ------------------------------------------------------------------------------------- the library

/** A kind of book says less when half of the house is one, and these say little about taste anyway. */
const KIND: Record<string, number> = { classic: 0.4, modern: 0.2, adventure: 0.45, family: 0.25, past: 0.4, science: 0.35, love: 0.8, children: 0.9, travel: 0.9, lives: 0.4, thriller: 0.75, history: 0.45, afrikaans: 1.1, space: 1.3, food: 1.6, stage: 1.4, verse: 1.4, crime: 1.2, funny: 0.85 };

interface Entry {
  book: Book;
  traits: Traits;
  /** What its words weigh together, for comparing long texts with short ones. */
  size: number;
  themes: number;
  kinds: number;
}

interface Index {
  entries: Entry[];
  at: Map<Id, number>;
  /** Per word the books that have it, and how much it weighs there. */
  posts: Map<string, [entry: number, weight: number][]>;
  themes: number[];
  kinds: Map<string, number>;
}

const count = <K>(map: Map<K, number>, key: K) => map.set(key, (map.get(key) ?? 0) + 1);
const sum = <T>(list: Iterable<T>, of: (t: T) => number) => {
  let all = 0;
  for (const one of list) all += of(one);
  return all;
};

/** In steps, so that whoever builds it can stop and let the phone do something else. */
function* build(library: Library): Generator<void, Index> {
  const books = library.owned.filter((b) => isForReading(b) || kindsOf(b).includes('food'));
  const all: Traits[] = [];
  for (const book of books) {
    all.push(traits(library, book));
    yield;
  }
  const small = new Set<string>();
  const inBooks = new Map<string, number>();
  const themed = new Map<number, number>();
  const kinds = new Map<string, number>();
  for (const t of all) {
    t.small.forEach((w) => small.add(w));
    for (const w of t.words.keys()) count(inBooks, w);
    for (const n of t.themes.keys()) count(themed, n);
    for (const k of t.kinds) count(kinds, k);
  }
  yield;
  // With a handful of books everything is rare: the few is kept from saying too much.
  const rare = (n: number) => Math.log((books.length + 8) / (n + 2)) + 0.3;
  const themes = THEMES.map(({ say, weight = 1 }, n) => (say ? 1 : 0.6) * weight * Math.max(0, rare(themed.get(n) ?? 0)));
  const worth = new Map([...kinds].map(([k, n]) => [k, (KIND[k] ?? 1) * Math.max(0.3, rare(n))]));
  const posts: Index['posts'] = new Map();
  const entries: Entry[] = [];
  for (const [n, t] of all.entries()) {
    let size = 0;
    for (const [word, often] of t.words) {
      const n2 = inBooks.get(word)!;
      const weight = (1 + Math.log(Math.max(0.5, often))) * rare(n2) * (t.names.has(word) && !small.has(word) ? 0.3 : 1);
      size += weight * weight;
      if (n2 < 2) continue; // nobody else has it
      const list = posts.get(word);
      if (list) list.push([n, weight]);
      else posts.set(word, [[n, weight]]);
    }
    entries.push({ book: books[n], traits: t, size: Math.sqrt(size), themes: sum(t.themes, ([i, much]) => themes[i] * much), kinds: sum(t.kinds, (k) => worth.get(k)!) });
    if (n % 20 === 0) yield;
  }
  return { entries, at: new Map(books.map((b, n) => [b.work.id, n])), posts, themes, kinds: worth };
}

const indexes = new WeakMap<Library, Index>();
const building = new WeakMap<Library, Promise<void>>();

function indexOf(library: Library): Index {
  let index = indexes.get(library);
  if (!index) {
    const steps = build(library);
    let step = steps.next();
    while (!step.done) step = steps.next();
    index = step.value;
    indexes.set(library, index);
  }
  return index;
}

const free = (run: () => void) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(run, { timeout: 500 }) : setTimeout(run, 20));

/** Gets ready to compare, a few milliseconds at a time while the phone has nothing else to do. */
export function prepareAlike(library: Library): Promise<void> {
  if (indexes.has(library)) return Promise.resolve();
  let ready = building.get(library);
  if (!ready) {
    ready = new Promise((done) => {
      const steps = build(library);
      const go = () => {
        const until = performance.now() + 6;
        while (performance.now() < until) {
          const step = steps.next();
          if (!step.done) continue;
          indexes.set(library, step.value);
          return done();
        }
        free(go);
      };
      free(go);
    });
    building.set(library, ready);
  }
  return ready;
}

// ------------------------------------------------------------------------------------- comparing

const share = (a: string[], b: string[]) => a.filter((x) => b.includes(x));
/** Homer and Homerus. */
const alikeNames = (a: string, b: string) => a.length > 3 && b.length > 3 && (a.startsWith(b) || b.startsWith(a));
const main = (title: string) => fold(title.split(/[:;/(]/)[0]).replace(/^(the|a|an|die|n) /, '').trim();

/** How well the two go together otherwise: a story and a manual, a picture book and a horror story don't. */
function fit(a: Entry, b: Entry): number {
  const [x, y] = [a.traits, b.traits];
  let much = 1;
  if (x.fact !== undefined && y.fact !== undefined && x.fact !== y.fact) much *= 0.5;
  if (x.textbook !== y.textbook) much *= 0.7;
  if (x.holy !== y.holy) much *= 0.5;
  const both = (k: string) => Number(x.kinds.includes(k)) + Number(y.kinds.includes(k));
  if (both('children') === 1) much *= both('fantasy') === 2 || both('classic') === 2 ? 0.8 : 0.65;
  if (both('food') === 1) much *= 0.35;
  if (both('afrikaans') === 1) much *= 0.85;
  if (both('horror') === 1) much *= 0.9;
  if (both('stage') === 1) much *= 0.8;
  if (both('verse') === 1) much *= 0.65;
  if (both('fantasy') === 1) much *= 0.85;
  if (both('space') === 1) much *= 0.9;
  if (both('funny') === 1) much *= 0.93;
  if (both('love') === 1) much *= 0.93;
  if (both('adventure') === 1 && both('fantasy') < 2) much *= both('classic') === 2 ? 0.93 : 0.86;
  if (both('classic') === 1 && both('stage') < 2) much *= both('fantasy') === 2 ? 0.75 : 0.88;
  if (y.mixed && !x.mixed) much *= 0.6;
  const [p, q] = [a.book.work.year, b.book.work.year];
  if (p && q && both('stage') < 2 && both('verse') < 2) {
    // Ten years is nothing for an old book, and a lot for a new one.
    const apart = Math.abs(Math.log(2040 - Math.max(p, 1500)) - Math.log(2040 - Math.max(q, 1500)));
    much *= 1.06 - Math.min(0.3, apart * 0.16);
  }
  return much;
}

/** Two kinds together say something that neither of them says alone. */
const PAIRS: [string, string, string][] = [
  ['fantasy', 'funny', 'Also funny fantasy'],
  ['fantasy', 'crime', 'Also magic and crime'],
  ['fantasy', 'children', 'Also fantasy for children'],
  ['space', 'funny', 'Also funny science fiction'],
  ['crime', 'past', 'Also crime in the past'],
  ['love', 'past', 'Also love in the past'],
  ['travel', 'funny', 'Also funny travels'],
  ['lives', 'travel', 'Also a true journey'],
  ['children', 'adventure', 'Also adventure for children'],
  ['funny', 'classic', 'Also an old funny book'],
  ['space', 'space', 'Also science fiction'],
  ['horror', 'horror', 'Also horror'],
  ['stage', 'stage', 'Also a play'],
  ['verse', 'verse', 'Also poetry'],
  ['thriller', 'thriller', 'Also a thriller'],
  ['afrikaans', 'afrikaans', 'Also in Afrikaans'],
  ['lives', 'lives', 'Also a true story'],
  ['history', 'history', 'Also history'],
];

/** A theme that half of the house has says nothing. */
const TELLING = 1.8;
/** A theme that one of them only mentions is no reason. */
const CLEAR = 0.7;

const UNSURE = ['stage', 'verse'];
/** The themes that both are clearly about, the most telling first. */
const shared = ({ themes }: Index, a: Entry, b: Entry) =>
  [...a.traits.themes].filter(([n, much]) => Math.min(much, b.traits.themes.get(n) ?? 0) >= CLEAR && themes[n] > TELLING).map(([n]) => n).sort((p, q) => themes[q] - themes[p]);

/** What can be said about why these two go together, the most telling first. */
function reasons(index: Index, a: Entry, b: Entry): string[] {
  const said = shared(index, a, b).flatMap((n) => {
    const { say, fact } = THEMES[n];
    return (a.traits.fact || b.traits.fact) && fact ? fact : (say ?? []);
  });
  const both = share(a.traits.kinds, b.traits.kinds);
  return [...said, ...PAIRS.filter(([p, q]) => both.includes(p) && both.includes(q) && !(p === q && [a, b].some(({ traits: t }) => UNSURE.every((k) => t.kinds.includes(k)) && UNSURE.includes(p)))).map(([, , say]) => say)];
}

/** Kinds with so many sorts of books in them that they say little by themselves. */
const BROAD = ['afrikaans', 'classic', 'modern', 'adventure', 'family', 'past', 'lives', 'history', 'science'];

/** How many books in a row may give the same reason. */
const SAME = 3;

export function alike(library: Library, book: Book, most = MOST): Alike[] {
  const index = indexOf(library);
  const { entries, at, posts } = index;
  const here = at.get(book.work.id);
  const me = entries[here ?? -1];
  if (here === undefined || !me.traits.told) return [];
  const words = new Float64Array(entries.length);
  const biggest = new Float64Array(entries.length);
  for (const word of me.traits.words.keys()) {
    const list = posts.get(word);
    if (!list) continue;
    const mine = list.find(([n]) => n === here)![1];
    for (const [n, weight] of list) {
      words[n] += mine * weight;
      if (mine * weight > biggest[n]) biggest[n] = mine * weight;
    }
  }
  const writers = new Set(book.authors.map((a) => a.id));
  const names = book.authors.map((a) => fold(a.name));
  const row = new Set(library.seriesWith(book.work.id));
  const own = new Set(book.copies.map((c) => c.id));
  const found = entries.flatMap((other, n) => {
    if (n === here || !other.traits.told || other.book.authors.some((a) => writers.has(a.id) || names.some((name) => alikeNames(name, fold(a.name)))) || main(other.book.work.title) === main(book.work.title)) return [];
    if (other.book.copies.some((c) => own.has(c.id)) || library.seriesWith(other.book.work.id).some((s) => row.has(s))) return [];
    const { traits: t } = other;
    const themes = sum(me.traits.themes, ([i, much]) => index.themes[i] * Math.min(much, t.themes.get(i) ?? 0) ** 2) / ((me.themes + other.themes) / 2 + 4);
    const kinds = sum(me.traits.kinds, (k) => (t.kinds.includes(k) ? index.kinds.get(k)! : 0)) / (0.65 * Math.max(me.kinds, other.kinds) + 0.35 * Math.min(me.kinds, other.kinds) + 2.5);
    // One rare word that happens to be in both isn't a likeness.
    const text = (words[n] - 0.7 * biggest[n]) / (me.size * other.size || 1);
    const score = (2 * themes + 1.4 * kinds + 2.4 * text) * fit(me, other);
    if (score < ENOUGH) return [];
    if (!shared(index, me, other).some((n) => THEMES[n].say)) {
      const close = share(me.traits.kinds, t.kinds).some((k) => !BROAD.includes(k));
      if (score < (close ? ENOUGH_OF_A_KIND : ENOUGH_OF_A_BROAD_KIND)) return [];
    }
    return [{ other, score }];
  });
  found.sort((a, b) => b.score - a.score);
  const least = Math.max(ENOUGH, (found[2]?.score ?? 0) * NEARLY);
  const list: Alike[] = [];
  const met = new Set<unknown>();
  const said = new Map<string, number>();
  for (const { other, score } of found) {
    if (score < least || list.length >= most) break;
    // One of each writer and each series: the rest is on their own page.
    const same = [...other.book.authors.map((a) => a.id), ...library.seriesWith(other.book.work.id), main(other.book.work.title)];
    if (same.some((s) => met.has(s))) continue;
    same.forEach((s) => met.add(s));
    const why = reasons(index, me, other).find((r) => (said.get(r) ?? 0) < SAME);
    if (why) count(said, why);
    list.push({ book: other.book, why });
  }
  return list.length > 1 || found[0]?.score > GOOD ? list : [];
}
