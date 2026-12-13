// Word Builder — a game plug-in for the family games shell (see GAMES.md).
//
// Grandparent-first: six or seven big letter tiles sit in a circle. Tap them (or type) to spell a word of
// three letters or more, then press ✓ Enter. The words to find wait as rows of empty boxes, grouped by
// length; every other real word you make is a "bonus word" — never a penalty, nothing timed.
// 💡 Help writes the next letter of a word into its boxes.
//
// Accessible: every letter is a button with a spoken name, the word being spelled is a live region, the
// boxes say how long each word is and what is already known, and every result is announced in words.
// Keyboard: type the letters, Backspace takes one back, Enter checks, Escape clears, 0 shuffles, ? helps.
//
// Deterministic: recipe { g:'wordbuild', s:seed, l:level } builds the same puzzle on every device.
//
// Word list: derived from SCOWL via the npm package wordlist-english@1.2.1 (MIT). Offensive words removed
// with cuss@2.2.0 (MIT) and hand-made block lists. SCOWL notice:
//   Copyright 2000-2019 by Kevin Atkinson. Permission to use, copy, modify, distribute and sell these word
//   lists, the associated scripts, the output created from the scripts, and its documentation for any
//   purpose is hereby granted without fee, provided that the above copyright notice appears in all copies
//   and that both that copyright notice and this permission notice appear in supporting documentation.
//   Kevin Atkinson makes no representations about the suitability of this array for any purpose. It is
//   provided "as is" without express or implied warranty.
// (SCOWL also includes material from other word lists under similar permissive notices; see
//  http://wordlist.aspell.net/scowl-readme/ for the full set.)
//
// W1: everyday words (SCOWL size 10), W2: common words (size 20) — both may be goal words.
// WX: accepted as bonus words only (rarer inflections, or words too gloomy or odd to ask for).

const W1 = 'ability able about above absence accept accepts access accord accords account achieve acquire across act acted acting action actions active acts actual add added adding address adds adjust admit admits adopt adopted adopts advance advice advise advised advises affect affects afford afraid after again against age agency ages ago agree agreed agrees ahead aid aim aimed aiming aims air alarm album alias alive all allow allowed allows almost alone along already also alter altered alters always amount amounts amuse amused amuses amusing ancient and angle animal annoy annoyed annoys annual another answer answers any anybody anyone anyway apart apology appeal appear appears apple applied applies apply approve are area areas argue argued argues arguing arise arises arm around arrange arrive arrived arrives art article artist aside ask asked asking asks asleep aspect aspects assume assumed assumes assure assured assures ate attach attempt attend attends attract author authors autumn average avoid avoided avoids awake award aware away awkward back backed backing backs bad badly balance ball ban band bank bar bars base based bases basic basing basis battery bear bearing bears became because become becomes been before began begin begins begun behalf behave behind being believe belong belongs below benefit besides best bet bets better betting between beyond bid bidding bids big biggest bill bind binding binds biology bit bite bites biting bits bitten bizarre blame blank block blue board boards boat bodies body book books boot bore borne borrow borrows both bother bothers bottle bottom bought bound box boxes boy bracket branch brand breach break breaks bridge brief briefly bright bring brings broke broken brother brought brown bucket budget bug bugs build builds built bulk buries bury burying bus busy but button buy buying buys call called calling calls came can cannot capable capital captain car card cards care careful cares carried carries carry case cases cat catch catches caught cause caused causes causing cease cell cent central century certain chain chair chance chances change changed changes channel chaos chapter charge charged charges cheap cheaper check checked checks child chip chips choice choose chooses chose chosen circle circuit citizen city claim claimed claims clarify class classes clean clear cleared clearer clearly clears clever clock close closed closely closer closes closest closing club clue code coded codes coding coffee cold collect college column combine come comes coming command comment common company compare complex compose compute concept concern confirm confuse connect consist contact contain content context control convert cope copied copies copy copying core corner corners correct cost costing costs could council count counted counter country counts county couple course courses court cover covered covers crazy create created creates credit crisis crisp crisps cross cry culture cup cure curious current cut cuts cutting cycle cycles daily damage damaged damages danger dare dark data date dated dates dating day days deal dealing deals dealt dear debate decade decent decide decided decides declare deduce deep deeply default define defined defines degree degrees delay delete deleted deletes deliver demand demands depend depends depth derive derived derives design designs desired desires desk despite detail details detect detects develop device devices devote devoted devotes did differ digit digital digits dinner direct directs disc discs discuss disk dislike display distant disturb divide divided divides does dog doing dollar domain done door doors double doubt down dozen dozens drastic draw drawing drawn draws dream drew drink drive driven driver drivers drives driving drop dropped drops drove dry dubious due dump during duty each earlier early earth ease easier easiest easily east easy eat eaten eating eats economy edge edit edited editing edition editor editors edits effect effects effort efforts eight either elect elected elects element else empty enable enables end ended ending ends enjoy enough ensure ensured ensures enter entered enters entire entitle entity entries entry equal equally eraser err error errors escape even evening event events ever every exact exactly examine example except excess exclude excuse exist existed exists expand expands expect expects expense expert experts explain express extend extends extent extra extract extreme eye eyes face fact factor factors facts fail failing fails fair fairly fall fallen falling falls false family famous fan fancy far farm farther fashion fast faster fastest fate father fault faults feature fed federal feed feeding feeds feel feeling feels feet fell felt few fewer fewest field fields figure figures file filed files filing fill filled filling fills film final finally find finding finds fine finger fingers finish finite firm firmly first firstly fiscal fish fishes fit fits fitted fitting five fix fixed fixes fixing flag flash flashed flashes flat flew flies flight float floated floats floor flow flown fly flying folk folks follow follows food foot for force forced forces forcing foreign forever forget forgets forgot form formal format formed former forming forms forth fortune forward found four fourth frame free freedom freely french fresh friend friends fries from front fry full fully fun fund funds funny further future gain gained gaining gains game games gap garden gather gave general genuine get gets getting girl give given gives giving glad glass global goes going gone good goods got grand grands grant granted grants graph graphic great greater greatly green grew grind grinds ground grounds group groups grow growing grown grows growth guard guess guessed guesses guide guy habit habits had hair half hall hand handed handing handle handled handles hands handy happen happens happily happy hard hardest hardly has hat have having head headed header heading heads health healthy hear heard hearing hears heart heat heavily heavy held hello help helped helpful helping helps her here herself hid hidden hide hides hiding high higher highest highly hill him himself hint hints his history hitting hold holding holds holes holiday home honest hope hoped hopes hoping horse horses host hot hotel hour hours house how however huge human hundred hung hunt hurry husband ice idea ideal ideas ignore ignored ignores image images imagine impact implied implies imply impose imposed imposes improve inch inches incline include income indeed index inform informs initial inner input inputs insert inserts inside insist insists install instant instead intend intends into invalid invent invents invite invited invites involve isolate issue issued issues issuing item items its itself job jobs join joined joining joins joke joy judge jump jumps junk just justify keen keep keeping keeps kept key keys kind kindly kinds king knew knock knocked knocks know knowing known knows label labels lack lacked lacking lacks ladies lady lain land landed landing lands large largely larger largest last lasts late later latest latter law laws layout lazy leach lead leader leading leads leaf learn learns least leave leaves leaving lecture led left leg legal legally legs lend length less lesser lesson lessons let lets letter letters letting level levels liable library lie lied life lift light lights like liked likely likes liking limit limited limits line linear lines link linked linking links list listed listen listing lists little live lived lives living load loaded loading loads loan local lock locked locking locks log logged logging logic logical logs long longer longest look looked looking looks loop loose lorries lorry lose loses losing loss lost lot lots loudly love low lower lowest luck lucky lunch lying machine made magic mail main mainly major make makes making man manage managed manager manages manner manual manuals many map march mark marked market marking marks marry mass massive master match matches matter matters maximum may maybe mean meaning means meant measure media medical medium mediums meet meeting meets member members memory men mention mere merely merit merits mess message messy met metal method methods middle might mile miles million mind minded minding minds mine minimal minimum minor minute minutes miss missed misses missing mistake mistook misuse mix mixed mixes mixing mode model models modern modify moment money monitor month months moral more morning most mostly mother motion mouth move moved moves movie moving much music must myself naive name named namely names naming nation natural nature naughty near nearby nearer nearest nearly neck need needed needing needs neither nervous net network never new news next nice nicer nicest night nine nobody noise noisy none nor normal north not note noted notes nothing notice noticed notices notify noting novel now nowhere numb number numbers obey object objects obscure observe obtain obtains obvious occupy occur occurs odd odds off offer offered offers office officer offices often oil old older oldest omit omits omitted once one ones only onto open opened opening opens operate opinion oppose opposed opposes option options order ordered orders origin other others ought our ours out outer output outside over overall owe owed owes owing own owner owners pack package packet page pages paid pair pairs paper papers parent park part partial parties partly parts party pass passed passes passing past patch path patient pattern pause pay paying pays peace peak pen people per perfect perform perhaps permit permits person persons petrol phase phone phrase phrases pick picked picking picks picture piece pieces pile pint pipe place placed places placing plain plan plane planet planned plans plant plastic play played playing plays plea please pleased pleases plenty plot plots plug plus pocket poem poet point pointed points policy poll pool poor pop popular port post posted posting posts pound pounds power powers precise prefer prefers prepare present press pressed presses presume pretty prevent price prices primary prime print printed printer prints prior private problem process produce product program project promise prompt prone proof proper propose protect protest prove proved proves provide proving public publish pull pulled pulling pulls pure purely purpose push pushed pushes pushing put puts putting qualify quality quarter queue quick quicker quickly quiet quietly quit quite quits quote quoted quotes quoting race radio rain raise raised raises raising ran random range rapid rapidly rare rarely rate rather raw reach reached reaches react read reader readers readily reading reads ready real reality really reason reasons recall receive recent record records recover red reduce reduced reduces refer refers reflect refuse refused refuses regard regards region regret regular rejects relate related relates release rely remain remark remarks remind reminds remote removal remove removed removes repair repeat repeats replace replied replies reply report reports request require reserve resort respect respond rest restart restore result results retain return returns reveal reveals reverse review rewrite rid ridding ride rids right rights ring rise risk river road role roll room rooms root rough roughly round route routine row rubber rubbish rule rules run running runs rush sadly safe safely safer safest safety said saint sake sale sales same sample sat satisfy save saved saves saving saw say saying says scale scan scene scheme school schools science score scores scrap scratch screen screens script search season second seconds secret section secure see seeing seek seeking seeks seem seemed seeming seems seen sees select selects self sell selling sells seminar send sending sends senior sense sent serial series serious serve served server serves service serving session set sets setting settle settled settles seven several severe shall shame shape share shared shares sharing sharp she sheet shelf shell shift ship shop shopped shops short shorter shortly should show showed showing shown shows shut shuts side sides sight sign signal signals signed signing signs silly similar simple simpler simply since single sit site sites sits sitting six size sizes skill skills sleep slight slip slow slower slowest slowly small smaller smile smooth social society soft sold solely solid solve solved solves solving some somehow someone son soon sooner soonest sorry sort sorted sorting sorts sought sound sounded sounds source sources south space spaces spare speak speaker speaks special specify speech speed spell spells spend spends spent spirit spite split splits spoke spoken spot spots spotted spread spreads spring square stable staff stage stages stand stands start started starts state stated states stating station status stay stayed staying stays step stick sticks still stock stone stones stood stop stopped stops storage store stored stores storing story strange stream street strict strike strikes string strings strong struck stuck student studied studies study stuff style subject submit submits subset subtle succeed success such sudden suffer suffers suffice sugar suggest suit suited suiting suits sum summary summer sun supply support suppose sure surely surface survey survive suspect suspend switch symbol symbols system systems table tables take taken takes taking talk talked talking talks tape tapes target task tasks taste taught tax tea teach teacher teaches team tedious teeth tell telling tells ten tend tends term terms test tested testing tests text than thank thanks that the their them then theory there thereby these they thin thing things think thinks third this those though thought three threw through throw thrown throws thus ticket tickets tie tied ties tight till time timed times timing tin title titles today token told tonight too took tooth top topic topics total totally touch touched touches toward towards town trace track tracks traffic train trained trains trapped traps travel treat treated treats tree trees trial trick tried tries trip trivial trouble truck trucks true truly trunk trust trusted trusts truth try trying tune turn turned turning turns twelve twenty twice two tying type typed types typical typing unable unaware unclear under unhappy uniform unique unit unite units unknown unless unlike until unusual update updated updates upon upper upset upsets upwards usage use used useful user users uses using usual usually utility utterly vague vaguely valid value values van vans varied varies variety various vary varying vast vastly vector version very via vice video view views virtue visible vision visit vital voice volume vote votes wait waited waiting waits walk walked walking walks wall walls want wanted wanting wants warm warn warned warning warns was wash waste wasted wastes wasting watch watched watches water way ways wear wearing wears weather week weekend weeks weight weird welcome well went were west western what wheel wheels when where whether which while white who whoever whole whom whose why wide widely wider widest wife wild will willed willing wills win wind window windows winning wins winter wire wise wish wished wishes wishing with within without woman women won wonder wonders wooden word worded wording words wore work worked worker workers working works world worn worried worries worry worse worst worth worthy would write writer writes writing written wrong wrote year years yellow yes yet you young your yours zero';
const W2 = 'abandon abide abolish abroad absent absorb absorbs absurd abysmal accent accents accuse accused accuses ace acid acorn acronym actor actors acute adapt adapted adapts adhere adhered adheres adjusts admire adults advent adverse advert adverts adviser aerial aged agenda agent agents aided aiding aids airport akin alarmed alarms albums alert algebra alien aliens align aligned aligns alike allege alleged alleges allies ally aloud alpha amaze amazed amazes amazing amber ambient amend amended amends ample anagram anarchy anatomy angel angels anger angles animals anomaly antique apathy appeals append appends appoint apt arc arcade arcane arch archaic archive arena arisen arising armed arming arms arose array arrays arrival arrow arrows artists arts ash ashamed ashes assert asserts assess asset assets assign assigns assist assists assort assorts atlas atom atomic atoms attain audible audio aunt await awaited awaits awarded awards axiom axioms axis baby backlog badge baffle baffled baffles bag baggage bags bake baked bakes baking ballet ballot banal bands bang banks banned banner banning bans bare barely bargain bark barked barking barks baroque barred barrel barrier barring basics basket bass basses bat batch bath baths battle bay beach beam bean beans beard bearded beards beasts beaten beating beauty bedroom beds beef beg behaved behaves beings belief beliefs bell bells beloved belt bench bend bending bends beneath beside beta beware bias biased biases biasing bicycle billion bills bin bird birds biscuit bishop bitter blamed blames blaming blanket blanks blast blasted blasts blatant bless blessed blesses blew blindly blink bliss blob blocked blocks blowing blown blows blues blurb boats boggle boggles bogus boil boiled boiling boils bold bolt bond bonus booked booking booklet boost boots border bored boredom bores boring born boss bottles bounce bounds bout bow bowl boys brain brains brake brakes branded brands brass brave bread breath breathe bred breeze brick bricks bridges brigade broad broadly browse browsed browses brush bubble buck bucks bulb bulbs bull bump bunch bundle burden burned burning burns burnt burst bursts buses bush butter buttons buyer buyers bypass cabbage cabinet cable cabled cables cabling cage cake cakes caller calm cam camera cameras camp camps campus cancel cancels cans cap caps capture carbon cared career careers caring carpet carrier carrot carrots cars cartoon cased cash casing cast casting castle casts casual cater catered caters cats cattle causal caution cave caveat ceased ceases ceasing ceiling cells censor censors chains chairs chalk chamber chaotic chap chapel chaps charity charm charmed charms chart charter charts chase chased chases chasing chat chats chatted cheaply checker cheek cheer cheers cheese chemist chess chest chew chewed chewing chews chicken chief choices choir chop chopped chops choral chord chorus chuck chucked chucks chunk chunks cider cinema circles cite cited cites cities citing civil clarity clash clashes classed classic clause clauses cleaned cleaner cleanly cleans click client clients cliff climate climb climbed climbs clinic clip clipped clips clique clocks clog clone clones closet closure cloth clothe clothed clothes cloud clouds clubs clues clumsy cluster coach coal coarse coast coat coats cobbler coin coined coining coins collar collate colony columns combat comedy comfort comic comics comma commas commit commits commons compact compel compels compete compile comply conceal concede concert concise concur conduct confess confine conform congest consent console consult consume contend contest contour convey cook cooked cookie cookies cooking cooks cool cooled cooling cools coped copes coping copper corn cosmic costed costly cotton cough counsel coupled couples courage courier courts cousin cow cows crack cracked cracks craft cramp cramped cramps crawl crawled crawls cream creator credits creed creep crew cricket cried cries critic critics crop crops crossed crosses crowd crowded crowds crown crucial crude cruise cruised cruises crunch crying cryptic crystal cube cubic cuddly cue cunning cups cured cures curing curly curry curtain curve curves custard custom customs cute cycled cycling cyclist daft damp dance danced dances dancing dangers dared dares daring darling dash dashed dashes dashing dawn daytime deaf dealer dealers debated debates debt decades decimal deck decline decode decoded decodes deduced deduces deed deeds deeper deepest defeat defeats defect defects defend defends defy degrade delayed delays delight delta denied denies denote denotes dense density dentist deny denying deprive depths deputy derange descend desert deserts deserve desktop despise destine detach deter detract devise devised devises devoid diagram dial dialect dials diary dice dictate diesel diet differs dig digest digging dignity digs dilemma dim dine dined diner dines dining dip dire dirt disable discard disco dish dishes dismiss dispose dispute disrupt distort ditch dived diverse divert diverts dives divine diving doctor doctors dodge dogma dogs dollars donate donated donates dose doses dot dots dotted dotting doubled doubles doubts draft drafted drafts drag dragged dragon drags drain drained drains drama drank dreams dreary dress dressed dresses dried dries drift drill drinks drip dripped drips drivel drum drums drying dual duck ducks dug dull dumped dumping dumps dust dustbin dusty duties dynamic eager eagerly eagle ear earn earned earning earns ears eastern eater echo echoed echoes echoing ecology edges educate egg eggs eighth elderly elegant eleven embed embeds emerge emerged emerges eminent emit emotion empire employ employs emptied empties emulate enabled enclose encode encoded encodes endings endless enemies energy enforce engage engaged engages engine engines enhance enjoyed enjoys enlarge entail entails envy epic episode equals equate equip equips era erase erased erases erasing escaped escapes essay essays essence estate eternal ethic ethical ethics evenly evident evolve evolved evolves exam exams exceed exceeds excepts excite excited excites excuses exempt exhaust exhibit exit exited exiting exits exotic expire expired expires expiry explode exploit explore export expose exposed exposes extant extents extras fabric faced faces facing factory factual faculty faint fainter fairer fairest fake fallacy fame fans fantasy farce fare farmer farmers fathers fatuous faucet faulty feat fee feeble fees fellow fellows female females fence fender fenders fetch fever fiction fiddle fiddled fiddles fierce fifteen fifth fifty figured filmed filming films filter filters finals finance fined finer fines finest fining fired fires firms fished fishing fiver fizzy flagged flags flame flames flaw flawed flawing flaws fleet flesh flip flipped flips flood flooded floods floors floppy flour flowed flower flowers flowing flows fluent fluffy fluid flush flushed flushes flute foam focus fog fold folded folder folders folding folds fond font fonts foods forbade forbid forbids forest forests forgave forgive fork formats formula forty forum fossil fought foul founded founds fragile frames frank frankly frantic freed freeing frees freeway freeze freezes fried fringe frog frogs frown frowned frowns froze frozen fruits frying fudge fuel fuller fullest fume fumes funded funding funnier fur furry fuse fusion fuss fussy futile fuzzy galaxy gaps garage garble garbled garbles gardens gasp gate gates gateway gathers gear geared gearing gears gender gene generic genes genetic genius genre gentle gently geology gesture giant gift gifts gig gladly glance glasses glean gleaned gleans glory glossy glove gloves glow glowed glowing glows glue gnome goal goals goat gods gold golden golf goodbye goodies goody gospel gossip govern governs gown grab grabbed grabs grace grade grades gradual grain grammar graphs grasp grass gravity greasy grid grip grips groan grouped guarded guards guest guests guided guides guiding guitar gulf gum guys hail haircut hairs hairy halls halt halted halting halts halve halves ham hammer handful handler happier harden hardens hardy harmony harsh hash hassle hasten hasty hats hay hazard hazards hazy headers heap hearts heated heating heats heaven heavens heavier heel heels height heights helmet herd hero heroes heroic herring highway hills hinted hinting hip hire hired hires hiring hobby holder holders hollow holy homes honesty honey hooked hooking hooks hopeful horde hordes horizon hosts housed houses housing hugely humane humans humble humbly hungry hunted hunting hunts hut hyphen icon icons ideally ideals idiom immense immune impair impairs import imports impress impulse inane incur incurs indent indexed indexes induce induced induces indulge inertia infant infect infects infer inflict inhabit inherit inhibit inject ink insect insects insight inspect inspire intact intake intense intent inter interim inverse invert inverts invest invoke invoked invokes ion irate iron ironic irony island islands jack jacket jackets jam jammed jamming jams jargon jazz jealous jeans jellies jelly jest jet jointly joints joked jokes joking jolly journal journey judged judges judging juice jumped jumping jungle junior jury justice keeper kernel kettle keyed keying keyword kids kingdom kings kit kitchen kits knee knees knight lab labs lad ladder lag lake lamp lane lark laser lasers lasted lasting lately laugh laughed laughs launch lawn lawyer lawyers layers leaders leaflet league leak lean leaned leaning leans leap leather legend legible leisure lemon lending lends lengths lengthy lenient lens lenses lent liaison liberty lid lifted lifting lifts lighted lighter lightly limb limbs lined lining linkage lion lip lips liquid listens lit literal litter lively liver loader loans lobby locally locals locate located locates lodge logo loops loosely lord lords losses loud louder loudest loved lovely lover lovers loves loving lowered lowers loyal luckily luggage lump lumps lung lungs lurk lurked lurking lurks luxury lyric lyrics madness magical mailbox mailed mailing mails mains maize maker makers male males mandate mangle mangled mangles mania mankind manned manning mapped mapping maps margin margins marital marker markers markets married marries mask masses masters matched matrix mature mayor maze meal meals meat melody melt mend mended mending mends mental menu menus mercury mercy merge merged merges merging merry messed messes messing meter meters metric metro metros mice midday mighty migrate mild mildly mileage milk mill mimic mined mines mining mint minus miracle mirror mirrors misread mission mist mists mixture mobile mock modes modest module modules mole moments monarch monkey monkeys monster monthly mood moon moons morally morals mothers motions motive motives motor motors motto mount mounted mounts mouse movies mud muddle muddled muddles mug mugs mumble mundane muscle muscles museum museums musical mutter mutters mutual mystery mystic myth myths nail nailed nailing nails narrow nastier nations native natives neat neatly needle needles negate neglect nerve nerves nest nested nesting nests nets neural neutral newer newest newly nicely nights noble node nodes noises nominal noon norm nose noses notable notably notion notions noun nouns novels novelty novice novices null numeral numeric nun nuns nurse nurses nut nuts oar obeyed obeying obeys oblige obliged obliges obsess ocean oddly offend offends offhand offset offsets oneself ongoing onion onus openly opera operas oppress opt opted optic optical optimal optimum opting opts orange orbit orbital organ organic organs orient orients origins outcome outcry outline outlook outputs outrage outset overdue overlap overly owned owning owns oxygen ozone pace packed packets packing packs pad padded padding pads paged paging paint painted paints palace pale pan panel panels pant pants par parade paradox pardon parents parity parked parking parks parody parrot partner passage passion passive paste pat patched patches patent paths paused pauses pausing payment peaks peanut peanuts peasant pedal pedant pedants peer peers pence pencil pending penguin pennies penny pens peoples percent periods persist pet petty phased phases phasing phoenix phoned phones phoning photo photos phrased physics piano pie pig pigeon pigs piles pill pills pilot pin pinch pinched pinches pink pins pints pipes pit pitch pitfall pity pizza pizzas plainly planes planets planted plants plaster plate plates player players plotted plotter ploy plugged plugs plural pockets poems poetic poetry poets pointer poke polar pole polish polite polls pompous poorer poorest poorly popped popping pops pork ported porter porters porting portion portray ports pose posed poses posing possess postage postal poster posters potato pour poured pouring pours powder powered praise pray prayed prayer prayers praying prays preach precede predict preface prefix premise premium pretend prevail preview priced pricing pride priest priests primes prince privacy prize prizes pro proceed profile profit profits prolong promote prompts pronoun proofs prophet prose protein proud proven provoke pudding pulp pulse pulses pump pumped pumping pumps pun puns punt punts pupil pupils purge purity purple pursue pursued pursues pursuit puzzle puzzled puzzles python quantum queen queens queries query quest queued queues queuing quibble quieter quiz quota quotas rabbit rabbits raced races racing rack racket racks radar radios radius rag rage raid raids rail rails railway rainbow rained raining rains ram rampant rang ranged ranges ranging rank ranks rarer rarest ratio ratios rattle rattled rattles rave raved raves raving ray razor reacted reactor reacts realm realms rear rebuild rebuilt recalls receipt recipe recipes reckon reckons reclaim recruit rectify recycle refine refined refines reflex reform reforms refrain refresh refund refusal refute regain regime regions regrets reign relax relaxed relaxes relay relied relief relies relieve relying remedy rename renamed renames render renders renew renewed renews rent repairs repent reread rereads rescue resent reset resets reside resides resign resigns resist resolve resorts rested resting rests resume resumed resumes retail retains retire retired retires retract reuse revenue revert reviews revise revised revises revolt revolts reward rewards rewrote rhyme rhythm ribbon rice rich richer richest ridden rides riding rightly rigid ringed ringing rings rip ripped ripping rips risen rises rising risked risking risks risky ritual rituals rival rivals rivers roads robot robots robust rock rocks rod rode roles rolled rolling rolls roman romance roof roots rope rose rotate rotated rotates rotten rounded rounds routes routing rows royal rub rude ruled ruler rulers ruling rung rural rushed rushes rushing rusty sacred sadden saddens saga sail sailed sailing sails salary salt sampled samples sand sane sang sanity sank sauce savings scaled scales scaling scandal scanned scanner scans scarce scarf scarlet scatter scenery scenes schemes scholar scope scored scoring scotch scraps scripts scroll scrolls sea seal sealed sealing seals seat seats secrets sector secular seed segment seldom selfish sender senses sequel sermon servers seventh shade shades shadow shake shaken shakes shaking shaky shallow shaped shapes shaping sharply shed sheds sheep sheer sheets shells shelter shelve shelves shifted shifts shine shined shines shining shiny shipped ships shirt shock shocked shocks shoe shoes shone shook shorten shorts shout shouted shouts shove shower showers shy sided siding sigh sighted sights silence silent silicon sillier silver sincere sing singer singers singing singles sings sink sinking sinks sir sister situate sixteen sixth sixties sixty sized sizing sketch skilled skin skip skipped skips skirt sky slang sleeps slept slice sliced slices slicing slid slide slides sliding slim slipped slips slogan sloppy slot slots slowed slowing slows smart smell smells smelly smiled smiles smiling smith smug snack snag snail sneak sneaked sneaks sneaky sniff snow soap sober sock socket sockets socks soil solar sole soles solo song songs sons sore soul souls soup spaced spacing span spares spatial species sped speeds sphere spies spike spill spin spiral spirits spits spoil spoils sponsor spoof spool sport sports spout sprang spray springs sprung spur spy squad squared squares squash squeeze stack stacks stagger stair stairs stake stale stall stamp stamped stamps stance star stare stared stares staring stark starred stars starter startle static steady steam steel steep steer steered steers stem stems stepped steps stereo sterile sticky stiff stir stirred stirs stocks stole stolen stomach stories storm storms strain strains straw stray streams streets stress stretch strive studio stuffed stuffs stumble stun stunned stuns stunt styles subtly subway subways suffix suite summed summing sums sundry sung sunk sunny sunrise super superb supreme surname surplus surveys sustain swam swamp swamped swamps swap swapped swaps swear swears sweat sweats sweep sweeps sweet swept swim swims swing swore sworn swum symptom synonym tab tabs tack tacked tacking tackle tackled tackles tacks tactic tactics tag tail tailor tailors tails taker takers tale talent talents tales tall tame tangent tap targets tasted tastes tasting taxes taxi teams teapot tear tearing tears teenage temper temple tempt tempted tempts tended tender tending tennis tens tense tension tenth termed terming terse texts textual thanked theirs theme themes theorem therapy theses thesis thick thieve thieves thirst thirty thread throat throats thrust thrusts thumb tick tidied tidies tidy tidying tiger tightly tile tiles timer tins tiny tip tips tire tired tires tiring toad toast toe toes toggle tokens toll tomato ton tone tones tons tool tools topical tops tore torn toss tough tour tourist tower towers towns toy toys traced traces tracing tracked trade traded trades trading trail trailed trails transit travels tray tread treaty trek trend trends trendy trials tribe tribes tricks tricky trifle trigger trilogy trinity triple trips triumph trivia trolley trouser trumpet trunks trusty truths tube tubes tuned tunes tuning tunnel tunnels tutor twin twins twist twisted twists typeset uncle undergo undid undo undoes undoing undone unduly uneasy unfair unified unifies unify union unions united unites uniting unity unload unlock unlocks unlucky unread unsafe unseen unsound unsure untidy unto untrue unused unwise upgrade upright upside upward urban urge urged urgency urgent urges urging usable utter vacancy vacuum vain valley valued valuing valve valves vanish variant vectors vehicle vein vendor venture venue venues verb verbal verbose verbs verdict verify verse verses versus vessel vet viable vicar victory viewed viewer viewing village vintage vinyl violate violin virtual virtues visited visitor visits visual vocal voices void voltage volumes voted voter voters voting vouch vowel wade waded wades wading waffle wage wages wake wakes waking wallet wander wanders ward warmed warming warms warp warped warping warps warrant washed washes washing waters wave waved waves waving weak wealth wealthy weary weasel weasels wed wedded wedding weds wee weekday weekly weigh wet wets wetting whale whales whim whistle wholly width wildly winded winding winds wing wings winner winners wipe wiped wipes wiping wired wires wiring wisdom wiser wisest wit witness witty wives wizard woke woken wolf wombat wood woods worlds worship wrap wrapped wrapper wraps wren wrist writers wrongly wrongs yard yards yawn yearly yeti yield yields younger youth zeros zone zones zoom';
const WX = 'abides abiding absents abused abuses abusing abusive aced aces acids acing acorns actives acutes adapter adaptor admired admires adult advisor aerials affair affairs affords ageing agendas aging agonies agony aides aired airing airs albeit alcohol alerted alerts aliased aliases aliened allying amateur among amongst angered angers angled angling angry anguish annuals anorak anoraks anxious anyhow appal appall appalls appals apples arcades arced arched arches arching arcing arcs arenas ares armies army arrayed arrest arrests ascend ascends ashcan ashed ashing asides atheism atheist atlases attack attacks attains audios aunts autumns awakes awaking awful awfully axe axed axes axing babies babying badges bagged bagging balled ballets balling ballots banana bananas banded banding banged bangs banked banking banners bared bares baring barrels bash bashed bashes bashing baskets batched batches bathed bathes bathing bats batted batting battled battles baud bayed baying bays beached beaches beamed beaming beams beaned beaning beast beat beats bed bedded bedding beefed beefing beefs beer beers begged begging begs behinds belled belling belted belting belts benched benches bent bents bested besting bests betters bewared bewares bible bides biding bigger billed billing binary binned binning bins birded birding birth birthed births bishops bitmap black blacked blade blades blanked blind blinded blinds blinked blinks blobbed blobs blood blooded bloods blow blued bluing boarded boated boating bob bobbed bobbing bobs bog bogged bogging boggled bogs bolted bolting bolts bonded bonding bonds bone boned bones boning bonuses boom boomed booming booms boosted boosts booted booting borders bossed bosses bossing bottled bottoms bounced bounces bounded bouts bowed bowing bowled bowling bowls bows boxed boxing brained braked braking brasses braved braves braving breaded breads breaths breed breeds breezed breezes bricked bridged briefed briefs broads browned browns brushed brushes brutal bubbled bubbles bucked buckets bucking budgets buffer buffers bugged bugging bulked bulking bulks bulled bulling bulls bumped bumping bumps bunched bunches bundled bundles burdens buried burn bused bushed bushes bushing busies busing buss bussed busses bussing bust busted busting busts busying buts butters bye byes byte bytes caged cages caging caked caking callers calmed calming calms camped camping cancer cancers caned canes caning canned canning cant caped capes capped capping carbons carded carding caress carpets cashed cashes cashing casings castes castled castles casuals catalog caveats caved caves caving center centers centre centred centres cents chained chaired chalked chalks chanced chapels chapped char charred chars charted cheat cheated cheats cheeked cheeks cheered cheesed cheeses cheque chequed chequer cheques chests chiefs chipped choirs chorals chords church ciders cinemas circa circled clashed clicked clicks cliffs clinics cliques clocked clogged clogs closets cloths clouded clubbed clued cluing coached coaches coaled coaling coals coasted coasts coated coating coffees coke coked cokes coking colds collars colon colons color colored colors colour colours combats comings con concurs condemn condone cones conned conning cons conveys convict coppers cored cores coring corned corning corns corrupt cosies cosy cottons coughed coughs coursed courted cousins cowed cowing cozies cozy crafted crafts crash crashed crashes crass crazies creamed creams creeds creeps crewed crewing crews crime crimes crisped cropped crowned crowns cruel cruelty crush crushed crushes cubed cubes cubing cuckoo cuckoos cued cues cuing culprit cult cults cupped cupping curries curse cursed curses cursing cursor curved curving cynic cynical cynics dailies damped damping damps datum dawned dawning dawns dead deadly dears death deaths debts debug debugs decay decayed decays decked decking decks deeded deeding deem deemed deeming deems deeps defence defense defies defying deities deity deltas demise demised demises denoted deposit depress desire desks despair destroy deters devious dialed dialing dialled dialog diaries diced dices dicing die died dies diesels dieted dieting diets digests dimes dimmed dimming dims diners dinners dipped dipping dips dirties dirty discos disease disgust dished dishing disks dismal ditched ditches ditto dittoed dittos dive divined divines divorce dodged dodges dodging doe dogged dogging dogmas dole doled doles doling domains don dons doom doomed dooming dooms dosed dosing doted dotes doting doubted downed downing downs dragons dramas draught dread dreaded dreads dreamed dreamt drifted drifts drilled drills drivels droves drown drowned drowns drummed ducked ducking dues duff dulled dulling dulls duly dummies dummy dusted dusting dusts dying eagles earring earthed earths eased eases easing edged edging egged egging ego egos eighths eights elevens elite elites elitist emits emitted empires enemy enquire enquiry envies envying epics equaled equated equates eras erasers ergo erred erring errs essayed estates ethnic ethnics evened evens evil evils exacted exacts excused execute exempts exotics exports eyed eyeing fabrics failed failure fainted faints fairies fairs fairy faith faiths faked fakes faking famed famine famines fancies fanned fanning farces fared fares faring farmed farming farms fasted fasting fasts fat fatal fated fates fating fats faucets faulted favor favored favors favour favours fear feared fearing fears feats feds felled felling fells felted felting felts fenced fences fencing fetched fetches fevers fiber fibers fibre fibres fielded fifths fifties fight fighter fights finales fire firing firmed firming firsts fiscals fives flamed flaming flats flatted flavor flavors flavour fleeted fleets fleshed fleshes flied flights floored floured flours fluids fluted flutes fluting foamed foaming foams focused focuses fogged fogging fogs fool fooled fooling foolish fools footed footing foots fores forked forking forks formals forties forums fossils fouled fouling fouls fours fourths framed framing franked franks fraud frauds fringed fringes fronted fronts fruit fruited fudged fudges fudging fueled fueling fuelled fuels fulfil fulfill fulfils fulled fulling fulls fumed fuming funeral funnies furred furring furs fused fuses fusing fussed fusses fussing futures gamed gaming gang ganged ganging gangs gaped gapes gaping garaged garages garbage gas gases gasped gasping gasps gassed gassing gated gating genders geneses genres gentled gentles ghastly ghost ghosted ghosts giants gifted gifting gigged gigging gigs gin ginned ginning gins girls givens glades glads glanced glances glassed glories gloved gloving glued glues gluing gnomes goats golds golfed golfing golfs gospels gossips gotten gowned gowning gowns graced graces gracing graded grading grains graphed grasped grasps grassed grasses grave graved graves graving gray grayed graying grays greats greed greedy greened greens grey greyed greying greys grids grief griefs grim grimed grimes griming griped gripes griping gripped groaned groans grosses grossly growths guested guilt guilty guitars gulfs gummed gumming gums gut guts gutted gutter gutters gutting guyed guying hack hacked hacker hackers hacking hacks hailed hailing hails haired halved halving hammed hammers hamming hams harder harm harmed harmful harming harms hashed hashes hashing hassled hassles hastens hatred hatreds hatted hatting haves havoc hayed haying hays heaped heaping heaps hearses heavies heeled heeling hellos helmets hence herded herding herds hereby heresy hers hey hided hideous highs hipped hipping hips hiss hissed hisses hissing hit hits hobbies hog hogged hogging hogs hole holed holing hollows homed homing honeyed honeys honor honored honors honour honours hook horded hording horn horned horns horrid horrify horror horrors horsed horsing hosted hostile hosting hotels humbled humbles humor humored humors humour humours hurries hurt hurting hurts huts hyphens iced ices icing icings idioms idle idled idles idling ill illegal illness ills imaged imaging immoral impacts impend impends inched inching incomes indents infants infers info injects injure injured injures injury inked inking inks inquire inquiry insane insides insofar insult insults intakes integer intents inters invade invaded invades invests ions ironed ironies ironing irons jacked jacking jacks jail jailed jailing jails jazzed jazzes jazzing jested jesting jests jets jetted jetting jobbed jobbing joint jointed jollies joyed joying joys juiced juices juicing jungles juniors junked junking junks juries keened keening keens keepers ken kernels kettles kick kicked kicking kicks kid kidded kidding kidney kidneys kiss kissed kisses kissing kited kites kiting kneed kneeing knights labeled labor labored labors labour labours ladders laded lades lading lads lager lagged lagging lags laid lakes lamps lanes larked larking larks lawns lay layer layered laying layouts lays lazies lazying leaded leafed leafing leafs leagued leagues leaked leaking leaks leaped leaping leaps learned learnt leaved lefts legals legends legged legging lemons lest lethal leveled libel libeled libels liberal licence license lids lies linings lions liquids lisp lisped lisping lisps liter liters litre litres litters livers livest livings loaned loaning lobbies locales lodged lodges lodging lonely longed longing longs looped looping loosed looses loosing lorded lording lousy lowed lowing lows lucked lucking lucks lumped lumping lunched lunches lunged lunges lunging mad maizes majored majors manes manias manners mans marched marches masked masking masks massed massing mate mated mates mating matured matures maybes mayors mazes meats medias melted melting melts mercies meres merited metals meted metered metes meting metre metres middles milked milking milks milled milling mills mimics minored minors minted minting mints minuses minuted misery mislead misled missile misted misting misused misuses moan moaned moaning moans mob mobbed mobbing mobiles mobs mocked mocking mocks mod modeled moderns mold molded molding molds moles mom moms moods mooned mooning mortal mortals motored mottoes mould moulded moulds moused mouses mousing mouthed mouths muck mucked mucking mucks mugged mugging mum mumbled mumbles mummies mummy mums muscled musts mystics narrows nasty natures neared nearing nears necked necking necks needled negated negates nerved nerving netted netting nick nicked nicking nicks nil nines nobles noised noising norms nosed nosing nuclear nulls numbed numbest numbing numbs nursed nursing nutted nutting oared oaring oars oceans offed offence offense offing offings offs oiled oiling oils onions onuses optics opus opuses oranges orbited orbits outed outing outings outs outsets overs paced paces pacing pain pained painful paining pains paired pairing palaces paled pales paling paneled panes panic panics panned panning pans panted panting papered paraded parades pardons pared pares paring parred parring parrots pars parse parsed parses parsing parted parting pasted pastes pasting pasts patents pates pats patted patting payed peaces peaked peaking pedaled pedals peered peering penalty pencils pended pends penned penning peopled period pets petted petting photoed physic pianos pieced piecing pies pigeons pigged pigging piled piling pilled pilling piloted pilots pined pines pining pinked pinking pinks pinned pinning piped piping pitched pitches pities pits pitted pitting pitying plague plagued plagues plains planed planing plated plating pleas ploys plurals pluses poison poisons poked pokes poking poled poles police policed polices poling polled polling pooled pooling pools pope pot pots potted potting pounded poverty powders praised praises prided prides priding primed priming princes priors prise prised prises prising prison prisons prized prizing proofed pros pseudo pub pulped pulping pulps pulsed pulsing punch punched punches punish punned punning punted punting pureed purees purged purges purging purples putt putted putts pythons queened quested quests quieted quiets quizzed rabid racked rackets racking racquet radars radioed raged rages ragged ragging raging rags raided raiding railed railing rammed ramming rams ranked ranking rant ranted ranting rants rapids rared rares raring rash rashes rat rated rates rating ratings rats ratted ratting ravings rays razors readies realise realize reared rearing rears reds refunds refuted refutes regains regimes reigned reigns reject relayed relays reliefs remains remotes rend rending rends rented renting rents repents rescued rescues resents resided resists retails reused reuses reusing revenge reverts rhymed rhymes rhyming rhythms ribbons riced rices riches ricing righted riot rioted rioting riots rivaled rocked rocket rockets rocking rods roofed roofing roofs roomed rooming rooted rooting roped ropes roping roses rot rots rotted rotting roughed roughs rout routed routs rowed rowing royals rubbed rubbers rubbing rubs ruin ruined ruining ruins rulings rumor rumored rumors rumour rumours runes rungs sack sacked sacking sacks sad safes sagas saints saki salted salting salts sanded sanding sands sangs sarcasm satire satires sauced sauces saucing sawed sawing saws sayings scare scared scares scarfed scarfs scaring schemed scoped scopes scoping scraped scrapes scream screams screwed screws seas seasons seated seating sect sectors sects secured secures seeded seeding seeds seniors sensed sensing sequels serials sermons servant sevens severed shaded shading shadows shamed shames shaming sharped sharps sheered sheers shelled shelved shies shirted shirts shoeing shorted shoved shoves shoving shying sic sick sicken sickens sidings sighed sighing sighs sigma silents sillies silvers sin sine sinful singed singes singled sinned sinning sins sired sires siring sirs sisters sited siting sixes sixths skies skinned skins skirted skirts skull skulls skying slash slashed slashes slights slimmed slims slogans slope sloped slopes sloping slotted smalls smarted smarts smash smashed smashes smelled smiths smoke smoked smoker smokers smokes smoking smooths snacked snacks snagged snags snailed snails sniffed sniffs snowed snowing snows soaped soaping soaps sobered sobers socials socked socking soiled soiling soils soldier soled solids soling soloed soloing solos sordid sores souped souping soups sourced spanned spans spared sparing spelled spelt spheres spigot spigots spiked spikes spiking spilled spills spines spins spirals spited spites spiting spitted spoiled spoilt spokes spoofed spoofs spooled spools sported spouted spouts sprayed sprays spurred spurs spying squads stabled stables stacked staffed staffs staged staging staked stakes staking staled stales staling stalled stalls stances starve starved starves steal steals steamed steams steeled steels steeped steeps stemmed stereos stiffed stiffs stilled stills stocked stoles stoning storey storeys stormed strawed straws strayed strays strives stroke stroked strokes studios stunted stunts styled styling subsets sue sued sues sugared sugars suing suites summers sunned sunning suns supers surgery sweets swings sword swords syntax tabbed tabbing tabled tabling tagged tagging tags tailed tailing tamed tames taming tank tanked tanking tanks taped taping tapped tapping taps tasked tasking taxed taxied taxiing taxing taxis teamed teaming teapots teared teas teased teases teasing teethed teethes tempers temples tenders tensed tenses tensing tenths terrify terror terrors theater theatre thee theft thefts therein thereof thief thinned thins thirds thirsts thou thous threads threat threats threes thumbed thumbs thy ticked ticking ticks tigers tights tiled tiling tilled tilling tills timers timings tinned tinning tipped tipping titled titling toads toasted toasts tobacco toed toeing toilet toilets tolled tolling tolls tome tomes toned tongue tongued tongues toning tooled tooling topped topping tossed tosses tossing totaled totals toughs toured touring tours towered toyed toying tragedy tragic trash trashed trashes trays treads treed treeing trekked treks trended trialed tricked trifled trifles tripled triples tripos tripped troop trooped troops trucked trued trues truing tubed tubing tutored tutors twelves twined twines twining twinned twos tyre tyres uncles unities unloads unset uppers ups usages useless uttered utters vacuums valleys valved valving vanes vanned vanning vasts vat vats vatted vatting veined veining veins vend vended vending vendors vends verbals versed versing vessels vets vetted vetting vicars viced vices vicing vicious victim victims videos viewers vile vinyls violent violins virus viruses visions visuals vocals voiced voicing voided voiding voids vouched vouches vowels waffled waffles waged waging waked walled wallets walling war warded warding wards warred warring wars wartime wary watered weapon weapons wearies weed weeding weeds weeing wees weighed weighs weights welled welling wells whaled whaling wheeled whence whereas whereby whiled whiles whiling whilst whims whiskey whisky whiskys wholes whoop whooped whoops wicked widths wilds wine wined wines winged winging wining winters wises witch witched witches wits witting wive wizards wolfed wolfing wolfs wombats wont wooded wooding worm wormed worming worms worsted worsts wound wounded wounds wrath wreck wrecked wrecker wrecks wrens wrists wronged yawned yawning yawns yellows yeses yessed yessing yielded youths zeroed zeroing zoned zoning zoomed zooming zooms';

const LEVELS = {
  gentle:    { name: 'Gentle',    letters: 6, words: 6,  max3: 3 },
  classic:   { name: 'Classic',   letters: 7, words: 8,  max3: 3 },
  challenge: { name: 'Challenge', letters: 7, words: 10, max3: 4 },
};
const MIN = 3;

function rng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const shuffle = (a, r) => { for (let i = a.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const hash = s => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
const counts = w => { const c = new Uint8Array(26); for (let i = 0; i < w.length; i++) c[w.charCodeAt(i) - 97]++; return c; };
const maskOf = w => { let m = 0; for (let i = 0; i < w.length; i++) m |= 1 << (w.charCodeAt(i) - 97); return m; };
const fits = (wc, bc) => { for (let i = 0; i < 26; i++) if (wc[i] > bc[i]) return false; return true; };

// ───────────────────────────── word list (built lazily, once) ─────────────────────────────
let LEX = null;
function lex() {
  if (LEX) return LEX;
  const tier = new Map(), list = [];
  for (const [src, t] of [[W1, 1], [W2, 2], [WX, 3]]) for (const w of src.split(' ')) if (w && !tier.has(w)) { tier.set(w, t); list.push(w); }
  const info = list.map(w => ({ w, t: tier.get(w), m: maskOf(w), c: counts(w) }));
  const bases = {};
  for (const L of [6, 7]) bases[L] = info.filter(x => x.t < 3 && x.w.length === L && !(x.w.endsWith('s') && !x.w.endsWith('ss'))).map(x => x.w);
  LEX = { tier, info, byWord: new Map(info.map(x => [x.w, x])), bases };
  return LEX;
}
const isWord = w => lex().tier.has(w);

/** Every listed word that can be made from the letters of `base` (each letter used at most as often as it appears). */
function formable(base) {
  const X = lex(), bm = maskOf(base), bc = counts(base), out = [];
  for (const x of X.info) if (x.w.length <= base.length && (x.m & ~bm) === 0 && fits(x.c, bc)) out.push(x);
  return out;
}

/** Build the puzzle for a recipe. Pure + deterministic: { base, letters, goal:[words sorted by length], bonus:Set }. */
const cache = new Map();
function build(recipe) {
  const key = `${recipe.s}|${recipe.l}`;
  if (cache.has(key)) return cache.get(key);
  const Lv = LEVELS[recipe.l] || LEVELS.gentle, X = lex(), pool = X.bases[Lv.letters];
  const r = rng((recipe.s ^ hash('wordbuild|' + recipe.l)) >>> 0);
  let base = null, words = null;
  for (let attempt = 0; attempt < 400 && !base; attempt++) {
    const b = pool[(r() * pool.length) | 0], f = formable(b);
    if (f.filter(x => x.t < 3).length >= Lv.words + 1) { base = b; words = f; }   // one spare: some choice, never a forced list
  }
  if (!base) for (const b of pool) { const f = formable(b); if (f.filter(x => x.t < 3).length >= Lv.words) { base = b; words = f; break; } }   // never reached in tests
  // goal words: the whole base word, then the most common words (everyday first), a few short ones at most
  const cand = words.filter(x => x.t < 3 && x.w !== base);
  const ordered = [...shuffle(cand.filter(x => x.t === 1), r), ...shuffle(cand.filter(x => x.t === 2), r)].map(x => x.w);
  const goal = [base]; let n3 = 0;
  for (const w of ordered) { if (goal.length >= Lv.words) break; if (w.length === 3 && n3 >= Lv.max3) continue; goal.push(w); if (w.length === 3) n3++; }
  for (const w of ordered) { if (goal.length >= Lv.words) break; if (!goal.includes(w)) goal.push(w); }
  goal.sort((a, b) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0));
  const goalSet = new Set(goal), bonus = new Set(words.map(x => x.w).filter(w => !goalSet.has(w)));
  // the letters, mixed so they never spell the base word in order
  let letters = shuffle([...base], r).join('');
  for (let k = 0; letters === base && k < 8; k++) letters = shuffle([...base], r).join('');
  if (letters === base) letters = base.slice(1) + base[0];
  const P = { base, letters: letters.toUpperCase(), goal, goalSet, bonus, level: Lv };
  cache.set(key, P); if (cache.size > 20) cache.delete(cache.keys().next().value);
  return P;
}

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const spell = w => [...w.toUpperCase()].join(' ');
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
let instances = 0;

class WordBuilder {
  constructor(host, hooks = {}) {
    this.host = host; this.hooks = hooks; this.ns = `wb${++instances}`;
    this.P = null; this.found = []; this.bonus = []; this.reveal = []; this.hints = 0; this._done = false;
    this.order = []; this.used = []; this.guess = []; this.mixes = 0; this.msgTimer = 0;
    const root = this.root = el('div', 'wb'); root.setAttribute('role', 'region'); root.setAttribute('aria-label', 'Word Builder');
    const keys = el('p', 'wb-sr', 'Make words from the letters. Type the letters, or move to a letter and press Space to pick it. Backspace takes the last letter back, Enter checks your word, Escape clears it, 0 shuffles the letters, question mark gives help.');
    keys.id = `${this.ns}-keys`;
    // the words to find
    this.wordsBox = el('section', 'wb-words'); this.wordsBox.setAttribute('aria-labelledby', `${this.ns}-wh`);
    const wh = el('h2', 'wb-sr', 'Words to find'); wh.id = `${this.ns}-wh`;
    this.slots = el('div', 'wb-slots');
    this.bonusEl = el('p', 'wb-bonus');
    this.wordsBox.append(wh, this.slots, this.bonusEl);
    // playing area: the word being spelled, a message, the letters, the buttons
    this.play = el('div', 'wb-play');
    this.guessEl = el('div', 'wb-guess'); this.guessEl.setAttribute('role', 'status'); this.guessEl.setAttribute('aria-live', 'polite'); this.guessEl.setAttribute('aria-atomic', 'true');
    this.guessSr = el('span', 'wb-sr'); this.guessVis = el('span', 'wb-gl'); this.guessVis.setAttribute('aria-hidden', 'true');
    this.guessEl.append(this.guessSr, this.guessVis);
    this.msg = el('p', 'wb-msg');
    if (hooks.announce) this.msg.setAttribute('aria-hidden', 'true');           // the shell already reads it out
    else { this.msg.setAttribute('role', 'status'); this.msg.setAttribute('aria-live', 'polite'); }
    this.wheel = el('div', 'wb-wheel'); this.wheel.setAttribute('role', 'group'); this.wheel.setAttribute('aria-label', 'Letters'); this.wheel.setAttribute('aria-describedby', keys.id);
    this.mixBtn = el('button', 'wb-mix', '🔀'); this.mixBtn.type = 'button'; this.mixBtn.setAttribute('aria-label', 'Shuffle the letters');
    this.ctl = el('div', 'wb-ctl');
    this.backBtn = el('button', 'wb-btn wb-back'); this.backBtn.type = 'button'; this.backBtn.setAttribute('aria-label', 'Back — take the last letter away');
    this.backBtn.append(el('span', 'wb-ico', '⌫'), el('span', null, 'Back'));
    this.clearBtn = el('button', 'wb-btn wb-clear'); this.clearBtn.type = 'button'; this.clearBtn.setAttribute('aria-label', 'Clear the word');
    this.clearBtn.append(el('span', 'wb-ico', '✖'), el('span', null, 'Clear'));
    this.enterBtn = el('button', 'wb-btn wb-enter primary'); this.enterBtn.type = 'button'; this.enterBtn.setAttribute('aria-label', 'Enter — check my word');
    this.enterBtn.append(el('span', 'wb-ico', '✓'), el('span', null, 'Enter'));
    this.ctl.append(this.backBtn, this.clearBtn, this.enterBtn);
    this.play.append(this.guessEl, this.msg, this.wheel, this.ctl);
    root.append(keys, this.wordsBox, this.play);
    host.append(root);
    this._bind();
  }

  // ───── shell API ─────
  async load(recipe, { state } = {}) {
    this.recipe = recipe; this.P = build(recipe);
    const P = this.P, n = P.goal.length;
    this.found = []; this.bonus = []; this.reveal = new Array(n).fill(0); this.hints = 0; this.guess = []; this.mixes = 0;
    this.order = [...P.letters];
    if (state && typeof state === 'object' && !Array.isArray(state)) {
      try {
        const words = (v, ok, max) => Array.isArray(v) ? [...new Set(v.slice(0, max).filter(w => typeof w === 'string' && w.length <= 7 && ok(w)))] : [];
        this.found = words(state.f, w => P.goalSet.has(w), 40);
        this.bonus = words(state.b, w => P.bonus.has(w), 400);
        if (Array.isArray(state.r)) for (let i = 0; i < n; i++) { const k = state.r[i]; if (Number.isInteger(k) && k > 0 && k < P.goal[i].length) this.reveal[i] = k; }
        if (Number.isInteger(state.h) && state.h >= 0 && state.h < 10000) this.hints = state.h;
        if (typeof state.o === 'string' && state.o.length === P.letters.length && [...state.o].sort().join('') === [...P.letters].sort().join('')) this.order = [...state.o];
      } catch (_) { this.found = []; this.bonus = []; this.reveal.fill(0); this.hints = 0; }
    }
    this.used = new Array(this.order.length).fill(false);
    this._done = this.found.length === n;
    this.root.classList.toggle('wb-won', this._done);
    this._renderWheel(); this._renderSlots(); this._renderBonus(); this._renderGuess();
    this._message(this._done ? '🎉 You found every word!' : `Find ${n} words — other real words are bonus words.`, true);
    this.resize(); this._progress();
  }
  state() {
    const s = { v: 1, f: this.found.slice(), b: this.bonus.slice(), h: this.hints, o: this.order.join('') };
    if (this.reveal.some(k => k)) s.r = this.reveal.slice();
    return s;
  }
  progress() { return { done: this.found.length, total: this.P ? this.P.goal.length : 0 }; }
  get done() { return this._done; }
  stats() { return { hints: this.hints, bonus: this.bonus.length }; }
  destroy() { clearTimeout(this.msgTimer); document.removeEventListener('keydown', this.onDocKey); this.root.remove(); }

  /** 💡 Write the next letter of a word still to find into its boxes (the last letter finds the word). */
  help() {
    if (this._done || !this.P) return;
    const P = this.P, left = P.goal.map((w, i) => i).filter(i => !this.found.includes(P.goal[i]));
    if (!left.length) return;
    let i = left.reduce((best, k) => this.reveal[k] > this.reveal[best] ? k : best, left[0]);
    const w = P.goal[i];
    this.hints++; this.reveal[i]++;
    if (this.reveal[i] >= w.length) { this.reveal[i] = 0; this._found(w, true); return; }
    this._renderSlots(i);
    const k = this.reveal[i];
    this._message(`💡 A ${w.length}-letter word starts with ${w.slice(0, k).toUpperCase()}…`, false,
      `Help: a ${w.length}-letter word starts with ${spell(w.slice(0, k))}.`);
    this.hooks.onChange?.();
  }

  snapshot() {
    const W = 1200, H = 900, c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'), P = this.P;
    g.fillStyle = '#24463c'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#fbf4e6'; g.beginPath(); g.roundRect ? g.roundRect(40, 40, W - 80, H - 80, 36) : g.rect(40, 40, W - 80, H - 80); g.fill();
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#2b2118';
    g.font = '600 56px Georgia, serif'; g.fillText('🔠 Word Builder', W / 2, 115);
    g.font = '30px "Atkinson Hyperlegible", system-ui, sans-serif'; g.fillStyle = '#5a4a3a';
    g.fillText(`${P.level.name} · letters ${[...P.letters].join(' ')}`, W / 2, 170);
    // the word boxes, one row per length (wrapping when needed)
    const groups = [...new Set(P.goal.map(w => w.length))].map(L => P.goal.filter(w => w.length === L));
    const maxW = W - 160; let box = 64, lines;
    const layout = b => { const gi = Math.round(b * .1), gw = Math.round(b * .55), rows = [];
      for (const grp of groups) { let row = [], x = 0;
        for (const w of grp) { const ww = w.length * b + (w.length - 1) * gi; if (row.length && x + gw + ww > maxW) { rows.push(row); row = []; x = 0; } x += (row.length ? gw : 0) + ww; row.push(w); }
        rows.push(row); }
      return { rows, gi, gw }; };
    for (; box > 30; box -= 2) { lines = layout(box); if (lines.rows.length * (box * 1.25) <= 520) break; }
    const { rows, gi, gw } = lines, top = 215 + (520 - rows.length * box * 1.25) / 2;
    rows.forEach((row, ri) => {
      const tw = row.reduce((s, w) => s + w.length * box + (w.length - 1) * gi, 0) + gw * (row.length - 1);
      let x = (W - tw) / 2; const y = top + ri * box * 1.25;
      for (const w of row) {
        const i = P.goal.indexOf(w), got = this.found.includes(w), k = got ? w.length : this.reveal[i];
        for (let j = 0; j < w.length; j++) {
          const bx = x + j * (box + gi);
          g.fillStyle = got ? '#2e7d32' : '#fff'; g.strokeStyle = got ? '#1b5e20' : '#a89f8c'; g.lineWidth = 3;
          g.beginPath(); g.roundRect ? g.roundRect(bx, y, box, box, 8) : g.rect(bx, y, box, box); g.fill(); g.stroke();
          if (j < k) { g.fillStyle = got ? '#fff' : '#1558b0'; g.font = `700 ${Math.round(box * .62)}px "Atkinson Hyperlegible", system-ui, sans-serif`; g.fillText(w[j].toUpperCase(), bx + box / 2, y + box / 2 + 2); }
        }
        x += w.length * box + (w.length - 1) * gi + gw;
      }
    });
    g.fillStyle = '#2b2118'; g.font = '600 40px Georgia, serif';
    g.fillText(this._done ? `All ${P.goal.length} words found!` : `${this.found.length} of ${P.goal.length} words found`, W / 2, 770);
    g.font = '28px "Atkinson Hyperlegible", system-ui, sans-serif'; g.fillStyle = '#5a4a3a';
    const bl = this.bonus.length ? `⭐ ${plural(this.bonus.length, 'bonus word')}: ${this.bonus.slice(0, 8).map(w => w.toUpperCase()).join(', ')}${this.bonus.length > 8 ? '…' : ''}` : '';
    if (bl) g.fillText(bl, W / 2, 822);
    return c;
  }

  // ───── layout ─────
  resize() {
    if (!this.P) return;
    const W = this.host.clientWidth || innerWidth, H = this.host.clientHeight || innerHeight, pad = 12, gap = 8;
    const ts = Math.max(1, Math.min(2, parseFloat(getComputedStyle(this.root).getPropertyValue('--card-scale')) || 1));
    const portrait = W < 700 || H > W * 1.05, n = this.order.length;
    // short screens (phones): Back / Clear sit left of the circle and Enter right of it, saving a whole row
    const room = Math.floor((W - 2 * pad - 200 - 2 * gap) / 2), colW = Math.min(room, Math.round(76 * Math.min(ts, 1.3)));   // a side button column
    const side = (portrait ? H < 900 : H < 470) && room >= 64;
    this.root.classList.toggle('wb-portrait', portrait); this.root.classList.toggle('wb-landscape', !portrait); this.root.classList.toggle('wb-side', side);
    this.root.classList.toggle('wb-narrow', !side && W < 400);
    const guessH = Math.round(56 * Math.min(ts, 1.4)), msgH = Math.ceil(19 * 1.35 * Math.min(ts, 1.6)), ctlH = 58;
    let D, box;
    const playH = d => guessH + msgH + 2 * gap + (side ? Math.max(d, 2 * ctlH + gap) : d + gap + ctlH);
    if (portrait) {
      const slotsW = W - 2 * pad - 20, Dw = side ? W - 2 * pad - 2 * (colW + gap) : W - 2 * pad;
      const Dmax = Math.max(200, Math.min(Dw, 420, (H - 2 * pad) * 0.48));
      for (D = Math.floor(Dmax); D > 200; D -= 8) if (this._fitBox(slotsW, H - 2 * pad - gap - playH(D) - 60, ts) >= 40) break;
      D = Math.max(200, D);
      box = this._fitBox(slotsW, H - 2 * pad - gap - playH(D) - 60, ts);
      this.play.style.removeProperty('width');
    } else {
      const playW = Math.min(Math.max(side ? 360 : 320, W * 0.42), 520);
      D = side ? Math.min(H - 2 * pad - guessH - msgH - 2 * gap, playW - 2 * (colW + gap), 300)
               : Math.min(playW, H - 2 * pad - guessH - msgH - ctlH - 3 * gap, 420);
      D = Math.max(200, Math.floor(D));
      this.play.style.width = playW + 'px';
      box = this._fitBox(W - playW - 3 * pad - 20, H - 2 * pad - 60, ts);
    }
    // the circle of letters: tiles never smaller than 56 px, and never touching their neighbours
    const t = Math.max(56, Math.min(104, Math.floor(D * 0.29))), R = (D - t) / 2;
    const s = this.root.style;
    s.setProperty('--tile', t + 'px'); s.setProperty('--wheel', D + 'px'); s.setProperty('--colw', colW + 'px');
    s.setProperty('--guess', guessH + 'px'); s.setProperty('--mix', Math.max(56, Math.min(88, Math.floor(2 * R - t - 16))) + 'px');
    [...this.wheel.querySelectorAll('.wb-tile')].forEach((b, i) => {
      const a = -Math.PI / 2 + i * 2 * Math.PI / n;
      b.style.left = Math.round(D / 2 + R * Math.cos(a) - t / 2) + 'px'; b.style.top = Math.round(D / 2 + R * Math.sin(a) - t / 2) + 'px';
    });
    // the estimate first, then shrink the boxes until the words truly fit (never below a readable size)
    const minB = 30, wb = this.wordsBox;
    s.setProperty('--box', box + 'px');
    while (box > minB && wb.scrollHeight > wb.clientHeight + 1) s.setProperty('--box', --box + 'px');
    // the list scrolls only if it must — then it can be scrolled by keyboard too
    if (wb.scrollHeight > wb.clientHeight + 1) wb.tabIndex = 0; else wb.removeAttribute('tabindex');
  }
  /** The biggest letter box (px) that lets every word row fit in w × h. */
  _fitBox(w, h, ts = 1) {
    const groups = [...new Set(this.P.goal.map(x => x.length))].map(L => this.P.goal.filter(x => x.length === L).length);
    const lens = [...new Set(this.P.goal.map(x => x.length))];
    const minB = 30;
    for (let b = 60; b >= minB; b--) {
      const gi = Math.max(2, Math.round(b * .08)), gw = Math.round(b * .5), rg = Math.round(b * .3);
      let lines = 0;
      lens.forEach((L, gi2) => { const ww = L * b + (L - 1) * gi, per = Math.max(1, Math.floor((w + gw) / (ww + gw))); lines += Math.ceil(groups[gi2] / per); });
      if (lines * b + (lines - 1) * rg + (lens.length - 1) * Math.round(b * .15) <= h) return b;
    }
    return minB;
  }

  // ───── drawing ─────
  _renderWheel() {
    const tiles = this.order.map((ch, i) => {
      const b = el('button', 'wb-tile', ch); b.type = 'button'; b.dataset.i = i; return b;
    });
    this.wheel.replaceChildren(...tiles, this.mixBtn);
    this._paintTiles();
  }
  _paintTiles() {
    [...this.wheel.querySelectorAll('.wb-tile')].forEach((b, i) => {
      const used = this.used[i], ch = this.order[i];
      b.textContent = ch; b.classList.toggle('used', used);
      b.setAttribute('aria-label', used ? `Letter ${ch}, used` : `Letter ${ch}`);
      if (used || this._done) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
    });
    for (const b of [this.mixBtn, this.backBtn, this.clearBtn, this.enterBtn]) if (this._done) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
  }
  _renderSlots(flash = -1, flashFound = false) {
    const P = this.P, lens = [...new Set(P.goal.map(w => w.length))];
    const groups = lens.map(L => {
      const ul = el('ul', 'wb-group'); ul.setAttribute('aria-label', `${L}-letter words`);
      P.goal.forEach((w, i) => {
        if (w.length !== L) return;
        const got = this.found.includes(w), k = got ? L : this.reveal[i];
        const li = el('li', 'wb-word' + (got ? ' found' : ''));
        const sr = got ? `${w.toUpperCase()}, found` : k ? `${L} letters, not found yet, starts with ${spell(w.slice(0, k))}` : `${L} letters, not found yet`;
        const boxes = el('span', 'wb-boxes'); boxes.setAttribute('aria-hidden', 'true');
        for (let j = 0; j < L; j++) {
          const bx = el('span', 'wb-box' + (j < k ? (got ? ' got' : ' hint') : ''), j < k ? w[j].toUpperCase() : '');
          boxes.append(bx);
        }
        if (i === flash) li.classList.add(flashFound ? 'flash' : 'hinted');
        li.append(el('span', 'wb-sr', sr), boxes);
        ul.append(li);
      });
      return ul;
    });
    this.slots.replaceChildren(...groups);
  }
  _renderBonus() {
    const b = this.bonus;
    this.bonusEl.replaceChildren(el('span', 'wb-bstar', '⭐'), el('span', 'wb-blabel', b.length ? `Bonus words (${b.length}): ` : 'Bonus words: '),
      el('span', 'wb-blist', b.length ? b.map(w => w.toUpperCase()).join(', ') : 'none yet'));
  }
  _renderGuess() {
    const g = this.guess.map(i => this.order[i]);
    this.guessVis.replaceChildren(...(g.length ? g.map(ch => el('span', 'wb-gch', ch)) : [el('span', 'wb-gph', this._done ? 'Well done!' : 'Tap the letters')]));
    this.guessSr.textContent = g.length ? `Your word: ${g.join(' ')}` : '';
    this.guessEl.classList.toggle('empty', !g.length);
  }
  _message(text, quiet, spoken) {
    this.msg.textContent = text;
    if (!quiet) this._say(spoken || text);
  }
  _say(t) { if (this.hooks.announce) this.hooks.announce(t); }
  _progress() { const p = this.progress(); this.hooks.onProgress?.(p.done, p.total); }

  // ───── rules ─────
  pick(i) {
    if (this._done || !this.P || i < 0 || i >= this.order.length) return;
    if (this.used[i]) {
      if (this.guess.at(-1) === i) this.back();
      else this._message(`${this.order[i]} is already in your word. ⌫ Back takes letters away.`, false);
      return;
    }
    this.used[i] = true; this.guess.push(i);
    this._paintTiles(); this._renderGuess();
  }
  typeLetter(ch) {
    if (this._done || !this.P) return false;
    ch = ch.toUpperCase();
    const i = this.order.findIndex((c, k) => c === ch && !this.used[k]);
    if (i < 0) {
      this._message(this.order.includes(ch) ? `All the ${ch}s are used already.` : `There’s no ${ch} in these letters.`, false);
      this._nudge(); return false;
    }
    this.pick(i); return true;
  }
  back() {
    if (this._done || !this.guess.length) return;
    const i = this.guess.pop(); this.used[i] = false;
    this._paintTiles(); this._renderGuess();
    if (!this.guess.length) this._say('Word cleared.');
  }
  clear() {
    if (this._done) return;
    const had = this.guess.length; this.guess = []; this.used.fill(false);
    this._paintTiles(); this._renderGuess();
    if (had) this._say('Word cleared.');
  }
  mix() {
    if (this._done || !this.P) return;
    // keep the letters already picked: only the order on screen changes
    const picked = this.guess.map(i => this.order[i]);
    const r = rng((this.recipe.s ^ hash('mix' + (++this.mixes))) >>> 0);
    let next = this.order.slice();
    for (let k = 0; k < 5; k++) { next = shuffle(this.order.slice(), r); if (next.join('') !== this.order.join('')) break; }
    this.order = next; this.used.fill(false); this.guess = [];
    for (const ch of picked) { const i = this.order.findIndex((c, k) => c === ch && !this.used[k]); this.used[i] = true; this.guess.push(i); }
    this._paintTiles(); this._renderGuess();
    this.root.classList.remove('wb-spin'); void this.wheel.offsetWidth; this.root.classList.add('wb-spin');
    this._message('🔀 Letters shuffled.', false, `Letters shuffled: ${this.order.join(' ')}.`);
    this.hooks.onChange?.();
  }
  submit() {
    if (this._done || !this.P) return;
    const word = this.guess.map(i => this.order[i]).join('').toLowerCase(), W = word.toUpperCase();
    if (!word) { this._message('Tap some letters first, then ✓ Enter.', false); return; }
    if (word.length < MIN) { this._message('Words need at least 3 letters.', false); this._nudge(); return; }
    this.guess = []; this.used.fill(false);
    if (this.P.goalSet.has(word)) {
      if (this.found.includes(word)) { this._message(`Already found ${W}.`, false, `Already found ${W}.`); this._after(); return; }
      this._found(word, false); return;
    }
    if (this.P.bonus.has(word)) {
      if (this.bonus.includes(word)) { this._message(`Already found ${W} — it’s a bonus word.`, false); this._after(); return; }
      this.bonus.push(word); this._renderBonus();
      this.bonusEl.classList.remove('flash'); void this.bonusEl.offsetWidth; this.bonusEl.classList.add('flash');
      this._message(`⭐ Bonus word: ${W}!`, false, `Bonus word: ${W}! Not one of the boxes, but a real word — well spotted.`);
      this._after(); this.hooks.onChange?.(); return;
    }
    this._message(`${W} — not in my word list.`, false, `${spell(word)}: not in my word list. Have another try.`);
    this._nudge(); this._after();
  }
  _after() { this._paintTiles(); this._renderGuess(); }
  _found(word, byHelp) {
    const P = this.P, i = P.goal.indexOf(word);
    this.found.push(word); this.reveal[i] = 0;
    const left = P.goal.length - this.found.length, last = left === 0;
    this._renderSlots(i, true); this._after();
    this.hooks.onPlace?.(last);
    const W = word.toUpperCase();
    if (last) {
      this._done = true; this.root.classList.add('wb-won'); this.guess = []; this.used.fill(false); this._after();
      this._message(`🎉 ${byHelp ? `Here’s ${W}.` : `Found ${W}!`} That’s every word — well done!`, false);
    } else this._message(`${byHelp ? `💡 Here’s ${W}.` : `✓ Found ${W}!`} ${left} to go.`, false);
    this._progress(); this.hooks.onChange?.();
    if (last) this.hooks.onComplete?.();
  }
  _nudge() { this.guessEl.classList.remove('nope'); void this.guessEl.offsetWidth; this.guessEl.classList.add('nope'); }

  // ───── input ─────
  _bind() {
    this.wheel.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      this.hooks.onTouch?.();
      if (b === this.mixBtn) { this.mix(); return; }
      this.pick(+b.dataset.i);
    });
    this.backBtn.addEventListener('click', () => { this.hooks.onTouch?.(); this.back(); });
    this.clearBtn.addEventListener('click', () => { this.hooks.onTouch?.(); this.clear(); });
    this.enterBtn.addEventListener('click', () => { this.hooks.onTouch?.(); this.submit(); });
    this.root.addEventListener('pointerdown', () => this.hooks.onTouch?.());
    this.root.addEventListener('animationend', e => { e.target.classList?.remove('nope', 'flash', 'hinted'); if (e.target === this.wheel) this.root.classList.remove('wb-spin'); });
    // typing works while focus is in the game, or nowhere in particular (never inside a dialog or a text field)
    this.onDocKey = e => {
      const a = document.activeElement;
      if (e.defaultPrevented || !(a === document.body || a === document.documentElement || a == null || this.root.contains(a))) return;
      this._key(e);
    };
    document.addEventListener('keydown', this.onDocKey);
  }
  _key(e) {
    if (!this.P || e.altKey || e.ctrlKey || e.metaKey) return;
    const k = e.key, t = e.target, onBtn = t?.closest?.('button'), onTile = t?.closest?.('.wb-tile');
    if (k === '?' || ((k === 'h' || k === 'H') && !this.order.includes('H'))) { e.preventDefault(); this.help(); return; }
    if (this._done) return;
    if (/^[a-zA-Z]$/.test(k)) { e.preventDefault(); this.typeLetter(k); return; }
    if (k === 'Backspace' || k === 'Delete') { e.preventDefault(); this.back(); return; }
    if (k === 'Enter') { if (onBtn && !onTile) return; e.preventDefault(); this.submit(); return; }   // Enter on Back / Clear / Shuffle presses that button
    if (k === 'Escape') { if (this.guess.length) { e.preventDefault(); this.clear(); } return; }
    if (k === '0' || (k === ' ' && !onBtn)) { e.preventDefault(); this.mix(); return; }
    if ((k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown') && onTile) {
      e.preventDefault(); const tiles = [...this.wheel.querySelectorAll('.wb-tile')], i = tiles.indexOf(onTile), d = k === 'ArrowLeft' || k === 'ArrowUp' ? -1 : 1;
      tiles[(i + d + tiles.length) % tiles.length].focus();
    }
  }
}

// ───────────────────────────── the plug-in ─────────────────────────────
const wordbuild = {
  id: 'wordbuild', name: 'Word Builder', emoji: '🔠',
  blurb: 'Make words from a handful of big letters',
  usesPicture: false, zoomable: false, noun: 'word puzzle', unit: 'words',
  tip: 'Tap letters to spell a word, then press ✓ Enter. Fill every row of boxes — other real words are bonus words. 💡 Help shows the next letter.',
  keys: 'Type the letters, Backspace to take one back, Enter to check, Escape to clear, 0 to shuffle, question mark for help.',
  daily: { level: 'gentle' },   // the daily one uses these choices (shown on the home screen)
  css: 'css/wordbuild.css',
  options: [
    { key: 'level', label: 'How hard?', choices: [['gentle', 'Gentle (6 letters, 6 words)'], ['classic', 'Classic (7 letters, 8 words)'], ['challenge', 'Challenge (7 letters, 10 words)']], default: 'gentle' },
  ],
  newRecipe(seed, opts = {}) {
    const s = (Number(seed) >>> 0) & 0x7fffffff, l = typeof opts.level === 'string' && Object.hasOwn(LEVELS, opts.level) ? opts.level : 'gentle';
    const r = { g: 'wordbuild', s, l };
    build(r); return r;                                                  // build once now so the game opens instantly
  },
  normalize(r) {
    try {
      if (!r || typeof r !== 'object' || r.g !== 'wordbuild') return null;
      const { s, l } = r;
      if (!Number.isInteger(s) || s < 0 || s > 0x7fffffff) return null;
      if (typeof l !== 'string' || !Object.hasOwn(LEVELS, l)) return null;
      return { g: 'wordbuild', s, l };
    } catch (_) { return null; }
  },
  title(r) { return `Word Builder · ${LEVELS[r.l]?.name || 'Gentle'} ${1000 + (r.s % 9000)}`; },
  progressLabel(done, total) { return `${done} of ${total} words found`; },
  describe(r) { const L = LEVELS[r.l] || LEVELS.gentle; return `${L.name} · ${L.letters} letters, ${L.words} words to find`; },
  finishText(r, seconds, stats = {}) {
    const n = (LEVELS[r.l] || LEVELS.gentle).words, b = stats.bonus || 0, h = stats.hints || 0, m = Math.max(1, Math.round((seconds || 0) / 60));
    return `You found all ${n} words${b ? ` and ${plural(b, 'bonus word')}` : ''}${h ? `, with ${plural(h, 'hint')}` : ''}, in about ${plural(m, 'minute')}. Splendid!`;
  },
  create(host, hooks) { return new WordBuilder(host, hooks); },
  _internal: { LEVELS, build, formable, isWord, lex },               // for tests only
};
export default wordbuild;
