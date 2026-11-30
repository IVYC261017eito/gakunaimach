import type { HobbyCategory } from "../types";

export interface IcebreakerTopic {
  id: string;
  category: HobbyCategory | "学校生活" | "もしも系";
  prompt: string;
  followUp: string;
}

export const ICEBREAKER_TOPICS: IcebreakerTopic[] = [
  {
    id: "ib-1",
    category: "学校生活",
    prompt: "最近いちばん『ちょっと嬉しかった』小さな出来事は？",
    followUp: "コンビニの新作、テストの点、早起きできたなど何でもOK",
  },
  {
    id: "ib-2",
    category: "カフェ・日常",
    prompt: "コンビニや自販機でつい買ってしまう『定番の飲み物・おやつ』は？",
    followUp: "季節限定派か、ずっと同じリピート派かも聞いてみよう",
  },
  {
    id: "ib-3",
    category: "もしも系",
    prompt: "もし明日の1日だけ『自由な休校』になったら何をして過ごす？",
    followUp: "インドア派・お出かけ派・ひたすら寝る派で盛り上がりやすい定番",
  },
  {
    id: "ib-4",
    category: "音楽",
    prompt: "通学中や勉強前にテンションを上げたいときに聴く1曲は？",
    followUp: "アーティスト名やよく聴くジャンルもあわせて聞いてみよう",
  },
  {
    id: "ib-5",
    category: "ゲーム",
    prompt: "今までで一番時間を忘れるほどハマったゲーム（スマホ含む）は？",
    followUp: "ソロでじっくり派か、みんなでワイワイ派かも話題に",
  },
  {
    id: "ib-6",
    category: "アニメ・読書",
    prompt: "人にすすめたくなったマンガ・アニメ・動画チャンネルを1つ挙げるなら？",
    followUp: "1話・1巻からすぐ面白くなるポイントを一言で紹介",
  },
  {
    id: "ib-7",
    category: "スポーツ",
    prompt: "観るのもやるのも含めて、一番アツいと思うスポーツや競技は？",
    followUp: "体育の授業で好きな種目・苦手な種目の話にもつなげやすい",
  },
  {
    id: "ib-8",
    category: "イラスト・創作",
    prompt: "ノートの端やスマホで『ついついやってしまう創作・こだわり』はある？",
    followUp: "写真加工、イラスト、プレイリスト作り、ノートまとめなど",
  },
  {
    id: "ib-9",
    category: "学校生活",
    prompt: "教室・学校の中で『ここ結構落ち着くな』と思うお気に入りの場所は？",
    followUp: "窓際、図書室、放課後の廊下など意外な共通点が見つかるかも",
  },
  {
    id: "ib-10",
    category: "カフェ・日常",
    prompt: "朝ごはんは『ごはん派』？『パン派』？それとも別メニュー？",
    followUp: "おにぎりの好きな具材やトーストのトッピングまで聞くと盛り上がる",
  },
  {
    id: "ib-11",
    category: "もしも系",
    prompt: "1つだけ『地味だけど便利な超能力』が使えるならどれを選ぶ？",
    followUp: "例：5分で爆睡できる、忘れ物を絶対しない、雨に濡れない など",
  },
  {
    id: "ib-12",
    category: "アニメ・読書",
    prompt: "最近見返した・読み返したくらいお気に入りのワンシーンやセリフは？",
    followUp: "映画・ドラマ・マンガ・YouTubeなどジャンル問わずOK",
  },
  {
    id: "ib-13",
    category: "音楽",
    prompt: "人生で1回は生で見てみたいライブ・フェス・イベントは？",
    followUp: "音楽ライブ以外にも、花火大会やeスポーツ大会・舞台なども歓迎",
  },
  {
    id: "ib-14",
    category: "ゲーム",
    prompt: "ゲームやボードゲームで『つい本気になってしまう瞬間』はどんなとき？",
    followUp: "トランプ・人狼・音ゲー・対戦ゲームなど身近な話題に",
  },
  {
    id: "ib-15",
    category: "カフェ・日常",
    prompt: "休日の昼すぎ、気づいたら見ているYouTubeやSNSのジャンルは？",
    followUp: "料理動画、ゲーム実況、猫動画、Vlogなど意外な趣味がわかるお題",
  },
  {
    id: "ib-16",
    category: "もしも系",
    prompt: "クラスの全員でどこか1か所だけ日帰り旅行に行けるならどこがいい？",
    followUp: "テーマパーク、海、温泉街、食べ歩きなど理由もセットで聞いてみよう",
  },
  {
    id: "ib-17",
    category: "学校生活",
    prompt: "給食・お弁当・学食の中で『これが出るとテンションが上がる！』メニューは？",
    followUp: "唐揚げ、カレー、限定パンなど鉄板で話が広がるお題",
  },
  {
    id: "ib-18",
    category: "イラスト・創作",
    prompt: "スマホのホーム画面や筆箱の中でお気に入りのアイテム・配色はある？",
    followUp: "推し色や使いやすい文房具など、その場で実物を見せ合うのも楽しい",
  },
  {
    id: "ib-19",
    category: "スポーツ",
    prompt: "体育祭やクラスマッチで『出てみたい種目』や『応援が楽しい種目』は？",
    followUp: "リレー、玉入れ、ドッジボール、大縄跳びなどクラス行事に向けて",
  },
  {
    id: "ib-20",
    category: "もしも系",
    prompt: "季節を1年じゅう1つだけに固定できるとしたら、春夏秋冬のどれにする？",
    followUp: "服装やイベント、食べ物など好きな季節の理由をシェアしよう",
  },
  {
    id: "ib-21",
    category: "カフェ・日常",
    prompt: "実はちょっと得意な『小さな特技』や『誰にも負けない豆知識』はある？",
    followUp: "早口言葉、イントロクイズ、タイピング、目玉焼きの焼き方など",
  },
  {
    id: "ib-22",
    category: "学校生活",
    prompt: "テスト期間や課題前、自分なりの『気分転換・やる気スイッチ』は何？",
    followUp: "甘いものを食べる、15分だけ仮眠、音楽をかけるなど",
  },
];

export function pickRandomIcebreakerTopic(options?: {
  excludeId?: string;
  preferredCategories?: HobbyCategory[];
}): IcebreakerTopic {
  const excludeId = options?.excludeId;
  const preferred = new Set(options?.preferredCategories ?? []);

  const candidates = ICEBREAKER_TOPICS.filter((t) => t.id !== excludeId);
  const pool = candidates.length > 0 ? candidates : ICEBREAKER_TOPICS;

  if (preferred.size > 0 && Math.random() < 0.55) {
    const matching = pool.filter((t) => preferred.has(t.category as HobbyCategory));
    if (matching.length > 0) {
      return matching[Math.floor(Math.random() * matching.length)];
    }
  }

  return pool[Math.floor(Math.random() * pool.length)];
}
