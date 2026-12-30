// The themes. Each one turns the same numbers into differently drawn cards.
// A card is a small SVG, 360 by 640, which svg.js paints onto the page's canvas.
// Themes only ever read the numbers; nothing here changes them.
(function () {
"use strict";

const M = globalThis.WrappedData.MONTHS;
const WrappedSvg = globalThis.WrappedSvg;
const n = v => Math.round(v).toLocaleString('en');
// Leaves out invisible control characters, which would stop the whole card from being drawn.
const esc = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
// Measures text. Without a browser (in tests) a rough guess is enough.
const pen = globalThis.document ? document.createElement('canvas').getContext('2d') : null;
const wide = (s, size, f, w) => { if (!pen) return s.length*size*.55; pen.font = `${w} ${size}px ${f}`; return pen.measureText(s).width; };

// Text that shrinks to fit. T(x, baseline, size, words, font, weight, colour, anchor, max width)
const T = (x, y, s, str, f, w, c, a = 'start', max = 312) => {
  str = String(str);
  const size = Math.min(s, s * max / Math.max(1, wide(str, s, f, w)));
  return `<text x="${x}" y="${y}" style="font:${w} ${size.toFixed(1)}px ${f.replace(/"/g, "'")}" fill="${c}" text-anchor="${a}">${esc(str)}</text>`;
};
const lines = (str, s, f, w, max) => {
  const out = []; let l = '';
  for (const word of str.split(/\s+/)) { const t = l ? l + ' ' + word : word; if (l && wide(t, s, f, w) > max) { out.push(l); l = word; } else l = t; }
  return [...out, l];
};
const R = (x, y, w, h, c, r = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" rx="${r}"/>`;
// Marks a rectangle that pops or grows in when its card appears.
const moving = (how, rect) => rect.replace('<rect', `<rect data-m="${how}"`);
const C = (x, y, r, c, o = 1) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" opacity="${o}"/>`;
const P = (d, c, x = '') => `<path d="${d}" fill="${c}" ${x}/>`;
const at = (d, x, y, s, box, col, o = 1, rot = 0) => `<path data-m="pop" data-c="${box/2}" d="${d}" fill="${col}" opacity="${o}" transform="translate(${x} ${y}) rotate(${rot}) scale(${s/box}) translate(${-box/2} ${-box/2})"/>`;
let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const FG = 'Figtree,sans-serif', AN = 'Anton,Impact,sans-serif', OS = '"Old Standard TT",serif', UF = 'UnifrakturCook,serif', JO = '"Josefin Sans",sans-serif',
  VT = 'VT323,monospace', PX = '"Press Start 2P",monospace', KA = '"Kaushan Script",cursive', BC = '"Barlow Condensed",sans-serif';
const OUT = 'outside network';

// ---------- Choices for a custom theme ----------
const FONTS = { Clean:['Figtree',900,400], Playful:['Fredoka',600,400], Elegant:['Playfair Display',800,400], Tall:['Oswald',700,400], Handwritten:['Caveat',700,700], Typewriter:['Space Mono',700,400], Script:['Pacifico',400,400],
  Modern:['Space Grotesk',700,400], Heavy:['Archivo Black',400,400], Headline:['Bebas Neue',400,400], Editorial:['DM Serif Display',400,400], Glamour:['Abril Fatface',400,400], Marker:['Permanent Marker',400,400], Signage:['Bungee',400,400], Groovy:['Shrikhand',400,400] };
const PALETTES = [['#ffd9e4','#4a0d2b','#e5386d'],['#d8f0e3','#12382b','#ff7a50'],['#263c8f','#ffffff','#ffcf4a'],['#fff1c9','#3a2410','#e8742c'],['#e4dcff','#2a1460','#7a4df0'],['#101010','#ffffff','#ff5a7a'],
  ['#0b3b3c','#f4f1de','#f2a541'],['#f3f4f6','#111827','#2563eb'],['#7a1f3d','#ffe8d6','#ff9f68'],['#c8f169','#17210a','#1f4d2b'],['#1d1238','#f6e9ff','#38e1c6'],['#ffffff','#1b1b1b','#e63946']];
const SHAPES = { // drawn in a 100 by 100 box
  None:'', Diamond:'M50 0L100 50L50 100L0 50Z', Arch:'M8 100V44A42 42 0 0 1 92 44V100Z', Blob:'M54 3C76 1 96 17 97 42C98 62 88 71 80 84C71 98 49 101 31 94C12 87 1 70 3 50C5 32 14 27 23 17C32 7 41 4 54 3Z',
  Circle:'M50 2A48 48 0 1 1 49.9 2Z', Square:'M4 4H96V96H4Z', Rounded:'M26 4H74Q96 4 96 26V74Q96 96 74 96H26Q4 96 4 74V26Q4 4 26 4Z', Hexagon:'M50 0L95 25V75L50 100L5 75V25Z',
  Flower:[...Array(8)].map((_,k)=>{const a=k*Math.PI/4,x=50+31*Math.cos(a),y=50+31*Math.sin(a);return `M${x-19} ${y}a19 19 0 1 0 38 0a19 19 0 1 0 -38 0Z`}).join('')+'M16 50a34 34 0 1 0 68 0a34 34 0 1 0 -68 0Z',
  Burst:'M'+[...Array(32)].map((_,k)=>{const r=k%2?41:50,a=k*Math.PI/16;return `${(50+r*Math.cos(a)).toFixed(1)} ${(50+r*Math.sin(a)).toFixed(1)}`}).join('L')+'Z' };
const ICONS = { // drawn in a 24 by 24 box
  None:'', Emoji:'', Trophy:'M6 2h12v2h4v3a5 5 0 0 1-4.6 5A6 6 0 0 1 13 15.500V18h4v4H7v-4h4v-2.500A6 6 0 0 1 6.600 12 5 5 0 0 1 2 7V4h4zM4 6v1a3 3 0 0 0 2 2.800V6zM20 6h-2v3.800A3 3 0 0 0 20 7z', Chart:'M2 13h5v9H2zM9.500 7h5v15h-5zM17 2h5v20h-5z', Chat:'M4 3h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-8l-6 5v-5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z', Crown:'M2 6l5 4 5-7 5 7 5-4-2 11H4zM4 19h16v2.500H4z', Flag:'M4 1.500h2V3h14l-4 5 4 5H6v9.500H4z',
  Star:'M12 1.5l3.2 6.9 7.5.9-5.5 5.1 1.4 7.4L12 18.1l-6.6 3.7 1.4-7.4L1.3 9.300l7.5-.9z', Heart:'M12 21.500C4 15.5 1.5 11.7 1.5 8A5.7 5.7 0 0 1 12 5a5.7 5.7 0 0 1 10.5 3c0 3.7-2.5 7.5-10.5 13.500z',
  Bolt:'M14 1L3.5 14H11l-1.5 9L20.5 9.500H13z', Plane:'M1.5 11.500L22.5 2l-6.5 20-4.5-7.500L18 7 8.5 13.500z', Coffee:'M3 8h14v2h1.500a3.7 3.7 0 0 1 0 7.500h-2A6 6 0 0 1 11 21H9a6 6 0 0 1-6-6zM17 12v3.500h1.500a1.7 1.7 0 0 0 0-3.500zM6.5 1.500h2v4h-2zM11.5 1.500h2v4h-2z',
  Case:'M8 6V3h8v3h6v7H2V6zM10 6h4V5h-4zM2 14.500h8V17h4v-2.500h8V21H2z', Sun:'M12 6.500a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11zM11 1h2v3.500h-2zM11 19.500h2V23h-2zM1 11h3.500v2H1zM19.5 11H23v2h-3.500zM3.5 5L5 3.5 7.5 6 6 7.500zM16.5 18l1.5-1.5 2.5 2.5-1.5 1.500zM3.5 19L6 16.5 7.5 18 5 20.500zM16.5 6L19 3.5 20.5 5 18 7.500z' };
const PATTERNS = ['Plain','Dots','Stripes','Grid','Waves','Rays','Confetti','Checks','Rings'];
const LAYOUTS = ['Badge','Poster','Panel'], FRAMES = ['None','Line','Double','Corners'];
const BACKS = ['Plain','Fade','Photo'], WAYS = ['Down','Across','Diagonal','Glow'];
const MOTIONS = ['Rise','Slide','Pop','Fade','None'], PACES = { Slow: 2000, Normal: 1100, Fast: 650 }; // how a card comes in, and for how long
const CHANGES = ['Same','Swap','Rainbow']; // how colours change from card to card
// The titles on the cards. People can write their own.
const WORDS = { seen:'My posts were seen', post:'My standout post', reach:'People I reached', engage:'People responded', views:'Who looked me up', connections:'New people I met', companies:'Where they work', invites:'Invitations', courses:'I kept learning', activity:'I showed up', audience:'Who follows me' };
const lum = h => [1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
const ratio = (a,b) => { const [x,y] = [lum(a),lum(b)].sort((p,q)=>q-p); return (x+.05)/(y+.05); };
// The colour asked for if it can be read on every one of the colours behind it, otherwise black or white.
const readable = (want, on, least = 4.5) => {
  const worst = c => Math.min(...[].concat(on).map(b => ratio(c,b)));
  return worst(want) >= least ? want : worst('#111111') > worst('#ffffff') ? '#111111' : '#ffffff';
};
// Turns a colour around the colour wheel.
const turn = (hex, by) => {
  const [r,g,b] = [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255), hi = Math.max(r,g,b), lo = Math.min(r,g,b), c = hi-lo, l = (hi+lo)/2;
  const h = !c ? 0 : hi === r ? ((g-b)/c+6)%6 : hi === g ? (b-r)/c+2 : (r-g)/c+4, sat = c ? c/(1-Math.abs(2*l-1)) : 0;
  const at = k => { const p = (k+h*2+by/30)%12; return l - sat*Math.min(l,1-l)*Math.max(-1,Math.min(p-3,9-p,1)); };
  return '#' + [0,8,4].map(k => Math.round(Math.max(0,Math.min(1,at(k)))*255).toString(16).padStart(2,'0')).join('');
};


const START = { title: 'My year, my way', font: 'Playful', bg: '#ffd9e4', fg: '#4a0d2b', hi: '#e5386d', pattern: 'Waves', shape: 'Flower', icon: 'Heart',
  small: 'Same', layout: 'Badge', frame: 'None', back: 'Plain', bg2: '#ffc27a', way: 'Down', tint: 65, change: 'Same', strength: 50, scale: 100, emoji: '🚀', motion: 'Rise', pace: 'Normal', words: {} };
// Finished looks to start from. Each keeps the person's own words.
const LOOKS = {
  Sweet: {},
  Bold: { font:'Heavy', small:'Clean', bg:'#263c8f', fg:'#ffffff', hi:'#ffcf4a', pattern:'Plain', shape:'Burst', icon:'Bolt', layout:'Poster', change:'Swap', motion:'Slide' },
  Gallery: { font:'Editorial', small:'Clean', bg:'#f3f0e8', fg:'#1b1b1b', hi:'#c8452d', pattern:'Plain', shape:'Arch', icon:'Star', frame:'Line', motion:'Fade', pace:'Slow' },
  Neon: { font:'Modern', bg:'#1d1238', bg2:'#5a1a78', fg:'#f6e9ff', hi:'#38e1c6', back:'Fade', way:'Glow', pattern:'Grid', strength:35, shape:'Rounded', icon:'Chart', layout:'Panel' },
  Groovy: { font:'Groovy', small:'Playful', bg:'#ffb43b', bg2:'#ff6f59', fg:'#3b1020', hi:'#fff1c9', back:'Fade', pattern:'Rays', strength:70, shape:'Flower', icon:'Sun', motion:'Pop' },
  Minimal: { font:'Modern', bg:'#ffffff', fg:'#1b1b1b', hi:'#2563eb', pattern:'Plain', shape:'None', icon:'None', layout:'Poster', motion:'Fade' },
  Party: { font:'Signage', small:'Playful', bg:'#7a4df0', fg:'#ffffff', hi:'#ffe14d', pattern:'Confetti', strength:80, shape:'Circle', icon:'Trophy', change:'Rainbow', motion:'Pop', pace:'Fast' },
  Fresh: { font:'Tall', small:'Clean', bg:'#c8f169', fg:'#17210a', hi:'#1f4d2b', pattern:'Rings', strength:40, shape:'Blob', icon:'Plane', layout:'Panel', frame:'Corners' },
};
const oneOf = list => v => list.includes(v), hex = v => /^#[0-9a-f]{6}$/i.test(v), within = (a, b) => v => v !== '' && +v >= a && +v <= b;
const RULES = { title: v => typeof v === 'string', font: oneOf(Object.keys(FONTS)), small: oneOf(['Same', ...Object.keys(FONTS)]), bg: hex, bg2: hex, fg: hex, hi: hex,
  pattern: oneOf(PATTERNS), shape: oneOf(Object.keys(SHAPES)), icon: oneOf(Object.keys(ICONS)), layout: oneOf(LAYOUTS), frame: oneOf(FRAMES), back: oneOf(BACKS), way: oneOf(WAYS), change: oneOf(CHANGES), motion: oneOf(MOTIONS), pace: oneOf(Object.keys(PACES)),
  tint: within(40,95), strength: within(0,100), scale: within(100,300), emoji: v => typeof v === 'string' && v.length <= 24 && !/\p{N}/u.test(v),
  words: v => !!v && typeof v === 'object' && Object.entries(v).every(([k,w]) => (Object.hasOwn(WORDS, k) || k === 'people' || k === 'end') && typeof w === 'string') };
const isValid = s => !!s && Object.entries(RULES).every(([k, ok]) => Object.hasOwn(s, k) && ok(s[k]));
// Fills in anything missing or wrong, so a theme saved by an older version still opens.
const clean = s => Object.fromEntries(Object.entries(RULES).map(([k, ok]) => [k, s && Object.hasOwn(s, k) && ok(s[k]) ? s[k] : k === 'words' ? {} : START[k]]));

// Captions hold words, not figures, so nobody can add a number the cards didn't count. The card's own year is fine.
const noNumbers = (text, year) => String(text).replace(/\p{N}+(?:[.,]\p{N}+)*%?/gu, m => m === String(year) ? m : '').replace(/\s{2,}/g, ' ');

const NAMES = { classic: 'Classic', movie: 'Movie', newspaper: 'Newspaper', night: 'Night Sky', y2k: 'Y2K Desktop', city: 'Sunset City', custom: 'Make your own' };
const FACES = { movie: ['400 20px Anton'], newspaper: ['400 20px "Old Standard TT"', '700 20px "Old Standard TT"', '700 20px UnifrakturCook'], night: ['400 20px "Josefin Sans"', '700 20px "Josefin Sans"'],
  y2k: ['400 20px VT323', '400 20px "Press Start 2P"'], city: ['400 20px "Kaushan Script"', '700 20px "Barlow Condensed"'] };
const faces = (name, opts) => name === 'custom' ? [FONTS[opts.font], FONTS[opts.small] || FONTS[opts.font]].flatMap(([f, ...ws]) => ws.map(w => `${w} 20px "${f}"`)) : FACES[name] || [];

// ---------- Building the cards ----------

function build(d, name, look = START) {
const opts = name === 'custom' ? { ...START, ...look } : START;
const post = d.topPost && { d: d.topPost.date.d, m: d.topPost.date.m, day: `${d.topPost.date.d} ${M[d.topPost.date.m-1]}`, views: d.topPost.impressions, outside: d.topPost.outside,
  facts: [[d.topPost.reactions, d.topPost.reactions === 1 ? 'reaction' : 'reactions'], [d.topPost.comments, d.topPost.comments === 1 ? 'comment' : 'comments'], [d.topPost.outside, OUT]]
    .filter(f => f[0]).map(([v,l]) => [l === OUT ? `${v}%` : n(v), l]) };
const D = { name: d.name, year: d.year, views: d.impressions, months: d.impressions ? d.impressionsByMonth : null, followers: d.followers, post, mission: 0 };
// The dates to show when the analytics cover only part of the year.
const { periodText } = globalThis.WrappedData;
const seenIn = d.impressions && d.impressionsPeriod ? periodText(d.impressionsPeriod) : '', joinedIn = d.followers && d.followersPeriod ? periodText(d.followersPeriod) : '';
const dates = { cover: name === 'newspaper' ? seenIn : '', year: seenIn, seen: seenIn, engage: seenIn, people: joinedIn, end: (seenIn || joinedIn) && `Analytics: ${seenIn || joinedIn}` };
const whose = D.name ? `${D.name}'s` : 'My';
const top = D.months ? Math.max(...D.months) : 0, peak = D.months ? D.months.indexOf(top) : -1;
// Months with nothing may not have happened yet, so they are never called quiet.
const low = D.months && Math.min(...D.months) > 0 ? D.months.indexOf(Math.min(...D.months)) : -1;
const totals = [['Post views', d.impressions], ['New followers', d.followers], ['Engagements', d.engagements], ['New connections', d.connections], ['Profile views', d.views], ['Invitations sent', d.invitesSent], ['Courses watched', d.courses], ['Posts', d.posts], ['Comments', d.comments], ['Reactions', d.reactions], ['Companies followed', d.follows]].filter(t => t[1]).slice(0, 4);
// Places the post's reactions and comments evenly around a middle point.
const spread = (mid, width) => { const f = D.post.facts.filter(x => x[1] !== OUT); return f.map(([v,l],i) => [v, l, mid + (i - (f.length-1)/2) * width/2]); };
const paper = s => R(0,0,360,640,'#f7f7f3') + s;
// A card's caption: the person's own words, or the theme's. Only the caption can be changed, never a number.
const mine = k => String((name === 'custom' ? k === 'cover' ? opts.title : opts.words[k] : d.captions?.[k]) || '').trim();
const cap = k => mine(k) || usual(k);
// Draws a caption. A long one goes onto smaller lines, with the last one where the caption normally
// sits, or "drop" lower for each extra line.
const Cap = (k, x, y, s, f, w, c, a = 'start', max = 312, drop = 0) => {
  const t = cap(k);
  if (!t || wide(t,s,f,w) <= max*1.7) return t && T(x,y,s,t,f,w,c,a,max);
  const size = lines(t,s*.55,f,w,max).length > 2 ? s*.42 : s*.55, count = Math.min(3, lines(t,size,f,w,max).length);
  return wrap(t,x,y-(count-1)*(size*1.2-drop),size,f,w,c,a,max,3);
};

const themes = {
movie: {
  cover: () => R(0,0,360,640,'#2a0509') + R(60,120,240,330,'#fff3e2') + T(180,185,20,D.name ? `${D.name} in` : 'Starring me in',AN,400,'#7d0f1c','middle') + T(180,275,84,'MY YEAR',AN,400,'#2a0509','middle',164) + Cap('cover',180,340,48,AN,400,'#c9243a','middle',164,10) + T(180,420,44,D.year,AN,400,'#2a0509','middle')
    + P('M0 0H92Q84 330 24 440Q52 540 44 640H0Z','url(#fold)') + P('M360 0H268Q276 330 336 440Q308 540 316 640H360Z','url(#fold)') + P('M0 0H360V62Q330 98 300 66Q270 100 240 66Q210 100 180 66Q150 100 120 66Q90 100 60 66Q30 98 0 62Z','#c9243a') + R(0,0,360,14,'#e9b872')
    + [40,110,180,250,320].map(x => P(`M${x-38} 640V585Q${x-38} 560 ${x} 560Q${x+38} 560 ${x+38} 585V640Z`,'#15080a')).join(''),
  year: () => R(0,0,360,640,'#22345c') + C(275,235,46,'#fff3e2') + Cap('year',30,80,22,AN,400,'#ffb7a1') + T(30,165,84,n(D.views),AN,400,'#fff3e2') + T(30,198,22,'views',AN,400,'#fff3e2')
    + D.months.map((v,i) => { const h = v/top*275, x = i*30, w = i===peak?'#fff3e2':'#f0a08c'; let s = R(x,560-h,29,h+80,i===peak?'#c9243a':i%2?'#0f1a33':'#16244a');
        for (let y = 560-h+10; y < 548; y += 17) s += R(x+6,y,6,8,(i+(y|0))%3?w:'#33446c') + R(x+17,y,6,8,(i+(y|0))%2?w:'#33446c'); return s; }).join('')
    + R(0,560,360,80,'#0a1122') + M.map((m,i) => T(i*30+14.5,580,13,m[0],AN,400,'#fff3e2','middle')).join('') + T(180,615,17,`${M[peak]} steals the scene: ${n(top)} views`,AN,400,'#ffb7a1','middle',330),
  post: () => R(0,0,360,640,'#c9243a') + Cap('post',180,95,46,AN,400,'#fff3e2','middle') + `<g transform="rotate(-9 40 225)">${R(34,178,296,42,'#15080a')}${[0,1,2,3,4].map(i=>P(`M${50+i*60} 178h30l-16 42h-30z`,'#fff3e2')).join('')}</g>`
    + R(34,228,296,300,'#15080a',4) + R(34,228,296,40,'#fff3e2') + [0,1,2,3,4].map(i=>P(`M${36+i*60} 228h30l16 40h-30z`,'#15080a')).join('') + R(34,330,296,2,'#fff3e2') + R(34,450,296,2,'#fff3e2') + ''
    + T(50,310,25,`Scene: ${D.post.day}`,AN,400,'#fff3e2','start',264) + T(50,415,72,n(D.post.views),AN,400,'#fff3e2') + T(315,415,20,'views',AN,400,'#ffb7a1','end') + spread(182,290).map(([v,l,x])=>T(x,490,30,v,AN,400,'#fff3e2','middle')+T(x,514,16,l,AN,400,'#ffb7a1','middle')).join('')
    + (D.post.outside ? T(180,580,20,`${D.post.outside}% came from outside your network`,AN,400,'#fff3e2','middle',310) : ''),
  people: () => R(0,0,360,640,'#2a0509') + P('M168 640L20 60H340L192 640Z','url(#beam)') + R(20,60,320,240,'#fff3e2') + Cap('people',180,115,24,AN,400,'#7d0f1c','middle',280) + T(180,215,92,n(D.followers),AN,400,'#2a0509','middle') + T(180,255,24,D.followers === 1 ? 'new follower' : 'new followers',AN,400,'#2a0509','middle')
    + [0,1,2,3].map(r => [...Array(7)].map((_,i) => { const x = i*62-6+(r%2)*30, y = 390+r*62, c = ['#6d1220','#560d19','#3c0a12','#15080a'][r]; return C(x,y,19,c)+P(`M${x-31} ${y+75}V${y+38}Q${x-29} ${y+20} ${x} ${y+20}Q${x+29} ${y+20} ${x+31} ${y+38}V${y+75}Z`,c); }).join('')).join('') + R(0,585,360,55,'#15080a') + T(180,619,20,'Standing room only',AN,400,'#fff3e2','middle'),
  end: () => R(0,0,360,640,'#15080a') + Cap('end',180,100,54,AN,400,'#fff3e2','middle') + T(180,150,18,'Starring',AN,400,'#e08a94','middle') + T(180,186,32,D.name || 'Me',AN,400,'#fff3e2','middle') + totals.map(([l,v],i) => T(168,268+i*56,19,l,AN,400,'#e08a94','end') + T(192,270+i*56,34,n(v),AN,400,'#fff3e2')).join('') + R(120,490,120,2,'#c9243a') + T(180,545,26,`${D.name || 'I'} will return`,AN,400,'#fff3e2','middle') + T(180,585,26,D.year+1,AN,400,'#e08a94','middle'),
},
newspaper: {
  paper: (s) => R(0,0,360,640,'#f7f7f3') + s,
  cover() { return this.paper(Cap('cover',180,72,52,UF,700,'#111','middle',320) + R(20,88,320,2,'#111') + T(20,105,13,`${D.year} edition`,OS,400,'#111') + T(340,105,13,'Price: one login',OS,400,'#111','end') + R(20,113,320,1,'#111')
    + T(20,162,44,D.views ? `${n(D.views)} views!` : `What a ${D.year}!`,OS,700,'#111','start',320) + T(20,196,25,D.views ? `${whose} posts are the talk of town` : `${whose} year on LinkedIn, in full`,OS,400,'#111','start',320)
    + R(20,215,320,235,'#d9d9d3') + P('M20 215H340V450H20Z','url(#half)','opacity=".16"') + C(255,285,38,'#c8102e') + (D.months || [5,6,4,7,6,8,5,7,9,8,6,7]).map((v,i)=>R(30+i*25.4,450-v/(top||9)*165,20,v/(top||9)*165,D.months && i===peak?'#111':'url(#half)')).join('') + T(20,468,13,D.months ? `Views by month. ${M[peak]} towers over the rest.` : 'The city on a busy day.',OS,400,'#111')
    + R(180,485,1,125,'#111') + T(20,506,20,D.post ? 'Post stuns readers' : 'Inside today',OS,700,'#111','start',148) + lines(D.post ? `${n(D.post.views)} views for one post on ${D.post.day}.` : 'The numbers everyone is talking about.',15,OS,400,146).map((l,i)=>T(20,530+i*19,15,l,OS,400,'#111','start',148)).join('') + T(194,506,20,D.followers ? 'Crowd grows' : 'Coming up',OS,700,'#111','start',146) + lines(D.followers ? `${n(D.followers)} new ${D.followers === 1 ? 'follower' : 'followers'} turned up${joinedIn ? `, ${joinedIn}` : ' this year'}.` : `What will ${D.year+1} bring?`,15,OS,400,144).map((l,i)=>T(194,530+i*19,15,l,OS,400,'#111','start',146)).join('')); },
  year() { const avg = D.views/12; return this.paper(Cap('year',180,62,34,OS,700,'#111','middle') + R(20,76,320,2,'#111') + T(180,102,17,`${n(D.views)} views${seenIn ? `, ${seenIn}` : ' across the year'}`,OS,400,'#111','middle')
    + D.months.map((v,i) => { const x = 73+(i%3)*107, y = 158+(i/3|0)*120; const cloud = c => C(x-11,y+4,11,c)+C(x+3,y-3,15,c)+C(x+16,y+5,10,c)+R(x-14,y+4,32,11,c,5);
        const sun = [...Array(8)].map((_,k)=>`<path d="M${x} ${y-21}v-8" stroke="#c8102e" stroke-width="3" transform="rotate(${k*45} ${x} ${y})"/>`).join('')+C(x,y,16,'#c8102e');
        const art = v > avg*1.2 ? sun : v > avg*.75 ? C(x+12,y-9,12,'#c8102e')+cloud('#8b8b86') : cloud('#111')+[-9,3,15].map(d=>`<path d="M${x+d} ${y+20}l-4 9" stroke="#111" stroke-width="2.5"/>`).join('');
        return art + T(x,y+50,16,M[i],OS,700,'#111','middle') + T(x,y+68,16,n(v),OS,400,'#111','middle'); }).join('') + R(20,598,320,1,'#111') + T(180,620,16,low < 0 ? `Brightest: ${M[peak]}.` : `Brightest: ${M[peak]}. Quietest: ${M[low]}.`,OS,400,'#111','middle')); },
  post() { return this.paper(R(0,0,360,118,'#c8102e') + T(180,92,88,'EXTRA!',OS,700,'#fff','middle') + Cap('post',180,158,28,OS,700,'#111','middle',320) + R(20,172,320,1,'#111') + T(180,290,122,n(D.post.views),OS,700,'#111','middle',320) + T(180,336,20,`views, posted ${D.post.day}`,OS,400,'#111','middle')
    + (D.post.outside ? R(20,352,320,34,'url(#half)') + R(20,352,3.2*D.post.outside,34,'#111') + T(20,410,17,`${D.post.outside}% of views from outside the network`,OS,400,'#111','start',320) : '') + R(20,435,320,1,'#111') + spread(180,320).map(([v,l,x])=>T(x,515,60,v,OS,700,'#111','middle')+T(x,545,18,l,OS,400,'#111','middle')).join('') + R(20,565,320,1,'#111') + T(180,597,17,'Full story on LinkedIn',OS,400,'#111','middle')); },
  people() { return this.paper(Cap('people',180,62,36,OS,700,'#111','middle') + R(20,76,320,2,'#111') + `<rect x="20" y="96" width="320" height="215" fill="none" stroke="#111" stroke-width="3"/>` + T(180,132,24,'Followers wanted',OS,700,'#111','middle') + T(180,232,108,n(D.followers),OS,700,'#c8102e','middle') + T(180,284,20,'answered the advert',OS,400,'#111','middle')
    + R(20,335,320,125,'#111') + T(180,385,26,'Also in this edition',OS,400,'#fff','middle') + T(180,430,34,D.views ? `${n(D.views)} post views` : `The best of ${D.year}`,OS,700,'#fff','middle',290)
    + R(20,490,320,1,'#111') + (low < 0 ? T(180,545,24,'Room for more. Apply within.',OS,700,'#111','middle',310) : T(180,535,24,'Lost: one quiet month',OS,700,'#111','middle') + T(180,567,18,`${M[low]}, last seen with ${n(D.months[low])} views`,OS,400,'#111','middle',310))); },
  end() { return this.paper(Cap('end',180,64,36,OS,700,'#111','middle') + R(20,78,320,2,'#111') + T(180,108,18,`${whose} ${D.year} results`,OS,400,'#111','middle') + totals.map(([l,v],i) => T(20,180+i*78,22,l,OS,400,'#111') + T(340,184+i*78,42,n(v),OS,700,i?'#111':'#c8102e','end') + R(20,204+i*78,320,1,'#111')).join('') + R(20,480,320,110,'#111') + T(180,525,26,'Tomorrow',OS,400,'#fff','middle') + T(180,565,32,`${D.year+1}: story to follow`,OS,700,'#fff','middle',290)); },
},
night: {
  cover: () => { seed = 11; return R(0,0,360,640,'url(#dusk)') + [...Array(70)].map(()=>C(rnd()*360,rnd()*380,.7+rnd()*1.6,'#fff',.5+rnd()*.5)).join('') + C(262,120,46,'#fff4dc') + C(244,108,42,'#12304f')
    + P('M0 470Q90 400 180 455T360 430V640H0Z','#3a6b80') + P('M0 520Q110 450 220 515T360 495V640H0Z','#1c4259') + P('M0 575Q120 520 230 570T360 555V640H0Z','#0a1f33') + P('M78 560l14-40 14 40zM96 556l12-30 12 30zM300 566l13-38 13 38z','#06131f') + T(30,240,84,D.year,JO,700,'#fff') + T(30,290,32,`${whose} year`,JO,400,'#fff') + Cap('cover',30,326,32,JO,400,'#fff'); },
  year: () => { seed = 5; const p = D.months.map((v,i)=>[36+i*26.2,540-v/top*255]); return R(0,0,360,640,'url(#deep)') + [...Array(50)].map(()=>C(rnd()*360,rnd()*640,.6+rnd(),'#fff',.35)).join('') + Cap('year',30,80,24,JO,400,'#cfe6f5') + T(30,160,80,n(D.views),JO,700,'#fff') + T(30,192,24,'views',JO,400,'#cfe6f5')
    + `<polyline points="${p.map(q=>q.join()).join(' ')}" fill="none" stroke="#8fc3dd" stroke-width="1.5"/>` + p.map(([x,y],i)=>{ const r = 3+D.months[i]/top*7; return C(x,y,r*2.4,i===peak?'#ffb49a':'#8fc3dd',.25)+C(x,y,r,i===peak?'#ffb49a':'#fff')+T(x,585,14,M[i][0],JO,700,'#cfe6f5','middle'); }).join('') + T(p[peak][0],p[peak][1]-32,19,`${M[peak]}, ${n(top)}`,JO,700,'#ffcbb8','middle'); },
  post: () => { seed = 21; return R(0,0,360,640,'url(#dusk)') + [...Array(60)].map(()=>C(rnd()*360,rnd()*420,.6+rnd()*1.3,'#fff',.6)).join('') + `<g transform="rotate(32 250 235)">${P('M-60 235L250 222A13 13 0 0 1 250 248Z','url(#tail)')}${C(250,235,26,'#ffb49a',.35)}${C(250,235,14,'#fff')}</g>`
    + Cap('post',30,75,24,JO,400,'#fff') + T(30,335,28,D.post.day,JO,700,'#fff') + T(30,420,92,n(D.post.views),JO,700,'#fff') + T(30,450,24,'views',JO,400,'#fff') + P('M0 485Q120 455 230 480T360 470V640H0Z','#0a1f33') + D.post.facts.map(([v,l],i)=>T(30,530+i*34,30,v,JO,700,'#fff')+T(110,529+i*34,20,l,JO,400,'#cfe6f5')).join(''); },
  people: () => { seed = 99;
    // One star per new follower, or one star for several when there are too many to draw.
    const per = Math.ceil(D.followers/1200), k = Math.ceil(D.followers/per), cell = Math.min(40, Math.sqrt(340*420/k)*.97), cols = Math.floor(340/cell), r = Math.min(3, cell*.15);
    return R(0,0,360,640,'url(#deep)') + [...Array(k)].map((_,i)=>C(12+(i%cols)*cell+rnd()*cell*.55,24+(i/cols|0)*cell+rnd()*cell*.55,r*(.4+rnd()*.6),i%9?'#fff':'#ffb49a',.65+rnd()*.35)).join('') + Cap('people',30,464,22,JO,400,'#ffcbb8') + T(30,540,88,n(D.followers),JO,700,'#fff') + T(30,573,23,D.followers === 1 ? 'new follower' : 'new followers',JO,400,'#fff') + T(30,604,19,per === 1 ? 'One star each' : `Each star is about ${per} people`,JO,400,'#ffcbb8'); },
  end: () => { seed = 3; return R(0,0,360,640,'url(#dusk)') + [...Array(45)].map(()=>C(rnd()*360,rnd()*500,.6+rnd(),'#fff',.5)).join('') + T(30,85,32,[D.name, D.year].filter(Boolean).join(', '),JO,700,'#fff') + totals.map(([l,v],i)=>P(`M46 ${152+i*92}l5 13 13 5-13 5-5 13-5-13-13-5 13-5z`,'#ffcbb8') + T(82,178+i*92,48,n(v),JO,700,'#fff') + T(82,202+i*92,19,l,JO,400,'#fff')).join('') + P('M0 545Q110 495 220 540T360 525V640H0Z','#0a1f33') + Cap('end',180,603,23,JO,400,'#fff','middle'); },
},
y2k: {
  // A desktop window with a raised edge, a title bar and a close button.
  win: (x,y,w,h,name,inner='',bar='url(#bar)') => R(x+5,y+5,w,h,'#1b2a6b') + R(x,y,w,h,'#fff') + R(x+2,y+2,w-2,h-2,'#6f6a8f') + R(x+2,y+2,w-4,h-4,'#dcd7ee') + R(x+5,y+5,w-10,24,bar) + T(x+12,y+23,20,name,VT,400,'#fff','start',w-52) + R(x+w-27,y+8,18,18,'#dcd7ee') + `<path d="M${x+w-22} ${y+13}l8 8m0-8l-8 8" stroke="#1b2a6b" stroke-width="2"/>` + inner,
  btn: (x,y,w,s) => R(x,y,w,30,'#1b2a6b') + R(x,y,w-2,28,'#fff') + R(x+2,y+2,w-4,26,'#dcd7ee') + T(x+w/2,y+21,20,s,VT,400,'#1b2a6b','middle',w-8),
  sky: () => R(0,0,360,640,'url(#aqua)') + [[60,90,1],[270,190,1.3],[90,430,1.2],[290,510,.9]].map(([x,y,s])=>`<g transform="translate(${x} ${y}) scale(${s})">${C(-24,4,16,'#b8eef6')}${C(0,-6,24,'#b8eef6')}${C(26,4,17,'#b8eef6')}${R(-38,2,80,18,'#b8eef6',9)}</g>`).join('') + R(0,602,360,38,'#7a4df0') + R(0,602,360,3,'#b9a0ff') + R(8,609,76,25,'#ff5fb0',12) + T(46,628,20,'begin',VT,400,'#fff','middle') + T(345,628,20,`${String(D.year).slice(0,2)}:${String(D.year).slice(2)}`,VT,400,'#fff','end'),
  cover() { const ic = (x,y,art,s) => `<g transform="translate(${x} ${y})">${art}</g>` + T(x+22,y+64,18,s,VT,400,'#1b2a6b','middle',84);
    return this.sky() + ic(26,28,P('M2 8h15l5 6h20v26H2z','#ffcf4a')+R(2,18,40,22,'#ffe08a'),'posts') + ic(26,120,P('M22 42C4 28 0 22 2 13Q8 2 22 12Q36 2 42 13C44 22 40 28 22 42Z','#ff5fb0'),'besties') + ic(26,212,C(22,22,20,'#ffe44d')+C(15,17,3,'#1b2a6b')+C(29,17,3,'#1b2a6b')+'<path d="M11 26q11 13 22 0" fill="none" stroke="#1b2a6b" stroke-width="3"/>','mood')
      + this.win(100,60,236,300,'my_year.exe', R(112,100,212,190,'#fff') + T(218,193,78,String(D.year).slice(0,2),PX,400,'url(#chrome)','middle') + T(218,282,78,String(D.year).slice(2),PX,400,'url(#chrome)','middle') + this.btn(168,308,100,'play')) + this.win(30,410,280,140,`welcome back${D.name ? `, ${D.name}` : ''}`, Cap('cover',170,480,24,VT,400,'#1b2a6b','middle',255) + this.btn(75,502,80,'yay') + this.btn(185,502,80,'omg')); },
  year() { return this.sky() + this.win(20,30,320,170,cap('year'), T(180,130,86,n(D.views),PX,400,'#7a4df0','middle',270) + T(180,175,26,seenIn ? 'post views' : 'post views this year',VT,400,'#1b2a6b','middle'))
      + this.win(20,225,320,270,'months.chart', R(30,265,300,220,'#101a4a') + D.months.map((v,i)=>{ const k = Math.round(v/top*16); return [...Array(k)].map((_,j)=>R(39+i*24,446-j*11,19,9,i===peak?'#ff5fb0':'#5fe3e8')).join('') + T(48+i*24,476,19,M[i][0],VT,400,'#fff','middle'); }).join('')) + this.win(50,515,270,70,'top month', T(185,572,24,`${M[peak]}: ${n(top)} views`,VT,400,'#1b2a6b','middle',250)); },
  post() { return this.sky() + this.win(14,24,270,150,'alert') + this.win(34,50,270,150,'alert') + this.win(54,76,286,245,cap('post'), P('M85 128l24 42H61z','#ffcf4a') + R(83,143,4,14,'#1b2a6b') + R(83,160,4,4,'#1b2a6b') + T(118,145,24,'warning: too popular',VT,400,'#1b2a6b','start',210) + T(118,168,22,`posted ${D.post.day}`,VT,400,'#1b2a6b','start',210) + T(197,250,82,n(D.post.views),PX,400,'#ff2f94','middle',235) + this.btn(125,280,144,'views. wow'))
      + (D.post.outside ? this.win(20,350,320,96,'traffic', R(32,388,296,24,'#fff') + [...Array(Math.round(D.post.outside/4))].map((_,i)=>R(34+i*11.8,390,9.5,20,'#7a4df0')).join('') + T(180,436,22,`${D.post.outside}% from outside your network`,VT,400,'#1b2a6b','middle')) : '')
      + D.post.facts.filter(f => f[1] !== OUT).map(([v,l],i)=>this.win(20+i*170,470,150,112,l, T(95+i*170,553,36,v,PX,400,'#7a4df0','middle',115))).join(''); },
  people() { const face = (x,y,c) => C(x,y,14,c)+C(x-5,y-3,2,'#1b2a6b')+C(x+5,y-3,2,'#1b2a6b')+`<path d="M${x-7} ${y+4}q7 8 14 0" fill="none" stroke="#1b2a6b" stroke-width="2"/>`;
    return this.sky() + this.win(20,30,320,370,cap('people'), R(32,70,296,190,'#fff') + [...Array(32)].map((_,i)=>face(58+(i%8)*35,95+(i/8|0)*46,['#ffe44d','#ff8fc8','#5fe3e8','#b9a0ff'][(i*3+(i/8|0))%4])).join('') + T(180,338,62,n(D.followers),PX,400,'#ff2f94','middle') + T(180,380,26,D.followers === 1 ? 'new follower is online' : 'new followers are online',VT,400,'#1b2a6b','middle')) + this.win(40,430,280,130,'status', T(180,490,24,'your friends list is full of stars',VT,400,'#1b2a6b','middle',250) + this.btn(130,510,100,'aww')); },
  end() { return this.sky() + this.win(20,40,320,400,`${D.name || 'my'}_${D.year}.txt`, R(32,80,296,348,'#fff') + totals.map(([l,v],i)=>T(48,128+i*82,36,n(v),PX,400,['#ff2f94','#7a4df0','#0b8f9c','#1b2a6b'][i],'start',262) + T(48,154+i*82,23,l.toLowerCase(),VT,400,'#1b2a6b')).join('')) + this.win(40,465,280,115,'shut down', Cap('end',180,525,24,VT,400,'#1b2a6b','middle',250) + this.btn(75,540,90,'yes') + this.btn(195,540,90,'also yes')); },
},
city: {
  palm: (x,base,h,c) => `<path d="M${x} ${base}Q${x+h*.05} ${base-h*.5} ${x-h*.02} ${base-h}" fill="none" stroke="${c}" stroke-width="${Math.max(2.5,h*.035)}"/>` + [[-1,.25],[-.85,-.12],[-.4,-.35],[.4,-.35],[.85,-.12],[1,.25]].map(([a,b])=>{ const r = Math.min(46,10+h*.16), X = x-h*.02, Y = base-h; return P(`M${X} ${Y}Q${X+a*r*.5} ${Y+b*r-r*.38} ${X+a*r} ${Y+b*r}Q${X+a*r*.45} ${Y+b*r-r*.08} ${X} ${Y}Z`,c); }).join(''),
  sky: () => R(0,0,360,640,'url(#heat)'),
  town: (y) => [[0,70],[34,110],[62,60],[100,140],[138,85],[176,55],[205,120],[246,75],[280,150],[318,95]].map(([x,h])=>R(x,y-h,44,h+4,'#7a2368')).join(''),
  car: (x,y,s,c) => `<g transform="translate(${x} ${y}) scale(${s})">${P('M-48 34v18h20V34zM28 34v18h20V34z','#160b24')}${P('M-36 -6Q-30 -32 -20 -34H20Q30 -32 36 -6Z','#2b1445')}${P('M-30 -8Q-25 -27 -18 -28H18Q25 -27 30 -8Z','#8fd8e8')}${P('M-54 8Q-52 -8 -38 -8H38Q52 -8 54 8V38Q54 42 48 42H-48Q-54 42 -54 38Z',c)}${R(-49,6,22,10,'#ffe98a',3)}${R(27,6,22,10,'#ffe98a',3)}${R(-15,20,30,12,'#fff',2)}${R(-54,34,108,5,'#160b24')}</g>`,
  // Bold comic outline around everything inside.
  ink: (inner, w = 5) => `<g stroke="#160b24" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round" paint-order="stroke">${inner}</g>`,
  // The month's place on the map follows its order in the year. The route always ends at the biggest month.
  map(x, y, r) { const spot = i => [x-r*.62+i*r*.112, y+r*(i%2?-.12:.3)-i*r*.03], [px,py] = spot(peak), [sx,sy] = [x-r*.45, y+r*.62];
    return `<clipPath id="mini"><circle cx="${x}" cy="${y}" r="${r}"/></clipPath><g clip-path="url(#mini)">${R(x-r,y-r,2*r,2*r,'#4c2a6e')}${P(`M${x-r} ${y-r}H${x+r}V${y-r*.55}Q${x} ${y-r*.2} ${x-r} ${y-r*.6}Z`,'#5fe3e8')}`
      + [[-1,.62,1,.62],[-1,.1,1,-.1],[-.45,-1,-.45,1],[.5,-1,.5,1],[0,-.4,0,1]].map(([a,b,c,d])=>`<path d="M${x+a*r} ${y+b*r}L${x+c*r} ${y+d*r}" stroke="#8b66b5" stroke-width="7"/>`).join('')
      + `<path d="M${sx} ${sy}H${px}V${py}" fill="none" stroke="#ffe07a" stroke-width="6" stroke-linejoin="round"/></g><circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#160b24" stroke-width="6"/>`
      + P(`M${sx} ${sy-11}l9 19-9-5-9 5z`,'#fff') + C(px,py,11,'#ff3d7f') + at(ICONS.Star,px,py,13,24,'#fff'); },
  weekday: () => ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][new Date(Date.UTC(D.year, D.post.m-1, D.post.d)).getUTCDay()],
  cover() { const skin = '#b87850', shade = '#965c3a';
    return this.sky() + C(180,330,135,'#ffe07a') + '<rect width="360" height="480" fill="url(#half)" opacity=".1"/>' + this.town(470) + R(0,470,360,170,'#33184f') + this.palm(34,560,370,'#160b24') + this.palm(330,560,300,'#160b24')
      + this.ink(this.car(66,520,1,'#5fe3e8'),3)
      + this.ink(P('M62 645Q66 535 135 512L225 512Q294 535 298 645Z','#ff3d7f') + P('M146 508L180 575L214 508Z','#fff') + P('M135 512L150 500L180 575L160 645H120Z','#c91f60') + P('M225 512L210 500L180 575L200 645H240Z','#c91f60')
        + R(158,455,44,58,shade) + P('M130 385Q128 462 180 484Q232 462 230 385Q228 335 180 333Q132 335 130 385Z',skin)
        + P('M124 398Q98 372 112 340Q112 306 146 308Q166 284 196 298Q230 290 240 322Q264 342 248 370Q250 390 236 398Q234 366 214 358Q176 370 148 356Q130 366 124 398Z','#33184f')
        + P('M136 384H176V398Q172 416 156 416Q139 414 136 398Z','#160b24') + P('M184 384H224V398Q221 414 204 416Q188 416 184 398Z','#160b24'))
      + '<path d="M176 389h8M181 418q-5 12 3 13M162 449q20 11 38-5" fill="none" stroke="#160b24" stroke-width="4" stroke-linecap="round"/>' + P('M142 389h13l-9 16q-4-4-4-9zM190 389h13l-9 16q-4-4-4-9z','#ff9ec0')
      + this.ink(P('M262 645L270 555H322L340 645Z','#ff3d7f') + `<g transform="rotate(8 296 480)">${R(270,430,54,98,'#5fe3e8',8)}${R(277,440,40,72,'#fff',3)}</g>` + P('M268 560Q256 520 270 508Q282 502 284 516L316 512Q330 512 328 528Q332 548 322 560Z',skin)) + at(ICONS.Heart,299,474,28,24,'#ff3d7f')
      + this.ink(Cap('cover',180,88,64,KA,400,'#fff','middle',320),12) + this.ink(T(180,130,28,`${whose} story, ${D.year}`,BC,700,'#ffe07a','middle'),7); },
  year() { return this.sky() + C(275,290,50,'#ffe07a') + T(28,58,20,`Mission ${D.mission}`,BC,700,'#ffe07a') + Cap('year',28,88,29,BC,700,'#fff') + T(28,172,90,n(D.views),BC,700,'#fff','start',310) + T(28,202,25,seenIn ? 'views' : 'views this year',BC,700,'#fff') + this.town(470) + R(0,545,360,95,'#33184f') + D.months.map((v,i)=>this.palm(22+i*28.8,548,v/top*265,i===peak?'#fff':'#1c0d30')+T(22+i*28.8,572,18,M[i][0],BC,700,'#fff','middle')).join('') + this.map(90,292,62) + R(38,362,104,28,'#160b24',5) + T(90,382,18,`Go to ${M[peak]}`,BC,700,'#ffe07a','middle',94) + T(180,612,21,`Tallest palm: ${M[peak]}, ${n(top)} views`,BC,700,'#ffe07a','middle',325); },
  post() { const say = (x,y,w,h,c,words,col) => R(x,y,w,h,c,9) + words.map((t,i)=>T(x+9,y+20+i*19,17,t,BC,700,col,'start',w-18)).join('');
    return this.sky() + this.town(280) + this.palm(330,290,190,'#1c0d30') + R(0,280,360,360,'#33184f') + `<g transform="rotate(-4 180 110)">${R(-20,72,400,82,'#160b24')}${T(180,130,54,'Mission complete',KA,400,'#ffe07a','middle',325)}</g>` + T(28,212,20,`Mission ${D.mission}`,BC,700,'#ffe07a') + Cap('post',28,242,29,BC,700,'#fff','start',165,19)
      + T(24,375,98,n(D.post.views),BC,700,'#fff','start',152) + T(28,408,25,'views',BC,700,'#ff9ec0') + T(28,455,22,'Posted',BC,700,'#ff9ec0') + T(28,484,27,D.post.day,BC,700,'#fff','start',160)
      + `<g transform="rotate(5 272 360)">${this.ink(R(202,205,140,310,'#160b24',18))}${R(210,222,124,276,'#fbf4ff',8)}${R(210,222,124,34,'#7a2368',8)}${T(272,245,18,'The crew',BC,700,'#fff','middle')}`
      + say(216,268,44,28,'#e2d3f5',['Yo!'],'#160b24') + say(216,303,104,48,'#e2d3f5',[`${n(D.post.views)} views`,'on your post?!'],'#160b24') + say(262,361,66,28,'#ff3d7f',['easy.'],'#fff') + say(216,398,108,48,'#e2d3f5',D.months ? [`${M[peak]} is`,'your city now'] : ['The city is','talking'],'#160b24') + R(216,460,112,28,'#ece4f7',14) + T(228,479,16,'Message',BC,700,'#6b5a80') + '</g>'
      + R(28,535,304,2,'#7a2368') + D.post.facts.map(([v,l],i)=>[v,l,[62,170,285][i]]).map(([v,l,x])=>T(x,580,40,v,BC,700,'#ffe07a','middle')+T(x,606,18,l,BC,700,'#fff','middle',110)).join(''); },
  people() { return this.sky() + this.town(210) + R(0,210,360,430,'#33184f') + P('M130 210H230L420 640H-60Z','#4c2a6e') + this.car(160,240,.38,'#5fe3e8') + this.car(205,262,.5,'#ffe07a') + this.car(140,302,.72,'#b98cff') + this.car(228,352,.95,'#5fd39a') + this.car(125,425,1.25,'#ff3d7f') + T(28,50,20,`Mission ${D.mission}`,BC,700,'#ffe07a') + Cap('people',28,80,29,BC,700,'#fff') + R(0,490,360,150,'#160b24') + T(28,572,86,n(D.followers),BC,700,'#ffe07a') + T(160,545,25,D.followers === 1 ? 'new follower' : 'new followers',BC,700,'#fff','start',185) + T(160,574,22,'riding with you',BC,700,'#ff9ec0','start',185); },
  end() { return this.sky() + this.town(640) + this.palm(330,640,300,'#1c0d30') + `<rect width="360" height="640" fill="#160b24" opacity=".72"/>` + Cap('end',28,90,50,KA,400,'#fff','start',300) + ['Stats','Map','Crew'].map((s,i)=>R(28+i*104,115,96,36,i?'#4c2a6e':'#ff3d7f')+T(76+i*104,140,22,s,BC,700,'#fff','middle')).join('') + totals.map(([l,v],i)=>R(28,170+i*82,304,72,'#33184f') + T(44,215+i*82,23,l,BC,700,'#fff') + T(316,221+i*82,44,n(v),BC,700,'#ffe07a','end',165)).join('') + T(28,550,24,[D.name, D.year].filter(Boolean).join(', '),BC,700,'#fff') + T(28,590,24,`Mission ${D.mission}: ${D.year+1}`,BC,700,'#ff9ec0'); },
},
};

// ---------- Custom cards ----------
// The colours of the card being made. They can change from card to card.
function colours() {
  const i = deck.length, { bg, bg2, hi } = opts;
  if (opts.change === 'Swap' && opts.back !== 'Photo' && i % 2) return { bg: hi, bg2: turn(hi, 30), hi: bg };
  if (opts.change === 'Rainbow') return { bg: turn(bg, i*40), bg2: turn(bg2, i*40), hi: turn(hi, i*40) };
  return { bg, bg2, hi };
}
function pattern(h, fg) {
  const o = .2 * opts.strength / 50, conf = SHAPES[opts.shape] || SHAPES.Circle; let s = '';
  if (opts.pattern === 'Dots') for (let y=0;y<23;y++) for (let x=0;x<13;x++) s += C(x*30+(y%2)*15,y*30,4,h,o);
  if (opts.pattern === 'Stripes') for (let i=-16;i<16;i+=2) s += P(`M${i*26} 640L${i*26+640} 0h26L${i*26+26} 640Z`,h,`opacity="${o*.8}"`);
  if (opts.pattern === 'Grid') { for (let i=0;i<=360;i+=30) s += `<path d="M${i} 0V640" stroke="${h}" opacity="${o*1.4}"/>`; for (let i=5;i<=640;i+=30) s += `<path d="M0 ${i}H360" stroke="${h}" opacity="${o*1.4}"/>`; }
  if (opts.pattern === 'Waves') for (let i=0;i<4;i++) s += P(`M0 ${430+i*55}Q90 ${385+i*55} 180 ${430+i*55}T360 ${430+i*55}V640H0Z`,h,`opacity="${o*.7}"`);
  if (opts.pattern === 'Rays') for (let i=0;i<12;i++) s += P('M180 320L140 -420H220Z',h,`opacity="${o*.8}" transform="rotate(${i*30} 180 320)"`);
  if (opts.pattern === 'Confetti') { seed = 17; for (let i=0;i<60;i++) s += at(conf,rnd()*360,rnd()*640,8+rnd()*12,100,i%3?h:fg,o*1.2,rnd()*90); }
  if (opts.pattern === 'Checks') for (let y=0;y<16;y++) for (let x=y%2;x<9;x+=2) s += `<rect x="${x*40}" y="${y*40}" width="40" height="40" fill="${h}" opacity="${o*.7}"/>`;
  if (opts.pattern === 'Rings') for (let i=1;i<9;i++) s += `<circle cx="180" cy="320" r="${i*46}" fill="none" stroke="${h}" stroke-width="7" opacity="${o}"/>`;
  // Made bigger from the middle, so it always reaches the edges.
  return s && `<g transform="translate(180 320) scale(${opts.scale/100}) translate(-180 -320)">${s}</g>`;
}
function frame(c) {
  const box = (a, w) => `<rect x="${a}" y="${a}" width="${360-2*a}" height="${634-2*a-(12-a)}" fill="none" stroke="${c}" stroke-width="${w}"/>`;
  if (opts.frame === 'Line') return box(12,2.5);
  if (opts.frame === 'Double') return box(8,4) + box(15,1.5);
  if (opts.frame === 'Corners') return ['M12 60V12H60','M300 12H348V60','M348 562V610H300','M60 610H12V562'].map(d=>`<path d="${d}" fill="none" stroke="${c}" stroke-width="5"/>`).join('');
  return '';
}
// Everything the custom cards share.
function kit() {
  const [fam,W,l] = FONTS[opts.font], [fam2,,l2] = FONTS[opts.small] || [fam,W,l], { bg, bg2, hi } = colours();
  const behind = opts.back === 'Fade' ? [bg, bg2] : bg, fg = readable(opts.fg, behind), onHi = readable(bg,hi,3), S = SHAPES[opts.shape];
  const on = S ? onHi : readable(hi, behind, 3); // without a shape, things sit straight on the background
  const ground = opts.back === 'Fade' ? R(0,0,360,640,`fade(${bg} ${bg2} ${opts.way})`) : opts.back === 'Photo' ? R(0,0,360,640,bg) + `<image/><rect width="360" height="640" fill="${bg}" opacity="${opts.tint/100}"/>` : R(0,0,360,640,bg);
  // The icon, or the person's emoji, with its middle at x, y.
  const Ic = (x, y, s, c) => opts.icon === 'Emoji' ? `<text x="${x}" y="${y+s*.35}" style="font:400 ${s*.95}px 'Segoe UI Emoji','Apple Color Emoji','Noto Color Emoji',sans-serif" fill="${c}" text-anchor="middle">${esc(opts.emoji)}</text>` : ICONS[opts.icon] ? at(ICONS[opts.icon],x,y,s,24,c) : '';
  return { f: `"${fam}",sans-serif`, g: `"${fam2}",sans-serif`, W, L: l2, fg, hi, on, onHi, strong: readable(hi, behind, 3), Ic, S, base: `<g data-m="still">${ground}${pattern(hi, fg)}${frame(fg)}</g>` };
}
function custom(kind) {
  const { f, g, W, L, fg, hi, on, onHi, strong, Ic, S, base } = kit(), who = [D.name, D.year].filter(Boolean).join(', ');
  if (kind === 'cover') {
    const title = opts.title.trim() || 'My year', t = lines(title,50,f,W,300).slice(0,3);
    if (opts.layout === 'Poster') return base + (S || opts.icon !== 'None' ? at(S,262,168,350,100,hi) + Ic(245,175,135,on) : T(28,190,170,D.year,f,W,strong,'start',304)) + t.map((l,i)=>T(28,580-(t.length-i)*56,54,l,f,W,fg,'start',304)).join('') + T(28,582,25,who,g,L,fg,'start',304);
    if (opts.layout === 'Panel') return base + moving('pop', R(28,80,304,400,hi,26)) + Ic(180,185,120,onHi) + t.map((l,i)=>T(180,460-(t.length-i)*50,46,l,f,W,onHi,'middle',270)).join('') + T(180,545,27,who,g,L,fg,'middle',300);
    return base + at(S,180,215,270,100,hi) + Ic(180,215,112,on) + t.map((l,i)=>T(180,440+i*52,50,l,f,W,fg,'middle',310)).join('') + T(180,452+t.length*52,25,who,g,L,fg,'middle',300);
  }
  if (kind === 'year') return base + T(30,85,27,cap('seen'),g,L,fg,'start',300) + T(30,170,84,n(D.views),f,W,fg,'start',300) + T(30,206,27,'times',g,L,fg)
    + D.months.map((v,i)=>{ const x=41+i*25.3, y=550-v/top*215; return moving('grow', R(x-3,y,6,550-y,i===peak?hi:fg,3)) + at(S,x,y,i===peak?38:21,100,i===peak?hi:fg) + T(x,580,14,M[i][0],f,W,fg,'middle'); }).join('') + T(30,605,17,`Biggest month: ${M[peak]}, ${n(top)}`,g,L,fg,'start',300);
  if (kind === 'post') { const panel = opts.layout === 'Panel', c = panel ? onHi : S ? on : fg;
    return base + T(180,75,28,cap('post'),f,W,fg,'middle',300) + T(180,108,23,D.post.day,g,L,fg,'middle') + (panel ? moving('pop', R(28,140,304,280,hi,26)) : at(S,180,285,310,100,hi)) + T(180,302,70,n(D.post.views),f,W,c,'middle',205) + T(180,336,24,'views',g,L,c,'middle') + (D.post.outside ? T(180,480,19,`${D.post.outside}% from outside my network`,g,L,fg,'middle') : '') + spread(180,300).map(([v,l,x])=>T(x,550,50,v,f,W,fg,'middle',130)+T(x,580,19,l,g,L,fg,'middle')).join(''); }
  if (kind === 'people') return base + [...Array(20)].map((_,i)=>{ const x = 54+(i%5)*63, y = 80+(i/5|0)*62, c = i%3?fg:hi; return Ic(x,y,42,c) || at(S || SHAPES.Circle,x,y,42,100,c); }).join('') + T(30,430,104,n(D.followers),f,W,fg,'start',300) + Cap('people',30,515,24,g,L,fg,'start',300) + T(30,468,28,D.followers === 1 ? 'new follower' : 'new followers',g,L,fg);
  if (opts.layout !== 'Badge') return customList({ title: D.name || 'My year', rows: totals.map(([label,v])=>({ label, value: n(v) })), note: cap('end') });
  return base + T(30,85,38,D.name || 'My year',f,W,fg,'start',300) + Cap('end',30,120,24,g,L,fg,'start',300) + totals.map(([l,v],i)=>at(S,64,200+i*98,72,100,hi) + Ic(64,200+i*98,30,on) + T(116,207+i*98,46,n(v),f,W,fg,'start',215) + T(116,231+i*98,18,l,g,L,fg,'start',215)).join('');
}

function customStat(k) {
  const { f, g, W, L, fg, hi, on, onHi, Ic, S, base } = kit();
  if (opts.layout === 'Poster') return base + at(S,275,490,230,100,hi) + Ic(270,490,95,on) + wrap(k.title,28,78,32,f,W,fg,'start',304,2) + T(28,265,135,n(k.n),f,W,fg,'start',304) + T(28,303,28,k.unit,g,L,fg,'start',304) + (k.note ? wrap(k.note,28,343,20,g,L,fg,'start',304,2) : '');
  if (opts.layout === 'Panel') return base + wrap(k.title,180,78,32,f,W,fg,'middle',300,2) + moving('pop', R(28,145,304,320,hi,26)) + Ic(180,212,72,onHi) + T(180,365,100,n(k.n),f,W,onHi,'middle',270) + T(180,410,26,k.unit,g,L,onHi,'middle',270) + (k.note ? wrap(k.note,180,515,22,g,L,fg,'middle',300,3) : '');
  return base + wrap(k.title,180,78,32,f,W,fg,'middle',300,2) + at(S,180,225,190,100,hi) + Ic(180,225,80,on) + T(180,420,96,n(k.n),f,W,fg,'middle',300) + T(180,458,27,k.unit,g,L,fg,'middle',300) + (k.note ? wrap(k.note,180,530,22,g,L,fg,'middle',300,3) : '');
}
function customList(k) {
  const { f, g, W, L, fg, hi, on, onHi, strong, Ic, S, base } = kit(), h = rowHeight(k, 430), poster = opts.layout === 'Poster';
  const row = (r, i) => {
    const y = 170+i*h, mid = 140+i*h+h/2;
    if (opts.layout === 'Panel') return moving('pop', R(28,140+i*h,304,h-10,hi,Math.min(18,h/4))) + (r.value ? label(46,mid+2,21,r.label,g,L,onHi,155)+T(314,mid+6,36,r.value,f,W,onHi,'end',105) : wrap(r.label,46,mid-4,19,g,L,onHi,'start',268,2));
    if (poster) return R(28,140+i*h,304,2,fg) + (r.value ? T(28,mid+8,Math.min(48,h*.55),r.value,f,W,strong,'start',135)+label(172,mid+4,20,r.label,g,L,fg,160) : wrap(r.label,28,mid,21,g,L,fg,'start',300,2));
    const x = S || Ic(0,0,1,on) ? 100 : 30; // no gap where there is neither shape nor icon
    return at(S,58,y,58,100,hi) + Ic(58,y,25,on) + (r.value ? T(x,y+6,36,r.value,f,W,fg,'start',230)+T(x,y+28,19,r.label,g,L,fg,'start',235) : wrap(r.label,x,y-2,20,g,L,fg,'start',330-x,2));
  };
  return base + wrap(k.title,30,80,34,f,W,fg,'start',300,2) + k.rows.map(row).join('') + (k.note ? T(30,601,19,k.note,g,L,fg,'start',300) : '');
}

// ---------- Cards for everything else, in each theme's style ----------
// stat: one big number. list: a few rows, with or without a value.
const wrap = (str, x, y, s, f, w, c, a, max, most = 3) => {
  const all = lines(str, s, f, w, max), shown = all.slice(0, most);
  if (all.length > most) shown[most-1] = shown[most-1].replace(/[\s:,.]*$/, '…');
  return shown.map((l,i) => T(x, y+i*s*1.2, s, l, f, w, c, a, max)).join('');
};
// A row's label. Long ones go onto two lines so they stay readable.
const label = (x, y, s, str, f, w, c, max) => wide(str, s, f, w) <= max ? T(x, y, s, str, f, w, c, 'start', max) : wrap(str, x, y-s*.45, s*.82, f, w, c, 'start', max, 2);
const rowHeight = (k, room) => Math.min(k.rows.length < 3 ? 190 : 120, room/k.rows.length);
const more = {
movie: {
  stat: (k) => R(0,0,360,640,'#7d0f1c') + P('M128 640L160 505H200L232 640Z','#c9243a') + R(0,500,360,6,'#2a0509') + wrap(k.title,180,82,38,AN,400,'#fff3e2','middle',310,2) + R(28,150,304,250,'#15080a',10) + R(46,168,268,214,'#fff3e2')
    + [...Array(13)].map((_,i)=>C(37+i*23.9,159,4,'#ffd98a')+C(37+i*23.9,391,4,'#ffd98a')).join('') + [...Array(9)].map((_,i)=>C(37,182+i*23.5,4,'#ffd98a')+C(323,182+i*23.5,4,'#ffd98a')).join('')
    + T(180,290,96,n(k.n),AN,400,'#2a0509','middle',245) + T(180,335,26,k.unit,AN,400,'#7d0f1c','middle',245) + (k.note ? wrap(k.note,180,440,22,AN,400,'#ffb7a1','middle',310,2) : ''),
  list: (k) => R(0,0,360,640,'#15080a') + [...Array(17)].map((_,i)=>R(8,12+i*38,18,22,'#fff3e2',4)+R(334,12+i*38,18,22,'#fff3e2',4)).join('') + wrap(k.title,180,72,36,AN,400,'#fff3e2','middle',280,2)
    + k.rows.map((r,i)=>{ const h = rowHeight(k, 440), y = 140+i*h; return R(40,y,280,h-10,i%2?'#7d0f1c':'#c9243a') + (r.value ? label(54,y+h/2+4,24,r.label,AN,400,'#fff3e2',155)+T(306,y+h/2+8,40,r.value,AN,400,'#fff3e2','end',90) : wrap(r.label,54,y+h/2-4,20,AN,400,'#fff3e2','start',252,2)); }).join('') + (k.note ? T(180,608,20,k.note,AN,400,'#ffb7a1','middle',280) : ''),
},
newspaper: {
  stat: (k) => paper(T(180,62,34,k.title,OS,700,'#111','middle',320) + R(20,78,320,2,'#111') + R(20,100,320,190,'#c8102e') + T(180,232,118,n(k.n),OS,700,'#fff','middle',290) + T(180,270,24,k.unit,OS,400,'#fff','middle',290) + R(20,310,320,70,'url(#half)') + (k.note ? wrap(k.note,20,430,30,OS,700,'#111','start',320,3) : wrap('More on this story as it develops.',20,430,30,OS,700,'#111','start',320)) + R(20,545,320,1,'#111') + T(180,585,18,`${D.year} edition`,OS,400,'#111','middle')),
  list: (k) => paper(T(180,62,34,k.title,OS,700,'#111','middle',320) + R(20,78,320,2,'#111') + k.rows.map((r,i)=>{ const h = rowHeight(k, 430), y = 90+i*h; return (r.value ? label(20,y+h/2+8,24,r.label,OS,400,'#111',200)+T(340,y+h/2+12,42,r.value,OS,700,i?'#111':'#c8102e','end',110) : wrap(r.label,20,y+h/2,22,OS,i?400:700,'#111','start',320,2)) + R(20,y+h,320,1,'#111'); }).join('') + (k.note ? wrap(k.note,180,570,20,OS,400,'#111','middle',320,2) : '')),
},
night: {
  stat: (k) => { seed = k.title.length*13+3; return R(0,0,360,640,'url(#dusk)') + [...Array(55)].map(()=>C(rnd()*360,rnd()*420,.6+rnd()*1.4,'#fff',.6)).join('') + C(245,215,62,'#ffb49a') + P('M190 245A62 62 0 0 0 302 191A74 74 0 0 1 190 245Z','#d9806c') + '<path d="M150 252Q250 262 340 172" fill="none" stroke="#fff4dc" stroke-width="7" stroke-linecap="round"/>'
    + wrap(k.title,30,75,28,JO,700,'#fff','start',300,2) + T(30,410,110,n(k.n),JO,700,'#fff','start',300) + T(30,446,27,k.unit,JO,400,'#fff','start',300) + P('M0 500Q110 455 220 498T360 480V640H0Z','#0a1f33') + (k.note ? wrap(k.note,30,550,22,JO,400,'#ffcbb8','start',300,2) : ''); },
  list: (k) => { seed = k.title.length*17+5; return R(0,0,360,640,'url(#deep)') + [...Array(45)].map(()=>C(rnd()*360,rnd()*640,.6+rnd(),'#fff',.4)).join('') + wrap(k.title,30,75,32,JO,700,'#fff','start',300,2)
    + k.rows.map((r,i)=>{ const h = rowHeight(k, 400), y = 172+i*h; return P(`M42 ${y-2}l5 14 14 5-14 5-5 14-5-14-14-5 14-5z`,i?'#8fc3dd':'#ffb49a') + (r.value ? T(72,y+16,40,r.value,JO,700,'#fff','start',250)+T(72,y+40,20,r.label,JO,400,'#cfe6f5','start',260) : wrap(r.label,72,y+20,21,JO,400,'#fff','start',260,2)); }).join('') + (k.note ? T(30,600,20,k.note,JO,400,'#ffcbb8','start',300) : ''); },
},
y2k: {
  stat: (k) => { const y = themes.y2k; return y.sky() + y.win(36,40,270,150,'loading') + y.win(20,80,320,260,k.title, T(180,215,72,n(k.n),PX,400,'#ff2f94','middle',280) + T(180,262,28,k.unit,VT,400,'#1b2a6b','middle',290) + y.btn(120,290,120,'nice')) + (k.note ? y.win(40,390,280,130,'fun fact', wrap(k.note,180,450,25,VT,400,'#1b2a6b','middle',255,3)) : ''); },
  list: (k) => { const y = themes.y2k; return y.sky() + y.win(20,40,320,500,k.title, R(32,80,296,448,'#fff') + k.rows.map((r,i)=>{ const h = rowHeight(k, 440), Y = 84+i*h; return (i%2 ? '' : R(32,Y-4,296,h,'#ece8fb')) + (r.value ? label(44,Y+h/2+4,25,r.label,VT,400,'#1b2a6b',160)+T(318,Y+h/2+8,28,r.value,PX,400,['#ff2f94','#7a4df0'][i%2],'end',108) : wrap(r.label,44,Y+h/2-4,23,VT,400,'#1b2a6b','start',275,2)); }).join('')) + (k.note ? T(180,580,23,k.note,VT,400,'#1b2a6b','middle',320) : ''); },
},
city: {
  stat: (k) => { const c = themes.city; return c.sky() + c.town(500) + c.palm(330,545,330,'#1c0d30') + R(0,540,360,100,'#33184f') + T(28,58,20,`Mission ${k.mission}`,BC,700,'#ffe07a') + T(28,88,29,k.title,BC,700,'#fff','start',300) + R(80,370,12,175,'#160b24') + R(228,370,12,175,'#160b24')
    + c.ink(R(24,150,272,225,'#ff3d7f',6),8) + T(160,275,110,n(k.n),BC,700,'#fff','middle',240) + T(160,322,30,k.unit,BC,700,'#ffe07a','middle',240) + [60,160,260].map(x=>R(x-14,138,28,10,'#ffe07a',3)).join('') + (k.note ? wrap(k.note,180,575,22,BC,700,'#ffe07a','middle',320,2) : ''); },
  list: (k) => { const c = themes.city; return c.sky() + c.town(640) + `<rect width="360" height="640" fill="#160b24" opacity=".72"/>` + T(28,58,20,`Mission ${k.mission}`,BC,700,'#ffe07a') + T(28,92,33,k.title,BC,700,'#fff','start',300)
    + k.rows.map((r,i)=>{ const h = rowHeight(k, 440), y = 125+i*h; return R(28,y,304,h-10,'#33184f') + R(28,y,6,h-10,'#ff3d7f') + (r.value ? label(48,y+h/2+3,24,r.label,BC,700,'#fff',175)+T(318,y+h/2+9,42,r.value,BC,700,'#ffe07a','end',90) : wrap(r.label,48,y+h/2-3,21,BC,700,'#fff','start',270,2)); }).join('') + (k.note ? T(28,598,21,k.note,BC,700,'#ff9ec0','start',300) : ''); },
},
};

// What each theme calls the extra cards. Custom uses plain titles.
const titles = {
  movie: { seen:'The box office', reach:'Seen in cinemas', engage:'The applause', views:'Caught on camera', connections:'New in the cast', companies:'The studios', invites:'Casting calls', courses:'The training montage', activity:'Behind the scenes', audience:'In the audience' },
  newspaper: { seen:'Hot off the press', reach:'Circulation', engage:'Letters to the editor', views:'Seen about town', connections:'Society pages', companies:'Business pages', invites:'The post bag', courses:'Education', activity:'Daily life', audience:'Our readers' },
  night: { seen:'Shining bright', reach:'Your light travelled far', engage:'Signals back', views:'Spotted by stargazers', connections:'New in your orbit', companies:'Their home planets', invites:'Signals sent and received', courses:'Learning by starlight', activity:'Light you gave', audience:'Who looks up at you' },
  y2k: { seen:'counter.exe', reach:'reach.exe', engage:'reactions.exe', views:'whos_looking.exe', connections:'new_buddies.exe', companies:'companies.xls', invites:'inbox.exe', courses:'homework.doc', activity:'activity.log', audience:'about_your_fans.txt' },
  city: { seen:'Operation: Get Noticed', reach:'Cover the Map', engage:'Make Some Noise', views:'Eyes on You', connections:'Meet the Locals', companies:'Know the Blocks', invites:'The Exchange', courses:'Street Smarts', activity:'Stay Active', audience:'Who Runs With You' },
  custom: WORDS,
};

// The captions of the cards each theme draws in its own way.
const openers = {
  movie: { cover:'THE MOVIE', year:'Act one: the city notices', post:'THE CLIMAX', people:'Now showing to a full house', end:'THE END' },
  newspaper: { cover:'The Yearly Post', year:'Weather report', post:'One post stops the presses', people:'Classifieds', end:'Final edition' },
  night: { cover:'in the stars', year:'Your constellation', post:'A shooting star', people:'', end:`Next rising: ${D.year+1}` },
  y2k: { cover:'your year is ready', year:'counter.exe', post:'post_blew_up.exe', people:'new_friends.exe', end:`save ${D.year} and continue?` },
  city: { cover:'Sunset City', year:'Operation: Get Noticed', post: D.post ? `The ${themes.city.weekday()} Post` : '', people:'Build the Crew', end:'Game paused' },
  custom: { cover:'My year', people:'', end:`${D.year} on LinkedIn` },
};
const usual = k => openers[name][k] ?? titles[name][k] ?? '';

const plural = (v, one, many) => v === 1 ? one : many;
const date = p => `${p.d} ${M[p.m-1]}`;
const deck = [];
const add = (key, label, art) => deck.push({ key, label: mine(key) && !(own && key === 'cover') ? `${mine(key)}. ${label}` : label, art, ink: own ? kit().fg : '' });
let mission = 0;
const own = name === 'custom', drawn = own ? null : themes[name], extra = own ? { stat: customStat, list: customList } : more[name];
const special = (kind, label) => { if (kind !== 'cover' && kind !== 'end') mission++; D.mission = kind === 'end' ? mission + 1 : mission; add(own && kind === 'year' ? 'seen' : kind, label, own ? custom(kind) : drawn[kind]()); };
const stat = (key, count, unit, note) => { mission++; add(key, `${titles.custom[key]}: ${n(count)} ${unit}.${note ? ` ${note}.` : ''}`, extra.stat({ title: cap(key), n: count, unit, note, mission })); };
const list = (key, rows, note) => { mission++; add(key, `${titles.custom[key]}: ${rows.map(r => r.value ? `${r.label}, ${r.value}` : r.label).join('; ')}.${note ? ` ${note}.` : ''}`, extra.list({ title: cap(key), rows, note, mission })); };

special('cover', `${whose} ${D.year} on LinkedIn.`);
if (D.views && D.months) special('year', `Posts seen ${n(D.views)} times. Biggest month: ${M[peak]}, ${n(top)}.`);
else if (D.views) stat('seen', D.views, plural(D.views,'time','times'));
if (d.reach) { const p = d.reachPeriod; stat('reach', d.reach, plural(d.reach,'person reached','people reached'), p && `${date(p.from)} ${p.from.y} to ${date(p.to)} ${p.to.y}`); }
if (D.post) special('post', `Standout post, ${D.post.day}: ${n(D.post.views)} views${D.post.facts.map(f => `, ${f[0]} ${f[1]}`).join('')}.`);
if (d.engagements) stat('engage', d.engagements, plural(d.engagements,'engagement','engagements'), d.bestDay && `Best day: ${date(d.bestDay.date)}, ${n(d.bestDay.impressions)} ${plural(d.bestDay.impressions,'impression','impressions')}`);
if (d.views) stat('views', d.views, plural(d.views,'profile view','profile views'), d.viewsPeriod === '90' ? 'In the last 90 days' : `In ${D.year}`);
if (d.connections) { const by = d.connectionsByMonth, k = by && by.indexOf(Math.max(...by)); stat('connections', d.connections, plural(d.connections,'new connection','new connections'), by && `Most in ${M[k]}: ${n(by[k])}`); }
if (d.companies?.length) list('companies', d.companies.map(c => ({ label: c.label, value: n(c.count) })), 'New connections by company');
if (d.invitesSent || d.invitesReceived) list('invites', [{ label: 'Sent', value: n(d.invitesSent || 0) }, { label: 'Received', value: n(d.invitesReceived || 0) }]);
if (d.courses) list('courses', d.courseTitles.map(label => ({ label })), `${n(d.courses)} ${plural(d.courses,'course','courses')} watched this year`);
const did = [['posts','post','posts'],['comments','comment','comments'],['reactions','reaction','reactions'],['follows','company followed','companies followed']].filter(([k]) => d[k]).map(([k,one,many]) => ({ n: d[k], label: plural(d[k],one,many) }));
if (did.length === 1) stat('activity', did[0].n, did[0].label);
if (did.length > 1) list('activity', did.map(a => ({ label: a.label, value: n(a.n) })));
if (D.followers) special('people', `${n(D.followers)} new ${plural(D.followers,'follower','followers')}.`);
if (d.audience?.length) list('audience', d.audience.map(a => ({ label: a.label, value: a.percent })), 'Share of all your followers');
if (totals.length) special('end', `${D.year} in short: ${totals.map(([l,v]) => `${n(v)} ${l.toLowerCase()}`).join(', ')}.`);

const foot = own ? ['', 634, FG] : { movie:['#fff3e2',634,FG], newspaper:['#111',634,FG], night:['#fff',634,FG], y2k:['#fff',627,FG], city:['#fff',634,FG] }[name];
return deck.map(({ key, label: said, art, ink }, i) => {
  // Analytics for part of the year show their dates in the footer, larger than usual, so no card passes them off as a whole year.
  const when = dates[key], line = footer => when ? (name === 'y2k' ? when : [when, footer].filter(Boolean).join('  |  ')) : footer;
  const svg = footer => `<svg xmlns="http://www.w3.org/2000/svg" data-count="${i ? 1 : 0}">${art}<g data-m="still">${T(name === 'y2k' && when ? 192 : 180,foot[1],when ? 13 : 10,line(footer),foot[2],600,ink || foot[0],'middle',name === 'y2k' ? 200 : 330)}</g></svg>`;
  return { key, usual: usual(key), label: when ? `${said} ${when}.` : said, svg, time: opts.motion === 'None' ? 0 : PACES[opts.pace],
    paint: (ctx, footer, t) => WrappedSvg.paint(ctx, svg(footer), t, opts.motion) };
});
}

globalThis.WrappedThemes = { NAMES, FONTS, PALETTES, SHAPES, ICONS, PATTERNS, LAYOUTS, FRAMES, BACKS, WAYS, CHANGES, MOTIONS, PACES, WORDS, LOOKS, START, isValid, clean, noNumbers, readable, turn, faces, build };
})();
