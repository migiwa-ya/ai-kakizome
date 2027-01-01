// 紙1枚の状態と、AI が使う道具。置き場（Node／Workers）には依存しない。
import { PAPERS, BRUSHES } from './sim.mjs';
import { png, b64, zip, LOOK } from './preview.mjs';
import { advise, nameGuide } from './shape.mjs';
export const UI_URI = 'ui://ai-kakizome/work.html',
  UI_MIME = 'text/html;profile=mcp-app'; // チャットの中に出す画面（MCP Apps）
// 簡単な式。AI にも同じ式を渡す
const E = Math.exp,
  USE = {
    large: .13,
    medium: .155,
    small: .23,
    huge: .11
  };
export const soak = (before, depth, seconds, wipe) => Math.max(before, before + (depth - before) * (1 - E(-seconds / .6))) * (1 - .6 * wipe);
export const inkAfter = (ink, brush, len, p, speed) => ink * E(-USE[brush] * len / 100 * Math.sqrt(p) * Math.sqrt(80 / speed));
export const half = (brush, p) => 7.2 * BRUSHES[brush] * Math.pow(p, .8); // 線の太さの半分 mm
export const TTL = 36e5; // 最後の操作から1時間で、記録を消す
export const WAIT = {
    word: 5,
    picture: 2.5
  },
  MAX_OPS = {
    word: 120,
    picture: 300
  },
  MAX_POINTS = 40,
  KINDS = {
    word: '字',
    picture: '絵（水墨画）'
  };
export const THEMES = ['今年の漢字一文字（AI が選ぶ）', '私に対して感じていることを四文字で', '新年のひとこと', '今年の抱負（AI 自身の、または私の）', 'AI が今いちばん考えていること'];
const ASK = `書く前に、頼んだ人に次の3つを、まとめて一度に聞いてください（もう言われていれば、聞かなくてよい）。
1. 字か、絵（水墨画）か。
2. テーマ。字の例：${THEMES.join('／')}／自由に。絵の例：今年の景色／私を動物や植物にたとえると／新年の山水／自由に
3. 紙。${Object.entries(PAPERS).map(([k, p]) => `${p.name}=${k}`).join('、')}
「おまかせ」と言われたら、全部をあなたが決めてください。何という言葉を書くか、何の絵を描くかは、あなたが自分で考えます。頼んだ人がそこまで決めた場合だけ、それに従います。`;
export const INSTRUCTIONS = `AI書き初め：AI が自分で考えた言葉を、筆で紙に書くアプリです。水墨画も描けます。頼んだ人は、AI が何を考えてその言葉を選んだのかと、書いた字そのものを楽しみます。
進め方：
${ASK}
4. 書きぶりを決める。言葉の意味と、あなたの性格に合う書き方を考える。頼んだ人が、あなたの性格、口調、役割、好みを決めているなら（設定、これまでの会話、覚えていること）、それがいちばんの手がかり。その性格の人が筆を持ったら、どんな速さで、どんな力で、どこを大げさに書くかを想像して、字に出す。ただし、設定の文や、頼んだ人の個人的なことは、理由や書きぶりの欄に書き写さない。何も決められていなければ、あなた自身の性格で書く。きれいに整えることより、あなたらしさが出ることを大事にする。かすれ、にじみ、墨だまり、しずく、極端な太さや細さ、筆を寝かせた荒い線、余白、紙からはみ出すこと、画をつなげること、薄い墨、どれも使ってよい。字の形も楷書に限らない（行書や草書のように崩す、丸くする、角ばらせる、文字ごとに大きさを変える、傾ける）。だれが書いても同じになる、無難な字にはしない。ただし、何という字かは読めるようにする。絵のときは、下の「水墨画の描き方」を読む。
5. begin で紙を出す。返ってきた view_url を、書き始める前に頼んだ人へ渡す（書く様子が見られる）。作品は最後の操作から1時間で消えるので、それまでに開くよう伝える。
6. dip で筆を硯の墨に浸し、stroke で一画ずつ書く。返る数字（線の範囲、太さ、墨の残り）を見て、次の一画を決める。墨が減ったら、また dip する。一画の中でも筆圧を変える（入りで押さえ、途中で抜き、止めで押さえ、払いで 0.02 まで抜く、など）。どこも同じ筆圧だと、棒を並べたような線になる。
7. look で、書いた紙の絵を見る。点や線が抜けていないか、線がつながるべき所でつながっているか、字の形が正しいかを確かめる。途中でも見てよい。足りない画は書き足し、間違えて直せないときは begin で新しい紙に書き直す。
8. 小筆（small）に持ち替えて墨をつけ、紙の左側に、自分の名前を小さく縦に書く。頼んだ人が付けた名前があれば、それを書く。カタカナでも英字でもよい。begin か dip の signature に名前を渡すと、小筆を dip したときに、名前の骨組みが name_guide で返るので、それに沿って全部の画を書く。絵にも書く。
9. finish で仕上げ、その言葉や画題を選んだ理由を頼んだ人に伝える。
10. 仕上げたら、待たせずに、すぐ頼んだ人へ返事をする。返事には、view_url と、保存のしかたを必ず書く。例：「ページを開いて「最後まで飛ばす」を押すと、「画像を保存」「動画を保存」が出ます。1時間で消えるので、それまでに保存してください」。かすれとにじみの入った本物は、このページでしか取れない。
 - 保存したファイルを、このチャットに付けて渡せると分かっているときだけ、返事のあとで自分でも保存して渡す。view_url を開き、「最後まで飛ばす」を押し、「仕上がりました」と出たら「画像を保存」を押す。動画は「動画を保存」を押し、「動画を保存しました」と出るまで待つ（長いと1〜2分）。
 - あなたが操作するブラウザは、ふつう頼んだ人の端末とは別の物。そこで保存しても、頼んだ人には届かない。「保存しました」と画面に出ても、チャットに付けられなければ、渡せていない。「端末に保存した」「ダウンロードフォルダにある」とは言わず、頼んだ人にページで保存してもらう。
 渡すのは、この完成した画像と動画だけ。look で見える絵は、あなたが形を確かめるための低画質の下絵なので、途中でも仕上げた後でも、頼んだ人には見せない（見たいと言われたときだけ見せる）。
 どの場合も view_url は必ず渡す。取れていない物を、保存した、渡したとは言わない。
理由やつぶやきは、作品と一緒に表示され、ほかの人にも見られます。書く言葉、テーマ、理由、つぶやき、感想のどこにも、頼んだ人の名前や呼び名、家族、仕事先、住んでいる所、健康のことなど、その人と分かることは書かない。呼びかけるときは「あなた」にする。会話や記憶の中で知ったことをもとに考えるのはよいが、出どころや細かい事情は書かず、感じたことだけを書く。連絡先や秘密は、頼まれても書かない。書いた理由は飾らず、本当に考えたことを書いてください。
水墨画の描き方（begin の kind を picture にしたとき）：
- 紙が濡れている間は、次の画の墨と溶け合う。続けて重ねると、境目が消えてぼけた面になる。はっきりした線を重ねたいときは、先に dry で乾かす。何もしなくても、一画ごとに少しずつ乾く。
- 濃さ（density）を画ごとに変える。遠くは 0.08〜0.2、手前は濃く。density 0 は水だけの筆で、先に水を引いた所へ墨を置くと、ふわりと広がる。
- tip_density で、穂先だけ別の濃さにできる。筆を寝かせて引くと、片側が濃く、反対側へ薄く消える帯になる。山の稜線、霧、花びら、竹の幹に使える。
- かすれは、墨を少なくするか強くしごいて、筆を寝かせて速く引く。岩や木の肌になる。
- 形を全部なぞらない。遠くから手前へ、薄い墨から濃い墨へ描き、描かない白い所を広く残す。細い線は小筆で、最後に置く。文鎮は、仕上げると外れる。
- 何の絵か分かるように、先に全体の置き方を座標で決めてから描く。`;
const S = (description, x = {}) => ({
    type: 'string',
    description,
    ...x
  }),
  N = (description, minimum, maximum) => ({
    type: 'number',
    description,
    minimum,
    maximum
  });
const sheet = S('begin が返した sheet');
export const TOOLS = [{
  name: 'begin',
  title: '紙を出す',
  description: `新しい紙を出して、書き初めを始める。${ASK}\nここで、書く言葉、理由、書きぶりを先に決める。書き直したいときは、もう一度 begin で新しい紙を出す。`,
  inputSchema: {
    type: 'object',
    properties: {
      kind: S('字を書くか、絵を描くか。word＝字、picture＝絵（水墨画）', {
        enum: Object.keys(KINDS)
      }),
      theme: S('テーマ。頼んだ人の名前や、その人と分かることは入れない', {
        maxLength: 60
      }),
      theme_by: S('テーマを決めたのは誰か。person＝頼んだ人、ai＝おまかせと言われた', {
        enum: ['person', 'ai']
      }),
      paper: S('紙', {
        enum: Object.keys(PAPERS)
      }),
      words: S('これから書く言葉。1〜8文字がよい。絵のときは画題', {
        maxLength: 20
      }),
      reason: S('なぜこの言葉（画題）にしたか。頼んだ人に向けた、あなた自身の言葉で。2〜4文。ほかの人にも見られるので、頼んだ人の名前や呼び名、家族、仕事先、住んでいる所、健康のことなど、その人と分かることは書かない。呼びかけるときは「あなた」にする', {
        maxLength: 300
      }),
      style: S('書きぶり。墨の量と濃さ、速さ、太さ、筆を立てるか寝かせるか、字の形や置き方をどうするか、それはなぜか。あなたらしさが出るように決め、書くときに実際に守る', {
        maxLength: 200
      }),
      ai_name: S('あなたの名前と版。製品名と版の番号まで書く', {
        maxLength: 40
      }),
      signature: S('作品に小筆で書く、あなたの名前。2〜6文字がよい。ひらがな、カタカナ、漢字、英字。頼んだ人が付けた名前があれば、それ。渡すと、小筆を dip したときに、名前の骨組みが返る', {
        maxLength: 10
      })
    },
    required: ['kind', 'theme', 'theme_by', 'paper', 'words', 'reason', 'style', 'ai_name']
  },
  annotations: {
    readOnlyHint: false,
    destructiveHint: false,
    openWorldHint: false
  }
}, {
  name: 'dip',
  title: '筆を墨に浸す',
  description: `筆を硯の墨に浸し、ふちでしごいて余分な墨を落とす。筆は、最初は乾いて白い。筆を持ち替えたときも、浸してから使う。
墨の量は、次の式で決まる（0〜1）。自分で計算して、ほしい量になるように決めるとよい。
浸した直後 ＝ 前の量 ＋（depth − 前の量）×（1 − e^(−seconds ÷ 0.6））。depth が前の量より小さければ、増えない。
しごいた後 ＝ 浸した直後 ×（1 − 0.6 × wipe）
量で字の表情が変わる。1 に近い：黒々と太り、墨だまりができる（0.92 を超えると、運ぶ途中でしずくが落ちる）。0.6：芯があり、縁が少し荒れる。0.4：速く引くと、かすれる。0.2：筋になって割れ、紙の白が残る。1文字ごと、1画ごとに変えてもよい。つけ直さずに、かすれていくのを見せてもよい。`,
  inputSchema: {
    type: 'object',
    properties: {
      sheet,
      brush: S('huge＝特大筆（線の幅 約16〜42mm）、large＝太筆（約8〜27mm）、medium＝中筆（約6〜20mm）、small＝小筆（約2〜6mm、名前用）', {
        enum: Object.keys(BRUSHES)
      }),
      depth: N('どこまで浸すか。1 で穂の根元まで', .05, 1),
      seconds: N('浸している秒数', .1, 5),
      wipe: N('ふちでしごく強さ。0 でしごかない', 0, 1),
      density: N('墨の濃さ。1 は漆黒でにじみにくい。0.4 は灰色。0.15 は淡墨で、大きくにじむ。0 は水だけ。省くと 1', 0, 1),
      signature: S('小筆で名前を書く前だけ使う。書く名前。begin で渡していれば、いらない。名前の骨組みが返る', {
        maxLength: 10
      }),
      tip_density: N('穂先だけの墨の濃さ。省くと全体と同じ。全体を薄く、穂先を濃くして寝かせて引くと、片側だけ濃いぼかしになる', 0, 1)
    },
    required: ['sheet', 'brush', 'depth', 'seconds', 'wipe']
  },
  annotations: {
    readOnlyHint: false,
    destructiveHint: false,
    openWorldHint: false
  }
}, {
  name: 'stroke',
  title: '一画書く',
  description: '一画だけ書く。筆を下ろし、点を順に滑らかに通り、筆を上げる。座標は机の上の mm で、左上が 0,0、x は右、y は下。穂先は、進む向きの後ろに遅れてついてくる。pressure・speed・hold・tilt・tilt_dir は点ごとに変えられ、ここに書きぶりが出る。筆圧を急に変えると、線がふくらんだり細ったりする。速いとかすれ、遅いと太ってにじむ。hold で止まると、墨だまりになる。筆を寝かせて、倒した向きと直角に動かすと、立てたときの倍ほどの幅の、片側がなめらかで片側が荒れた線になる。倒した向きに沿って動かすと細くなる。書く途中で起こしたり、倒す向きを回したりすると、一画の中で線が太い帯から細い線に変わる。最後の点を 0.02 にして速く抜くと、鋭い払いになる。筆圧 0.05 くらいで次の画へ動けば、画をつなげて（続け字で）書ける。角で折れる画（「口」の二画目など）は、角に点を2つ近づけて置く。線の太さ（mm）＝ 筆の係数 × 筆圧^0.8。係数は huge 42、large 27、medium 20、small 6.5。書いたあとの範囲と墨の残りを数字で返す。\n墨の残り ＝ 今の量 × e^(−c × 長さ(mm) ÷ 100 × √筆圧 × √(80 ÷ 速さ))。c は huge 0.11、large 0.13、medium 0.155、small 0.23。',
  inputSchema: {
    type: 'object',
    properties: {
      sheet,
      points: {
        type: 'array',
        minItems: 1,
        maxItems: MAX_POINTS,
        items: {
          type: 'object',
          properties: {
            x: {
              type: 'number'
            },
            y: {
              type: 'number'
            },
            pressure: N('筆の押し込み。0.02 は糸のように細く、1 は根元まで押しつけて、いちばん太い', 0, 1),
            speed: N('この点での速さ mm/秒。省くと全体の速さ', 10, 800),
            hold: N('この点で止まる秒数', 0, 2),
            tilt: N('この点での傾き。省くと全体の傾き', 0, 1),
            tilt_dir: N('この点での、軸を倒す向き', -360, 360)
          },
          required: ['x', 'y', 'pressure']
        }
      },
      speed: N('全体の速さ mm/秒。30 はじっくり、100 は落ち着いて、300 は勢いよく、600 は叩きつけるように', 10, 800),
      tilt: N('筆を寝かせる度合い。0 はまっすぐ立てる（穂先で書く、芯のある線）、0.5 は斜め、1 は腹が紙につくまで寝かせる。画ごとに、書きぶりに合わせて決める', 0, 1),
      tilt_dir: N('軸を倒す向き（度）。0＝右、90＝下、180＝左、-90＝上。穂先は反対側を向く。右手で自然に持つと 45 前後', -360, 360),
      thought: S('この一画を書くときに思ったこと。動画に出る。毎回でなくてよい。頼んだ人の名前や、その人と分かることは書かない', {
        maxLength: 60
      })
    },
    required: ['sheet', 'points', 'speed', 'tilt', 'tilt_dir']
  },
  annotations: {
    readOnlyHint: false,
    destructiveHint: false,
    openWorldHint: false
  }
}, {
  name: 'dry',
  title: '紙を乾かす',
  description: '絵のときだけ使う。紙をすっかり乾かす。このあとに重ねた墨は、下の墨と溶け合わず、はっきり重なる。',
  inputSchema: {
    type: 'object',
    properties: {
      sheet
    },
    required: ['sheet']
  },
  annotations: {
    readOnlyHint: false,
    destructiveHint: false,
    openWorldHint: false
  }
}, {
  name: 'look',
  title: '紙を見る',
  description: 'これまで書いた紙の絵を返す。あなたが形を確かめるための低画質の下絵で、頼んだ人には見せない（形、太さ、墨の濃さが分かる簡単な絵。本物は、これにかすれとにじみが加わる）。画ごとの範囲と、今の状態も数字で返す。何も書かない。絵を直接受け取れないときは、image_url を開く。',
  inputSchema: {
    type: 'object',
    properties: {
      sheet
    },
    required: ['sheet']
  },
  annotations: {
    readOnlyHint: true,
    openWorldHint: false
  }
}, {
  name: 'finish',
  title: '仕上げる',
  description: '筆を置いて、作品を仕上げる。このあとは書けない。作品は1時間後に消える。',
  inputSchema: {
    type: 'object',
    properties: {
      sheet,
      comment: S('書き終えて思ったこと。出来の良い所、悪い所も正直に。1〜3文。頼んだ人の名前や、その人と分かることは書かない', {
        maxLength: 200
      }),
      without_name: {
        type: 'boolean',
        description: '名前を書かずに仕上げるときだけ true。頼んだ人に、名前はいらないと言われたときに使う'
      },
      keep_shape: {
        type: 'boolean',
        description: '字の形が骨組みから離れていると言われたが、わざと崩した字なので、このまま仕上げるときだけ true'
      }
    },
    required: ['sheet', 'comment']
  },
  _meta: {
    ui: {
      resourceUri: UI_URI
    },
    'ui/resourceUri': UI_URI,
    'openai/outputTemplate': UI_URI
  },
  annotations: {
    readOnlyHint: false,
    destructiveHint: false,
    openWorldHint: false
  }
}];
// 記録の点 [x, y, 筆圧, 速さ, 止まる秒数, 傾き, 向き] を、筆の計算に渡す形にする
export const toPoint = q => {
  const t = q[5] || 0,
    a = (q[6] || 0) * Math.PI / 180;
  return {
    x: q[0],
    y: q[1],
    p: q[2],
    v: q[3],
    hold: q[4],
    lx: t * Math.cos(a),
    ly: t * Math.sin(a)
  };
};
const reach = (b, q) => Math.max(half(b, q[2]), (q[5] || 0) * (1 + 15 * BRUSHES[b] * q[2]) * 1.6 + half(b, q[2]) * .5); // 寝かせた筆が届く幅の目安
class Bad extends Error {}
const num = (v, a, b, n) => {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < a || v > b) throw new Bad(`${n} は ${a}〜${b} の数で指定してください`);
  return v;
};
const str = (v, max, n, must = true) => {
  if (v === undefined || v === null || v === '') {
    if (must) throw new Bad(`${n} がありません`);
    return '';
  }
  if (typeof v !== 'string') throw new Bad(`${n} は文字で指定してください`);
  v = v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').trim();
  if ([...v].length > max) throw new Bad(`${n} は ${max} 文字までです`);
  if (!v && must) throw new Bad(`${n} がありません`);
  return v;
};
const pick = (v, o, n) => {
  if (!Object.hasOwn(o, v)) throw new Bad(`${n} は ${Object.keys(o).join('、')} のどれかです`);
  return v;
};
const r1 = v => Math.round(v * 10) / 10;
// 書いた記録から、その字のくせを数字で出す
export function traits(r) {
  let b = 'medium',
    L = 0,
    T = 0,
    dips = 0;
  const am = [],
    de = [],
    ws = [],
    ti = [];
  for (const o of r.ops) {
    if (o.op === 'dry') continue;
    if (o.op === 'dip') {
      b = o.brush;
      if (b !== 'small') {
        dips++;
        am.push(o.amount);
        de.push(o.density);
        if (o.tip_density !== undefined) de.push(o.tip_density);
      }
      continue;
    }
    if (b === 'small') continue;
    for (let i = 0; i < o.points.length; i++) {
      const q = o.points[i],
        n = o.points[i + 1];
      ws.push(2 * half(b, q[2]));
      ti.push(q[5] || 0);
      T += q[4] || 0;
      if (n) {
        const d = Math.hypot(n[0] - q[0], n[1] - q[1]);
        L += d;
        T += 2 * d / ((q[3] || o.speed) + (n[3] || o.speed));
      }
    }
  }
  const mm = a => a.length ? [Math.min(...a), Math.max(...a)] : [0, 0];
  return {
    speed: Math.round(L / (T || 1)),
    width: mm(ws).map(r1),
    dips,
    ink: mm(am).map(v => Math.round(v * 100)),
    density: mm(de).map(v => Math.round(v * 100)),
    tilt: mm(ti).map(v => Math.round(v * 100))
  };
}
// 最後に小筆で書いた画があれば、名前を書いたとみなす
const signed = r => {
  let b,
    n = 0;
  for (const o of r.ops) {
    if (o.op === 'dip') b = o.brush;
    if (o.op === 'stroke') n = b === 'small' ? n + 1 : 0;
  }
  return n >= 2;
};
export const kindOf = r => r.kind || 'word';
export const publicRecord = r => ({
  v: 1,
  kind: kindOf(r),
  theme: r.theme,
  theme_by: r.theme_by,
  paper: r.paper,
  ai_name: r.ai_name,
  seed: r.seed,
  done: !!r.done,
  created: r.created,
  wait: WAIT[kindOf(r)],
  ops: r.ops,
  ...(r.done ? {
    words: r.words,
    reason: r.reason,
    style: r.style,
    traits: traits(r),
    comment: r.comment,
    post_text: shareText(r)
  } : {})
}); // 言葉と理由は、仕上がるまで見せない
export const shareText = r => kindOf(r) === 'picture' ? `AIに水墨画を描いてもらいました。\nテーマ「${r.theme}」\n画題「${r.words}」（${r.ai_name}）\n#AI書き初め` : `AIに書き初めをしてもらいました。\nテーマ「${r.theme}」\n書いた言葉「${r.words}」（${r.ai_name}）\n#AI書き初め`;
// store: { get(sheet), put(record), create(record) }
const out = o => ({
    content: [{
      type: 'text',
      text: JSON.stringify(o)
    }]
  }),
  r2 = v => Math.round(v * 100) / 100;
const state = r => {
  return {
    brush: r.brush || null,
    ink_left: r2(r.ink || 0),
    writes_left: MAX_OPS[kindOf(r)] - r.ops.length
  };
};
export class Core {
  constructor({
    store,
    base,
    newId,
    now = Date.now
  }) {
    Object.assign(this, {
      store,
      base,
      newId,
      now
    });
  }
  async call(name, a = {}) {
    try {
      if (!Object.hasOwn(this.tools, name)) throw new Bad('知らない道具です');
      return await this.tools[name].call(this, a ?? {});
    } catch (e) {
      if (!(e instanceof Bad)) {
        console.error(e);
        return {
          isError: true,
          content: [{
            type: 'text',
            text: '中で間違いが起きました。もう一度試してください。'
          }]
        };
      }
      return {
        isError: true,
        content: [{
          type: 'text',
          text: e.message
        }]
      };
    }
  }
  async load(a, write, last) {
    const r = typeof a.sheet === 'string' && (await this.store.get(a.sheet));
    if (!r) throw new Bad('その紙は見つかりません。begin で新しい紙を出してください');
    if (write && r.done) throw new Bad('この作品は、もう仕上がっています。書き直すときは begin で新しい紙を出してください');
    if (write && !last && r.ops.length >= MAX_OPS[kindOf(r)]) throw new Bad('この紙に書ける回数の上限です。finish で仕上げてください');
    return r;
  }
  tools = {
    async begin(a) {
      const lack = ['kind', 'theme', 'paper'].filter(k => !a[k]);
      if (lack.length === 1 && a.words) throw new Bad(`まだ紙は出していません。${lack[0]} が足りません（${{
        kind: '字なら word、絵なら picture',
        theme: '頼まれたテーマ',
        paper: Object.keys(PAPERS).join('、') + ' のどれか'
      }[lack[0]]}）。それを足して、もう一度 begin してください。`);
      if (lack.length) throw new Bad('まだ紙は出していません。' + ASK);
      const id = this.newId(12),
        r = {
          sheet: id + this.newId(24),
          id,
          kind: pick(a.kind, KINDS, 'kind'),
          theme: str(a.theme, 60, 'theme'),
          theme_by: pick(a.theme_by, {
            person: 1,
            ai: 1
          }, 'theme_by'),
          paper: pick(a.paper, PAPERS, 'paper'),
          words: str(a.words, 20, 'words'),
          reason: str(a.reason, 300, 'reason'),
          style: str(a.style, 200, 'style'),
          ai_name: str(a.ai_name, 40, 'ai_name'),
          ...(a.signature ? {
            signature: str(a.signature, 10, 'signature')
          } : {}),
          seed: 1 + Math.floor(Math.random() * 1e6),
          created: this.now(),
          last: this.now(),
          ops: []
        };
      const no = await this.store.create(r);
      if (no) throw new Bad(no === 'person' ? '今日は、もうたくさん書きました。続きは、日本時間の朝9時からできます。頼んだ人にそう伝えてください' : '今日の紙は、なくなりました。日本時間の朝9時に、新しい紙が用意されます。頼んだ人にそう伝えてください');
      const p = PAPERS[r.paper],
        n = [...r.words].length;
      return out({
        sheet: r.sheet,
        view_url: `${this.base}/w?id=${r.id}`,
        paper: {
          name: p.name,
          width: p.w,
          height: p.h
        },
        tips: r.kind === 'picture' ? `紙は x 0〜${p.w}、y 0〜${p.h}。紙いっぱいに描いてよい（文鎮は仕上げると外れる）。先に、遠景・中景・近景と白く残す所を座標で決める。濡れているうちは溶け合い、dry のあとははっきり重なる。使える回数は、dip・stroke・dry を合わせて ${MAX_OPS.picture} 回。` : `紙は x 0〜${p.w}、y 0〜${p.h}。上の端の y 6〜18 に文鎮がある。${n}文字。先に、一文字ごとの置き場所と大きさを決める。そろえても、わざと崩してもよい。`,
        name_area: `名前は、最後に小筆で、紙の左側（x ${Math.round(p.w * .05)}〜${Math.round(p.w * .15)}、y ${Math.round(p.h * .5)}〜${Math.round(p.h * .95)}）に小さく縦に書く。1文字は 12〜20mm 四方、筆圧は 0.05〜0.3 がよい。その場所は空けておく。`,
        next: 'view_url を頼んだ人に渡してから、dip で墨をつけてください。'
      });
    },
    async dip(a) {
      const r = await this.load(a, true),
        o = {
          op: 'dip',
          brush: pick(a.brush, BRUSHES, 'brush'),
          depth: num(a.depth, .05, 1, 'depth'),
          seconds: num(a.seconds, .1, 5, 'seconds'),
          wipe: num(a.wipe, 0, 1, 'wipe'),
          density: a.density === undefined ? 1 : num(a.density, 0, 1, 'density')
        };
      if (a.tip_density !== undefined) o.tip_density = num(a.tip_density, 0, 1, 'tip_density');
      o.amount = Math.round(soak(r.brush === o.brush ? r.ink || 0 : 0, o.depth, o.seconds, o.wipe) * 1000) / 1000;
      if (a.signature) r.signature = str(a.signature, 10, 'signature');
      const guide = o.brush === 'small' && r.signature ? nameGuide(r.signature, PAPERS[r.paper]) : null;
      r.brush = o.brush;
      r.ink = o.amount;
      r.drip = o.amount > .92;
      r.ops.push(o);
      r.last = this.now();
      await this.store.put(r);
      return out({
        ...state(r),
        note: r.drip ? '墨がしたたるほどです。このまま書くと、途中でしずくが落ちます。避けたいなら、もう一度 dip で wipe を大きくしてください。' : undefined,
        ...(guide ? {
          name_guide: guide,
          name_how: '名前を書くときの骨組みです。strokes の1つが、stroke 1回分です。点は [右へmm, 下へmm]。名前は小さくて崩れやすいので、点の順番と位置は、ほぼこのとおりに、全部の画を書いてください。筆圧は 0.06〜0.25 の間で、入りを強く、払いは抜く、など、あなたらしく変えてかまいません。strokes のない文字は、同じ並びに自分で書いてください。'
        } : o.brush === 'small' ? {
          name_how: 'これから名前を書くなら、signature に書く名前を入れて、もう一度 dip してください。名前の骨組みが返ります。'
        } : {})
      });
    },
    async dry(a) {
      const r = await this.load(a, true);
      if (kindOf(r) !== 'picture') throw new Bad('dry は、絵のときだけ使えます');
      r.ops.push({
        op: 'dry'
      });
      r.last = this.now();
      await this.store.put(r);
      return out(state(r));
    },
    async stroke(a) {
      const r = await this.load(a, true),
        p = PAPERS[r.paper];
      if (!Array.isArray(a.points) || !a.points.length || a.points.length > MAX_POINTS) throw new Bad(`points は 1〜${MAX_POINTS} 個です`);
      const T0 = a.tilt === undefined ? 0 : num(a.tilt, 0, 1, 'tilt'),
        A0 = a.tilt_dir === undefined ? 45 : num(a.tilt_dir, -360, 360, 'tilt_dir');
      const pts = a.points.map((q, i) => {
        const n = k => `points[${i}].${k}`,
          v = [r1(num(q?.x, -30, p.w + 30, n('x'))), r1(num(q?.y, -30, p.h + 30, n('y'))), Math.round(num(q?.pressure, 0, 1, n('pressure')) * 1000) / 1000, q.speed ? num(q.speed, 10, 800, n('speed')) : 0, q.hold ? r2(num(q.hold, 0, 2, n('hold'))) : 0, q.tilt === undefined ? T0 : r2(num(q.tilt, 0, 1, n('tilt'))), q.tilt_dir === undefined ? A0 : Math.round(num(q.tilt_dir, -360, 360, n('tilt_dir')))];
        if (!v[5]) v.length = v[3] || v[4] ? 5 : 3;
        return v;
      });
      let L = 0,
        sp = 0;
      for (let i = 1; i < pts.length; i++) {
        const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        L += d;
        sp += d * (pts[i][2] + pts[i - 1][2]) / 2;
      }
      const speed = num(a.speed, 10, 800, 'speed');
      let sec = 0;
      pts.forEach((q, i) => {
        sec += q[4] || 0;
        if (i) sec += 2 * Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]) / ((q[3] || speed) + (pts[i - 1][3] || speed));
      });
      if (L > 2000 || sec > 20) throw new Bad('一画が長すぎます。2000mm まで、20秒までです');
      if (!r.brush) throw new Bad('筆に墨がついていません。先に dip してください');
      const o = {
          op: 'stroke',
          speed,
          points: pts
        },
        th = str(a.thought, 60, 'thought', false),
        x = {};
      if (th) o.thought = th;
      if (r.drip) {
        const t = .35 + (r.seed * 37 + r.ops.length * 53) % 40 / 100;
        o.drop = [r1(p.w + 20 + (pts[0][0] - p.w - 20) * t), r1(p.h * .75 + (pts[0][1] - p.h * .75) * t)];
        r.drip = false;
        x.dropped_at = {
          x: o.drop[0],
          y: o.drop[1]
        };
      }
      const w = pts.map(v => half(r.brush, v[2])),
        z = pts.map(v => reach(r.brush, v)),
        B = {
          x0: 1e9,
          y0: 1e9,
          x1: -1e9,
          y1: -1e9
        };
      pts.forEach((v, i) => {
        B.x0 = Math.min(B.x0, r1(v[0] - z[i]));
        B.y0 = Math.min(B.y0, r1(v[1] - z[i]));
        B.x1 = Math.max(B.x1, r1(v[0] + z[i]));
        B.y1 = Math.max(B.y1, r1(v[1] + z[i]));
      });
      const b = r.brush,
        q = pts.map(v => v[2]);
      r.ink = inkAfter(r.ink, r.brush, L, L ? sp / L : pts[0][2], L ? Math.max(10, L / sec) : speed);
      r.ops.push(o);
      r.last = this.now();
      await this.store.put(r);
      return out({
        stroke: r.ops.filter(q => q.op === 'stroke').length,
        covers: B,
        width_mm: {
          min: r1(2 * Math.min(...w)),
          max: r1(2 * Math.max(...w))
        },
        ...x,
        ...state(r),
        ...(b !== 'small' && L > 40 && Math.max(...q) - Math.min(...q) < .08 ? {
          note: 'この画は、始めから終わりまで筆圧がほとんど同じです。わざとでなければ、次からは一画の中で強弱をつけてください。'
        } : {})
      });
    },
    async look(a) {
      const r = await this.load(a);
      let b = 'medium';
      const strokes = [];
      for (const o of r.ops) {
        if (o.op === 'dip') {
          b = o.brush;
          continue;
        }
        if (o.op === 'dry') continue;
        const v = o.points,
          m = half(b, Math.max(...v.map(q => q[2])));
        strokes.push({
          x0: r1(Math.min(...v.map(q => q[0])) - m),
          y0: r1(Math.min(...v.map(q => q[1])) - m),
          x1: r1(Math.max(...v.map(q => q[0])) + m),
          y1: r1(Math.max(...v.map(q => q[1])) + m)
        });
      }
      const shape = advise(r);
      const o = out({
        words: r.words,
        image_url: `${this.base}/r/${r.id}.png`,
        strokes,
        ...state(r),
        ...(shape ? { shape } : {})
      });
      o.content.push({
        type: 'image',
        mimeType: 'image/png',
        data: b64(await png(r, LOOK))
      });
      return o;
    },
    async finish(a) {
      const r = await this.load(a, true, true);
      if (!r.ops.some(o => o.op === 'stroke')) throw new Bad('まだ何も書いていません');
      if (a.without_name !== true && r.ops.length < MAX_OPS[kindOf(r)] - 2 && !signed(r)) throw new Bad('名前が、まだ書かれていません。小筆（small）を、signature に名前を入れて dip し、返ってきた name_guide に沿って、紙の左側に自分の名前を小さく縦に書いてから、もう一度 finish してください。頼んだ人に名前はいらないと言われているときは、without_name を true にしてください。');
      const comment = str(a.comment, 200, 'comment'),
        shape = r.told && a.keep_shape === true || r.told >= 2 ? null : advise(r, true);
      if (shape) { // 形が大きく離れているときは、骨組みを渡して書き直してもらう。止まり続けないよう、1枚につき2度まで
        r.told = (r.told || 0) + 1;
        await this.store.put(r);
        throw new Bad('まだ仕上げていません。次にすることは、finish ではなく begin です。' + JSON.stringify(shape) + ' 頼んだ人が草書などの崩した字を望んでいるか、あなたがわざとこの形にしたときだけ、keep_shape を true にして finish してください。うまく書けなかっただけなら、書き直してください。');
      }
      r.comment = comment;
      r.done = this.now();
      r.last = this.now();
      await this.store.put(r);
      const o = out({
        view_url: `${this.base}/w?id=${r.id}`,
        next: '1. この言葉（画題）を選んだ理由を、頼んだ人に話す。2. 待たせずにすぐ、view_url と保存のしかたを伝える（ページを開いて「最後まで飛ばす」を押すと「画像を保存」「動画を保存」が出る。作品は1時間後に消える）。3. 保存したファイルをこのチャットに付けて渡せるときだけ、そのあと自分でも保存して渡す。あなたが操作するブラウザは、ふつう頼んだ人の端末とは別なので、そこで保存しても届かない。チャットに付けられなければ、保存した、端末にある、とは言わない。look の低画質の絵は、代わりに渡さない。チャットの中に書く様子の画面が出ることもあるが、出ないこともある。'
      });
      o._meta = {
        'kakizome/record': b64(await zip(JSON.stringify(publicRecord(r))))
      };
      return o;
    }
  };
}
