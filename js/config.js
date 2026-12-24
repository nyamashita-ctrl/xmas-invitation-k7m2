/*
 * 第1回 あきちゃん杯（やり直し） ― 設定
 *
 * 文言・馬・時間・素材の場所をここにまとめる。
 * 文言の中の記号:
 *   "|"  … 折り返してよい所（文節の切れ目）。画面には出ない
 *   "\n" … 必ず改行する所
 *   全角の空白 … 語と語の間（見出しと中身の区切りにも使う）
 * 絵は同じファイル名のまま差し替えてよい。切り抜きの中心は pos（object-position）で合わせる。
 */
window.CONFIG = {
  storageKey: "akichan-cup-v11",
  gateKey: "akichan-cup-v11-gate",
  digestKey: "akichan-cup-v11-digest",   // ダイジェストを最後まで見た印

  /* 鍵: 入力の前に salt を付けた SHA-256 と比べる。合言葉そのものは置かない */
  gateSalt: "akichan-cup:",
  gateDigest: "2e5ed72b3fb2873db37208e0e498044ec287492b1e5dbb5b239f13d25b6e6109",

  /* 通知の送り先。空なので、どこにも何も送らない */
  notifyUrl: "",
  retryDelays: [2000, 5000],

  /* 招待券の「開催日の申請」の受け口。候補日を読むときと、申請を押したときだけ使う。空なら申請の欄ごと出ない */
  reserveUrl: "https://script.google.com/macros/s/AKfycbxRdLf9Tx-LvSfus4W5FKLGTTRC7o0FXtADgPXMNBTo41zFMj5v_7xP1iwA93uaOi05iQ/exec",
  reserveBlocked: [{ from: "2026-12-26", to: "2027-01-03" }],   // 申請を受け付けない期間（両端の日を含む）。受け口が期間を返したら、そちらを使う
  reserveKey: "akichan-cup-v11-date",      // 申請した日（この端末に残す）
  ticketHash: "#ticket",                   // URL の末尾がこれなら、鍵のあと招待券へ直接行く

  /* 通知の hint に入れる見出し（申立て 1 件目・2 件目） */
  notifyLabels: ["申立て 1/2", "サンタコス再協議"],

  /* 招待券のすぐ下に添える、本人の声の小さなカード。空ならカードごと出ない。
     1 行ずつ [ ] に並べる（行を足しても減らしてもよい）。「|」は折り返してよい位置の印。無くても崩れない */
  letter: [
    "クリスマスに|ディナー|行けなくて|ごめんね。",
    "その埋め合わせに、|行きたい日に|一緒に行こうね。"
  ],

  /* 最後の画面の「配達記録」に足す「沿道カメラの記録」。true の件だけ出る（映像の中で見せるので、いまは 2 件とも出さない） */
  roadside: { staff: false, friend: false },

  sound: {
    defaultOn: true,     // 音の切り替えの最初の状態
    bgmVolume: 0.2,      // 待ち時間・招待券の音楽の大きさ（0〜1）
    sfxVolume: 0.9,
    softVolume: 0.4      // 訂正印・摘発の札・監視カメラの取りつけ・配送完了（判子の音を小さく使う）
  },

  audio: {
    stamp: "audio/sfx_stamp.mp3",
    gate: "audio/sfx_gate.mp3",
    whistle: "audio/sfx_whistle.mp3",
    paper: "audio/sfx_paper.mp3",
    peel: "audio/sfx_peel.mp3",
    bgmLobby: "audio/bgm_lobby.mp3",
    bgmFinale: "audio/bgm_finale.mp3"
  },

  /* optional: true のものは、ファイルが読めるときだけ使う（無くても画面は進む） */
  media: {
    kv:      { src: "img/kv.jpg",      pos: "50% 38%" },
    logo:    { src: "img/logo.png",    optional: true },
    bg:      { src: "img/bg.jpg",      pos: "50% 50%" },
    /* 前回の大会のダイジェスト（縦・音つき。音が出せない端末では音なしで流れる）。poster は題字の札（自動で始まらないときに出す）、last は最後のコマの絵（映像が読めないときに出す） */
    digest:  { src: "video/digest.mp4", poster: "video/digest_poster.jpg", last: "video/digest_last.jpg" },
    demoted: { src: "img/demoted.jpg", pos: "50% 30%" },
    /* 土下座の絵（1280×720）。crop は切り抜く範囲 [左, 上, 幅, 高さ]。2 件目は寄せて、より深く見せる */
    dogeza:  { src: "img/dogeza.jpg",  size: [1280, 720], crop1: [130, 92, 1020, 600], crop2: [318, 262, 644, 344] },
    joy:     { src: "img/joy.jpg",     pos: "50% 30%" },
    cry:     { src: "img/cry.jpg",     pos: "50% 30%" },
    /* ミトンの手。tip はシールをつまむ位置（画像の左上からの割合）、sticker はシールの直径（画像の幅に対する割合） */
    hand:    { src: "img/hand.png",    optional: true, ratio: 789 / 720, tip: [0.062, 0.057], sticker: 0.125 },
    deliver: { src: "img/deliver.jpg", pos: "50% 40%" },
    /* 招待券の挿絵（横 3:2）。読めないときは、挿絵の欄ごと出さない */
    kani:    { src: "img/kani.jpg",    optional: true, pos: "50% 50%" },
    /* 沿道カメラの絵（横 3:2・切り抜かない）。読めないときは、絵の欄ごと出さない */
    roadStaff:  { src: "img/roadside_staff.jpg",  optional: true },
    roadFriend: { src: "img/roadside_friend.jpg", optional: true },
    race:    { src: "video/race.mp4", poster: "video/race_poster.jpg" }
  },

  race: {
    rotate: 90,          // 縦向きの画面で映像を回す角度（90 = 時計回り。スマホは反時計回りに倒す）
    skipAfter: 10000     // 始まらないときに「先へ進む」を出すまで
  },

  /* 演出の間（ミリ秒） */
  time: {
    datesWait: 15000,      // 候補日がこれだけ返らなければ、日付の入力欄を出す
    reserveWait: 25000,    // 受け口の返事を待つ長さの上限（過ぎたら、読めなかった・送れなかった扱い）
    digestNext: 500,       // ダイジェストが終わって止まってから、「次へ」が出るまで
    digestStall: 7000,     // ダイジェストが始まらない・止まったままのとき、「次へ」を出すまで
    wipe: 520,
    gateOk: 760,
    gateOpen: 820,

    coverStamp: 700,       // 表紙が出てから「やり直し」の判子が落ちるまで
    stampHold: 620,        // 判子が落ちてから、結果の文を出すまで

    /* 申立て 2/2 の小芝居。skitDelay のあと始まり、skitFree で判子が押せるようになる（始まりから 4 秒以内） */
    skitDelay: 1000,
    skitReach: 1150,       // 手が伸びて、貼って、引っこむまで（CSS の動きと同じ長さ）
    skitStick: 0.68,       // そのうち、シールが判子に移る時点（割合）
    skitBeat: 280,         // 貼られたあと、笛までの間
    skitAlert: 1150,       // 笛と赤い帯が出てから、シールがはがれるまで
    skitPeel: 620,         // はがれて飛んでいく長さ
    skitClear: 120,        // 飛んだあと、赤い帯が出ていくまで
    skitTag: 240,          // 帯が出ていってから、摘発の札が出るまで
    skitFree: 260,         // 札が出てから、判子が押せるようになるまで

    camStep: 260,          // 監視カメラが 1 台ずつ点く間隔
    urgentAfter: 1400,     // 増設の報告から、緊急申立ての紙が滑りこむまで
    urgentSlide: 460,      // 紙が滑りこむ長さ
    urgentStamp: 900,      // 紙が止まってから、判子が落ちるまで

    print: 1500,           // 馬券が刷られて出てくる長さ
    besideIn: 700,         // 映像が終わってから、「となりを、見てください。」が浮かびはじめるまで
    besideMore: 30000,     // そのあと、「まだ、馬券が残っています。」とボタンが浮かぶまで
    besideMoreBack: 2000,  // 再読み込みでこの画面に戻ったとき・2 回目以降は、待たせない

    checkStamp: 600,       // 馬券の確認: 券が出てから、的中／ハズレの判子が落ちるまで
    flip: 900              // 券が裏返る長さ
  },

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

  /* 1 着の馬番（馬券の確認の「的中／ハズレ」に使う） */
  winner: 1,

  /* scratched: true の馬は出走取消（選べない） */
  horses: [
    { no: 1, name: "ウマイボーイ",       img: "img/p1.jpg", pos: "50% 50%", note: "前回は、折れた。" },
    { no: 2, name: "ハコイリカラット",   img: "img/p2.jpg", pos: "50% 50%", note: "旧名 ジュウマンカラット|（絡まった）" },
    { no: 3, name: "パウチテイオー",     img: "img/p3.jpg", pos: "50% 50%", note: "旧名 ツボオシテイオー|（字がにじんだ）" },
    { no: 4, name: "トナカイニサレタ",   img: "img/p4.jpg", pos: "50% 50%", note: "旧名 トナカイニナルヨ。|前主催者。|馬ではないが、|処分として出走。" },
    { no: 5, name: "ゲンチトラレタ",     img: "img/p5.jpg", pos: "50% 50%", note: "旧名 ゲンチイタダキ|（満足して歩いた）" },
    { no: 6, name: "デンチヤメターノ",   img: "img/p6.jpg", pos: "50% 50%", note: "旧名は放送禁止|（電池が切れた）" },
    { no: 7, name: "アイガフライキュウ", img: "img/p7.jpg", pos: "50% 50%", note: "旧名 アイガヘビーキュウ|（重すぎた）" },
    { no: 8, name: "ロエベノカゴバッグ", img: "img/p8.jpg", pos: "50% 50%", note: "", scratched: true }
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
      redo: "やり直し",
      hostLabel: "主催",
      host: "のんちゃん",
      fixSeal: "訂正",
      newHost: "あきちゃん",
      enter: "入場する",
      soundOn: "音 あり",
      soundOff: "音 なし"
    },

    digest: {
      next: "次へ",
      skip: "とばす"       // 一度最後まで見た端末でだけ出す
    },

    notice1: {
      title: "お知らせ",
      lead: "前回の『第1回 あきちゃん杯』は、|無効となりました。",
      reasonLabel: "理由",
      reasons: ["一、主催者が、|勝ち馬を決めていた。", "二、馬が、|1頭もいなかった。", "三、主催者が、|完璧主義だった。"],
      note: "※ 本人談『俺、完璧主義だから、|これ嫌なんだよね』",
      next: "次へ"
    },

    notice2: {
      fired: "前主催者は解任。|4番へ降格。",
      hired: "新主催者は、|あきちゃん。",
      next: "就任する"
    },

    /* 申立書（1 件目・2 件目・緊急で共通の部分） */
    plea: {
      title: "申立書",
      by: "申立人　4番 トナカイニサレタ",
      ok: "認める",
      no: "却下"
    },

    plea1: {
      lead: "就任早々ですが、|4番から、|申し立てが届いています。",
      tag: "申立て 1/2",
      body: "もう一度だけ、|4番に『好き』と|言ってほしい。",
      ok: ["申し立てを認めます。", "4番、|となりで待っています。"],
      no: ["申し立てを却下しました。", "4番、|主催者の判断に|従うそうです。"],
      next: "次の申立てへ"
    },

    plea2: {
      tag: "申立て 2/2",
      body: "サンタコスについて、|改めてお願いする機会がほしい。",
      sticker: "おすすめ",
      alert: "不正を検知",
      alertSub: "出走者による推薦は、|禁止されています。",
      caught: "不正の摘発　1件",
      ok: ["再協議を認めます。", "衣装の決定権は、|主催者にあります。"],
      no: ["却下しました。", "衣装義務は、|ありません。"],
      also: "なお、クリスマス当日の主催者を、|本大会では『サンタ』と呼称します。",
      camLabel: "再発防止のため",
      camButton: "監視カメラを増設する",
      camDone: ["4台、増設しました。", "うち1台は、|4番専用です。"],
      camTag: "4番専用",
      cams: 4
    },

    urgent: {
      title: "緊急申立て",
      off: "（受付時間外）",
      body: "4番を、|勝たせてほしい。",
      stamp: "審理せず却下",
      line: "主催者が、|勝ち馬を決めることは、|できません。",
      fine: "※ 前回の、無効理由です。",
      after: "4番、|だめもとでした。",
      next: "号外を読む"
    },

    paper: {
      name: "あきちゃんスポーツ",
      extra: "号外",
      head: "前主催者、|4番枠から出直し",
      sub: "8番は出走取消|『馬ではなかった』",
      ruleLabel: "大会規則",
      rule: "1着が、|今年のクリスマスプレゼントに|なります。",
      viewLabel: "本紙の見解",
      view: "本命不在。|予想紙も、|困っています。",
      guide: "主催者も、|1枚だけ買えます|（監査用）。",
      scratched: "出走取消",
      bet: "この馬に賭ける"
    },

    ticket: {
      title: "勝馬投票券",
      type: "単勝",
      race: "第1回 あきちゃん杯|（やり直し）",
      buyerLabel: "購入者",
      buyer: "主催者（サンタ）|あきちゃん",
      amountLabel: "金額",
      amount: "100円|（前主催者もち）",
      rotate: "スマホを、|横にして|見てください。",
      sound: "音が出ます。",
      fine: "画面の向きは、|ロックしたままで|大丈夫です。",
      start: "発走を許可する"
    },

    race: {
      retry: "もう一度",
      skip: "先へ進む"
    },

    beside: {
      line: "となりを、見てください。",
      more: "まだ、馬券が|残っています。",
      check: "馬券を確認する"
    },

    /* 馬券の確認（表）→ 裏返すと招待券（裏） */
    invite: {
      title: "本日の馬券",
      hit: "的中",
      miss: "ハズレ",
      hitLines: ["的中です。|おめでとうございます。", "なお、|裏面もご確認ください。"],
      missLines: ["ハズレです。|購入代金100円は、|前主催者が負担します。", "なお、馬券が外れても、|裏面は有効です。"],
      flip: "裏面を確認する",

      passBand: "クリスマスディナー　後日開催",
      passTitle: "蟹料理　ご招待券",
      /* 招待券の項目 [見出し, 中身]。3 つ目に "big" を付けた行は、全角の空白のあと（店の名前）を大きく出す。
         4 つ目は、下に小さく添える文（申請の欄が出ているときだけ） */
      rows: [
        ["会場", "活かに料理　きた福", "big"],
        ["献立", "活きた蟹を、|目の前で。|刺身、しゃぶしゃぶ、|炭火焼きで。"],
        ["ご招待", "あきちゃん（主催者）"],
        ["同行", "4番 トナカイニサレタ|（当日は私服）"],
        ["予約・会計", "4番が担当"],
        ["開催日", "後日|（あきちゃんが|行きたい日）"],
        ["有効期限", "なし"],
        ["備考", "前主催者が、|今まで食べた中で、|いちばんおいしかった店です。"],
        ["ご利用方法", "4番に提示してください。", "", "開催日は、|下で申請できます。"]
      ],

      /* 券の下（letterTitle は、上の letter のカードの書き出し） */
      letterTitle: "あきちゃんへ",
      xmas: "メリークリスマス、|あきちゃん。",

      /* 開催日の申請 */
      apply: {
        title: "開催日の申請",
        lead: "行きたい日を、|選んでください。",
        note: "4番の都合がつき、|お店にも空きがある日だけを|表示しています。",   // 予定と空席の両方を確かめられたときだけ出す
        loading: "候補日を|読み込んでいます。",
        failed: "候補日を|読み込めませんでした。",
        none: "都合の合う日がなければ、|4番に直接ご相談ください。",
        away: "4番が不在のため、|1月4日以降の日付を|入力してください。",   // 下の reserveBlocked の日を入れたとき・受け口がその日を断ったとき
        shop: "店舗",
        send: "この日で申請する",
        sendFailed: "送れませんでした。",
        retry: "もう一度",
        stamp: "受理",
        done: ["申請を|受け付けました。", "予約は、|4番が取ります。"],
        linkNote: "その場で4番に|予約を取らせる場合は、|こちら。",
        link: "お店の予約ページを開く",
        applied: "申請中",
        change: "日にちを変える"
      },

      recordTitle: "配達記録",
      recordStamp: "配送完了",
      record: [
        ["お届け先", "サンタ|（主催者・|あきちゃん）"],
        ["品名", "ロエベのカゴバッグ"],
        ["配送員", "4番 トナカイニサレタ"]
      ],

      /* 沿道カメラの記録。key は上の roadside の名前。lines は [話した人, ことば]（話した人が空なら 1 行の説明） */
      roadRec: "REC",
      roadCam: "沿道カメラ",
      road: [
        {
          key: "staff",
          media: "roadStaff",
          title: "沿道カメラの記録",
          who: "厩舎関係者|（4番の職場）　3名",
          lines: [["Aさん", "『女だ、女だ』"], ["Tさん", "『女でしょ』"], ["Dくん（部下）", "『……っすね』"]],
          fine: "※ プライバシー保護のため、|目線を入れています。",
          view: "本大会の見解：　サンタです。"
        },
        {
          key: "friend",
          media: "roadFriend",
          title: "沿道カメラの記録 2",
          who: "主催者のご友人　○○○ラン 様",
          lines: [["", "4番を、にらんでいました。"], ["", "4番、会釈して通過。"]],
          fine: "※ お名前の一部は、|4番の記憶力の都合により、|表示できません。"
        }
      ],
      again: "もう一度レースを見る",
      restart: "最初から"
    }
  }
};
