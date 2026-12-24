/*
 * 第1回 あきちゃん杯 ― 設定
 *
 * 文言・馬・時間・素材の場所をここにまとめる。
 * 文言の中の記号:
 *   "|"  … 折り返してよい所（文節の切れ目）。画面には出ない
 *   "\n" … 必ず改行する所
 * 絵は同じファイル名のまま差し替えてよい。切り抜きの中心は pos（object-position）で合わせる。
 */
window.CONFIG = {
  storageKey: "akichan-cup-v10",
  gateKey: "akichan-cup-v10-gate",

  /* 鍵: 入力の前に salt を付けた SHA-256 と比べる。合言葉そのものは置かない */
  gateSalt: "akichan-cup:",
  gateDigest: "2e5ed72b3fb2873db37208e0e498044ec287492b1e5dbb5b239f13d25b6e6109",

  /* 通知: text/plain の JSON を POST。失敗したら retryDelays の間隔で再送 */
  notifyUrl: "https://script.google.com/macros/s/AKfycbxRdLf9Tx-LvSfus4W5FKLGTTRC7o0FXtADgPXMNBTo41zFMj5v_7xP1iwA93uaOi05iQ/exec",
  retryDelays: [2000, 5000],

  /* 賞品の画面に出す手紙。空なら「主催者から、ひとこと」の札は出ない */
  letter: "",

  sound: {
    defaultOn: true,     // 音の切り替えの最初の状態
    bgmVolume: 0.2,      // 待ち時間・結果の音楽の大きさ（0〜1）
    sfxVolume: 0.9,
    sirenVolume: 0.25    // 審議の警報（ほかの効果音にくらべて小さく）
  },

  audio: {
    stamp: "audio/sfx_stamp.mp3",
    fanfare: "audio/sfx_fanfare.mp3",
    shutter: "audio/sfx_shutter.mp3",
    roar: "audio/sfx_roar.mp3",
    gate: "audio/sfx_gate.mp3",
    siren: "audio/sfx_siren.mp3",
    bgmLobby: "audio/bgm_lobby.mp3",
    bgmFinale: "audio/bgm_finale.mp3"
  },

  /* optional: true のものは、ファイルがあるときだけ使う */
  media: {
    kv:         { src: "img/kv.jpg",          pos: "50% 38%" },
    logo:       { src: "img/logo.png",        optional: true },
    bg:         { src: "img/bg.jpg",          pos: "50% 50%" },
    judgeA:     { src: "img/judge_a.jpg",     pos: "50% 35%" },
    judgeB:     { src: "img/judge_b.jpg",     pos: "50% 35%" },
    judgeHeart: { src: "img/judge_heart.jpg", pos: "50% 35%", optional: true },
    judgeVideo: { src: "", optional: true },   // 裁決室の動画。空なら静止画の切り替え（judgeA → 判子 → judgeHeart）で出す
    committee:  { src: "img/committee.jpg",   pos: "50% 35%" },
    prize:      { src: "img/prize.jpg",       pos: "50% 62%" },
    ending:     { src: "img/ending.jpg",      pos: "50% 50%", optional: true },
    race:       { src: "video/race.mp4", poster: "video/race_poster.jpg" }
  },

  race: {
    rotate: 90,          // 縦向きの画面で映像を回す角度（90 = 時計回り。スマホは反時計回りに倒す）
    endDelay: 1000,      // 映像が終わってから確定へ進むまで
    skipAfter: 10000     // 始まらないときに「結果へ進む」を出すまで
  },

  /* 演出の間（ミリ秒） */
  time: {
    wipe: 520,
    gateOk: 760,
    gateOpen: 820,
    markFill: 420,
    committeeTerm: 3000
  },

  /* 確定の画面の「確定」ランプの色。全体で 審議＝赤・確定＝青 にそろえる */
  resultLamp: "blue",

  frames: {
    1: { bg: "#ffffff", ink: "#15130f" },
    2: { bg: "#15130f", ink: "#ffffff" },
    3: { bg: "#e5242a", ink: "#ffffff" },
    4: { bg: "#1d6ff2", ink: "#ffffff" },
    5: { bg: "#f7d21c", ink: "#15130f" },
    6: { bg: "#1f8a3b", ink: "#ffffff" },
    7: { bg: "#f08a1c", ink: "#15130f" },
    8: { bg: "#f58fb8", ink: "#15130f" }
  },

  horses: [
    { no: 1, name: "ウマイボーイ",         mark: "",  odds: "120.5",    img: "img/p1.jpg", pos: "50% 30%",
      note: "うまい棒。|とにかく軽い。|折れやすい。",
      after: "副賞: うまい棒も、|ほんとにつけます。" },
    { no: 2, name: "ジュウマンカラット",   mark: "○", odds: "3.4",      img: "img/p2.jpg", pos: "50% 30%",
      note: "10万円級のアクセサリー。|まぶしい。|絡まりやすい。",
      after: "ジュウマンカラットは、|次走に期待。" },
    { no: 3, name: "ツボオシテイオー",     mark: "",  odds: "999.9",    img: "img/p3.jpg", pos: "50% 30%",
      note: "マッサージ券（手書き）。|有効期限に不安。",
      after: "副賞: マッサージは、|いつでもやります。" },
    { no: 4, name: "トナカイニナルヨ",     mark: "",  odds: "25.0",     img: "img/p4.jpg", pos: "50% 30%", byAnswer: true,
      note: "主催者がトナカイになる。|サンタとはぐれがち。",
      after: "副賞: トナカイのコスプレは、|責任をもってやります。" },
    { no: 5, name: "ゲンチイタダキ",       mark: "▲", odds: "8.8",      img: "img/p5.jpg", pos: "50% 30%", byAnswer: true,
      note: "サンタコスの言質。|すでに満足している。",
      after: "なお、サンタコスの言質は、|すでにいただいています。" },
    { no: 6, name: "アダルトオモチャーノ", mark: "",  odds: "非公開",   img: "img/p6.jpg", pos: "50% 30%",
      note: "大人のおもちゃ。|放送に不安。",
      after: "アダルトオモチャーノについては、|個別にご相談ください。" },
    { no: 7, name: "アイガヘビーキュウ",   mark: "",  odds: "測定不能", img: "img/p7.jpg", pos: "50% 30%", byAnswer: true,
      note: "主催者の愛。|とにかく重い。",
      after: "なお、アイガヘビーキュウは、|毎日お支払い済みです。" },
    { no: 8, name: "ロエベノカゴバッグ",   mark: "◎", odds: "1.0",      img: "img/p8.jpg", pos: "50% 50%",
      note: "かごバッグ。|足がない。",
      after: "" }
  ],

  text: {
    gate: {
      place: "あきちゃん競馬場",
      name: "入場門",
      only: "あきちゃん専用です",
      lead: "入場には、|合言葉が必要です。\nふたりの記念日を、|4けたで。",
      del: "消す",
      misses: ["ちがうよ🥺", "それ、|誰との記念日？🥺", "付き合った日を、|月と日の 4 けたで"],
      ok: "正解🥰"
    },

    cover: {
      no: "第1回",
      title: "あきちゃん杯",
      grade: "GⅠ",
      kinen: "クリスマス記念",
      band: ["芝 1225m", "天候 雪", "馬場 ふわふわ"],
      hostLabel: "主催",
      host: "のんちゃん",
      enter: "入場する",
      soundOn: "音 あり",
      soundOff: "音 なし"
    },

    intro: {
      title: "発走前の、\n公正確認。",
      lines: "レースの前に、|3つだけ|確認します。\n正直に、|お答えください。",
      fine: ["※ 回答はすべて|記録されます。", "※ 主催者に不利な回答は、|審議となる場合があります。"],
      next: "確認をはじめる"
    },

    q: {
      tag: "公正確認",
      answer: "回答",
      lampShingi: "審議",
      lampKakutei: "確定",
      sec: "秒"
    },

    q1: {
      watch: "回答タイム",
      q: "彼氏のこと、\n好きですか？",
      choices: ["好き", "きらい"],
      comments: [
        { under: 1.0, text: "速い。|コースレコードです。" },
        { under: 2.5, text: "好スタート。|迷いがありません。" },
        { under: 6.0, text: "じっくり考えての『好き』。|重みが違います。" },
        { under: Infinity, text: "長考の末の『好き』。|主催者、|泣いています。" }
      ],
      entry: {
        no: 7,
        line: "この回答を受けて、|主催者の愛が|重くなりました。",
        lineKirai: "なお、主催者の愛は、|きらいと言われても|重くなります。",
        weightLabel: "馬体重",
        weight: "測定不能|（前走比 +∞）",
        stamp: "出走確定"
      },
      shingi: "ただいまの回答について、|審議を行います。",
      judge: ["裁決委員", "主催者"],
      resultLabel: "審議の結果",
      result: "『好き』で\n確定しました。",
      reasonFast: "理由: 即答すぎる。|照れ隠しと認定。",
      reasonSlow: "理由: {t} 秒、迷った。|迷うということは、好き。",
      reasonBorder: 2.0,
      next: "次の確認へ"
    },

    q2: {
      q: "正直なところ、\n彼氏のこと、\n疑ってますか？",
      choices: ["疑ってない", "ちょっと疑ってる", "かなり疑ってる"],
      first: ["ありがとうございます。|ですが、念のため。", "ごもっともです。", "重く受け止めます。"],
      set: "第三者委員会を、\n設置しました。",
      plates: [["委員長", "主催者"], ["委員", "主催者"], ["外部有識者", "主催者|（メガネ）"]],
      termLabel: "調査期間",
      term: "3",
      report: "調査報告書",
      evidence: [
        { k: "検索履歴", v: "彼女　クリスマス　プレゼント　正解" },
        { k: "検索履歴", v: "付き合って1か月　プレゼント　重い" },
        { k: "このサイトを|作り直した回数", v: "10回" },
        { k: "最近いちばん|考えていること", v: "あきちゃん" }
      ],
      white: "シロ",
      clean: "潔白",
      conclusion: "主催者は、潔白です。|（主催者調べ）",
      but: "ただし、余罪が 1 件。",
      extra: { k: "検索履歴", v: "サンタコス　頼み方　自然" },
      black: "クロ",
      direct: "これについては、|本人に直接確認します。",
      next: "確認を受ける"
    },

    q3: {
      q: "サンタさんのコスプレ、\nしてくれますか？",
      choices: ["はい", "いいえ"],
      yes: "言質、いただきました。",
      fixed: "記入ミスがありましたので、|訂正しました。",
      fixSeal: "主催",
      cert: {
        title: "言質証明書",
        answer: "回答",
        value: "はい",
        fixedNote: "（訂正印あり）",
        dateLabel: "日時",
        witnessLabel: "証人",
        witness: "主催者",
        note: "この回答は、|取り消せません。",
        seal: "言質"
      },
      entries: [
        { no: 5, line: "この言質により、|出走確定。" },
        { no: 4, line: "交換条件として、|主催者は|トナカイになります。|出走確定。" }
      ],
      next: "確認を終える"
    },

    summary: {
      title: ["公正確認", "結果"],
      rows: [["第1問", "好き"], ["第2問", "潔白"], ["第3問", "はい"]],
      fixed: "確定",
      line1: "3問中3問、|主催者の希望どおりと|なりました。",
      line2: "本日のレースも、|同じように、|公正に行われます。",
      next: "出馬表を見る"
    },

    paper: {
      name: "あきちゃんスポーツ",
      extra: "号外",
      head: "あきちゃん杯、|今夜発走",
      sub: "プレゼント候補 8 頭、|たったひとつの座を争う",
      viewLabel: "本紙の見解",
      view: "◎は 8 番。|足がないが、|主催者がやけに|推している。",
      guide: "勝つと思う馬を、|えらんでください。",
      win: "単勝",
      byAnswer: "あなたの回答で出走",
      bet: "この馬に賭ける"
    },

    ticket: {
      title: "勝馬投票券",
      type: "単勝",
      race: "第1回 あきちゃん杯|（GⅠ）",
      buyerLabel: "購入者",
      buyer: "あきちゃん",
      amountLabel: "金額",
      amount: "気持ちのぶんだけ",
      next: "レースを見る"
    },

    rotate: {
      title: "スマホを、|横にして|見てください。",
      sub: "音が出ます。|音量を上げてね。",
      fine: "画面の向きのロックは、|そのままで大丈夫。",
      start: "発走"
    },

    race: {
      retry: "もう一度",
      skip: "結果へ進む"
    },

    result: {
      ranks: [{ rank: "1", no: 8 }, { rank: "2", no: 7 }, { rank: "3", no: 5 }],
      rankUnit: "着",
      marginLabel: "着差",
      margin: "バッグ 1 個ぶん",
      mine: "あきちゃんの馬券",
      hit: "的中",
      hitLine: "お見事です。",
      miss: "ハズレ",
      ruling: "審議の結果、|この馬券は|的中といたします。",
      ruling2: "主催者が、|そう言っています。",
      next: "払戻を受け取る"
    },

    prize: {
      payout: "払戻金",
      inKind: "現金ではなく、|現物での|お支払いとなります。",
      name: "ロエベのカゴバッグ",
      kinen: "第1回 あきちゃん杯　優勝記念",
      exchange: "お引き換えは、|いま、|となりにいる人から。",
      xmas: "メリークリスマス、|あきちゃん。",
      fine: "※ 2着のアイガヘビーキュウも、|毎日ついてきます。",
      ending: "2着馬、|まだ離しません。",
      letterTitle: "主催者から、ひとこと",
      again: "もう一度レースを見る",
      restart: "最初から"
    }
  }
};
