# Строит web/timeline.js: старты реплик, сцены, фразы субтитров с таймингом по паузам в голосе.
import wave, numpy as np, json, re
import sys
LANG=sys.argv[1] if len(sys.argv)>1 else 'ru'
V=sys.argv[2] if len(sys.argv)>2 else ('vo/v2-ru' if LANG=='ru' else 'vo/v2-en')
CAP={'01': ('Каждый день делаешь то, что надо.|А то, что у тебя получается лучше всего, — ждёт.', ['ждёт.']), '02': ('Знакомо?|Тогда смотри.|Вот так выглядит ответ.', ['ответ.']), '03': ('Это карта твоих сильных сторон.|Её собирают твои же ответы —|за десять минут.', ['твои же ответы']), '04': ('Как её получить|и что с ней делать дальше —|покажу за минуту.', ['за минуту.']), '05': ('Открой iki в Телеграме.|Три шага:|профиль, тесты, карта.', ['Три шага:']), '06': ('Профиль — минута:|чем занимаешься|и сколько времени в день готов давать себе.', ['минута:']), '07': ('Дальше девять вопросов|в трёх коротких блоках.|После каждого блока iki показывает,|что уже видно по твоим ответам.', ['что уже видно']), '08': ('И вот она — карта:|три сильные стороны, зона роста и направление.|Бесплатно.', ['Бесплатно.']), '09': ('Но карта — только начало.|Главное — путь.', ['путь.']), '10': ('Ты ставишь цель:|четыре недели под твоё время,|без перегруза.', ['четыре недели']), '11': ('Каждый день — шаг на сегодня|и подсказка, как его сделать.|Отметил — и видишь, сколько пути уже пройдено.', ['сколько пути']), '12': ('Раз в неделю iki сверяется с тобой|и подстраивает нагрузку.|А в конце — честный итог:|было и стало.', ['было и стало.']), '13': ('Застрял — спроси Ики.|Он знает твою карту и твой план|и отвечает текстом или голосом.', ['спроси Ики.']), '14': ('Путь к цели оплачивается|звёздами Телеграма —|разово или подпиской.', ['звёздами Телеграма']), '15': ('Твои таланты уже есть.|Осталось увидеть путь.|Открой iki и начни.', ['путь.'])}
CAP_EN={'01': ("Every day you do what has to be done.|And the thing you're truly strong at|is still waiting.", ['still waiting.']), '02': ('Sound familiar?|Then look.|This is what the answer looks like.', ['the answer']), '03': ("This is a map of your strengths.|It's built from your own answers,|in ten minutes.", ['your own answers,']), '04': ("How to get it,|and what to do with it next.|I'll show you in a minute.", ['in a minute.']), '05': ('Open the iki app in Telegram.|Three steps:|profile, tests, map.', ['Three steps:']), '06': ('The profile takes a minute:|what you do,|and how much time a day you can give yourself.', ['a minute:']), '07': ('Then nine questions|in three short blocks.|After each block, iki shows|what your answers already reveal.', ['already reveal.']), '08': ('And here it is, your map:|three strengths, a growth area, and a direction.|Free.', ['Free.']), '09': ('But the map is only the beginning.|What matters is the path.', ['the path.']), '10': ('You pick a four-week goal,|set to your time,|without overload.', ['four-week goal,']), '11': ("Every day, a step for today|and a hint on how to do it.|Check it off, and see how much of the path you've covered.", ["you've covered."]), '12': ('Once a week, iki checks in with you|and adjusts the load.|And at the end, an honest summary:|before and after.', ['before and after.']), '13': ('Stuck? Ask Iki.|It knows your map and your plan,|and answers by text or by voice.', ['Ask Iki.']), '14': ('The path to your goal|is paid with Telegram Stars:|one goal, or a subscription.', ['Telegram Stars:']), '15': ('Your talents are already there.|Now see the path.|Open iki, and begin.', ['the path.'])}
if LANG=='en': CAP=CAP_EN
SCENES=[[f'{i:02d}'] for i in range(1,16)]
PRE={3:0.9,9:0.6,10:0.9,15:0.7}  # паузы перед сценой: дроп, брейк, второй дроп, финал
def load(n):
    w=wave.open(f'{V}/{n}.wav'); sr=w.getframerate(); a=np.frombuffer(w.readframes(w.getnframes()),np.int16)/32768
    return a,sr
def gaps(a,sr):
    hop=int(sr*0.01); e=np.array([np.sqrt(np.mean(a[i:i+hop]**2)) for i in range(0,len(a)-hop,hop)])
    thr=max(e.max()*0.04,1e-4); s=e<thr; out=[]; i=0
    while i<len(s):
        if s[i]:
            j=i
            while j<len(s) and s[j]: j+=1
            out.append((i*0.01,j*0.01)); i=j
        else: i+=1
    # голос: первый и последний звук
    voiced=np.where(~s)[0]; t0,t1=voiced[0]*0.01,voiced[-1]*0.01+0.01
    return [g for g in out if g[0]>t0+0.05 and g[1]<t1-0.05 and g[1]-g[0]>=0.07],t0,t1
def chunks(text):
    if '|' in text: return [c.strip() for c in text.split('|')]
    # фразы по пунктуации, потом не больше 5 слов
    parts=re.findall(r'[^.,:?—]+[.,:?—]*',text); out=[]
    for p in parts:
        w=p.split()
        if not w: continue
        if w[0]=='—' and out: out[-1]+=' —'; w=w[1:]
        if not w: continue
        import math
        n=math.ceil(len(w)/5); k=math.ceil(len(w)/n)
        for j in range(0,len(w),k): out.append(' '.join(w[j:j+k]))
    # склеить слишком короткие
    res=[]
    for c in out:
        if res and (len(c.split())<=1 and len(res[-1].split())<=3): res[-1]+=' '+c
        else: res.append(c)
    return res
t=0.6; lines={}; scenes=[]
for k,sc in enumerate(SCENES):
    if k>0: t+=PRE.get(k+1,0.5)
    sstart=0 if k==0 else t-0.35
    for i,n in enumerate(sc):
        if i>0: t+=0.33
        a,sr=load(n); d=len(a)/sr; g,v0,v1=gaps(a,sr)
        text,keys=CAP[n]; ch=chunks(text)
        # границы фраз: чем больше пунктуация, тем вероятнее пауза; берём самые длинные паузы
        L=sum(len(c) for c in ch); acc=0; bounds=[v0]; used=set()
        for c in ch[:-1]:
            acc+=len(c); exp=v0+(v1-v0)*acc/L
            cand=[(abs((x[0]+x[1])/2-exp),i) for i,x in enumerate(g) if i not in used and abs((x[0]+x[1])/2-exp)<0.6 and (x[0]+x[1])/2>bounds[-1]+0.25]
            if cand: i=min(cand)[1]; used.add(i); bounds.append((g[i][0]+g[i][1])/2)
            else: bounds.append(max(exp,bounds[-1]+0.3))
        bounds.append(v1)
        lines[n]={'t':round(t,3),'d':round(d,3),'text':text,'keys':keys,
                  'chunks':[{'s':round(t+bounds[j],3),'e':round(t+bounds[j+1],3),'text':ch[j]} for j in range(len(ch))]}
        cs=lines[n]['chunks']; m=[]
        for c in cs:
            if m and '|' not in text and (c['e']-c['s']<0.5 or m[-1]['e']-m[-1]['s']<0.45) and len((m[-1]['text']+' '+c['text']).split())<=(7 if LANG=='en' else 6):
                m[-1]={'s':m[-1]['s'],'e':c['e'],'text':m[-1]['text']+' '+c['text']}
            else: m.append(c)
        lines[n]['chunks']=m
        t+=d
    scenes.append({'id':k+1,'start':round(sstart,3),'lines':sc})
end=round(t+3.2,3)
for k,s in enumerate(scenes): s['end']=scenes[k+1]['start'] if k+1<len(scenes) else end
json.dump({'lines':lines,'scenes':scenes,'end':end},open(f"timeline2{'' if LANG=='ru' else '-en'}.json",'w'),ensure_ascii=False,indent=1)
open(f"web/timeline2{'' if LANG=='ru' else '-en'}.js",'w').write('window.TL='+json.dumps({'lines':lines,'scenes':scenes,'end':end},ensure_ascii=False)+';')
for s in scenes: print(s['id'],s['start'],s['end'],[ (lines[n]['t'],len(lines[n]['chunks'])) for n in s['lines']])
print('END',end)
[print(n,[(round(c['e']-c['s'],2),c['text']) for c in lines[n]['chunks']]) for n in lines]
