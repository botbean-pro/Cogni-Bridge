// Content for the skills check (/skills-check): word lists, reading passages, sounds to match, things to name,
// dictation words, questions for adults and the starting limits. Everything here was written for this app; nothing
// is copied from ROAR, DALI, PRASHAST or another published test. The second check uses the other form, so practice
// doesn't help.

export const testLanguages = ["Hindi", "English"];
export const languageLabelKeys = { Hindi: "subjectHindi", English: "subjectEnglish" };
export const languageTags = { Hindi: "hi", English: "en" };

// The made-up words follow each language's sound patterns. They were checked against the LibreOffice
// Hindi and English spelling dictionaries so that none of them is a real word.
export const wordLists = {
  English: [
    { real: ["sun", "fish", "jump", "water", "light", "friend", "garden", "because"], made: ["vab", "plim", "snock", "trabe", "fonter", "pindle", "drasket", "gouster"] },
    { real: ["cat", "milk", "stone", "river", "happy", "school", "picture", "morning"], made: ["frep", "stib", "lunter", "broskin", "tessop", "wiffern", "chamble", "sproon"] },
  ],
  Hindi: [
    { real: ["घर", "पानी", "किताब", "दोस्त", "सुबह", "लड़की", "मछली", "पत्थर"], made: ["गूप", "नाफी", "बिताक", "सूलक", "मोत्स", "लिड़की", "जाबार", "छमली"] },
    { real: ["फल", "नदी", "कमरा", "बारिश", "दूध", "चिड़िया", "गरम", "रास्ता"], made: ["हुबस", "दीरू", "कमाट", "रिबाश", "तासार", "झिकन", "टोमर", "गमुर"] },
  ],
};

export const passages = {
  English: [
    "Ravi has a small brown dog called Moti. Every morning they walk to the river near the village. Moti likes to chase the birds, but he never catches them. One day it began to rain. Ravi ran under a big tree and called for Moti. The dog did not come. Ravi looked behind the rocks and near the bridge. Then he heard a soft bark. Moti was sitting inside an old boat, warm and dry. A tiny kitten was sleeping beside him. Ravi laughed and picked up the kitten. They all walked home together when the rain stopped. That night his mother gave the kitten some milk and a small blue blanket.",
    "Meena wanted to grow a mango tree. She put a seed in a clay pot and gave it water every day. For many days nothing happened. Her brother said the seed was dead, but Meena did not stop. She moved the pot to a sunny place near the window. One morning she saw a small green leaf. She was so happy that she called everyone in the house. The plant grew taller each week. When the pot became too small, her father helped her dig a hole in the garden. Now the tree gives shade in summer. Children sit under it to read, and birds come to sing in the branches.",
  ],
  Hindi: [
    "रवि के पास एक छोटा भूरा कुत्ता है। उसका नाम मोती है। वे रोज़ सुबह नदी के किनारे घूमने जाते हैं। मोती चिड़ियों के पीछे दौड़ता है, पर उन्हें कभी पकड़ नहीं पाता। एक दिन अचानक बारिश होने लगी। रवि एक बड़े पेड़ के नीचे खड़ा हो गया और मोती को पुकारने लगा। मोती नहीं आया। रवि ने पत्थरों के पीछे और पुल के पास देखा। तभी उसे एक धीमी आवाज़ सुनाई दी। मोती एक पुरानी नाव में बैठा था। उसके पास एक छोटी बिल्ली सो रही थी। रवि हँसा और उसने बिल्ली को उठा लिया। बारिश रुकने पर वे सब साथ घर लौटे। रात को माँ ने बिल्ली को दूध दिया।",
    "मीना आम का पेड़ उगाना चाहती थी। उसने मिट्टी के गमले में एक बीज डाला और उसे रोज़ पानी दिया। कई दिनों तक कुछ नहीं हुआ। उसके भाई ने कहा कि बीज मर गया है, पर मीना नहीं रुकी। उसने गमले को खिड़की के पास धूप में रख दिया। एक सुबह उसे एक छोटी हरी पत्ती दिखी। वह इतनी खुश हुई कि उसने घर में सबको बुला लिया। पौधा हर हफ़्ते बढ़ता गया। जब गमला छोटा पड़ गया, तो पिता ने बगीचे में गड्ढा खोदने में उसकी मदद की। अब वह पेड़ गर्मी में छाया देता है। बच्चे उसके नीचे बैठकर पढ़ते हैं।",
  ],
};

// Matching sounds: [start or end, the word, its match, the other two]. The child only sees pictures, so no reading
// is needed. Some matches are spelled differently (cake/key, fish/phone) because it's the sound that counts. When
// changing a set, say it aloud: only one answer may fit ("cake" also ends like "clock").
export const pictures = {
  English: {
    ant: "🐜", apple: "🍎", ball: "⚽", bear: "🐻", bee: "🐝", boat: "⛵", book: "📖", bus: "🚌", cake: "🎂", car: "🚗", cat: "🐱", chair: "🪑", clock: "🕐", cow: "🐄", cup: "☕",
    dog: "🐶", duck: "🦆", fish: "🐟", goat: "🐐", hand: "✋", hat: "🎩", hen: "🐔", house: "🏠", key: "🔑", milk: "🥛", moon: "🌙",
    mouse: "🐭", pen: "🖊️", phone: "📱", sock: "🧦", spoon: "🥄", star: "⭐", sun: "☀️", train: "🚆", tree: "🌳",
  },
  Hindi: {
    "अंडा": "🥚", "आँख": "👁️", "आग": "🔥", "आम": "🥭", "कान": "👂", "किताब": "📖", "कुत्ता": "🐶", "केला": "🍌", "गाय": "🐄", "गुलाब": "🌹",
    "गेंद": "⚽", "घर": "🏠", "चाँद": "🌙", "चाय": "☕", "छाता": "☂️", "जहाज़": "🚢", "जूता": "👟", "झंडा": "🚩", "तारा": "⭐", "ताला": "🔒", "तोता": "🦜", "नाव": "⛵", "पतंग": "🪁",
    "पलंग": "🛏️", "पानी": "💧", "पेड़": "🌳", "फूल": "🌸", "बस": "🚌", "बाजा": "🎺", "बिल्ली": "🐱", "मछली": "🐟", "माला": "📿", "मेला": "🎡",
    "मोर": "🦚", "राजा": "🤴", "रानी": "👸", "शाम": "🌇", "सूरज": "☀️", "सेब": "🍎", "हाथी": "🐘", "हिरन": "🦌",
  },
};
export const soundSets = {
  English: [
    [
      ["start", "sock", "sun", ["moon", "fish"]], ["start", "ball", "book", ["car", "tree"]],
      ["start", "milk", "moon", ["hand", "dog"]], ["start", "cake", "key", ["duck", "bus"]],
      ["end", "cat", "hat", ["cup", "bus"]], ["end", "house", "mouse", ["hand", "tree"]],
      ["end", "star", "car", ["sun", "boat"]], ["end", "bee", "key", ["ball", "hat"]],
    ],
    [
      ["start", "dog", "duck", ["hand", "bus"]], ["start", "train", "tree", ["moon", "fish"]],
      ["start", "hand", "house", ["boat", "key"]], ["start", "fish", "phone", ["sun", "cat"]],
      ["end", "boat", "goat", ["ball", "cow"]], ["end", "moon", "spoon", ["milk", "star"]],
      ["end", "clock", "sock", ["cup", "tree"]], ["end", "pen", "hen", ["cup", "book"]],
    ],
  ],
  Hindi: [
    [
      ["start", "पानी", "पतंग", ["मछली", "घर"]], ["start", "सूरज", "सेब", ["केला", "नाव"]],
      ["start", "बस", "बिल्ली", ["तारा", "हाथी"]], ["start", "कुत्ता", "केला", ["गाय", "चाँद"]],
      ["end", "ताला", "माला", ["हाथी", "पेड़"]], ["end", "चाय", "गाय", ["चाँद", "फूल"]],
      ["end", "किताब", "गुलाब", ["केला", "कान"]], ["end", "राजा", "बाजा", ["रानी", "घर"]],
    ],
    [
      ["start", "मछली", "मोर", ["पतंग", "गाय"]], ["start", "तारा", "तोता", ["सेब", "घर"]],
      ["start", "हाथी", "हिरन", ["बस", "नाव"]], ["start", "गाय", "गेंद", ["कुत्ता", "फूल"]],
      ["end", "केला", "मेला", ["कान", "सेब"]], ["end", "आम", "शाम", ["आँख", "फूल"]],
      ["end", "पतंग", "पलंग", ["पानी", "मोर"]], ["end", "अंडा", "झंडा", ["आग", "घर"]],
    ],
  ],
};
// Tried together before each half, so a child isn't marked down for not understanding the question.
export const soundExamples = {
  English: { start: ["apple", "ant"], end: ["bear", "chair"] },
  Hindi: { start: ["जूता", "जहाज़"], end: ["जूता", "छाता"] },
};

// Quick naming: five things repeated in a grid. Letters for children who have been taught to read the language,
// pictures for the rest.
export const namingSets = {
  pictures: [["☀️", "🐟", "🌳", "🏠", "🐱"], ["⭐", "🐶", "🍌", "🚌", "🌙"]],
  letters: {
    English: [["s", "m", "a", "k", "t"], ["o", "r", "g", "i", "n"]],
    Hindi: [["क", "म", "स", "र", "न"], ["प", "ल", "ग", "त", "ह"]],
  },
};

// Dictation: classes 1 to 4, then classes 5 to 8, each with two forms that go from easy to hard. None of these words
// appears in another task, so the child hasn't just seen it spelled, and each has one accepted spelling.
export const dictationLists = {
  English: [
    [
      ["bed", "lamp", "frog", "drum", "truck", "sister", "basket", "elephant"],
      ["net", "tent", "crab", "snake", "brush", "winter", "pocket", "umbrella"],
    ],
    [
      ["button", "kitchen", "island", "station", "thought", "different", "beautiful", "necessary"],
      ["pencil", "chicken", "listen", "question", "daughter", "important", "medicine", "separate"],
    ],
  ],
  Hindi: [
    [
      ["नल", "जाल", "मटर", "रोटी", "गिलास", "झूला", "तितली", "चम्मच"],
      ["छत", "नाक", "कमल", "थाली", "किसान", "भालू", "बकरी", "गुब्बारा"],
    ],
    [
      ["मौसम", "परिवार", "पुस्तक", "उत्तर", "पर्वत", "परीक्षा", "विद्यालय", "प्रार्थना"],
      ["मेहनत", "दीवार", "सप्ताह", "चित्र", "वर्षा", "वृक्ष", "अध्यापक", "व्यायाम"],
    ],
  ],
};

// What home and school are asked about. Attention and social communication only ever come from here.
export const adultItems = {
  reading: ["sk_qReadSlow", "sk_qGuess"],
  writing: ["sk_qSpell", "sk_qWriteSlow"],
  maths: ["sk_qFingers", "sk_qBigger"],
  attention: ["sk_qTasks", "sk_qSit", "sk_qForget"],
  social: ["sk_qTalk", "sk_qChange", "sk_qSenses"],
};

// Starting limits, one per class from 1 to 8. They are guesses to make the demo work, NOT norms: replace them
// with your own classes' results before using this with real children.
export const limits = {
  wordAccuracy: [0.65, 0.7, 0.75, 0.8, 0.8, 0.85, 0.85, 0.85],
  // Hindi is spelled as it sounds, so a struggling reader may get the words right but slowly: speed counts too.
  wordMs: [6500, 5500, 4500, 3800, 3400, 3000, 2800, 2600],
  wordsPerMinute: [8, 20, 35, 50, 60, 70, 80, 90],
  compareAccuracy: 0.85,
  compareMs: [2800, 2300, 2000, 1800, 1600, 1500, 1400, 1300],
  sumsPerMinute: [3, 5, 7, 9, 11, 12, 13, 14],
  // Out of 8 sounds: 4, 5, 6 and 7 right. Guessing gets about 3.
  soundsMatched: [0.5, 0.6, 0.7, 0.75, 0.75, 0.85, 0.85, 0.85],
  namesPerMinute: { pictures: [25, 30, 35, 40, 44, 48, 50, 52], letters: [25, 35, 45, 55, 62, 68, 74, 78] },
  // Drops at class 5 because the words get harder there.
  spellingAccuracy: [0.25, 0.4, 0.5, 0.6, 0.5, 0.6, 0.65, 0.7],
  // Answers faster than this are taps, not decisions.
  rushedWordMs: 450,
  rushedCompareMs: 280,
  daysBetweenChecks: 7,
};
