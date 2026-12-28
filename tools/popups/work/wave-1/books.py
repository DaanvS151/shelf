arthur = lambda at, does, **k: P('Arthur Dent', 'man', at, 'red', does, ['short hair', 'brown hair', 'dressing gown', 'tall'], **k)
ford = lambda at, does, **k: P('Ford', 'man', at, 'teal', does, ['tousled hair', 'red hair', 'jersey'], **k)
B['42564540-6c00-5d1e-8562-8af9a8d4ede4'] = [
 O('english farm', 'day', 'cloudy', [T('bulldozer', 'right', colour='yellow', large=True)], [arthur('left', 'lying', feels='stern'), P('the man from the council', 'man', 'middle', 'grey', 'arguing', ['stout', 'balding', 'suit'], far=True, faces='left')],
   "Arthur Dent lies down in front of the bulldozer that wants his house. He did find the plans for the road, he tells the man from the council: in a cellar, in a locked cabinet."),
 O('inn', 'day', 'clear', [], [arthur('left', 'sitting', feels='amazed'), ford('right', 'talking'), P('the barman', 'man', 'middle', 'green', 'standing', ['moustache', 'black hair', 'apron', 'stout'], holds='six pints', feels='amazed')],
   "His friend Ford takes him to the pub and orders six pints, and quickly please, because the world is about to end. Three of them are for Arthur, to relax his muscles."),
 O('alien ship', 'night', 'clear', [], [arthur('left', 'in an armchair', feels='afraid'), ford('middle', 'in an armchair', feels='shouting'), P('the captain', 'alien captain', 'right', 'grey', 'studying', ['green skin', 'bald', 'uniform'], holds='scroll')],
   "The ships that will demolish the Earth are overhead, and they hitch a lift on one. The Vogon captain hates hitchhikers, so he straps them down and reads them his poetry, the third worst there is."),
]
harry = lambda at, does, **k: P('Harry', 'teenage boy', at, 'red', does, ['tousled hair', 'black hair', 'glasses'] + k.pop('more', ['jersey']), **k)
B['c6875bf6-76f3-585b-9b3e-8df96a665169'] = [
 O('broken-in room', 'day', 'clear', [], [harry('left', 'standing', feels='laughing'), P('Mr Weasley', 'man', 'middle', 'green', 'reaching out', ['balding', 'red hair', 'glasses', 'robe', 'thin']), P('his uncle', 'man', 'right', 'brown', 'frightened', ['very stout', 'moustache', 'black hair', 'suit'])],
   "The Weasleys come to fetch Harry Potter through the fireplace, as wizards do. But the one at his uncle's is boarded up, so Mr Weasley blasts his way into the living room in a cloud of rubble."),
 O('castle hall', 'night', 'clear', [T('flaming goblet', 'middle')], [harry('left', 'standing', feels='amazed', more=['robe']), P('Dumbledore', 'old man', 'right', 'purple', 'studying', ['long hair', 'white hair', 'long beard', 'glasses', 'robe'], holds='letter', feels='amazed')],
   "Three schools hold a dangerous tournament, and a cup of blue flames picks a champion for each. Then it throws out a fourth name: Harry Potter, who is too young and never entered."),
 O('forest', 'night', 'clear', [T('dragon behind a fence', 'right', large=True)], [harry('left', 'sneaking', feels='afraid', far=True), P('Hagrid', 'giant', 'left', 'brown', 'looking out', ['tousled hair', 'black hair', 'beard', 'stout', 'coat'], feels='glad')],
   "At night Hagrid takes Harry along to the edge of the forest, to show him what the first task will be. An enormous dragon rears up behind a fence there, and spits fire into the dark."),
]
lutze = lambda at, does, **k: P('Lu-Tze', 'old man', at, 'orange', does, ['bald', 'pointed beard', 'white hair', 'small', 'robe'], **k)
B['bb53f187-3691-5c36-90ef-c1f766ff1f54'] = [
 O('clock shop', 'day', 'clear', [], [P('Jeremy', 'young man', 'left', 'teal', 'standing', ['parted hair', 'brown hair', 'thin', 'apron'], holds='pocket watch'), P('the lady', 'lady', 'right', 'black', 'talking', ['pinned up hair', 'black hair', 'tall'], feels='stern')],
   "Jeremy was left on the doorstep of the Guild of Clockmakers as a baby, and no clock of his is ever wrong. A lady orders the truest one ever, and has him read a fairy tale about a clock of glass."),
 O('monastery', 'dawn', 'clear', [], [lutze('left', 'walking', holds='broom'), P('Lobsang', 'young man', 'right', 'gold', 'hands behind the back', ['short hair', 'black hair', 'robe'])],
   "High in the mountains live the monks who look after time. Lobsang used to be a thief, and no teacher can cope with him. So they give him to old Lu-Tze, who seems to do nothing but sweep the paths."),
 O('study at night', 'night', 'clear', [], [P('Susan', 'young woman', 'left', 'blue', 'arms crossed', ['white hair', 'loose hair', 'long dress'], feels='stern'), P('Death', 'death', 'right', 'black', 'in an armchair', ['skull', 'hood', 'robe'])],
   "If that clock ever strikes, time will stop for good. Death can't find it, so he asks his granddaughter Susan to come to his club. She's a teacher, and wants nothing to do with the family business."),
]
B['9c73ff49-d013-59c4-abc5-94427d6804ca'] = [
 O('palace passage', 'night', 'clear', [], [P('Szeth', 'man', 'right', 'white', 'walking on the ceiling', ['bald', 'kurta', 'thin'], feels='crying'), P('the guard', 'soldier', 'left', 'blue', 'frightened', ['short hair', 'knight’s helmet', 'knight’s coat'], holds='spear', feels='amazed')],
   "The king has just signed a treaty, and Szeth is sent to kill him. He has to wear white, so that everybody sees him coming, and to him a wall or a ceiling is as good as a floor."),
 O('broken plain', 'day', 'clear', [], [P('Kaladin', 'men carrying a bridge', 'middle', 'blue', 'running', ['long hair', 'black hair', 'rags', 'barefoot', 'tall'], skin='brown')],
   "The murder starts a war. Kaladin was a soldier once, and is a slave now. He runs at the enemy in front, and isn't given a shield. He and his crew carry the bridge that the army will cross on."),
 O('rock library', 'night', 'clear', [], [P('Shallan', 'young woman', 'left', 'blue', 'at a desk', ['long hair', 'red hair', 'long dress']), P('Jasnah', 'woman', 'right', 'purple', 'arms crossed', ['pinned up hair', 'black hair', 'gown', 'tall'], skin='brown', feels='stern')],
   "Far from the war Jasnah, the murdered king's daughter, teaches Shallan in a library cut out of the rock. Shallan really wants to steal the jewels on Jasnah's hand, which can turn a stone into smoke."),
]
fitz = lambda at, does, **k: P('Fitz', 'boy', at, 'blue', does, ['tousled hair', 'black hair', 'tunic'], **k)
B['0ad6f785-62a1-5120-9077-09472bb14c92'] = [
 O('barn inside', 'night', 'cloudy', [T('lying dog', 'left')], [fitz('left', 'lying on straw asleep'), P('Burrich', 'man', 'right', 'brown', 'standing', ['black hair', 'beard', 'tunic', 'ponytail'], holds='lantern', feels='stern')],
   "An old man leaves a boy of six at the door of a fortress. It's the prince's son, he says, so the prince can feed him. Burrich, who looks after the horses, beds him down in the straw beside a dog."),
 O('dark tower stair', 'night', 'clear', [], [fitz('left', 'walking', feels='amazed'), P('Chade', 'old man', 'right', 'grey', 'waiting', ['white hair', 'beard', 'long hair', 'robe', 'thin'], holds='candle')],
   "Not everybody at court wants the boy, whom they call Fitz, but the king can use him. One night a door opens in his bedroom wall, and old Chade takes him upstairs to teach him to kill quietly."),
 O('burned village', 'dusk', 'cloudy', [], [fitz('left', 'hiding', feels='afraid'), P('a child of Forge', 'girl', 'middle', 'yellow', 'crying', ['plaits', 'blond hair', 'dress', 'barefoot']), P('a man of Forge', 'man', 'right', 'grey', 'walking', ['tousled hair', 'grey hair', 'rags'], faces='right', feels='stern')],
   "Raiders take people from the town of Forge, and threaten to give them back if nobody pays. When they do come back Fitz sees what was meant. They care for no one now, not even their own children."),
]
daniel = lambda at, does, **k: P('Daniel', k.pop('what', 'boy'), at, 'blue', does, ['parted hair', 'brown hair'] + k.pop('more', ['coat']), **k)
B['3379f68f-24a6-5fc7-9fc5-79f01fb83051'] = [
 O('book labyrinth', 'dawn', 'clear', [], [daniel('left', 'reaching out', feels='amazed', faces='left'), P('his father', 'man', 'right', 'brown', 'hands behind the back', ['grey hair', 'short hair', 'coat', 'thin'])],
   "Daniel is ten when his father takes him, at five in the morning, to the secret labyrinth of the Cemetery of Forgotten Books. He may choose one, and has to make sure that it never disappears."),
 O('domed library', 'dusk', 'clear', [], [daniel('left', 'sitting', holds='book', more=['shirt']), P('Clara', 'young woman', 'right', 'white', 'in an armchair', ['loose hair', 'black hair', 'long dress'], feels='asleep')],
   "He reads it in one night, and wants more by Julián Carax. Clara, a bookseller's blind niece, has heard why there's hardly any left. A man goes round and burns every copy of his books that he can find."),
 O('dark street', 'night', 'clear', [], [daniel('left', 'frightened', what='teenage boy'), P('the stranger', 'man', 'right', 'black', 'reaching out', ['felt hat', 'face in shadow', 'coat', 'tall'])],
   "On the night Daniel turns sixteen a man without a face comes up to him in the dark. He knows which book the boy once chose, and he wants to have it, only so that he can burn it."),
]
nick = lambda at, does, **k: P('Nick', 'young man', at, 'grey', does, ['parted hair', 'brown hair', 'suit'], **k)
gatsby = lambda at, does, **k: P('Gatsby', 'gentleman', at, 'white', does, ['parted hair', 'blond hair', 'suit'], **k)
B['1e43f90d-a2d6-5fbf-9a09-4837a189e1c5'] = [
 O('bay lawn', 'night', 'clear', [], [gatsby('right', 'reaching out', faces='left'), nick('left', 'looking out', faces='right', far=True)],
   "Nick has rented a little house next to a palace on the water. On a summer night he sees his neighbour Gatsby alone on the lawn, with his arms stretched out to one small green light on the other side."),
 O('library', 'night', 'clear', [], [P('the man with the glasses', 'man', 'right', 'black', 'pointing', ['glasses', 'stout', 'balding', 'suit'], holds='open book', feels='amazed'), nick('left', 'standing', holds='glass')],
   "Hundreds of people come to Gatsby's parties, and most of them weren't invited. In his library a man with owlish glasses has taken a book off the shelf, and can't get over it. It's a real one."),
 O('parlour', 'day', 'rain', [T('flowers', 'left', large=True), T('flowers', 'middle', large=True, far=True)], [gatsby('right', 'standing', holds='mantel clock', feels='afraid'), P('Daisy', 'young woman', 'left', 'purple', 'sitting', ['bob', 'brown hair', 'dress'], feels='amazed')],
   "Nick asks his cousin Daisy to tea, because Gatsby loved her five years ago and hasn't seen her since. Gatsby sends a houseful of flowers, and then nearly knocks the clock off the mantelpiece."),
]
cathy = lambda at, does, **k: P('Cathy', 'girl', at, 'blue', does, ['curls', 'brown hair', 'long dress'] + k.pop('more', []), **k)
heath = lambda at, does, **k: P('Heathcliff', 'boy', at, 'grey', does, ['tousled hair', 'black hair', 'rags'], skin='brown', **k)
B['1ff4fcb6-81ed-5672-86e4-0d4755008836'] = [
 O('night window', 'night', 'snow', [], [P('Mr Lockwood', 'man', 'middle', 'white', 'reaching high', ['parted hair', 'brown hair', 'nightshirt'], feels='afraid', faces='left'), P('the child at the window', 'ghost', 'left', 'white', 'reaching out', ['loose hair', 'small'], far=True, faces='right')],
   "Snow keeps Mr Lockwood at Wuthering Heights for the night. In a dream he puts his arm out through the window to stop a branch tapping, and a small, ice-cold hand takes hold of his."),
 O('old farmhouse', 'night', 'clear', [], [P('Mr Earnshaw', 'old man', 'right', 'brown', 'standing', ['grey hair', 'beard', 'coat'], feels='glad'), heath('middle', 'standing', feels='stern'), cathy('left', 'hands on hips', feels='angry')],
   "It all begins when old Mr Earnshaw comes back on foot from Liverpool. His daughter Cathy had asked for a whip, but that got lost on the way. What he brings home instead is a ragged child: Heathcliff."),
 O('manor', 'night', 'clear', [T('bulldog', 'left')], [cathy('left', 'lying hurt', more=['barefoot']), heath('right', 'shouting')],
   "Cathy and Heathcliff race across the moor to spy on the rich Lintons through the window. The bulldog gets her by the ankle, so she's carried in and put by the fire, and he is sent away."),
]
paul = lambda at, does, **k: P('Paul', 'soldier', at, 'grey', does, ['short hair', 'blond hair', 'field uniform'] + k.pop('more', ['field cap']), **k)
B['e671b782-7de4-51e8-b750-56fc2f865378'] = [
 O('farm', 'day', 'clear', [T('field kitchen', 'middle', large=True)], [P('the cook', 'man', 'right', 'white', 'arms crossed', ['stout', 'red hair', 'cap', 'apron'], feels='stern'), paul('left', 'standing', holds='cup', faces='right'), P('Kat', 'soldier', 'left', 'grey', 'hands on hips', ['grey hair', 'moustache', 'field cap', 'field uniform'], feels='angry', faces='right')],
   "The cook has made beans for a hundred and fifty men, but only eighty came back from the front. He won't give them the rest until the lieutenant orders it, and then everybody eats a double share."),
 O('field hospital', 'day', 'cloudy', [T('pair of boots', 'right')], [P('Kemmerich', 'young man', 'middle', 'white', 'in bed', ['short hair', 'brown hair', 'nightshirt', 'thin'], feels='sad'), paul('left', 'sitting', feels='sad', more=['bare head']), P('Müller', 'soldier', 'right', 'grey', 'standing', ['parted hair', 'black hair', 'field uniform'])],
   "Paul's teacher has talked the whole class into joining up. Now Paul and Müller visit Kemmerich, who doesn't know yet that he has lost a foot, and Müller asks for his soft yellow boots."),
 O('graveyard', 'night', 'cloudy', [T('coffin in a crater', 'right'), T('shell burst', 'left', far=True)], [paul('left', 'crawling', more=['helmet'], feels='afraid')],
   "One night they put up barbed wire at the front. On the way back shells come down on them, and the only place to hide is a graveyard. Paul crawls under something, and feels that it's a coffin."),
]
mowgli = lambda at, does, **k: P('Mowgli', 'toddler', at, 'brown', does, ['tousled hair', 'black hair', 'loincloth'], skin='brown', **k)
B['6219860b-ecd6-5663-8ba8-ff7f68b3ce2e'] = [
 O('den', 'night', 'clear', [T('tiger in the entrance', 'left'), T('wolf cubs', 'right'), T('wolf', 'middle')], [mowgli('right', 'sitting on the ground', feels='laughing')],
   "The tiger Shere Khan has followed a small child to the cave of the wolves, and roars that it's his. He gets his head and shoulders in, but no further, and the child is already in among the cubs."),
 O('council rock', 'night', 'clear', [T('bear', 'left'), T('black panther', 'right'), T('wolf', 'right', far=True, large=True), T('wolf', 'middle', far=True)], [mowgli('middle', 'sitting on the ground', feels='glad')],
   "The pack will only keep Mowgli if two others, besides his wolf parents, speak up for him. Old Baloo does, the bear who teaches the cubs, and Bagheera the panther offers a fat bull for him."),
 O('jungle', 'day', 'clear', [T('great python', 'middle'), T('bear', 'left'), T('black panther', 'right'), T('monkeys with a boy', 'right', large=True)], [],
   "Years later the monkeys carry him off through the treetops, because he can plait a roof and they can't. The bear and the panther go for help to the one whom every monkey fears: Kaa, the python."),
]
davy = lambda at, does, **k: P('David', 'boy', at, 'blue', does, ['curls', 'brown hair', 'waistcoat'], **k)
B['af023b94-db01-558a-8fcf-6e04b0f804b1'] = [
 O('parlour', 'night', 'wind', [T('cradle', 'middle')], [P('Miss Betsey', 'lady', 'right', 'purple', 'hitting', ['grey hair', 'bun', 'tall', 'gown'], holds='bonnet', feels='angry'), P('the doctor', 'gentleman', 'left', 'black', 'frightened', ['small', 'balding', 'frock coat'])],
   "Miss Betsey Trotwood is sure that her nephew's child will be a girl, and has come to be godmother. When the doctor says that it's a boy, she swings her bonnet at his head and walks out for good."),
 O('flat beach', 'day', 'wind', [T('boat house', 'right', large=True)], [davy('left', 'walking', feels='amazed', faces='right', far=True), P("little Em'ly", 'girl', 'left', 'yellow', 'walking', ['plaits', 'blond hair', 'dress', 'small'], far=True, faces='right')],
   "That boy is David. His nurse Peggotty takes him to her brother, who lives in a real boat on land by the sea, with a door in its side. David walks on the beach with little Em'ly, and is sure it's love."),
 O('cellar', 'day', 'cloudy', [T('crate of bottles', 'middle'), T('rats', 'left')], [davy('left', 'at a table', holds='bottle', feels='sad'), P('Mr Micawber', 'gentleman', 'right', 'brown', 'talking', ['bald', 'stout', 'monocle', 'frock coat'], holds='walking stick')],
   "Then his mother marries again. When he's ten his stepfather sends him to wash bottles in a warehouse full of rats, and he lodges with Mr Micawber, who has debts and waits for something to turn up."),
]
james = lambda at, does, **k: P('James', 'boy', at, 'blue', does, ['tousled hair', 'brown hair', 'shirt'], **k)
B['665492fb-4cbd-5528-8b50-a1c2fe886952'] = [
 O('moor', 'day', 'clear', [T('tree', 'right')], [james('left', 'chopping wood', holds='axe', feels='sad'), P('Aunt Sponge', 'woman', 'middle', 'pink', 'sitting', ['very stout', 'short hair', 'dress'], holds='hand mirror'), P('Aunt Spiker', 'woman', 'right', 'green', 'sitting', ['thin', 'tall', 'glasses', 'grey hair', 'dress'])],
   "A rhinoceros has eaten James's parents, so he lives on a hill with Aunt Sponge and Aunt Spiker. He has to chop wood in the heat, while they sit there and each boasts that she's the beautiful one."),
 O('cliff top', 'day', 'clear', [T('tree', 'right'), T('little green things', 'middle')], [james('left', 'stumbling', feels='afraid'), P('the old man', 'old man', 'right', 'green', 'waving', ['bald', 'sideburns', 'suit', 'small'], holds='walking stick', far=True)],
   "A little old man in a green suit gives him a paper bag full of magic. James runs, trips and drops it, and all the tiny green things wriggle into the ground under the old peach tree."),
 O('inside a peach', 'night', 'clear', [T('grasshopper', 'left'), T('centipede', 'right'), T('ladybird', 'middle', far=True)], [james('middle', 'crawling', feels='amazed')],
   "On the tree a peach grows as big as a house, and at night James crawls in through a hole. Inside are a grasshopper as large as a dog, and a centipede who wants to be helped out of his boots."),
]
amir = lambda at, does, **k: P('Amir', 'boy', at, 'green', does, ['parted hair', 'brown hair', 'jersey'], skin='light', **k)
hassan = lambda at, does, **k: P('Hassan', 'boy', at, 'blue', does, ['short hair', 'black hair', 'kurta'], skin='brown', **k)
B['d0bf31f6-d026-5229-9c60-03d69e07cbd2'] = [
 O('hill above the town', 'day', 'clear', [T('pomegranate tree', 'middle')], [amir('left', 'sitting on the ground', holds='open book'), hassan('left', 'sitting on the ground', feels='amazed', faces='left')],
   "Amir reads stories to Hassan under a pomegranate tree on the hill, because Hassan, the servant's son, can't read. One day Amir makes one up himself, and Hassan says it's the best in a long time."),
 O('dry plain', 'day', 'clear', [], [hassan('middle', 'standing', holds='slingshot', feels='stern', faces='right'), amir('left', 'frightened', feels='afraid', faces='right'), P('Assef', 'teenage boy', 'right', 'grey', 'frightened', ['blond hair', 'parted hair', 'shirt'], feels='afraid')],
   "On the way to the hill they meet Assef, who hates Hassan for being a Hazara, and has brass knuckles on. Then Hassan draws his slingshot, and tells Assef very politely that he's aiming at his left eye."),
 O('clay town', 'day', 'snow', [T('kite', 'left', colour='red'), T('falling kite', 'right')], [amir('left', 'reaching up', holds='kite string', feels='laughing'), hassan('right', 'running', faces='right')],
   "In winter the boys of Kabul fight with kites, on strings coated with glass that cut the others loose. When Amir's kite is the last in the sky, Hassan runs off to fetch the blue one that it cut down."),
]
raka = lambda at, does, **k: P('Raka', 'ape-man', at, 'brown', does, ['ape’s head', 'shaggy fur', 'black hair'], skin='dark', **k)
B['1cafd0cc-0a4a-5286-8446-ddc4813bb85d'] = [
 O('reed pools', 'day', 'clear', [], [raka('right', 'dancing'), P('a woman at the water', 'woman', 'left', 'red', 'standing', ['headwrap', 'wrap dress', 'barefoot'], skin='dark', feels='amazed'), P('her friend', 'young woman', 'middle', 'yellow', 'crouching', ['short hair', 'black hair', 'wrap dress', 'barefoot'], skin='dark', feels='afraid')],
   "The women are the first to see him. They're at the pools one lazy afternoon when Raka comes out of the marsh, half man and half beast. He has no words, so he brings presents, and dances."),
 O('african village', 'dawn', 'clear', [T('clay animals', 'middle')], [P('a boy', 'boy', 'left', 'red', 'jumping', ['short hair', 'black hair', 'loincloth'], skin='dark', feels='laughing'), P('a girl', 'girl', 'right', 'yellow', 'dancing', ['short hair', 'black hair', 'wrap dress', 'barefoot'], skin='dark', feels='laughing')],
   "The children have seen Raka leaping about on the sand, and run off, frightened and laughing. Now they've made a Raka of clay, and stamp until all their clay animals lie broken at its feet."),
 O('old veld', 'day', 'clear', [T('dead zebra', 'right')], [raka('right', 'reaching out'), P('Koki', 'chief', 'left', 'red', 'standing', ['short hair', 'black hair', 'tall', 'loincloth'], skin='dark', feels='stern')],
   "Koki, the leader, walks out into the veld and can't get Raka out of his head. Then Raka stands before him, a dead zebra at his feet, and wordlessly invites him to eat. Koki shudders and turns away."),
]
