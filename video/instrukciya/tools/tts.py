# usage: tts.py voice length_scale out.wav "text"   (length_scale <1 = faster)
import sys, wave, warnings
warnings.filterwarnings("ignore")
from piper import PiperVoice, SynthesisConfig
import os
D=os.environ.get("TTS_DIR", os.path.join(os.path.dirname(__file__), "..", "voices"))
v,ls,out,text=sys.argv[1],float(sys.argv[2]),sys.argv[3],sys.argv[4]
full=v if "_" in v else "ru_RU-"+v
voice=PiperVoice.load(f"{D}/vits-piper-{full}/{full}.onnx", config_path=f"{D}/vits-piper-{full}/{full}.onnx.json")
with wave.open(out,"wb") as w:
    voice.synthesize_wav(text, w, syn_config=SynthesisConfig(length_scale=ls, noise_scale=0.6, noise_w_scale=0.7))
with wave.open(out) as w: print(out, round(w.getnframes()/w.getframerate(),2))
