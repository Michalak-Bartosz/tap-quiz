// Builds the design system files (tokens, fonts, bundle.css, component previews, icons, logos, README)
// from the app's own sources into dist/design-system/project. Run: node scripts/design-system/build.mjs
// With --check it writes nothing into the repo and fails when the committed design-system/ is out of date.
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { screenCards } from './screen-cards.mjs';

const repo = fileURLToPath(new URL('../..', import.meta.url));
const check = process.argv.includes('--check');
const out = check ? fs.mkdtempSync(path.join(os.tmpdir(), 'design-system-')) : path.join(repo, 'dist/design-system/project');
fs.rmSync(out, { recursive: true, force: true });
const git = (args) => execSync(`git ${args}`, { cwd: repo }).toString().trim();
const commit = git('rev-parse --short HEAD');
const branch = git('rev-parse --abbrev-ref HEAD');
const w=(p,t)=>{const f=path.join(out,p);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,t);};
const r=p=>fs.readFileSync(path.join(repo,p),'utf8');
const css=r('src/styles/tokens.css').replace(/\r/g,'');
const block=sel=>{const i=css.indexOf('\n'+sel+' {');const s=css.indexOf('{',i)+1,e=css.indexOf('\n}',s);const m={};
 for(const x of css.slice(s,e).replace(/\/\*[\s\S]*?\*\//g,'').matchAll(/--([\w-]+):\s*([^;]+);/g))m[x[1]]=x[2].trim();return m;};
const light=block(':root'),dark=block(":root[data-theme='dark']"),pl=block(":root[data-projector='on']"),pd=block(":root[data-projector='on'][data-theme='dark']");
const themes={light,dark:{...light,...dark},projector:{...light,...pl},'projector-dark':{...light,...dark,...pl,...pd}};
const isColor=v=>/^(#|rgba?\()/.test(v)||/^var\(--[\w-]+\)$/.test(v);
const usage={surface:'Page background.',card:'Cards, panels, topbar, inputs in menus.',low:'Quiet fills: banners, hover, skeletons.',container:'Tonal tier above low.',high:'Tracks (progress, countdown ring), count badges.',
ink:'Body and heading text on surface, card and low. Selected and correct outlines.',muted:'Secondary text, hints and labels on surface and card.',line:'1px borders and dividers.',
primary:'Deep Jade (mint in dark). Links, eyebrows, focus ring, quiet emphasis on surface, card and primary-soft.','primary-hover':'Hover on primary.','primary-soft':'Tint behind primary text: pills, selected option.',
secondary:'Persimmon. Clock, connecting state, warnings; text on secondary-soft.','secondary-soft':'Tint behind secondary and danger text.',success:'Positive text and marks.','success-soft':'Background of the correct-answer reveal.',
danger:'Errors and destructive actions.','danger-soft':'Faint danger tint.','option-a':'Answer A (triangle). White badge and on-option text.','option-b':'Answer B (diamond).','option-c':'Answer C (circle).','option-d':'Answer D (square).',
'on-option':'Text on option-a, option-b, option-c and option-d.','ink-light':'Fixed dark text on white. Dark theme also uses it for the urgent clock and danger button.','state-correct':'Correct answer state.','state-wrong':'Wrong answer state.','state-selected':'Selected ring.',accent:'Declared for range sliders; ui/forms.css overrides sliders to primary.',
'jade-900':'Brand jade: logo tile gradient end, light primary button, text selection.','jade-700':'Logo tile gradient start, button hover.','mint-300':'Dark-theme primary button fill, with jade-950 text.','jade-950':'Text on mint-300.','status-live':'Live connection dot.',scrim:'Dialog backdrop.'};
const groupUse=n=>/^avatar/.test(n)?'Player avatar tile.':/^medal|^podium|trophy/.test(n)?'Podium and medals.':/shadow|black-a|white-a|clay|gold|jade-a|live-a|mint-a|secondary-a|danger-a/.test(n)?'Translucent tint for shadows, glows and hairlines.':'Fixed palette value, same in light and dark.';
// Where each variable is painted, so a usage note never guesses.
const sheets=fs.readdirSync(path.join(repo,'src'),{recursive:true}).map(f=>String(f).replace(/\\/g,'/')).filter(f=>f.endsWith('.css')&&!/tokens\.css$/.test(f)).sort();
const used={};
for(const f of sheets)for(const rule of r('src/'+f).replace(/\/\*[\s\S]*?\*\//g,'').matchAll(/([^{}]+)\{([^{}]*)\}/g))
 for(const v of rule[2].matchAll(/var\(--([\w-]+)/g)){const sel=rule[1].trim().split(/,(?![^(]*\))/)[0].replace(/:root\[[^\]]+\]\s*/g,'').replace(/\s+/g,' ').trim();if(sel)(used[v[1]]??=new Set()).add(sel);}
const where=n=>{const s=[...(used[n]??[])];return s.length?`Used by ${s.slice(0,3).join(', ')}${s.length>3?` and ${s.length-3} more`:''}.`:'Not used by any stylesheet.';};
const semantic=/^(surface|card|low|container|high|ink|muted|line|primary|secondary|success|danger|option-|on-option|state-)/;
const note=(n,text)=>semantic.test(n)||n==='ink-light'?text:/^art-/.test(n)?'Quiz artwork gradient chosen by the quiz author; not for UI.':/-a\d+$|^shadow|^scrim/.test(n)?`Translucent tint, not for new UI. ${where(n)}`:`${text?text+' ':'Fixed in every theme. '}${where(n)}`;
const colors=[],names=Object.keys(light).filter(n=>isColor(light[n]));
const sem=['surface','card','low','container','high','ink','muted','line','primary','primary-hover','primary-soft','secondary','secondary-soft','success','success-soft','danger','danger-soft','option-a','option-b','option-c','option-d','on-option','state-correct','state-wrong','state-selected'];
const rank=n=>sem.indexOf(n)>=0?sem.indexOf(n):/^art-/.test(n)?4000:/-a\d+$|^shadow|^scrim/.test(n)?3000:2000;
names.sort((a,b)=>rank(a)-rank(b));
for(const n of Object.keys(light))if(/^art-/.test(n))usage[n]='Quiz artwork palette: author-chosen tile gradient, -a to -b.';
usage['shadow-base']='Ink the elevation shadows are mixed from.';
const conv=v=>{const m=v.match(/^var\(--([\w-]+)\)$/);return m?`{${m[1]}}`:v.toLowerCase();};
for(const n of names){const value={};for(const t in themes){const v=conv(themes[t][n]);if(t==='light'||v!==conv(light[n]))value[t]=v;}
 colors.push({name:n,value:Object.keys(value).length>1?value:value.light,usage:note(n,usage[n]||(semantic.test(n)?where(n):/^avatar/.test(n)?'Player avatar tile, white initial.':/^medal|^podium|trophy/.test(n)?'Podium and medals.':'')).slice(0,400)});}
const rgb=h=>{h=h.slice(1);if(h.length===3)h=[...h].map(c=>c+c).join('');return [0,2,4].map(i=>parseInt(h.slice(i,i+2),16)).join(', ')};
const elev=(n,t)=>themes[t][n].replace(/var\(--hairline\)/g,themes[t].hairline).replace(/color-mix\(in srgb, var\(--shadow-base\) calc\((\d+)% \* var\(--shadow-k\)\), transparent\)/g,(_,p)=>`rgba(${rgb(themes[t]['shadow-base'])}, ${+(p*themes[t]['shadow-k']/100).toFixed(3)})`);
const elevUse={'elev-1':'Chips, active segment.','elev-2':'Cards, panels.','elev-3':'Hovered cards, menus, top bar.','elev-4':'Dialogs, toasts.','elev-up':'Bars fixed to the bottom edge.'};
const pick=(re,u)=>Object.keys(light).filter(n=>re.test(n)).map(n=>({name:n,value:light[n],usage:u[n]||u._}));
const type=(name,family,styles)=>({name,family,styles:styles.map(([n,fontSize,lineHeight,fontWeight,usage,letterSpacing,sample])=>({name:n,fontSize,lineHeight,fontWeight,usage,...(letterSpacing?{letterSpacing}:{}),...(sample?{sample}:{})}))});
const lat=['U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD','U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF'];
const fonts=[];fs.mkdirSync(out+'/fonts',{recursive:true});
for(const [family,base,weight,tail] of [['Bricolage Grotesque','bricolage-grotesque','200 800','wght-normal'],['Work Sans','work-sans','100 900','wght-normal'],['Space Mono','space-mono','700','700-normal']])
 for(const [i,sub] of ['latin','latin-ext'].entries()){const f=`${base}-${sub}-${tail}.woff2`;fs.copyFileSync(`${repo}/src/assets/fonts/${f}`,`${out}/fonts/${f}`);fonts.push({family,file:'fonts/'+f,weight,style:'normal',unicodeRange:lat[i]});}
const tokens={name:'TapQuiz',version:1,
meta:{source:'github',repo:'Michalak-Bartosz/tap-quiz',ref:`${branch}@${commit}`,paths:{tokens:['src/styles/tokens.css'],fonts:['src/assets/fonts'],assets:['public/icon.svg','src/ui/Icon.tsx'],docs:['docs/en/concepts/design-system.md']},synced:new Date().toISOString().slice(0,10)},
color:{themes:[{id:'light',name:'Light'},{id:'dark',name:'Dark'},{id:'projector',name:'Projector light'},{id:'projector-dark',name:'Projector dark'}],tokens:colors},
type:{fonts,families:{display:"'Bricolage Grotesque', sans-serif",body:"'Work Sans', sans-serif",mono:"'Space Mono', monospace"},groups:[
 type('Display','display',[['display-hero','58px','0.99',800,'Home and setup headline; clamp(2.5rem, 5vw, 3.625rem).','-2px','Pick a quiz. Make it a moment.'],['display-podium','52px','1.1',800,'Podium heading.','-1.5px'],['heading-room','38px','1.05',800,'Room, join and waiting headings.','-1.3px','You’re in'],['heading-section','24px','1.2',700,'Section and panel headings.','-0.5px'],['answer-text','24px','1.2',700,'Answer tile text on the Host; 16px on phones.'],['title-card','20px','1.2',700,'Quiz card and podium names.','-0.2px']]),
 type('Body','body',[['lede','15px','1.65',400,'Lead paragraph, muted, max 460px.',null,'One screen for the Host. A controller for every Player. Nothing to install.'],['body','16px','24px',400,'Default text.'],['body-md','14px','20px',500,'Inputs and toasts.'],['button','13px','18px',700,'Button labels.',null,'Create Room'],['caption','12px','1.5',400,'Descriptions and notes.'],['micro','11px','16px',700,'Smallest size allowed anywhere.']]),
 type('Mono','mono',[['timer','30px','1',700,'Countdown digits, tabular.',null,'00:20'],['score','20px','26px',700,'Scores and result stats.',null,'1,240 pts'],['eyebrow','11px','16px',700,'Uppercase kicker above headings.','1.5px','YOUR GAME NIGHT STARTS HERE']])]},
spacing:{tokens:pick(/^(space-|hairline)/,{_:'4px rhythm step.','space-1h':'Half step (6px).','space-2h':'Half step (10px).','space-4':'Default card and grid gap.','space-5':'Panel padding.','space-7':'Largest section gap.'})},
radius:{tokens:pick(/^radius-/,{_:'Corner step.','radius-md':'Buttons, inputs, player tiles.','radius-md-plus':'Answer tiles, setup cards.','radius-lg':'Cards, team columns, QR containers.','radius-full':'Badges and pills.','radius-round':'Circles.'})},
shadow:{tokens:Object.keys(elevUse).map(n=>({name:n,value:Object.fromEntries(Object.keys(themes).map(t=>[t,elev(n,t)])),usage:elevUse[n]}))},
fontSize:{note:'Sizes the CSS reads; projector themes enlarge them (see components/bundle.css).',tokens:pick(/^fs-/,{_:'Text size step.','fs-2xs':'Minimum size anywhere in the app.'})},
layout:{note:'Page widths, gutter and label tracking.',tokens:pick(/^(page-|tracking-)/,{_:'Page width or rhythm.','page-wide':'Library and Host room.','page-narrow':'Forms: Practice setup, Join.','tracking-label':'Mono labels above fields.'})},
zIndex:{tokens:pick(/^z-/,{_:'Stacking layer.','z-popup':'Portal menus, above everything.'})},
motion:{note:'Press feedback and bars move on transform and opacity only.',tokens:pick(/^(dur|ease)-|^state-disabled|^lift$/,{_:'Motion timing.','dur-press':'Button press.','dur-zoom-out':'Summary picture zoom-out.','state-disabled-opacity':'Opacity of disabled controls.'})}};
w('tokens.json',JSON.stringify(tokens,null,1));

// bundle.css = the app's own stylesheets, import order
const manifest=r('src/styles/index.css').replace(/\r/g,'');
const layers=manifest.match(/^@layer [^;]+;/m)[0];
let b=layers+'\n';
for(const m of manifest.matchAll(/@import url\('(.+?)'\) layer\((\w+)\);/g)){const p=path.posix.join('src/styles',m[1]);if(/(tokens|fonts)\.css$/.test(p))continue;b+=`/* ${p} */\n@layer ${m[2]} {\n${r(p).replace(/\r/g,'')}\n}\n`;}
b=b.replace(/\[data-theme=(['"])dark\1\]/g,"[data-theme$='dark']").replace(/\[data-projector=(['"])on\1\]/g,"[data-theme^='projector']");
const inTokens=new Set([...colors,...['spacing','radius','shadow','fontSize','layout','zIndex','motion'].flatMap(f=>tokens[f].tokens)].map(t=>t.name));
const rest=o=>Object.entries(o).filter(([k])=>!inTokens.has(k)&&!/^font-/.test(k)).map(([k,v])=>`--${k}: ${v};`).join(' ');
const fsOver=Object.entries(pl).filter(([k])=>k.startsWith('fs-')).map(([k,v])=>`--${k}: ${v};`).join(' ');
b+=`/* From tokens.css: values the token file cannot hold, and the projector type scale. */\n@layer tokens {\n:root { ${rest(light)} }\n:root[data-theme$='dark'] { ${rest(dark)} }\n:root[data-theme^='projector'] { ${rest(pl)} ${fsOver} }\n}\n`;
w('components/bundle.css',b);

// icons
const paths=Object.fromEntries([...r('src/ui/Icon.tsx').matchAll(/^\s+(\w+): '([^']+)',/gm)].map(m=>[m[1],m[2]]));
const ic=(n,s='1.25em')=>`<svg class="ui-icon" viewBox="0 0 24 24" width="${s}" height="${s}" fill="currentColor" aria-hidden="true"><path d="${paths[n]}"/></svg>`;
const chosen='shapeTriangle shapeDiamond shapeCircle shapeSquare check checkCircle close cancel warning info timer trophy medal person group share link qr volumeUp volumeOff moon sun tune expandMore'.split(' ');
fs.mkdirSync(out+'/assets/Icons',{recursive:true});fs.mkdirSync(out+'/assets/Logos',{recursive:true});
for(const n of chosen)w(`assets/Icons/${n}.svg`,`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="#005445"><path d="${paths[n]}"/></svg>\n`);
for(const [a,c] of [['public/icon.svg','tapquiz-mark.svg'],['public/icon-maskable.svg','tapquiz-mark-maskable.svg'],['docs/assets/social-preview.png','social-preview.png']])fs.copyFileSync(`${repo}/${a}`,`${out}/assets/Logos/${c}`);
w('assets/Icons/README.md',`# Icons\n\nMaterial-style 24×24 single-path icons from \`src/ui/Icon.tsx\`. The uploads are a subset of ${chosen.length} of ${Object.keys(paths).length}, inked in light \`primary\` (#005445); \`<img>\` cannot inherit colour, so inline the path with \`fill="currentColor"\` to theme it. The Icons component card shows the full set. The four shapes mark answers A–D.\n`);
w('assets/Logos/README.md','# Logos\n\n`tapquiz-mark.svg` is the app icon: white T on a jade-700 to jade-900 tile. `tapquiz-mark-maskable.svg` is the full-bleed version for install icons. `social-preview.png` is the link preview image. Set the wordmark "TapQuiz" as text in Bricolage Grotesque 800.\n');

// components
const card=(name,group,height,body,readme,extra='')=>{w(`components/${name}/preview.html`,`<!-- @dsCard group="${group}" height=${height} -->\n<!doctype html><html><head><meta charset="utf-8"><style>body{padding:20px;min-height:0}.row{display:flex;flex-wrap:wrap;gap:14px;align-items:center}${extra}</style></head><body>${body}</body></html>\n`);w(`components/${name}/README.md`,readme+'\n');};
const btn=(c,l,x='')=>`<button type="button" class="button ${c}" ${x}>${l}</button>`;
card('Button','Controls',170,`<div class="row">${btn('button-primary','Create Room')}${btn('button-quiet','Cancel')}${btn('button-primary button-danger','Delete quiz')}${btn('button-primary','<span class="spinner"></span>Creating…','disabled')}</div><div class="row" style="margin-top:16px"><button class="text-button">Text button</button><button class="text-button muted">Forget this Room</button><button class="text-button danger">Remove</button><button class="icon-button" aria-label="Share">${ic('share')}</button></div>`,
`Actions: primary, quiet, danger, text and icon buttons.\n\nUse \`.button\` with \`-primary\`, \`-quiet\` or \`-wide\`; danger is \`.button-primary.button-danger\`. One primary action per screen section. Labels are short and verb-first. You supply the label and optional leading icon; icon buttons need an \`aria-label\`. Source: \`src/styles/base/buttons.css\`.`);
const opt=(i,t,s='',mark='')=>`<div class="answer-option option-${'abcd'[i]} ${s}"><span class="answer-option-badge">${ic(['shapeTriangle','shapeDiamond','shapeCircle','shapeSquare'][i],'1em')}<b>${'ABCD'[i]}</b></span><strong class="answer-option-text">${t}</strong>${mark?`<i class="answer-option-mark">${ic(mark,'1.2em')}</i>`:''}</div>`;
card('AnswerOption','Game',700,`<div class="answer-board">${opt(0,'Mercury')}${opt(1,'Venus')}${opt(2,'Mars')}${opt(3,'Jupiter')}</div><p class="eyebrow" style="margin:20px 0 10px">SELECTED · CORRECT · WRONG · DIM</p><div class="answer-board">${opt(0,'Selected','is-selected','check')}${opt(1,'Correct','is-correct','checkCircle')}${opt(2,'Wrong','is-wrong','close')}${opt(3,'Dim','is-dim')}</div><p class="eyebrow" style="margin:20px 0 10px">SEVERAL CORRECT · TICK, THEN SEND</p><div class="multi-answer"><div class="answer-board">${opt(0,'Mars','is-multi is-selected','check')}${opt(1,'The Moon','is-multi')}</div>${btn('button-primary button-wide multi-send','Send answer')}</div>`,
`The answer tile shared by the Host display, phone, practice and editor preview.\n\nEach tile carries a colour (\`option-a\`–\`option-d\`), a shape and a letter, so colour is never the only cue. States: \`is-selected\`, \`is-correct\`, \`is-wrong\`, \`is-dim\`, each with a mark icon. Two columns on Host and tablet; one column inside \`.player-page\`. An odd last tile spans the row. A question with several correct answers uses \`is-multi\`: every tile shows a box that gets ticked and \`.multi-send\` sends the choice (\`src/components/MultiAnswer.tsx\`). You supply index and text. Source: \`src/components/AnswerOption.tsx\`.`,
// In a card the send button stays under its tiles instead of sticking to the frame.
'.multi-answer .multi-send{position:static}');
const ring=(v,u,f)=>`<div style="position:relative;width:96px;height:96px;display:grid;place-items:center;font:700 30px var(--font-mono);color:var(--${u?'danger':'primary'})"><svg class="countdown-ring ${u}" viewBox="0 0 80 80"><circle class="countdown-ring-track" cx="40" cy="40" r="36" pathLength="1"/><circle class="countdown-ring-arc" cx="40" cy="40" r="36" pathLength="1" stroke-dasharray="1" stroke-dashoffset="${f}"/></svg>${v}</div>`;
card('CountdownRing','Game',150,`<div class="row">${ring(17,'',.15)}${ring(4,'urgent',.8)}<span class="player-clock">12s</span><span class="player-clock urgent" style="animation:none">3s</span></div>`,
`Circular countdown whose arc drains linearly and turns \`danger\` in the last 5 seconds.\n\nThe ring is decorative; the number is the accessible text. The phone uses the compact \`.player-clock\` pill instead. You supply remaining and total seconds. Source: \`src/components/CountdownRing.tsx\`.`);
const pill=(s,l)=>`<span class="secure-pill" data-status="${s}"><span class="secure-dot"></span>${l}</span>`;
card('StatusPill','Feedback',90,`<div class="row">${pill('connected','CONNECTED')}${pill('connecting','CONNECTING')}${pill('error','ERROR')}<span class="quiz-badge-warning" style="margin:0">WARNING</span></div>`,
'Peer connection status: a tinted pill with a dot and text.\n\nSet `data-status` to `connected`, `connecting`, `disconnected` or `error`. Never show the dot without the text.');
const toast=(t,i,m,d,a='')=>`<div class="toast-item" data-tone="${t}">${ic(i).replace('ui-icon','ui-icon toast-icon')}<div class="toast-body"><span class="toast-message">${m}</span>${d?`<small>${d}</small>`:''}</div>${a?`<button class="toast-action">${a}</button>`:''}<button class="toast-close" aria-label="Dismiss">${ic('close')}</button></div>`;
card('Toast','Feedback',330,`<div style="display:grid;gap:10px;max-width:420px">${toast('info','info','Room link copied','')}${toast('success','checkCircle','Quiz saved','')}${toast('warning','warning','Connection is unstable','Trying again…','Retry')}${toast('error','cancel','Answer not sent: the connection is down.','')}</div>`,
'Transient notice in four tones: info, success, warning, error.\n\nToasts stack top right (full width on phones) on `z-toast` and never shift layout. You supply message, optional detail and one action. Source: `src/ui/notify`.','.toast-item{animation:none}');
card('ConfirmDialog','Feedback',270,`<div style="background:var(--scrim);padding:24px;display:grid;place-items:center;border-radius:var(--radius-lg)"><div class="dialog-card" data-tone="danger"><h2>Close this Room?</h2><p>The game ends for everyone and the Room cannot be resumed.</p><div class="dialog-actions">${btn('button-quiet','Cancel')}${btn('button-primary button-danger','Close Room')}</div></div></div>`,
'Modal confirmation, neutral or destructive.\n\nTitle is a question, body states the consequence. Focus is trapped and starts on the safe button; Escape, Back and backdrop cancel. Every dialog uses the same shell (`src/ui/notify/Modal.tsx`: `.dialog-card` with `.dialog-actions`), also the Host corrections and the editor crop and shortcuts windows. Source: `src/ui/notify/ConfirmDialog.tsx`.','.dialog-card{animation:none;max-height:none}');
const verdict=(ok,who,said)=>`<li data-correct="${ok}">${ic(ok?'check':'close','1.2em')}<span class="verdict-who"><strong>${who}</strong><q>${said}</q></span>${btn('button-quiet',ok?'Count as wrong':'Count as correct')}</li>`;
card('Corrections','Game',330,`<div style="max-width:28rem;display:grid;gap:var(--space-3)"><ul class="verdict-list">${verdict(true,'Ola','Warsaw')}${verdict(false,'Bartek','Warsw')}</ul><details class="manual-points" open><summary class="disclosure">Add or take points</summary><ul><li><span class="manual-points-who">Ola</span><output>940 <small>(+940)</small></output>${btn('button-quiet','−100')}${btn('button-quiet','+100')}</li></ul></details></div>`,
'Judged answers the Host or the judge can turn around, and the Host\'s own points.\n\nOne row per verdict: icon, who and what they said, the button that reverses it. The same rows on the Host (in a dialog) and on the judge\'s phone. Source: `src/components/VerdictList.tsx`, `RoundCorrections.tsx`.');
card('FormField','Controls',320,`<div style="max-width:360px;display:grid;gap:16px"><label class="field-label">Nickname<input class="text-field" value="Ada"></label><label class="field-label">Room name<input class="text-field" placeholder="Friday quiz"></label><div class="field-group">Time per question<div class="select-wrap"><button class="select-trigger" type="button"><span class="select-value">20 seconds</span><span class="select-chevron">${ic('expandMore','1.4em')}</span></button></div></div><label class="check-row is-card"><span class="check-row-text"><strong>Approve players before they join</strong><small>You let each Player in from the lobby.</small></span><input type="checkbox" class="check-row-input" checked></label></div>`,
'Labelled inputs, the custom Select and CheckRow.\n\nThe label is always visible above the control. Never use a native `<select>`; yes/no settings use `CheckRow` (`.check-row`), never a bare checkbox. Focus shows a `primary` border with a `primary-soft` ring. Source: `src/ui/forms.css`, `src/ui/Select.tsx`, `CheckRow.tsx`.');
const radio=(i,t,h,on)=>`<button type="button" role="radio" aria-checked="${on}" class="radio-card ${on?'is-selected':''}"><span class="radio-card-icon">${ic(i)}</span><span class="radio-card-text"><strong>${t}</strong><small>${h}</small></span></button>`;
const checkRow=(l,on)=>`<label class="check-row"><span class="check-row-text"><strong>${l}</strong></span><input type="checkbox" class="check-row-input"${on?' checked':''}></label>`;
card('Choices','Controls',460,`<div style="max-width:24rem;display:grid;gap:var(--space-4)"><div class="radio-cards" role="radiogroup">${radio('person','Everyone for themselves','Classic solo leaderboard',true)}${radio('group','Team up','Players are balanced across teams',false)}</div><div class="chip-row">${['Lesson','Party','Sprint'].map((n,i)=>`<button type="button" aria-pressed="${i===0}">${n}</button>`).join('')}</div><div class="check-list">${checkRow('Shuffle question order',false)}${checkRow('Countdown timer',true)}</div><details class="room-advanced"><summary class="disclosure">Advanced<small>Custom</small></summary></details></div>`,
'Ways to pick a setting: radio cards, chips and check rows.\n\n`.radio-card` for a few big either-or choices, `.chip-row` for short presets and values, `.check-list` for a run of yes/no settings. A section that folds is a \`<details>\` with \`summary.disclosure\` (\`disclosure.css\`): the same chevron everywhere. Source: `src/ui/RadioCards.tsx`, `chips.css`, `CheckRow.tsx`.');
card('LanguageToggle','Controls',90,`<div class="language-toggle"><button class="language-option" aria-pressed="true">EN</button><button class="language-option" aria-pressed="false">PL</button></div>`,'EN / PL segmented control.\n\n`aria-pressed` marks the active language. You supply locale and change handler.');
card('QuizCard','Display',380,`<div class="quiz-grid" style="grid-template-columns:repeat(2,minmax(0,280px))">${[['selected','teal','sparkle','TapQuiz original','Out of this world'],['','amber','star','Your quiz','Then and now']].map(([s,color,i,kind,title])=>`<article class="quiz-card ${s}"><button class="quiz-select" aria-pressed="${!!s}"><span class="quiz-art" data-color="${color}">${ic(i).replace('<svg ',`<svg data-icon="${i}" `)}</span><span class="quiz-meta">${kind}<span>10 questions</span></span><strong>${title}</strong><span class="quiz-description">A sample card description, clamped to two lines when it runs long.</span></button>${btn(`${s?'button-primary':'button-quiet'} quiz-launch`,`Set up a Room ${ic('arrowForward')}`)}<div class="quiz-card-footer"><button class="text-button">Practice solo</button><button class="text-button">Edit quiz</button><button type="button" class="icon-button action-menu-trigger quiz-more" aria-label="More actions">${ic("moreHoriz")}</button></div></article>`).join('')}</div>`,
'A quiz in the library: artwork, origin, question count, title and actions.\n\nThe whole upper area is the select button. `.selected` draws a 2px `primary` border and adds the launch button. Artwork colour and icon are chosen by the quiz author (`data-color`). Source: `src/screens/LibraryScreen.tsx`.');
card('PlayerRow','Display',190,`<div class="player-list" style="max-width:420px">${['Ada','Grace','Linus'].map((n,i)=>`<div class="roster-player"><span class="avatar avatar-${i}">${n[0]}</span><strong>${n}</strong><span class="connection-state">${ic(i<2?'dot':'dotOutline','1em')} ${i<2?'Here':'Offline'}</span><button class="icon-button danger" aria-label="Remove">${ic('personRemove')}</button></div>`).join('')}</div>`,
'A player in the Host roster: avatar initial, nickname, presence, remove button.\n\nAvatars cycle through `avatar-default` and `avatar-1`–`avatar-4` (classes `avatar-0`–`avatar-4`); in team mode they take the team colour. Presence is a filled or outlined dot with a word, never colour alone. Source: `src/screens/HostRoomScreen.tsx`.');
card('Podium','Game',400,`<div class="podium-stage" style="margin:12px auto 0;max-width:640px"><div class="podium-cards">${[[2,'Grace','Second place','1,820'],[1,'Ada','First place','2,140'],[3,'Linus','Third place','1,560']].map(([p,n,l,s])=>`<article class="podium-card place-${p}"><div class="podium-figure">${p===1?'<span class="champion-ribbon">WINNER</span>':''}<span class="podium-avatar"><span aria-hidden="true">${n[0]}</span><span class="podium-medal">${ic(p===1?'trophy':'medal')}</span></span><span class="sr-only">${l}</span><h2>${n}</h2><strong>${s} <small>pts</small></strong></div><div class="podium-step" aria-hidden="true">${p}</div></article>`).join('')}</div></div>`,
'Final places 1–3 on gold, silver and bronze steps, first in the middle; the winner stands in slowly turning light.\n\nReveal order is third, second, first: the step rises, its owner drops onto it, the score counts up, then confetti. All off under reduced motion. Tied entries share a step height. Source: `src/components/Podium.tsx`, `podium.css`.','.podium-step,.podium-step::after,.champion-ribbon,.podium-medal,.podium-figure,.podium-avatar::before{animation:none!important}');
card('EmptyState','Feedback',220,`<div class="empty-state">${ic('trophy','1.6em')}<strong>No players made it to the podium this time.</strong><p>Play another round to fill it.</p>${btn('button-quiet','Back to quizzes')}</div>`,'Centred placeholder for empty lists.\n\nIcon in `primary`, a display-face title, an optional sentence and one action. Source: `src/ui/states.css`.');
card('Topbar','Layout',120,`<header class="topbar"><button class="brand"><span class="brand-mark">T</span><span><strong>TapQuiz</strong><small>PLAY TOGETHER</small></span></button><div class="topbar-actions"><div class="language-toggle"><button class="language-option" aria-pressed="true">EN</button><button class="language-option" aria-pressed="false">PL</button></div>${[['vibration','Vibration',true],['volumeUp','Sound',true],['tv','Projector mode',false],['moon','Dark theme']].map(([i,l,on])=>`<button type="button" class="topbar-icon-button"${on===undefined?'':` aria-pressed="${on}"`} aria-label="${l}">${ic(i)}</button>`).join('')}</div></header>`,'App header: brand mark, wordmark and tagline left, preferences right.\n\nToggles are `.topbar-icon-button` with `aria-pressed`; projector mode shows on Host screens only. On phones sound and vibration fold into one menu. 76px tall (62px on phones) on `card` with a `line` bottom border. Source: `src/App.tsx`, `src/styles/topbar.css`.','body{padding:0}.brand small{display:block}');
card('Icons','Foundations',520,`<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:8px">${Object.keys(paths).map(n=>`<div style="display:grid;justify-items:center;gap:6px;padding:10px 4px;border:1px solid var(--line);border-radius:var(--radius-sm);font:700 11px var(--font-mono);color:var(--muted);overflow:hidden"><span style="color:var(--primary)">${ic(n,'24px')}</span>${n}</div>`).join('')}</div>`,'The full icon set from `src/ui/Icon.tsx`.\n\nFilled 24×24 single paths that inherit `currentColor`, default size 1.25em. Without a label an icon is decorative.');

screenCards({card,btn,ic});

card('Cover','Cover',288,'',' ');
fs.rmSync(out+'/components/Cover/README.md');
const bl=(x,y,wd,h,c,rx=16)=>`<rect x="${x}" y="${y}" width="${wd}" height="${h}" rx="${rx}" style="fill:var(--${c})"/>`;
w('components/Cover/preview.html',`<!-- @dsCard height=288 -->
<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;min-height:0;height:288px;position:relative;overflow:hidden;background:var(--surface)}svg{position:absolute;left:0;top:0}.n{position:absolute;left:40px;bottom:30px;max-width:420px}.n h1{margin:0;font:800 100px/.95 var(--font-display);letter-spacing:-3px;color:var(--ink)}.n p{margin:14px 0 0;font:500 14px var(--font-body);color:var(--muted)}</style></head><body>
<svg width="960" height="288" viewBox="0 0 960 288">
<!-- blocks: jade-900 slab, secondary, option-a..d tiles | staggered answer board beside a tall jade slab | pattern: the four answer shapes, the brand's A-D cue | radius-lg 16, space 16 -->
${bl(496,-16,200,320,'jade-900',24)}${bl(712,32,116,104,'option-a')}${bl(844,32,104,104,'option-b')}${bl(712,152,116,104,'option-c')}${bl(844,152,104,104,'option-d')}
<g style="fill:var(--white)"><path d="M770 62l26 44h-52z"/><path d="M896 58l28 26-28 26-28-26z"/><circle cx="770" cy="204" r="26"/><rect x="872" y="180" width="48" height="48"/></g>
<rect x="528" y="200" width="136" height="56" rx="28" style="fill:var(--secondary)"/><circle cx="596" cy="100" r="56" style="fill:var(--mint-300)"/><circle cx="596" cy="100" r="24" style="fill:var(--jade-900)"/></svg>
<div class="n"><h1>TapQuiz</h1><p>One screen for the Host. A controller for every Player.</p></div></body></html>
`);

w('README.md',`TapQuiz is a browser-based live quiz for two surfaces at once: a shared **Host display** (laptop or projector) and **Player controllers** on phones. It should feel like a game show and stay legible from across a room.

## Voice
- Energetic, clear and direct, like a sharp game-show host. Never wordy or robotic.
- Sentence case for headings, instructions and status. Buttons are short and verb-first: "Create Room", "Start game", "Join Room".
- Say **Room**, **Host**, **Player**, **Team**, **Round**, **Podium**. Never "session" or "channel" to players.
- Eyebrows and state lines are uppercase mono: "ROOM LOBBY", "SENT · TAP AGAIN TO CHANGE".
- Speak to "you". Real copy: "Pick a quiz. Make it a moment." / "Private from the first tap." / "Too late: your answer arrived after time ran out and did not count."
- English and Polish ship together; leave room for longer strings.
- No emoji; use icons.

## Color
- Page is \`surface\`; panels are \`card\` with a 1px \`line\` border; quiet fills are \`low\`. Text is \`ink\`, secondary text \`muted\`.
- \`primary\` (Deep Jade, mint in dark) carries brand and actions. The light primary button is \`jade-900\` with \`white\`; in dark it is \`mint-300\` with \`jade-950\`.
- \`secondary\` (Persimmon) is for time pressure and "connecting". \`danger\` is for errors and destruction.
- \`option-a\` to \`option-d\` are only for answers, always with shape and letter.
- Tints (\`primary-soft\`, \`secondary-soft\`, \`success-soft\`) sit behind text of their own hue.
- In new UI use the semantic tokens (surfaces, text, primary, secondary, status, answers). Fixed palette values serve the parts named in their notes; translucent tints and \`art-*\` are not for new UI.
- Text holds 4.5:1 and icons and focus rings 3:1 in all four themes; \`src/styles/contrast.test.ts\` checks the pairs.
- Never signal by colour alone.
- Four themes: light, dark, and projector variants with stronger colour, no shadows or glass and larger type for the Host screen.

## Type
- Bricolage Grotesque (\`display\`, 700–800, tight tracking) for headlines, questions, answers and names.
- Work Sans (\`body\`) for UI, forms and prose.
- Space Mono 700 (\`mono\`) for timers, scores, room codes and eyebrows; use tabular digits.
- Headings use the display face by default. Buttons stay in the body face, also inside a mono status line.
- Never below 11px (\`fs-2xs\`). Fonts are bundled for offline use.

## Layout
- Spacing is a 4px rhythm (\`space-1\` to \`space-7\`) with half steps ending in \`h\`. All lengths are rem so they follow the browser font size; \`hairline\` is the only px value.
- Pages are centred columns from one width scale: \`page-narrow\` (forms), \`page-medium\`, \`page-wide\` (library, Host room), \`page-studio\` (editor). The Player page is max 27.5rem.
- Touch targets are at least 44px on phones.

## Shape and depth
- Controls \`radius-md\` (12; items nested inside a control, such as segmented and menu options, stay smaller), answer tiles \`radius-md-plus\` (14), cards \`radius-lg\` (16), pills \`radius-full\`.
- Depth comes from surface tiers, borders and four elevation steps: \`elev-1\` chips, \`elev-2\` cards, \`elev-3\` hover and menus, \`elev-4\` dialogs and toasts. Glass (translucent blur) is only for bars, menus and dialogs.
- Buttons and answer tiles have a solid bottom lip that reads as a physical arcade button.

## Motion and states
- Press moves down in \`dur-press\` (80ms); hover lifts 1px; cards lift by \`lift\`.
- Focus is a 2px \`primary\` outline, 2px offset. Disabled is \`state-disabled-opacity\`.
- Celebration (podium rise, confetti) is reserved for results. Respect reduced motion.
- Gradients are limited to the logo tile and quiz artwork (\`art-*\` pairs).

## Iconography
Filled Material-style 24×24 single paths (\`src/ui/Icon.tsx\`), inheriting \`currentColor\`. The mark is a white "T" on a jade tile (\`assets/Logos/tapquiz-mark.svg\`); the wordmark is "TapQuiz" in Bricolage Grotesque 800.

## Using components
Load \`tokens.css\`, then \`components/bundle.css\` (the app's own stylesheets, in its cascade layers). Components are React in the repository; the previews here are static markup with the same class names. Set the theme with \`data-theme\` on \`<html>\`.

## Not synced
- React components are not built into a live bundle; previews are static renditions.
- Previews cover the main pieces of each screen, not every state.
`);

// The readable part of the export is committed in design-system/. Fonts, icons and the stylesheet bundle
// are copies of files already in the repo, so they stay in dist/ only.
const readTree = (root) => new Map(!fs.existsSync(root) ? [] : fs.readdirSync(root, { recursive: true })
  .map((file) => String(file).replace(/\\/g, '/'))
  .filter((file) => fs.statSync(path.join(root, file)).isFile())
  .map((file) => [file, fs.readFileSync(path.join(root, file), 'utf8').replace(/\r/g, '')]));
const expected = new Map([...readTree(out)].filter(([file]) => (file === 'README.md' || file === 'tokens.json' || file.startsWith('components/')) && !file.endsWith('bundle.css')));
// No commit or date in the committed copy, so it only changes when the design does.
const keptTokens = JSON.parse(expected.get('tokens.json'));
delete keptTokens.meta.ref;
delete keptTokens.meta.synced;
expected.set('tokens.json', `${JSON.stringify(keptTokens, null, 1)}\n`);

const kept = path.join(repo, 'design-system');
if (check) {
  fs.rmSync(out, { recursive: true, force: true });
  const actual = readTree(kept);
  const stale = [...new Set([...expected.keys(), ...actual.keys()])].filter((file) => expected.get(file) !== actual.get(file)).sort();
  if (stale.length) {
    console.error(`design-system/ is out of date (${stale.join(', ')}). Run: node scripts/design-system/build.mjs and commit the result.`);
    process.exit(1);
  }
  console.log('design-system/ is up to date.');
} else {
  fs.rmSync(kept, { recursive: true, force: true });
  for (const [file, text] of expected) w(path.relative(out, path.join(kept, file)), text);
  console.log(`Wrote ${out}: ${colors.length} colours, ${Object.keys(paths).length} icons, ${b.length} bytes of CSS (${branch}@${commit}).`);
}
