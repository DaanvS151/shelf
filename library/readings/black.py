"""What I read in the black bookcase photos of 27 Dec. Per shelf, in the order of the photo: stacks top to bottom, rows left to right.
(title, author, photo, sure, note). sure: 'yes', 'part' (work known, a detail or part of the title not certain), 'no'."""
R = {}
def S(label, photo, text):
    """title | author | note | sure   (one book a line)"""
    out = R.setdefault(label, [])
    for l in text.strip().splitlines():
        p = [x.strip() for x in l.split('|')] + [''] * 4
        out.append((p[0] or None, p[1], str(photo), p[3] or 'yes', p[2]))
S('A-1-1a', 24772, """The Torrents of Spring|Ivan Turgenev|in slipcase
The Kon-Tiki Expedition|Thor Heyerdahl
Aku-Aku|Thor Heyerdahl
A Tale of Two Cities and Christmas Stories|Charles Dickens|second line faded, reads ..STMAS STORIES""")
S('A-1-1b', 24773, """|||no
Selections from Chaucer|Geoffrey Chaucer|edited by Cowling, Ginn
The Tempest|William Shakespeare
The Prince|Niccolò Machiavelli|Everyman
The History of Mr Polly|H. G. Wells|Collins School Classics 48
Silas Marner, etc.|George Eliot|Juta
A Discourse on Method|René Descartes|Everyman
Kipps|H. G. Wells|upside down; author not on what can be read
The Two Jungle Books|Rudyard Kipling
Vanity Fair|William Makepeace Thackeray|Collins School Classics 42""")
S('A-2-1a', 24774, """The Lost Symbol|Dan Brown
Destination Wealth|Dave Fisher
Gulliver's Travels|Jonathan Swift|Penguin clothbound
Reader's Digest Condensed Books: I Start Counting; Three in Hand; Winston Churchill; My Boy John That Went to Sea; Avalon
Reader's Digest Condensed Books: The Three Faces of Eve; Sharks and Little Fish; Beyond This Place; Call Me Lucky; The Green Helmet
Reader's Digest Condensed Books: The Battle of the Villa Fiorita; The Edge of Sadness; On Safari; Of Good and Evil
The Old Curiosity Shop|Charles Dickens|Collins""")
S('A-2-1b', 24775, """Kim|Rudyard Kipling|Reader's Digest
A Christmas Carol and Other Stories|Charles Dickens|Reader's Digest
The Bedside Book of Laughter||Daan confirmed the title on 27 Dec
The Bedside Book of Adventure||Reader's Digest Bedside Library
The Bedside Book of the Art of Living||Reader's Digest Bedside Library""")
S('A-2-1b', 24776, """Life's Handicap|Rudyard Kipling
From Sea to Sea, Vol. II|Rudyard Kipling
From Sea to Sea, Vol. I|Rudyard Kipling
The Light That Failed|Rudyard Kipling
The Second Jungle Book|Rudyard Kipling
The Jungle Book|Rudyard Kipling""")
S('A-3-1a', 24777, """Great Expectations|Charles Dickens
Tom Brown's Schooldays|Thomas Hughes
English Prose: Landor to Holmes|W. Peacock
The Crimes of Dr. Watson|Duane Swierczynski|face out""")
S('A-3-1b', 24778, """Huisgenoot Wenresepte 2|Carmen Niehaus
Huisgenoot Wenresepte 1|Carmen Niehaus
Huisgenoot Wenresepte 3|Carmen Niehaus
Huisgenoot Koekboek: Wenresepte|Carmen Niehaus|face out
The Complete Asian Cookbook: Sri Lanka & the Philippines|Charmaine Solomon
Eenpotgeregte|An du Plessis
Talk with Your Mouth Full|Ian Smith and Steve McDonagh
Bon Appétit""")
S('A-1-2', 24779, """Die SAW in die Grensoorlog|Leopold Scholtz
Modern South African Stories|Stephen Gray
Apocalypse Now Now|Charlie Human
The Alibi Club|Jaco van Schalkwyk
Spud|John van de Ruit
Spud: The Madness Continues|John van de Ruit
Spud: Learning to Fly|John van de Ruit
A Man of the People|Chinua Achebe
Waiting for the Barbarians|J. M. Coetzee
Beaufort|Ron Leshem
The Story of an African Farm|Olive Schreiner|Ad Donker
Boesman and Lena and Other Plays|Athol Fugard
Born Free|Joy Adamson
Out of Africa and Shadows on the Grass|Karen Blixen
Mafeking Road and Other Stories|Herman Charles Bosman
The Story of an African Farm|Olive Schreiner|Barnes & Noble
Bosman at His Best|Herman Charles Bosman
Gedichten|Jan Greshoff
The Traveller's Daybook|Fergus Fleming""")
S('A-1-2', 24780, """We Remember the Battle of Britain|Frank and Joan Shaw
The Sauptikaparvan||Oxford World's Classics
Katherine Christian|Hugh Walpole
The German-Jewish Dialogue|Ritchie Robertson
Notes from Underground and The Double|Fyodor Dostoyevsky
Sketches of Etruscan Places and Other Italian Essays|D. H. Lawrence
English Traits|Ralph Waldo Emerson
Something to Declare|Julian Barnes
A Favourite of the Gods|Sybille Bedford
Émigrés|Anna Nyburg""")
S('A-2-2a', 24781, """At Home|Bill Bryson
The Angel's Game|Carlos Ruiz Zafón
The Immorality Engine|George Mann
The Radleys|Matt Haig
The Jewel Trader of Pegu|Jeffrey Hantover
The Man Who Loved Books Too Much|Allison Hoover Bartlett
Yesterday's Weather|Anne Enright
The Uncollected Henry James|Henry James
How the Soldier Repairs the Gramophone|Saša Stanišić
3 Willows|Ann Brashares
The Marbury Lens|Andrew Smith
The Night Circus|Erin Morgenstern
Corner Shop|Roopa Farooki
The Ladies of Grace Adieu and Other Stories|Susanna Clarke""")
S('A-2-2b', 24782, """Girl in the Woods|Aspen Matis
Egg & Spoon|Gregory Maguire
To the Letter|Simon Garfield
The Winter Ghosts|Kate Mosse
After the Snow|S. D. Crockett
The Great Gatsby|F. Scott Fitzgerald
The Screwtape Letters|C. S. Lewis
The Joy Luck Club|Amy Tan
Hotel K|Kathryn Bonella
Never Let Me Go|Kazuo Ishiguro
The Thing Around Your Neck|Chimamanda Ngozi Adichie
The God of Small Things|Arundhati Roy
Memoirs of a Geisha|Arthur Golden
The Book of Loss|Julith Jedamus
The Electric Michelangelo|Sarah Hall
Public Enemies|Bryan Burrough""")
S('A-3-2', 24783, """Trainspotting|Irvine Welsh
Possession|A. S. Byatt
Middlemarch|George Eliot
A Town Like Alice|Nevil Shute
Gulliver's Travels|Jonathan Swift
Darkness at Noon|Arthur Koestler
Inferno|Dante Alighieri
The End of the Affair|Graham Greene
The Quiet American|Graham Greene
Sabbath's Theater|Philip Roth
Atomised|Michel Houellebecq
Orlando|Virginia Woolf
Oliver Twist|Charles Dickens""")
S('A-3-2', 24784, """The Last of the Mohicans|James Fenimore Cooper
King Solomon's Mines|H. Rider Haggard
Three Men in a Boat|Jerome K. Jerome
Longfellow's Poetical Works|Henry Wadsworth Longfellow
Tales from the Arabian Nights||Nelson
Homer's Odyssey|Homer
All Quiet on the Western Front|Erich Maria Remarque
The Space Trilogy|C. S. Lewis
The Story of Edgar Sawtelle|David Wroblewski
The Slippery Slope|Lemony Snicket
The Ersatz Elevator|Lemony Snicket
The Austere Academy|Lemony Snicket
The Wide Window|Lemony Snicket
The Reptile Room|Lemony Snicket
The Last Battle|C. S. Lewis
The Silver Chair|C. S. Lewis
The Voyage of the Dawn Treader|C. S. Lewis
Prince Caspian|C. S. Lewis
The Horse and His Boy|C. S. Lewis
The Lion, the Witch and the Wardrobe|C. S. Lewis
The Magician's Nephew|C. S. Lewis""")
S('A-1-3a', 24785, """Groot Verseboek|André P. Brink|in a tin; the app has the tin as an ornament
Die Afrikaanse Kortverhaalboek|Abraham H. de Vries
Spreuke van Langenhoven|C. J. Langenhoven
Harry Potter en die Kamer van Geheimenisse|J. K. Rowling
Die beste ding since popcorn|Maretha Maartens
Heldin uit die Vreemde|Rykie van Reenen
Faan se Stasie|Pieter Fourie
Die Steenkoolster|Johan Volschenk
Die Nag van Legio|P. G. du Plessis
Siener in die Suburbs|P. G. du Plessis
Die Verminktes|Bartho Smit
'n Seder val in Waterkloof|P. G. du Plessis
Raka|N. P. van Wyk Louw
Iemand om voor nag te sê|Chris Barnard
Ruimte-ark Kolonie|Wessel Pretorius
Smaartie is skeel|Maretha Maartens
Agtervolger|Johan van Lill
Nagbrug|Adriaan Snyman
'n Pawpaw vir my darling|Jeanne Goosen
Skilpoppe|Barrie Hough
Droomwa|Barrie Hough
Douspoor|Rudi Daniels and Gordon Julies
My kat word herfs|Barrie Hough
Breek|Barrie Hough and Lizz Meiring
Neklis|P. G. du Plessis
Vlerkdans|Barrie Hough""")
S('A-1-3b', 24786, """Hoe om te skrywe|E. C. Pienaar and C. J. Langenhoven
Die Suiderkruis|Karin
Die Uile en die rampokkers|Cor Dirks|green edition
Die Ruiter in die Nag|Mikro
Die Uile en die rampokkers|Cor Dirks|purple edition
Die Uile in die gimnasium|Cor Dirks
The Republic of Thieves|Scott Lynch
Johnny and the Bomb|Terry Pratchett
Going Postal|Terry Pratchett
Die Uile Omnibus 1|Cor Dirks""")
S('A-2-3', 24787, """Graham Greene|Graham Greene|Heinemann/Octopus omnibus
Kidnapped|Robert Louis Stevenson|Reader's Digest
Lorna Doone|R. D. Blackmore
Little Women|Louisa May Alcott
Uncle Tom's Cabin|Harriet Beecher Stowe
The Master of Ballantrae|Robert Louis Stevenson
The House of Mirth|Edith Wharton
Howards End|E. M. Forster
Twenty Thousand Leagues Under the Sea|Jules Verne
Kidnapped|Robert Louis Stevenson|Reader's Digest
A Town Like Alice|Nevil Shute
The Caine Mutiny|Herman Wouk
Rebecca of Sunnybrook Farm|Kate Douglas Wiggin
The Last of Chéri and Stories|Colette
The Mill on the Floss|George Eliot
Far from the Madding Crowd|Thomas Hardy
The Grapes of Wrath|John Steinbeck
The Man in the Iron Mask|Alexandre Dumas
Carmen|Prosper Mérimée
The Classic 100 Days Notebook||a notebook, purple
The Classic 100 Days Notebook||a notebook, grey""")
S('A-2-3', 24788, """The Complete Illustrated Works of Oscar Wilde|Oscar Wilde
The Complete Illustrated Works of the Brothers Grimm|Brothers Grimm
The Complete Illustrated Works of Edgar Allan Poe|Edgar Allan Poe
The Complete Illustrated Short Stories: Sherlock Holmes|Arthur Conan Doyle""")
S('A-2-3', 24790, """Alice's Adventures in Wonderland and Through the Looking-Glass|Lewis Carroll
The Silmarillion|J. R. R. Tolkien
Lord Jim|Joseph Conrad
Lord of the Flies|William Golding
The History of Tom Jones|Henry Fielding
The Chronicles of Narnia|C. S. Lewis
My Name Is Asher Lev|Chaim Potok
The Promise|Chaim Potok
Men of Men|Wilbur Smith
The Picture of Dorian Gray|Oscar Wilde
Cranford|Elizabeth Gaskell
Ivanhoe|Walter Scott
Tom Jones|Henry Fielding
The Way of All Flesh|Samuel Butler
Vanity Fair|William Makepeace Thackeray
Far from the Madding Crowd|Thomas Hardy
The Woman in White|Wilkie Collins
The Virgin and the Gipsy and Other Stories|D. H. Lawrence
Tess of the d'Urbervilles|Thomas Hardy
Versamelde Werke II|C. J. Langenhoven
Versamelde Werke IV|C. J. Langenhoven
Versamelde Werke VI|C. J. Langenhoven
Versamelde Werke VII|C. J. Langenhoven
Versamelde Werke VIII|C. J. Langenhoven
Versamelde Werke I|C. J. Langenhoven|lies underneath
Versamelde Werke XIV|C. J. Langenhoven|lies on top
Versamelde Werke IX|C. J. Langenhoven
Versamelde Werke X|C. J. Langenhoven
Versamelde Werke XI|C. J. Langenhoven
Versamelde Werke XII|C. J. Langenhoven
Versamelde Werke XIII|C. J. Langenhoven
||red and gold book behind the Agatha Christies, only its board shows|no
Crime Collection: The Hollow; The Moving Finger; Three Act Tragedy|Agatha Christie
Crime Collection: Appointment with Death; Crooked House; Sad Cypress|Agatha Christie
Crime Collection: Murder on the Links; A Pocket Full of Rye; Destination Unknown|Agatha Christie
The Music of the Spheres|Elizabeth Redfern
The Labyrinth of Dreaming Books|Walter Moers
Paradiso|Dante Alighieri
The Thirteenth Tale|Diane Setterfield
Dark Alchemy|Jack Dann and Gardner Dozois""")
S('A-3-3a', 24791, """Out of the Silent Planet|C. S. Lewis
Oliver Twist|Charles Dickens
The Chosen|Chaim Potok
The Prisoner of Heaven|Carlos Ruiz Zafón
The Enchanted Island|Ian Serraillier
James and the Giant Peach|Roald Dahl
The Wave|Morton Rhue
Revolutionary Road|Richard Yates
Lord of the Flies|William Golding
A Tale of Two Cities|Charles Dickens
The Glass Menagerie|Tennessee Williams
The Bridge of San Luis Rey|Thornton Wilder
A Streetcar Named Desire|Tennessee Williams
The Illustrated Screwtape Letters|C. S. Lewis
Precious|Sapphire
Thirteen Cents|K. Sello Duiker
In Cold Blood|Truman Capote
Guppies for Tea|Marika Cobbold
One Flew Over the Cuckoo's Nest|Ken Kesey
Absalom, Absalom!|William Faulkner
As I Lay Dying|William Faulkner
The Gathering|Anne Enright""")
S('A-3-3b', 24792, """Sielstories|Annali Swiegers
Sielstories|Annali Swiegers
Half of a Yellow Sun|Chimamanda Ngozi Adichie
The Infinite Plan|Isabel Allende
A Year in Provence|Peter Mayle
The Catcher in the Rye|J. D. Salinger
Saturday|Ian McEwan
Labyrinth|Kate Mosse
Lolita|Vladimir Nabokov
Anna Karenina|Leo Tolstoy
Five Quarters of the Orange|Joanne Harris
The Adventures of Sherlock Holmes|Arthur Conan Doyle
Shantaram|Gregory David Roberts
The Time Traveler's Wife|Audrey Niffenegger""")
S('A-1-4', 24793, """Vlam in die Sneeu|André P. Brink and Ingrid Jonker|in slipcase
Groot Verseboek|D. J. Opperman
Na 'n plaas in Afrika|Irma Joubert
Na die geliefde land|Karel Schoeman
Die Groot Anders-maak|Jan Rabie
Abjater wat so lag|Wilma Stockenström
Magersfontein, o Magersfontein!|Etienne Leroux
Kroniek van Perdepoort|Anna M. Louw
Die Ambassadeur|André P. Brink
'n Ander land|Karel Schoeman
Mahala|Chris Barnard
Hierdie lewe|Karel Schoeman
Ons wag op die kaptein|Elsa Joubert
Bart Nel|J. van Melle
Ek stamel, ek sterwe|Eben Venter
Op soek na generaal Mannetjies Mentz|Christoffel Coetzee
Fiela se Kind|Dalene Matthee
Pieternella van die Kaap|Dalene Matthee
Susters van Eva|Dalene Matthee
Moerland|Chris Barnard""")
S('A-1-4', 24794, """Die swye van Mario Salviati|Etienne van Heerden
Fiela se Kind|Dalene Matthee
Brug van die esels|Dalene Matthee
Kringe in 'n bos|Dalene Matthee
Moerbeibos|Dalene Matthee
Padmaker|Christine Barkhuizen le Roux
Custard vir die siel|Susan Coetzer
Lisa se dagboek|Susan Coetzer
Rebecca|Wilna Adriaanse
Wimpers op lakens|Albert Bredenhann
Duiwelskloof|André P. Brink
'n Vurk in die pad|André P. Brink
Gerugte van reën|André P. Brink
Before I Forget|André P. Brink""")
S('A-3-4', 24795, """Doctor Zhivago|Boris Pasternak
The Rains Came|Louis Bromfield
Great Expectations|Charles Dickens|illustrated by Ronald Searle
Beginning in Archaeology|Kathleen M. Kenyon
Wuthering Heights|Emily Brontë
Die Bybel
Finding Faith: A Search for What Makes Sense|Brian D. McLaren
White Oleander|Janet Fitch
Quicker Than the Eye|Ray Bradbury
To Kill a Mockingbird|Harper Lee
The Dante Club|Matthew Pearl
House of Sand and Fog|Andre Dubus III
Christy|Catherine Marshall
The Fallen|Charlie Higson
The Midnight Palace|Carlos Ruiz Zafón
The Dante Club|Matthew Pearl
The Poe Shadow|Matthew Pearl
The Dante Club|Matthew Pearl""")
S('A-3-4', 24796, """The Last Dickens|Matthew Pearl
Emma|Jane Austen
A Farewell to Arms|Ernest Hemingway
The Wind in the Willows|Kenneth Grahame
Frankenstein|Mary Shelley
A Child Called It|Dave Pelzer
The Silmarillion|J. R. R. Tolkien
The Secret Life of Bees|Sue Monk Kidd
Holy Fools|Joanne Harris
Finding Faith: A Search for What Is Real|Brian D. McLaren
The Shadow of the Wind|Carlos Ruiz Zafón
The Prince of Mist|Carlos Ruiz Zafón
The Little Giant of Aberdeen County|Tiffany Baker""")
S('A-1-5a', 24797, """Catching Fire|Suzanne Collins
Artemis Fowl and the Arctic Incident|Eoin Colfer
The Scorch Trials|James Dashner
The Amber Spyglass|Philip Pullman
Tigana|Guy Gavriel Kay
Wyrd Sisters|Terry Pratchett
The Colour of Magic|Terry Pratchett
Feet of Clay|Terry Pratchett
Thief of Time|Terry Pratchett
Carpe Jugulum|Terry Pratchett
The Fifth Elephant|Terry Pratchett
Thud!|Terry Pratchett
The Last Continent|Terry Pratchett
||spine worn white, by its look a Terry Pratchett from Corgi|no
The Truth|Terry Pratchett""")
S('A-1-5b', 24798, """Fairy Tales|Hans Christian Andersen
The Apocalypse Watch|Robert Ludlum
From King Orry to Queen Victoria|Edward Callow
A Maugham Twelve|W. Somerset Maugham
The World of Ukridge|P. G. Wodehouse
Principles of Genetics|Sinnott, Dunn and Dobzhansky|fourth edition""")
S('A-2-5a', 24799, """The View from Castle Rock|Alice Munro
The Known World|Edward P. Jones
Atonement|Ian McEwan
Worldscapes|Robin Malan
Hamlet|William Shakespeare|Shakespeare 2000, modern English
Julius Caesar|William Shakespeare|Shakespeare 2000, modern English
Animal Farm|George Orwell
Sindbad and Other Stories from the Arabian Nights|Husain Haddawy
The Hobbit|J. R. R. Tolkien
Tender Is the Night|F. Scott Fitzgerald
Pride and Prejudice|Jane Austen
Wuthering Heights|Emily Brontë
Othello|William Shakespeare|Oxford School Shakespeare""")
S('A-2-5b', 24800, """The Age of Innocence|Edith Wharton
King Solomon's Mines|H. Rider Haggard
Journey to the Centre of the Earth|Jules Verne
The Scarlet Letter|Nathaniel Hawthorne
Dune|Frank Herbert
The Republic|Plato
A Room with a View|E. M. Forster
Aesop's Fables|Aesop
The Old Man and the Sea|Ernest Hemingway
Uncle Tom's Cabin|Harriet Beecher Stowe
The Enchanted Island|Ian Serraillier
The Promise|Chaim Potok
The Book of Lights|Chaim Potok
The Chosen|Chaim Potok
My Name Is Asher Lev|Chaim Potok
The Taming of the Shrew|William Shakespeare
A Midsummer Night's Dream|William Shakespeare
Macbeth|William Shakespeare
Hamlet|William Shakespeare
Julius Caesar|William Shakespeare
The Merchant of Venice|William Shakespeare
Richard III|William Shakespeare
King Lear|William Shakespeare
Much Ado About Nothing|William Shakespeare
Othello|William Shakespeare
Romeo and Juliet|William Shakespeare
The Tempest|William Shakespeare""")
S('A-3-5a', 24802, """The Complete Canterbury Tales|Geoffrey Chaucer
The Lovely Bones|Alice Sebold
Q & A|Vikas Swarup
The Book Thief|Markus Zusak
I Am David|Anne Holm
F. R. Leavis: A Life in Criticism|Ian MacKillop
The Chosen|Chaim Potok
The Ingenious Edgar Jones|Elizabeth Garner
The Kalahari Typing School for Men|Alexander McCall Smith
Fight Club|Chuck Palahniuk
The Last Wish|Andrzej Sapkowski
Ender's Game|Orson Scott Card
Grolier Classics: Les Misérables; Autobiography of Benjamin Franklin; The French Revolution; The Divine Comedy
Odhams Concise English Dictionary
Les Rougon-Macquart I|Émile Zola""")
S('A-3-5b', 24803, """The Treasured Writings of Kahlil Gibran|Kahlil Gibran
John le Carré|John le Carré|Heinemann/Octopus omnibus, no titles on the spine
Tales of the Arabian Nights|Richard Burton|lettered by hand
The Dolphin People|Torsten Krol
The Kite Runner|Khaled Hosseini
The Curious Incident of the Dog in the Night-Time|Mark Haddon
The Library of Shadows|Mikkel Birkegaard
The Book of Air and Shadows|Michael Gruber
The Cellist of Sarajevo|Steven Galloway
The Emperor's Children|Claire Messud""")
S('A-1-6', 24804, """Winter's Heart|Robert Jordan
A Crown of Swords|Robert Jordan
Knife of Dreams|Robert Jordan
The Lies of Locke Lamora|Scott Lynch
Words of Radiance|Brandon Sanderson
The Way of Kings|Brandon Sanderson
Elantris|Brandon Sanderson
A Clash of Kings|George R. R. Martin
Harry Potter and the Goblet of Fire|J. K. Rowling
Harry Potter and the Order of the Phoenix|J. K. Rowling
Harry Potter and the Half-Blood Prince|J. K. Rowling
Harry Potter and the Deathly Hallows|J. K. Rowling
A Crown of Swords|Robert Jordan
The Fires of Heaven|Robert Jordan
The Path of Daggers|Robert Jordan
The Shadow Rising|Robert Jordan
The Dragon Reborn|Robert Jordan
The Great Hunt|Robert Jordan
Gardens of the Moon|Steven Erikson
Reaper's Gale|Steven Erikson
Deadhouse Gates|Steven Erikson
Memories of Ice|Steven Erikson
House of Chains|Steven Erikson
The Long Earth|Terry Pratchett and Stephen Baxter""")
S('A-2-6', 24805, """Eragon|Christopher Paolini
Eldest|Christopher Paolini
Last Argument of Kings|Joe Abercrombie
Last Argument of Kings|Joe Abercrombie
Treasure Island|Robert Louis Stevenson|Illustrated Classics
The Grapes of Wrath; The Moon Is Down; Cannery Row; East of Eden; Of Mice and Men|John Steinbeck
The Autumn Republic|Brian McClellan
Fiela's Child|Dalene Matthee
The Complete Illustrated Stories, Plays and Poems of Oscar Wilde|Oscar Wilde
The Name of the Wind|Patrick Rothfuss
The Wise Man's Fear|Patrick Rothfuss
Bright Shiny Morning|James Frey
The Rivals of Sherlock Holmes|Stefan Dziemianowicz
The Red Convertible|Louise Erdrich
Terminal|Kathy Reichs and Brendan Reichs
Dust|Hugh Howey
The Air We Breathe|Andrea Barrett
The Japanese Devil Fish Girl and Other Unnatural Attractions|Robert Rankin
Jonathan Strange & Mr Norrell|Susanna Clarke""")
S('A-3-6', 24806, """The Soloist|Steve Lopez
And the Mountains Echoed|Khaled Hosseini
The Piano Teacher|Janice Y. K. Lee
The Curious Incident of the Dog in the Night-Time|Mark Haddon
The Last King of Scotland|Giles Foden
The Adventures of Sherlock Holmes|Arthur Conan Doyle
Sense and Sensibility|Jane Austen
Northanger Abbey|Jane Austen
Pride and Prejudice|Jane Austen
A Passage to India|E. M. Forster
Eva Perón|John Barnes
Tuesdays with Morrie|Mitch Albom
Persuasion|Jane Austen
Mansfield Park|Jane Austen
P.S. I Love You|Cecelia Ahern
The Various Flavours of Coffee|Anthony Capella
The Debutante|Kathleen Tessaro
Stardust|Neil Gaiman
Life of Pi|Yann Martel
A Thousand Splendid Suns|Khaled Hosseini
Chocolat|Joanne Harris
Cinderella Man|Jeremy Schaap
The Bourne Identity|Robert Ludlum
The Osterman Weekend|Robert Ludlum
The Parsifal Mosaic|Robert Ludlum
The Aquitaine Progression|Robert Ludlum
The Bourne Supremacy|Robert Ludlum
The Matarese Circle|Robert Ludlum
The Ludlum Triad: The Holcroft Covenant; The Matarese Circle; The Bourne Identity|Robert Ludlum""")
S('A-1-7', 24807, """Assassin's Apprentice|Robin Hobb
Royal Assassin|Robin Hobb
Assassin's Quest|Robin Hobb|start of the title cut off by the photo; Farseer Trilogy book 3
Ship of Destiny|Robin Hobb
The Mad Ship|Robin Hobb
Ship of Magic|Robin Hobb
The Eye of the World|Robert Jordan
The Great Hunt|Robert Jordan
A Crown of Swords|Robert Jordan
Towers of Midnight|Robert Jordan and Brandon Sanderson
A Memory of Light|Robert Jordan and Brandon Sanderson
A Memory of Light|Robert Jordan and Brandon Sanderson
The Elfstones of Shannara|Terry Brooks
The Way of Shadows|Brent Weeks
Shadow's Edge|Brent Weeks
The Black Prism|Brent Weeks
The Blinding Knife|Brent Weeks
Brisingr|Christopher Paolini""")
S('A-2-7', 24808, """Angels and Demons|Dan Brown
Digital Fortress|Dan Brown
Ghost Knight|Cornelia Funke
Storm Front|Jim Butcher
Grave Peril|Jim Butcher
Theft of Swords|Michael J. Sullivan
The Rose and the Thorn|Michael J. Sullivan
The Wandering Fire|Guy Gavriel Kay
Beowulf|Caitlín R. Kiernan
The Cosmic Trilogy|C. S. Lewis
Dune|Frank Herbert
The Black Company|Glen Cook
The Sword of Shannara|Terry Brooks
The Dwarves|Markus Heitz
The Dark Tower|Stephen King|volume VII
Treasure Island|Robert Louis Stevenson|Penguin clothbound
The Coral Island|R. M. Ballantyne
The Bridge of San Luis Rey|Thornton Wilder
Don Quixote|Miguel de Cervantes
Miss Marple Omnibus Volume 3|Agatha Christie|Nemesis, Sleeping Murder, At Bertram's Hotel, The Murder at the Vicarage
The Magicians|Lev Grossman
The Night of the Mi'raj|Zoë Ferraris
Her Fearful Symmetry|Audrey Niffenegger
The Technologists|Matthew Pearl
The Children's Book|A. S. Byatt
The Story of Edgar Sawtelle|David Wroblewski""")
S('A-3-7', 24809, """The Works of Shakespeare: Comedies, Memoir and Essays|William Shakespeare|in a box of three
The Works of Shakespeare: Tragedies|William Shakespeare|in a box of three; word half worn
The Works of Shakespeare: Histories, Poems and Sonnets|William Shakespeare|in a box of three
The Adventures of Robinson Crusoe|Daniel Defoe|Moby Books
Great Expectations|Charles Dickens|Moby Books
The Oregon Trail|Francis Parkman|Moby Books
The Adventures of Huckleberry Finn|Mark Twain|Moby Books
Ruth||Barbour
Kidnapped|Robert Louis Stevenson|Moby Books
Ben-Hur|Lew Wallace|Moby Books
Heidi|Johanna Spyri|Nelson
Buddhism for Sheep|Chris Riddell|illustrations by Chris Riddell; the author isn't on the spine as I read it
The Restaurant at the End of the Universe|Douglas Adams
Mostly Harmless|Douglas Adams
So Long, and Thanks for All the Fish|Douglas Adams
Life, the Universe and Everything|Douglas Adams
The Hitchhiker's Guide to the Galaxy|Douglas Adams
Socrates' Defence|Plato|Penguin Little Black Classics
Aphorisms on Love and Hate|Friedrich Nietzsche|Penguin Little Black Classics
The Communist Manifesto|Karl Marx and Friedrich Engels|Penguin Little Black Classics
Lord Arthur Savile's Crime|Oscar Wilde|Penguin Little Black Classics
Oliver Twist|Charles Dickens|Collins School Classics
A Curious History of Food and Drink|Ian Crofton
The Pillars of the Earth|Ken Follett""")
