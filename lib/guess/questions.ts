/**
 * lib/guess/questions.ts: the questions of Guess me and the pictures of each one (docs/product/guess.md).
 *
 * Every day takes five questions in a row from a shuffled list, and four pictures of each (lib/guess/game.ts). Links carry the
 * place of a picture, not the picture: changing, moving or removing anything here changes what links already sent mean. New
 * questions would need a new version of the code (test/unit/guess/game.test.ts holds the first days).
 *
 * The texts are the English source, translated like the rest (lib/i18n/messages). The pictures are emoji: the same ones that
 * every phone draws, so there is nothing to download.
 */
export interface Question { text: string; pictures: readonly string[] }
const q = (text: string, pictures: string): Question => ({ text, pictures: pictures.split(' ') });

export const QUESTIONS: readonly Question[] = [
  q('A breakfast', '🥐 🥞 🍳 🥣 🍩 🥯 🍓 🧇 🥑 🍌'),
  q('A dinner', '🍕 🍣 🌮 🍔 🍝 🥗 🍜 🍛 🥘 🍗'),
  q('A fruit', '🍎 🍌 🍉 🍓 🍍 🥭 🍇 🍒 🍑 🥝'),
  q('Something sweet', '🍫 🍦 🍰 🍪 🍩 🍬 🍮 🧁 🍭 🍯'),
  q('A drink', '☕ 🍵 🥤 🧃 🥛 🥥 🧉 💧'),
  q('A place to live', '🏙️ 🏡 🏝️ 🏔️ 🏰 ⛺ 🚢 🌲'),
  q('A trip tomorrow', '🗼 🗽 🗿 🏜️ 🏖️ 🎡 🕌 ⛩️ 🌋'),
  q('A way to travel', '✈️ 🚂 🚗 🚲 ⛵ 🏍️ 🚁 🚶 🚌'),
  q('An animal like you', '🐶 🐱 🦊 🐢 🦉 🐴 🐧 🐙 🐰 🦜'),
  q('A scary creature', '🕷️ 🐍 🦈 🐀 🐝 🦇 🐊 🦂 🐻'),
  q('A superpower', '🕊️ 👻 🧠 💪 ⏳ 🔥 ⚡ 🔮'),
  q('Perfect weather', '☀️ 🌧️ ❄️ ⛈️ 🌫️ 🌤️ 🌈 🌙'),
  q('A Friday plan', '🎬 🕺 🛋️ 🎮 🎤 📚 🎳 🍿 😴'),
  q('A sport', '⚽ 🏀 🎾 🏊 🚴 🧗 🥊 🏄 ⛷️ 🏓'),
  q('An instrument', '🎸 🎹 🥁 🎻 🎺 🎷 🪕 🎤'),
  q('A film about…', '👽 🧟 ❤️ 🤠 🕵️ 🧙 🦸 🤖 🦖'),
  q('A gift', '💐 ⌚ 📚 🎧 👟 🧸 🎟️ 💍 🍫'),
  q('The first thing you save', '📱 🖼️ 💻 🧸 💍 🎸 📔 🐱 👟'),
  q('Your face today', '😎 🥱 🤯 🥰 😤 🤪 😌 🙃'),
  q('A colour', '🔴 🟠 🟡 🟢 🔵 🟣 ⚫ ⚪ 🟤'),
  q('A plant', '🌹 🌻 🌷 🌸 🌺 🌼 🌵 🍀'),
  q('A smell', '☕ 🍞 🌧️ 🌲 🌊 📖 ⛽ 🍋 🌹'),
  q('A sound', '🌊 🔥 🐦 🌧️ 🎻 🚂 🔔 😂'),
  q('A job in another life', '🚀 🎨 🍳 🔬 🎤 🌾 ⚖️ 🚒 🕵️'),
  q('The best invention', '💡 🚿 🚽 📱 🛏️ 🧊 ☕ 🚲 🎧'),
  q('Always in your fridge', '🥚 🧀 🥛 🍅 🥕 🍓 🌶️ 🥒 🧈'),
  q('A snack', '🍿 🥨 🥜 🧀 🍟 🥕 🍫 🍎 🥟'),
  q('An impossible pet', '🐉 🦄 🦖 🐼 🐘 🦁 🐳 🦒 🐺'),
  q('A ride to show off', '🏎️ 🛸 🚁 🛥️ 🛴 🚀 🎈 🐎 🚜'),
  q('A place to think', '🚿 🛏️ 🏖️ 🚶 🌲 🚗 🛁 ☕'),
  q('A night out', '🎡 🎭 🎬 🎤 🍽️ 🎳 🏟️ 🌌 🕺'),
  q('A lucky charm', '🍀 🧿 🐞 🌠 🐘 🔑 🎲 🧦 🌙'),
  q('A symbol', '⭐ ❤️ ⚡ 🌙 ☀️ ☮️ 🔥 💎'),
  q('A corner of the universe', '🌍 🌕 🪐 ☀️ ☄️ 🌌 🌠 🛸'),
  q('For a desert island', '📖 🎸 🛶 🔥 🎣 🐕 ⛺ 🕶️'),
  q('A hat', '🎩 👑 🧢 👒 ⛑️ 🎓 🤠 🎅'),
  q('A pair of shoes', '👟 👞 👠 🥾 👢 👡 ⛸️ 🥿'),
  q('A costume', '🧛 🧟 🤡 👻 🧚 🦸 🧜 🤖 🎃 👽'),
  q('A game', '🎮 ♟️ 🎲 🃏 🎯 🧩 🎳 🎱'),
  q('A school subject', '➗ 🎨 🧪 🌍 🎵 📚 🏃 💻 🏛️'),
  q('A childhood memory', '🪁 🧸 🚲 🍦 🎠 🏖️ 🖍️ 📼 🎈'),
  q('Something to learn', '🎹 🍳 🏄 ♟️ 📸 🧵 💃 🌱 🗣️'),
  q('One food for ever', '🍕 🍚 🥖 🍝 🥚 🌮 🥔 🍫 🧀'),
  q('A pizza with…', '🍍 🍄 🧀 🌶️ 🥓 🍅 🧅 🐟 🌽'),
  q('Ice cream with…', '🍫 🍓 🍋 🥥 🍌 ☕ 🥭 🍪 🍒'),
  q('A day off', '🏖️ 🛏️ 🛍️ 🥾 🎮 🍳 🚴 🖼️ 🧹'),
  q('A fear', '🕷️ ✈️ 🌑 🤡 💉 🦷 ⛰️ 🎤 🌊'),
  q('Something to collect', '📚 🎟️ 🐚 🧲 👟 🎵 ☕ 📷 🧸'),
  q('A treasure', '💎 🗺️ 🏆 💌 👑 🔑 📀 🐚'),
  q('A good morning', '☀️ ❤️ ☕ 😴 🐣 💪 🌹 🙄'),
  q('A sound you hate', '⏰ 🦟 🏗️ 🎺 🐓 🚨 👶 📱'),
  q('A first date', '☕ 🎬 🍣 🎡 🌳 🎳 🏛️ 🏖️ 🎤'),
  q('A celebration', '🎂 🎄 🎃 💍 🎆 🎓 🏖️ 🎭'),
  q('A 2 a.m. mistake', '📱 🍕 🛒 💌 🎮 ☕ 📺 🍫'),
  q('A silly purchase', '👟 🎮 ☕ 🕯️ 🌵 🎧 🧦 🍣 💄'),
  q('A tree', '🌲 🌴 🌳 🎄 🌵 🎋 🍁 🌸'),
  q('A way to say I love you', '💐 🍳 💌 🤗 🎵 🚗 😂 🧥 ☕'),
  q('A bug', '🦋 🐝 🐞 🐜 🦗 🕷️ 🐛 🦟'),
  q('Under the sea', '🐙 🐬 🦈 🐳 🐠 🦀 🐚 🧜 🦑'),
  q('A tool', '🔨 ✂️ 🔦 📎 🔑 🧰 🖊️ 🪓 📱'),
  q('A headline about you', '🏆 🚀 💸 😂 💍 🚨 🎸 🧠'),
  q('A hiding place', '🚪 🛏️ 🌳 📦 🚗 🏚️ 🛁 ⛺'),
];
