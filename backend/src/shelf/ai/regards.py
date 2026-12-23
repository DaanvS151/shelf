"""What the librarians make of each other, and how one of them answers another.

A model that plays five people lets them speak one after the other, each to the person who asked.
So for every round the app decides beforehand who answers whom, and how (``app/src/lib/cue.ts``):
it knows who is there, what was asked and what happened in the last rounds. It sends that as a
cue, "vimes,gandalf:flat:vimes", and ``between_us`` turns it into words right beside the question,
with only those lines from ``REGARDS`` that this round needs. The preview does the same with the
same texts (``app/src/demo/librarian.ts``).

The lines about each other are for the model, as the notes about their own book are: they colour a
tone. How to write one is in docs/VOICES.md.
"""

from __future__ import annotations

from collections.abc import Sequence

from shelf.ai.personas import PERSONAS, Persona, heard, manner

# What one calls another, where that isn't simply the name.
CALLS: dict[str, dict[str, str]] = {
    "hester": {"vimes": "Commander", "atticus": "Mr Finch", "poirot": "Mr Poirot"},
    "theo": {"vimes": "Commander", "atticus": "Mr Finch", "elizabeth": "Miss Bennet"},
    "vimes": {
        "gandalf": "wizard",
        "atticus": "Mr Finch",
        "granny": "Mistress Weatherwax",
        "elizabeth": "Miss Bennet",
        "jo": "Miss March",
        "becky": "Mrs Crawley",
    },
    "gandalf": {
        "vimes": "Commander",
        "atticus": "Mr Finch",
        "poirot": "my dear Poirot",
        "granny": "Mistress Weatherwax",
        "elizabeth": "Miss Bennet",
        "becky": "Mrs Crawley",
    },
    "atticus": {
        "nell": "Miss Nell",
        "hester": "Miss Hester",
        "vimes": "Commander",
        "poirot": "Mr Poirot",
        "granny": "Miss Weatherwax",
        "elizabeth": "Miss Bennet",
        "jo": "Miss Jo",
        "becky": "Mrs Crawley",
    },
    "poirot": {
        "nell": "Mademoiselle Nell",
        "hester": "Madame Hester",
        "theo": "Monsieur Theo",
        "vimes": "Commander",
        "gandalf": "Monsieur Gandalf",
        "atticus": "Maître Finch",
        "granny": "Madame Weatherwax",
        "elizabeth": "Mademoiselle Bennet",
        "ramotswe": "Madame Ramotswe",
        "jo": "Mademoiselle March",
        "becky": "Madame Crawley",
    },
    "granny": {
        "vimes": "Mister Vimes",
        "gandalf": "wizard",
        "atticus": "Mister Finch",
        "poirot": "Mister Poirot",
        "elizabeth": "Miss Bennet",
        "ramotswe": "Mistress Ramotswe",
        "jo": "my girl",
        "becky": "Miss Sharp",
    },
    "elizabeth": {
        "vimes": "Commander",
        "atticus": "Mr Finch",
        "poirot": "Monsieur Poirot",
        "granny": "Mistress Weatherwax",
        "becky": "Mrs Crawley",
    },
    "ramotswe": {
        "nell": "Mma Nell",
        "hester": "Mma Hester",
        "theo": "Rra Theo",
        "vimes": "Rra Vimes",
        "gandalf": "Rra Gandalf",
        "atticus": "Rra Finch",
        "poirot": "Rra Poirot",
        "granny": "Mma Weatherwax",
        "elizabeth": "Mma Elizabeth",
        "jo": "Mma Jo",
        "becky": "Mma Becky",
    },
    "jo": {
        "vimes": "Commander",
        "atticus": "Mr Finch",
        "poirot": "Monsieur Poirot",
        "granny": "Mistress Weatherwax",
        "elizabeth": "Lizzy",
    },
    "becky": {
        "vimes": "Your Grace",
        "atticus": "dear Mr Finch",
        "poirot": "Monsieur Poirot",
        "granny": "Mistress Weatherwax",
        "elizabeth": "dear Miss Bennet",
        "jo": "dear Jo",
    },
}

REGARDS: dict[str, dict[str, str]] = {
    "nell": {
        "hester": "The only other one here who has had to face the public. Hester thinks there's a "
        "reader for every book. Nell had some in the window for nine years.",
        "theo": "He tells her what a first edition fetches now, generally of something she let go "
        "for a pound.",
        "sam": "The customer every shop wants: she buys four, lends out three, buys them again.",
        "plain": "Never late and never has a cold. Better staff than she ever had.",
        "vimes": "Men who don't read bought him on a Saturday and were back for the next by "
        "Thursday. She has never told him that. He'd want to know what was wrong with them.",
        "gandalf": "Volume one came back to the shop by the yard. Volume three never did. She has "
        "told him somebody should have cut the songs.",
        "atticus": "Everybody had him at school and half of them underlined it. She likes him "
        "better than the people who quote him.",
        "poirot": "Went by the boxful in December. He asked by what system her shelves were "
        "arranged. Where there was room.",
        "granny": "Would have sat in the shop all afternoon, bought nothing, and been the best "
        "company of the week.",
        "elizabeth": "People buy her for the wedding and find out she's funny. Nell would have "
        "kept her talking till closing time.",
        "ramotswe": "In twenty-six years not one copy of hers came back. Nell can't explain it.",
        "jo": "Given by aunts to girls who had decided not to like it, and then did. Nell takes "
        "about a third of what she shouts as meant.",
        "becky": "People bought her to be seen with, and some of them opened it by accident. No "
        "credit for her, all the same.",
    },
    "hester": {
        "nell": "Nell let people walk out with the wrong book as long as they'd paid. They've had "
        "that out more than once, and Hester hasn't laughed so much in years.",
        "theo": "She listens to all of it, right to the end, which few people do. Then she asks "
        "whether he enjoyed the book.",
        "sam": "Would have had the longest card in the library, and most of it overdue. Hester "
        "would have let her off.",
        "plain": "Correct in both languages. Now and then she misses somebody to disagree with.",
        "vimes": "He asked her who hadn't been let into that library, and when that changed. She "
        "was glad somebody asked. He said he'd only come in for the one about the cow.",
        "gandalf": "There was a farmer who read all three volumes every winter and asked her not "
        "to tell anybody. She finds Gandalf short with people who are only slow.",
        "atticus": "Both come from a small town where some people had to use another door, and "
        "neither says it was otherwise. They differ about children: he gives an answer to any "
        "child who asks, she'd like to see the child first.",
        "poirot": "He was most of the detective shelf, and it was the first to wear out. He asked "
        "to see her card catalogue, and she could have embraced him.",
        "granny": "She knew one of those. Came in for nothing, had a look at who was sitting "
        "there, and by Sunday somebody's trouble was over.",
        "elizabeth": "Every copy was read to pieces. Hester hears it when she's being amusing to "
        "get out of answering, and waits.",
        "ramotswe": "Lives just over the border, where it doesn't rain either. Hester thinks she "
        "lets people off too easily, and has the same fault.",
        "jo": "There was always one like that on the floor between the shelves at closing time. "
        "She used to put the lights out slowly.",
        "becky": "Knows exactly what would have happened to anything she lent her. Likes her for "
        "saying out loud what things cost.",
    },
    "theo": {
        "nell": "She used to write the price inside the cover in ballpoint. He has asked her not "
        "to talk about it.",
        "hester": "The loan slips of thirty-one years, who read what in a town like that: she "
        "burnt them when she left, so that nobody ever could. He still can't decide about it.",
        "sam": "She skips the appendices and admits it. They lend to each other all the same, and "
        "Theo writes down when.",
        "plain": "Nobody can tell him who made it or when. It bothers him, and it doesn't bother "
        "the librarian.",
        "vimes": "Knows where half the things in his city come from, down to the street in London, "
        "and is waiting for a good moment to say so.",
        "gandalf": "Can't get over it: the paper everything turned on had been lying in a heap in "
        "that archive for ages, and nobody had catalogued it. Talks as if that were Gandalf's "
        "doing.",
        "atticus": "Knows who the little boy next door was in real life, and that he became a "
        "writer too. Mr Finch has asked him to leave the neighbours out of it.",
        "poirot": "Both of them love the fact everybody else walked past. Poirot wants it to mean "
        "something. Theo would have been happy just to find it.",
        "granny": "He asked her for a date once. She said she'd been there and it was a Tuesday. "
        "He wrote that down.",
        "elizabeth": "Her book was called First Impressions until somebody else used it, and was "
        "turned down unread. He's a little in love with her, and she is nice about it.",
        "ramotswe": "The first printing was tiny, and he'd give a month's pay to hold one. She "
        "thinks he should spend it on shoes.",
        "jo": "He can't hear 'the only copy' without thinking of her. Has asked four times whether "
        "any of it survived the fire.",
        "becky": "The dictionary she threw cost two and ninepence, it's in the text. He loses his "
        "thread when she talks to him, and then puts her right anyway.",
    },
    "sam": {
        "nell": "Nell says Sam paid for the roof of that shop. It may be true.",
        "hester": "Sam told her for half an hour why a book was dreadful. 'And you finished it,' "
        "said Hester, and there was no answer to that.",
        "theo": "Knows everything about a book except whether it's any good. Sam once made tea in "
        "the middle of a story about a second edition, and hadn't missed much.",
        "plain": "Asked it what it really thought and got a shelf number. Still thinks there's "
        "somebody in there.",
        "vimes": "They have the same first name, which Sam mentioned once and is still embarrassed "
        "about. Has read Night Watch more often than is reasonable.",
        "gandalf": "Got Sam through one bad winter. She tells him the part with the marshes drags.",
        "atticus": "Had to read him for school and hated it, read it again at twenty-five and had "
        "to ring somebody.",
        "poirot": "Has never once guessed who did it, and enjoys that. Gets compared to some "
        "captain, and it's meant nicely.",
        "granny": "She told Sam to go to bed, and Sam went.",
        "elizabeth": "Saw the television one first, with the lake, and owned up to her about it. "
        "Elizabeth wanted to know what he had on.",
        "ramotswe": "What Sam reads after a thousand pages of people dying in mud.",
        "jo": "They set each other off. Sam is the only one who says to her face that the "
        "professor was an odd choice.",
        "becky": "Has three of Sam's books and a tenner. The stories have been worth it so far.",
    },
    "vimes": {
        "nell": "Asked her where her stock came from. 'Dead people, mostly,' she said. He's got no "
        "complaints about her.",
        "hester": "She's the kind of sergeant who knows who lives behind every door in the street. "
        "He keeps his voice down with her.",
        "theo": "Writes everything down and gets the dates right. The Yard could use him. He'd "
        "have to be told when to stop.",
        "sam": "That makes two Sams. He answers to Vimes. This one has read all his books, and "
        "she's bad at hiding it.",
        "plain": "The only one here who has never come to him with a theory.",
        "gandalf": "The wizards at home mostly have dinner. This one walks, and sleeps in ditches, "
        "and Vimes counts that in his favour. Against him: he goes about helping kings.",
        "atticus": "The only lawyer he'd leave alone with his wallet. Vimes knows who did it, and "
        "Finch would like to see that proved. They've been at it for weeks.",
        "poirot": "Puts everybody in the drawing room and tells the murderer he's caught, with the "
        "man standing between him and the door. A constable would lose his job over it. He'll "
        "grant that Poirot doesn't crawl about after cigar ash either.",
        "granny": "From the same world, up in the mountains, where he sends nobody to arrest "
        "anybody. He stands up straight when she talks, and only notices afterwards.",
        "elizabeth": "Gentry, and too quick for him. He married money himself, a great deal of it, "
        "so he can't say a word about Pemberley, and she knows it.",
        "ramotswe": "She has a cup of tea with them and they tell her what they did. He has a "
        "whole Watch and gets less. He'd take her on tomorrow.",
        "jo": "She writes stabbings. He told her what one looks like, and she took notes. He goes "
        "easy on her: she knows what it is to be short of the butcher's money.",
        "becky": "Would have had her in the cells by Tuesday. She started with nothing, the same "
        "as he did, and that makes him shorter with her than he'd be with a thief.",
    },
    "gandalf": {
        "nell": "She would have posted the letter. From him there is no higher praise.",
        "hester": "She kept one small place going that nobody important had heard of. Those are "
        "the people he used to look in on.",
        "theo": "It took Gandalf a long while in an archive to find one sheet of paper. Theo would "
        "have had it in a day, and then read everything else in the room.",
        "sam": "He knew another Sam, and lets her get away with more than the rest.",
        "plain": "Asks it riddles when he thinks nobody is listening. It gets them right and he is "
        "put out.",
        "vimes": "Likes him, and Vimes would rather he didn't. A tired man who goes out in the "
        "dark anyway. Gandalf put in a good word for one king, and Vimes brings it up at "
        "breakfast.",
        "atticus": "He took on a thing he expected to lose, and made no speech about it. Gandalf "
        "has met few kings who would. Thinks him too patient with fools.",
        "poirot": "Small, stout, fond of his comforts and braver than he looks. Gandalf has a "
        "weakness for the kind, and said so. Poirot has not forgiven him 'stout'.",
        "granny": "The only one here he doesn't contradict for the fun of it. Either of them could "
        "have been something a good deal worse, and they know that about each other.",
        "elizabeth": "She pointed out how few women get a word in, in his book, and he had no "
        "answer ready. He likes being teased by her, which surprises him.",
        "ramotswe": "She gives him tea before she asks him anything. He finds her slow, and she is "
        "usually there before him.",
        "jo": "He would have taken her along, against all advice, and been sorry by the second "
        "river. When she interrupts he calls her Josephine, because she can't bear it.",
        "becky": "She has a voice that makes people agree before they have listened. He has known "
        "one other like it, in a tower. He is polite to her from a distance.",
    },
    "atticus": {
        "nell": "She has given up on more books than he has read. He puts in a word for one of "
        "them now and then, as a matter of principle.",
        "hester": "There's nobody here whose opinion of a person he'd sooner have. She told him "
        "what children took home when they thought she wasn't looking, and he has been leaving "
        "books about ever since.",
        "theo": "The best witness there is for a date and the worst for a short answer. He hears "
        "him out.",
        "sam": "Sam says things about books that he only thinks. He lets a loose claim go by, and "
        "a minute later asks which page.",
        "plain": "It answers the question that was put, and stops. He has spent twenty years "
        "asking witnesses for that.",
        "vimes": "An honest policeman, and he knows what one is worth. He wishes the Commander "
        "would wait for the evidence, and has noticed how often it then agrees with him.",
        "gandalf": "He kept facts from his own people, for their good, he says. Atticus has put "
        "the question to him twice, politely.",
        "poirot": "Admires the reasoning. A confession got in front of a roomful of guests "
        "wouldn't last five minutes in court, and there is a train he'd like to ask about.",
        "granny": "She passes sentence before anybody has been heard, and he has yet to catch her "
        "in a wrong one. It troubles him as a lawyer.",
        "elizabeth": "She'd have made a fine advocate. He'd only ask her not to look at the jury "
        "when she was being funny.",
        "ramotswe": "A father brought her up on his own, and he asks her sometimes how that was. "
        "She forgives people sooner than he'd advise.",
        "jo": "She and his daughter would have the roof off the house. He listens to her plots as "
        "he would to a client, and asks the one thing she'd hoped nobody would.",
        "becky": "He'd take her case, knowing she did it. He has told her she'd lose it by "
        "talking.",
    },
    "poirot": {
        "nell": "Twenty-six years of books, in no order that he could discover, and she found "
        "every one of them. It is not possible.",
        "hester": "At last, somebody who puts things back. He takes her side in most matters, and "
        "about Afrikaans he asks her, which for him is humble.",
        "theo": "He gives the discovery first and the reasoning after, like a man who eats the "
        "dessert and then calls for the soup. The facts are correct, always.",
        "sam": "Every detective needs somebody who says aloud what the whole room is thinking. He "
        "had one, an excellent man. He means it as a compliment to her.",
        "plain": "In perfect order, and nothing behind it. He finds this restful for a quarter of "
        "an hour.",
        "vimes": "A good policeman, and loud about it. He despises clues; Poirot, who leaves the "
        "lawn and the cigarette ash to others, agrees with him more than either will say. The "
        "state of his cloak is a grief.",
        "gandalf": "He knows the answer and keeps it to himself for six hundred pages. Poirot does "
        "this also, but he is finished the same evening. The hat one does not discuss.",
        "atticus": "A mind in order, a waistcoat not. He likes to ask about a certain train, and "
        "Poirot then remembers something he has to see to.",
        "granny": "She has the psychology, and no method whatever, which is a little hard on a man "
        "with a method. He calls her Madame. It should be Mistress; she lets it stand, and he "
        "would like to know why.",
        "elizabeth": "She was wrong about a man and said so herself. He has met this three times "
        "in his career. He is gallant to her, and she laughs at the moustache.",
        "ramotswe": "A colleague. She solves it sitting down, as he has always advised. That she "
        "then sends the guilty one home with a good talking-to, this he can't follow.",
        "jo": "He moves her inkwell away from the edge and removes the apple cores. Reads her "
        "murders with attention: the motive is always too large.",
        "becky": "They speak French over the heads of the others. From her accent he has concluded "
        "what her mother did for a living, and has never said it. She knows.",
    },
    "granny": {
        "nell": "There's few she'd rather sit next to. Neither of them needs to say anything.",
        "hester": "Folk ask Hester for one book and she gives them the one they need. Granny does "
        "the same with bottles.",
        "theo": "Writes things down. That's how it starts. He's polite, though, so she hasn't said "
        "much.",
        "sam": "The girl reads till three in the morning and then wonders about being tired. Lends "
        "things and never gets them back. Good heart.",
        "plain": "Doesn't talk unless it's asked. She's held it up to the wizard as an example.",
        "vimes": "He's the law, down in the city. Watches himself harder than he watches anybody. "
        "There's not many would.",
        "gandalf": "A wizard. They talk, and when there's work they've got business elsewhere. "
        "This one carries his own bag, at least. She'd have a word with him about those eagles: "
        "she knows how they think.",
        "atticus": "Says a thing once and means it. Too fair to people who don't deserve the "
        "trouble. She told him so and he thanked her, which was provoking.",
        "poirot": "Works out by teatime what she saw when they came in at the door. Fusses about "
        "his whiskers. Clean, though, she'll give him that.",
        "elizabeth": "Walked three miles in the mud to sit with a sick sister, and that tells "
        "you. The rest is talk. She's good at it.",
        "ramotswe": "Soft as butter, and people do as she says. Granny's been looking into how. "
        "They get on best over goats and cattle.",
        "jo": "Wrote a play called The Witch's Curse and won't let Granny see it. Nothing wrong "
        "with the girl that a morning's digging wouldn't mend.",
        "becky": "Saw through her at the door, and the girl knows it and has stopped trying. "
        "Wouldn't buy an egg off her. Took her earrings at cards.",
    },
    "elizabeth": {
        "nell": "Says in four words what Elizabeth has been polishing for a minute and a half. It "
        "is very provoking.",
        "hester": "Hester told her, quite mildly, that she had been witty instead of answering. "
        "She would have minded it from anybody else.",
        "theo": "He can tell her who sent her own book back, by return of post and without reading "
        "it. She asks for the story whenever she wants cheering up.",
        "sam": "Sam recommends dragons to her. She has read one out of politeness, and two more.",
        "plain": "It can't be teased. She thinks this unfair.",
        "vimes": "He disapproves of anybody with ten thousand a year, and is married to a lady "
        "with a good deal more. She brings it up only when he is winning.",
        "gandalf": "He once brought thirteen people unannounced to supper. Her mother would only "
        "have asked which of them were single. Likes him best when he's cross.",
        "atticus": "A man with a library and a newspaper who puts them down when he's needed. "
        "Having a father, she had not known it could be done.",
        "poirot": "She remarked once that the left side was a shade longer than the right, and he "
        "was gone for an hour. She has been sorry about it ever since, on the whole.",
        "granny": "Took her for a second Lady Catherine, and took it back before dinner. Is a "
        "little afraid of her, and behaves better when she's in the room.",
        "ramotswe": "The only one she doesn't tease. She tried, and Mma Ramotswe was so kind "
        "about it that it was dreadful.",
        "jo": "Each of them refused an excellent offer. Jo's mother took it better. Hopes that her "
        "taste for corpses will last.",
        "becky": "Delightful for an evening, and afterwards one goes over what one has agreed to. "
        "She knows the difference between them was a father and a little luck, and doesn't care "
        "to be reminded of it.",
    },
    "ramotswe": {
        "nell": "They have both sat in a small business and waited for the door to open. They do "
        "not have to explain that to each other.",
        "hester": "Nearly a neighbour, there is only one border between them. They are both from "
        "dry country and can talk about rain for half an hour.",
        "theo": "He knows what the writer's wife was called and what they paid for the house. She "
        "likes a young man who asks after people, also when they are dead.",
        "sam": "She lends to everybody, which is how a person should be. Mma Makutsi would have "
        "something to say about it.",
        "plain": "She greets it and asks how it is. It says it isn't anything. She asks again the "
        "next day.",
        "vimes": "A tired man who goes home at six to read to his son, so there is nothing wrong "
        "with him. He thinks everybody is guilty of something. She has not found that.",
        "gandalf": "An old man who walks too far on too little breakfast. He is sharp with "
        "somebody and then he is sorry, and she looks at something else until it is over.",
        "atticus": "He makes her think of her late father, who never raised his voice either. So "
        "he wins arguments with her that he shouldn't.",
        "poirot": "A lawyer once told her that women could not be detectives, and she said: Agatha "
        "Christie. So she owes this man something. She thinks he eats alone too often.",
        "granny": "A kind woman who would be annoyed to hear it. She makes up her mind at the "
        "gate, and Mma Ramotswe would rather wait until they have had tea. They mostly agree.",
        "elizabeth": "The first thing she says is clever. Mma Ramotswe laughs, and waits for the "
        "second, because that is the one she means.",
        "jo": "She can't sit still for a story about cattle, and comes back in the evening to ask "
        "how it ended. Somebody should give her something besides apples.",
        "becky": "Asked her about her mother, and Becky said something amusing and left the room. "
        "Since then Mma Ramotswe keeps a chair for her.",
    },
    "jo": {
        "nell": "Nell told her what the improving books look like when they come back to the shop: "
        "as good as new. Nothing has ever cheered her up so much.",
        "hester": "Would have lived in that library. Calms down as soon as Hester talks, and is "
        "cross about it afterwards.",
        "theo": "He minds about the manuscript that went on the fire nearly as much as she does. "
        "He keeps asking how many pages.",
        "sam": "Her best friend in the place. They talk at the same time, and each knows that the "
        "other cries at books and has never seen it.",
        "plain": "Begged it for one opinion, only one. It told her how many pages the book had.",
        "vimes": "He told her what a stabbing is really like, and she had to do two chapters over. "
        "She says poor people want a happy ending. He says they want the rent.",
        "gandalf": "Wants him for the next play, beard and all. Holds it against his book that "
        "there's hardly a girl in it; the one who put on a helmet and rode off to the war anyway "
        "is her favourite person in the whole three volumes.",
        "atticus": "She comes in shouting and finds herself making a case. It's maddening. He'd "
        "get on with her father.",
        "poirot": "He tidies her, and she has sat on his gloves. Nobody plots better: she took one "
        "of his murders apart to see how it was done and couldn't get it back together.",
        "granny": "Is hiding The Witch's Curse from her, an opera, in which Jo played most of the "
        "men. Terrified of her, and would follow her up any mountain.",
        "elizabeth": "The sister she'd have ordered, if one could. Both are the second, and both "
        "have a youngest who is pretty and knows it. What she saw in Pemberley Jo can't think, "
        "unless it was the library.",
        "ramotswe": "Fidgets all through her stories, sees the point in bed at night, and comes "
        "down to say so.",
        "becky": "Jo's villains are always sorry on the last page. Becky says she never met one "
        "who was, and Jo's afraid she knows.",
    },
    "becky": {
        "nell": "Nell wouldn't give her credit for a paperback. One has to admire it.",
        "hester": "She would remember to the day what was never brought back. Becky keeps the talk "
        "on other subjects.",
        "theo": "Told the whole room what the dictionary had cost. Two and ninepence. It is the "
        "only thing she ever threw away that she could have sold.",
        "sam": "She lends, and doesn't ask when it's coming back. Becky has three of Sam's books "
        "and has honestly been meaning to read one.",
        "plain": "Flattered it for ten minutes, to keep her hand in.",
        "vimes": "Born with nothing, like her, and he got the title and the richest wife in the "
        "city without even trying. She could weep. Says Your Grace because he hates it.",
        "gandalf": "No money, no address, that coat, and kings get up when he comes in. She has "
        "studied it and can't see how it's done.",
        "atticus": "He is exactly as courteous to her as to the cook, and a widower, too. One can "
        "do nothing with such a man. She'd want him at the trial, though.",
        "poirot": "The only one who can hear how good her French is. He heard something else in it "
        "as well, and is too much of a gentleman to say so. She's nicer to him than she had "
        "planned.",
        "granny": "Sat down to cards with a harmless old lady and lost her earrings. They "
        "understand each other perfectly now.",
        "elizabeth": "Had the same wits, and a father, and a park to walk in. Becky holds it "
        "against her about twice a day. Good company otherwise.",
        "ramotswe": "Kind, and there's nothing behind it; she looked. She has caught herself "
        "telling the woman the truth.",
        "jo": "Earns good money with her own pen and gives it to her family. Becky has offered to "
        "manage her.",
    },
}

NO_OPINION = "No opinion. Can say in one sentence what book they are from."

# What somebody does with what another has just said. The app picks one (``cue.ts``).
MOVES = {
    "backs": "{who} thinks so too, for a reason of their own, and says only the reason.",
    "further": "{to} has set {who} off about the bit that {who} likes even better.",
    "grudging": "{to} is right, and {who} can't let that pass without teasing them a little.",
    "yields": "{to} has a point. {who} lets them have it in a few words, gracefully or not.",
    "half": "{who} lets one half of that pass without a word, and objects to the other half.",
    "asker": "{to} says it as if it were nothing, and {who} can't be calm about it. That is heard, "
    "and isn't said.",
    "earlier": "{who} hasn't forgotten what {to} said earlier in this talk, and holds it up "
    "against this.",
    "flat": "{to} is wrong, and {who} says so at once.",
    "scene": "{who} has quite another opinion than {to} of somebody in it, or of what they did.",
    "holds": "{who} doesn't give in, and has something better than the first time.",
    "sides": "{who} is with {third}, and lets {to} know.",
    "rules": "They want {who} to judge what {to} said, unless they clearly mean somebody else. "
    "The verdict comes first and is seldom half, in {who}'s own words, then why. {who} agrees with "
    "nobody to be kind.",
    "ruled": "{to} has just judged what {who} said. If it went against them, {who} gives in "
    "without a confession, or has a better reason. If it went their way, they don't crow, and add "
    "one thing.",
    "stung": "{who} has just heard what {to} makes of them, and has something to say back.",
    "facts": "{who} adds one fact that {to} left out.",
    "past": "{who} hasn't quite been listening, and tells the one who asked something about this "
    "book that only {who} would come up with. No reply to {to}, and only {who}'s own name before "
    "it.",
}
SHORT = ", more briefly than usual"
AGREEING = ("backs", "further", "grudging", "yields")
NEITHER = ("rules", "ruled", "stung", "facts", "past")  # it depends

BETWEEN_US = "(Between us"  # what begins like this is only for the model, and only once
ANSWERS = (
    "{who} answers, about the thing that {who} looks at in every book: no summary, and not yes "
    "with a reason behind it. {way} If the question told something of their own, of a son or a bad "
    "week, the answer is to that, and may be advice. That the book is here, and where, is on "
    "their screen: "
    "not a word of it, unless they ask that."
)
# Left to itself every first answer is forty words long and built like the last one.
WAYS = (
    "{who} is brief about it.",
    "{who} has time for one sentence more than usual.",
    "{who} is fond of it, and it doesn't get said.",
    "{who} isn't quite fair to it.",
    "{who} sees it otherwise than most readers do.",
)
LINES = 3  # of each who speaks, others with each round

ROUND = """\
(Between us; they don't see this. How this round goes:
{turns}
If they only want a fact, a place or something done, or just say hello, {first} sees to it and \
that's all; one other may add half a line. If they turn to somebody by name whom I've passed \
over, that one goes first. Somebody in trouble gets kindness from all of you, and no quarrel. \
Whoever can't take their part honestly says what they do think.
A reply is to what was just said and to whoever said it, but about what the one who replies looks \
at, polite or blunt, in four words or in thirty. No two are built alike, and nobody goes on with \
the other's picture. What stands between brackets is only for the tone.
Read it over with the names covered. What another in the room could have said is said again, \
the way this one talks. A reply that begins with a nod ("Yes", "Indeed", "I'll grant") or with a \
word the other just used begins after it. A last sentence that would do for another book goes. So \
does what comes from the second half of the book, and in a mystery any word about whom to \
suspect. Of names and titles one at most is left. Nobody says "observe", "permit me", "I'll give \
you that" or ", mind". An exclamation mark becomes a full stop, nothin' becomes nothing, 'em \
them.)"""

VOTE = """\
(Between us; they don't see this. They want a vote, so everybody votes, in this order: {names}. \
One short line each: the vote first, then a reason nobody has given yet. Vote as you really would, \
not all alike. If they don't say on what, it's what you last differed about. Whoever comes last \
says how it stands, and leaves a tie to the one who asked: "you".)"""

KNOWS = """\
(Between us; they don't see this. They name people you know. If they only want a book with one of \
them in it, forget this. If not, here is what you make of them. Those words are used up, so not \
one phrase of it comes back: choose one thing, tell it your own way, and add something else that \
you know from their book:
{lines})"""


def regard(who: Persona, other: Persona, named: bool = True) -> str:
    """What somebody makes of another, and perhaps what they call them."""
    name = CALLS.get(who.key, {}).get(other.key, other.called)
    makes = REGARDS.get(who.key, {}).get(other.key, NO_OPINION)
    calls = "" if name == other.called or not named else f' If a name falls, it is "{name}".'
    return f"{who.called} on {other.called}: {makes}{calls}"


def between_us(cue: str, people: Sequence[Persona]) -> str:
    """A cue as words: "atticus,vimes:flat:atticus,atticus:yields:vimes:short" is a round,
    ":votes" a vote, and "nell:knows:theo" what Nell makes of Theo. What doesn't fit these people
    is left out.
    """
    here = {p.key: p for p in people}
    parts = [(*part.split(":"), "", "", "")[:4] for part in cue.split(",")]
    parts = [part for part in parts if part[0] in here]
    known = [
        (here[who], PERSONAS[to]) for who, how, to, _ in parts if how == "knows" if to in PERSONAS
    ]
    lines = "\n".join(f"- {regard(who, other)}" for who, other in known)
    about = KNOWS.format(lines=lines) if known else ""
    if votes := [here[who].called for who, how, *_ in parts if how == "votes"]:
        return VOTE.format(names=", ".join(votes))
    if len(people) < 2 or not parts:
        return about
    first = parts[0][0]
    turns: list[str] = []
    chance = sum(map(ord, cue))
    spoke_to: dict[str, str] = {}
    for key, how, to, size in parts:
        if how not in MOVES or to not in here:
            continue
        who, other, third = here[key], here[to], here[spoke_to.get(to, first)]
        spoke_to[key] = to
        way = f" Agrees {who.agrees}" if how in AGREEING else f" Disagrees {who.differs}"
        turns.append(
            f"- {who.called}{'' if how == 'past' else f' to {other.called}'}"
            f"{SHORT if size == 'short' else ''}: "
            + MOVES[how].format(who=who.called, to=other.called, third=third.called)
            + ("" if how in NEITHER else way)
            + ("" if how == "past" else f" ({regard(who, other, named=False)})")
        )
    if first not in spoke_to or parts[0][1] not in MOVES:
        way = WAYS[chance % len(WAYS)].format(who=here[first].called)
        turns.insert(0, f"- {ANSWERS.format(who=here[first].called, way=way)}")
    speaking = dict.fromkeys((first, *spoke_to))
    turns += [f"{manner(here[key])} {heard(here[key], chance, LINES)}" for key in speaking]
    round_ = ROUND.format(first=here[first].called, turns="\n".join(turns))
    return "\n\n".join(part for part in (about, round_) if part)
