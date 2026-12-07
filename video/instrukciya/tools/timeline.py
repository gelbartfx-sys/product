# Строит web/timeline.js: старты реплик, сцены, фразы субтитров с таймингом по паузам в голосе.
import wave, numpy as np, json, re
import sys
LANG=sys.argv[1] if len(sys.argv)>1 else 'ru'
V=sys.argv[2] if len(sys.argv)>2 else ('vo/ruslan-medium' if LANG=='ru' else 'vo/en_US-ryan-high')
CAP={
'01':('Это карта твоих сильных сторон.',['сильных сторон']),
'02':('Десять минут назад её не было.',['Десять минут']),
'03':('Был только вопрос: что из моих умений — по-настоящему моё?',['моё?']),
'04':('Сейчас покажу, как получить такую же. И что с ней делать дальше.',['такую же.','дальше.']),
'05':('Шаг первый. Открываешь iki в Телеграме и жмёшь «Старт».',['«Старт».']),
'06':('Шаг второй. Пара слов о себе: чем занимаешься и сколько минут в день есть на себя.',['минут в день']),
'07':('Шаг третий. Девять вопросов. Отмечаешь всё, что откликается, а главное — звёздочкой.',['Девять вопросов.','звёздочкой.']),
'08':('Вот она, твоя карта. Три сильные стороны, зона роста и направление, куда их приложить.',['твоя карта.','зона роста']),
'09':('Дальше — самое интересное. Выбираешь цель, и iki собирает план на четыре недели под твоё время.',['четыре недели']),
'10':('Каждый день — две-три задачи на сегодня. У каждой есть подсказка, как сделать. Отметил — серия растёт.',['серия растёт.']),
'11':('А если застрял? Спроси Ики. Он знает твою карту и план и отвечает текстом или голосом.',['Ики.','голосом.']),
'12':('Позови друга — и увидите, как вы дополняете друг друга.',['друга']),
'13':('Тест и карта — бесплатно. План и Ики — за звёзды в Телеграме.',['бесплатно.']),
'14':('Открой iki. Девять вопросов, десять минут. Твоя карта уже ждёт.',['десять минут.']),
}
CAP_EN={
'01':('This is a map of your strengths.',['your strengths.']),
'02':("Ten minutes ago, it didn't exist.",['Ten minutes ago,']),
'03':('There was only one question: which of my skills are truly mine?',['truly mine?']),
'04':("I'll show you how to get one like it. And what to do with it next.",['one like it.','next.']),
'05':('Step one. Open the iki app in Telegram and tap Start.',['tap Start.']),
'06':('Step two. A few words about you: what you do, and how many minutes a day you have for yourself.',['minutes a day']),
'07':('Step three. Nine questions. Mark everything that feels right, and star the main one.',['Nine questions.','star']),
'08':('Here it is, your map. Three strengths, a growth area, and a direction to apply them.',['your map.','a growth area,']),
'09':('Next comes the best part. Pick a goal, and iki builds a four-week plan around your time.',['your time.']),
'10':('Every day, your tasks for today. Each one has a hint on how to do it. Check it off, and your streak grows.',['your streak grows.']),
'11':('Stuck? Ask Iki. It knows your map and your plan, and answers by text or by voice.',['Ask Iki.','by voice.']),
'12':('Invite a friend, and see how you complement each other.',['a friend,']),
'13':('The test and the map are free. The plan and Iki are paid with Telegram Stars.',['free.']),
'14':('Open iki. Nine questions, ten minutes. Your map is waiting.',['ten minutes.']),
}
if LANG=='en': CAP=CAP_EN
SCENES=[['01','02'],['03'],['04'],['05'],['06'],['07'],['08'],['09'],['10'],['11'],['12'],['13'],['14']]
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
    # фразы по пунктуации, потом не больше 5 слов
    parts=re.findall(r'[^.,:?—]+[.,:?—]*',text); out=[]
    for p in parts:
        w=p.split()
        if not w: continue
        if w[0]=='—' and out: out[-1]+=' —'; w=w[1:]
        import math
        n=math.ceil(len(w)/5); k=math.ceil(len(w)/n)
        for j in range(0,len(w),k): out.append(' '.join(w[j:j+k]))
    # склеить слишком короткие
    res=[]
    for c in out:
        if res and (len(c.split())<=1 and len(res[-1].split())<=3): res[-1]+=' '+c
        else: res.append(c)
    return res
t=0.3; lines={}; scenes=[]
for k,sc in enumerate(SCENES):
    if k>0: t+=0.55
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
            if m and (c['e']-c['s']<0.5 or m[-1]['e']-m[-1]['s']<0.45) and len((m[-1]['text']+' '+c['text']).split())<=(7 if LANG=='en' else 6):
                m[-1]={'s':m[-1]['s'],'e':c['e'],'text':m[-1]['text']+' '+c['text']}
            else: m.append(c)
        lines[n]['chunks']=m
        t+=d
    scenes.append({'id':k+1,'start':round(sstart,3),'lines':sc})
end=round(t+2.8,3)
for k,s in enumerate(scenes): s['end']=scenes[k+1]['start'] if k+1<len(scenes) else end
json.dump({'lines':lines,'scenes':scenes,'end':end},open(f"timeline{'' if LANG=='ru' else '-en'}.json",'w'),ensure_ascii=False,indent=1)
open(f"web/timeline{'' if LANG=='ru' else '-en'}.js",'w').write('window.TL='+json.dumps({'lines':lines,'scenes':scenes,'end':end},ensure_ascii=False)+';')
for s in scenes: print(s['id'],s['start'],s['end'],[ (lines[n]['t'],len(lines[n]['chunks'])) for n in s['lines']])
print('END',end)
[print(n,[(round(c['e']-c['s'],2),c['text']) for c in lines[n]['chunks']]) for n in lines]
