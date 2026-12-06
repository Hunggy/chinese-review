/* tools/test_core.mjs —— js/core.js 單元測試（node tools/test_core.mjs）
 * 直接載入 data/dataset.js 與 js/core.js 到 vm 沙箱，不依賴瀏覽器。
 * 測試字串一律由資料本身推導，換教材後仍可跑。
 */
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

/* ---------- 載入 ---------- */
function load_core() {
  const ctx = { window: {}, console };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'data/dataset.js'), 'utf8'), ctx, { filename: 'data/dataset.js' });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/core.js'), 'utf8'), ctx, { filename: 'js/core.js' });
  return { C: ctx.window.CNCore, win: ctx.window };
}

const { C, win } = load_core();

/* ---------- 測試框架 ---------- */
let pass = 0;
const failures = [];
function ok(cond, msg) {
  if (cond) { pass += 1; return true; }
  failures.push(msg);
  console.log('  [FAIL] ' + msg);
  return false;
}
function eq(got, want, msg) {
  const same = JSON.stringify(got) === JSON.stringify(want);
  return ok(same, msg + '  (got ' + JSON.stringify(got) + ', want ' + JSON.stringify(want) + ')');
}
function section(name) { console.log('\n== ' + name); }

/* ---------- 測試資料 ---------- */
const HAN = '甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳';
function mk_item(i, type, unit) {
  const ch = HAN[i % HAN.length] + HAN[(i + 3) % HAN.length];
  if (type === 'cijie') {
    return {
      id: 'x' + i, type: 'cijie', unit,
      q_t: '題面【詞' + ch + '】，後句。', q_s: '题面【词' + ch + '】，后句。',
      w_t: '詞' + ch, w_s: '词' + ch,
      a_t: ['解釋' + ch], a_s: ['解释' + ch],
      k_t: ['關鍵' + ch], k_s: ['关键' + ch], note: ''
    };
  }
  if (type === 'mingju') {
    return {
      id: 'x' + i, type: 'mingju', unit,
      t: '上半' + ch + '，下半' + ch + '。', s: '上半' + ch + '，下半' + ch + '。',
      src_t: '出處' + ch, src_s: '出处' + ch, note: ''
    };
  }
  return {
    id: 'x' + i, type: 'changshi', unit,
    q_t: '問題' + ch, q_s: '问题' + ch,
    a_t: '答案' + ch, a_s: '答案' + ch, accept: ['答案' + ch], note: ''
  };
}
function mk_items(n, type, unitOf) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(mk_item(i, type, unitOf ? unitOf(i) : 'u1'));
  return out;
}
function with_dataset(ds, fn) {
  const old = win.CN_DATASET;
  win.CN_DATASET = ds;
  try { return fn(); } finally { win.CN_DATASET = old; C._reset_cache(); }
}

const items = C.items();
const mj = items.filter((it) => it.type === 'mingju');
const cj = items.filter((it) => it.type === 'cijie');
const cs = items.filter((it) => it.type === 'changshi');
ok(items.length > 0, '資料集非空（' + items.length + ' 題）');
ok(mj.length > 0 && cj.length > 0 && cs.length > 0, '三種題型都有資料');

/* ============================================================ */
section('1. 正規化 norm / norm_answer');
eq(C.norm('詩經，關雎。'), '诗经关雎', '去標點並逐字轉簡');
eq(C.norm('  詩 經  ABC  關雎  '), '诗经关雎', '去空白與英數');
eq(C.norm(''), '', '空字串安全');
eq(C.norm(null), '', 'null 安全');
eq(C.norm('，。！？；：'), '', '純標點為空');
eq(C.norm_answer('意思是文靜而美好'), '文静而美好', '去「意思是」前綴');
eq(C.norm_answer('文靜而美好之意'), '文静而美好', '去「之意」後綴');
eq(C.norm_answer('指的是《詩經》'), '诗经', '去「指的是」與書名號');
eq(C.norm_answer('春秋的意思'), '春秋', '去「的意思」後綴');
eq(C.to_simple('設定練習'), '设定练习', '介面文案可逐字轉簡');
eq(C.to_simple('abc，123'), 'abc，123', '非漢字原樣保留');

/* ============================================================ */
section('2. 名句切半與提示');
const sp = C.split_mingju('關關雎鳩，在河之洲；窈窕淑女，君子好逑。');
eq(sp.first, '關關雎鳩，', '以第一個標點切開前半（含標點）');
eq(sp.second, '在河之洲；窈窕淑女，君子好逑。', '後半');
eq(sp.degraded, false, '正常切半');
const sp2 = C.split_mingju('沒有標點');
eq(sp2.degraded, true, '無標點時退化切半');
ok(sp2.first.length > 0 && sp2.second.length > 0, '退化切半仍有兩段');
eq(C.count_han('非寧靜無以致遠。'), 7, '計算漢字數（標點不計）');

const mj0 = mk_item(0, 'mingju', 'u1');
const hs = C.mingju_pair(mj0, 'hs');
const sh = C.mingju_pair(mj0, 'sh');
const comma = mj0.t.indexOf('，');
eq(hs.prompt_t, mj0.t.slice(0, comma + 1), '給上默下：題面為前半');
eq(hs.answer_t, mj0.t.slice(comma + 1), '給上默下：答案為後半');
eq(sh.prompt_t, mj0.t.slice(comma + 1), '給下默上：題面為後半');
eq(sh.answer_t, mj0.t.slice(0, comma + 1), '給下默上：答案為前半');
ok(hs.ask.indexOf('下半') >= 0, '提示文案為默寫下半句');
ok(sh.ask.indexOf('上半') >= 0, '提示文案為默寫上半句');

/* 真實資料：每一句名句都能切半 */
let split_ok = true;
mj.forEach((it) => {
  const p = C.split_mingju(C.pair(it, 'src').t ? C.str_field(it, 't') : '');
  const q = C.mingju_pair(it, 'hs');
  if (!q.prompt_t || !q.answer_t) split_ok = false;
});
ok(split_ok, '所有名句都能切出題面與答案');

/* ============================================================ */
section('3. 判分：名句');
const mj_good = hs.answer_t;
const mj_clean = mj_good.replace(/[，。；：？！,.;:?!]/g, '');
eq(C.grade_text(mj0, mj_clean, { direction: 'hs' }).ok, true, '標點不影響判對');
eq(C.grade_text(mj0, '，' + mj_clean + '。', { direction: 'hs' }).ok, true, '多餘標點仍判對');
eq(C.grade_text(mj0, mj_clean + '字', { direction: 'hs' }).ok, false, '多寫字判錯');
eq(C.grade_text(mj0, hs.answer_t.slice(0, -1).slice(0, 2), { direction: 'hs' }).ok, false, '只寫一部分判錯');
eq(C.grade_text(mj0, sh.answer_t.replace(/[，。]/g, ''), { direction: 'sh' }).ok, true, '給下默上判對');
eq(C.grade_text(mj0, mj_clean, { direction: 'sh' }).ok, false, '方向相反時判錯');
eq(C.grade_text(mj0, '   ', { direction: 'hs' }).ok, false, '空白不判對');
eq(C.grade_text(mj0, '', { direction: 'hs' }).empty, true, '空答案標記 empty');

/* ============================================================ */
section('4. 判分：繁簡互通');
const mj_real = mj[0];
const real_t = C.mingju_pair(mj_real, 'hs').answer_t;
const real_s = C.mingju_pair(mj_real, 'hs').answer_s;
eq(C.grade_text(mj_real, real_t, { direction: 'hs' }).ok, true, '繁體答案判對');
eq(C.grade_text(mj_real, real_s, { direction: 'hs' }).ok, true, '簡體答案判對');
eq(C.norm(real_t), C.norm(real_s), '同一句的繁簡正規化後相等');
eq(C.norm(C.str_field(mj_real, 't')), C.norm(C.str_field(mj_real, 's')), '全句繁簡正規化後相等');

/* ============================================================ */
section('5. 判分：詞解（標準答案／關鍵詞／外殼）');
const cj0 = cj[0];
const cd0 = C.cijie_data(cj0);
const k0 = cd0.k.t[0] || '';
eq(C.grade_text(cj0, cd0.a.t[0], {}).ok, true, '標準答案判對');
eq(C.grade_text(cj0, cd0.a.s[0] || cd0.a.t[0], {}).ok, true, '簡體標準答案判對');
eq(C.grade_text(cj0, '指的是' + cd0.a.t[0], {}).ok, true, '含口語外殼判對');
if (k0) {
  eq(C.grade_text(cj0, '這裡說的是' + k0 + '的樣子', {}).ok, true, '包含關鍵詞判對（' + k0 + '）');
  eq(C.grade_text(cj0, k0, {}).ok, true, '關鍵詞本身判對');
}
eq(C.grade_text(cj0, '皇帝陛下駕到', {}).ok, false, '無關答案判錯');
let cj_all_ok = true;
cj.forEach((it) => {
  const d = C.cijie_data(it);
  if (!d.a.t.length) cj_all_ok = false;
  else if (!C.grade_text(it, d.a.t[0], {}).ok) cj_all_ok = false;
});
ok(cj_all_ok, '所有詞解的標準答案都能判對（' + cj.length + ' 題）');

/* 回歸：單字關鍵詞不得讓「相反答案」過關（P1：是／不是、少／不少）
 * 例：答案「是」，輸入「不是」必須判錯；照抄標準答案仍判對
 */
const ds_neg = {
  meta: { title: 't' },
  units: [{ id: 'A', name: 'A' }],
  items: [
    {
      id: 'neg-yes', type: 'cijie', unit: 'A',
      q_t: '題面【是】', q_s: '题面【是】', w_t: '是', w_s: '是',
      a_t: ['是'], a_s: ['是'], k_t: ['是'], k_s: ['是'], note: ''
    },
    {
      id: 'neg-shao', type: 'cijie', unit: 'A',
      q_t: '題面【少】', q_s: '题面【少】', w_t: '少', w_s: '少',
      a_t: ['少'], a_s: ['少'], k_t: ['少'], k_s: ['少'], note: ''
    }
  ],
  t2s: {}
};
with_dataset(ds_neg, () => {
  const neg_yes = C.items().find((it) => it.id === 'neg-yes');
  const neg_shao = C.items().find((it) => it.id === 'neg-shao');
  ok(C.cs_keywords(C.cijie_data(neg_yes)).every((k) => k.length >= 2), '關鍵詞只收長度 ≥ 2 的詞');
  eq(C.grade_text(neg_yes, '是', {}).ok, true, '答案「是」照抄判對');
  eq(C.grade_text(neg_yes, '不是', {}).ok, false, '答案「是」不得因「不是」判對');
  eq(C.grade_text(neg_shao, '少', {}).ok, true, '答案「少」照抄判對');
  eq(C.grade_text(neg_shao, '不少', {}).ok, false, '答案「少」不得因「不少」判對');
});

/* 詞解 accept：多個可接受答案（如通假字「通「已」，停止」拆開寫也算對） */
const ds_cj_accept = {
  meta: { title: 't' },
  units: [{ id: 'A', name: 'A' }],
  items: [
    {
      id: 'cj-acc-1', type: 'cijie', unit: 'A',
      q_t: '題面【已】', q_s: '题面【已】', w_t: '已', w_s: '已',
      a_t: ['停止'], a_s: ['停止'], k_t: ['停止'], k_s: ['停止'],
      accept: ['已', '已停止'], note: ''
    },
    {
      id: 'cj-acc-2', type: 'cijie', unit: 'A',
      q_t: '題面【少】', q_s: '题面【少】', w_t: '少', w_s: '少',
      a_t: ['停止'], a_s: ['停止'], k_t: ['停止'], k_s: ['停止'], note: ''
    }
  ],
  t2s: {}
};
with_dataset(ds_cj_accept, () => {
  const acc1 = C.items().find((it) => it.id === 'cj-acc-1');
  const acc2 = C.items().find((it) => it.id === 'cj-acc-2');
  eq(C.grade_text(acc1, '已', {}).ok, true, '詞解 accept「已」判對');
  eq(C.grade_text(acc1, '停止', {}).ok, true, '詞解標準答案「停止」仍判對');
  eq(C.grade_text(acc1, '已停止', {}).ok, true, '詞解 accept「已停止」判對');
  eq(C.grade_text(acc1, '開始', {}).ok, false, '詞解無關答案判錯');
  eq(C.grade_text(acc2, '停止', {}).ok, true, '沒有 accept 的詞解照抄答案仍判對');
  eq(C.grade_text(acc2, '已', {}).ok, false, '沒有 accept 的詞解不吃其他答案');
});

/* 詞解 note：自動提示與 CSV note 並存（mock 資料驗證） */
const ds_cj_note = {
  meta: { title: 't' },
  units: [{ id: 'A', name: 'A' }],
  items: [
    {
      id: 'cj-note-1', type: 'cijie', unit: 'A',
      q_t: '解釋「蚤」', q_s: '解释「蚤」', w_t: '蚤', w_s: '蚤',
      a_t: ['通「早」'], a_s: ['通「早」'], k_t: ['通「早」'], k_s: ['通「早」'],
      note: '例句從缺，題面改為「解釋「詞」」；通「早」，早晨',
      note_s: '例句从缺，题面改为「解释「词」」；通「早」，早晨'
    }
  ],
  t2s: {}
};
with_dataset(ds_cj_note, () => {
  const it = C.item('cj-note-1');
  ok(!!(it && it.note), '有 note 的詞解題：C.item(id).note 有值');
  ok(it.note.indexOf('例句從缺') >= 0, '詞解 note 保留程式自動提示（例句從缺）');
  ok(it.note.indexOf('通「早」，早晨') >= 0, '詞解 note 同時含 CSV 補充說明（今義／通假）');
  ok(!!it.note_s, '詞解 note_s 可讀');
  eq(C.detail(it).note, it.note, '詞解 detail 可讀合併後的 note');
  eq(C.grade_text(it, '通「早」', {}).ok, true, 'note 不影響詞解判分');
});

/* ============================================================ */
section('6. 判分：常識（accept／書名號）');
const cs0 = cs[0];
const csd = C.changshi_data(cs0);
eq(C.grade_text(cs0, csd.a.t, {}).ok, true, '標準答案判對');
eq(C.grade_text(cs0, csd.a.s, {}).ok, true, '簡體答案判對');
if (csd.accept.length) {
  eq(C.grade_text(cs0, csd.accept[0], {}).ok, true, 'accept 判對');
  eq(C.grade_text(cs0, '《' + csd.accept[0] + '》', {}).ok, true, '帶書名號判對');
  eq(C.grade_text(cs0, '「是' + csd.accept[0] + '」', {}).ok, true, '含引號與前綴仍判對');
}
eq(C.grade_text(cs0, '這答案一定不對', {}).ok, false, '錯誤答案判錯');
let cs_all_ok = true;
cs.forEach((it) => {
  const d = C.changshi_data(it);
  if (!C.grade_text(it, d.a.t, {}).ok) cs_all_ok = false;
});
ok(cs_all_ok, '所有常識題的標準答案都能判對（' + cs.length + ' 題）');

/* ============================================================ */
section('7. 選擇題選項生成');
const ds_mc = {
  meta: { title: 't' },
  units: [{ id: 'A', name: 'A' }, { id: 'B', name: 'B' }],
  items: mk_items(12, 'changshi', (i) => (i < 6 ? 'A' : 'B')),
  t2s: {}
};
with_dataset(ds_mc, () => {
  const target = C.items()[0];
  const built = C.build_options(target, C.items(), { seed: 7 });
  eq(built.options.length, 4, '產生 4 個選項');
  eq(C.uniq(built.options.map((o) => C.norm(o.t))).length, 4, '選項互不重複');
  eq(C.norm(built.options[built.correct_index].t), C.norm(C.answer_variants(target).t), '正確項索引正確');
  eq(built.options.filter((o) => C.norm(o.t) === C.norm(C.answer_variants(target).t)).length, 1, '正確答案只出現一次');

  const unit_of_norm = {};
  C.items().forEach((it) => { unit_of_norm[C.norm(C.answer_variants(it).t)] = it.unit; });
  const distractors = built.options.filter((_, i) => i !== built.correct_index);
  eq(distractors.map((o) => unit_of_norm[C.norm(o.t)]), ['A', 'A', 'A'], '同 unit 優先取干擾項');

  const tiny = C.build_options(target, [target, C.items()[6]], { seed: 3 });
  ok(tiny.options.length >= 2 && tiny.options.length < 4, '題庫不足時仍給出可行選項（' + tiny.options.length + ' 個）');
  eq(C.norm(tiny.options[tiny.correct_index].t), C.norm(C.answer_variants(target).t), '小題庫的正確項仍正確');

  const cross = C.build_options(target, [target, C.items()[4], C.items()[8]], { seed: 3 });
  ok(cross.options.length >= 2, '同題型優先，不足時才跨題型（' + cross.options.length + ' 個）');

  /* 迴歸：詞解多義項（如「介詞，對、向」）在選擇題中合併成一個正確項，
     其他義項不得再當干擾項（否則選「向」會被誤判錯） */
  const multi = {
    id: 'multi-cj', type: 'cijie', unit: 'A', group: '',
    w_t: '為', w_s: '为', q_t: '如姬【為】公子泣', q_s: '如姬【为】公子泣',
    a_t: ['介詞', '對', '向'], a_s: ['介词', '对', '向'],
    k_t: ['介詞', '對', '向'], k_s: ['介词', '对', '向'], note: ''
  };
  const mo = C.build_options(multi, [multi].concat(C.items()), { seed: 3 });
  eq(C.norm(mo.correct.t), C.norm('介詞；對；向'), '多義項合併成一個正確項');
  eq(mo.options.map((o) => C.norm(o.t)).filter((n) => n === C.norm('向')).length, 0,
    '同題其他義項不當干擾項');
  ok(C.grade_text(multi, '向').ok, '多義項任一義項（向）判對');
});

['mingju', 'cijie', 'changshi'].forEach((type) => {
  const pool = items.filter((it) => it.type === type);
  if (!pool.length) return;
  const target = pool[0];
  const built = C.build_options(target, items, { direction: 'hs', seed: 11 });
  const want = Math.min(4, C.uniq(pool.concat(items).map((it) => C.norm(C.answer_variants(it, 'hs').t))).filter(Boolean).length);
  ok(built.options.length >= Math.min(4, want), type + ' 選擇題選項數量足夠（' + built.options.length + '）');
  eq(C.norm(built.options[built.correct_index].t), C.norm(C.answer_variants(target, 'hs').t), type + ' 正確項索引正確');
  eq(C.uniq(built.options.map((o) => C.norm(o.t))).length, built.options.length, type + ' 選項不重複');
});
/* 迴歸：direction='author' 只影響名句，不得把非名句題型的干擾項全換成名句作者出處 */
['cijie', 'changshi'].forEach((type) => {
  const pool = items.filter((it) => it.type === type);
  if (!pool.length) return;
  const target = pool[0];
  const built = C.build_options(target, items, { direction: 'author', seed: 5 });
  const own = new Set(pool.map((it) => C.norm(C.answer_variants(it).t)).filter(Boolean));
  eq(
    built.options.map((o) => C.norm(o.t)).filter((n) => !own.has(n)),
    [],
    type + '（author 模式）干擾項仍取自同題型答案'
  );
});
eq(C.option_key(0) + C.option_key(3), 'AD', '選項鍵 A/B/C/D');

/* ============================================================
 * 7b. 選擇題干擾項同類（group + 答案形態）
 * ============================================================ */
section('7b. 選擇題干擾項同類');

/* 答案形態的基本分類 */
eq(C.answer_shape('二十六卷'), 'num:卷', '數量＋量詞 → num:卷');
eq(C.answer_shape('三十三篇'), 'num:篇', '數量＋量詞 → num:篇');
eq(C.answer_shape('三百零五首'), 'num:首', '數量＋量詞 → num:首');
eq(C.answer_shape('一百六十篇'), 'num:篇', '數量＋量詞 → num:篇');
eq(C.answer_shape('三十六計'), 'num:*', '有數字但量詞不同 → num:*');
eq(C.answer_shape('《詩經》'), 'book', '含書名號 → book');
eq(C.answer_shape('韓國人'), 'person', '結尾「人」→ person');
eq(C.answer_shape('儒家'), 'school', '結尾「家」→ school');
eq(C.answer_shape('科舉制'), 'system', '結尾「制」→ system');
eq(C.answer_shape('重陽節'), 'festival', '結尾「節」→ festival');
eq(C.answer_shape('顯學'), 'text:2', '其餘依長度分桶（≤2 字）→ text:2');
eq(C.answer_shape('顯學著作'), 'text:3', '其餘依長度分桶（3–5 字）→ text:3');
eq(C.answer_shape('顯學著作流派研究'), 'text:6', '其餘依長度分桶（≥6 字）→ text:6');
eq(C.item_group({}), '', '沒有 group 時安全回傳空字串');
eq(C.item_group({ group: ' 數量 ' }), '數量', 'group 取 trim 後的值');

function mk_cs(id, unit, q, a, group) {
  const it = {
    id: id, type: 'changshi', unit: unit,
    q_t: q, q_s: q, a_t: a, a_s: a, accept: [a], note: ''
  };
  if (group !== undefined) it.group = group;
  return it;
}

/* 假資料集：12 題 changshi，5 題 group='數量'（跨 unit），其餘不同群組 */
const ds_group = {
  meta: { title: 't' },
  units: [{ id: 'A', name: 'A' }, { id: 'B', name: 'B' }, { id: 'C', name: 'C' }],
  items: [
    mk_cs('n-0', 'A', '《呂氏春秋》共多少卷？', '二十六卷', '數量'),
    mk_cs('n-1', 'A', '《論語》共多少篇？', '三十三篇', '數量'),
    mk_cs('n-2', 'B', '《道德經》共多少章？', '八十一章', '數量'),
    mk_cs('n-3', 'B', '孔門弟子共多少人？', '七十二人', '數量'),
    mk_cs('n-4', 'C', '《詩經》共多少首？', '三百零五首', '數量'),
    mk_cs('n-5', 'C', '《史記》共多少卷？', '四十六卷', '數量'),
    mk_cs('o-0', 'A', '荀子是哪國人？', '韓國人'),
    mk_cs('o-1', 'A', '《漢書》屬於何種學問？', '顯學'),
    mk_cs('o-2', 'B', '建安文學代表體裁？', '文學'),
    mk_cs('o-3', 'B', '孔子屬於哪一家？', '儒家'),
    mk_cs('o-4', 'C', '漢代文體代表？', '駢文'),
    mk_cs('o-5', 'C', '元曲代表形式？', '雜劇')
  ],
  t2s: {}
};

with_dataset(ds_group, () => {
  const all = C.items();
  const target = all.find((it) => it.id === 'n-0');
  const built = C.build_options(target, all, { seed: 21 });
  eq(built.options.length, 4, '同類干擾項：仍有 4 個選項');
  const distractors = built.options.filter((_, i) => i !== built.correct_index);
  const dtexts = distractors.map((o) => o.t);

  /* 1. 三個干擾項的答案形態都是數量（num:*） */
  ok(distractors.every((o) => /^num:/.test(C.answer_shape(o.t))),
    '干擾項的答案形態都是數量（num:…）：' + dtexts.map((t) => C.answer_shape(t)).join(','));
  ok(!dtexts.some((t) => C.answer_shape(t) === 'person' || C.answer_shape(t) === 'text:2'),
    '干擾項不會是「韓國人／顯學」這類不相干的答案');

  /* 2. 同 group 優先：干擾項全部來自 group='數量' */
  const group_answers = new Set(all.filter((it) => it.group === '數量').map((it) => it.a_t));
  ok(dtexts.every((t) => group_answers.has(t)),
    '干擾項全部來自 group「數量」：' + dtexts.join('、'));
  ok(dtexts.indexOf('四十六卷') >= 0,
    '同 group 內形態完全相同者優先被選（num:卷 → 四十六卷）：' + dtexts.join('、'));
});

/* 3. group 不足 3 個成員 → 退回下一層，仍可作答且不會少於 2 個選項 */
const ds_small_group = {
  meta: { title: 't' },
  units: [{ id: 'A', name: 'A' }, { id: 'B', name: 'B' }],
  items: [
    mk_cs('s-0', 'A', '小群題一', '甲組答案', '小群'),
    mk_cs('s-1', 'B', '小群題二', '乙組答案', '小群'),
    mk_cs('s-2', 'A', '大群題一', '丙組答案', '大群'),
    mk_cs('s-3', 'A', '大群題二', '丁組答案', '大群'),
    mk_cs('s-4', 'B', '大群題三', '戊組答案', '大群'),
    mk_cs('s-5', 'B', '無群組題', '己組答案')
  ],
  t2s: {}
};
with_dataset(ds_small_group, () => {
  const all = C.items();
  const target = all.find((it) => it.id === 's-0');
  let built = null, threw = null;
  try { built = C.build_options(target, all, { seed: 33 }); } catch (e) { threw = e; }
  ok(!threw, 'group 成員不足時不拋錯');
  ok(built && built.options.length >= 2, 'group 成員不足時仍有至少 2 個選項（' + (built ? built.options.length : 0) + '）');
  if (built) {
    const ds = built.options.filter((_, i) => i !== built.correct_index).map((o) => o.t);
    ok(ds.indexOf('乙組答案') >= 0, '同 group 的另一題仍會被優先採用');
    ok(ds.some((t) => ['丙組答案', '丁組答案', '戊組答案', '己組答案'].indexOf(t) >= 0),
      'group 不足 3 個成員時退回下一層抽取：' + ds.join('、'));
    eq(C.norm(built.options[built.correct_index].t), C.norm(target.a_t), '退回下一層時正確項仍正確');
  }
});

/* 4. 名句 author 模式：仍有 4 個「作者《出處》」選項 */
const named_mj = mj.find((it) => it.author_t && !C.is_anon_text(it.author_t));
if (named_mj) {
  const ao = C.build_options(named_mj, mj, { direction: 'author', seed: 13 });
  eq(ao.options.length, 4, '名句 author 模式仍有 4 個選項');
  ok(ao.options.every((o) => o.t.indexOf('《') >= 0), '名句 author 模式每個選項都是「作者《出處》」');
  eq(new Set(ao.options.map((o) => C.norm(o.t))).size, 4, '名句 author 模式選項不重複');
} else {
  ok(true, '名句 author 模式：題庫無具名作者，略過');
}

/* 沒有 group 欄位的資料（舊資料）也照常產生 4 個選項 */
with_dataset({ meta: { title: 't' }, units: [{ id: 'A', name: 'A' }], items: mk_items(8, 'changshi'), t2s: {} }, () => {
  const all = C.items();
  const b = C.build_options(all[0], all, { seed: 4 });
  eq(b.options.length, 4, '沒有 group 欄位時仍有 4 個選項');
});

/* ============================================================ */
section('8. 隊列：錯題 5/10/20 重現');
const items25 = mk_items(25, 'changshi', () => 'u1');
const s25 = C.create_session({ items: items25, mode: 'practice', order: 'original', seed: 1 });
eq(s25.total, 25, '初始總題數');
eq(C.session_current(s25).id, 'x0', '第一題為 x0');
eq(C.session_answer(s25, false, { user: 'x' }).entry.id, 'x0', '先答錯第一題');
eq(s25.pending.findIndex((p) => p.id === 'x0'), 4, '第 1 次答錯：5 題後重現（索引 4）');
eq(s25.total, 26, '重現題計入總題數');
eq(s25.completed, 1, '完成題數 1');
for (let i = 0; i < 4; i++) C.session_answer(s25, true, {});
eq(C.session_current_entry(s25).id, 'x0', '第 5 題重現同一題');
C.session_answer(s25, false, { user: 'y' });
eq(s25.pending.findIndex((p) => p.id === 'x0'), 9, '第 2 次答錯：10 題後重現（索引 9）');
for (let i = 0; i < 9; i++) C.session_answer(s25, true, {});
C.session_answer(s25, false, { user: 'z' });
eq(s25.pending.findIndex((p) => p.id === 'x0'), 19, '第 3 次答錯：20 題後重現（索引 19）');
eq(C.wrong_offset(1) + '/' + C.wrong_offset(2) + '/' + C.wrong_offset(3) + '/' + C.wrong_offset(9), '5/10/20/20', '錯誤次數 → 間隔 5/10/20');
ok(s25.total === 25 + 3 + 13, '每次重現（3 次錯題＋13 次鞏固）都加進總題數（' + s25.total + '）');

/* ============================================================ */
section('9. 隊列：答對 +15 鞏固（只一次）');
const s_one = C.create_session({ items: mk_items(1, 'changshi', () => 'u1'), mode: 'practice', order: 'original', seed: 2 });
eq(s_one.pending.length, 1, '單題隊列');
C.session_answer(s_one, true, {});
eq(s_one.pending.length, 1, '答對後插入鞏固題');
eq(s_one.pending[0].kind, 'consolidate', '插入的是鞏固題');
eq(s_one.total, 2, '鞏固題計入總題數');
C.session_answer(s_one, true, {});
eq(s_one.pending.length, 0, '鞏固一次後不再重現');
eq(s_one.history.length, 2, '兩次作答紀錄');
ok(s_one.finished, '隊列結束');
ok(C.session_state(s_one, 'x0').scheduled && C.session_state(s_one, 'x0').consolidated, '鞏固狀態已標記');

const s_two = C.create_session({ items: mk_items(1, 'changshi', () => 'u1'), mode: 'practice', order: 'original', seed: 2 });
C.session_answer(s_two, true, {});
C.session_answer(s_two, false, { user: '' });
eq(s_two.pending[0].id, 'x0', '鞏固時答錯仍會重現');
eq(C.session_state(s_two, 'x0').consolidated, true, '鞏固已用掉，不再安排');
C.session_answer(s_two, true, {});
eq(s_two.pending.length, 0, '之後答對不再插入鞏固');
eq(s_two.history.length, 3, '歷史 3 筆');

const s15 = C.create_session({ items: mk_items(30, 'changshi', () => 'u1'), mode: 'practice', order: 'original', seed: 5 });
C.session_answer(s15, true, {});
eq(s15.pending.findIndex((p) => p.id === 'x0'), 14, '答對後 +15 鞏固（索引 14）');
eq(s15.pending[14].kind, 'consolidate', '索引 14 的標記為 consolidate');

/* ============================================================ */
section('10. 隊列：速通 / 翻卡 / 進度 / 打亂');
const s_speed = C.create_session({ items: mk_items(5, 'changshi', () => 'u1'), mode: 'speed', order: 'original', seed: 1 });
for (let i = 0; i < 5; i++) C.session_answer(s_speed, i !== 2, { user: '' });
eq(s_speed.total, 5, '速通不重現，總題數不變');
eq(s_speed.pending.length, 0, '速通一次刷完');
const r_speed = C.session_result(s_speed);
eq(r_speed.total_items, 5, '結算題數');
eq(r_speed.correct_items, 4, '結算答對題數');
eq(r_speed.wrong_items, 1, '結算答錯題數');
eq(r_speed.wrong_ids, ['x2'], '結算錯題清單');
eq(r_speed.rate, 0.8, '結算正確率');
ok(C.format_duration(92000) === '1:32', '用時格式 m:ss');

const s_flash = C.create_session({ items: mk_items(3, 'cijie', () => 'u1'), mode: 'flash', order: 'original', seed: 1 });
C.session_answer(s_flash, false, { user: '' });
eq(s_flash.pending[s_flash.pending.length - 1].id, 'x0', '翻卡未記住：排到隊尾（不足 5 張）');
eq(s_flash.pending[0].id, 'x1', '未記住不影響下一張');
C.session_answer(s_flash, true, { user: '' });
eq(s_flash.pending[0].id, 'x2', '記住了則前進');
ok(C.session_state(s_flash, 'x0').forgotten === 1, '記錄未記住次數');

const s_flash5 = C.create_session({ items: mk_items(9, 'cijie', () => 'u1'), mode: 'flash', order: 'original', seed: 1 });
C.session_answer(s_flash5, false, { user: '' });
eq(s_flash5.pending.findIndex((p) => p.id === 'x0'), 4, '翻卡未記住：5 張後重現（索引 4）');

const s_prog = C.create_session({ items: mk_items(6, 'changshi', () => 'u1'), mode: 'practice', order: 'original', seed: 3 });
let last = -1, monotonic = true;
for (let i = 0; i < 12 && s_prog.pending.length; i++) {
  C.session_answer(s_prog, i % 3 !== 0, { user: '' });
  const pr = C.session_progress(s_prog);
  if (pr < last - 1e-9) monotonic = false;
  last = pr;
}
ok(monotonic, '進度不倒退');
ok(C.session_progress(s_prog) >= 0 && C.session_progress(s_prog) <= 1, '進度介於 0~1');
ok(s_prog.progress_max <= 1, '進度上限 1');

const s_shuf = C.create_session({ items: mk_items(8, 'changshi', () => 'u1'), mode: 'practice', order: 'original', seed: 9 });
C.session_answer(s_shuf, true, { user: '' });
const before_head = s_shuf.pending[0].id;
const before_ids = s_shuf.pending.map((p) => p.id).slice().sort().join(',');
C.session_reshuffle(s_shuf);
eq(s_shuf.pending[0].id, before_head, '重新打亂保留當前題');
eq(s_shuf.pending.map((p) => p.id).slice().sort().join(','), before_ids, '重新打亂不增減題目');

/* 真實資料：每題都能開出一輪 */
let real_ok = true;
['mingju', 'cijie', 'changshi', 'mixed'].forEach((m) => {
  const s = C.create_session({ module: m, mode: 'practice', order: 'original', seed: 1 });
  if (!s.total) real_ok = false;
  if (!C.session_current(s)) real_ok = false;
});
ok(real_ok, '四個模組都能建立非空隊列');
eq(C.units_for_module('mixed').length, C.dataset().units.length, '混合模組涵蓋所有單元');
ok(C.items_for('mingju', ['all']).every((it) => it.type === 'mingju'), '模組過濾題型正確');

/* ============================================================ */
section('11. 覆寫（算我對）');
const s_ov = C.create_session({ items: mk_items(4, 'changshi', () => 'u1'), mode: 'practice', order: 'original', seed: 4 });
const ov_out = C.session_answer(s_ov, false, { user: '錯' });
const before_ov = s_ov.pending.length;
const rec_ov = C.session_override(s_ov, ov_out.rec.seq);
eq(rec_ov.ok, true, '覆寫後紀錄為答對');
eq(rec_ov.overridden, true, '標記為覆寫');
ok(s_ov.pending.length < before_ov, '覆寫後移除該題的重現');
eq(C.session_result(s_ov).wrong_items, 0, '覆寫後結算無錯題');

/* 進度（P2）：答錯插入重現 → 覆寫 → 進度必須回到 100% 且本輪結束 */
const s_ov_prog = C.create_session({ items: mk_items(1, 'changshi', () => 'u1'), mode: 'practice', order: 'original', seed: 9 });
const prog_out = C.session_answer(s_ov_prog, false, { user: '錯' });
eq(s_ov_prog.total, 2, '答錯插入重現 → 總題數 2');
ok(C.session_progress(s_ov_prog) < 1, '答錯後進度未滿');
C.session_override(s_ov_prog, prog_out.rec.seq);
eq(s_ov_prog.total, s_ov_prog.completed, '覆寫後總題數扣回（= 完成數）');
eq(C.session_progress(s_ov_prog), 1, '覆寫後進度 100%');
eq(s_ov_prog.finished, true, '覆寫後本輪標記完成');

/* 持久統計（P1）：先答錯 → 覆寫 → wrong 回退、correct +1、待複習清掉 */
C._cache_store();
const ov_id = items[2].id;
C.record(ov_id, false);
eq(C.item_stats(ov_id).wrong, 1, '覆寫前持久統計 wrong=1');
const ov_correct_before = C.item_stats(ov_id).correct;
const ov_entry = C.record_override(ov_id);
eq(ov_entry.wrong, 0, '覆寫後 wrong 回退到 0');
eq(C.item_stats(ov_id).correct, ov_correct_before + 1, '覆寫後 correct +1');
eq(C.item_stats(ov_id).due, false, '覆寫後不再列入待複習');
eq(C.item_stats(ov_id).last_wrong, '', '錯題歸零後清掉 last_wrong');
ok(!C.all_stats().some((r) => r.id === ov_id && r.due), '錯題清單不再標記待複習');
eq(C.record_override(ov_id).wrong, 0, '重複覆寫不會讓 wrong 變負數');
eq(C.record_override(''), null, '無 id 回傳 null');
C.record(ov_id, false);
eq(C.item_stats(ov_id).wrong, 1, 'record() 行為不變：仍正常累加 wrong');
eq(C.record(ov_id, true, { override: true }).wrong, 0, 'record(..., {override:true}) 同樣回退舊錯誤');
C._cache_store();

/* ============================================================ */
section('12. 儲存：settings / 統計 / 匯出匯入 / 重設');
C._cache_store();
const id0 = items[0].id, id1 = items[1].id;
C.patch_settings({ script: 's', theme: 'dark', font: 'lg', order: 'original' });
eq(C.settings().script, 's', '偏好即時保存');
C.patch_settings({ script: 't', theme: 'light', font: 'md', order: 'shuffle' });
eq(C.settings().script, 't', '偏好可改回');
C.patch_settings({ mode: 'flash', question: 'mc', direction: 'sh', font: 'bogus', theme: 'x' });
eq(C.settings().font, 'md', '非法字號被忽略');
eq(C.settings().theme, 'light', '非法主題被忽略');
eq(C.settings().mode, 'flash', '模式保存');
eq(C.settings().threshold, undefined, '未知欄位不會被寫入');
C.set_units_setting('mingju', ['u1']);
eq(C.units_setting('mingju'), ['u1'], '單元範圍保存');
C.set_units_setting('mingju', []);
eq(C.units_setting('mingju'), ['all'], '空範圍回退為全部');

C.record(id0, false);
C.record(id0, false);
C.record(id0, true);
C.record(id1, true);
C.record(id1, true);
const st0 = C.item_stats(id0);
eq(st0.wrong, 2, '累計答錯次數');
eq(st0.correct, 1, '累計答對次數');
ok(st0.due, '答錯未滿兩次 → 待複習');
ok(C.item_stats(id1).mastered, '答對兩次 → 已掌握');
ok(!!st0.last_wrong, '記錄最後答錯時間');
eq(C.toggle_hard(id0).hard, true, '標記 hard');
eq(C.item_stats(id0).hard, true, 'hard 已保存');
eq(C.toggle_hard(id0).hard, false, '取消 hard');

/* 標記篩選（統計頁「wrong>0 或 hard」篩選的資料層依據）：
 * 沒答錯過的題（wrong=0）只靠 hard 也要能被篩出；取消後篩不出 */
eq(C.toggle_hard(id1).hard, true, '標記沒答錯過的題（wrong=0 只靠 hard）');
ok(C.all_stats().filter(function (r) { return r.wrong > 0 || r.hard; }).some(function (r) { return r.id === id1; }),
  '標記後能被「錯題或標記」篩出');
C.set_hard(id1, false);   /* 與統計頁 unmark 按鈕同一 API */
ok(!C.all_stats().filter(function (r) { return r.wrong > 0 || r.hard; }).some(function (r) { return r.id === id1; }),
  '取消標記後篩不出');

const sum = C.summary();
eq(sum.today_answered, 5, '今日已答統計');
eq(sum.today_correct, 3, '今日答對統計');
ok(sum.due >= 1, '待複習數');
ok(sum.mastered >= 1, '已掌握數');
const mod_sum = C.module_summary(items[0].type === 'mingju' ? 'mingju' : 'mixed');
ok(typeof mod_sum.count === 'number', '模組統計可用');

const all_rows = C.all_stats();
ok(all_rows.length >= 2, '錯題清單含已作答題目');
ok(all_rows[0].wrong >= all_rows[all_rows.length - 1].wrong, '錯題清單按答錯次數倒序');

const txt = C.export_text();
const obj = JSON.parse(txt);
eq(obj.v, 1, '匯出含版本');
eq(obj.app, 'cn_review', '匯出含標記');
ok(obj.items[id0].wrong === 2, '匯出含題目統計');
eq(C.import_text('not json').ok, false, '匯入非 JSON 失敗');
eq(C.import_text('{"v":1}').ok, false, '匯入缺少 items 失敗');
eq(C.import_text('[]').ok, false, '匯入陣列失敗');
const imported = C.import_text(JSON.stringify({ v: 1, items: { [id0]: { wrong: 7, correct: 3, hard: true }, 'no-such-id': { wrong: 1, correct: 0 } }, daily: {} }));
eq(imported.ok, true, '匯入合法檔成功');
eq(imported.count, 1, '忽略不存在的題目 id');
eq(C.item_stats(id0).wrong, 7, '匯入取較大值合併');
ok(C.item_stats(id0).hard, true, '匯入 hard');

ok(C.clear_wrong() >= 1, '清空錯題有作用');
eq(C.item_stats(id0).wrong, 0, '清空後答錯歸零');
eq(C.item_stats(id0).correct, 3, '清空後答對保留');
C.reset_all(false);
eq(C.item_stats(id0).wrong, 0, '重設後統計歸零');
eq(C.summary().attempts, 0, '重設後無作答紀錄');
eq(C.settings().script, 't', '重設後偏好回到預設');

/* ============================================================ */
section('13. 搜尋（繁簡皆可）');
const target_item = mj[0];
const s_t = C.str_field(target_item, 't');
const s_s = C.str_field(target_item, 's');
const frag_t = s_t.slice(0, 2);
const frag_s = C.to_simple(frag_t);
ok(C.search_items(frag_t, items).some((it) => it.id === target_item.id), '繁體片段可搜到（' + frag_t + '）');
ok(C.search_items(frag_s, items).some((it) => it.id === target_item.id), '簡體片段可搜到（' + frag_s + '）');
eq(C.search_items('', items).length, items.length, '空查詢回傳全部');
eq(C.search_items('zzz查無此物', items).length, 0, '無命中回傳空');
ok(C.search_items(C.pair(cj[0], 'w').t, items).some((it) => it.id === cj[0].id), '可用詞語搜到詞解');
ok(C.search_items(C.str_field(cs[0], 'q_t'), items).some((it) => it.id === cs[0].id), '可用問題搜到常識');
ok(C.search_items(C.pair(mj[0], 'src').t, items).some((it) => it.id === mj[0].id), '可用出處搜到名句');

/* ============================================================ */
section('14. 顯示輔助與防禦');
eq(C.dot_html({ q_t: '窈窕【淑女】，君子好逑。' }, false), '窈窕<em class="dot">淑女</em>，君子好逑。', '【】轉為加點標記且不顯示括號');
ok(C.dot_html({ q_t: '窈窕【淑女' }, false).indexOf('</em>') >= 0, '未閉合的【 也能收尾');
const real_dot = C.dot_html(cj[0], false);
ok(real_dot.indexOf('<em class="dot">') >= 0 && real_dot.indexOf('【') < 0, '真實詞解題面有加點且無括號');
eq(C.dot_html({ q_t: 'a<b>&"c"【d】' }, false), 'a&lt;b&gt;&amp;&quot;c&quot;<em class="dot">d</em>', '加點題面的文字部分會轉義（可安全注入 HTML）');
const dot_tags = real_dot.match(/<[^>]*>/g) || [];
ok(dot_tags.every((t) => t === '<em class="dot">' || t === '</em>'), '真實題面輸出的標籤只有 <em class="dot">／</em>');
const pt = C.prompt_text(mj_real, { direction: 'hs' });
ok(pt.hint.indexOf(String(C.count_han(C.mingju_pair(mj_real, 'hs').answer_t))) >= 0, '名句提示顯示需默寫字數');
ok(C.prompt_text(cj[0], {}).html.indexOf('dot') >= 0, '詞解提示使用加點題面');
eq(C.detail(mj_real).lines.length, 1, '名句詳解含全句');
ok(C.detail(cj[0]).lines.length >= 1, '詞解詳解含解釋');
eq(C.detail(cs[0]).lines[0], C.changshi_data(cs[0]).a.t, '常識詳解為答案');
ok(!!C.detail(mj_real, { simple: true }).lines[0], '簡體詳解可用');

/* 缺欄位／空資料不得拋錯 */
let threw = null;
try {
  C.grade_text(null, 'x', {});
  C.grade_text({}, 'x', {});
  C.grade_text({ type: 'mingju' }, 'x', {});
  C.grade_text({ type: 'cijie', q_t: '【】' }, 'x', {});
  C.grade_text({ type: 'changshi' }, 'x', {});
  C.prompt_text(null, {});
  C.detail(null, {});
  C.build_options({ id: 'z', type: 'changshi' }, [], {});
  C.create_session({ module: '不存在的模組', items: [] });
  C.import_text('{}');
  C.answer_variants(null);
  C.item_stats('no-such-id');
} catch (e) { threw = e; }
ok(!threw, '缺欄位／空資料不拋錯' + (threw ? '：' + threw.message : ''));

with_dataset({}, () => {
  eq(C.items().length, 0, '無資料時 items 為空');
  eq(C.summary().item_count, 0, '無資料時統計安全');
  eq(C.create_session({ module: 'mingju' }).total, 0, '無資料時隊列為空');
  ok(C.grade_text({ type: 'changshi', a_t: '甲' }, '甲', {}).ok, '缺 t2s 時仍可判分');
  eq(C.search_items('甲').length, 0, '無資料時搜尋安全');
});

/* ============================================================ */
section('15. 全量回歸：標準答案照抄必對、繁簡混寫必對');
function mix_script(a, b) {
  if (!a || !b || a.length !== b.length) return null;
  let out = '';
  for (let i = 0; i < a.length; i++) out += i % 2 === 0 ? a[i] : b[i];
  return out;
}
const regress_fail = [];
function check_copy(item, text, label, opts) {
  if (!text) return;
  const r = C.grade_text(item, text, opts || {});
  if (!r.ok) regress_fail.push(item.id + ' ' + label + '「' + text + '」→' + (r.reason || 'mismatch'));
}
function check_mixed(item, a, b, label, opts) {
  const mixed = mix_script(a, b);
  if (!mixed) return;
  const r = C.grade_text(item, mixed, opts || {});
  if (!r.ok) regress_fail.push(item.id + ' ' + label + '混寫「' + mixed + '」→' + (r.reason || 'mismatch'));
}

mj.forEach((it) => {
  ['hs', 'sh'].forEach((dir) => {
    const p = C.mingju_pair(it, dir);
    check_copy(it, p.answer_t, dir + ' 繁體', { direction: dir });
    check_copy(it, p.answer_s, dir + ' 簡體', { direction: dir });
    check_mixed(it, p.answer_t, p.answer_s, dir, { direction: dir });
  });
});
cj.forEach((it) => {
  const d = C.cijie_data(it);
  d.a.t.forEach((a, i) => {
    check_copy(it, a, '答案' + i);
    if (d.a.s[i]) check_copy(it, d.a.s[i], '簡體答案' + i);
    if (d.a.s[i]) check_mixed(it, a, d.a.s[i], '答案' + i);
  });
});
cs.forEach((it) => {
  const d = C.changshi_data(it);
  check_copy(it, d.a.t, '答案');
  check_copy(it, d.a.s, '簡體答案');
  check_mixed(it, d.a.t, d.a.s, '答案');
  d.accept.forEach((a) => check_copy(it, a, 'accept「' + a + '」'));
});
eq(regress_fail.slice(0, 12), [], '標準答案／繁簡混寫全部判對（共 ' + (mj.length * 2 + cj.length + cs.length) + ' 題）');

/* 標點、空白、口語外殼都不應影響標準答案 */
const shell_fail = [];
function check_shell(item, text, label, opts) {
  const r = C.grade_text(item, text, opts || {});
  if (!r.ok) shell_fail.push(item.id + ' ' + label);
}
mj.slice(0, 10).forEach((it) => {
  const p = C.mingju_pair(it, 'hs');
  check_shell(it, '  ' + p.answer_t + '  ', '空白包住', { direction: 'hs' });
  check_shell(it, '，' + p.answer_t.replace(/[。！？]/g, '') + '。', '多餘標點', { direction: 'hs' });
});
cj.slice(0, 20).forEach((it) => {
  const a = C.cijie_data(it).a.t[0];
  if (a) check_shell(it, '意思是' + a, '加「意思是」');
});
cs.slice(0, 10).forEach((it) => {
  const a = C.changshi_data(it).a.t;
  check_shell(it, '指的是' + a, '加「指的是」');
  check_shell(it, '《' + a.replace(/[《》]/g, '') + '》', '換成書名號');
});
eq(shell_fail, [], '標點／空白／口語外殼不影響判分');

/* 明顯錯的答案一定要判錯（避免過度寬鬆） */
const wrong_fail = [];
['皇帝陛下駕到', '天地玄黃宇宙洪荒'].forEach((bad) => {
  cj.forEach((it) => { if (C.grade_text(it, bad, {}).ok) wrong_fail.push(it.id + ' 誤判「' + bad + '」'); });
});
eq(wrong_fail.slice(0, 5), [], '無關答案不被誤判為對');

/* ============================================================ */
section('16. 資料相容性');
let dup = {}, dup_found = [];
items.forEach((it) => { if (dup[it.id]) dup_found.push(it.id); dup[it.id] = 1; });
eq(dup_found, [], '題目 id 不重複');
let type_ok = true;
items.forEach((it) => {
  if (['mingju', 'cijie', 'changshi'].indexOf(it.type) < 0) type_ok = false;
  if (!it.unit) type_ok = false;
});
ok(type_ok, '每題都有合法 type 與 unit');
let pair_ok = true;
items.forEach((it) => {
  if (it.type === 'mingju' && (!it.t || !it.s)) pair_ok = false;
  if (it.type === 'cijie' && (!C.cijie_data(it).a.t.length)) pair_ok = false;
  if (it.type === 'changshi' && !C.changshi_data(it).a.t) pair_ok = false;
});
ok(pair_ok, '必填欄位齊全（t/s、a、a_t）');

/* ============================================================
 * 17. 名句作者・出處（v1.1／v1.2 只考書名、篇名放 note；
 *     v1.3：exam 1 出處須寫全名，其他次仍只考書名）
 * ============================================================ */
section('17. 名句作者・出處');

const named = mj.find((it) => it.author_t && !C.is_anon_text(it.author_t));
ok(!!named, '題庫有名句帶具名作者');
mj.forEach((it) => {
  ok(!!it.author_t && !!it.author_s, it.id + ' 有作者欄位');
  ok(!!it.src_t && !!it.src_s, it.id + ' 有出處欄位');
  ok(!/^[^《]+《/.test(it.src_t), it.id + ' 出處不含作者');
  /* v1.2：src_t/src_s 只放書名，篇名改放 note（不再考篇名） */
  ok(it.src_t.indexOf('·') < 0 && it.src_s.indexOf('·') < 0, it.id + ' 出處只留書名（不含篇名分隔符）');
  /* v1.3：所有名句都有 src_full（無篇名時＝書名），exam 1 的 note 須提示寫全名 */
  ok(!!it.src_full_t && !!it.src_full_s, it.id + ' 有完整出處 src_full（無篇名時＝書名）');
  ok(it.src_full_t.indexOf(it.src_t.replace(/^《|》$/g, '')) >= 0, it.id + ' src_full_t 以書名開頭');
  if (C.item_exam(it) === 1 && it.src_full_t !== it.src_t) {
    ok(String(it.note || '').indexOf(it.src_full_t) >= 0, it.id + ' exam 1 帶篇名 note 含完整出處（全名）');
  }
  /* 書名即完整出處（無篇名）時不得再提示「只寫書名不計分」——自相矛盾 */
  if (it.src_full_t === it.src_t) {
    ok(String(it.note || '').indexOf('只寫書名不計分') < 0, it.id + ' 無篇名時不提示須寫全名');
  }
});
const exam1_mj = mj.filter((it) => C.item_exam(it) === 1);
const exam2_mj = mj.filter((it) => C.item_exam(it) === 2);
ok(exam1_mj.length > 0 && exam2_mj.length > 0, '第 1／2 次大測名句都有資料（' + exam1_mj.length + '/' + exam2_mj.length + '）');
ok(exam1_mj.filter((it) => it.src_full_t !== it.src_t).every((it) => String(it.note || '').indexOf('出處須寫全名') >= 0),
  'exam 1 帶篇名的名句 note 提示出處須寫全名');
ok(exam2_mj.filter((it) => it.src_full_t !== it.src_t).every((it) => String(it.note || '').indexOf('作答填書名即可') >= 0),
  'exam 2 帶篇名的名句 note 註明只需書名');

/* 指定題：《左傳·僖公五年》（exam 2）→ 書名《左傳》、篇名放 note；書上未列作者，不得硬填左丘明 */
const zhuan = mj.find((it) => /僖公五年/.test(String(it.src_full_t || '')));
ok(!!zhuan, '題庫有《左傳·僖公五年》（帶篇名）');
if (zhuan) {
  eq(zhuan.src_t, '《左傳》', 'src_t 只留書名《左傳》');
  eq(C.is_anon_text(zhuan.author_t), true, '書上未列作者 → 佚名，不硬填左丘明');
  ok(zhuan.note.indexOf('僖公五年') >= 0, 'note 保留篇名「僖公五年」');
  eq(C.grade_author(zhuan, '佚名', '左傳').ok, true, 'exam 2 只寫書名（左傳）＋佚名 → ok');
  eq(C.grade_author(zhuan, '佚名', '《左傳》').ok, true, 'exam 2 只寫書名（《左傳》）→ ok');
  eq(C.grade_author(zhuan, '佚名', '左傳·僖公五年').ok, true, 'exam 2 願意背篇名（左傳·僖公五年）→ 也算對');
  eq(C.grade_author(zhuan, '佚名', '左傳僖公五年').ok, true, 'exam 2 完整出處（無分隔符）→ 也算對');
  eq(C.grade_author(zhuan, '佚名', '左傳·隱公元年').ok, false, 'exam 2 書名＋錯誤篇名 → 不算對（只接受書名或完整正確出處）');
}

/* v1.3：exam 1 出處只接受全名（書名＋篇名），只寫書名判錯 */
const e1_full = exam1_mj.find((it) => String(it.src_full_t || '').indexOf('·') >= 0);
ok(!!e1_full, '有 exam 1 名句帶篇名');
if (e1_full) {
  const r_book = C.grade_author(e1_full, e1_full.author_t, e1_full.src_t);
  eq(r_book.source_ok, false, 'exam 1 只寫書名（' + e1_full.src_t + '）→ source_ok=false');
  eq(r_book.ok, false, 'exam 1 只寫書名 → 整題錯');
  const r_full = C.grade_author(e1_full, e1_full.author_t, e1_full.src_full_t);
  eq(r_full.source_ok, true, 'exam 1 寫完整出處 → source_ok=true');
  eq(r_full.ok, true, 'exam 1 寫完整出處 → ok');
  const r_nosep = C.grade_author(e1_full, e1_full.author_t, e1_full.src_full_t.replace('·', ''));
  eq(r_nosep.source_ok, true, 'exam 1 完整出處（無分隔符）→ source_ok=true');
  eq(r_nosep.ok, true, 'exam 1 無分隔符 → 整題也對');
  eq(C.grade_author(e1_full, e1_full.author_s, e1_full.src_full_s).ok, true, 'exam 1 簡體完整出處 → ok');
  /* 回傳的 expected_source 為全名 */
  eq(r_full.expected_source, e1_full.src_full_t, 'exam 1 expected_source 為全名');
  eq(r_full.expected_source_s, e1_full.src_full_s, 'exam 1 expected_source_s 為全名');
}

if (named) {
  const expA = named.author_t;
  const expS = named.src_t;
  const okAll = C.grade_author(named, expA, expS, {});
  eq(okAll.ok, true, '作者＋出處全對 → ok');
  eq(okAll.author_ok, true, '作者全對 → author_ok');
  eq(okAll.source_ok, true, '出處全對 → source_ok');

  const badAuthor = C.grade_author(named, '某某', expS, {});
  eq(badAuthor.ok, false, '作者錯 → 整題錯');
  eq(badAuthor.source_ok, true, '作者錯但出處對 → source_ok');
  eq(badAuthor.author_ok, false, '作者錯 → author_ok=false');

  const badSource = C.grade_author(named, expA, '錯出處', {});
  eq(badSource.ok, false, '出處錯 → 整題錯');
  eq(badSource.author_ok, true, '出處錯但作者對 → author_ok');

  const shellA = C.grade_author(named, '作者是' + expA, '出處是' + expS, {});
  eq(shellA.ok, true, '「作者是／出處是」外殼也判對');

  const simpleA = C.grade_author(named, C.to_simple(expA), C.to_simple(expS), {});
  eq(simpleA.ok, true, '作者出處簡體也判對');
}

const anon = mj.find((it) => C.is_anon_text(it.author_t));
if (anon) {
  ['佚名', '無名氏', '不詳'].forEach((v) => {
    eq(C.grade_author(anon, v, anon.src_t, {}).author_ok, true, '佚名接受「' + v + '」');
  });
}

/* 作者出處選擇題：4 個選項、含正確組合、不重複 */
const opt = C.build_options(named, mj, { direction: 'author', seed: 7 });
eq(opt.options.length, 4, '作者出處選擇題 4 個選項');
eq(new Set(opt.options.map((o) => o.t)).size, 4, '作者出處選項不重複');
ok(opt.options.some((o) => C.norm(o.t) === C.norm(named.author_t + '《' + named.src_t.replace(/^《|》$/g, '') + '》') || C.norm(o.t) === C.norm(C.join_author_src(named.author_t, named.src_t))), '選項含正確作者＋出處');
ok(opt.options.every((o) => o.t.indexOf('《') >= 0), '每個選項都是「作者《出處》」格式');

/* v1.3：選擇題選項格式依目標題 exam 而定——exam 1 含全名、exam 2 只顯示書名 */
const e1_first = exam1_mj[0];
if (e1_first && String(e1_first.src_full_t || '').indexOf('·') >= 0) {
  const e1o = C.build_options(e1_first, mj, { direction: 'author', seed: 17 });
  eq(e1o.options.length, 4, 'exam 1 作者出處選擇題 4 個選項');
  ok(e1o.options.some((o) => o.t.indexOf(e1_first.src_full_t) >= 0), 'exam 1 選擇題選項含全名（' + e1_first.src_full_t + '）');
  ok(C.author_variant(e1_first).t.indexOf(e1_first.src_full_t) >= 0, 'exam 1 author_variant 用完整出處');
}

/* v1.2：指定題（《左傳·僖公五年》，exam 2）的選擇題選項也不得出現篇名 */
if (zhuan) {
  const zo = C.build_options(zhuan, mj, { direction: 'author', seed: 11 });
  eq(zo.options.length, 4, '《左傳》題的選擇題 4 個選項');
  ok(zo.options.every((o) => o.t.indexOf('·') < 0), '《左傳》題的選項都不含篇名');
  ok(zo.options.some((o) => C.norm(o.t) === C.norm('佚名《左傳》')), '正確選項＝佚名《左傳》（書上未列作者）');
  eq(zo.correct.t, '佚名《左傳》', 'answer_variants 用書名版');
}

/* ============================================================
 * 17b. 名句作者・出處＋選擇題：作者／作品兩組並列（v1.4）
 * ============================================================ */
section('17b. 名句作者出處選擇題（split 兩組）');

const split_mj = mj.filter((it) => it.type === 'mingju');
const split_target = named || mj[0];
const spl = C.build_split_options(split_target, split_mj, { direction: 'author', seed: 31 });
eq(spl.split, true, '回傳 split: true 標記');
ok(!!spl.author && !!spl.work, '含 author／work 兩組');
['author', 'work'].forEach((k) => {
  const g = spl[k];
  eq(g.options.length, 4, k + ' 組 4 個選項');
  eq(new Set(g.options.map((o) => C.norm(o.t))).size, 4, k + ' 組選項不重複');
  eq(C.norm(g.options[g.correct_index].t), C.norm(g.correct.t), k + ' 組 correct_index 指向正確項');
  ok(g.options.some((o) => C.norm(o.t) === C.norm(g.correct.t)), k + ' 組含正確項');
});
ok(spl.author.options.every((o) => o.t.indexOf('《') < 0), '作者組選項都是純作者（不含《》）');
ok(spl.work.options.every((o) => o.t.indexOf('《') === 0), '作品組選項以書名號開頭');

/* exam 1：作品組用完整出處（含「·」）；exam 2：作品組用書名 */
const e1_split = exam1_mj.find((it) => String(it.src_full_t || '').indexOf('·') >= 0) || exam1_mj[0];
if (e1_split) {
  const g1 = C.build_split_options(e1_split, split_mj, { direction: 'author', seed: 41 }).work;
  const e1_works = new Set(split_mj.filter((it) => C.item_exam(it) === 1).map((it) => C.source_answer_pair(it).t));
  ok(g1.options.every((o) => e1_works.has(o.t)), 'exam 1 作品組選項都是完整出處（' + g1.options.map((o) => o.t).join('、') + '）');
  ok(g1.options.some((o) => o.t.indexOf('·') >= 0), 'exam 1 帶篇名題的作品組含「·」分隔符');
  eq(C.norm(g1.options[g1.correct_index].t), C.norm(e1_split.src_full_t), 'exam 1 作品組正確項為完整出處');
}
const e2_split = exam2_mj[0];
if (e2_split) {
  const g2 = C.build_split_options(e2_split, split_mj, { direction: 'author', seed: 43 }).work;
  const e2_works = new Set(split_mj.filter((it) => C.item_exam(it) === 2).map((it) => C.source_pair(it).t));
  ok(g2.options.every((o) => e2_works.has(o.t)), 'exam 2 作品組選項都是書名（' + g2.options.map((o) => o.t).join('、') + '）');
  ok(g2.options.every((o) => o.t.indexOf('·') < 0), 'exam 2 作品組選項不含篇名分隔符');
  eq(C.norm(g2.options[g2.correct_index].t), C.norm(C.source_pair(e2_split).t), 'exam 2 作品組正確項為書名');
}

/* 固定 seed 重跑結果一致（選項順序與索引相同） */
const spl_a = C.build_split_options(split_target, split_mj, { direction: 'author', seed: 55 });
const spl_b = C.build_split_options(split_target, split_mj, { direction: 'author', seed: 55 });
eq(spl_a, spl_b, '固定 seed 重跑結果一致');

/* 同 unit 優先：作者組干擾項先取同 unit 名句的作者 */
const unit_authors = new Set(split_mj.filter((it) => it.unit === split_target.unit && it.id !== split_target.id).map((it) => C.author_pair(it).t));
if (unit_authors.size >= 3) {
  const da = spl.author.options.filter((o) => C.norm(o.t) !== C.norm(spl.author.correct.t));
  ok(da.every((o) => unit_authors.has(o.t)), '作者組干擾項取自同 unit 名句作者（' + da.map((o) => o.t).join('、') + '）');
}

/* mock：同 unit 作者／作品不足 → 放寬到其他名句，仍湊滿 4 個 */
const ds_split_small = {
  meta: { title: 't' },
  units: [{ id: 'A', name: 'A' }, { id: 'B', name: 'B' }],
  items: [
    { id: 'sp-0', type: 'mingju', unit: 'A', exam: 2, t: '句一。', s: '句一。', author_t: '甲', author_s: '甲', src_t: '《書一》', src_s: '《书一》' },
    { id: 'sp-1', type: 'mingju', unit: 'A', exam: 2, t: '句二。', s: '句二。', author_t: '甲', author_s: '甲', src_t: '《書二》', src_s: '《书二》' },
    { id: 'sp-2', type: 'mingju', unit: 'B', exam: 2, t: '句三。', s: '句三。', author_t: '乙', author_s: '乙', src_t: '《書三》', src_s: '《书三》' },
    { id: 'sp-3', type: 'mingju', unit: 'B', exam: 2, t: '句四。', s: '句四。', author_t: '丙', author_s: '丙', src_t: '《書四》', src_s: '《书四》' },
    { id: 'sp-4', type: 'mingju', unit: 'B', exam: 2, t: '句五。', s: '句五。', author_t: '丁', author_s: '丁', src_t: '《書五》', src_s: '《书五》' }
  ],
  t2s: {}
};
with_dataset(ds_split_small, () => {
  const all = C.items();
  const target = all.find((it) => it.id === 'sp-0');
  let b = null, err = null;
  try { b = C.build_split_options(target, all, { direction: 'author', seed: 7 }); } catch (e) { err = e; }
  ok(!err, 'split mock 不拋錯' + (err ? '：' + err.message : ''));
  if (b) {
    eq(b.author.options.length, 4, 'mock 作者組 4 個選項（同 unit 不足時放寬到其他名句）');
    ok(b.author.options.some((o) => o.t === '甲'), 'mock 作者組含正確項「甲」');
    eq(new Set(b.author.options.map((o) => o.t)).size, 4, 'mock 作者組不重複');
    eq(b.work.options.length, 4, 'mock 作品組 4 個選項');
    ok(b.work.options.some((o) => o.t === '《書一》'), 'mock 作品組含正確項《書一》');
  }
});

/* 極小題庫（連其他名句都不足）安全退化：不拋錯、至少含正確項 */
with_dataset({
  meta: { title: 't' },
  units: [{ id: 'A', name: 'A' }],
  items: [
    { id: 'tp-0', type: 'mingju', unit: 'A', exam: 2, t: '句甲。', s: '句甲。', author_t: '甲', author_s: '甲', src_t: '《書甲》', src_s: '《书甲》' },
    { id: 'tp-1', type: 'mingju', unit: 'A', exam: 2, t: '句乙。', s: '句乙。', author_t: '甲', author_s: '甲', src_t: '《書乙》', src_s: '《书乙》' }
  ],
  t2s: {}
}, () => {
  const all = C.items();
  const target = all.find((it) => it.id === 'tp-0');
  let b2 = null, err2 = null;
  try { b2 = C.build_split_options(target, all, { direction: 'author', seed: 9 }); } catch (e) { err2 = e; }
  ok(!err2, '極小題庫不拋錯' + (err2 ? '：' + err2.message : ''));
  if (b2) {
    ok(b2.author.options.length >= 1, '極小題庫作者組至少含正確項（' + b2.author.options.length + ' 個）');
    ok(b2.author.options.some((o) => o.t === '甲'), '極小題庫作者組含正確項');
    ok(b2.work.options.length >= 2, '極小題庫作品組仍 ≥ 2 個選項（' + b2.work.options.length + '）');
    ok(b2.work.options.some((o) => o.t === '《書甲》'), '極小題庫作品組含正確項');
  }
});

/* ============================================================
 * 18. 段／次大測（v1.1）
 * ============================================================ */
section('18. 段／次大測');

ok(items.every((it) => Number.isInteger(it.seg) && it.seg >= 1), '所有題目 seg 為正整數');
ok(items.every((it) => Number.isInteger(it.exam) && it.exam >= 1), '所有題目 exam 為正整數');

const scoped = mk_items(6, 'cijie');
scoped[0].seg = 1; scoped[0].exam = 1;
scoped[1].seg = 1; scoped[1].exam = 2;
scoped[2].seg = 1; scoped[2].exam = 2;
scoped[3].seg = 2; scoped[3].exam = 1;
scoped[4].seg = 2; scoped[4].exam = 3;
scoped[5].seg = 3; scoped[5].exam = 1;
with_dataset({
  meta: { title: 't' }, units: [{ id: 'u1', name: 'u1', module: 'cijie' }],
  items: scoped, t2s: {}
}, () => {
  eq(C.filter_by_scope(scoped, { seg: '2', exam: 'all' }).length, 2, '段 2 有 2 題');
  eq(C.filter_by_scope(scoped, { seg: '2', exam: '3' }).length, 1, '段 2・第 3 次有 1 題');
  eq(C.filter_by_scope(scoped, { seg: 'all', exam: 'all' }).length, 6, '全部＝6 題');
  eq(C.exam_rows(scoped, '2').map((r) => r.value), [1, 3], '段 2 的次選項＝1,3');
  eq(C.seg_rows(scoped).map((r) => r.value), [1, 2, 3], '段選項＝1,2,3');
  eq(C.filter_by_units(scoped, ['u1'], { seg: '2' }).length, 2, '單元＋段疊加過濾（瀏覺頁用）');
  eq(C.filter_by_units(scoped, ['u9'], { seg: '2' }).length, 0, '已選單元在段內無題 → 0 題');
  const sess = C.create_session({ module: 'cijie', mode: 'practice', seg: '2', exam: '3' });
  eq(sess.total, 1, 'create_session 套用段／次 → 1 題');
});

/* ============================================================
 * 19. 常識補充說明（note／note_s）
 * ============================================================ */
section('19. 常識補充說明 note／note_s');

const ds_note = {
  meta: { title: 't' },
  units: [{ id: 'A', name: 'A', module: 'changshi' }],
  items: [
    {
      id: 'cs-note-1', type: 'changshi', unit: 'A', seg: 1, exam: 1,
      q_t: '《論語》共多少篇？', q_s: '《论语》共多少篇？',
      a_t: '二十篇', a_s: '二十篇', accept: ['二十篇'],
      note: '《論語》為語錄體，今本共二十篇。', note_s: '《论语》为语录体，今本共二十篇。'
    },
    {
      id: 'cs-note-2', type: 'changshi', unit: 'A', seg: 1, exam: 1,
      q_t: '「六經」指甚麼？', q_s: '「六经」指甚么？',
      a_t: '六部儒家經典', a_s: '六部儒家经典', accept: ['六部儒家經典'],
      note: '「六經」之名始見於《莊子》。', note_s: ''
    }
  ],
  t2s: {}
};

with_dataset(ds_note, () => {
  const it1 = C.item('cs-note-1');
  ok(!!(it1 && it1.note), '有 note 的常識題：C.item(id).note 有值（' + (it1 && it1.note) + '）');
  ok(!!(it1 && it1.note_s), 'note_s 同時可讀');
  eq(C.answer_variants(it1).t, '二十篇', 'note 不影響 answer_variants（繁）');
  eq(C.answer_variants(it1).s, '二十篇', 'note 不影響 answer_variants（簡）');
  eq(C.detail(it1).note, it1.note, 'detail 可讀 note（不影響答案）');
  eq(C.grade_text(it1, '二十篇', {}).ok, true, 'note 不影響判分');

  let threw2 = null, it2 = null;
  try { it2 = C.item('cs-note-2'); } catch (e) { threw2 = e; }
  ok(!threw2, 'note 有值、note_s 空：不拋錯' + (threw2 ? '：' + threw2.message : ''));
  ok(!!(it2 && it2.note), 'note 有值、note_s 空：C.item 仍可讀 note');
  eq(C.answer_variants(it2).t, '六部儒家經典', 'note_s 空時 answer_variants 不受影響');
  let detail2 = null;
  try { detail2 = C.detail(it2); } catch (e) { detail2 = null; }
  ok(!!(detail2 && detail2.note), 'note_s 空時 detail 仍可讀 note');
});

/* ============================================================
 * 20. 默寫方向「隨機」／答題面板來源行加作者
 * ============================================================ */
section('20. 默寫方向隨機／來源行加作者');

(function () {
  const s = C.create_session({ items: mj, mode: 'practice', order: 'original', direction: 'random', seed: 7 });
  const dirs = s.pending.map((p) => p.dir);
  ok(dirs.every((d) => d === 'hs' || d === 'sh'), 'random：每個隊列項目都有 hs/sh 方向');
  ok(dirs.indexOf('hs') >= 0 && dirs.indexOf('sh') >= 0, 'random：上下半句都會出現（' + dirs.join('') + '）');
  eq(C.entry_direction(s, s.pending[0]), dirs[0], 'entry_direction 取該題抽定的方向');
  eq(C.entry_direction(s, null), 'hs', 'entry_direction 無 entry 時退回 hs');

  /* 作答後 rec.direction 跟著該題方向走 */
  const entry0 = s.pending[0];
  const it0 = C.item(entry0.id);
  const mp = C.mingju_pair(it0, entry0.dir);
  const out = C.session_answer(s, true, { user: mp.answer_t });
  eq(out.rec.direction, entry0.dir, '作答紀錄記下該題方向');
  eq(C.grade_text(it0, mp.answer_t, { direction: entry0.dir }).ok, true, '依該題方向判分：答對');
  const other = entry0.dir === 'hs' ? 'sh' : 'hs';
  eq(C.grade_text(it0, C.mingju_pair(it0, other).answer_t, { direction: entry0.dir }).ok, false, '依該題方向判分：另一半不算對');

  /* 非 random 仍沿用整輪方向 */
  const s2 = C.create_session({ items: mj.slice(0, 3), mode: 'practice', order: 'original', direction: 'sh', seed: 7 });
  eq(C.entry_direction(s2, s2.pending[0]), 'sh', 'sh 模式：每題都是給下默上');
  ok(s2.pending.every((p) => !p.dir), 'sh 模式：隊列項目不需另存方向');

  /* 來源行：有作者 → 屈原《離騷》；佚名 → 只顯示書名 */
  const named = mj.filter((it) => it.author_t && it.author_t !== '佚名')[0];
  const anon = mj.filter((it) => it.author_t === '佚名')[0];
  eq(C.source_display_pair(named).t.indexOf(named.author_t + '《') === 0, true, '來源行加上作者：' + C.source_display_pair(named).t);
  eq(C.source_display_pair(anon).t, C.source_answer_pair(anon).t, '佚名不硬加作者：' + C.source_display_pair(anon).t);
  eq(C.source_display_pair(zhuan).t, '《左傳》', '書上未列作者（左傳）→ 來源行只有書名');
  eq(C.detail(named).src, C.source_display_pair(named).t, 'detail 的 src 一樣帶作者');
})();

/* ============================================================ */
console.log('\n' + '='.repeat(52));
if (failures.length) {
  console.log('失敗 ' + failures.length + ' 項，通過 ' + pass + ' 項');
  failures.forEach((f) => console.log(' - ' + f));
  process.exit(1);
} else {
  console.log('全部通過：' + pass + ' 項');
  process.exit(0);
}
