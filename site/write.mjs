const $ = i => document.getElementById(i);
let sheet;
async function post(n, a) {
  const r = await fetch('/api/' + n, {
      method: 'POST',
      headers: {
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        ...a,
        sheet
      })
    }),
    j = await r.json();
  $('o').textContent = JSON.stringify(j, null, 1);
  return j.error ? null : j;
}
const on = (i, f) => {
  $(i).onsubmit = async e => {
    e.preventDefault();
    const b = $(i).querySelector('button');
    b.disabled = true;
    try {
      await f(Object.fromEntries(new FormData($(i))));
    } catch (x) {
      $('o').textContent = String(x.message);
    }
    b.disabled = false;
  };
};
// 読むことしかできない AI が、全部の画をまとめて書いた JSON を、順に送る
const show = t => {
  $('o').textContent = t;
};
on('p', async a => {
  const s = a.json,
    i = s.indexOf('{'),
    e = s.lastIndexOf('}');
  let j;
  try {
    j = JSON.parse(s.slice(i, e + 1));
  } catch {
    return show('JSON として読めませんでした。AI に「JSON だけを、もう一度書いて」と頼んでください。');
  }
  const steps = Array.isArray(j.steps) ? j.steps : [];
  if (!j.begin || !steps.length || steps.some(x => !Array.isArray(x) || !['dip', 'stroke', 'dry'].includes(x[0]))) return show('begin か steps がありません。AI に、もう一度書いてもらってください。');
  sheet = undefined;
  $('keep').hidden = $('pv').hidden = true;
  const b = await post('begin', j.begin);
  if (!b) return;
  sheet = b.sheet;
  for (let k = 0; k < steps.length; k++) {
    if (!(await post(steps[k][0], steps[k][1]))) return show(`${k + 1} 番目の ${steps[k][0]} で止まりました。\n${$('o').textContent}\nこの文を AI に見せて、直してもらってください。`);
    show(`${k + 1} / ${steps.length}`);
  }
  const last = async keep => {
    const f = await post('finish', {
      comment: j.finish?.comment || '書き終えました',
      without_name: true,
      ...(keep ? {
        keep_shape: true
      } : {})
    });
    $('keep').hidden = !!f;
    if (f) return done(f);
    show(`まだ仕上がっていません。書き直すなら、下の文をそのまま AI に見せて、JSON をもう一度書いてもらい、上に貼り直してください。\n\n${$('o').textContent}`);
  };
  $('kb').onclick = () => last(true);
  await last(j.finish?.keep_shape === true);
});
function done(f) {
  $('pv').hidden = false;
  $('pa').href = '/w?id=' + new URL(f.view_url).searchParams.get('id');
  $('pa').textContent = '書く様子を見る';
  show('書き上がりました。');
}
on('b', async a => {
  const j = await post('begin', a);
  if (j) {
    sheet = j.sheet;
    $('w').hidden = false;
    $('v').href = $('v').textContent = j.view_url;
  }
});
on('d', a => post('dip', {
  brush: a.brush,
  depth: +a.depth,
  seconds: +a.seconds,
  wipe: +a.wipe,
  density: +a.density,
  ...(a.tip_density ? {
    tip_density: +a.tip_density
  } : {})
}));
$('y').onclick = () => post('dry', {});
on('s', a => post('stroke', {
  speed: +a.speed,
  tilt: +a.tilt,
  tilt_dir: +a.tilt_dir,
  ...(a.thought ? {
    thought: a.thought
  } : {}),
  points: a.points.trim().split('\n').map(l => {
    const [x, y, pressure, speed, hold, tilt, tilt_dir] = l.trim().split(/[\s,]+/).map(Number);
    return {
      x,
      y,
      pressure,
      ...(speed ? {
        speed
      } : {}),
      ...(hold ? {
        hold
      } : {}),
      ...(tilt ? {
        tilt,
        tilt_dir: tilt_dir || 0
      } : {})
    };
  })
}));
on('f', a => post('finish', {
  comment: a.comment,
  without_name: !!a.without_name,
  keep_shape: !!a.keep_shape
}));
$('k').onclick = async () => {
  const j = await post('look', {});
  if (j) {
    $('pic').src = new URL(j.image_url).pathname + '?' + Date.now();
    $('pic').hidden = false;
  }
};
