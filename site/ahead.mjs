// 再生とは別に、仕上がりの絵を先に計算しておく（画面を止めないよう、別の流れで動かす）
import { Sim, points } from '/sim.mjs';
let S, k = 0;
onmessage = ({ data: rec }) => {
  S ||= new Sim({ paper: rec.paper, seed: rec.seed, wash: rec.kind === 'picture' });
  while (k < rec.ops.length) {
    const o = rec.ops[k++];
    if (o.op === 'dip') S.dip(o.amount, o.density, o.brush, o.tip_density);
    else if (o.op === 'dry') S.dry();
    else {
      if (o.drop) S.drop(...o.drop);
      S.stroke(points(o), o.speed);
      const n = Math.round(rec.wait * 60);
      for (let j = 0; j < n; j++) {
        S.ink_(1 / 60);
        if (j % 6 === 5 && S.calm((n - j - 1) / 60)) break;
      }
      S.rest();
    }
    postMessage({ part: k / rec.ops.length });
  }
  if (!rec.done) return;
  const rgba = new Uint8ClampedArray(S.n * 4);
  S.paint(rgba, S.W, 0, 0, S.W - 1, S.H - 1);
  postMessage({ part: 1, rgba }, [rgba.buffer]);
};
